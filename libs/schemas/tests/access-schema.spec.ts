/**
 * Validation tests for the access policy schema.
 *
 * Root shape: { access: { id, target_scheme: { id }, rules: [...] } } Required:
 * access.id, access.target_scheme.id, access.rules Strict: additionalProperties:
 * false on the access envelope
 */
import { describe, it, expect, beforeAll } from 'vitest';
import Ajv from 'ajv';
import type { ValidateFunction } from 'ajv';
import {
    accessSchema,
    accessMetaSchema,
    accessRuleSchema,
    accessSchemaDefs,
} from '../src/access-schema';

// ---------------------------------------------------------------------------
// Document validation (via AJV, draft-07)
// ---------------------------------------------------------------------------

describe('accessSchema: accept paths', () => {
    let validate: ValidateFunction;

    beforeAll(() => {
        // strict: false suppresses the union-type warning on the gate's value
        const ajv = new (Ajv as unknown as new (o: { strict: boolean }) => {
            compile(s: unknown): ValidateFunction;
        })({ strict: false });
        validate = ajv.compile(accessSchema);
    });

    it('accepts a minimal valid access policy', () => {
        const doc = {
            access: {
                id: 'my-access',
                target_scheme: { id: 'demo' },
                rules: [],
            },
        };
        expect(validate(doc)).toBe(true);
    });

    it('accepts an access policy with canonical rules', () => {
        const doc = {
            access: {
                id: 'library-access',
                target_scheme: {
                    id: 'cedar-valley-protection',
                    version: '>=1.0.0',
                },
                rules: [
                        { id: 'r1', name: 'Clearance check' },
                        {
                            id: 'r2',
                            name: 'Classification level',
                            attribute: 'clearance.level',
                            category: 'classification',
                            strategy: 'gte',
                        },
                    ],
            },
        };
        expect(validate(doc)).toBe(true);
    });

    it('accepts an access layer, which binds to a base and adds rules', () => {
        const doc = {
            access: {
                id: 'division-access',
                type: 'layer',
                layer: { base: 'acme-rbac-access@1.0.0' },
                target_scheme: { id: 'acme-classification-primary' },
                rules: [
                        {
                            id: 'division-endorsement',
                            name: 'Division endorsement required',
                            attribute: 'divisionEndorsement',
                            category: 'classification',
                            strategy: 'includes',
                        },
                    ],
            },
        };
        expect(validate(doc)).toBe(true);
    });
});

describe('accessSchema: an access layer can only add', () => {
    let validate: ValidateFunction;

    beforeAll(() => {
        const ajv = new (Ajv as unknown as new (o: { strict: boolean }) => {
            compile(s: unknown): ValidateFunction;
        })({ strict: false });
        validate = ajv.compile(accessSchema);
    });

    /**
     * The complete-only rule is carried by the shape, so the schema has to
     * refuse the vocabulary outright rather than leave it to a loader check.
     * Scheme, crosswalk, and guide layers all accept these two keys; the access
     * family is the one that does not, and this is where that stays true.
     */
    for (const key of ['removes', 'restores']) {
        it(`refuses layer.${key}`, () => {
            const doc = {
                access: {
                    id: 'division-access',
                    type: 'layer',
                    layer: {
                        base: 'acme-rbac-access@1.0.0',
                        [key]: [{ rule: 'clearance-floor' }],
                    },
                    target_scheme: { id: 'acme-classification-primary' },
                    rules: [],
                },
            };
            expect(validate(doc)).toBe(false);
        });
    }
});

