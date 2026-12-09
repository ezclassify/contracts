/**
 * The publish-date quarantine `deps:relock` ends with.
 *
 * Hermetic: the guard is pointed at a throwaway lockfile whose entries resolve
 * from a local HTTP server standing in for a registry, so no test reaches the
 * network.
 */
import { execFile, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
const GUARD = path.join(REPO_ROOT, 'scripts', 'check-dependency-age.mjs');
const DAY_MS = 86_400_000;

const publishTimes: Record<string, Record<string, string>> = {};
/**
 * OSV stand-in: `name@version` to the advisory records it answers with. A name
 * starting `down-` answers 500; one starting `garbled-` answers a wrong shape.
 */
const advisories: Record<string, Array<Record<string, unknown>>> = {};
/** OSV record endpoint stand-in: advisory id to its full record. */
const records: Record<string, unknown> = {};
/** Every `name@version` the OSV stand-in was asked about. */
const advisoryQueries: string[] = [];
let server: Server;
let registry: string;

function isoDaysAgo(days: number): string {
    return new Date(Date.now() - days * DAY_MS).toISOString();
}

beforeAll(async () => {
    server = createServer((request, response) => {
        if (request.method === 'GET' && request.url?.startsWith('/v1/vulns/')) {
            const record =
                records[
                    decodeURIComponent(request.url.slice('/v1/vulns/'.length))
                ];
            response.writeHead(record ? 200 : 404, {
                'content-type': 'application/json',
            });
            response.end(JSON.stringify(record ?? {}));
            return;
        }
        if (request.method === 'POST' && request.url === '/v1/query') {
            let text = '';
            request.on('data', (chunk) => (text += String(chunk)));
            request.on('end', () => {
                const { version, package: pkg } = JSON.parse(text) as {
                    version: string;
                    package: { name: string; ecosystem: string };
                };
                advisoryQueries.push(`${pkg.name}@${version}`);
                // Accepts the request and never answers.
                if (pkg.name.startsWith('stalled-')) return;
                if (pkg.name.startsWith('down-')) {
                    response.writeHead(500).end('{}');
                    return;
                }
                response.writeHead(200, { 'content-type': 'application/json' });
                const answer = (body: unknown) =>
                    response.end(JSON.stringify(body));
                if (pkg.name.startsWith('garbled-'))
                    return answer({ vulns: 'none' });
                if (pkg.name.startsWith('array-')) return answer([]);
                if (pkg.name.startsWith('badvulns-'))
                    return answer({ vulns: [1] });
                if (pkg.name.startsWith('badtoken-')) {
                    return answer({ vulns: [], next_page_token: 5 });
                }
                if (pkg.name.startsWith('emptytoken-')) {
                    return answer({ vulns: [], next_page_token: '' });
                }
                if (pkg.name.startsWith('endless-')) {
                    return answer({ vulns: [], next_page_token: 'more' });
                }
                const found =
                    advisories[`${pkg.ecosystem}:${pkg.name}@${version}`] ?? [];
                // An id-only answer must be completed from the record endpoint.
                answer({
                    vulns: pkg.name.startsWith('idonly-')
                        ? found.map(({ id }) => ({ id }))
                        : found,
                });
            });
            return;
        }
        const name = decodeURIComponent((request.url ?? '/').slice(1));
        const times = publishTimes[name];
        if (!times) {
            response.writeHead(404).end('{}');
            return;
        }
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ name, time: times }));
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const address = server.address();
    if (address === null || typeof address === 'string') {
        throw new Error('the fake registry did not bind a port');
    }
    registry = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((done, fail) =>
        server.close((error) => (error ? fail(error) : done())),
    );
});

/** Write a lockfile with the given `packages` map and return its path. */
function lockfile(packages: Record<string, unknown>): string {
    const dir = mkdtempSync(path.join(tmpdir(), 'contracts-dependency-age-'));
    const file = path.join(dir, 'package-lock.json');
    writeFileSync(
        file,
        JSON.stringify({
            name: 'fixture',
            lockfileVersion: 3,
            packages: {
                '': { name: 'fixture', version: '1.0.0' },
                ...packages,
            },
        }),
    );
    return file;
}

/** A registry entry that resolves from the fake registry. */
function fromRegistry(name: string, version: string, integrity?: string) {
    return {
        [`node_modules/${name}`]: {
            version,
            resolved: `${registry}/${name}/-/${name}-${version}.tgz`,
            ...(integrity === undefined ? {} : { integrity }),
        },
    };
}

/** The text of a lockfile with the given `packages` map. */
function lockfileText(packages: Record<string, unknown>): string {
    return JSON.stringify({
        name: 'fixture',
        lockfileVersion: 3,
        packages: { '': { name: 'fixture', version: '1.0.0' }, ...packages },
    });
}

/**
 * A throwaway git repository whose first commit holds `base` and whose second
 * holds `head`, as lockfile text. Returns the head lockfile's path; the base
 * ref for the gate is `HEAD~1`.
 */
function repositoryWith(
    base: string,
    head: string,
    otherLock?: { base: string; head: string },
): string {
    const dir = mkdtempSync(
        path.join(tmpdir(), 'contracts-dependency-age-git-'),
    );
    const git = (...args: string[]) =>
        execFileSync(
            'git',
            [
                '-c',
                'user.name=t',
                '-c',
                'user.email=t@example.test',
                '-C',
                dir,
                ...args,
            ],
            { stdio: 'ignore' },
        );
    git('init', '-q');
    for (const [index, text] of [base, head].entries()) {
        writeFileSync(path.join(dir, 'package-lock.json'), text);
        if (otherLock !== undefined) {
            writeFileSync(
                path.join(dir, 'other-lock.json'),
                index === 0 ? otherLock.base : otherLock.head,
            );
        }
        git('add', '-A');
        git('commit', '-q', '--allow-empty', '-m', 'lock');
    }
    return path.join(dir, 'package-lock.json');
}

