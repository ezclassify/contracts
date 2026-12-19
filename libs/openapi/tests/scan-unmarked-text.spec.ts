import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';

/**
 * A host that scans one field of a form holds the rest of the document
 * elsewhere, and a scheme can require part markings depending on it. The scan
 * request carries those outside markings in `document`, and the scan answer
 * reports the text no part marking governs in `unmarked`. These checks hold the
 * published document to that shape: the request stays closed at every level,
 * and every scan answer carries `unmarked`, so a host never has to tell an
 * absent list from an empty one.
 */

const PACKAGE_ROOT = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
);
const spec = JSON.parse(
    fs.readFileSync(path.join(PACKAGE_ROOT, 'openapi.json'), 'utf8'),
) as Record<string, unknown>;
const specUri = 'https://scan-unmarked-text.ezclassify.com/openapi.json';
const ajv = new Ajv2020({ strict: false, allErrors: true });
ajv.addSchema({ ...spec, $id: specUri });

const validator = (name: string) =>
    ajv.compile({ $ref: `${specUri}#/components/schemas/${name}` });
const request = validator('CtxSchemeScanRequestBody');
const response = validator('ScanResponseBody');

const limits = { status: 'complete', regionsFound: 1 };

describe('the scan request carries the markings outside the text', () => {
    it('accepts a request without document, as text that is the whole document', () => {
        expect(request({ text: 'Body text.' })).toBe(true);
    });

    it('accepts a whole, parts, both, or neither', () => {
        for (const document of [
            {},
            { whole: 'LEVEL-HIGH' },
            { parts: ['(H)', '(L)'] },
            { parts: [] },
            { whole: 'LEVEL-HIGH', parts: ['(H)'] },
        ]) {
            expect(request({ text: 'Body text.', document })).toBe(true);
        }
    });

    it('refuses a field document does not declare', () => {
        expect(
            request({ text: 'Body text.', document: { wholes: ['HIGH'] } }),
        ).toBe(false);
    });

    it('refuses a whole that is not text and parts that are not a list of text', () => {
        expect(request({ text: 'x', document: { whole: ['HIGH'] } })).toBe(
            false,
        );
        expect(request({ text: 'x', document: { parts: '(H)' } })).toBe(false);
        expect(request({ text: 'x', document: { parts: [1] } })).toBe(false);
        expect(request({ text: 'x', document: 'LEVEL-HIGH' })).toBe(false);
    });
});

describe('every scan answer reports the text no part marking governs', () => {
    it('accepts an empty list and spans', () => {
        expect(
            response({ results: [], unread: [], unmarked: [], limits }),
        ).toBe(true);
        expect(
            response({
                results: [],
                unread: [],
                unmarked: [
                    { start: 0, end: 10 },
                    { start: 12, end: 40 },
                ],
                limits,
            }),
        ).toBe(true);
    });

    it('requires unmarked on every answer', () => {
        expect(response({ results: [], unread: [], limits })).toBe(false);
    });

    it('holds a span to integer start and end', () => {
        expect(
            response({
                results: [],
                unread: [],
                unmarked: [{ start: 0 }],
                limits,
            }),
        ).toBe(false);
        expect(
            response({
                results: [],
                unread: [],
                unmarked: [{ start: 0.5, end: 3 }],
                limits,
            }),
        ).toBe(false);
    });
});
