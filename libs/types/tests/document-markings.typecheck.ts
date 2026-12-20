import { expectTypeOf } from 'vitest';
import type {
    AccessDefinition,
    AssertionReference,
    ConceptColor,
    ConceptColorDoc,
    ContextCrosswalkDescriptor,
    CrosswalkDefinition,
    CrosswalkDisposition,
    CrosswalkMapping,
    CrosswalkMappingDoc,
    CrosswalkOutcome,
    CrosswalkSelectionOutcome,
    CrosswalkTargetDoc,
    CrosswalkTranslationInput,
    GuideBlock,
    GuideMetaView,
    GuideRule,
    GuideRuleDoc,
    GuideStructuralView,
    MarkingSchemeRefDoc,
} from '../src/index';

/**
 * Documents are written in snake_case and the wire in camelCase, so a document
 * shape and the wire shape carrying the same facts are separate types. The wire
 * keys stay exactly as published.
 */
expectTypeOf<CrosswalkMappingDoc['source']>().toEqualTypeOf<{
    documentation?: string;
    category: string;
    concept: string;
    value?: string;
}>();
expectTypeOf<CrosswalkOutcome['source']>().toEqualTypeOf<{
    categoryId: string;
    conceptId: string;
    value?: string;
}>();

/**
 * A described crosswalk is what its handbook prints: each side of a mapping is
 * text the engine writes, never the category and concept ids a translation
 * reports.
 */
expectTypeOf<CrosswalkMapping['source']>().toEqualTypeOf<string>();
expectTypeOf<CrosswalkMapping['targets']>().toEqualTypeOf<
    string[] | undefined
>();
expectTypeOf<CrosswalkTargetDoc>().toHaveProperty('copy_value');
expectTypeOf<CrosswalkOutcome['targets']>().toEqualTypeOf<
    AssertionReference[]
>();
expectTypeOf<CrosswalkSelectionOutcome['targets']>().toEqualTypeOf<
    AssertionReference[]
>();
// A translation requires exactly one source representation.
const fromText: CrosswalkTranslationInput = {
    crosswalkId: 'source-to-target',
    marking: 'OPEN',
};
const fromFacts: CrosswalkTranslationInput = {
    crosswalkId: 'source-to-target',
    assertions: [],
};
// @ts-expect-error Both sources would be ambiguous.
const conflicting: CrosswalkTranslationInput = { ...fromText, assertions: [] };
// @ts-expect-error The crosswalk id alone supplies no source marking.
const absent: CrosswalkTranslationInput = { crosswalkId: 'source-to-target' };
void fromFacts;
void conflicting;
void absent;
expectTypeOf<GuideBlock>().toHaveProperty('target_schemes');
expectTypeOf<AccessDefinition['access']>().toHaveProperty('target_scheme');
expectTypeOf<CrosswalkDefinition['crosswalk']>().toHaveProperty(
    'source_scheme',
);

/**
 * A document's part markings stay in the document: the rule and mapping shapes
 * an engine answers with carry none, and only the whole reaches a summary. A
 * guide, access policy or crosswalk names its marking scheme by reference,
 * never as `self`.
 */
expectTypeOf<ConceptColorDoc>().toHaveProperty('documentation');
expectTypeOf<ConceptColor>().not.toHaveProperty('documentation');
expectTypeOf<GuideRule>().not.toHaveProperty('documentation');
expectTypeOf<CrosswalkMapping>().not.toHaveProperty('documentation');
expectTypeOf<GuideRule>().not.toHaveProperty('marking');
expectTypeOf<CrosswalkMapping>().not.toHaveProperty('marking');
expectTypeOf<GuideRuleDoc['marking']>().toEqualTypeOf<string | undefined>();
expectTypeOf<CrosswalkMappingDoc['marking']>().toEqualTypeOf<
    string | undefined
>();

type Reference = MarkingSchemeRefDoc | undefined;
expectTypeOf<GuideBlock['marking_scheme']>().toEqualTypeOf<Reference>();
expectTypeOf<
    AccessDefinition['access']['marking_scheme']
>().toEqualTypeOf<Reference>();
expectTypeOf<
    CrosswalkDefinition['crosswalk']['marking_scheme']
>().toEqualTypeOf<Reference>();

type Whole = string | undefined;
expectTypeOf<GuideMetaView['marking']>().toEqualTypeOf<Whole>();
expectTypeOf<GuideStructuralView['marking']>().toEqualTypeOf<Whole>();
expectTypeOf<ContextCrosswalkDescriptor['marking']>().toEqualTypeOf<Whole>();

/**
 * `not-selected` is a fact about one translation, not a decision a document can
 * author or a selection can reach, so only an outcome carries it.
 */
expectTypeOf<CrosswalkOutcome['disposition']>().toEqualTypeOf<
    CrosswalkDisposition | 'unmapped' | 'not-selected'
>();
expectTypeOf<
    CrosswalkSelectionOutcome['disposition']
>().toEqualTypeOf<CrosswalkDisposition>();
