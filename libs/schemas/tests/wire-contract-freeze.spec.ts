import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

/**
 * # Document-schema freeze gate
 *
 * The generated document JSON-schemas
 * (`generated/validation/v1/*.schema.json`) are 1.0-locked public
 * contracts: every SDK, integrator, and Studio consumes them. The
 * schemas-freshness check proves generated snapshots match the current
 * TypeScript source; it does NOT stop the source itself from changing shape.
 * This gate does: it diffs a normalized projection against a reviewed,
 * checked-in golden, so any shape change: a new field, a renamed field, a
 * loosened enum: fails CI until someone deliberately regenerates the golden in
 * the same commit.
 *
 * Ignore schema annotations so prose edits leave the projection unchanged.
 * A field named `description` in a document is part of its public shape.
 *
 * To accept a reviewed contract change: UPDATE_WIRE_CONTRACT=1 npx vitest run
 * tests/wire-contract-freeze.spec.ts (run from libs/schemas) then commit the
 * regenerated golden alongside the type change.
 *
 * The runtime holds a companion gate over the REST wire spec.
 */

const packageRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
);
const generatedDir = path.join(packageRoot, 'generated');
const fixturesDir = path.join(packageRoot, 'tests', 'fixtures');

const DOC_KEYS = new Set(['description', 'summary', 'example', 'examples']);

const SCHEMA_MAPS = new Set([
    'properties',
    'patternProperties',
    'definitions',
    '$defs',
    'dependentSchemas',
]);

function project(value: unknown, isSchemaMap = false): unknown {
    if (Array.isArray(value)) return value.map((item) => project(item));
    if (value !== null && typeof value === 'object') {
        const out: Record<string, unknown> = {};
        for (const key of Object.keys(value as object).sort()) {
            if (!isSchemaMap && DOC_KEYS.has(key)) continue;
            out[key] = project(
                (value as Record<string, unknown>)[key],
                !isSchemaMap && SCHEMA_MAPS.has(key),
            );
        }
        return out;
    }
    return value;
}

function loadDocumentSchemasProjection(): Record<string, unknown> {
    const documentDir = path.join(generatedDir, 'validation/v1');
    const out: Record<string, unknown> = {};
    for (const file of fs.readdirSync(documentDir).sort()) {
        if (!file.endsWith('.schema.json')) continue;
        out[file] = project(
            JSON.parse(fs.readFileSync(path.join(documentDir, file), 'utf8')),
        );
    }
    return out;
}

function goldenPath(name: string): string {
    return path.join(fixturesDir, name);
}

function checkAgainstGolden(name: string, current: unknown): void {
    const file = goldenPath(name);
    if (process.env.UPDATE_WIRE_CONTRACT === '1') {
        fs.mkdirSync(fixturesDir, { recursive: true });
        fs.writeFileSync(file, JSON.stringify(current, null, 4) + '\n');
    }
    const golden = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(
        current,
        `The 1.0-locked wire contract in '${name}' changed shape. Review the ` +
            'change deliberately, then regenerate the golden with ' +
            'UPDATE_WIRE_CONTRACT=1 and commit both together.',
    ).toEqual(golden);
}

describe('document JSON-schema freeze (scheme / guide / access / crosswalk / context / test suite)', () => {
    it('keeps document fields that share a name with a schema annotation', () => {
        const field = { type: 'string', description: 'Public guidance' };
        expect(project({ description: 'A rule', properties: { description: field } })).toEqual({
            properties: { description: { type: 'string' } },
        });
    });

    it('the full document-schema set matches the reviewed golden', () => {
        const current = loadDocumentSchemasProjection();
        // The set itself is contract: a definition schema appearing or
        // vanishing is as breaking as a field change.
        expect(Object.keys(current)).toEqual([
            'access.schema.json',
            'context.schema.json',
            'crosswalk.schema.json',
            'guide.schema.json',
            'scheme.schema.json',
            'test-suite.schema.json',
        ]);
        checkAgainstGolden('document-schemas-contract.golden.json', current);
    });
});
