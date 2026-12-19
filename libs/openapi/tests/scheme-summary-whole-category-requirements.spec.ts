import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';

/**
 * A UI that talks to a remote runtime needs to know whether a whole marking
 * will be asked for particular categories, so it can prepare an author for them
 * the way it does with a local engine. The scheme summary answers that with one
 * boolean on every summary, and nothing more: which categories, and when, are
 * the scheme's rules and stay with the runtime.
 */

const PACKAGE_ROOT = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
);
const spec = JSON.parse(
    fs.readFileSync(path.join(PACKAGE_ROOT, 'openapi.json'), 'utf8'),
) as Record<string, unknown>;
const specUri =
    'https://scheme-summary-whole-categories.ezclassify.com/openapi.json';
const ajv = new Ajv2020({ strict: false, allErrors: true });
ajv.addSchema({ ...spec, $id: specUri });
const summary = ajv.compile({
    $ref: `${specUri}#/components/schemas/SchemeSummary`,
});

const base = {
    id: 'demo',
    version: '1.0.0',
    name: 'Demo',
    hasParts: true,
    referenceSurfaceLabel: { singular: 'Handbook', plural: 'Handbooks' },
};

describe('the scheme summary says whether a whole must carry categories', () => {
    it('accepts true and false', () => {
        for (const value of [true, false]) {
            expect(
                summary({ ...base, hasWholeCategoryRequirements: value }),
            ).toBe(true);
        }
    });

    it('requires the answer on every summary', () => {
        expect(summary(base)).toBe(false);
    });

    it('refuses an answer that is not a boolean', () => {
        for (const value of ['yes', 1, ['owner'], { categories: ['owner'] }]) {
            expect(
                summary({ ...base, hasWholeCategoryRequirements: value }),
            ).toBe(false);
        }
    });
});
