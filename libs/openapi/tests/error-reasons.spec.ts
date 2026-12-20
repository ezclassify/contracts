import { readFileSync } from 'node:fs';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';

const { components, paths } = JSON.parse(
    readFileSync(new URL('../openapi.json', import.meta.url), 'utf8'),
);
const base = '/v1/ctx/{ctxId}/{version}';
const shared = [
    'empty-document',
    'invalid-document-date',
    'invalid-actor',
    'invalid-reason',
    'conflicting-guide-determination',
    'conflicting-manual-selection',
    'manual-selection-duplicates-finding',
];

describe('HTTP error reasons', () => {
    it('documents current reasons and accepts an unfamiliar reason', () => {
        const detail = components.schemas.ErrorDetail;
        for (const reason of [
            'required',
            'undeclared-field',
            'duplicate-key',
            ...shared,
            'unknown-finding',
            'stale-manual-selection',
        ]) {
            expect(detail.properties.reason.description).toContain(reason);
        }
        const accepts = new Ajv2020({ strict: false }).compile({
            components,
            $ref: '#/components/schemas/ErrorResponse',
        });
        const body =
            components.responses.BadRequest.content['application/json'].example;
        expect(body).toMatchObject({
            code: 'INVALID_INPUT',
            detail: { reason: 'required', field: '/text' },
        });
        expect(accepts({ ...body, detail: { reason: 'future-reason' } })).toBe(
            true,
        );
        expect(accepts({ ...body, detail: { reason: 1 } })).toBe(false);
    });

    it.each(['audit', 'decision'])(
        'separates invalid input from stale selections on %s',
        (operation) => {
            const { responses } = paths[`${base}/document/${operation}`].post;
            const invalid = responses['400'].description;
            expect(invalid).toContain('INVALID_INPUT');
            for (const reason of shared) expect(invalid).toContain(reason);
            expect(invalid.includes('unknown-finding')).toBe(
                operation === 'decision',
            );
            expect(invalid).not.toContain('stale-manual-selection');
            expect(responses['409']).toMatchObject({
                $ref: '#/components/responses/Conflict',
                description: expect.stringContaining('stale-manual-selection'),
            });
            expect(responses['409'].description).toContain('CONFLICT');
            expect(responses['409'].description).not.toContain(
                'unknown-finding',
            );
        },
    );

    it.each([
        ['access/check', 'post', 'access policy'],
        ['access/describe-requirements', 'post', 'access policy'],
        ['access/rules', 'get', 'access policy'],
        ['guide/view', 'get', 'guides'],
        ['guide/scan', 'post', 'guides'],
        ['guide/evaluate', 'post', 'guides'],
        ['crosswalk/translate', 'post', 'crosswalks'],
    ])('names the component required by %s', (path, method, component) => {
        const response = paths[`${base}/${path}`][method].responses['422'];
        expect(response.$ref).toBe(
            '#/components/responses/UnprocessableEntity',
        );
        expect(response.description).toContain('MISSING_COMPONENT');
        expect(response.description).toContain(component);
    });
});
