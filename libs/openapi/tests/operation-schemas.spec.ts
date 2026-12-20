import { readFileSync } from 'node:fs';
import Ajv from 'ajv';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';

const { components, paths } = JSON.parse(
    readFileSync(new URL('../openapi.json', import.meta.url), 'utf8'),
);
function accepts(name: string) {
    return new Ajv2020({ strict: false, validateFormats: false }).compile({
        components,
        $ref: '#/components/schemas/' + name,
    });
}

describe('marking sources', () => {
    it('keeps the tool catalog and SDK request models flat', () => {
        for (const [name, schema] of Object.entries(components.schemas)) {
            if (!name.endsWith('Request') && name !== 'MarkingInput') continue;
            expect(schema, name).not.toHaveProperty('oneOf');
            expect(schema, name).not.toHaveProperty('anyOf');
        }
        const check = accepts('MarkingInput');
        expect(check({})).toBe(false);
        expect(check({ extra: true })).toBe(false);
        expect(check({ marking: '' })).toBe(true);
        expect(check({ assertions: [] })).toBe(true);
        expect(check({ marking: '', assertions: [] })).toBe(true);
    });

    it.each([
        'ContextSchemeValidateRequest',
        'ContextSchemeSuggestRequest',
        'ContextCrosswalkTranslateRequest',
    ])('%s reads precisely one source', (name) => {
        const check = accepts(name);
        const base =
            name === 'ContextCrosswalkTranslateRequest'
                ? { crosswalkId: 'test' }
                : {};
        expect(check({ ...base, marking: '' })).toBe(true);
        expect(check({ ...base, assertions: [] })).toBe(true);
        expect(check({ ...base, marking: '', assertions: [] })).toBe(false);
        expect(check({ ...base, assertions: [], inputFormat: 'default' })).toBe(
            false,
        );
        expect(check(base)).toBe(false);
    });

    it.each([
        'ContextSchemeProcessRequest',
        'ContextSchemeExplainRequest',
        'ContextAccessCheckRequest',
        'ContextAccessDescribeRequirementsRequest',
    ])('%s accepts facts alongside text', (name) => {
        const check = accepts(name);
        const base =
            name === 'ContextAccessCheckRequest' ? { userAttributes: {} } : {};
        expect(check({ ...base, marking: '', assertions: [] })).toBe(true);
        expect(check({ ...base, assertions: [] })).toBe(true);
        expect(check(base)).toBe(false);
    });

    it('uses the whole including facts outside a scanned field', () => {
        const check = accepts('ContextSchemeScanRequest');
        const scan = (whole: unknown) =>
            check({ text: 'body', document: { whole } });
        expect(scan({ marking: '', assertions: [] })).toBe(true);
        expect(scan({ assertions: [] })).toBe(true);
        expect(scan({})).toBe(false);
        expect(scan('rendered')).toBe(false);
    });

    it('keeps the whole available to parts read from assertion sets', () => {
        const check = accepts('ContextSchemeAggregateRequest');
        const facts = { assertionSets: [[]], role: 'part' };
        expect(
            check({ ...facts, document: { whole: { assertions: [] } } }),
        ).toBe(true);
        expect(check({ ...facts, document: { whole: {} } })).toBe(false);
        expect(check({ ...facts, inputFormat: 'short' })).toBe(false);
        expect(check({ ...facts, markings: ['A'] })).toBe(false);
        expect(check({ markings: ['A'], inputFormat: 'short' })).toBe(true);
    });
});

