import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
import { routeDecls as decls } from '../src/route-decls/index.js';

/**
 * A route can say why it answers an error, and that wording belongs in the
 * published document rather than the bare shared envelope, so a caller reading
 * the spec learns not only that process can answer 400 but that an oversized
 * `parts` list is one of the reasons.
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

    it('says a deployment bounds the list-taking marking operations by body size and work, with no schema maximum', () => {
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
            expect(op.description, route).toMatch(/refused with 413/);
            expect(op.description, route).toMatch(/`_recognition_incomplete`/);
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
                        { properties: Record<string, { maxItems?: number }> }
                    >;
                };
            }
        ).components.schemas;
        for (const body of [
            'CtxSchemeProcessRequestBody',
            'CtxSchemeValidateRequestBody',
            'CtxSchemeExplainRequestBody',
        ]) {
            expect(bodies[body].properties.parts).toBeDefined();
            expect(bodies[body].properties.parts.maxItems).toBeUndefined();
        }
        // Negative control: a route that takes no list of markings says
        // nothing about a work ceiling.
        expect(
            spec.paths['/v1/ctx/{ctxId}/{version}/scheme/render'].post
                .description,
        ).not.toMatch(/work ceiling/);
    });
});
