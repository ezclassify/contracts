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
const advisories: Record<string, Array<Record<string, string>>> = {};
let server: Server;
let registry: string;

function isoDaysAgo(days: number): string {
    return new Date(Date.now() - days * DAY_MS).toISOString();
}

beforeAll(async () => {
    server = createServer((request, response) => {
        if (request.method === 'POST' && request.url === '/v1/query') {
            let text = '';
            request.on('data', (chunk) => (text += String(chunk)));
            request.on('end', () => {
                const { version, package: pkg } = JSON.parse(text) as {
                    version: string;
                    package: { name: string; ecosystem: string };
                };
                if (pkg.name.startsWith('down-')) {
                    response.writeHead(500).end('{}');
                    return;
                }
                response.writeHead(200, { 'content-type': 'application/json' });
                if (pkg.name.startsWith('garbled-')) {
                    response.end('{"vulns":"none"}');
                    return;
                }
                response.end(
                    JSON.stringify({
                        vulns:
                            advisories[
                                `${pkg.ecosystem}:${pkg.name}@${version}`
                            ] ?? [],
                    }),
                );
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
function repositoryWith(base: string, head: string): string {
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
    for (const text of [base, head]) {
        writeFileSync(path.join(dir, 'package-lock.json'), text);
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
        const fixEnv = { EZCLASSIFY_DEPENDENCY_AGE_BASE_REF: 'HEAD~1' };

        /**
         * Run over a repository whose base locks `base` and whose head locks
         * `head`.
         */
        function runFix(
            name: string,
            base: Record<string, unknown>,
            head: Record<string, unknown>,
        ) {
            publishTimes[name] = {
                '1.0.0': isoDaysAgo(90),
                '1.0.1': isoDaysAgo(1),
            };
            return run(
                repositoryWith(lockfileText(base), lockfileText(head)),
                fixEnv,
            );
        }

        it('admits a young version that clears an advisory on the version it replaces', async () => {
            advisories['npm:fix-pkg@1.0.0'] = [
                { id: 'GHSA-aaaa-bbbb-cccc' },
                { id: 'GHSA-dddd-eeee-ffff' },
            ];
            const result = await runFix(
                'fix-pkg',
                fromRegistry('fix-pkg', '1.0.0'),
                fromRegistry('fix-pkg', '1.0.1'),
            );
            expect(result.status, result.output).toBe(0);
            expect(result.output).toContain(
                'security fix: fix-pkg@1.0.1 replaces 1.0.0 and clears GHSA-aaaa-bbbb-cccc, GHSA-dddd-eeee-ffff.',
            );
            expect(result.output).toContain('Admitted 1 security fix(es)');
        });

        it('refuses a young version when the version it replaces has no advisory', async () => {
            const result = await runFix(
                'clean-pkg',
                fromRegistry('clean-pkg', '1.0.0'),
                fromRegistry('clean-pkg', '1.0.1'),
            );
            expect(result.status, result.output).toBe(1);
            expect(result.output).toContain('clean-pkg@1.0.1');
        });

        it('refuses a young version that still has an advisory of its own', async () => {
            advisories['npm:still-pkg@1.0.0'] = [{ id: 'GHSA-1111-2222-3333' }];
            advisories['npm:still-pkg@1.0.1'] = [{ id: 'GHSA-1111-2222-3333' }];
            const result = await runFix(
                'still-pkg',
                fromRegistry('still-pkg', '1.0.0'),
                fromRegistry('still-pkg', '1.0.1'),
            );
            expect(result.status, result.output).toBe(1);
            expect(result.output).not.toContain('security fix:');
        });

        it('refuses a young package that is new on the head', async () => {
            advisories['npm:new-pkg@1.0.0'] = [{ id: 'GHSA-4444-5555-6666' }];
            const result = await runFix(
                'new-pkg',
                {},
                fromRegistry('new-pkg', '1.0.1'),
            );
            expect(result.status, result.output).toBe(1);
            expect(result.output).not.toContain('security fix:');
        });

        it('refuses without a readable base lockfile', async () => {
            advisories['npm:unbased-pkg@1.0.0'] = [
                { id: 'GHSA-7777-8888-9999' },
            ];
            publishTimes['unbased-pkg'] = { '1.0.1': isoDaysAgo(1) };
            const noBaseRef = await run(
                lockfile(fromRegistry('unbased-pkg', '1.0.1')),
            );
            expect(noBaseRef.status, noBaseRef.output).toBe(1);
            // A base ref that names nothing in the repository reads as unreadable.
            const badRef = await run(
                lockfile(fromRegistry('unbased-pkg', '1.0.1')),
                { EZCLASSIFY_DEPENDENCY_AGE_BASE_REF: 'no-such-ref' },
            );
            expect(badRef.status, badRef.output).toBe(1);
            expect(`${noBaseRef.output}${badRef.output}`).not.toContain(
                'security fix:',
            );
        });

        it('ignores a withdrawn advisory on the version it replaces', async () => {
            advisories['npm:withdrawn-pkg@1.0.0'] = [
                {
                    id: 'GHSA-aaaa-0000-bbbb',
                    withdrawn: '2026-11-01T00:00:00Z',
                },
            ];
            const result = await runFix(
                'withdrawn-pkg',
                fromRegistry('withdrawn-pkg', '1.0.0'),
                fromRegistry('withdrawn-pkg', '1.0.1'),
            );
            expect(result.status, result.output).toBe(1);
            expect(result.output).not.toContain('security fix:');
        });

        it('fails and names the package when the advisory source is down or malformed', async () => {
            for (const name of ['down-pkg', 'garbled-pkg']) {
                const result = await runFix(
                    name,
                    fromRegistry(name, '1.0.0'),
                    fromRegistry(name, '1.0.1'),
                );
                expect(result.status, result.output).toBe(1);
                expect(result.output).toContain(`${name}@1.0.1 was published`);
                expect(result.output).toContain(
                    'the advisory source could not confirm a security fix',
                );
            }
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
            const result = await runFix(
                'swapped-pkg',
                fromRegistry('swapped-pkg', '1.0.1', 'sha512-one'),
                fromRegistry('swapped-pkg', '1.0.1', 'sha512-two'),
            );
            expect(result.status, result.output).toBe(1);
            expect(result.output).toContain('swapped-pkg@1.0.1');
        });
        describe('base discovery from the CI environment', () => {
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
             * clone's own head commit locks `head`. Returns the clone's
             * lockfile path and the base commit's sha.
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
                    file: path.join(clone, 'package-lock.json'),
                    baseSha: git(origin, 'rev-parse', 'HEAD'),
                };
            }

            const eventFile = (before: string) => {
                const file = path.join(
                    mkdtempSync(
                        path.join(tmpdir(), 'contracts-dependency-age-event-'),
                    ),
                    'event.json',
                );
                writeFileSync(file, JSON.stringify({ before }));
                return file;
            };

            function fixture(name: string) {
                publishTimes[name] = {
                    '1.0.0': isoDaysAgo(90),
                    '1.0.1': isoDaysAgo(1),
                };
                advisories[`npm:${name}@1.0.0`] = [
                    { id: 'GHSA-ci00-ci00-ci00' },
                ];
                return shallowClone(
                    lockfileText(fromRegistry(name, '1.0.0')),
                    lockfileText(fromRegistry(name, '1.0.1')),
                );
            }

            it('fetches the pull request target branch named by GITHUB_BASE_REF', async () => {
                const { file } = fixture('pr-pkg');
                const result = await run(file, { GITHUB_BASE_REF: 'main' });
                expect(result.status, result.output).toBe(0);
                expect(result.output).toContain('security fix: pr-pkg@1.0.1');
            });

            it('fetches the commit the push event file names as before', async () => {
                const { file, baseSha } = fixture('push-pkg');
                const result = await run(file, {
                    GITHUB_EVENT_PATH: eventFile(baseSha),
                });
                expect(result.status, result.output).toBe(0);
                expect(result.output).toContain('security fix: push-pkg@1.0.1');
            });

            it('ignores an all-zero before and says the base could not be read', async () => {
                const { file } = fixture('zero-pkg');
                const result = await run(file, {
                    GITHUB_EVENT_PATH: eventFile('0'.repeat(40)),
                });
                expect(result.status, result.output).toBe(1);
                expect(result.output).toContain('zero-pkg@1.0.1');
                expect(result.output).toContain(
                    'base lockfile could not be read',
                );
            });

            it('refuses when the base cannot be fetched', async () => {
                const { file } = fixture('nofetch-pkg');
                const result = await run(file, {
                    GITHUB_BASE_REF: 'no-such-branch',
                });
                expect(result.status, result.output).toBe(1);
                expect(result.output).toContain('nofetch-pkg@1.0.1');
                expect(result.output).toContain(
                    'base lockfile could not be read',
                );
                expect(result.output).not.toContain('security fix:');
            });
        });
    });
});
