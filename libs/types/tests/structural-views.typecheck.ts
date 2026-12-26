import { expectTypeOf } from 'vitest';
import type {
    AssertionReference,
    CategoryRequirementDoc,
    CategoryView,
    ConceptView,
    FormatPhrase,
    GuideRuleView,
    GuideStructuralView,
    RuleReference,
    SchemeStructuralView,
    SortType,
    StructuralView,
} from '../src/index';

/**
 * The scheme and guide views are declared separately so each can describe its
 * own members, but a component that renders either one takes the shared generic
 * shape. Both must stay exactly that shape for their item type.
 */
expectTypeOf<SchemeStructuralView>().toEqualTypeOf<
    StructuralView<ConceptView>
>();
expectTypeOf<GuideStructuralView>().toEqualTypeOf<
    StructuralView<GuideRuleView>
>();

// A reader can present dependencies and overrides in order, even if their
// names collide. A rule may originate in a layer of the selected guide.
expectTypeOf<GuideRuleView['rule']>().toEqualTypeOf<RuleReference>();
expectTypeOf<GuideRuleView['matcherLabels']>().toEqualTypeOf<string[]>();
type RelatedRule = { rule: RuleReference; name: string };
expectTypeOf<GuideRuleView['dependsOn']>().toEqualTypeOf<RelatedRule[]>();
expectTypeOf<GuideRuleView['overrides']>().toEqualTypeOf<RelatedRule[]>();
expectTypeOf<CategoryView['sort']>().toEqualTypeOf<SortType[] | undefined>();

expectTypeOf<CategoryView['required']>().toEqualTypeOf<boolean>();

// One concept can sit in several categories, so a phrase says which one it
// means. An id alone would match the same concept written as something else.
expectTypeOf<FormatPhrase['concepts']>().toEqualTypeOf<AssertionReference[]>();
const phrase: FormatPhrase = {
    text: 'N2',
    concepts: [
        { categoryId: 'region', conceptId: 'NORTH' },
        { categoryId: 'level', conceptId: 'LEVEL_TWO' },
    ],
};
// @ts-expect-error A concept id does not say which category it is in.
const idsOnly: FormatPhrase = { ...phrase, concepts: ['NORTH', 'LEVEL_TWO'] };

// A marking can be established by one of several independent categories.
const level: CategoryRequirementDoc = {
    id: 'level-required',
    any_of: ['level', 'alternate'],
    establishes: 'marking',
};
const owner: CategoryRequirementDoc = {
    id: 'owner-required',
    applies_to: 'whole',
    when: { named_condition: 'controlled' },
    all_of: ['owner'],
};
// @ts-expect-error A requirement cannot use both lists.
const both: CategoryRequirementDoc = { ...level, all_of: ['owner'] };
// @ts-expect-error The role is already determined by applies_to.
const role: CategoryRequirementDoc = { ...owner, when: { role: 'part' } };
// @ts-expect-error A requirement evaluated for a document cannot establish a marking.
const conditional: CategoryRequirementDoc = {
    ...owner,
    applies_to: 'document',
    establishes: 'marking' as const,
};
