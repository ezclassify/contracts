import { describe, it, expect, beforeAll } from 'vitest';
import Ajv from 'ajv';
import type { ValidateFunction } from 'ajv';
import {
    schemeSchema,
    conceptSchema,
    categorySchema,
    recognizerSchema,
    renderFormatSchema,
    schemeMetaSchema,
    grammarSchema,
    schemeRuleSchema,
    rollupPipelineSchema,
    repairRuleSchema,
    schemaDefs,
} from '../src/scheme-schema';

describe('scheme-schema extractItemSchema', () => {
    it('conceptSchema includes properties from $ref-resolved item', () => {
        // The generated scheme schema uses { "$ref": "#/definitions/..." } inside
        // array items, not inline properties. extractItemSchema must resolve the ref
        // before spreading so consumers see the actual properties/required shape.
        expect(conceptSchema).toHaveProperty('properties');
        const props = conceptSchema.properties as Record<string, unknown>;
        // Core fields every concept must have
        expect(props).toHaveProperty('id');
        expect(props).toHaveProperty('name');
        expect(props).toHaveProperty('views');
    });

    it('categorySchema includes properties from $ref-resolved item', () => {
        expect(categorySchema).toHaveProperty('properties');
        const props = categorySchema.properties as Record<string, unknown>;
        expect(props).toHaveProperty('id');
        expect(props).toHaveProperty('label');
    });

    it('recognizerSchema includes properties from $ref-resolved item', () => {
        expect(recognizerSchema).toHaveProperty('properties');
        const props = recognizerSchema.properties as Record<string, unknown>;
        expect(props).toHaveProperty('id');
        expect(props).toHaveProperty('pattern');
        expect(props).toHaveProperty('format');
        expect(props).toHaveProperty('binds');
    });

    it('renderFormatSchema preserves exclusive scalar and multiple surface layouts', () => {
        const branches = renderFormatSchema.anyOf as Array<{
            properties: Record<string, unknown>;
            required: string[];
        }>;
        expect(branches).toHaveLength(2);
        for (const branch of branches)
            expect(branch.properties).toHaveProperty('id');
        expect(branches[0].required).toContain('surface');
        expect(branches[1].required).toContain('surfaces');
    });

    it('all extracted schemas carry $defs for downstream validators', () => {
        expect(conceptSchema).toHaveProperty('$defs');
        expect(categorySchema).toHaveProperty('$defs');
        expect(recognizerSchema).toHaveProperty('$defs');
        expect(renderFormatSchema).toHaveProperty('$defs');
    });
});

// ---------------------------------------------------------------------------
// Scheme document validation (via AJV, draft-07: uses 'definitions' key)
// ---------------------------------------------------------------------------

const MINIMAL_VALID_SCHEME = {
    scheme: {
        id: 'test-scheme',
        version: '1.0.0',
        name: 'Test Scheme',
        requirements: [{ id: 'level-required', all_of: ['level'] }],
        data: {
            categories: [
                {
                    id: 'level',
                    label: 'Level',
                    rollup: 'max',
                    single: true,
                },
            ],
            concepts: [
                    {
                        id: 'LOW',
                        name: 'Low',
                        categories: ['level'],
                        views: { default: 'LOW' },
                    },
                    {
                        id: 'HIGH',
                        name: 'High',
                        categories: ['level'],
                        views: { default: 'HIGH' },
                    },
                ],
        },
    },
};