describe('accessSchema: reject paths', () => {
    let validate: ValidateFunction;

    beforeAll(() => {
        const ajv = new (Ajv as unknown as new (o: { strict: boolean }) => {
            compile(s: unknown): ValidateFunction;
        })({ strict: false });
        validate = ajv.compile(accessSchema);
    });

    it('rejects an empty access vocabulary', () => {
        const doc = (vocabulary: object) => ({
            access: {
                id: 'x',
                target_scheme: { id: 'demo' },
                rules: [],
                vocabulary,
            },
        });
        expect(validate(doc({}))).toBe(false);
        expect(
            validate(doc({ rule: { singular: 'rule', plural: 'rules' } })),
        ).toBe(true);
    });

    it('takes a rule id of 1 to 256 characters with no white space at either end', () => {
        const doc = (id: string) => ({
            access: {
                id: 'x',
                target_scheme: { id: 'demo' },
                rules: [{ id, name: 'Rule' }],
            },
        });
        // Characters are code points: 256 astral characters are 512 UTF-16 units.
        for (const id of ['r', 'rule a', 'r'.repeat(256), '\u{1F512}'.repeat(256)])
            expect(validate(doc(id)), JSON.stringify(id)).toBe(true);
        for (const id of [
            '',
            'r'.repeat(257),
            ' lvl',
            'lvl ',
            '   ',
            '\tlvl',
            'lvl\n',
            '\uFEFFlvl',
        ])
            expect(validate(doc(id)), JSON.stringify(id)).toBe(false);
    });

    it('rejects a document missing access.id', () => {
        const doc = { access: { target_scheme: { id: 'demo' }, rules: [] } };
        expect(validate(doc)).toBe(false);
    });

    it('rejects a document missing access.target_scheme', () => {
        const doc = { access: { id: 'x', rules: [] } };
        expect(validate(doc)).toBe(false);
    });

    it('rejects a document missing access.rules', () => {
        const doc = { access: { id: 'x', target_scheme: { id: 'demo' } } };
        expect(validate(doc)).toBe(false);
    });

    it('rejects a document missing the top-level access wrapper', () => {
        // Passing the inner envelope without the outer { access: ... } key
        const doc = { id: 'x', target_scheme: { id: 'demo' }, rules: [] };
        expect(validate(doc)).toBe(false);
    });

    it('rejects an unknown key on the access envelope (additionalProperties: false)', () => {
        const doc = {
            access: {
                id: 'x',
                target_scheme: { id: 'demo' },
                rules: [],
                unknown_field: 'bad',
            },
        };
        expect(validate(doc)).toBe(false);
    });

    it.each([
        [
            'a strategy the engine does not accept',
            {
                rules: [
                    {
                        id: 'r',
                        name: 'R',
                        attribute: 'level',
                        category: 'level',
                        strategy: 'any',
                    },
                ],
            },
        ],
    ])('rejects %s', (_label, change) => {
        const doc = {
            access: {
                id: 'x',
                target_scheme: { id: 'demo' },
                rules: [],
                ...change,
            },
        };
        expect(validate(doc)).toBe(false);
    });

    it('accepts a rule with a data gate and a check', () => {
        const doc = {
            access: {
                id: 'x',
                target_scheme: { id: 'demo' },
                rules: [
                    {
                        id: 'r',
                        name: 'R',
                        when: {
                            data: { category: 'level', operator: 'has_content' },
                        },
                        check: {
                            user: 'groups',
                            data_category: 'level',
                            operator: 'contains_any',
                        },
                        deny_reason: 'Needs {level}',
                    },
                ],
            },
        };
        expect(validate(doc), JSON.stringify(validate.errors)).toBe(true);
    });

    it('rejects a non-string access.id', () => {
        const doc = {
            access: {
                id: 42,
                target_scheme: { id: 'demo' },
                rules: [],
            },
        };
        expect(validate(doc)).toBe(false);
    });
});

