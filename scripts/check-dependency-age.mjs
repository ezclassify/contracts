#!/usr/bin/env node
/**
 * Dependency quarantine gate.
 *
 * Refuses packages that were published inside a quarantine window, so a freshly
 * compromised release has to sit on the registry for a while before it can
 * enter this repository's dependency tree. `npm run deps:relock` resolves with
 * a `--before` bound for the same window; this check holds whatever lockfile is
 * present to it, including one a dependency update proposes.
 *
 * Every registry package here is third-party. This repository depends on no
 * EzClassify package it does not contain (AGENTS.md), so its own packages are
 * workspace links and are skipped, and an `@ezclassify/*` entry that would
 * install from a registry is refused outright, whatever its age.
 *
 * Reads the lockfile rather than the manifests: the lockfile names the exact
 * versions that would be installed, including transitive ones.
 *
 * The gate judges what a change brings into the tree. A package inside the
 * window that the base lockfile already holds, with the same version and the
 * same integrity, is not entering in this change and is admitted without a
 * query; it was judged when it entered. Without a readable base this admits
 * nothing, and the gate says so in one line.
 *
 * A package inside the window is otherwise admitted when it is a security fix
 * for the version it replaces. The replaced version is the one the same
 * lockfile locks on the base ref (`--base-ref`, read through the merge base
 * with HEAD). OSV is asked about the replaced version and the new one; the new
 * version is admitted when the old one has at least one advisory and the new
 * one has none. Withdrawn advisories are ignored. A new package, an unreadable
 * base lockfile, a missing base ref or an advisory source that cannot answer
 * leaves the package refused. OSV is asked only about packages that are inside
 * the window.
 *
 * With no base ref given, the gate finds its base from the GitHub Actions
 * environment. A pull request run fetches the tip of the branch
 * `GITHUB_BASE_REF` names; a push run takes `before` from the event file at
 * `GITHUB_EVENT_PATH` (an all-zero sha, a new branch, names no base) and
 * fetches that commit when the checkout lacks it. Each fetch is `git fetch
 * --no-tags --depth=1 origin` for that one ref or commit. A shallow clone
 * cannot compute a merge base, so a discovered base is compared as its own tip.
 * A given base ref keeps the merge base and falls back to the ref's tip when
 * history cannot produce one.
 *
 * Usage:
 *
 *     node scripts/check-dependency-age.mjs [--days=N] [--lockfile=PATH]
 *     [--registry=URL] [--base-ref=REF] [--advisory-api=URL]
 *
 * Each flag also has an environment form, which is what the tests use:
 * `EZCLASSIFY_DEPENDENCY_AGE_DAYS`, `EZCLASSIFY_DEPENDENCY_AGE_LOCKFILE`,
 * `EZCLASSIFY_DEPENDENCY_AGE_REGISTRY` (the registry asked about an entry whose
 * lockfile record carries no `resolved` URL),
 * `EZCLASSIFY_DEPENDENCY_AGE_BASE_REF` (the pull request's base commit;
 * `BASE_SHA` is used when it is absent) and
 * `EZCLASSIFY_DEPENDENCY_AGE_ADVISORY_API` (the OSV endpoint).
 *
 * @module
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Default quarantine window. A week is long enough that a malicious release has
 * usually been reported and unpublished, and short enough that ordinary
 * upgrades are not held up for a sprint.
 */
const DEFAULT_QUARANTINE_DAYS = 7;

const MILLISECONDS_PER_DAY = 86_400_000;

/**
 * How long one publish-date request may take. A required check must fail on a
 * registry that accepts the connection and never answers, not hang the job.
 */
const REQUEST_TIMEOUT_MS = 20_000;

/**
 * Registry consulted for an entry whose lockfile record carries no `resolved`
 * URL, which is common when the lockfile was written with
 * `--package-lock-only`.
 */
const DEFAULT_REGISTRY = 'https://registry.npmjs.org';

/** The OSV API, which answers which advisories affect one exact version. */
const DEFAULT_ADVISORY_API = 'https://api.osv.dev';

/** OSV's name for the ecosystem of the npm lockfile. */
const OSV_ECOSYSTEM = 'npm';