describe('schemeSchema: accept paths', () => {
    let validate: ValidateFunction;

    beforeAll(() => {
        const ajv = new (
            Ajv as unknown as new (o: { strict: boolean }) => {
                compile(s: unknown): ValidateFunction;
            }
        )({ strict: false });
        validate = ajv.compile(schemeSchema);
    });

    it('accepts a minimal valid scheme document', () => {
        expect(validate(MINIMAL_VALID_SCHEME)).toBe(true);
    });

    it('accepts provenance and refuses one that records nothing', () => {
        const withProvenance = (provenance: object) => ({
            scheme: { ...MINIMAL_VALID_SCHEME.scheme, provenance },
        });
        expect(
            validate(
                withProvenance({
                    basis: { one: 'SOURCE', several: 'SOURCES' },
                    applied_by: 'BY',
                    duration: { date: 'ON', event: 'EVENT' },
                }),
            ),
        ).toBe(true);
        expect(validate(withProvenance({ duration: { date: 'ON' } }))).toBe(
            true,
        );
        expect(validate(withProvenance({}))).toBe(false);
        expect(validate(withProvenance({ when: 'A' }))).toBe(false);
        expect(validate(withProvenance({ duration: {} }))).toBe(false);
        expect(
            validate(
                withProvenance({ duration: { documentation: 'Date pending.' } }),
            ),
        ).toBe(false);
        expect(validate(withProvenance({ basis: { several: 'SOURCES' } }))).toBe(
            false,
        );
    });

    it('accepts whole and part blocks and refuses a part block without required', () => {
        const doc = structuredClone(MINIMAL_VALID_SCHEME);
        Object.assign(doc.scheme, {
            named_conditions: { has_high: { category: 'level', has: 'HIGH' } },
            whole: {
                called: { singular: 'banner', plural: 'banners' },
                read_in: ['banner'],
                required: { when: { named_condition: 'has_high' } },
            },
            part: {
                read_in: ['portion'],
                read_with_whole: true,
                required: { when: { named_condition: 'has_high' } },
            },
        });
        expect(validate(doc), JSON.stringify(validate.errors)).toBe(true);
        const invalid = structuredClone(doc);
        Object.assign(invalid.scheme, { part: { read_in: ['portion'] } });
        expect(validate(invalid)).toBe(false);
        Object.assign(invalid.scheme, { part: { required: 'yes' } });
        expect(validate(invalid)).toBe(false);
    });

    it('accepts a presence test as a role requirement and refuses it anywhere else or mixed', () => {
        const doc = structuredClone(MINIMAL_VALID_SCHEME);
        Object.assign(doc.scheme, {
            whole: { required: { when: { present: 'part' } } },
            part: { read_in: ['portion'], required: { when: { present: 'whole' } } },
        });
        expect(validate(doc), JSON.stringify(validate.errors)).toBe(true);
        for (const required of [
            { when: { present: 'whole', category: 'level', has: 'HIGH' } },
            { when: { present: 'paragraph' } },
            { when: { present: 'part', extra: true } },
            { when: { all: [{ present: 'whole' }] } },
            { present: 'part' },
        ]) {
            const invalid = structuredClone(doc);
            Object.assign(invalid.scheme, { part: { read_in: ['portion'], required } });
            expect(validate(invalid), JSON.stringify(required)).toBe(false);
        }
    });

    it('accepts category requirements on schemes and layers', () => {
        const when = { named_condition: 'high' };
        const requirements = [
            { id: 'level-required', any_of: ['level', 'alternate'], establishes: 'marking', message: 'Select a level.' },
            { id: 'owner-required', all_of: ['owner'], citation: 'Section 2' },
            { id: 'label-required', all_of: ['level'], establishes: 'marking' },
            { id: 'document-owner', all_of: ['owner'], applies_to: 'document', when },
            { id: 'whole-owner', all_of: ['owner'], applies_to: 'whole',
                when: { target: 'contributors', quantifier: 'any', all: [when] } },
        ];
        const doc = structuredClone(MINIMAL_VALID_SCHEME);
        Object.assign(doc.scheme, {
            named_conditions: { high: { category: 'level', has: 'HIGH' } },
            requirements,
        });
        expect(validate(doc), JSON.stringify(validate.errors)).toBe(true);
        expect(validate({ scheme: {
            id: 'additional', name: 'Additional', version: '1.0.0',
            type: 'layer', layer: { base: 'test-scheme@1.0.0', removes: [{ requirement: 'level-required' }] },
            data: {}, requirements: requirements.slice(1),
        } }), JSON.stringify(validate.errors)).toBe(true);
    });

    it('rejects conflicting or incomplete category requirements', () => {
        const id = 'level-required';
        const all_of = ['level'];
        const when = { named_condition: 'high' };
        for (const requirements of [
            [], [{ id }], [{ all_of }], [{ id: '', all_of }], [{ id: '_engine', all_of }],
            [{ id, all_of, any_of: ['owner'] }], [{ id, all_of: [] }], [{ id, any_of: [] }],
            [{ id, all_of: [''] }], [{ id, any_of: [''] }],
            [{ id, all_of: ['a', 'a'] }], [{ id, any_of: ['a', 'a'] }],
            [{ id, all_of, establishes: true }], [{ id, all_of, when }],
            [{ id, any_of: all_of, establishes: 'marking', when }],
            [{ id, all_of, applies_to: 'whole', establishes: 'marking' }],
            [{ id, any_of: all_of, applies_to: 'document' }],
            [{ id, any_of: all_of, applies_to: 'whole' }],
            [{ id, all_of, applies_to: 'part' }], [{ id, all_of, role: 'part' }],
            [{ id, all_of, scope: 'default' }], [{ id, all_of, document_only: true }],
            ...[true, { present: 'part' }, { all: [{ present: 'whole' }] },
                { role: 'whole' }, { none: [{ any: [{ role: 'part' }] }] },
            ].map((invalid) => [{ id, all_of, applies_to: 'document', when: invalid }]),
        ]) {
            const doc = structuredClone(MINIMAL_VALID_SCHEME);
            Object.assign(doc.scheme, { requirements });
            expect(validate(doc), JSON.stringify(requirements)).toBe(false);
        }
    });

    it('rejects undeclared properties on categories and wholes', () => {
        for (const value of [true, false, { when: { named_condition: 'high' } }]) {
            const doc = structuredClone(MINIMAL_VALID_SCHEME);
            Object.assign(doc.scheme.data.categories[0], { unknown: value });
            expect(validate(doc)).toBe(false);
        }
        const doc = structuredClone(MINIMAL_VALID_SCHEME);
        Object.assign(doc.scheme, { whole: { unknown: [] } });
        expect(validate(doc)).toBe(false);
    });

    it('accepts conditional category defaults and refuses malformed conditions', () => {
        const doc = structuredClone(MINIMAL_VALID_SCHEME);
        Object.assign(doc.scheme.data.categories[0], { default_concept: { concept: 'LOW', when: { category: 'level', has: 'HIGH' } } });
        expect(validate(doc), JSON.stringify(validate.errors)).toBe(true);
        Object.assign(doc.scheme.data.categories[0], { default_concept: { concept: 'LOW', when: true } });
        expect(validate(doc)).toBe(false);
    });

    it('accepts a scheme with optional parse block', () => {
        const doc = {
            scheme: {
                ...MINIMAL_VALID_SCHEME.scheme,
                parse: {
                    recognizers: [],
                    normalize: [],
                },
            },
        };
        expect(validate(doc)).toBe(true);
    });

    it('accepts a concept import that maps its records to concepts', () => {
        const doc = structuredClone(MINIMAL_VALID_SCHEME);
        Object.assign(doc.scheme.data, {
            concept_imports: [
                {
                    id: 'countries',
                    attribution: { name: 'Country codes', license: 'CC0-1.0' },
                    records: [{ alpha3: 'USA', name: 'United States' }],
                    mapping: {
                        concept: {
                            id: 'alpha3',
                            name: 'name',
                            categories: ["'level'"],
                            views: { default: 'alpha3' },
                        },
                    },
                },
            ],
        });
        expect(validate(doc), JSON.stringify(validate.errors)).toBe(true);
    });

    it('accepts a notice that declares the value a view registers it under', () => {
        const doc = structuredClone(MINIMAL_VALID_SCHEME);
        const concept = doc.scheme.data.concepts[0] as Record<
            string,
            unknown
        >;
        concept.notices = [
            {
                type: 'warning',
                required: true,
                text: 'Handle with care.',
                views: { strict: 'CARE' },
            },
        ];
        expect(validate(doc), JSON.stringify(validate.errors)).toBe(true);
    });

    it('accepts a notice that declares no registration at all', () => {
        const doc = structuredClone(MINIMAL_VALID_SCHEME);
        const concept = doc.scheme.data.concepts[0] as Record<
            string,
            unknown
        >;
        concept.notices = [
            { type: 'warning', required: true, text: 'Handle with care.' },
        ];
        expect(validate(doc), JSON.stringify(validate.errors)).toBe(true);
    });

    it('accepts the display-color wire contract used by authored schemes', () => {
        const doc = structuredClone(MINIMAL_VALID_SCHEME);
        const concept = doc.scheme.data.concepts[0] as Record<
            string,
            unknown
        >;
        concept.color = { background: '#c8102e', text: '#fff' };
        (doc.scheme as Record<string, unknown>).render = {
            default: 'default',
            formats: [],
            color_from: 'level',
        };
        expect(validate(doc)).toBe(true);
    });

    it('accepts a stand-in concept and a format that writes it in place of the whole values', () => {
        const doc = structuredClone(MINIMAL_VALID_SCHEME);
        doc.scheme.data.categories.push({
            id: 'reach',
            label: 'Reach',
            rollup: 'intersection',
            single: false,
        });
        (doc.scheme.data.concepts as Record<string, unknown>[]).push({
            id: 'SAME',
            name: 'Same as the whole',
            categories: ['level'],
            views: { default: 'SAME' },
            stands_for_whole: 'reach',
        });
        (doc.scheme as Record<string, unknown>).render = {
            default: 'part',
            formats: [
                {
                    id: 'part',
                    surface: 'classification',
                    mode: 'inline',
                    omit_whole_values: true,
                    fields: [{ category: 'level' }],
                },
            ],
        };
        expect(validate(doc), JSON.stringify(validate.errors)).toBe(true);
    });
});

