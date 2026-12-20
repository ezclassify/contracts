import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, expectTypeOf, it } from 'vitest';
import type {
    AccessDefinition,
    AccessLayer,
    ComponentRef,
    ContextAccessRef,
    ContextCrosswalkComponent,
    ContextCrosswalkRef,
    ContextDefinition,
    ContextFromComponentsArgs,
    ContextGuideRef,
    ContextSchemeRef,
    CrosswalkDefinition,
    CrosswalkLayer,
    CrosswalkLayerRemoval,
    Documented,
    GuideDefinition,
    GuideLayer,
    GuideLayerRemoval,
    LayerBinding,
    LayerBlockDoc,
    LayerDependency,
    ResolvedComponent,
} from '../src/index';

/** The shape every family's reference takes: a ref, with layers inside it. */
interface NestedRef {
    documentation?: string;
    id: string;
    version: string;
    layers?: ComponentRef[];
}

describe('layers bind by nesting, in the same shape for every family', () => {
    it('gives each family reference the id + version + layers shape', () => {
        expectTypeOf<ContextSchemeRef>().toEqualTypeOf<NestedRef>();
        expectTypeOf<ContextGuideRef>().toEqualTypeOf<NestedRef>();
        expectTypeOf<ContextCrosswalkRef>().toEqualTypeOf<NestedRef>();
        expectTypeOf<ContextAccessRef>().toEqualTypeOf<NestedRef>();
    });

    it('routes every layerable slot of a Context through those references', () => {
        expectTypeOf<
            ContextDefinition['context']['scheme']
        >().toEqualTypeOf<ContextSchemeRef>();
        expectTypeOf<ContextDefinition['context']['guides']>().toEqualTypeOf<
            readonly ContextGuideRef[] | undefined
        >();
        expectTypeOf<
            ContextDefinition['context']['crosswalks']
        >().toEqualTypeOf<readonly ContextCrosswalkRef[] | undefined>();
        expectTypeOf<ContextDefinition['context']['access']>().toEqualTypeOf<
            ContextAccessRef | undefined
        >();
    });

    it('keeps a Context free of any top-level layers sibling', () => {
        expectTypeOf<keyof ContextDefinition['context']>().toEqualTypeOf<
            | 'id'
            | 'version'
            | 'description'
            | 'documentation'
            | 'scheme'
            | 'guides'
            | 'crosswalks'
            | 'access'
        >();
    });

    it('resolves every component the same way, layers included', () => {
        expectTypeOf<ResolvedComponent['layers']>().toEqualTypeOf<
            { ref: ComponentRef; resolvedVersion: string }[] | undefined
        >();
    });
});

describe('the layer envelope is one envelope with per-family payloads', () => {
    it('uses type to distinguish each base document from its layers', () => {
        expectTypeOf<CrosswalkDefinition['crosswalk']['type']>().toEqualTypeOf<
            'crosswalk' | 'layer' | undefined
        >();
        expectTypeOf<GuideDefinition['guide']['type']>().toEqualTypeOf<
            'guide' | 'layer' | undefined
        >();
        expectTypeOf<AccessDefinition['access']['type']>().toEqualTypeOf<
            'access' | 'layer' | undefined
        >();
    });

    it('carries the family payload in the one layer block', () => {
        expectTypeOf<CrosswalkDefinition['crosswalk']['layer']>().toEqualTypeOf<
            CrosswalkLayer | undefined
        >();
        expectTypeOf<GuideDefinition['guide']['layer']>().toEqualTypeOf<
            GuideLayer | undefined
        >();
        expectTypeOf<AccessDefinition['access']['layer']>().toEqualTypeOf<
            AccessLayer | undefined
        >();
    });

    it('qualifies the base and every prerequisite by version', () => {
        expectTypeOf<LayerDependency>().toEqualTypeOf<`${string}@${string}`>();
        expectTypeOf<'base@1.0.0'>().toMatchTypeOf<LayerDependency>();
        expectTypeOf<'base'>().not.toMatchTypeOf<LayerDependency>();
    });

    it('binds every payload to one base', () => {
        expectTypeOf<LayerBinding>().toEqualTypeOf<{
            base: LayerDependency;
            requires?: LayerDependency[];
            documentation?: string;
        }>();
        expectTypeOf<LayerBlockDoc>().toMatchTypeOf<LayerBinding>();
        expectTypeOf<CrosswalkLayer>().toMatchTypeOf<LayerBinding>();
        expectTypeOf<GuideLayer>().toMatchTypeOf<LayerBinding>();
        expectTypeOf<AccessLayer>().toMatchTypeOf<LayerBinding>();
    });

    it('names removals by kind and id rather than by path', () => {
        expectTypeOf<CrosswalkLayerRemoval>().toEqualTypeOf<
            Documented & ({ mapping: string } | { selection: string })
        >();
        expectTypeOf<GuideLayerRemoval>().toEqualTypeOf<
            Documented & ({ rule: string } | { category: string })
        >();
    });
});

