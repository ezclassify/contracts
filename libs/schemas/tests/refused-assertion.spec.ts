import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import { describe, expect, it } from 'vitest';

/**
 * The mark on a refused marking's facts travels on each assertion, because an
 * access check is handed assertions and nothing else of the result.
 */

const packageRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
);
const schema = JSON.parse(
    readFileSync(
        path.join(
            packageRoot,
            'generated',
            'json-schemas',
            'assertion.schema.json',
        ),
        'utf8',
    ),
) as object;
const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);

const read = {
    categoryId: 'level',
    conceptId: 'HIGH',
    confidence: 'certain',
    source: 'parse',
};

describe('the refused mark on an assertion', () => {
    it('is a flag an assertion may leave out', () => {
        expect(validate(read)).toBe(true);
        expect(validate({ ...read, refused: true })).toBe(true);
    });

    it('is nothing but a flag', () => {
        expect(validate({ ...read, refused: 'unread' })).toBe(false);
    });
});