describe('schemeSchema: reject paths', () => {
    let validate: ValidateFunction;

    beforeAll(() => {
        const ajv = new (
            Ajv as unknown as new (o: { strict: boolean }) => {
                compile(s: unknown): ValidateFunction;
            }
        )({ strict: false });
        validate = ajv.compile(schemeSchema);
    });

    it('rejects a document missing the top-level scheme wrapper', () => {
        const doc = {
            id: 'x',
            version: '1.0.0',
            name: 'X',
            mode: 'additive',
            data: {},
        };
        expect(validate(doc)).toBe(false);
    });

    it('rejects unsupported properties on the document envelope', () => {
        expect(validate(MINIMAL_VALID_SCHEME)).toBe(true);
        expect(
            validate({ ...MINIMAL_VALID_SCHEME, unexpected_field: true }),
        ).toBe(false);
        expect(validate.errors).toContainEqual(
            expect.objectContaining({
                keyword: 'additionalProperties',
                instancePath: '',
                params: { additionalProperty: 'unexpected_field' },
            }),
        );
    });

    it('rejects a document missing scheme.id', () => {
        const { id: _id, ...rest } = MINIMAL_VALID_SCHEME.scheme;
        expect(validate({ scheme: rest })).toBe(false);
    });

    it('rejects a document missing scheme.version', () => {
        const { version: _v, ...rest } = MINIMAL_VALID_SCHEME.scheme;
        expect(validate({ scheme: rest })).toBe(false);
    });

    it('rejects a document missing scheme.name', () => {
        const { name: _n, ...rest } = MINIMAL_VALID_SCHEME.scheme;
        expect(validate({ scheme: rest })).toBe(false);
    });

    it('rejects an unsupported property on the closed scheme body', () => {
        expect(validate(MINIMAL_VALID_SCHEME)).toBe(true);
        expect(
            validate({
                scheme: { ...MINIMAL_VALID_SCHEME.scheme, unsupported: true },
            }),
        ).toBe(false);
    });

    it('rejects a document missing scheme.data', () => {
        const { data: _d, ...rest } = MINIMAL_VALID_SCHEME.scheme;
        expect(validate({ scheme: rest })).toBe(false);
    });

    it('rejects a non-string scheme.id', () => {
        expect(
            validate({ scheme: { ...MINIMAL_VALID_SCHEME.scheme, id: 42 } }),
        ).toBe(false);
    });

    it('rejects an incomplete display-color pair', () => {
        const doc = structuredClone(MINIMAL_VALID_SCHEME);
        const concept = doc.scheme.data.concepts[0] as Record<
            string,
            unknown
        >;
        concept.color = { background: '#c8102e' };
        expect(validate(doc)).toBe(false);
    });

    it('rejects omit_whole_values on a field: it belongs to the format', () => {
        const doc = structuredClone(MINIMAL_VALID_SCHEME);
        (doc.scheme as Record<string, unknown>).render = {
            default: 'part',
            formats: [
                {
                    id: 'part',
                    surface: 'classification',
                    mode: 'inline',
                    fields: [{ category: 'level', omit_whole_values: true }],
                },
            ],
        };
        expect(validate(doc)).toBe(false);
    });

    it('rejects a stand-in that names more than one category', () => {
        const doc = structuredClone(MINIMAL_VALID_SCHEME);
        const concept = doc.scheme.data.concepts[0] as Record<
            string,
            unknown
        >;
        concept.stands_for_whole = ['level'];
        expect(validate(doc)).toBe(false);
    });

    it('rejects a notice registration whose value is not a string', () => {
        const doc = structuredClone(MINIMAL_VALID_SCHEME);
        const concept = doc.scheme.data.concepts[0] as Record<
            string,
            unknown
        >;
        concept.notices = [
            {
                type: 'warning',
                required: true,
                text: 'Handle with care.',
                views: { strict: ['CARE'] },
            },
        ];
        expect(validate(doc)).toBe(false);
    });
});