describe('an access layer can only add', () => {
    it('leaves no removal vocabulary to express', () => {
        expectTypeOf<AccessLayer>().toEqualTypeOf<{
            base: LayerDependency;
            requires?: LayerDependency[];
            documentation?: string;
        }>();
        expectTypeOf<keyof AccessLayer>().toEqualTypeOf<
            'base' | 'requires' | 'documentation'
        >();
    });

    it('is the one family whose payload is nothing but the binding', () => {
        expectTypeOf<keyof CrosswalkLayer>().toEqualTypeOf<
            'base' | 'requires' | 'removes' | 'restores' | 'documentation'
        >();
        expectTypeOf<keyof GuideLayer>().toEqualTypeOf<
            'base' | 'requires' | 'removes' | 'restores' | 'documentation'
        >();
    });
});

const srcDir = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../src',
);

/** The body of one `## Heading` section of a docblock, heading excluded. */
function docSection(source: string, heading: string): string {
    const start = source.indexOf(`## ${heading}`);
    expect(start, `no "## ${heading}" section found`).toBeGreaterThan(-1);
    const rest = source.slice(start + heading.length + 3);
    const end = rest.indexOf('## ');
    return end === -1 ? rest : rest.slice(0, end);
}

/** The docblock immediately above a declaration. */
function docBlockAbove(source: string, declaration: string): string {
    const at = source.indexOf(declaration);
    expect(at, `no declaration "${declaration}" found`).toBeGreaterThan(-1);
    const before = source.slice(0, at);
    const opened = before.lastIndexOf('/**');
    const closed = before.lastIndexOf('*/');
    expect(opened, `no docblock above "${declaration}"`).toBeGreaterThan(-1);
    return before.slice(opened, closed);
}

describe('layer composition documentation', () => {
    const source = readFileSync(path.join(srcDir, 'layer.ts'), 'utf8');
    const composition = docSection(source, 'Composition')
        .replace(/\n\s*\*\s?/g, ' ')
        .replace(/\s+/g, ' ');

    it('identifies the access policy restriction on overrides', () => {
        expect(composition).toMatch(/access layer may only add/i);
        expect(composition).toMatch(
            /rejects duplicate rule ids and condition names/i,
        );
    });

    it('explains which definition the composed result exposes', () => {
        expect(composition).toContain('only the effective definition');
        expect(composition).toContain('no record of the replaced element');
    });
});

describe('the runtime Context contract admits which layers it takes', () => {
    const contextSource = readFileSync(path.join(srcDir, 'context.ts'), 'utf8');
    const doc = docBlockAbove(
        contextSource,
        'export interface ContextFromComponentsArgs',
    );

    it.each(['scheme', 'guide', 'access', 'crosswalk'])(
        'names the supported %s layer family',
        (family) => {
            expect(doc.toLowerCase()).toContain(family);
        },
    );

    it('takes crosswalk stacks beside guide and access stacks', () => {
        expectTypeOf<
            ContextFromComponentsArgs['crosswalkComponents']
        >().toEqualTypeOf<ContextCrosswalkComponent[] | undefined>();
        expectTypeOf<ContextCrosswalkComponent>().toEqualTypeOf<{
            crosswalk: unknown;
            layers?: unknown[];
        }>();
    });
});