/**
 * Pages of advisories read for one version before the answer is called
 * malformed.
 */
const MAX_ADVISORY_PAGES = 10;

/** Scope of this repository's own packages, which install only as links. */
const FIRST_PARTY_PREFIX = '@ezclassify/';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function parseArguments(argv) {
    const options = {};
    for (const argument of argv) {
        const match =
            /^--(days|lockfile|registry|base-ref|advisory-api)=(.+)$/.exec(
                argument,
            );
        if (!match) {
            throw new Error(
                `Unrecognized argument "${argument}". Usage: check-dependency-age.mjs [--days=N] [--lockfile=PATH] [--registry=URL] [--base-ref=REF] [--advisory-api=URL]`,
            );
        }
        options[match[1]] = match[2];
    }
    return options;
}

function resolveQuarantineDays(options) {
    const raw =
        options.days ??
        process.env['EZCLASSIFY_DEPENDENCY_AGE_DAYS'] ??
        String(DEFAULT_QUARANTINE_DAYS);
    const days = Number(raw);
    if (!Number.isFinite(days) || days < 0) {
        throw new Error(
            `Quarantine window must be a non-negative number of days, got "${raw}".`,
        );
    }
    return days;
}

function resolveLockfilePath(options) {
    return resolve(
        options.lockfile ??
            process.env['EZCLASSIFY_DEPENDENCY_AGE_LOCKFILE'] ??
            resolve(repositoryRoot, 'package-lock.json'),
    );
}

function resolveDefaultRegistry(options) {
    const raw =
        options.registry ??
        process.env['EZCLASSIFY_DEPENDENCY_AGE_REGISTRY'] ??
        DEFAULT_REGISTRY;
    return raw.replace(/\/+$/, '');
}

/**
 * Collect the registry packages a lockfile would install, keyed by
 * `name@version` so a package pinned at two versions is checked at both, and
 * the `@ezclassify/*` entries that would install from anywhere but this
 * repository.
 *
 * Skips the root entry, workspace packages and links, and git or file
 * dependencies. `resolved` is consulted only for the registry origin, never as
 * a filter: a lockfile written with `--package-lock-only` omits it on many
 * entries, and skipping those would drop them from the check.
 */
function collectRegistryPackages(lockfile, defaultRegistry) {
    const entries = new Map();
    const foreignFirstParty = [];
    for (const [path, entry] of Object.entries(lockfile.packages ?? {})) {
        if (path === '' || entry.link === true) continue;
        if (!path.includes('node_modules/')) continue;
        if (typeof entry.version !== 'string') continue;
        const name = entry.name ?? nameFromLockfilePath(path);
        if (!name) continue;
        if (name.startsWith(FIRST_PARTY_PREFIX)) {
            foreignFirstParty.push(`${name}@${entry.version}`);
            continue;
        }
        const registry = registryOf(entry.resolved, defaultRegistry);
        if (registry === null) continue;
        entries.set(`${name}@${entry.version}`, {
            name,
            version: entry.version,
            registry,
            integrity: entry.integrity,
        });
    }
    return { packages: [...entries.values()], foreignFirstParty };
}

/**
 * Registry origin for a lockfile entry: the origin of its `resolved` tarball
 * when present, otherwise the configured default. Returns null for a non-http
 * source, which has no registry to ask.
 */
