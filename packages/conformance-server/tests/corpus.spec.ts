import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import {
    BUNDLED_CORPUS_PATH,
    CorpusError,
    loadCorpus,
    readManifest,
    startConformanceServer,
} from '@ezclassify/conformance-server';

/**
 * The loader refuses corpora it cannot answer from unambiguously.
 *
 * A replay server that quietly picks one of two indistinguishable recordings is
 * worse than one that will not start: the SDK it is testing passes, and nobody
 * finds out which answer it was measured against.
 */

const scratch = mkdtempSync(path.join(tmpdir(), 'ezclassify-conformance-'));

function writeCorpus(name: string, cases: unknown[]): string {
    const file = path.join(scratch, `${name}.json`);
    writeFileSync(file, JSON.stringify({ cases, corpusVersion: 'v1' }));
    return file;
}

const refusal = {
    auth: { credential: 'none', deployment: 'authenticated' },
    id: 'denial.recorded',
    request: {
        headers: {},
        method: 'POST',
        path: '/v1/scheme/process',
        body: { marking: 'X' },
    },
    response: {
        body: { code: 'NOT_FOUND', message: 'Not found.' },
        headers: { 'content-type': 'application/json' },
        status: 404,
        statusDeclaredInContract: false,
    },
};

const operation = {
    auth: { credential: 'none', deployment: 'open' },
    id: 'ping.ok',
    operationId: 'getHealth',
    request: { headers: {}, method: 'GET', path: '/v1/health' },
    response: {
        body: { status: 'ok' },
        headers: { 'content-type': 'application/json' },
        status: 200,
        statusDeclaredInContract: true,
    },
};

describe('loading a corpus', () => {
    it('loads the bundled corpus and drops the recorded refusals', () => {
        const loaded = loadCorpus();
        expect(loaded.file).toBe(BUNDLED_CORPUS_PATH);
        expect(loaded.denial.response.body).toEqual({
            code: 'NOT_FOUND',
            message: 'Not found.',
        });
        expect(loaded.servable.length).toBeLessThan(loaded.cases.length);
        // Every refusal, including the one recorded on the open deployment
        // against a context route with no carrier.
        for (const entry of loaded.servable) {
            expect(entry.auth.deployment).toBe('open');
            expect(entry.response.body).not.toEqual(
                loaded.denial.response.body,
            );
        }
    });

    it('publishes the manifest the corpus was recorded against', () => {
        const manifest = readManifest() as Record<
            string,
            { digest?: string }
        > | null;
        expect(manifest?.spec?.digest).toMatch(/^sha256:/);
    });

    it('takes a corpus from a path', () => {
        const file = writeCorpus('minimal', [refusal, operation]);
        const loaded = loadCorpus(file);
        expect(loaded.file).toBe(file);
        expect(loaded.servable.map((entry) => entry.id)).toEqual(['ping.ok']);
    });

    it('refuses two cases a live request could not tell apart', () => {
        const file = writeCorpus('ambiguous', [
            refusal,
            operation,
            { ...operation, id: 'ping.also-ok' },
        ]);
        expect(() => loadCorpus(file)).toThrow(CorpusError);
        expect(() => loadCorpus(file)).toThrow(
            /ping\.ok and ping\.also-ok are the same request/,
        );
    });

    it('refuses a corpus with no recorded refusal to simulate auth with', () => {
        const file = writeCorpus('no-denial', [operation]);
        expect(() => loadCorpus(file)).toThrow(/exactly one recorded refusal/);
    });

    it('refuses a corpus with two cases under one id', () => {
        const file = writeCorpus('duplicate-id', [
            refusal,
            operation,
            {
                ...operation,
                request: { ...operation.request, path: '/v1/ready' },
            },
        ]);
        expect(() => loadCorpus(file)).toThrow(
            /two cases with the id ping\.ok/,
        );
    });

    it('accepts instants declared as assigned per call that the response holds', () => {
        const file = writeCorpus('assigned', [
            refusal,
            {
                ...operation,
                assignedPerCall: ['/at', '/list/0', '/nested/~1key'],
                response: {
                    ...operation.response,
                    body: {
                        at: '2026-01-01T00:00:00.000Z',
                        list: ['2026-01-01T00:00:00.000Z'],
                        nested: { '/key': '2026-01-01T00:00:00.000Z' },
                    },
                },
            },
        ]);
        expect(loadCorpus(file).servable.map((entry) => entry.id)).toEqual([
            'ping.ok',
        ]);
    });

    it('refuses a declaration that names anything but an instant the response holds', () => {
        const body = {
            at: '2026-01-01T00:00:00.000Z',
            list: ['2026-01-01T00:00:00.000Z'],
            nested: { at: '2026-01-01T00:00:00.000Z' },
            count: 3,
            word: 'sample',
        };
        for (const pointer of [
            '/missing',
            '/list/3',
            'at',
            '/at/deeper',
            '/nested',
            '/list',
            '/list/length',
            '/count',
            '/word',
            '',
            '/',
        ]) {
            const file = writeCorpus('assigned-not-an-instant', [
                refusal,
                {
                    ...operation,
                    assignedPerCall: [pointer],
                    response: { ...operation.response, body },
                },
            ]);
            expect(() => loadCorpus(file), pointer).toThrow(CorpusError);
            expect(() => loadCorpus(file), pointer).toThrow(
                /does not name a string member of its response body that holds an instant/,
            );
        }
        for (const declared of [[], 'at', [3]]) {
            const file = writeCorpus('assigned-malformed', [
                refusal,
                { ...operation, assignedPerCall: declared },
            ]);
            expect(() => loadCorpus(file)).toThrow(
                /assignedPerCall, which must list JSON pointers/,
            );
        }
    });

    it('refuses a corpus it cannot read', () => {
        expect(() => loadCorpus(path.join(scratch, 'absent.json'))).toThrow(
            CorpusError,
        );
    });
});

describe('serving a corpus from a path', () => {
    const started: { stop: () => Promise<void> }[] = [];

    afterAll(async () => {
        for (const server of started) await server.stop();
    });

    it('replays the override rather than the bundled corpus', async () => {
        const file = writeCorpus('override', [refusal, operation]);
        const server = await startConformanceServer({
            corpus: file,
            log: null,
            port: 0,
        });
        started.push(server);
        expect(server.corpus.file).toBe(file);
        expect(server.corpus.servable).toBe(1);

        const response = await fetch(`${server.url}/v1/health`);
        await expect(response.json()).resolves.toEqual({ status: 'ok' });
    });
});
