import { readFileSync } from 'node:fs';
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
    it.each([
        'CtxSchemeValidateRequest',
        'CtxSchemeSuggestRequest',
        'CtxCrosswalkTranslateRequest',
    ])('%s reads precisely one source', (name) => {
        const check = accepts(name);
        const base =
            name === 'CtxCrosswalkTranslateRequest'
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
        'CtxSchemeProcessRequest',
        'CtxSchemeExplainRequest',
        'CtxAccessCheckRequest',
        'CtxAccessDescribeRequirementsRequest',
    ])('%s accepts facts alongside text', (name) => {
        const check = accepts(name);
        const base =
            name === 'CtxAccessCheckRequest' ? { userAttributes: {} } : {};
        expect(check({ ...base, marking: '', assertions: [] })).toBe(true);
        expect(check({ ...base, assertions: [] })).toBe(true);
        expect(check(base)).toBe(false);
    });

    it('uses the whole including facts outside a scanned field', () => {
        const check = accepts('CtxSchemeScanRequest');
        const scan = (whole: unknown) =>
            check({ text: 'body', document: { whole } });
        expect(scan({ marking: '', assertions: [] })).toBe(true);
        expect(scan({ assertions: [] })).toBe(true);
        expect(scan({})).toBe(false);
        expect(scan('rendered')).toBe(false);
    });

    it('keeps the whole available to parts read from assertion sets', () => {
        const check = accepts('CtxSchemeAggregateRequest');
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
