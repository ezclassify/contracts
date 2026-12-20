import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * The wire corpus is recorded off the real runtime and copied in here. This
 * repository does not produce it and cannot regenerate it, so what it owes
 * consumers is that the bytes it ships are well-formed and carry nothing they
 * should not.
 *
 * The credential check is the one that matters. The corpus is vendored into
 * every SDK repository; a bearer or a signed context carrier that slipped into
 * a recording would be published to all of them, and no replay could reproduce
 * it anyway.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const wireRoot = path.resolve(here, '..', 'wire', 'v1');

/**
 * The contract the manifest's `spec.digest` is taken over.
 *
 * The YAML, not the JSON. `manifest.spec` names `@ezclassify/openapi`, and that
 * package publishes both files; the digest is over `openapi.yaml`, which is the
 * artifact of record. `openapi.json` is a mechanical restatement of it and
 * hashes to something else, so a check written against the wrong one of the two
 * would never agree with the manifest.
 */
const specPath = path.resolve(here, '..', '..', 'openapi', 'openapi.yaml');

const corpusText = readFileSync(path.join(wireRoot, 'corpus.json'), 'utf8');
const corpus = JSON.parse(corpusText) as {
    corpusVersion: string;
    cases: {
        id: string;
        operationId?: string;
        auth: { deployment: string; credential: string };
        request: {
            method: string;
            path: string;
            headers: Record<string, string>;
        };
        response: {
            status: number;
            headers: Record<string, string>;
            body: unknown;
        };
        assignedPerCall?: string[];
    }[];
};

/**
 * JSON Schema cannot require a reference to an id in a sibling array. A read
 * scan match keeps its report under validation. Unread matches and ordinary
 * reports carry their own errors.
 */
function checkFixes(value: unknown, path: string): number {
    if (value === null || typeof value !== 'object') return 0;
    const report = value as {
        errors?: { id: string }[];
        validation?: { errors?: { id: string }[] };
        proposedFixes?: { resolves: string[] }[];
    };
    if (Array.isArray(report.errors)) {
        const ids = report.errors.map((issue) => issue.id);
        expect(new Set(ids).size, path).toBe(ids.length);
        for (const id of ids)
            expect(id, path).toEqual(expect.stringMatching(/.+/));
    }
    let offers = 0;
    for (const fix of report.proposedFixes ?? []) {
        const errors = report.validation?.errors ?? report.errors ?? [];
        expect(Array.isArray(fix.resolves), path).toBe(true);
        const resolved = errors.filter(({ id }) => fix.resolves.includes(id));
        expect(resolved.length, path).toBeGreaterThan(0);
        expect(
            resolved.map(({ id }) => id),
            path,
        ).toEqual(fix.resolves);
        offers++;
    }
    for (const [key, child] of Object.entries(value)) {
        offers += checkFixes(child, path + '/' + key);
    }
    return offers;
}

/** The member of `value` a JSON pointer names, or `undefined` when none. */
function member(value: unknown, pointer: string): unknown {
    if (!pointer.startsWith('/')) return undefined;
    let current = value;
    for (const raw of pointer.slice(1).split('/')) {
        const step = raw.replaceAll('~1', '/').replaceAll('~0', '~');
        if (Array.isArray(current)) {
            if (!/^(?:0|[1-9]\d*)$/.test(step)) return undefined;
            current = current[Number(step)];
        } else if (
            current !== null &&
            typeof current === 'object' &&
            Object.hasOwn(current, step)
        ) {
            current = (current as Record<string, unknown>)[step];
        } else {
            return undefined;
        }
    }
    return current;
}

const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d+Z$/;

/** The pointers a case declares as assigned per call that name no instant. */
function declaredButNotAnInstant(
    entry: (typeof corpus.cases)[number],
): string[] {
    return (entry.assignedPerCall ?? []).filter((pointer) => {
        const held = member(entry.response.body, pointer);
        return typeof held !== 'string' || !INSTANT.test(held);
    });
}
const manifest = JSON.parse(
    readFileSync(path.join(wireRoot, 'manifest.json'), 'utf8'),
) as {
    coverage: { cases: number; operationsCovered: number };
    generation: Record<string, unknown>;
    spec: { digest: string; infoVersion: string };
};

