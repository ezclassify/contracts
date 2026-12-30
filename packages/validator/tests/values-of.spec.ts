import { describe, expect, it } from 'vitest';

// @ts-expect-error: the validator is plain ESM JavaScript with no types.
import { RULE_DIAGNOSTICS, validateDocument } from '../src/index.mjs';

/**
 * A `values_of` rule requires every value of one category in another. A scheme
 * whose two categories could never satisfy it is refused before any marking is
 * checked.
 */

/** Parsed YAML that each case reshapes freely. */
type Doc = any;

const TEAM = ['owners', 'shared_with'];

function concept(id: string, categories: string[], extra: Doc = {}): Doc {
    return { id, name: id, categories, views: { default: id }, ...extra };
}

const RULE = {
    id: 'owners-can-see-it',
    action: 'require',
    target: { values_of: 'owners' },
    category: 'shared_with',
    message: 'Share with every owner.',
};

function schemeOf(
    rule: Doc = RULE,
    concepts: Doc[] = [concept('ATLAS', TEAM), concept('BIRCH', TEAM)],
    extra: Doc = {},
): Doc {
    return {
        scheme: {
            id: 'project-sharing',
            name: 'Project sharing',
            version: '1.0.0',
            description: 'Who owns a project and who can see it.',
            default_scope: 'line',
            scopes: [{ id: 'line', label: 'Line' }],
            data: {
                categories: [
                    {
                        id: 'stage',
                        label: 'Stage',
                        single: true,
                        rollup: 'max',
                    },
                    { id: 'owners', label: 'Owners', rollup: 'union' },
                    {
                        id: 'shared_with',
                        label: 'Shared With',
                        rollup: 'intersection',
                    },
                ],
                concepts: [
                    concept('DRAFT', ['stage'], { rank: 0 }),
                    ...concepts,
                ],
                ...extra.data,
            },
            render: {
                default: 'line',
                formats: [
                    {
                        id: 'line',
                        mode: 'inline',
                        surface: 'line',
                        separator: '//',
                        fields: [
                            { category: 'stage' },
                            {
                                category: 'owners',
                                prefix: 'OWNERS ',
                                separator: ', ',
                            },
                            {
                                category: 'shared_with',
                                prefix: 'SHARED WITH ',
                                separator: ', ',
                            },
                        ],
                    },
                ],
            },
            rules: [rule],
            ...extra.scheme,
        },
    };
}

const LAYER = { scheme: { type: 'layer', layer: { base: 'sharing@1.0.0' } } };

/** The findings that carry a stable id: the ones written for an author. */
const findings = (document: Doc) =>
    validateDocument(document).errors.filter((one: { id?: string }) => one.id);

