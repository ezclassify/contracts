import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * The access check says what it refuses and what the mark on an assertion
 * cannot protect, on the route itself, so a caller of any client reads it.
 */

const spec = JSON.parse(
    fs.readFileSync(
        path.join(
            path.dirname(fileURLToPath(import.meta.url)),
            '..',
            'openapi.json',
        ),
        'utf8',
    ),
) as {
    paths: Record<
        string,
        { post?: { operationId: string; description: string } }
    >;
    components: {
        schemas: Record<
            string,
            {
                properties?: Record<string, { type?: string }>;
                required?: string[];
            }
        >;
    };
};

describe('assertions marked refused', () => {
    it('are an optional flag on every assertion the API carries', () => {
        const assertion = spec.components.schemas.Assertion;
        expect(assertion?.properties?.refused?.type).toBe('boolean');
        expect(assertion?.required).not.toContain('refused');
    });

    it('are refused by the access check, which names the empty array it cannot catch', () => {
        const check = Object.values(spec.paths)
            .map((route) => route.post)
            .find((route) => route?.operationId === 'ctxAccessCheck');
        expect(check?.description).toContain('marked `refused`');
        expect(check?.description).toContain('An empty `assertions` array');
    });
});