// ---------------------------------------------------------------------------
// Exported sub-schema structure
// ---------------------------------------------------------------------------

describe('scheme-schema exports: additional sub-schemas', () => {
    it('schemeMetaSchema carries a $ref or properties (resolve-ready for downstream validators)', () => {
        // schemeMetaSchema wraps rootProps.scheme, which is a $ref node in this schema.
        // It always carries $defs for $ref resolution; may have $ref or properties directly.
        const hasRef =
            '$ref' in schemeMetaSchema || 'properties' in schemeMetaSchema;
        expect(hasRef).toBe(true);
        expect(schemeMetaSchema).toHaveProperty('$defs');
    });

    it('grammarSchema is the parse configuration schema, carrying $defs', () => {
        expect(grammarSchema).toHaveProperty('properties.recognizers');
        expect(grammarSchema).toHaveProperty('properties.normalize');
        expect(grammarSchema).toHaveProperty('$defs');
    });

    it('schemeRuleSchema is the scheme rule item schema', () => {
        expect(typeof schemeRuleSchema).toBe('object');
        expect(schemeRuleSchema.required).toEqual(['id', 'action']);
    });

    it('schemaDefs is a non-empty map of type definitions', () => {
        const defs = schemaDefs as Record<string, unknown>;
        expect(Object.keys(defs).length).toBeGreaterThan(0);
    });

    it('rollupPipelineSchema is an object with $defs', () => {
        expect(typeof rollupPipelineSchema).toBe('object');
        expect(rollupPipelineSchema).not.toBeNull();
        expect(rollupPipelineSchema).toHaveProperty('$defs');
    });

    it('repairRuleSchema is an object with $defs', () => {
        expect(typeof repairRuleSchema).toBe('object');
        expect(repairRuleSchema).not.toBeNull();
        expect(repairRuleSchema).toHaveProperty('$defs');
    });
});

