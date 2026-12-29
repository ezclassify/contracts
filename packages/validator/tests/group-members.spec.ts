import { describe, expect, it } from 'vitest';

// @ts-expect-error: the validator is plain ESM JavaScript with no types.
import { validateDocument } from '../src/index.mjs';

/**
 * A group is its members wherever a reader is compared with a marking, so a
 * member that does not exist is refused rather than dropped.
 */

/** Parsed YAML that each case reshapes freely. */
type Doc = any;

function site(id: string, members?: string[]): Doc {
    return {
        id,
        name: id,
        categories: ['site'],
        views: { default: id },
        ...(members && { members }),
    };
}

function schemeOf(concepts: Doc[], extra: Doc = {}): Doc {
    return {
        scheme: {
            id: 'river-survey',
            name: 'River survey',
            version: '1.0.0',
            description: 'Sites of a river survey.',
            default_scope: 'line',
            scopes: [{ id: 'line', label: 'Line' }],
            data: {
                categories: [
                    {
                        id: 'site',
                        label: 'Site',
                        position: 0,
                        rollup: 'union',
                    },
                ],
                concepts,
            },
            render: {
                default: 'line',
                formats: [
                    {
                        id: 'line',
                        mode: 'inline',
                        surface: 'line',
                        separator: '//',
                        fields: [{ category: 'site', separator: ', ' }],
                    },
                ],
            },
            ...extra,
        },
    };
}

describe('the members a group lists', () => {
    it('accepts concepts of the scheme, other groups included', () => {
        const result = validateDocument(
            schemeOf([
                site('SOUTH'),
                site('COAST', ['SOUTH']),
                site('REGION', ['COAST']),
                site('OUTPOST'),
            ]),
        );
        expect(result.errors).toEqual([]);
    });

    it('refuses a member that does not exist, expandable or not', () => {
        for (const expandable of [undefined, true]) {
            const coast = { ...site('COAST', ['SOUTH', 'WEST']), expandable };
            if (expandable === undefined) delete coast.expandable;
            const result = validateDocument(schemeOf([site('SOUTH'), coast]));
            expect(result.ok).toBe(false);
            expect(result.errors).toMatchObject([
                {
                    id: 'plan/unresolved-reference',
                    path: '/scheme/data/concepts/1/members/1',
                },
            ]);
        }
    });

    it('leaves a member a layer inherits to the composed scheme', () => {
        const result = validateDocument(
            schemeOf([site('COAST', ['SOUTH'])], {
                type: 'layer',
                layer: { base: 'base-survey@1.0.0' },
            }),
        );
        expect(result.errors).toEqual([]);
    });
});
