import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';

/**
 * Describing a crosswalk answers with what its handbook prints. Each side of a
 * mapping is text the engine writes from the schemes' own names, and what picks
 * a selection candidate is one sentence. Nothing in the answer is a category or
 * concept id or a structured condition a program could load back in as the
 * crosswalk.
 */

const PACKAGE_ROOT = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
);
const spec = JSON.parse(
    fs.readFileSync(path.join(PACKAGE_ROOT, 'openapi.json'), 'utf8'),
) as Record<string, unknown>;
const specUri =
    'https://crosswalk-describe-handbook.ezclassify.com/openapi.json';
const ajv = new Ajv2020({ strict: false, allErrors: true });
ajv.addSchema({ ...spec, $id: specUri });
const describeBody = ajv.compile({
    $ref: `${specUri}#/components/schemas/CtxCrosswalkDescribeResponseBody`,
});

const mapping = {
    id: 'handling-open',
    source: 'Handling: Open',
    targets: ['Audience: Everyone'],
    disposition: 'carry',
    reason: 'Open handling means anyone may read it in the partner scheme.',
};

const selection = {
    id: 'shared-audience',
    strategy: 'first-match',
    candidates: [
        {
            id: 'staff-and-partners',
            disposition: 'carry',
            trigger:
                'When Audience: Staff and Audience: Partners are both present',
            targets: ['Audience: Joint'],
            reason: 'Staff and partners together are the joint audience.',
        },
        {
            id: 'otherwise',
            disposition: 'review',
            trigger: 'Otherwise',
            reason: 'Any other mix of audiences needs a reviewer.',
        },
    ],
};

const crosswalk = (
    mappings: unknown[] = [mapping],
    selections: unknown[] = [selection],
) => ({
    crosswalks: [
        {
            id: 'internal-to-partner',
            version: '1.0.0',
            name: 'Internal to partner',
            source: 'internal',
            target: 'partner',
            mappings,
            selections,
        },
    ],
});

describe('a described crosswalk is what its handbook prints', () => {
    it('accepts mappings and selections written as text', () => {
        expect(describeBody(crosswalk())).toBe(true);
    });

    it('accepts a mapping with no targets and a copied value', () => {
        expect(
            describeBody(
                crosswalk([
                    {
                        id: 'handling-closed',
                        source: 'Handling: Closed',
                        disposition: 'omit',
                        reason: 'Closed handling has no partner equivalent.',
                    },
                    {
                        ...mapping,
                        id: 'review-date',
                        source: 'Review date: Date (2030-01-01)',
                        targets: ['Review date: Date (value copied)'],
                    },
                ]),
            ),
        ).toBe(true);
    });

    it('refuses a mapping side written as category and concept ids', () => {
        expect(
            describeBody(
                crosswalk([
                    {
                        ...mapping,
                        source: { categoryId: 'handling', conceptId: 'OPEN' },
                    },
                ]),
            ),
        ).toBe(false);
        expect(
            describeBody(
                crosswalk([
                    {
                        ...mapping,
                        targets: [
                            { categoryId: 'audience', conceptId: 'EVERYONE' },
                        ],
                    },
                ]),
            ),
        ).toBe(false);
    });

    it('requires every candidate to say in a sentence when it is chosen', () => {
        const [first, second] = selection.candidates;
        const withoutTrigger = { ...first } as Record<string, unknown>;
        delete withoutTrigger.trigger;
        expect(
            describeBody(
                crosswalk(
                    [],
                    [{ ...selection, candidates: [withoutTrigger, second] }],
                ),
            ),
        ).toBe(false);
        expect(
            describeBody(
                crosswalk(
                    [],
                    [
                        {
                            ...selection,
                            candidates: [
                                {
                                    ...first,
                                    trigger: {
                                        all: [
                                            {
                                                categoryId: 'audience',
                                                conceptId: 'STAFF',
                                            },
                                        ],
                                    },
                                },
                                second,
                            ],
                        },
                    ],
                ),
            ),
        ).toBe(false);
    });
});