describe('contributor condition block schema', () => {
    const validate = new Ajv({ strict: false }).compile(schemeSchema);
    const documentWith = (block: unknown) => ({
        scheme: {
            ...MINIMAL_VALID_SCHEME.scheme,
            named_conditions: { correlated: block },
        },
    });
    const predicate = {
        all: [
            { category: 'level', operator: 'min_rank', value: 1 },
            {
                category: 'handling',
                operator: 'not_has_concept',
                value: 'SHARE',
            },
        ],
    };

    it.each(['any', 'all', 'none'])(
        'accepts %s contributor blocks nested in boolean expressions',
        (quantifier) => {
            expect(
                validate(
                    documentWith({
                        any: [
                            {
                                target: 'contributors',
                                quantifier,
                                ...predicate,
                            },
                        ],
                    }),
                ),
            ).toBe(true);
        },
    );

    it('accepts the default all-contributors quantifier', () => {
        expect(
            validate(documentWith({ target: 'contributors', ...predicate })),
        ).toBe(true);
    });

    it.each([
        { target: 'contributors', quantifier: 'some' },
        { target: 'whole', quantifier: 'any' },
        { target: 'self', quantifier: 'any' },
    ])('rejects unsupported contributor block settings: %j', (settings) => {
        expect(validate(documentWith({ ...settings, ...predicate }))).toBe(
            false,
        );
    });
});