/**
 * Run the guard. Asynchronous on purpose: the fake registry is served from this
 * process, so a synchronous spawn would block the answer to the guard's fetch.
 */
function run(
    file: string,
    env: Record<string, string> = {},
): Promise<{ status: number; output: string }> {
    return new Promise((settle) => {
        execFile(
            process.execPath,
            [GUARD],
            {
                cwd: REPO_ROOT,
                env: {
                    ...process.env,
                    EZCLASSIFY_DEPENDENCY_AGE_LOCKFILE: file,
                    EZCLASSIFY_DEPENDENCY_AGE_REGISTRY: registry,
                    EZCLASSIFY_DEPENDENCY_AGE_ADVISORY_API: registry,
                    EZCLASSIFY_DEPENDENCY_AGE_BASE_REF: '',
                    BASE_SHA: '',
                    EZCLASSIFY_DEPENDENCY_AGE_BASE_LOCKFILE: '',
                    GITHUB_BASE_REF: '',
                    GITHUB_EVENT_PATH: '',
                    ...env,
                },
                encoding: 'utf8',
            },
            (error, stdout, stderr) => {
                const status =
                    error === null
                        ? 0
                        : ((error as { code?: number }).code ?? 1);
                settle({ status, output: `${stdout}${stderr}` });
            },
        );
    });
}