describe('accessSchema: data gate forms', () => {
    let validate: ValidateFunction;

    beforeAll(() => {
        const ajv = new (Ajv as unknown as new (o: { strict: boolean }) => {
            compile(s: unknown): ValidateFunction;
        })({ strict: false });
        validate = ajv.compile(accessSchema);
    });

    const test = { category: 'level', operator: 'min_rank', value: 1 };
    const ref = { named_condition: 'open' };

    /** A policy whose one rule carries the gate, and whose named conditions are given. */
    const policy = (
        gate: unknown,
        namedConditions?: Record<string, unknown>,
    ) => ({
        access: {
            id: 'x',
            target_scheme: { id: 'demo' },
            ...(namedConditions ? { named_conditions: namedConditions } : {}),
            rules: [{ id: 'r', name: 'R', when: { data: gate } }],
        },
    });

    it.each([
        ['a single test', test],
        ['a reference', ref],
        ['an all block', { all: [test, ref] }],
        ['an any block', { any: [test, ref] }],
        ['a none block', { none: [test] }],
        ['a block with several keys', { all: [test], none: [ref] }],
        ['a nested block', { all: [{ any: [test, { none: [ref] }] }] }],
        [
            'documentation on a test, a reference and a block',
            {
                documentation: 'block',
                all: [
                    { ...test, documentation: 'test' },
                    { ...ref, documentation: 'ref' },
                ],
            },
        ],
    ])('accepts %s', (_name, gate) => {
        expect(validate(policy(gate)), JSON.stringify(validate.errors)).toBe(
            true,
        );
    });

    it('accepts named conditions that use tests, references and blocks', () => {
        const doc = policy(
            { all: [{ named_condition: 'classified' }, ref] },
            {
                classified: { any: [test] },
                open: { all: [{ category: 'rel', operator: 'has_no_content' }] },
                both: { all: [{ named_condition: 'classified' }, ref] },
                single: test,
            },
        );
        expect(validate(doc), JSON.stringify(validate.errors)).toBe(true);
    });

    it('accepts a layer that declares its own named conditions', () => {
        const doc = {
            access: {
                id: 'x',
                type: 'layer',
                layer: { base: 'base-access@1.0.0' },
                target_scheme: { id: 'demo' },
                named_conditions: { open: { any: [test] } },
                rules: [],
            },
        };
        expect(validate(doc), JSON.stringify(validate.errors)).toBe(true);
    });

    it.each([
        ['an empty all', { all: [] }],
        ['an empty any', { any: [] }],
        ['an empty none', { none: [] }],
        ['a block with no key', {}],
        ['a block with only documentation', { documentation: 'x' }],
        ['a test mixed with a block key', { ...test, all: [test] }],
        ['a reference mixed with a block key', { ...ref, any: [test] }],
        ['a test mixed with a reference', { ...test, ...ref }],
        ['an unknown field on a test', { ...test, extra: true }],
        ['an unknown field on a block', { all: [test], extra: true }],
        ['an unknown field on a reference', { ...ref, extra: true }],
        ['an empty reference name', { named_condition: '' }],
        ['a nested empty block', { all: [{ any: [] }] }],
        ['a shorthand string item', { all: ['level'] }],
        ['an operator outside the four', { ...test, operator: 'is' }],
    ])('refuses %s', (_name, gate) => {
        expect(validate(policy(gate))).toBe(false);
    });

    it('refuses an invalid gate inside named_conditions', () => {
        expect(validate(policy(ref, { open: { all: [] } }))).toBe(false);
    });
});