/** The reference scheme with one rule in it. */
const documentWithRule = (rule: object) => ({
    scheme: {
        ...MINIMAL_VALID_SCHEME.scheme,
        rules: [{ id: 'the-rule', when: 'HIGH', target: 'SHARE', ...rule }],
    },
});

describe('rule phases schema', () => {
    const validate = new Ajv({ strict: false }).compile(schemeSchema);
    const forbidIn = (phases: string[]) =>
        documentWithRule({ action: 'forbid', phases });

    it('accepts every context a rule can run in', () => {
        const phases = ['pre-merge', 'post-merge', 'validate', 'suggest'];
        expect(validate(forbidIn(phases))).toBe(true);
    });

    it('refuses a context no rule runs in', () => {
        expect(validate(forbidIn(['validate', 'render']))).toBe(false);
    });
});

describe('name and explanation schema', () => {
    const validate = new Ajv({ strict: false }).compile(schemeSchema);
    const text = {
        name: 'Is high',
        explanation: 'The marking is at the HIGH level.',
    };
    const accepts = (change: object) =>
        validate({
            scheme: { ...MINIMAL_VALID_SCHEME.scheme, ...change },
        });
    const named = (condition: unknown) =>
        accepts({ named_conditions: { 'is-high': condition } });
    const high = { category: 'level', has: 'HIGH' };

    it.each([
        ['a condition', high],
        ['a block', { any: [high, { has: 'LOW' }] }],
        ['a reference', { named_condition: 'other' }],
    ])('accepts both on a named condition that is %s', (_form, condition) => {
        expect(named({ ...text, ...condition })).toBe(true);
        expect(named(condition)).toBe(true);
    });

    it.each([['HIGH'], [['HIGH']], [[high]]])(
        'refuses the named condition %j, which has no place for a name',
        (condition) => {
            expect(named(condition)).toBe(false);
        },
    );

    it('refuses both on a condition written inline', () => {
        const when = { all: [{ ...high, ...text }] };
        expect(named(when)).toBe(false);
        expect(validate(documentWithRule({ action: 'forbid', when }))).toBe(
            false,
        );
        expect(
            validate(
                documentWithRule({
                    action: 'forbid',
                    when: { all: [high], ...text },
                }),
            ),
        ).toBe(false);
    });

    it('accepts both on a rollup pipeline and refuses text of another type', () => {
        const pipeline = { id: 'levels', categories: ['level'], steps: [] };
        const withPipeline = (change: object) =>
            accepts({ rollup_pipelines: [{ ...pipeline, ...change }] });
        expect(withPipeline(text)).toBe(true);
        expect(withPipeline({ name: 1 })).toBe(false);
        expect(named({ ...high, explanation: ['HIGH'] })).toBe(false);
    });
});