describe('wire corpus', () => {
    it('ships cases', () => {
        expect(corpus.corpusVersion).toBe('v1');
        expect(corpus.cases.length).toBeGreaterThan(0);
    });

    it('names every case exactly once', () => {
        const ids = corpus.cases.map((entry) => entry.id);
        expect(new Set(ids).size).toBe(ids.length);
    });

    it('records no credential header', () => {
        // The recording keeps `accept`, `content-type` and `if-none-match` and
        // nothing else, so a credential cannot arrive as a header without
        // breaking this.
        const carried = corpus.cases
            .flatMap((entry) =>
                Object.keys(entry.request.headers).map(
                    (name) => `${entry.id}: ${name}`,
                ),
            )
            .filter(
                (line) => !/: (accept|content-type|if-none-match)$/.test(line),
            );
        expect(carried).toEqual([]);
    });

    it('records no credential value', () => {
        const offenders: string[] = [];
        const walk = (node: unknown, at: string): void => {
            if (typeof node === 'string') {
                if (/^bearer\s/i.test(node)) offenders.push(`${at}: ${node}`);
                return;
            }
            if (Array.isArray(node)) {
                node.forEach((entry, index) => walk(entry, `${at}[${index}]`));
                return;
            }
            if (node !== null && typeof node === 'object') {
                for (const [key, value] of Object.entries(node))
                    walk(value, `${at}.${key}`);
            }
        };
        walk(corpus, '');
        expect(offenders).toEqual([]);
    });

    it('records a status for every case and a media type for every body', () => {
        for (const entry of corpus.cases) {
            expect(Number.isInteger(entry.response.status), entry.id).toBe(
                true,
            );
            // A 304 answers with no body, so it names no media type.
            expect(entry.response.headers['content-type'], entry.id).toBe(
                entry.response.status === 304 ? undefined : 'application/json',
            );
            expect(entry.response.body === null, entry.id).toBe(
                entry.response.status === 304,
            );
        }
    });

    it('holds the sample instant at every instant declared as assigned per call', () => {
        const declared = corpus.cases.filter(
            (entry) => entry.assignedPerCall !== undefined,
        );
        expect(declared.map((entry) => entry.id)).toContain(
            'ctx-document-decision.accepted',
        );
        for (const entry of declared) {
            expect(entry.assignedPerCall!.length, entry.id).toBeGreaterThan(0);
            expect(declaredButNotAnInstant(entry), entry.id).toEqual([]);
            for (const pointer of entry.assignedPerCall!) {
                expect(member(entry.response.body, pointer), entry.id).toBe(
                    '2026-01-01T00:00:00.000Z',
                );
            }
        }
    });

    it('finds a declaration that names no instant (negative control)', () => {
        const [first] = corpus.cases;
        const body = { at: '2026-01-01T00:00:00.000Z', list: ['x'], n: 1 };
        const declared = (pointers: string[]) =>
            declaredButNotAnInstant({
                ...first!,
                assignedPerCall: pointers,
                response: { ...first!.response, body },
            });
        expect(declared(['/at'])).toEqual([]);
        expect(
            declared([
                '/absent',
                '/list',
                '/list/length',
                '/list/0',
                '/n',
                '/',
            ]),
        ).toEqual(['/absent', '/list', '/list/length', '/list/0', '/n', '/']);
    });

    it('agrees with the manifest it was recorded with', () => {
        expect(manifest.coverage.cases).toBe(corpus.cases.length);
        expect(manifest.spec.digest).toMatch(/^sha256:[0-9a-f]{64}$/);
        const covered = new Set(
            corpus.cases.map((entry) => entry.operationId).filter(Boolean),
        );
        expect(covered.size).toBe(manifest.coverage.operationsCovered);
    });

    /**
     * The pin, and the only thing that enforces it. Nothing regenerates the
     * corpus from this side, so a contract edit that lands here leaves the
     * recordings describing a wire that no longer exists, and the replay server
     * makes that worse: it validates incoming requests against the current
     * contract while answering them out of the older recording. Refreshing the
     * corpus is a separate recording step, so it needs a gate that goes red
     * when someone changes the contract and forgets.
     */
    it('resolves fixes only against their own report in error order', () => {
        let offers = 0;
        for (const entry of corpus.cases) {
            offers += checkFixes(entry.response.body, entry.id);
        }
        expect(offers).toBeGreaterThan(0);
    });

    it('distinguishes two errors of the same kind and rejects a foreign id', () => {
        const errors = [
            { id: 'a', kind: 'rule', ruleId: 'same' },
            { id: 'b', kind: 'rule', ruleId: 'same' },
        ];
        const match = (resolves: string[]) => ({
            validation: { errors },
            proposedFixes: [{ resolves }],
        });
        expect(checkFixes(match(['b']), 'match')).toBe(1);
        expect(() => checkFixes(match(['b', 'a']), 'match')).toThrow();
        expect(() => checkFixes(match(['a', 'a']), 'match')).toThrow();
        expect(() =>
            checkFixes(
                { results: [match(['c']), { errors: [{ id: 'c' }] }] },
                'scan',
            ),
        ).toThrow();
    });

    it('was recorded against the contract this repository ships', () => {
        const digest = createHash('sha256')
            .update(readFileSync(specPath))
            .digest('hex');
        expect(manifest.spec.digest).toBe(`sha256:${digest}`);
    });

    /**
     * The manifest travels further than the repository that records it: this
     * package is Apache-2.0 and is vendored into every SDK mirror. A field
     * naming a private repository, or a command that runs inside it, publishes
     * internal layout to readers who can neither read nor run either. The
     * recorder emits the neutral form; this is the public side of the same
     * line.
     */
    it('names no private repository or internal command', () => {
        expect(Object.keys(manifest.generation).sort()).toEqual([
            'contractVersion',
            'generator',
            'generatorDigest',
        ]);
        const serialized = JSON.stringify(manifest.generation);
        expect(serialized).not.toMatch(/ezclassify\/runtime/);
        expect(serialized).not.toMatch(/rest-api/);
        expect(serialized).not.toMatch(/npm run/);
    });

    it('carries the constant refusal the wire answers an unauthenticated request with', () => {
        const refusals = corpus.cases.filter(
            (entry) =>
                entry.auth.deployment === 'authenticated' &&
                entry.auth.credential === 'none' &&
                entry.response.status === 404,
        );
        expect(refusals).toHaveLength(1);
    });
});