describe('report identities and alternatives', () => {
    it('preserves both picker identities in SDK records and validates each variant', () => {
        const standalone = JSON.parse(
            readFileSync(
                new URL(
                    '../../schemas/generated/json-schemas/suggestion.schema.json',
                    import.meta.url,
                ),
                'utf8',
            ),
        );
        expect(standalone.properties).toMatchObject({
            conceptId: { type: 'string' },
            presetId: { type: 'string' },
            kind: { type: 'string' },
            order: { type: 'integer' },
        });
        expect(standalone.required).toContain('kind');
        expect(standalone.required).not.toContain('conceptId');
        expect(standalone.required).not.toContain('presetId');
        const base = { label: 'A', name: 'A', description: 'A', group: 'G' };
        const concept = {
            ...base,
            kind: 'concept',
            categoryId: 'C',
            conceptId: 'A',
            views: {},
            selected: false,
            order: 1,
        };
        const preset = { ...base, kind: 'preset', presetId: 'A' };
        for (const check of [
            accepts('Suggestion'),
            new Ajv({ strict: false }).compile(standalone),
        ]) {
            expect(check(concept)).toBe(true);
            expect(check(preset)).toBe(true);
            expect(check({ ...concept, order: 1.25 })).toBe(false);
            expect(check({ ...concept, presetId: 'other' })).toBe(false);
            expect(check({ ...preset, conceptId: 'A' })).toBe(false);
            expect(check({ ...base, kind: 'preset' })).toBe(false);
        }
    });

    it('requires an explanation for each access denial', () => {
        const check = accepts('AccessRuleResult');
        const rule = {
            artifact: { kind: 'access', id: 'policy', version: '1' },
            ruleId: 'permission',
            ruleDigest: 'd',
        };
        const denied = { rule, name: 'Permission', outcome: 'denied' };
        expect(check(denied)).toBe(false);
        expect(check({ ...denied, reason: '' })).toBe(false);
        expect(check({ ...denied, reason: 'Missing attribute' })).toBe(true);
        expect(check({ ...denied, outcome: 'granted' })).toBe(true);
        expect(check({ ...denied, outcome: 'not-applicable' })).toBe(true);
    });

    it.each(['Change', 'ValidationError'])(
        'identifies the authored source of a %s',
        (name) => {
            const check = accepts(name);
            const base =
                name === 'Change' ? { action: 'replace' } : { id: 'e1' };
            const item = { ...base, kind: 'rule', message: 'Explanation' };
            expect(check(item)).toBe(false);
            expect(check({ ...item, ruleId: 'r' })).toBe(true);
            expect(check({ ...item, kind: 'future', ruleId: 'r' })).toBe(false);
            expect(check({ ...item, kind: 'future' })).toBe(true);
        },
    );

    it('identifies a missing category or group by its requirement', () => {
        const check = accepts('ValidationError');
        const error = {
            id: 'e1',
            kind: 'required-category',
            message: 'A level is required.',
        };
        expect(check(error)).toBe(false);
        const group = { ...error, ruleId: 'level-required' };
        expect(check(group)).toBe(true);
        expect(check({ ...group, categoryId: 'level' })).toBe(true);
    });

    it('locates a rejected value without altering the submitted spelling', () => {
        const check = accepts('ValidationError');
        const error = {
            id: 'e',
            kind: 'invalid-assertion-value',
            message: 'Invalid',
            assertionIndex: 2,
        };
        const fact = { categoryId: 'group', conceptId: 'item', value: '  ' };
        expect(check(error)).toBe(false);
        expect(check({ ...error, affectedConcepts: [fact] })).toBe(true);
        expect(check({ ...error, affectedConcepts: [fact, fact] })).toBe(false);
        expect(
            check({ ...error, affectedConcepts: [fact], assertionIndex: -1 }),
        ).toBe(false);
    });

    it('requires completed evaluation before an unread mark can offer a fix', () => {
        const check = accepts('UnreadMark');
        const mark = {
            text: '(X)',
            inner: 'X',
            leading: true,
            span: { start: 0, end: 3 },
            proposedFixes: [],
        };
        expect(check(mark)).toBe(true);
        expect(check({ ...mark, errors: [] })).toBe(true);
        const fix = {
            rendered: 'Y',
            message: 'Replace X',
            adds: [],
            removes: [],
            keeps: [],
            resolves: ['e1'],
        };
        const offer = { ...mark, proposedFixes: [fix] };
        expect(check(offer)).toBe(false);
        expect(check({ ...offer, errors: [] })).toBe(false);
        expect(
            check({
                ...offer,
                errors: [
                    { id: 'e1', kind: 'unmatched-token', message: 'Unknown X' },
                ],
            }),
        ).toBe(true);
    });

    it('keeps a forbidden translation terminal while allowing new response fields', () => {
        const cases = JSON.parse(
            readFileSync(
                new URL(
                    '../../conformance/wire/v1/corpus.json',
                    import.meta.url,
                ),
                'utf8',
            ),
        ).cases;
        const recorded = (id: string) =>
            cases.find((row: { id: string }) => row.id === id).response.body
                .result;
        const denied = recorded('ctx-crosswalk-translate.forbidden');
        const translated = recorded('ctx-crosswalk-translate.translated');
        const check = accepts('CrosswalkTranslationResult');
        expect(check({ ...denied, extra: true })).toBe(true);
        expect(check(translated)).toBe(true);
        expect(check({ ...denied, target: translated.target })).toBe(false);
        expect(check({ ...translated, forbiddenBy: denied.forbiddenBy })).toBe(
            false,
        );
    });
});

it('requires retry seconds for rate limits and accepts future codes', () => {
    const check = accepts('ErrorResponse');
    const limited = { code: 'RATE_LIMITED', message: 'Retry later' };
    expect(check(limited)).toBe(false);
    expect(check({ ...limited, retryAfter: 0 })).toBe(true);
    expect(check({ ...limited, retryAfter: -1 })).toBe(false);
    expect(check({ code: 'FUTURE_CODE', message: 'Explanation' })).toBe(true);
});

it('identifies every HTTP response for diagnostics', () => {
    type Response = { $ref?: string; headers?: Record<string, unknown> };
    type Path = Record<string, { responses: Record<string, Response> }>;
    for (const item of Object.values(paths as Record<string, Path>)) {
        for (const operation of Object.values(item)) {
            for (const response of Object.values(operation.responses)) {
                const body = response.$ref
                    ? components.responses[response.$ref.split('/').pop()!]
                    : response;
                expect(body.headers?.['X-Request-Id']).toEqual({
                    $ref: '#/components/headers/RequestId',
                });
            }
        }
    }
});

it.each([
    ['CrosswalkTranslationResult', 'status'],
    ['CrosswalkForbidMatch', 'kind'],
    ['ValueEncoding', 'type'],
    ['Suggestion', 'kind'],
    ['UnrepresentableValue', 'reason'],
])('names the alternatives used to deserialize %s', (name, tag) => {
    const schema = components.schemas[name];
    expect(schema.discriminator.propertyName).toBe(tag);
    const variants = new Set(Object.values(schema.discriminator.mapping));
    expect(new Set(schema.oneOf.map((v: { $ref: string }) => v.$ref))).toEqual(
        variants,
    );
});