describe('add and require rule schema', () => {
    const validate = new Ajv({ strict: false }).compile(schemeSchema);
    const accepts = (rule: object) => validate(documentWithRule(rule));
    const add = { action: 'add', category: 'handling' };

    it('accepts an add rule that names its category', () => {
        expect(accepts(add)).toBe(true);
        expect(accepts({ ...add, phases: ['pre-merge', 'suggest'] })).toBe(true);
        expect(accepts({ ...add, phases: ['post-merge'] })).toBe(true);
    });

    it('refuses an add rule that does not say where to add', () => {
        expect(accepts({ action: 'add' })).toBe(false);
    });

    it.each([[['validate']], [['suggest']], [['validate', 'suggest']], [[]]])(
        'refuses an add rule that runs only in %j',
        (phases) => {
            expect(accepts({ ...add, phases })).toBe(false);
        },
    );

    it('accepts a require rule and refuses a category on it', () => {
        expect(accepts({ action: 'require' })).toBe(true);
        expect(accepts({ action: 'require', phases: ['validate'] })).toBe(true);
        expect(accepts({ action: 'require', category: 'handling' })).toBe(
            false,
        );
    });

    it('accepts a category on require_any', () => {
        expect(accepts({ action: 'require_any', category: 'handling' })).toBe(
            true,
        );
    });
});

describe('values_of target schema', () => {
    const validate = new Ajv({ strict: false }).compile(schemeSchema);
    const accepts = (rule: object) => validate(documentWithRule(rule));
    const rule = {
        action: 'require',
        target: { values_of: 'owners' },
        category: 'shared_with',
    };

    it('accepts a require rule that says where the values must be', () => {
        expect(accepts(rule)).toBe(true);
    });

    it('refuses one that does not say where', () => {
        const { category: _, ...nowhere } = rule;
        expect(accepts(nowhere)).toBe(false);
    });

    it('takes exactly one selector', () => {
        const target = { values_of: 'owners', children_of: 'TEAMS' };
        expect(accepts({ ...rule, target })).toBe(false);
        expect(accepts({ ...rule, target: {} })).toBe(false);
    });

    it.each([[''], [['owners']], [null], [1]])(
        'refuses values_of: %j',
        (values_of) => {
            expect(accepts({ ...rule, target: { values_of } })).toBe(false);
        },
    );

    it.each([
        'forbid',
        'exclusive',
        'add',
        'require_any',
        'restrict',
        'copy',
        'inherit_parents',
        'expand_group',
        'cardinality',
        'supersede',
        'warn',
    ])('refuses the selector on %s', (action) => {
        expect(accepts({ ...rule, action })).toBe(false);
    });

    it('still refuses a category on a require rule that lists its targets', () => {
        for (const target of ['HIGH', ['HIGH'], { children_of: 'HIGH' }])
            expect(accepts({ ...rule, target })).toBe(false);
    });
});

describe('concept list schema', () => {
    const validate = new Ajv({ strict: false }).compile(schemeSchema);
    const { data } = MINIMAL_VALID_SCHEME.scheme;
    const documentWithData = (change: object) => ({
        scheme: {
            ...MINIMAL_VALID_SCHEME.scheme,
            data: { ...data, ...change },
        },
    });
    const withList = (list: unknown) =>
        documentWithData({ concepts: [{ ...data.concepts[0], list }] });

    it.each(['recipients', 'none'])('accepts list: %s', (list) => {
        expect(validate(withList(list))).toBe(true);
    });

    it.each([[''], [['recipients']], [null], [true]])(
        'refuses list: %j',
        (list) => {
            expect(validate(withList(list))).toBe(false);
        },
    );

    it('keeps the category id none for a concept with no list', () => {
        const withCategory = (id: string) =>
            documentWithData({
                categories: [
                    ...data.categories,
                    { id, label: 'Other', rollup: 'union' },
                ],
            });
        expect(validate(withCategory('nonetheless'))).toBe(true);
        expect(validate(withCategory('none'))).toBe(false);
    });
});