describe('accessSchema: check forms', () => {
    let validate: ValidateFunction;

    beforeAll(() => {
        const ajv = new (Ajv as unknown as new (o: { strict: boolean }) => {
            compile(s: unknown): ValidateFunction;
        })({ strict: false });
        validate = ajv.compile(accessSchema);
    });

    const equals = { user: 'nationality', operator: 'equals', value: 'USA' };
    const isIn = {
        user: 'nationality',
        operator: 'is_in',
        data_category: 'rel',
    };

    /** A policy whose one rule makes the check. */
    const policy = (check: unknown) => ({
        access: {
            id: 'x',
            target_scheme: { id: 'demo' },
            rules: [{ id: 'r', name: 'R', check }],
        },
    });

    it.each([
        ['a single comparison', equals],
        ['an any block', { any: [equals, isIn] }],
        ['an all block', { all: [equals, isIn] }],
        ['a block with both keys', { all: [equals], any: [isIn] }],
        ['a nested block', { any: [equals, { all: [isIn, { any: [equals] }] }] }],
        [
            'documentation on a comparison and a block',
            {
                documentation: 'block',
                any: [{ ...equals, documentation: 'comparison' }],
            },
        ],
    ])('accepts %s', (_name, check) => {
        expect(validate(policy(check)), JSON.stringify(validate.errors)).toBe(
            true,
        );
    });

    it.each([
        ['a none block', { none: [equals] }],
        ['a none key beside any', { any: [equals], none: [isIn] }],
        ['a named condition reference', { named_condition: 'open' }],
        ['a reference as a block item', { any: [{ named_condition: 'open' }] }],
        ['an empty all', { all: [] }],
        ['an empty any', { any: [] }],
        ['a nested empty block', { any: [{ all: [] }] }],
        ['a block with no key', {}],
        ['a block with only documentation', { documentation: 'x' }],
        ['a comparison mixed with a block key', { ...equals, any: [isIn] }],
        ['an unknown field on a comparison', { ...equals, extra: true }],
        ['an unknown field on a block', { any: [equals], extra: true }],
        ['a data test as a block item', { any: [{ category: 'rel', operator: 'has_content' }] }],
        ['an operator outside the six', { ...equals, operator: 'is' }],
    ])('refuses %s', (_name, check) => {
        expect(validate(policy(check))).toBe(false);
    });
});

// ---------------------------------------------------------------------------
// Exported sub-schema structure
// ---------------------------------------------------------------------------

describe('access-schema exports: sub-schema structure', () => {
    it('accessMetaSchema has id and target_scheme in its properties', () => {
        const props = accessMetaSchema.properties as Record<string, unknown>;
        expect(props).toHaveProperty('id');
        expect(props).toHaveProperty('target_scheme');
        expect(props).toHaveProperty('version');
    });

    it('accessRuleSchema validates one rule on its own', () => {
        const validateRule = new Ajv({ strict: false }).compile(
            accessRuleSchema,
        );
        const rule = {
            id: 'r2',
            name: 'Classification level',
            description: 'Your clearance must cover the report’s level.',
            documentation: 'The source directory supplies the clearance.',
            attribute: 'clearance.level',
            category: 'classification',
            strategy: 'gte',
        };
        expect(validateRule(rule)).toBe(true);
        expect(validateRule({ ...rule, description: 42 })).toBe(false);
        // Negative controls: a rule without its id, a rule with an unknown
        // key, and a list of rules are each refused.
        expect(validateRule({ name: 'Classification level' })).toBe(false);
        expect(validateRule({ ...rule, extra: true })).toBe(false);
        expect(validateRule([rule])).toBe(false);
    });

    it('accessRuleSchema includes definitions so $ref pointers resolve', () => {
        expect(accessRuleSchema).toHaveProperty('definitions');
        const ruleDef = (
            accessRuleSchema.definitions as Record<string, unknown>
        ).AccessRuleDoc as Record<string, unknown>;
        const ruleProps = ruleDef.properties as Record<string, unknown>;
        expect(ruleProps).toHaveProperty('id');
        expect(ruleProps).toHaveProperty('name');
        expect(ruleProps).toHaveProperty('attribute');
        expect(ruleProps).toHaveProperty('strategy');
    });

    it('accessSchemaDefs carries AccessRuleDoc and AccessRule definitions', () => {
        const defs = accessSchemaDefs as Record<string, unknown>;
        expect(defs).toHaveProperty('AccessRuleDoc');
        expect(defs).toHaveProperty('AccessRule');
    });
});
