import { expectTypeOf } from 'vitest';
import type {
    CategoryView,
    ConceptView,
    GuideRuleView,
    GuideViewResponse,
    RuleReference,
    SchemeViewResponse,
    SortType,
    StructuralView,
} from '../src/index';

/**
 * The scheme and guide views are declared separately so each can describe its
 * own members, but a component that renders either one takes the shared generic
 * shape. Both must stay exactly that shape for their item type.
 */
expectTypeOf<SchemeViewResponse>().toEqualTypeOf<StructuralView<ConceptView>>();
expectTypeOf<GuideViewResponse>().toEqualTypeOf<
    StructuralView<GuideRuleView>
>();

// A reader can present dependencies and overrides in order, even if their
// names collide. Identity belongs to the rule in its owning guide.
type RelatedRule = { rule: RuleReference; name: string };
expectTypeOf<GuideRuleView['dependsOn']>().toEqualTypeOf<RelatedRule[]>();
expectTypeOf<GuideRuleView['overrides']>().toEqualTypeOf<RelatedRule[]>();
expectTypeOf<CategoryView['sort']>().toEqualTypeOf<SortType[] | undefined>();