describe('dependency quarantine', () => {
    it('accepts a package published before the window', async () => {
        publishTimes['settled-lib'] = { '1.2.3': isoDaysAgo(30) };
        const result = await run(
            lockfile(fromRegistry('settled-lib', '1.2.3')),
        );
        expect(result.status).toBe(0);
        expect(result.output).toContain('Dependency quarantine passed');
    });

    it('refuses a package published inside the window', async () => {
        publishTimes['fresh-lib'] = { '9.9.9': isoDaysAgo(1) };
        const result = await run(lockfile(fromRegistry('fresh-lib', '9.9.9')));
        expect(result.status).toBe(1);
        expect(result.output).toContain('fresh-lib@9.9.9');
        expect(result.output).toContain('published less than 7 day(s) ago');
    });

    it('checks entries that carry no resolved URL against the default registry', async () => {
        // `--package-lock-only` omits `resolved` on most entries, so skipping
        // them would drop most of the real tree from the check.
        publishTimes['lock-only-lib'] = { '3.0.0': isoDaysAgo(1) };
        const result = await run(
            lockfile({
                'libs/demo': { name: 'demo', version: '1.0.0' },
                'libs/demo/node_modules/lock-only-lib': { version: '3.0.0' },
            }),
        );
        expect(result.status).toBe(1);
        expect(result.output).toContain('lock-only-lib@3.0.0');
    });

    it('skips workspace links: they are packages this repository contains', async () => {
        publishTimes['settled-lib'] = { '1.2.3': isoDaysAgo(30) };
        const result = await run(
            lockfile({
                'libs/types': { name: '@ezclassify/types', version: '1.0.0' },
                'node_modules/@ezclassify/types': {
                    resolved: 'libs/types',
                    link: true,
                },
                ...fromRegistry('settled-lib', '1.2.3'),
            }),
        );
        expect(result.status).toBe(0);
        expect(result.output).toContain('1 package(s)');
    });

    it('refuses an EzClassify package that would install from a registry, however old', async () => {
        // Nothing here may depend on an EzClassify package built elsewhere, so
        // a registry copy of one is refused even when it is well outside the
        // window.
        publishTimes['@ezclassify/sample-package'] = {
            '9.9.9': isoDaysAgo(30),
        };
        const result = await run(
            lockfile(fromRegistry('@ezclassify/sample-package', '9.9.9')),
        );
        expect(result.status).toBe(1);
        expect(result.output).toContain('depends on no EzClassify package');
        expect(result.output).toContain('@ezclassify/sample-package@9.9.9');
    });

    it('fails when the registry reports no publish date for the version', async () => {
        publishTimes['silent-lib'] = { '1.0.0': isoDaysAgo(30) };
        const result = await run(lockfile(fromRegistry('silent-lib', '2.0.0')));
        expect(result.status).toBe(1);
        expect(result.output).toContain('no publish date for silent-lib@2.0.0');
    });

    it('fails on an unreachable registry and still reports real violations', async () => {
        publishTimes['fresh-lib'] = { '9.9.9': isoDaysAgo(1) };
        const result = await run(
            lockfile({
                'node_modules/unreachable-lib': {
                    version: '1.0.0',
                    resolved:
                        'http://127.0.0.1:1/unreachable-lib/-/unreachable-lib-1.0.0.tgz',
                },
                ...fromRegistry('fresh-lib', '9.9.9'),
            }),
        );
        expect(result.status).toBe(1);
        expect(result.output).toContain('Could not reach http://127.0.0.1:1');
        expect(result.output).toContain('fresh-lib@9.9.9');
    });
    describe('packages inside the window that need no wait', () => {
        type Osv = Record<string, unknown>;
        const CLEAN: Osv[] = [];
        /** An OSV record: `name` is affected over the range `events`. */
        const osv = (
            id: string,
            name: string,
            events: Array<Record<string, string>>,
            {
                ecosystem = 'npm',
                type = 'SEMVER',
                affected = {},
                extra = {},
            }: {
                ecosystem?: string;
                type?: string;
                affected?: Osv;
                extra?: Osv;
            } = {},
        ): Osv => ({
            id,
            affected: [
                {
                    package: { name, ecosystem },
                    ranges: [{ type, events }],
                    ...affected,
                },
            ],
            ...extra,
        });
        const upTo = (fixed: string) => [{ introduced: '0' }, { fixed }];
        const fixEnv = { EZCLASSIFY_DEPENDENCY_AGE_BASE_REF: 'HEAD~1' };

        /**
         * Run over a repository whose base locks `base` and whose head locks
         * `head`.
         */
        function runFix(
            name: string,
            base: Record<string, unknown>,
            head: Record<string, unknown>,
            candidate = '1.0.1',
        ) {
            publishTimes[name] = {
                '1.0.0': isoDaysAgo(90),
                [candidate]: isoDaysAgo(1),
            };
            return run(
                repositoryWith(lockfileText(base), lockfileText(head)),
                fixEnv,
            );
        }

        /**
         * `name` locked at 1.0.0 on the base and at the candidate on the head,
         * with `found` advisories on 1.0.0.
         */
        function fixScenario(
            name: string,
            found: Osv[],
            candidateAdvisories: Osv[] = CLEAN,
            candidate = '1.0.1',
        ) {
            advisories[`npm:${name}@1.0.0`] = found;
            advisories[`npm:${name}@${candidate}`] = candidateAdvisories;
            for (const record of found)
                records[record['id'] as string] = record;
            return runFix(
                name,
                fromRegistry(name, '1.0.0', 'sha512-aa'),
                fromRegistry(name, candidate, 'sha512-bb'),
                candidate,
            );
        }

        /** The advisory is served id-only and its detailed record is `detail`. */
        function detailScenario(name: string, id: string, detail: unknown) {
            records[id] = detail;
            advisories[`npm:${name}@1.0.0`] = [{ id }];
            advisories[`npm:${name}@1.0.1`] = CLEAN;
            return runFix(
                name,
                fromRegistry(name, '1.0.0', 'sha512-aa'),
                fromRegistry(name, '1.0.1', 'sha512-bb'),
            );
        }

        const refusedWithoutFix = (result: {
            status: number;
            output: string;
        }) => {
            expect(result.status, result.output).toBe(1);
            expect(result.output).not.toContain('security fix:');
            expect(result.output).toContain('published');
        };

        const couldNotConfirm = (
            name: string,
            result: { status: number; output: string },
        ) => {
            expect(result.status, `${name}: ${result.output}`).toBe(1);
            expect(result.output).toContain(`${name}@1.0.1 was published`);
            expect(result.output).toContain(
                'the advisory source could not confirm a security fix',
            );
        };

        it('admits a young version that advisory fix metadata puts outside the affected range', async () => {
            const result = await fixScenario('fix-pkg', [
                osv('GHSA-aaaa-bbbb-cccc', 'fix-pkg', [
                    { introduced: '1.0.0' },
                    { fixed: '1.0.1' },
                ]),
                osv('GHSA-dddd-eeee-ffff', 'fix-pkg', [
                    ...upTo('1.0.0-rc.1'),
                    { introduced: '1.0.0-rc.2' },
                    { fixed: '1.0.1' },
                ]),
            ]);
            expect(result.status, result.output).toBe(0);
            expect(result.output).toContain(
                'security fix: fix-pkg@1.0.1 replaces 1.0.0; GHSA-aaaa-bbbb-cccc fixed in 1.0.1, GHSA-dddd-eeee-ffff fixed in 1.0.1.',
            );
            expect(result.output).toContain('Admitted 1 security fix(es)');
        });

        it('completes an id-only advisory answer from the record endpoint', async () => {
            const result = await fixScenario('idonly-pkg', [
                osv('GHSA-idon-0001-aaaa', 'idonly-pkg', upTo('1.0.1')),
            ]);
            expect(result.status, result.output).toBe(0);
        });

        it('refuses a young version when the version it replaces has no advisory', async () => {
            refusedWithoutFix(await fixScenario('clean-pkg', CLEAN));
        });

        it('refuses when the advisory has no fixed event', async () => {
            refusedWithoutFix(
                await fixScenario('nofix-pkg', [
                    osv('GHSA-nofx-0001-aaaa', 'nofix-pkg', [
                        { introduced: '0' },
                    ]),
                ]),
            );
        });

        it('refuses when the fixed version is above the candidate', async () => {
            refusedWithoutFix(
                await fixScenario('late-pkg', [
                    osv('GHSA-late-0001-aaaa', 'late-pkg', upTo('1.0.2')),
                ]),
            );
        });

        it('refuses when the candidate falls in a later affected interval', async () => {
            refusedWithoutFix(
                await fixScenario('again-pkg', [
                    osv('GHSA-agai-0001-aaaa', 'again-pkg', [
                        { introduced: '0' },
                        { fixed: '1.0.0-rc.9' },
                        { introduced: '1.0.1' },
                        { fixed: '1.0.5' },
                    ]),
                ]),
            );
        });

        it('refuses when the advisory names another package or ecosystem', async () => {
            refusedWithoutFix(
                await fixScenario('other-pkg', [
                    osv('GHSA-othr-0001-aaaa', 'someone-else', upTo('1.0.1')),
                ]),
            );
            refusedWithoutFix(
                await fixScenario('eco-pkg', [
                    osv('GHSA-ecoo-0001-aaaa', 'eco-pkg', upTo('1.0.1'), {
                        ecosystem: 'crates.io',
                    }),
                ]),
            );
        });

        it('refuses when the replaced version is not in the affected range', async () => {
            refusedWithoutFix(
                await fixScenario('outside-pkg', [
                    osv('GHSA-outs-0001-aaaa', 'outside-pkg', [
                        { introduced: '1.0.5' },
                        { fixed: '1.0.9' },
                    ]),
                ]),
            );
        });

        it('refuses a last_affected, limit, GIT or versions-only entry as fix evidence', async () => {
            refusedWithoutFix(
                await fixScenario('last-pkg', [
                    osv('GHSA-last-0001-aaaa', 'last-pkg', [
                        { introduced: '0' },
                        { last_affected: '1.0.0' },
                    ]),
                ]),
            );
            refusedWithoutFix(
                await fixScenario('limit-pkg', [
                    osv('GHSA-limt-0001-aaaa', 'limit-pkg', [
                        { introduced: '0' },
                        { fixed: '1.0.1' },
                        { limit: '1.0.9' },
                    ]),
                ]),
            );
            refusedWithoutFix(
                await fixScenario('git-pkg', [
                    osv('GHSA-gitt-0001-aaaa', 'git-pkg', upTo('abcdef'), {
                        type: 'GIT',
                        affected: { versions: ['1.0.0'] },
                    }),
                ]),
            );
            refusedWithoutFix(
                await fixScenario('list-pkg', [
                    {
                        id: 'GHSA-list-0001-aaaa',
                        affected: [
                            {
                                package: { name: 'list-pkg', ecosystem: 'npm' },
                                versions: ['1.0.0'],
                            },
                        ],
                    },
                ]),
            );
        });

        it('refuses when one of two advisories lacks fix evidence', async () => {
            refusedWithoutFix(
                await fixScenario('half-pkg', [
                    osv('GHSA-half-0001-aaaa', 'half-pkg', upTo('1.0.1')),
                    osv('GHSA-half-0002-aaaa', 'half-pkg', [
                        { introduced: '0' },
                    ]),
                ]),
            );
        });

        it('refuses when the candidate still has an advisory of its own', async () => {
            refusedWithoutFix(
                await fixScenario(
                    'still-pkg',
                    [osv('GHSA-stil-0001-aaaa', 'still-pkg', upTo('1.0.1'))],
                    [
                        osv('GHSA-stil-0002-aaaa', 'still-pkg', [
                            { introduced: '1.0.1' },
                        ]),
                    ],
                ),
            );
        });

        it('ignores a withdrawn advisory, alone or beside a real one', async () => {
            const withdrawn = { withdrawn: '2026-11-01T00:00:00Z' };
            refusedWithoutFix(
                await fixScenario('withdrawn-pkg', [
                    osv('GHSA-wdrn-0001-aaaa', 'withdrawn-pkg', upTo('1.0.1'), {
                        extra: withdrawn,
                    }),
                ]),
            );
            const result = await fixScenario('mixed-pkg', [
                osv('GHSA-mixd-0001-aaaa', 'mixed-pkg', [{ introduced: '0' }], {
                    extra: withdrawn,
                }),
                osv('GHSA-mixd-0002-aaaa', 'mixed-pkg', upTo('1.0.1')),
            ]);
            expect(result.status, result.output).toBe(0);
            expect(result.output).not.toContain('GHSA-mixd-0001-aaaa');
        });

        it('fails and names the package on a malformed, partial or unreachable answer', async () => {
            for (const name of [
                'down-pkg',
                'garbled-pkg',
                'array-pkg',
                'badvulns-pkg',
                'badtoken-pkg',
                'emptytoken-pkg',
                'endless-pkg',
            ]) {
                couldNotConfirm(
                    name,
                    await fixScenario(name, [
                        osv('GHSA-mlfm-0001-aaaa', name, upTo('1.0.1')),
                    ]),
                );
            }
        }, 30_000);

        it('takes the replaced version only from the same lockfile', async () => {
            const name = 'split-pkg';
            advisories[`npm:${name}@1.0.0`] = [
                osv('GHSA-splt-0001-aaaa', name, upTo('1.0.1')),
            ];
            advisories[`npm:${name}@1.0.1`] = CLEAN;
            publishTimes[name] = {
                '1.0.0': isoDaysAgo(90),
                '1.0.1': isoDaysAgo(1),
            };
            const old = lockfileText(fromRegistry(name, '1.0.0', 'sha512-aa'));
            const next = lockfileText(fromRegistry(name, '1.0.1', 'sha512-bb'));
            const empty = lockfileText({});
            // Another lockfile in the repository held the old version; this one did not.
            const result = await run(
                repositoryWith(empty, next, { base: old, head: empty }),
                fixEnv,
            );
            refusedWithoutFix(result);
        });

        it('credits only the fix that closes the interval containing the replaced version', async () => {
            const twoIntervals = (last: Array<Record<string, string>>) => [
                { introduced: '0' },
                { fixed: '0.5.0' },
                { introduced: '0.9.0' },
                ...last,
            ];
            const admitted = await fixScenario('twice-pkg', [
                osv(
                    'GHSA-twic-0001-aaaa',
                    'twice-pkg',
                    twoIntervals([{ fixed: '1.0.1' }]),
                ),
            ]);
            expect(admitted.status, admitted.output).toBe(0);
            expect(admitted.output).toContain(
                'GHSA-twic-0001-aaaa fixed in 1.0.1',
            );
            // The earlier interval's fix is at or below the candidate but closes another transition.
            refusedWithoutFix(
                await fixScenario('open-pkg', [
                    osv('GHSA-open-0001-aaaa', 'open-pkg', twoIntervals([])),
                ]),
            );
            refusedWithoutFix(
                await fixScenario('later-pkg', [
                    osv(
                        'GHSA-ltr2-0001-aaaa',
                        'later-pkg',
                        twoIntervals([{ fixed: '1.5.0' }]),
                    ),
                ]),
            );
        });

        it('refuses when the candidate sits in another entry of the advisory for this package', async () => {
            const record = osv(
                'GHSA-entr-0001-aaaa',
                'entry-pkg',
                upTo('1.0.1'),
            );
            (record['affected'] as Osv[]).push({
                package: { name: 'entry-pkg', ecosystem: 'npm' },
                ranges: [
                    {
                        type: 'SEMVER',
                        events: [{ introduced: '1.0.1' }, { fixed: '1.0.9' }],
                    },
                ],
            });
            refusedWithoutFix(await fixScenario('entry-pkg', [record]));
        });

        it('refuses an entry for this package that cannot be evaluated', async () => {
            refusedWithoutFix(
                await fixScenario('badver-pkg', [
                    osv('GHSA-badv-0001-aaaa', 'badver-pkg', [
                        { introduced: '0' },
                        { fixed: 'not-semver' },
                    ]),
                ]),
            );
            const record = osv(
                'GHSA-uneval-0001',
                'unevaluable-pkg',
                upTo('1.0.1'),
            );
            (record['affected'] as Osv[]).push({
                package: { name: 'unevaluable-pkg', ecosystem: 'npm' },
                ranges: [
                    {
                        type: 'SEMVER',
                        events: [
                            { introduced: '2.0.0' },
                            { last_affected: '2.1.0' },
                        ],
                    },
                ],
            });
            refusedWithoutFix(await fixScenario('unevaluable-pkg', [record]));
        });

        it('validates a detailed advisory record as strictly as a query record', async () => {
            const good = (name: string) =>
                osv('GHSA-dtl0-0001-aaaa', name, upTo('1.0.1'));
            const admitted = await detailScenario(
                'idonly-ok-pkg',
                'GHSA-dtl0-0001-aaaa',
                good('idonly-ok-pkg'),
            );
            expect(admitted.status, admitted.output).toBe(0);
            // Withdrawn in the detail: not credited, and with nothing else there is no fix.
            refusedWithoutFix(
                await detailScenario('idonly-gone-pkg', 'GHSA-dtl0-0002-aaaa', {
                    ...osv(
                        'GHSA-dtl0-0002-aaaa',
                        'idonly-gone-pkg',
                        upTo('1.0.1'),
                    ),
                    withdrawn: '2026-11-01T00:00:00Z',
                }),
            );
            for (const [name, id, detail] of [
                ['idonly-id-pkg', 'GHSA-dtl0-0003-aaaa', good('idonly-id-pkg')],
                [
                    'idonly-bare-pkg',
                    'GHSA-dtl0-0004-aaaa',
                    { id: 'GHSA-dtl0-0004-aaaa' },
                ],
                [
                    'idonly-shape-pkg',
                    'GHSA-dtl0-0005-aaaa',
                    { id: 'GHSA-dtl0-0005-aaaa', affected: 'all' },
                ],
            ] as Array<[string, string, unknown]>) {
                couldNotConfirm(name, await detailScenario(name, id, detail));
            }
        });

        it('refuses a young package that is new on the head', async () => {
            advisories['npm:new-pkg@1.0.0'] = [
                osv('GHSA-newp-0001-aaaa', 'new-pkg', upTo('1.0.1')),
            ];
            refusedWithoutFix(
                await runFix(
                    'new-pkg',
                    {},
                    fromRegistry('new-pkg', '1.0.1', 'sha512-bb'),
                ),
            );
        });

        it('refuses without a readable base lockfile', async () => {
            publishTimes['unbased-pkg'] = { '1.0.1': isoDaysAgo(1) };
            const noBaseRef = await run(
                lockfile(fromRegistry('unbased-pkg', '1.0.1', 'sha512-bb')),
            );
            refusedWithoutFix(noBaseRef);
            expect(noBaseRef.output).toContain(
                'base lockfile could not be read',
            );
            // A base ref that names nothing in the repository reads as unreadable.
            const badRef = await run(
                lockfile(fromRegistry('unbased-pkg', '1.0.1', 'sha512-bb')),
                { EZCLASSIFY_DEPENDENCY_AGE_BASE_REF: 'no-such-ref' },
            );
            refusedWithoutFix(badRef);
        });

        it('refuses when the given base ref shares no history with HEAD', async () => {
            const name = 'orphan-pkg';
            advisories[`npm:${name}@1.0.0`] = [
                osv('GHSA-orph-0001-aaaa', name, upTo('1.0.1')),
            ];
            advisories[`npm:${name}@1.0.1`] = CLEAN;
            publishTimes[name] = {
                '1.0.0': isoDaysAgo(90),
                '1.0.1': isoDaysAgo(1),
            };
            const file = repositoryWith(
                lockfileText(fromRegistry(name, '1.0.1', 'sha512-bb')),
                lockfileText(fromRegistry(name, '1.0.1', 'sha512-bb')),
            );
            const dir = path.dirname(file);
            const git = (...args: string[]) =>
                execFileSync(
                    'git',
                    [
                        '-c',
                        'user.name=t',
                        '-c',
                        'user.email=t@example.test',
                        '-C',
                        dir,
                        ...args,
                    ],
                    { stdio: 'ignore' },
                );
            // An unrelated branch whose tip locks the predecessor: with no
            // merge base it names no base, so its tip is not compared.
            const head = execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], {
                encoding: 'utf8',
            }).trim();
            git('checkout', '-q', '--orphan', 'unrelated');
            writeFileSync(
                file,
                lockfileText(fromRegistry(name, '1.0.0', 'sha512-aa')),
            );
            git('add', '-A');
            git('commit', '-q', '-m', 'unrelated');
            git('checkout', '-q', '-f', head);
            const result = await run(file, {
                EZCLASSIFY_DEPENDENCY_AGE_BASE_REF: 'unrelated',
            });
            refusedWithoutFix(result);
            expect(result.output).toContain('base lockfile could not be read');
        });

        it('refuses a candidate that records no integrity', async () => {
            advisories['npm:noint-pkg@1.0.0'] = [
                osv('GHSA-noin-0001-aaaa', 'noint-pkg', upTo('1.0.1')),
            ];
            refusedWithoutFix(
                await runFix(
                    'noint-pkg',
                    fromRegistry('noint-pkg', '1.0.0', 'sha512-aa'),
                    fromRegistry('noint-pkg', '1.0.1'),
                ),
            );
        });

        it('admits a young version the base lockfile already holds unchanged', async () => {
            const held = fromRegistry('held-pkg', '1.0.1', 'sha512-held');
            const result = await runFix('held-pkg', held, held);
            expect(result.status, result.output).toBe(0);
            expect(result.output).toContain(
                '1 package(s) already locked unchanged on the base',
            );
            expect(result.output).not.toContain('security fix:');
        });

        it('refuses a young version whose integrity differs from the one the base holds', async () => {
            refusedWithoutFix(
                await runFix(
                    'swapped-pkg',
                    fromRegistry('swapped-pkg', '1.0.1', 'sha512-one'),
                    fromRegistry('swapped-pkg', '1.0.1', 'sha512-two'),
                ),
            );
        });

        it('judges two artifacts of one name and version on their own identities', async () => {
            publishTimes['twin-pkg'] = { '1.0.1': isoDaysAgo(1) };
            const copy = (integrity: string) => ({
                version: '1.0.1',
                resolved: `${registry}/twin-pkg/-/twin-pkg-1.0.1.tgz`,
                integrity,
            });
            const result = await run(
                repositoryWith(
                    lockfileText({
                        'node_modules/twin-pkg': copy('sha512-same'),
                    }),
                    lockfileText({
                        'node_modules/twin-pkg': copy('sha512-other'),
                        'node_modules/host/node_modules/twin-pkg':
                            copy('sha512-same'),
                    }),
                ),
                fixEnv,
            );
            expect(result.status, result.output).toBe(1);
            expect(
                result.output.match(/twin-pkg@1\.0\.1 published/g),
            ).toHaveLength(1);
        });

        it('refuses a candidate served from another registry origin than the base', async () => {
            advisories['npm:moved-pkg@1.0.0'] = [
                osv('GHSA-movd-0001-aaaa', 'moved-pkg', upTo('1.0.1')),
            ];
            advisories['npm:moved-pkg@1.0.1'] = CLEAN;
            publishTimes['moved-pkg'] = {
                '1.0.0': isoDaysAgo(90),
                '1.0.1': isoDaysAgo(1),
            };
            const elsewhere = registry.replace('127.0.0.1', 'localhost');
            const result = await run(
                repositoryWith(
                    lockfileText(
                        fromRegistry('moved-pkg', '1.0.0', 'sha512-aa'),
                    ),
                    lockfileText({
                        'node_modules/moved-pkg': {
                            version: '1.0.1',
                            resolved: `${elsewhere}/moved-pkg/-/moved-pkg-1.0.1.tgz`,
                            integrity: 'sha512-bb',
                        },
                    }),
                ),
                fixEnv,
            );
            refusedWithoutFix(result);
        });

        it('credits an advisory only for the public registry origin and asks OSV nothing for another', async () => {
            const name = 'mirror-pkg';
            advisories[`npm:${name}@1.0.0`] = [
                osv('GHSA-mirr-0001-aaaa', name, upTo('1.0.1')),
            ];
            advisories[`npm:${name}@1.0.1`] = CLEAN;
            publishTimes[name] = {
                '1.0.0': isoDaysAgo(90),
                '1.0.1': isoDaysAgo(1),
            };
            const elsewhere = registry.replace('127.0.0.1', 'localhost');
            const at = (version: string, integrity: string) => ({
                'node_modules/mirror-pkg': {
                    version,
                    resolved: `${elsewhere}/${name}/-/${name}-${version}.tgz`,
                    integrity,
                },
            });
            const before = advisoryQueries.length;
            const result = await run(
                repositoryWith(
                    lockfileText(at('1.0.0', 'sha512-aa')),
                    lockfileText(at('1.0.1', 'sha512-bb')),
                ),
                fixEnv,
            );
            refusedWithoutFix(result);
            expect(
                advisoryQueries.slice(before).filter((q) => q.startsWith(name)),
            ).toEqual([]);
        });

        describe('entries that carry no evidence for this package', () => {
            const gitOnly = (
                id: string,
                name: string,
                extra: Osv = {},
            ): Osv => ({
                id,
                affected: [
                    {
                        package: { name, ecosystem: 'npm' },
                        ranges: [
                            {
                                type: 'GIT',
                                repo: 'https://example.test/repo',
                                events: [
                                    { introduced: '0' },
                                    { fixed: 'abcdef' },
                                ],
                            },
                        ],
                        ...extra,
                    },
                ],
            });

            it('keeps a queried package under the window on GIT-only evidence, beside a proven fix', async () => {
                refusedWithoutFix(
                    await fixScenario('gitonly-pkg', [
                        gitOnly('GHSA-gito-0001-aaaa', 'gitonly-pkg'),
                        osv(
                            'GHSA-gito-0002-aaaa',
                            'gitonly-pkg',
                            upTo('1.0.1'),
                        ),
                    ]),
                );
            });

            it('settles a GIT-only entry by its versions list', async () => {
                // Listing the replaced version applies the entry with no fix evidence.
                refusedWithoutFix(
                    await fixScenario('gitlisted-pkg', [
                        gitOnly('GHSA-gitl-0001-aaaa', 'gitlisted-pkg', {
                            versions: ['1.0.0'],
                        }),
                        osv(
                            'GHSA-gitl-0002-aaaa',
                            'gitlisted-pkg',
                            upTo('1.0.1'),
                        ),
                    ]),
                );
                // Omitting it means the entry does not apply to this change.
                const result = await fixScenario('gitother-pkg', [
                    gitOnly('GHSA-gito-0003-aaaa', 'gitother-pkg', {
                        versions: ['0.9.0'],
                    }),
                    osv('GHSA-gito-0004-aaaa', 'gitother-pkg', upTo('1.0.1')),
                ]);
                expect(result.status, result.output).toBe(0);
            });

            it('skips a GIT range beside a SEMVER range in one entry', async () => {
                const record = osv(
                    'GHSA-gits-0001-aaaa',
                    'gitside-pkg',
                    upTo('1.0.1'),
                );
                (
                    ((record['affected'] as Osv[])[0] as Osv)['ranges'] as Osv[]
                ).push({
                    type: 'GIT',
                    repo: 'https://example.test/repo',
                    events: [{ introduced: '0' }],
                });
                const result = await fixScenario('gitside-pkg', [record]);
                expect(result.status, result.output).toBe(0);
            });

            it('ignores a package-less or other-package GIT entry beside the right fix', async () => {
                const record = osv(
                    'GHSA-supp-0001-aaaa',
                    'supp-pkg',
                    upTo('1.0.1'),
                );
                (record['affected'] as Osv[]).push(
                    {
                        ranges: [
                            { type: 'GIT', events: [{ introduced: '0' }] },
                        ],
                    },
                    {
                        package: { name: 'someone-else', ecosystem: 'npm' },
                        ranges: [
                            { type: 'GIT', events: [{ introduced: '0' }] },
                        ],
                    },
                    {
                        package: { name: 'supp-pkg', ecosystem: 'PyPI' },
                        ranges: [
                            { type: 'GIT', events: [{ introduced: '0' }] },
                        ],
                    },
                );
                const result = await fixScenario('supp-pkg', [record]);
                expect(result.status, result.output).toBe(0);
            });
        });

        it('compares versions-list values as semantic versions and refuses one that is not semver', async () => {
            // Build metadata does not make the listed candidate a different version.
            refusedWithoutFix(
                await fixScenario('meta-pkg', [
                    osv('GHSA-meta-0001-aaaa', 'meta-pkg', upTo('1.0.1'), {
                        affected: { versions: ['1.0.1+build.7'] },
                    }),
                ]),
            );
            const replacedListed = await fixScenario('metaold-pkg', [
                osv('GHSA-meta-0002-aaaa', 'metaold-pkg', upTo('1.0.1'), {
                    affected: { versions: ['1.0.0+build.7'] },
                }),
            ]);
            expect(replacedListed.status, replacedListed.output).toBe(0);
            refusedWithoutFix(
                await fixScenario('junk-pkg', [
                    osv('GHSA-junk-0001-aaaa', 'junk-pkg', upTo('1.0.1'), {
                        affected: { versions: ['latest'] },
                    }),
                ]),
            );
        });

        it('judges a fix against a base lockfile on disk, which admits nothing by holding it', async () => {
            const name = 'file-pkg';
            advisories[`npm:${name}@1.0.0`] = [
                osv('GHSA-file-0001-aaaa', name, upTo('1.0.1')),
            ];
            advisories[`npm:${name}@1.0.1`] = CLEAN;
            publishTimes[name] = {
                '1.0.0': isoDaysAgo(90),
                '1.0.1': isoDaysAgo(1),
            };
            const base = lockfile(fromRegistry(name, '1.0.0', 'sha512-aa'));
            const head = lockfile(fromRegistry(name, '1.0.1', 'sha512-bb'));
            const fixed = await run(head, {
                EZCLASSIFY_DEPENDENCY_AGE_BASE_LOCKFILE: base,
            });
            expect(fixed.status, fixed.output).toBe(0);
            expect(fixed.output).toContain(
                'security fix: file-pkg@1.0.1 replaces 1.0.0; GHSA-file-0001-aaaa fixed in 1.0.1.',
            );

            publishTimes['file-held-pkg'] = { '1.0.1': isoDaysAgo(1) };
            const held = lockfile(
                fromRegistry('file-held-pkg', '1.0.1', 'sha512-held'),
            );
            const unchanged = await run(held, {
                EZCLASSIFY_DEPENDENCY_AGE_BASE_LOCKFILE: held,
            });
            refusedWithoutFix(unchanged);
            expect(unchanged.output).toContain('file-held-pkg@1.0.1');

            const missing = await run(held, {
                EZCLASSIFY_DEPENDENCY_AGE_BASE_LOCKFILE: `${held}.absent`,
            });
            refusedWithoutFix(missing);
            expect(missing.output).toContain('could not be read');
        });

        it('stops at the overall time bound when the advisory source stalls', async () => {
            const name = 'stalled-pkg';
            publishTimes[name] = {
                '1.0.0': isoDaysAgo(90),
                '1.0.1': isoDaysAgo(1),
            };
            const result = await run(
                repositoryWith(
                    lockfileText(fromRegistry(name, '1.0.0', 'sha512-aa')),
                    lockfileText(fromRegistry(name, '1.0.1', 'sha512-bb')),
                ),
                {
                    ...fixEnv,
                    EZCLASSIFY_DEPENDENCY_AGE_OVERALL_TIMEOUT_MS: '1000',
                },
            );
            expect(result.status, result.output).toBe(1);
            expect(result.output).toContain('stalled-pkg@1.0.1 was published');
            expect(result.output).toContain('the run passed its time bound');
        });

        describe('base discovery from the CI event file', () => {
            const git = (dir: string, ...args: string[]) =>
                execFileSync(
                    'git',
                    [
                        '-c',
                        'user.name=t',
                        '-c',
                        'user.email=t@example.test',
                        '-C',
                        dir,
                        ...args,
                    ],
                    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
                ).trim();

            /**
             * A shallow clone, as actions/checkout leaves one, whose origin has
             * since gained a base commit (`main`) the clone does not hold. The
             * clone's own head commit locks `head`.
             */
            function shallowClone(base: string, head: string) {
                const origin = mkdtempSync(
                    path.join(tmpdir(), 'contracts-dependency-age-origin-'),
                );
                git(origin, 'init', '-q', '-b', 'main');
                git(origin, 'commit', '-q', '--allow-empty', '-m', 'initial');
                const clone = mkdtempSync(
                    path.join(tmpdir(), 'contracts-dependency-age-clone-'),
                );
                execFileSync('git', [
                    'clone',
                    '-q',
                    '--depth=1',
                    `file://${origin}`,
                    clone,
                ]);
                writeFileSync(path.join(origin, 'package-lock.json'), base);
                git(origin, 'add', '-A');
                git(origin, 'commit', '-q', '-m', 'base');
                writeFileSync(path.join(clone, 'package-lock.json'), head);
                git(clone, 'add', '-A');
                git(clone, 'commit', '-q', '-m', 'head');
                return {
                    origin,
                    file: path.join(clone, 'package-lock.json'),
                    baseSha: git(origin, 'rev-parse', 'HEAD'),
                };
            }

            const eventFile = (event: unknown) => {
                const file = path.join(
                    mkdtempSync(
                        path.join(tmpdir(), 'contracts-dependency-age-event-'),
                    ),
                    'event.json',
                );
                writeFileSync(file, JSON.stringify(event));
                return file;
            };

            function fixture(name: string) {
                publishTimes[name] = {
                    '1.0.0': isoDaysAgo(90),
                    '1.0.1': isoDaysAgo(1),
                };
                const found = [osv('GHSA-ci00-ci00-ci00', name, upTo('1.0.1'))];
                advisories[`npm:${name}@1.0.0`] = found;
                advisories[`npm:${name}@1.0.1`] = CLEAN;
                records['GHSA-ci00-ci00-ci00'] = found[0];
                return shallowClone(
                    lockfileText(fromRegistry(name, '1.0.0', 'sha512-aa')),
                    lockfileText(fromRegistry(name, '1.0.1', 'sha512-bb')),
                );
            }

            it('fetches the pull request base commit named in the event file', async () => {
                const { file, baseSha } = fixture('pr-pkg');
                const result = await run(file, {
                    GITHUB_EVENT_PATH: eventFile({
                        pull_request: { base: { sha: baseSha } },
                    }),
                });
                expect(result.status, result.output).toBe(0);
                expect(result.output).toContain('security fix: pr-pkg@1.0.1');
            });

            it('fetches the commit the push event file names as before', async () => {
                const { file, baseSha } = fixture('push-pkg');
                const result = await run(file, {
                    GITHUB_EVENT_PATH: eventFile({ before: baseSha }),
                });
                expect(result.status, result.output).toBe(0);
                expect(result.output).toContain('security fix: push-pkg@1.0.1');
            });

            it('compares the event commit even after the base branch has advanced', async () => {
                const { origin, file, baseSha } = fixture('moving-pkg');
                // The base branch moves on to hold the very lockfile the head
                // proposes. Its tip would make the candidate "already locked".
                writeFileSync(
                    path.join(origin, 'package-lock.json'),
                    lockfileText(
                        fromRegistry('moving-pkg', '1.0.1', 'sha512-bb'),
                    ),
                );
                git(origin, 'add', '-A');
                git(origin, 'commit', '-q', '-m', 'advance');
                const result = await run(file, {
                    GITHUB_BASE_REF: 'main',
                    GITHUB_EVENT_PATH: eventFile({
                        pull_request: { base: { sha: baseSha } },
                    }),
                });
                expect(result.status, result.output).toBe(0);
                expect(result.output).toContain(
                    'security fix: moving-pkg@1.0.1',
                );
                expect(result.output).toContain(
                    'Admitted 1 security fix(es) and 0 package(s)',
                );
            });

            it('does not use GITHUB_BASE_REF without an event commit', async () => {
                const { file } = fixture('ref-pkg');
                const result = await run(file, { GITHUB_BASE_REF: 'main' });
                refusedWithoutFix(result);
                expect(result.output).toContain(
                    'base lockfile could not be read',
                );
            });

            it('ignores an all-zero or malformed before and says the base could not be read', async () => {
                const { file } = fixture('zero-pkg');
                for (const before of ['0'.repeat(40), 'not-a-sha']) {
                    const result = await run(file, {
                        GITHUB_EVENT_PATH: eventFile({ before }),
                    });
                    refusedWithoutFix(result);
                    expect(result.output).toContain('zero-pkg@1.0.1');
                    expect(result.output).toContain(
                        'base lockfile could not be read',
                    );
                }
            });

            it('refuses when the event commit cannot be fetched', async () => {
                const { file } = fixture('nofetch-pkg');
                const result = await run(file, {
                    GITHUB_EVENT_PATH: eventFile({
                        pull_request: { base: { sha: 'a'.repeat(40) } },
                    }),
                });
                refusedWithoutFix(result);
                expect(result.output).toContain(
                    'base lockfile could not be read',
                );
            });
        });
    });
});
