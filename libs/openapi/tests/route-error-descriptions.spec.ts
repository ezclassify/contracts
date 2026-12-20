import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
import { routeDecls as decls } from '../src/route-decls/index.js';

/**
 * A route can say why it answers an error, and that wording belongs in the
 * published document rather than the bare shared envelope, so a caller reading
 * the spec learns that process can answer 413 when a large `document.parts`
 * list can exhaust the work budget.
 */

const PACKAGE_ROOT = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
);

type Response = { $ref?: string; description?: string };
const spec = yaml.load(
    fs.readFileSync(path.join(PACKAGE_ROOT, 'openapi.yaml'), 'utf8'),
) as {
    paths: Record<
        string,
        Record<
            string,
            { description?: string; responses: Record<string, Response> }
        >
    >;
};

function specPath(routePath: string): string {
    return routePath.replace(/:([A-Za-z]+)/g, '{$1}');
}

describe('route error descriptions', () => {
    it('carries every route-level error description into the document, and only those', () => {
        let described = 0;
        for (const decl of decls) {
            const op =
                spec.paths[specPath(decl.path)]?.[decl.method.toLowerCase()];
            expect(op, `${decl.method} ${decl.path}`).toBeDefined();
            for (const err of decl.errorResponses) {
                const response = op!.responses[String(err.status)];
                expect(response.$ref).toMatch(/^#\/components\/responses\//);
                expect(response.description).toBe(err.description);
                if (err.description) described += 1;
            }
        }
        expect(described).toBeGreaterThan(0);
    });

    it('says a deployment refuses an oversized or over-budget call to the list-taking marking operations with 413, with no schema maximum', () => {
        // The deployment, not the contract, sets these bounds, so the routes
        // say what happens at them and the request schemas state no count.
        const routes = [
            'process',
            'validate',
            'explain',
            'aggregate',
            'check-coverage',
        ];
        for (const route of routes) {
            const op =
                spec.paths[`/v1/ctx/{ctxId}/{version}/scheme/${route}`].post;
            expect(op.description, route).toMatch(
                /refused with 413 and code `BODY_LIMIT`/,
            );
            expect(op.description, route).toMatch(
                /work ceiling is refused with 413 and code `WORK_LIMIT`/,
            );
            expect(op.responses['413']?.$ref, route).toBe(
                '#/components/responses/PayloadTooLarge',
            );
            expect(op.responses['400'].description ?? '', route).not.toMatch(
                /`parts`/,
            );
        }
        const bodies = (
            yaml.load(
                fs.readFileSync(
                    path.join(PACKAGE_ROOT, 'openapi.yaml'),
                    'utf8',
                ),
            ) as {
                components: {
                    schemas: Record<
                        string,
                        {
                            properties: Record<
                                string,
                                { $ref?: string; maxItems?: number }
                            >;
                        }
                    >;
                };
            }
        ).components.schemas;
        for (const body of [
            'ContextSchemeProcessRequest',
            'ContextSchemeValidateRequest',
            'ContextSchemeExplainRequest',
        ]) {
            expect(bodies[body].properties.document.$ref).toBe(
                '#/components/schemas/MarkingDocument',
            );
        }
        const parts = bodies.MarkingDocument.properties.parts;
        expect(parts).toBeDefined();
        expect(parts.maxItems).toBeUndefined();
        // A budget stop is a refusal, not a result that reads as invalid.
        for (const route of routes) {
            expect(
                spec.paths[`/v1/ctx/{ctxId}/{version}/scheme/${route}`].post
                    .description,
            ).not.toMatch(/_recognition_incomplete/);
        }
        // The scan alone answers at the ceiling, and says how far it got.
        expect(
            spec.paths['/v1/ctx/{ctxId}/{version}/scheme/scan'].post
                .description,
        ).toMatch(/reports how far it got in `limits`/);
        // Negative control: a route that takes no list of markings says
        // nothing about a work ceiling.
        expect(
            spec.paths['/v1/ctx/{ctxId}/{version}/scheme/render'].post
                .description,
        ).not.toMatch(/work ceiling/);
    });

    it('says an access operation refuses a budget stop with 413 rather than answering it', () => {
        // A denial must always mean a rule denied, so a call that runs out of
        // budget cannot come back as `granted: false`.
        for (const route of ['check', 'describe-requirements']) {
            const op =
                spec.paths[`/v1/ctx/{ctxId}/{version}/access/${route}`].post;
            expect(op.responses['413']?.$ref, route).toBe(
                '#/components/responses/PayloadTooLarge',
            );
            expect(op.description, route).toMatch(
                /work ceiling is refused with 413 and code `WORK_LIMIT`/,
            );
        }
        expect(
            spec.paths['/v1/ctx/{ctxId}/{version}/access/check'].post
                .description,
        ).toMatch(/`granted: false` always means a rule denied/);
    });

    it('tells a caller which limit a work-limit refusal reached', () => {
        const { components } = JSON.parse(
            fs.readFileSync(path.join(PACKAGE_ROOT, 'openapi.json'), 'utf8'),
        );
        const response = components.responses.PayloadTooLarge;
        expect(response.description).toContain('`detail.limit`');
        expect(response.content['application/json'].example).toMatchObject({
            code: 'WORK_LIMIT',
            detail: { limit: 'input-length' },
        });
        const detail = components.schemas.ErrorDetail;
        expect(detail.required ?? []).not.toContain('limit');
        const { description } = detail.properties.limit;
        for (const limit of [
            'input-length',
            'transitions',
            'lookups',
            'live-states',
            'sweep',
        ]) {
            expect(description).toContain(`\`${limit}\``);
        }
    });

    it('separates a describe-concept stop the query caused from one the authored catalog caused', () => {
        const op =
            spec.paths['/v1/ctx/{ctxId}/{version}/scheme/describe-concept'].get;
        expect(op.responses['413']?.description).toMatch(
            /Only the caller's query can cause this answer/,
        );
        expect(op.responses['500']?.description).toMatch(
            /defect in the scheme's content/,
        );
    });
});
