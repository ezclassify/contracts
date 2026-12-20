import { expectTypeOf } from 'vitest';
import type {
    CategoryView,
    ConceptView,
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
expectTypeOf<GuideRuleView>().not.toHaveProperty('id');
expectTypeOf<GuideRuleView['matcherLabels']>().toEqualTypeOf<string[]>();
type RelatedRule = { rule: RuleReference; name: string };
expectTypeOf<GuideRuleView['dependsOn']>().toEqualTypeOf<RelatedRule[]>();
expectTypeOf<GuideRuleView['overrides']>().toEqualTypeOf<RelatedRule[]>();
expectTypeOf<CategoryView['sort']>().toEqualTypeOf<SortType[] | undefined>();