describe('phrase replacement schema', () => {
    const validate = new Ajv({ strict: false }).compile(schemeSchema);
    const row = { phrase: ['HIGH', 'LOW'], written_as: 'HL' };
    const group = { name: 'Levels', fields: [{ category: 'level' }] };
    const withField = (field: object) => ({
        scheme: {
            ...MINIMAL_VALID_SCHEME.scheme,
            render: {
                default: 'short',
                formats: [
                    { id: 'short', surface: 'marking', mode: 'inline', fields: [field] },
                ],
            },
        },
    });
    const withRows = (rows: unknown) =>
        withField({ ...group, phrase_replacements: rows });

    it('accepts a row on a group, with and without its texts', () => {
        const texts = {
            name: 'High and low',
            definition: 'Both levels.',
            guidance: 'Use both.',
            citation: 'Example Policy Guide, Table 3',
            documentation: 'The guide writes this pair on its own.',
        };
        expect(validate(withRows([row, { ...row, ...texts }]))).toBe(true);
    });

    it.each([
        ['no rows', []],
        ['a phrase of one value', [{ ...row, phrase: ['HIGH'] }]],
        ['a phrase written as text', [{ ...row, phrase: 'HIGH LOW' }]],
        ['an empty written form', [{ ...row, written_as: '' }]],
        ['no written form', [{ phrase: row.phrase }]],
        ['a condition', [{ ...row, when: 'HIGH' }]],
    ])('refuses %s', (_label, rows) => {
        expect(validate(withRows(rows))).toBe(false);
    });

    it('refuses rows anywhere but on a group', () => {
        expect(validate(withField(group))).toBe(true);
        for (const field of [{ category: 'level' }, { alternatives: [group] }]) {
            expect(validate(withField(field))).toBe(true);
            expect(
                validate(withField({ ...field, phrase_replacements: [row] })),
            ).toBe(false);
        }
    });
});

describe('subset_of condition schema', () => {
    const validate = new Ajv({ strict: false }).compile(schemeSchema);
    const documentWith = (operand: unknown) => ({
        scheme: {
            ...MINIMAL_VALID_SCHEME.scheme,
            named_conditions: {
                limited: {
                    none: [
                        {
                            category: 'handling',
                            operator: 'subset_of',
                            ...(operand as object),
                        },
                    ],
                },
            },
        },
    });

    it.each([{ value: 'level' }, { values: ['SHARE'] }, { values: ['A', 'B'] }])(
        'accepts %j',
        (operand) => {
            expect(validate(documentWith(operand))).toBe(true);
        },
    );

    it.each([
        { values: [] },
        { values: 'SHARE' },
        { values: [1] },
        { value: ['SHARE'] },
    ])('refuses %j', (operand) => {
        expect(validate(documentWith(operand))).toBe(false);
    });
});

describe('category-specific concept positions', () => {
    const validate = new Ajv({ strict: false }).compile(categorySchema);
    const category = { id: 'labels', label: 'Labels', rollup: 'union' };

    it('accepts numeric positions, including zero and fractions', () => {
        expect(validate({
            ...category,
            position_overrides: { first: -1, shared: 0, between: 0.5 },
        })).toBe(true);
    });

    it.each(['first', null, [], { first: 'last' }])(
        'refuses a nonnumeric position map: %j',
        (position_overrides) => {
            expect(validate({ ...category, position_overrides })).toBe(false);
        },
    );
});

describe('concept position and rank specs', () => {
    const validate = new Ajv({ strict: false }).compile(schemeSchema);
    const withLow = (fields: Record<string, unknown>) => {
        const doc = structuredClone(MINIMAL_VALID_SCHEME);
        Object.assign(doc.scheme.data.concepts[0], fields);
        return doc;
    };

    it.each([
        { position: 'first' },
        { position: 3 },
        { position: { after: 'HIGH' } },
        { rank: 'top' },
        { rank: { above: 'HIGH' } },
    ])('accepts %j', (fields) => {
        expect(validate(withLow(fields)), JSON.stringify(validate.errors)).toBe(
            true,
        );
    });

    it.each([{ position: { beside: 'HIGH' } }, { rank: { beside: 'HIGH' } }])(
        'refuses %j',
        (fields) => {
            expect(validate(withLow(fields))).toBe(false);
        },
    );
});
