import { describe, expect, it } from 'vitest';
import Ajv from 'ajv';
import Ajv2020 from 'ajv/dist/2020';
import {
    accessSchema,
    contextSchema,
    crosswalkSchema,
    guideSchema,
    schemeSchema,
} from '../src/index';
import { testSuiteSchema } from '../src/test-suite-schema';

type Schema = {
    $ref?: string;
    type?: string;
    additionalProperties?: unknown;
    properties?: Record<string, Schema>;
    required?: string[];
    definitions?: Record<string, Schema>;
    $defs?: Record<string, Schema>;
};

// Follow the references used by each document. Test cases contain exact
// operation requests, whose entire input and options trees belong to the wire.
function checkDeclarations(root: Schema, suite: boolean) {
    const definitions = root.definitions ?? root.$defs ?? {};
    const visited = new Set<string>();
    function visit(value: unknown, path: string) {
        if (!value || typeof value !== 'object') return;
        const schema = value as Schema;
        if (schema.$ref) {
            const key = decodeURIComponent(schema.$ref.split('/').at(-1)!);
            if (visited.has(key)) return;
            visited.add(key);
            expect(definitions[key], schema.$ref).toBeDefined();
            if (suite && (key === 'TestInput' || key === 'TestOptions')) {
                expect(definitions[key].properties).not.toHaveProperty(
                    'documentation',
                );
                return;
            }
            visit(definitions[key], key);
        }
        // Suites start directly at the body. The other families wrap their
        // body in a single-key envelope. Open maps store user-chosen keys.
        if (schema.type === 'object' && schema.additionalProperties === false) {
            if (schema === root && !suite) {
                expect(schema.properties).not.toHaveProperty('documentation');
            } else {
                expect(schema.properties?.documentation?.type, path).toBe(
                    'string',
                );
                expect(schema.required ?? [], path).not.toContain(
                    'documentation',
                );
            }
        }
        for (const [key, child] of Object.entries(schema)) {
            if (key !== '$defs' && key !== 'definitions')
                visit(child, path + '.' + key);
        }
    }
    visit(root, 'root');
}

describe('author documentation', () => {
    it.each([
        ['scheme', schemeSchema],
        ['guide', guideSchema],
        ['access', accessSchema],
        ['context', contextSchema],
        ['crosswalk', crosswalkSchema],
        ['test suite', testSuiteSchema],
    ] as const)(
        '%s allows optional text on every authored declaration',
        (family, root) => {
            checkDeclarations(root, family === 'test suite');
        },
    );

    it.each([
        [
            'scheme',
            'LayerRemovalDoc',
            { concept: 'HIGH' },
            { category: 'level' },
        ],
        [
            'guide',
            'guide_layer_removal',
            { rule: 'alert' },
            { category: 'handling' },
        ],
        [
            'crosswalk',
            'CrosswalkLayerRemoval',
            { mapping: 'high' },
            { selection: 'score' },
        ],
        ['guide', 'guide_duration', { years: 1 }, { event: 'review' }],
        ['scheme', 'PositionSpecDoc', { after: 'LOW' }, { before: 'HIGH' }],
        ['scheme', 'RankSpecDoc', { above: 'LOW' }, { below: 'HIGH' }],
        [
            'scheme',
            'ConceptColor',
            { background: '#000', text: '#fff' },
            { foreground: '#fff' },
        ],
    ] as const)(
        '%s %s still requires exactly its declared operands',
        (family, key, target, other) => {
            const root = {
                scheme: schemeSchema,
                guide: guideSchema,
                crosswalk: crosswalkSchema,
            }[family];
            const draft7 = family === 'scheme';
            const definitions = draft7 ? 'definitions' : '$defs';
            const Validator = draft7 ? Ajv : Ajv2020;
            const validate = new Validator({ strict: false }).compile({
                [definitions]: root[definitions],
                $ref: '#/' + definitions + '/' + key,
            });
            const note = { documentation: 'Local practice.\nSee Appendix A.' };
            expect(validate(target)).toBe(true);
            expect(validate({ ...note, ...target })).toBe(true);
            expect(validate(note)).toBe(false);
            expect(validate({ ...note, ...target, ...other })).toBe(false);
            expect(validate({ ...target, documentation: 5 })).toBe(false);
        },
    );
});
