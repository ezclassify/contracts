import { describe, expect, it } from 'vitest';
import Ajv from 'ajv';
import { readFileSync } from 'node:fs';
import type { TestSuite } from '../src/test-suite.js';

const root = new URL(
    '../../schemas/generated/validation/v1/test-suite.schema.json',
    import.meta.url,
);
const schema = JSON.parse(readFileSync(root, 'utf8'));
const validate = new Ajv({ strict: false }).compile(schema);
const suite: TestSuite = {
    apiVersion: 'schemes.ezclassify.com/v1',
    id: 'baseline',
    version: '1.0.0',
    composition: {
        scheme: { id: 'sample', version: '1.0.0' },
        guides: [
            {
                id: 'topics',
                version: '1.0.0',
                layers: [{ id: 'agency-topics', version: '2.0.0' }],
            },
        ],
        access: {
            id: 'readers',
            version: '1.0.0',
            layers: [{ id: 'agency-readers', version: '1.0.0' }],
        },
    },
    cases: [
        {
            id: 'one',
            operation: 'process',
            input: { marking: '' },
            assertions: [
                { path: ['valid'], matcher: 'equals', value: false },
                {
                    path: ['errors', '0', 'kind'],
                    matcher: 'equals',
                    value: 'required-category',
                },
            ],
        },
    ],
};

describe('portable test-suite contract', () => {
    it('carries ordinary result assertions and operation-native options', () => {
        const value: TestSuite = structuredClone(suite);
        value.cases[0].options = {
            inputFormat: 'banner',
            document: { parts: ['(L)'] },
        };
        value.cases[0].assertions = [
            { path: ['rendered'], matcher: 'exists' },
            { path: ['rendered'], matcher: 'equals', value: '' },
            { path: ['rendered'], matcher: 'notEquals', value: 'SECRET' },
            {
                path: ['errors', '0', 'kind'],
                matcher: 'notEquals',
                value: 'other',
            },
            { path: ['recognition', 'status'], matcher: 'absent' },
        ];
        expect(validate(value), JSON.stringify(validate.errors)).toBe(true);
    });
    it('refuses an option the operation does not declare', () => {
        const withOptions = (options: object): unknown => ({
            ...suite,
            cases: [{ ...suite.cases[0], options }],
        });
        expect(validate(withOptions({ note: true }))).toBe(false);
        // Positive control: an option the operation declares.
        expect(
            validate(withOptions({ document: { parts: ['(L)'] } })),
            JSON.stringify(validate.errors),
        ).toBe(true);
    });
    it('requires assertions and comparison values, and refuses values for presence checks', () => {
        const values = [
            [],
            [{ path: ['rendered'], matcher: 'equals' }],
            [{ path: ['rendered'], matcher: 'exists', value: '' }],
        ];
        for (const assertions of values) {
            expect(
                validate({
                    ...suite,
                    cases: [{ ...suite.cases[0], assertions }],
                }),
            ).toBe(false);
        }
    });
    it('does not admit executable code or a nested assertion language', () => {
        for (const assertion of [
            { path: ['rendered'], matcher: 'some', checks: [] },
            {
                path: ['rendered'],
                matcher: 'equals',
                value: '',
                project: ['value'],
            },
        ]) {
            expect(
                validate({
                    ...suite,
                    cases: [{ ...suite.cases[0], assertions: [assertion] }],
                }),
            ).toBe(false);
        }
    });
    it('generates the inline Context-shaped composition without losing policy layers', () => {
        expect(validate(suite), JSON.stringify(validate.errors)).toBe(true);
    });
    it('admits the purpose-split operations with their own inputs and options', () => {
        const cases: TestSuite['cases'] = [
            {
                id: 'reader',
                operation: 'validate',
                input: { marking: 'LEVEL-HIGH' },
                options: { outputFormat: 'short' },
                assertions: [
                    { path: ['valid'], matcher: 'equals', value: true },
                    { path: ['inputWasValid'], matcher: 'equals', value: true },
                    { path: ['rendered'], matcher: 'equals', value: 'H' },
                ],
            },
            {
                id: 'reader-facts',
                operation: 'validate',
                input: {
                    assertions: [
                        {
                            conceptId: 'level-high',
                            categoryId: 'level',
                            confidence: 'certain',
                            source: 'stated',
                        },
                    ],
                },
                assertions: [
                    { path: ['valid'], matcher: 'equals', value: true },
                ],
            },
            {
                id: 'author',
                operation: 'process',
                input: { marking: 'level-high' },
                options: {
                    outputs: ['level/short'],
                    suggestFor: ['audience'],
                },
                assertions: [
                    {
                        path: ['renders', 'level/short', 'rendered'],
                        matcher: 'equals',
                        value: 'H',
                    },
                    { path: ['suggestionsFor', 'audience'], matcher: 'exists' },
                ],
            },
            {
                id: 'why',
                operation: 'explain',
                input: { marking: 'LEVEL-HIGH' },
                assertions: [{ path: ['inferences'], matcher: 'exists' }],
            },
            {
                id: 'pickers',
                operation: 'suggestForCategories',
                input: { assertions: [], categoryIds: ['level', 'audience'] },
                assertions: [{ path: ['level'], matcher: 'exists' }],
            },
        ];
        expect(
            validate({ ...suite, cases }),
            JSON.stringify(validate.errors),
        ).toBe(true);
        // Negative control: an operation the contract does not define is
        // refused.
        expect(
            validate({
                ...suite,
                cases: [{ ...cases[4], operation: 'notAnOperation' }],
            }),
        ).toBe(false);
    });
    it('refuses unknown suite fields and invalid operation names', () => {
        expect(validate({ ...suite, executable: '/tmp/run' })).toBe(false);
        expect(
            validate({
                ...suite,
                cases: [{ ...suite.cases[0], operation: 'execute' }],
            }),
        ).toBe(false);
    });
    it('requires the composition its cases run against', () => {
        const { composition: _, ...withoutComposition } = suite;
        expect(validate(withoutComposition)).toBe(false);
    });
});