function registryOf(resolved, defaultRegistry) {
    if (typeof resolved !== 'string') return defaultRegistry;
    let url;
    try {
        url = new URL(resolved);
    } catch {
        return null;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.origin;
}

/**
 * Recover a package name from a lockfile path such as
 * `node_modules/a/node_modules/@scope/b`. The last `node_modules/` segment
 * wins, so a nested copy reports its own name rather than its parent's.
 */
function nameFromLockfilePath(path) {
    const marker = 'node_modules/';
    const index = path.lastIndexOf(marker);
    if (index < 0) return null;
    return path.slice(index + marker.length);
}

/**
 * Fetch a package's publish times from its registry. Asks for the full
 * packument: the abbreviated install document omits per-version timestamps.
 */
async function fetchPublishTimes(registry, name) {
    const url = `${registry}/${name.replace('/', '%2f')}`;
    let response;
    try {
        response = await fetch(url, {
            headers: { accept: 'application/json' },
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
    } catch (cause) {
        throw new Error(
            `Could not reach ${registry} to check the publish date of ${name}: ${cause instanceof Error ? cause.message : String(cause)}`,
            { cause },
        );
    }
    if (!response.ok) {
        throw new Error(
            `${registry} answered ${response.status} for ${name}; cannot confirm its publish date.`,
        );
    }
    const document = await response.json();
    const times = document?.time;
    if (!times || typeof times !== 'object') {
        throw new Error(
            `${registry} returned no publish times for ${name}; cannot confirm the quarantine window.`,
        );
    }
    return times;
}

/**
 * Ids of the advisories OSV records against one exact version, withdrawn ones
 * left out. An answer that is not the documented shape throws, so a broken
 * source can never read as "no advisories".
 */
async function fetchAdvisoryIds(advisoryApi, name, version) {
    const what = `advisories for ${name}@${version}`;
    const ids = new Set();
    let pageToken;
    for (let page = 0; page < MAX_ADVISORY_PAGES; page += 1) {
        let response;
        try {
            response = await fetch(`${advisoryApi}/v1/query`, {
                method: 'POST',
                headers: {
                    'accept': 'application/json',
                    'content-type': 'application/json',
                },
                body: JSON.stringify({
                    version,
                    package: { name, ecosystem: OSV_ECOSYSTEM },
                    ...(pageToken === undefined
                        ? {}
                        : { page_token: pageToken }),
                }),
                signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
            });
        } catch (cause) {
            throw new Error(
                `could not reach ${advisoryApi} for ${what}: ${cause instanceof Error ? cause.message : String(cause)}`,
                { cause },
            );
        }
        if (!response.ok) {
            throw new Error(
                `${advisoryApi} answered ${response.status} for ${what}`,
            );
        }
        let document;
        try {
            document = await response.json();
        } catch {
            throw new Error(
                `${advisoryApi} sent a non-JSON answer for ${what}`,
            );
        }
        const vulns = document?.vulns ?? [];
        if (
            document === null ||
            typeof document !== 'object' ||
            !Array.isArray(vulns)
        ) {
            throw new Error(
                `${advisoryApi} sent a malformed answer for ${what}`,
            );
        }
        for (const vuln of vulns) {
            if (typeof vuln?.id !== 'string') {
                throw new Error(
                    `${advisoryApi} sent an advisory without an id for ${what}`,
                );
            }
            if (vuln.withdrawn === undefined) ids.add(vuln.id);
        }
        pageToken = document.next_page_token;
        if (typeof pageToken !== 'string' || pageToken === '') return ids;
    }
    throw new Error(
        `${advisoryApi} sent more than ${MAX_ADVISORY_PAGES} pages for ${what}`,
    );
}

/**
 * One git command in `directory`, with the request timeout; throws when git
 * fails.
 */
function git(directory, ...args) {
    return execFileSync('git', ['-C', directory, ...args], {
        encoding: 'utf8',
        timeout: REQUEST_TIMEOUT_MS,
        maxBuffer: 256 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'ignore'],
    });
}

/**
 * The commit this run is compared against when no base was given, found from
 * the GitHub Actions environment, or null. A pull request run names its target
 * branch in `GITHUB_BASE_REF`; a push run carries the previous tip as `before`
 * in the event file, which is all zeros for a new branch. The default shallow
 * checkout holds neither commit, so it is fetched alone, at depth 1.
 */
function discoverBaseCommit(directory) {
    try {
        const branch = process.env['GITHUB_BASE_REF'];
        if (branch) {
            git(directory, 'fetch', '--no-tags', '--depth=1', 'origin', branch);
            return git(directory, 'rev-parse', 'FETCH_HEAD^{commit}').trim();
        }
        const eventPath = process.env['GITHUB_EVENT_PATH'];
        if (!eventPath) return null;
        const before = JSON.parse(readFileSync(eventPath, 'utf8'))?.before;
        if (typeof before !== 'string' || !/^[0-9a-f]{40,64}$/.test(before))
            return null;
        if (/^0+$/.test(before)) return null;
        try {
            git(directory, 'cat-file', '-e', `${before}^{commit}`);
        } catch {
            git(directory, 'fetch', '--no-tags', '--depth=1', 'origin', before);
        }
        return before;
    } catch {
        return null;
    }
}

/**
 * The commit whose lockfile is the base: for a given ref, the merge base with
 * HEAD, or the ref's own tip when a shallow history has no merge base; with no
 * ref, whatever `discoverBaseCommit` finds, compared as its tip because a
 * shallow clone cannot compute a merge base. Null when there is none.
 */
function resolveBaseCommit(directory, baseRef) {
    try {
        if (!baseRef) return discoverBaseCommit(directory);
        try {
            return git(directory, 'merge-base', 'HEAD', baseRef).trim();
        } catch {
            return git(directory, 'rev-parse', `${baseRef}^{commit}`).trim();
        }
    } catch {
        return null;
    }
}

/**
 * Versions of each package the lockfile locks on the base, as `name ->
 * Map(version -> integrity)`, or null when the base lockfile cannot be read.
 */
function readBaseVersions(lockfilePath, baseRef, defaultRegistry) {
    try {
        const directory = dirname(lockfilePath);
        const commit = resolveBaseCommit(directory, baseRef);
        if (!commit) return null;
        const text = git(
            directory,
            'show',
            `${commit}:./${basename(lockfilePath)}`,
        );
        const versions = new Map();
        for (const entry of collectRegistryPackages(
            JSON.parse(text),
            defaultRegistry,
        ).packages) {
            if (!versions.has(entry.name)) versions.set(entry.name, new Map());
            versions.get(entry.name).set(entry.version, entry.integrity);
        }
        return versions;
    } catch {
        return null;
    }
}

/**
 * Decide whether a package inside the window is a security fix. Returns `{
 * replaced, cleared }` when it is, `null` when it is not, and `{ reason }` when
 * the advisory source could not say.
 *
 * The replaced versions are the ones the base locks that this lockfile no
 * longer does. The package is a fix when they carry advisories between them and
 * the new version carries none.
 */
async function findSecurityFix(entry, current, base, advisoryApi) {
    const replaced = [...(base?.get(entry.name)?.keys() ?? [])].filter(
        (version) => !current.get(entry.name)?.has(version),
    );
    if (replaced.length === 0) return null;
    try {
        const cleared = new Set();
        for (const version of replaced) {
            for (const id of await fetchAdvisoryIds(
                advisoryApi,
                entry.name,
                version,
            ))
                cleared.add(id);
        }
        if (cleared.size === 0) return null;
        const remaining = await fetchAdvisoryIds(
            advisoryApi,
            entry.name,
            entry.version,
        );
        if (remaining.size > 0) return null;
        return { replaced, cleared: [...cleared].sort() };
    } catch (cause) {
        return {
            reason: `the advisory source could not confirm a security fix: ${cause instanceof Error ? cause.message : String(cause)}`,
        };
    }
}

async function main() {
    const options = parseArguments(process.argv.slice(2));
    const quarantineDays = resolveQuarantineDays(options);
    const lockfile = JSON.parse(
        readFileSync(resolveLockfilePath(options), 'utf8'),
    );
    const defaultRegistry = resolveDefaultRegistry(options);
    const { packages, foreignFirstParty } = collectRegistryPackages(
        lockfile,
        defaultRegistry,
    );
    if (foreignFirstParty.length > 0) {
        console.error(
            'This repository depends on no EzClassify package it does not contain (AGENTS.md), but the lockfile installs:',
        );
        for (const entry of foreignFirstParty) console.error(`  ${entry}`);
        process.exitCode = 1;
        return;
    }

    if (quarantineDays === 0) {
        console.log(
            'Dependency quarantine window is 0 days; nothing to check.',
        );
        return;
    }

    const cutoff = Date.now() - quarantineDays * MILLISECONDS_PER_DAY;
    const timesByPackage = new Map();
    const young = [];
    const violations = [];
    const unknown = [];
    const unconfirmed = [];
    let securityFixes = 0;
    let alreadyLocked = 0;

    for (const entry of packages) {
        const cacheKey = `${entry.registry} ${entry.name}`;
        if (!timesByPackage.has(cacheKey)) {
            // One unreachable package must not hide the violations found in
            // the rest of the tree, so a failed lookup marks the package
            // unknown and the loop goes on.
            try {
                timesByPackage.set(
                    cacheKey,
                    await fetchPublishTimes(entry.registry, entry.name),
                );
            } catch (cause) {
                console.error(
                    cause instanceof Error ? cause.message : String(cause),
                );
                timesByPackage.set(cacheKey, null);
            }
        }
        const times = timesByPackage.get(cacheKey);
        const publishedAt =
            times && typeof times[entry.version] === 'string'
                ? Date.parse(times[entry.version])
                : Number.NaN;
        if (Number.isNaN(publishedAt)) {
            unknown.push(entry);
        } else if (publishedAt > cutoff) {
            young.push({ ...entry, published: times[entry.version] });
        }
    }

    if (young.length > 0) {
        const advisoryApi = (
            options['advisory-api'] ??
            process.env['EZCLASSIFY_DEPENDENCY_AGE_ADVISORY_API'] ??
            DEFAULT_ADVISORY_API
        ).replace(/\/+$/, '');
        const baseRef =
            options['base-ref'] ??
            process.env['EZCLASSIFY_DEPENDENCY_AGE_BASE_REF'] ??
            process.env['BASE_SHA'];
        const base = readBaseVersions(
            resolveLockfilePath(options),
            baseRef,
            defaultRegistry,
        );
        if (base === null) {
            console.error(
                'Dependency quarantine: the base lockfile could not be read, so no security fix or unchanged version is admitted.',
            );
        }
        const current = new Map();
        for (const entry of packages) {
            if (!current.has(entry.name)) current.set(entry.name, new Set());
            current.get(entry.name).add(entry.version);
        }
        for (const entry of young) {
            const lockedIntegrity = base?.get(entry.name)?.get(entry.version);
            if (
                lockedIntegrity !== undefined &&
                lockedIntegrity === entry.integrity
            ) {
                alreadyLocked += 1;
                continue;
            }
            const fix = await findSecurityFix(
                entry,
                current,
                base,
                advisoryApi,
            );
            if (fix === null) {
                violations.push(entry);
            } else if (fix.reason !== undefined) {
                unconfirmed.push({ entry, reason: fix.reason });
            } else {
                securityFixes += 1;
                console.log(
                    `Dependency quarantine security fix: ${entry.name}@${entry.version} replaces ${fix.replaced.join(', ')} and clears ${fix.cleared.join(', ')}.`,
                );
            }
        }
    }

    for (const entry of unknown) {
        console.error(
            `Dependency quarantine: ${entry.registry} reports no publish date for ${entry.name}@${entry.version}.`,
        );
    }
    for (const { entry, reason } of unconfirmed) {
        console.error(
            `Dependency quarantine: ${entry.name}@${entry.version} was published ${entry.published} and ${reason}`,
        );
    }
    if (violations.length > 0) {
        console.error(
            `Dependency quarantine: ${violations.length} package(s) were published less than ${quarantineDays} day(s) ago.`,
        );
        for (const violation of violations) {
            console.error(
                `  ${violation.name}@${violation.version} published ${violation.published}`,
            );
        }
        console.error(
            'Wait out the window, or pin an older version, before taking these in.',
        );
    }
    if (unknown.length > 0 || unconfirmed.length > 0 || violations.length > 0) {
        process.exitCode = 1;
        return;
    }

    console.log(
        securityFixes > 0 || alreadyLocked > 0
            ? `Dependency quarantine passed: ${packages.length} package(s). Admitted ${securityFixes} security fix(es) and ${alreadyLocked} package(s) already locked unchanged on the base; every other package is older than ${quarantineDays} day(s).`
            : `Dependency quarantine passed: ${packages.length} package(s) are all older than ${quarantineDays} day(s).`,
    );
}

main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
});
