import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';

/**
 * A UI that talks to a remote runtime tells an author that a whole is required,
 * or which categories it must carry, from the scheme summary alone. The summary
 * therefore carries the scheme's marking requirements in the form a local
 * engine's scheme view does: each role always, never, or while a condition or a
 * presence test holds, with the whole's category requirements beside them.
 * These checks hold the published document to that shape, and to the summary
 * always carrying it, so a client never has to tell an unknown requirement from
 * an absent one.
 */

const PACKAGE_ROOT = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
);
const spec = JSON.parse(
    fs.readFileSync(path.join(PACKAGE_ROOT, 'openapi.json'), 'utf8'),
) as Record<string, unknown>;
const specUri =
    'https://scheme-summary-requirements.ezclassify.com/openapi.json';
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

/** A part that holds a restricted concept, asked of every part as a contributor. */
const somePartRestricted = {
    target: 'contributors',
    quantifier: 'any',
    all: [{ category: 'level', operator: 'has_concept', value: 'RESTRICTED' }],
};

describe('the scheme summary carries the marking requirements', () => {
    it('accepts requirements fixed per role', () => {
        expect(
            summary({
                ...base,
                markingRequirements: { whole: true, part: false },
            }),
        ).toBe(true);
    });

    it('accepts a scheme with no parts, which states no part requirement', () => {
        expect(
            summary({
                ...base,
                hasParts: false,
                markingRequirements: { whole: false },
            }),
        ).toBe(true);
    });

    it('accepts a requirement that holds while a condition or a presence test holds', () => {
        expect(
            summary({
                ...base,
                partScope: 'paragraph',
                markingRequirements: {
                    whole: { when: { present: 'part' } },
                    part: { when: somePartRestricted },
                },
            }),
        ).toBe(true);
        expect(
            summary({
                ...base,
                markingRequirements: {
                    whole: {
                        when: [
                            {
                                category: 'level',
                                operator: 'min_rank',
                                value: 2,
                            },
                        ],
                    },
                },
            }),
        ).toBe(true);
    });

    it('accepts the categories a whole must carry, with their conditions', () => {
        expect(
            summary({
                ...base,
                markingRequirements: {
                    whole: true,
                    part: true,
                    wholeCategories: [
                        {
                            documentOnly: true,
                            categories: ['owner', 'reason'],
                            when: somePartRestricted,
                        },
                        {
                            categories: ['owner'],
                            when: [
                                { category: 'level', operator: 'has_content' },
                            ],
                        },
                    ],
                },
            }),
        ).toBe(true);
    });

    it('requires the requirements on every summary', () => {
        expect(summary(base)).toBe(false);
    });

    it('requires a whole requirement', () => {
        expect(summary({ ...base, markingRequirements: { part: true } })).toBe(
            false,
        );
    });

    it('refuses a requirement that is neither fixed nor conditional', () => {
        expect(
            summary({ ...base, markingRequirements: { whole: 'always' } }),
        ).toBe(false);
        expect(
            summary({
                ...base,
                markingRequirements: { whole: { when: 'part' } },
            }),
        ).toBe(false);
    });

    it('refuses a category requirement without categories or a condition', () => {
        expect(
            summary({
                ...base,
                markingRequirements: {
                    whole: true,
                    wholeCategories: [{ categories: ['owner'] }],
                },
            }),
        ).toBe(false);
        expect(
            summary({
                ...base,
                markingRequirements: {
                    whole: true,
                    wholeCategories: [{ when: somePartRestricted }],
                },
            }),
        ).toBe(false);
    });

    it('names how far a part marking reaches with the scheme words only', () => {
        expect(
            summary({
                ...base,
                partScope: 'until-next',
                markingRequirements: { whole: true, part: true },
            }),
        ).toBe(true);
        expect(
            summary({
                ...base,
                partScope: 'section',
                markingRequirements: { whole: true, part: true },
            }),
        ).toBe(false);
    });
});