describe('a rule that requires the values of a category in another', () => {
    it('is accepted', () => {
        expect(validateDocument(schemeOf()).errors).toEqual([]);
    });

    it('is refused without a category', () => {
        const { category: _, ...nowhere } = RULE;
        for (const rule of [nowhere, { ...RULE, category: '' }]) {
            expect(findings(schemeOf(rule))).toEqual([
                {
                    id: RULE_DIAGNOSTICS.VALUES_OF_WITHOUT_CATEGORY,
                    path: '/scheme/rules/0',
                    message:
                        'rule `owners-can-see-it` uses `values_of` without a `category`. Name the category that must also hold the values of `owners`.',
                },
            ]);
        }
    });

    it('is refused with a second selector', () => {
        const target = { values_of: 'owners', children_of: 'ATLAS' };
        expect(findings(schemeOf({ ...RULE, target }))).toEqual([
            {
                id: RULE_DIAGNOSTICS.SEVERAL_SELECTORS,
                path: '/scheme/rules/0/target',
                message:
                    'rule `owners-can-see-it` has `children_of` and `values_of` in one `target`. A target holds one selector, so write a rule for each.',
            },
        ]);
    });

    it.each(['forbid', 'require_any', 'restrict', 'add', 'expand_group'])(
        'is refused on %s',
        (action) => {
            expect(findings(schemeOf({ ...RULE, action }))).toEqual([
                {
                    id: RULE_DIAGNOSTICS.SELECTOR_NOT_TAKEN,
                    path: '/scheme/rules/0/target',
                    message: `rule \`owners-can-see-it\` uses \`values_of\` with \`${action}\`, which does not take it. Use \`values_of\` with \`require\`, or list the targets.`,
                },
            ]);
        },
    );

    it('is refused when it names one category twice', () => {
        for (const extra of [{}, LAYER])
            expect(
                findings(
                    schemeOf({ ...RULE, category: 'owners' }, undefined, extra),
                ),
            ).toEqual([
                {
                    id: RULE_DIAGNOSTICS.VALUES_OF_SAME_CATEGORY,
                    path: '/scheme/rules/0/category',
                    message:
                        'rule `owners-can-see-it` requires the values of `owners` in `owners`, which always holds them. Name a different `category`.',
                },
            ]);
    });

    it('is refused when either category does not exist', () => {
        const rule = {
            ...RULE,
            target: { values_of: 'editors' },
            category: 'readers',
        };
        expect(findings(schemeOf(rule))).toEqual([
            {
                id: RULE_DIAGNOSTICS.VALUES_OF_UNKNOWN_CATEGORY,
                path: '/scheme/rules/0/target/values_of',
                message:
                    'rule `owners-can-see-it` names `editors`, which is not a category of this scheme.',
            },
            {
                id: RULE_DIAGNOSTICS.VALUES_OF_UNKNOWN_CATEGORY,
                path: '/scheme/rules/0/category',
                message:
                    'rule `owners-can-see-it` names `readers`, which is not a category of this scheme.',
            },
        ]);
    });

    it('is refused when its category holds only one value', () => {
        const concepts = [concept('ATLAS', ['owners', 'stage'], { rank: 1 })];
        expect(
            findings(schemeOf({ ...RULE, category: 'stage' }, concepts)),
        ).toEqual([
            {
                id: RULE_DIAGNOSTICS.VALUES_OF_SINGLE_CATEGORY,
                path: '/scheme/rules/0/category',
                message:
                    'rule `owners-can-see-it` requires the values of `owners` in `stage`, which holds only one value. Name a category that can hold several.',
            },
        ]);
    });

    const APART = [
        concept('ATLAS', ['owners']),
        concept('ARCHIVE', ['shared_with']),
    ];

    it('is refused when no concept belongs to both categories', () => {
        expect(findings(schemeOf(RULE, APART))).toEqual([
            {
                id: RULE_DIAGNOSTICS.VALUES_OF_NOTHING_SHARED,
                path: '/scheme/rules/0',
                message:
                    'rule `owners-can-see-it` requires the values of `owners` in `shared_with`, but no concept belongs to both. Add `shared_with` to the `categories` of the concepts that can be in either.',
            },
        ]);
    });

    it('leaves concepts an import supplies to the runtime', () => {
        const document = schemeOf(RULE, APART);
        document.scheme.data.concept_imports = [
            {
                id: 'teams',
                attribution: { name: 'Teams', license: 'proprietary' },
                records: [{ code: 'BIRCH' }],
                mapping: {
                    concept: {
                        id: 'code',
                        categories: ["'owners'", "'shared_with'"],
                    },
                },
            },
        ];
        expect(validateDocument(document).errors).toEqual([]);
    });

    it('accepts categories that share only some concepts', () => {
        const some = [...APART, concept('BIRCH', TEAM)];
        expect(findings(schemeOf(RULE, some))).toEqual([]);
    });

    it('is refused when a concept in both takes typed text', () => {
        const typed = concept('OTHER', TEAM, {
            views: { default: '{value}' },
            text_input: { label: 'Team' },
        });
        expect(
            findings(schemeOf(RULE, [concept('ATLAS', TEAM), typed])),
        ).toContainEqual({
            id: RULE_DIAGNOSTICS.VALUES_OF_TYPED_TEXT,
            path: '/scheme/rules/0',
            message:
                'rule `owners-can-see-it` requires the values of `owners` in `shared_with`, and `OTHER` belongs to both and takes typed text. A fix adds a concept and could not carry the text, so `OTHER` can belong to only one of them.',
        });
    });

    it('leaves what a layer inherits to the composed scheme', () => {
        const rule = { ...RULE, category: 'readers' };
        expect(findings(schemeOf(rule, undefined, LAYER))).toEqual([]);
        expect(findings(schemeOf(RULE, APART, LAYER))).toEqual([]);
    });
});

describe('a rule that names the children of a concept', () => {
    it.each(['require', 'add', 'expand_group'])(
        'is refused on %s',
        (action) => {
            const target = { children_of: 'ATLAS' };
            const rule = { ...RULE, action, target };
            if (action === 'require') delete (rule as Doc).category;
            expect(findings(schemeOf(rule))).toEqual([
                {
                    id: RULE_DIAGNOSTICS.SELECTOR_NOT_TAKEN,
                    path: '/scheme/rules/0/target',
                    message: `rule \`owners-can-see-it\` uses \`children_of\` with \`${action}\`, which does not take it. Use \`children_of\` with \`require_any\`, \`forbid\` or \`restrict\`, or list the targets.`,
                },
            ]);
        },
    );
});
