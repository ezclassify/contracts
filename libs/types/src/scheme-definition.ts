/**
 * SchemeDefinition: the canonical shape of an EzClassify scheme YAML/JSON file.
 *
 * This is the _input_ shape consumed by the loader. Property names use
 * snake_case to mirror the YAML exactly, structure preserves the envelope and
 * nested `data` / `parse` / `render` blocks, and field semantics match what the
 * YAML authors write (e.g. `position` is a spec, not a resolved number).
 *
 * Generated `scheme.schema.json` is derived from this interface via
 * `libs/schemas/build.mjs`; do not hand-edit the generated schema.
 *
 * Distinct from the runtime `Scheme` type in `./scheme.ts`, which is the
 * post-loader, resolved/flattened representation.
 */

import type { Documented, Explained } from './authoring.js';
import type { LayerBinding } from './layer';
import type {
    ConceptColor,
    ProcessingRole,
    RuleConditionTarget,
    RuleContributorQuantifier,
} from './scheme';

/**
 * Identify one element by kind and id, for example `{ concept: 'X' }`.
 */
export type LayerRemovalDoc = Documented & (
    | {
          /** The id of the concept to remove. */
          concept: string;
      }
    | {
          /** The id of the category to remove. */
          category: string;
      }
    | {
          /** The id of the category requirement to remove. */
          requirement: string;
      }
    | {
          /** The id of the scheme rule to remove. */
          rule: string;
      }
    | {
          /** The id of the recognizer to remove. */
          recognizer: string;
      }
    | {
          /** The id of the repair rule to remove. */
          repair_rule: string;
      }
    | {
          /** The id of the render format to remove. */
          render_format: string;
      }
    | {
          /** The id of the render surface to remove. */
          render_surface: string;
      }
    | {
          /** The view to remove, addressed `surface/view`. */
          render_view: string;
      }
    | {
          /** The id of the rollup pipeline to remove. */
          rollup_pipeline: string;
      }
    | {
          /** The id of the label preset to remove. */
          label_preset: string;
      }
    | {
          /** The id of the concept import to remove. */
          concept_import: string;
      }
);

/**
 * A scheme layer identifies the base scheme in `layer.base`.
 * Declare new elements in their usual sections. To replace an element in
 * place, supply its complete definition with the same id. Use `removes`
 * to exclude inherited elements and `restores` to reinstate earlier definitions.
 *
 * The element kinds, where each lives, and whether `removes` can name it:
 *
 * | Kind              | Section                 | Removable |
 * | ----------------- | ----------------------- | --------- |
 * | `category`        | `data.categories`       | yes       |
 * | `concept`         | `data.concepts`         | yes       |
 * | `concept_import`  | `data.concept_imports`  | yes       |
 * | `scope`           | `scopes`                | no        |
 * | `named_condition` | `named_conditions`      | no        |
 * | `requirement`     | `requirements`          | yes       |
 * | `recognizer`      | `parse.recognizers`     | yes       |
 * | `repair_rule`     | `parse.normalize`       | yes       |
 * | `rollup_pipeline` | `rollup_pipelines`      | yes       |
 * | `render_format`   | `render.formats`        | yes       |
 * | `render_surface`  | `render.surfaces`       | yes       |
 * | `render_view`     | `render.surfaces.views` | yes       |
 * | `rule`            | `rules`                 | yes       |
 * | `filter`          | `filters`               | no        |
 * | `label_preset`    | `ui.label_presets`      | yes       |
 *
 * A named condition is addressed by its key, a render surface by its
 * `surface`, a render view as `surface/view` with each id percent-encoded, and
 * every other element by its `id`. Removing a concept import takes the
 * concepts it produced with it. A header value that is not a collection (a
 * name, a parse or render setting, a `ui` setting) is not an element: a layer
 * overrides it by stating it. `accepted_warnings` is not an element either: a
 * layer's entries are added to those below it, and none can be taken away.
 *
 * A layer replaces a surface's entire default, whether it names one view
 * or a view per role. Each listed view replaces all fields of the matching
 * `surface/view`, including its role, format, cases and `also_read_in`.
 * Unlisted views remain available.
 *
 * A layer that replaces a concept restates all of it, its `list` included. A
 * layer that only adds a format may have to restate a concept from the base.
 * If the format writes that concept beside the values of another category and
 * the base says nothing about its `list`, the layer restates the concept with
 * the category that is its list, or with `list: none`.
 *
 * A layer that replaces a format keeps a field for every category the format
 * wrote below it, and that field writes each value wherever it was written
 * before: not only under a new `when`, behind another alternative or in a
 * `view_only` view that does not spell it. Otherwise a marking would lose the
 * value with nothing said, so the loader refuses the layer. Removing the
 * category lifts this.
 *
 * ## Removals
 *
 * Removing a category narrows the lists in requirements. If an `any_of`
 * would lose its last member, remove the requirement in the same layer.
 *
 * The loader removes references to deleted elements from rules, ranks and
 * replacement tables. Conditions treat a removed concept as absent and a
 * removed category as empty. Restate a condition if the loader cannot resolve
 * it after removal. Concepts that lose all categories or all parents disappear.
 * A concept whose `list` names a removed category stays and has no list.
 *
 * Rules with an impossible trigger or a missing operating category disappear.
 * An `exclusive` rule needs at least two members. Other rules with empty
 * targets disappear, with these exceptions. A `restrict` rule with no targets
 * allows nothing.
 *
 * An `add`, `require`, `require_any` or minimum `cardinality` rule may be left
 * needing something the layer removed. When a document below the removing layer
 * wrote the rule, the values that trigger it are removed too, and the load
 * returns a warning (`layer/leaves-out`) that names the rule, what it needs and
 * each value left out. When the removing layer or a later one wrote the rule,
 * the loader refuses the stack. It also refuses a rule whose trigger is not a
 * set of concepts it can remove.
 *
 * A removed element takes its bound format fields with it. Empty groups and
 * joins disappear. Removing a format also removes the views, cases and
 * `also_read_in` entries that use it. A surface disappears with its last view.
 * If the surface survives but loses its default view, declare a new default
 * in the same layer.
 *
 * A layer that states an inherited format again replaces its fields. The new
 * fields must still write every category the format wrote before, unless the
 * layer removes the category. Otherwise its values would disappear from the
 * text with nothing said, so the loader rejects the stack.
 *
 * Removing a view removes any formats only that view used. Replacing a view
 * leaves those formats in place. Each must still have a view or be explicitly
 * removed in the layer.
 *
 * A layer that states `provenance` replaces it whole. Removing a concept
 * `provenance` names is refused unless the same layer restates `provenance`.
 */
export interface LayerBlockDoc extends LayerBinding {
    /** Elements inherited from below that this layer takes away. */
    removes?: LayerRemovalDoc[];
    /**
     * Elements an earlier layer removed that this one brings back, with the
     * definition they had below. Naming an element in both `removes` and
     * `restores` is a load error.
     */
    restores?: LayerRemovalDoc[];
}

/**
 * Position spec for a concept: where it renders among the concepts of its
 * category.
 *
 * - `'first'` / `'last'`: ahead of or behind every other position.
 * - Number: absolute position; lower renders earlier.
 * - `{ after: <id> }`: renders after the named concept.
 *
 * A relative spec names a concept of the same category. A name that resolves
 * to no concept places this one last and reports a warning; relative specs
 * that form a cycle are a load error.
 */
export type PositionSpecDoc =
    | 'first'
    | 'last'
    | number
    | (Documented & {
          /** The concept this one renders after. */
          after: string;
      });

/**
 * Rank spec for a concept: its severity for rank-based rollup (max, min).
 *
 * - `'top'` / `'bottom'`: highest or lowest rank.
 * - Number: absolute rank; higher is more severe.
 * - `{ above: <id> }`: more severe than the named concept.
 *
 * A relative spec names a ranked concept of the same category. A name that
 * resolves to no ranked concept gives this one the top rank, failing closed,
 * and reports a warning; relative specs that form a cycle are a load error.
 */
export type RankSpecDoc =
    | 'top'
    | 'bottom'
    | number
    | (Documented & {
          /** The concept this one ranks above. */
          above: string;
      });

/** Comparison operator for a structured `when:` condition. */
export type ConditionOperator =
    | 'has_content'
    | 'has_concept'
    | 'not_has_concept'
    | 'every_has_concept'
    | 'any_lacks_concept'
    | 'count_gt'
    | 'count_gte'
    | 'count_eq'
    | 'count_lt'
    | 'count_lte'
    | 'min_rank'
    | 'subset_of'
    | 'shares_concept_with';

/**
 * A single condition in a `when:` block.
 *
 * Every condition names its category with `category`, wherever the `when:`
 * sits: a rule, a category default, a render format, a rollup pipeline or a
 * filter. The shorthand `is:` packs an operator+value into one string (e.g.
 * `'has_content'`, `'count_eq 1'`). `has:` is shorthand for `operator:
 * has_concept, value: <id>`.
 */
export interface ConditionDoc extends Documented {
    /** Category ID to evaluate against. */
    category?: string;
    /** Shorthand: equivalent to `operator: has_concept, value: <concept-id>`. */
    has?: string;
    /** Combined operator+value shorthand (e.g. `'has_content'`, `'count_eq 1'`). */
    is?: string;
    /** Explicit operator (used when `is`/`has` is not a fit). */
    operator?: ConditionOperator;
    /**
     * Operand for the operator: a concept id for the concept tests, a category
     * id for `subset_of` and `shares_concept_with`, and a number for the
     * `count_*` and `min_rank` tests.
     */
    value?: string | number;
    /**
     * For `subset_of`, in place of `value`: the concepts the category may hold
     * for the condition to hold. Each must belong to the category. An empty
     * category satisfies it. Under `none`, the condition says the category
     * holds a concept outside the list. Concepts are compared as they stand in
     * the marking; a group concept is not expanded to its members.
     *
     * Because an empty category satisfies it, a rule that relaxes something
     * when only the listed concepts are present needs a `has_content`
     * condition beside this one.
     *
     * @minItems 1
     */
    values?: string[];
    /** Marking role filter ('whole' or 'part'). 'part' needs the scheme's part block. */
    role?: ProcessingRole;
    /**
     * Which assertion set to evaluate: 'self' (default), 'whole' (the whole
     * a part is read with; needs the scheme's part block), or 'contributors'
     * (each input to an aggregate or each part supplied with a whole).
     * A condition on contributors requires at least one contributor and
     * must hold for each of them.
     */
    target?: RuleConditionTarget;
}

/** A reference to a reusable condition declared in `scheme.named_conditions`. */
export interface NamedConditionRefDoc extends Documented {
    /** Named-condition ID from this document or from a base/required layer. */
    named_condition: string;
}

/** A nested boolean block in a rule's `when:` tree. */
export interface WhenQuantifierDoc extends Documented {
    /** Evaluate the complete boolean expression separately for each contributor. */
    target?: 'contributors';
    /**
     * Combine contributor results using any, all (default), or none. Valid only
     * with target: contributors. A missing or empty contributor set never
     * satisfies the block, including when quantifier is all or none.
     */
    quantifier?: RuleContributorQuantifier;
    /**
     * Quantifier: at least one item must hold. Items are conditions or nested
     * quantifiers.
     */
    any?: Array<ConditionDoc | NamedConditionRefDoc | WhenQuantifierDoc>;
    /** Quantifier: every item must hold. */
    all?: Array<ConditionDoc | NamedConditionRefDoc | WhenQuantifierDoc>;
    /** Quantifier: no item may hold. */
    none?: Array<ConditionDoc | NamedConditionRefDoc | WhenQuantifierDoc>;
    /** Category-shorthand: any concept in this category triggers the rule. */
    category?: string;
    /**
     * Restrict the contexts in which this `when` block applies. Recognized
     * context names include `'render'` and `'suggest'`. Omit (or use the array
     * form of `when:`) to apply in every context.
     */
    scope?: string[];
}

/**
 * A rule's `when:` field: the trigger condition.
 *
 * Forms accepted by the loader:
 *
 * - String: concept ID that must be present.
 * - Array of strings: any-of concept IDs.
 * - Array of conditions: implicit all-of (every condition must hold).
 * - Object with `{any|all|none}` quantifiers and/or `{category: X}` shorthand.
 */
export type WhenDoc =
    | string
    | Array<string | ConditionDoc | NamedConditionRefDoc | WhenQuantifierDoc>
    | ConditionDoc
    | NamedConditionRefDoc
    | WhenQuantifierDoc;

/**
 * A reusable condition: its test, and a name and a sentence for people.
 *
 * The test is a single condition or an `any`, `all` or `none` block, written
 * beside the name. The string and list forms of `when` are not accepted here,
 * because they leave no place for the name. A condition written inline, in a
 * rule or inside a block, carries neither field.
 */
export type NamedConditionDoc = Explained &
    (ConditionDoc | NamedConditionRefDoc | WhenQuantifierDoc);

/** The display color pair as authored on a concept or a color rule. */
export interface ConceptColorDoc extends ConceptColor, Documented {}

/** A scheme-default display-color outcome chosen by a rule condition. */
export interface MarkingColorRuleDoc extends Documented {
    /**
     * Rule condition, in the same `when` syntax scheme rules use. Omit only on
     * the final entry to create an unconditional/anything-else fallback.
     */
    when?: WhenDoc;
    /** Complete background/text pair to apply when the condition matches. */
    color: ConceptColorDoc;
}

/**
 * Rule actions recognized by the engine.
 *
 * One of them puts values in:
 *
 * - `add`: every target is added to `category`, which the rule must name, and
 * the marking is still checked for them. If a target could not be added, for
 * example because another rule forbids it, the marking is refused with the
 * rule's `message`. Nothing the author stated is removed to make room. A
 * picker never asks for the targets first, since the engine supplies them.
 * Values are added before and after parts are combined, so a rule that sets
 * `phases` must name `pre-merge` or `post-merge`.
 *
 * Three of them check which of the targets a marking must or may hold:
 *
 * - `require`: every target must be present, in any category. It only checks
 * and never adds a value; to add one, use `add`. A `require` rule that lists
 * its targets names no `category`. To check for a target in one category, use
 * `require_any` with that category, and one rule for each target when all of
 * them are needed. To check that every value of one category is also in
 * another, use the target `{ values_of: <category> }` and name the other in
 * `category`. See `ValuesOfSelectorDoc`.
 * - `require_any`: at least one target must be present, in `category` when the
 * rule names one and anywhere in the marking otherwise. It only checks; it
 * never adds a value.
 * - `restrict`: `category` may hold only the targets. The rule must name
 * `category`, and an empty category satisfies it. Permissive processing
 * removes the values the targets do not allow.
 *
 * One of them says where a group stands for its members:
 *
 * - `expand_group`: an `expandable` group in `category` is expanded to its
 * `members` for conditions, other rules, roll-ups and coverage checks to
 * compare. The group stays, and a member that only the expansion added is not
 * written. Without this rule, a group in the category is compared as itself,
 * and so is a group that is not `expandable`. The `when` of an access rule is
 * a condition and follows this rule. Comparing a reader with the marking does
 * not: that reads the `members` of every group.
 *
 * A `require` or `require_any` rule that runs in `suggest`, as one with no
 * `phases` does, is also a prerequisite in a picker: the targets it needs are
 * shown as still to choose. Naming a `category` on `require_any` does not
 * change that. A rule with a `values_of` target is not one: the picker shows
 * nothing for it, and the marking is checked once the values are chosen.
 *
 * One of them only advises:
 *
 * - `warn`: when the rule's `when` holds, the result carries its `message` as a
 * warning. The marking stays exactly as it was: nothing is added or removed,
 * the rendering does not change, and `valid` is decided by the other rules
 * alone. A `warn` rule needs a `message` and names no `target`, `category`
 * or other operand, because it acts on nothing.
 */
export type RuleActionDoc =
    | 'forbid'
    | 'exclusive'
    | 'add'
    | 'require'
    | 'require_any'
    | 'restrict'
    | 'copy'
    | 'inherit_parents'
    | 'expand_group'
    | 'cardinality'
    | 'supersede'
    | 'warn';

/**
 * A rule target that names concepts by description rather than one by one. A
 * target holds exactly one selector, and each belongs to its own actions:
 *
 * - `children_of`, the concepts under a parent: `require_any`, `forbid` and
 * `restrict`, the actions that ask whether one of a set is present, keep a
 * set out, or keep a category to a set. See `ChildrenOfSelectorDoc`.
 * - `values_of`, the values the marking has in a category: `require` only. See
 * `ValuesOfSelectorDoc`.
 *
 * Any other action refuses the selector at load.
 */
export type RuleTargetSelectorDoc = ChildrenOfSelectorDoc | ValuesOfSelectorDoc;

/**
 * Every concept whose `parents` list names a concept.
 *
 * `{ children_of: PROGRAM }` stands for every concept whose `parents` list
 * names `PROGRAM`. Only direct children count: a concept whose parent is itself
 * a child of `PROGRAM` is not one. The set is read from the scheme as composed,
 * after every layer has added and removed its concepts, so a layer that adds a
 * child needs no rule of its own, and a scheme with no children of `PROGRAM`
 * has an empty set. The children are the concepts the scheme declares in
 * `data.concepts` or produces from a concept import.
 *
 * Where a rule needs one of its targets (`require_any`), an empty set fails
 * every marking the rule fires on: a concept that requires one of its children
 * is refused while it has none.
 */
export interface ChildrenOfSelectorDoc extends Documented {
    /**
     * The concept whose direct children are the targets.
     *
     * @minLength 1
     */
    children_of: string;
}

/**
 * Every value the marking has in one category, which a `require` rule also
 * requires in another.
 *
 * With `target: { values_of: owners }` and `category: shared_with`, the rule
 * says: require the values of owners in shared_with. The marking is refused
 * when a value of `owners` is missing from `shared_with`, and the rule is met
 * when `owners` is empty. It only checks. It never adds a value, so a missing
 * one stays missing until the author adds it or accepts the offered fix.
 *
 * What counts is the settled marking: what the author wrote, and what
 * defaults, other rules and a valid whole supplied. This is so in both
 * categories. A value that a different rule or a default put in `shared_with`
 * meets the requirement, so meeting it does not show that the author chose
 * that value.
 *
 * - In `owners`, a group is one value. A member that only the group's expansion
 * added is not asked for.
 * - In `shared_with`, a group counts as its members only where the scheme
 * expands it: the group is `expandable`, and an `expand_group` rule for
 * `shared_with` applies to this marking. Otherwise the group counts only as
 * itself. That a reader in the group may meet a member's requirement when
 * access is checked does not count here.
 * - When a part takes either category from its whole and there is no valid
 * whole to take it from, the values are not known. The part is refused for
 * that, and this rule is not judged.
 *
 * All the missing values are reported in one error. The offered fix adds every
 * missing value to `shared_with` and changes nothing else, with one exception.
 * If the part took `shared_with` from its whole, the fix writes out the values
 * it took in place of the word that stood for them, so that none is lost. It
 * then removes that word and nothing else, and says so. One fix may settle
 * another error too, and then it states that change as well. No fix ever meets
 * this rule by removing a value of `owners` or a value the rule's `when` names.
 *
 * No fix is offered when `shared_with` cannot hold one of the missing values,
 * or when the corrected marking would have a new error, such as a rule it
 * breaks or a part that exceeds its whole, and no combined fix works. The
 * author then corrects the marking by hand.
 *
 * The scheme is refused at load when the rule names no `category`, when
 * `category` is the same category or holds only one value, when the two
 * categories have no concept in common, or when a concept in both takes typed
 * text.
 */
export interface ValuesOfSelectorDoc extends Documented {
    /**
     * The category whose values must also be in the rule's `category`.
     *
     * @minLength 1
     */
    values_of: string;
}

/**
 * A scheme rule: a trigger condition, an action, and action-specific
 * parameters.
 */
export interface SchemeRuleDoc extends Documented, Explained {
    /**
     * Unique rule identifier within the scheme. The prefix `_` is reserved.
     *
     * @minLength 1
     * @pattern ^[^_]
     */
    id: string;
    /**
     * This rule's part marking, written in the scheme the document's
     * `marking_scheme` names. Text, never interpreted: no engine parses it,
     * checks it, acts on it, or reports it. Only when the marking scheme
     * declares a part block.
     */
    marking?: string;
    /** Trigger condition. See `WhenDoc`. */
    when?: WhenDoc;
    /** What to do when the rule fires. */
    action: RuleActionDoc;
    /**
     * Surfaces the rule applies to, as scheme scope ids. A leading `!` excludes
     * one. Absent means every surface.
     */
    surfaces?: string[];
    /**
     * Evaluation contexts the rule runs in. Absent means every one of them.
     *
     * These are the contexts the engine actually asks about, not a parallel
     * naming of the pipeline:
     *
     * - `pre-merge`: each input set on its own, before rollup, and a standalone
     * `process()` call
     * - `post-merge`: the merged whole, after rollup
     * - `validate`: an explicit `validate()` call
     * - `suggest`: suggestion generation
     *
     * Inclusion only. A rule that names contexts runs in those and no others;
     * there is no `!` form, because the closed list makes the complement
     * writable and one way to say a thing keeps a scope readable.
     */
    phases?: Array<'pre-merge' | 'post-merge' | 'validate' | 'suggest'>;
    /**
     * Where in the governing document this rule was read from. Free text, e.g.
     * `Example Guide, p. 12`.
     *
     * Provenance only: nothing parses it, matches on it, or renders it.
     * Distinct from `explanation` (what the rule does) and `message` (what a
     * violation tells the author).
     */
    citation?: string;
    /**
     * Validation error message for the constraint actions (forbid, add,
     * require, require_any, restrict, exclusive, cardinality), and the warning
     * a `warn` rule gives, which it requires.
     */
    message?: string;
    /**
     * What the action acts on: a concept or category id, a list of them, or a
     * selector that names concepts by description, such as
     * `{ children_of: PROGRAM }` or `{ values_of: owners }`. See
     * `RuleTargetSelectorDoc`.
     */
    target?: string | string[] | RuleTargetSelectorDoc;
    /**
     * Target category: disambiguates multi-category concepts or specifies the
     * operating category.
     *
     * An `add` rule requires it: it is the category the targets are added to,
     * and each target belongs to it. A `restrict` rule requires it: it is the
     * category the rule restricts to the targets. On a `require_any` rule it
     * says where a target must appear. A `require` rule with a `values_of`
     * target requires it: it is the category that must also hold those values.
     * Any other `require` rule may not name one, because it looks for its
     * targets in every category.
     */
    category?: string;
    /** For supersede: what replaces the target. */
    with?: string | Record<string, unknown>;
    /** For copy: the category concepts are copied from. */
    from?: string;
    /**
     * For copy: the category concepts are copied into. For inherit_parents: the
     * category an inherited parent goes in by preference.
     */
    to?: string;
    /** For copy: a concept that is never copied. */
    exclude?: string;
    /**
     * For cardinality: minimum concept count.
     *
     * @asType integer
     */
    min?: number;
    /**
     * For cardinality: maximum concept count.
     *
     * @asType integer
     */
    max?: number;
    /**
     * For exclusive: priority among derived concepts during repair or rollup
     * (first = highest priority). Repair preserves author-stated concepts.
     */
    rank?: string[];
}

/**
 * A regulatory or handling notice attached to a concept: the text the marking
 * requires, plus how it is categorized, whether it is mandatory, and an
 * optional condition. Where the text is placed in a document is the host's
 * convention, not part of the scheme.
 */
export interface ConceptNoticeDoc extends Documented {
    /** Notice category. */
    type: 'warning' | 'admonition';
    /** Whether this notice MUST be displayed (regulatory requirement). */
    required: boolean;
    /** The notice text to display. */
    text: string;
    /** Concept ID: only show this notice when this concept is also present. */
    condition?: string;
    /**
     * The value this notice is registered under in a view's own notice
     * vocabulary, keyed by view name, e.g. `{ xml: 'N1' }`.
     *
     * Only for a view that has such a vocabulary. A view with no entry here
     * carries the notice unregistered, which is what a view says when its
     * vocabulary does not enumerate this notice. The registration sits on the
     * notice rather than on a format because it is a property of the notice: a
     * concept carrying two notices registers each one separately, and a format
     * that writes the notice is not the thing that names it.
     */
    views?: Record<string, string>;
}

/** Applicability metadata: which organizations use this concept. */
export interface ConceptApplicabilityDoc extends Documented {
    /** Identifiers of the organizations that use this concept. */
    organizations?: string[];
    /** Human-readable note about applicability. */
    note?: string;
}

/**
 * How a free-text value is spelled on the wire and how it is stored.
 *
 * A codec, not a validator: every encoding states both directions, so a value
 * this contract accepts is a value the contract can write back. A bare regex
 * declares what may be read and says nothing about how to print the stored
 * value again, which is why no encoding takes a regex.
 */
export type ValueEncodingDoc = Documented & (
    | {
          /** Plain text, stored exactly as supplied. */
          type: 'text';
          /**
           * Reject a value longer than this many characters.
           *
           * @asType integer
           */
          max_length?: number;
          /**
           * A validation constraint on the value: it is rejected unless the
           * whole value matches. Anchoring is implicit and total, so a partial
           * match is a rejection.
           *
           * This is not a recognition device and never becomes one. It does not
           * tell the reader where this concept's text starts or ends, it does
           * not compete with any other reading, and nothing is extracted from
           * it: the value is found by the field that binds it and then checked
           * against this.
           *
           * A pattern that describes a shape belongs in `calendar-date` or
           * `composite`, which say how to write the value again as well as how
           * to read it.
           */
          pattern?: string;
      }
    | {
          /**
           * A calendar date: a real year, month and day, with leap years and
           * month lengths enforced. Never a timestamp, never timezone-shifted.
           */
          type: 'calendar-date';
          /** The spelling the value is stored in. */
          canonical: 'YYYY-MM-DD';
          /** Spellings accepted on input. */
          accepts: Array<'YYYYMMDD' | 'YYYY-MM-DD'>;
          /** Per-view output spelling; views not named here use `canonical`. */
          views?: Record<string, 'YYYYMMDD' | 'YYYY-MM-DD'>;
      }
    | {
          /** An ordered set of components stored as one normalized string. */
          type: 'composite';
          /** Joins the components. */
          separator?: string;
          /** The components, in the order they are written. */
          fields: CompositeFieldDoc[];
      }
);

/**
 * One component of a `composite` encoding.
 *
 * A `concept` component names words inside the value. It identifies them; it
 * does not assert them as top-level facts of the marking.
 */
export interface CompositeFieldDoc extends Documented {
    /** Component name, used in diagnostics. */
    name: string;
    /** Whether the component is free text or a reference to known concepts. */
    type: 'text' | 'concept';
    /** Whether the component must be present. Default true. */
    required?: boolean;
    /** Written once before the component. */
    prefix?: string;
    /** Written once after the component. */
    suffix?: string;
    /** `type: concept`: the concept ids this component may name. */
    concepts?: string[];
    /** `type: concept`: the view the component is written in. */
    view?: string;
}

/**
 * A hint for finding free text that no field has bound yet.
 *
 * It helps recognition locate the start of an unlabeled run of text. It is not
 * a constraint on the language of a field that is already bound: an event
 * description supplied explicitly is still an event description whatever word
 * it opens with.
 */
export interface TextInputRecognitionDoc extends Documented {
    /** Words that may open an unbound run of this concept's free text. */
    begins_with_word?: string[];
}

/** Free-text input configuration for a concept that accepts user-typed text. */
export interface TextInputDoc extends Documented {
    /** Hint text shown in the UI input field. */
    placeholder?: string;
    /** Display label for the text input in forms. */
    label?: string;
    /** Whether a value must be provided (default true). */
    required?: boolean;
    /** How the value is spelled and stored. Absent means plain text. */
    encoding?: ValueEncodingDoc;
    /** Hint for locating this concept's free text when nothing has bound it. */
    recognition?: TextInputRecognitionDoc;
}

/**
 * An alias that only means this concept in a particular position.
 *
 * The plain `aliases` list is unconditional. This one carries the condition the
 * domain actually states, so a two-letter token that means one thing at the
 * head of a marking and another after a category does not have to be guessed at
 * by the engine. `position` is measured in the original recognized region,
 * after any wrapper is stripped and before any reordering.
 */
export interface InputAliasDoc extends Documented {
    /** The text recognized as this concept. */
    text: string;
    /** Where in the marking region the text must appear. */
    position?: 'leading' | 'non-leading';
    /** The category this text must follow, when that is the domain's rule. */
    after_category?: string;
}

/** A concept: the core unit of a scheme. */
export interface ConceptDoc extends Documented {
    /** Unique concept identifier within the scheme. */
    id: string;
    /** Human-readable display name. */
    name: string;
    /**
     * Part marking for the concept entry in the document's marking scheme.
     * Reference displays use it for views and members without a more specific
     * marking. Record requirements belong in scheme rules.
     */
    marking?: string;
    /** Part marking for the view values, separate from their literal spellings. */
    views_marking?: string;
    /** Part marking for the group's membership, separate from its member ids. */
    members_marking?: string;
    /**
     * Display representations keyed by view name; must include 'default'. A
     * plain string expands to all view keys.
     *
     * A view value may carry one placeholder, `{value}`, which the renderer
     * fills with the assertion's free-text value. Any other placeholder is
     * invalid and causes a compile error. Alternate representations live
     * in typed text-input encodings, which define parsing and rendering
     * per declared view.
     *
     * A value that has to print in more than one shape per view says so in its
     * own `text_input.encoding`, which states both directions. A
     * `calendar-date` stores one canonical spelling and names a per-view
     * spelling; a `composite` names its components.
     */
    views:
        | string
        | {
              /** The representation used when no other view is asked for. */
              default: string;
              [view: string]: string;
          };
    /**
     * Portable scheme-default display color pair (`{ background, text }`, both
     * CSS hex). In category mode it is allowed only on concepts in the category
     * named by `render.color_from`. Hosts may override it.
     */
    color?: ConceptColorDoc;
    /** Alternative strings that parse to this concept (case-insensitive). */
    aliases?: string[];
    /** Aliases that mean this concept only in a stated position. */
    input_aliases?: InputAliasDoc[];
    /** Category IDs this concept belongs to. */
    categories: string[];
    /** Broader concept IDs forming a hierarchy chain. */
    parents?: string[];
    /** Position spec: relative ordering within a category. */
    position?: PositionSpecDoc;
    /** Rank spec: severity ordering for max/min rollup. */
    rank?: RankSpecDoc;
    /**
     * Tier label. Marks this concept as a partial marking that must attach to a
     * parent.
     */
    tier?: string;
    /**
     * For group concepts: the member concept IDs. Each must be a concept in the
     * scheme.
     *
     * When a marking names the group, a reader who holds the group meets it.
     * Where one match is enough, so does a reader who holds any one of its
     * members, through any groups among them. Where every value is needed, the
     * reader must hold the group or all of its members. This is the same
     * whether or not the group is `expandable`. A group a reader holds is only
     * itself: it matches a marking that names that group, and no marking that
     * names its members.
     *
     * When markings are combined or compared with each other, the members are
     * read only if the group is `expandable`.
     */
    members?: string[];
    /**
     * Whether this group stands for its members when markings are combined or
     * compared with each other. An `expand_group` rule says in which category
     * and when; this says whether it applies to this group. Conditions, other
     * rules, roll-ups and coverage then read the members, and the marking is
     * still written with the codes its author wrote. A count of a category's
     * values reads them in every category the group is in.
     *
     * It does not change how a reader is compared with a marking: that reads
     * the `members` with or without it. It can change which access rules apply,
     * because the `when` of an access rule is a condition on the marking.
     *
     * Default false: the group is compared as itself, even where its `members`
     * are listed, so a rollup shares it only when every part names it. A group
     * inside another group is expanded only if it is expandable too.
     *
     * The loader refuses it on a concept with no members, and on one in no
     * category an `expand_group` rule names.
     */
    expandable?: boolean;
    /**
     * Whether this group consumes its members, which happens only when parts
     * are combined: a single marking is never rewritten. When the combined
     * marking holds the group, a member that some part wrote is not written
     * beside it, and the explanation names it in `leftOut`.
     *
     * Default false: the member is written beside the group. The member stays
     * among the assertions either way. When consumed, its source and
     * confidence are those of a member its group leads to, as they are when
     * the written result is read.
     *
     * A member stays beside the group when leaving it out would lose or change
     * something: it has a value of its own, it heads a list that holds
     * anything, a tier child is written on it, a rule or a rollup step of the
     * scheme puts it in the result, or the written result would read back with
     * other facts. In that last case the group consumes nothing in the
     * category, and the explanation says so.
     *
     * The loader refuses it on a group that is not `expandable`.
     */
    consumes_members?: boolean;
    /** Scope IDs this concept is visible in. */
    scopes?: string[];
    /**
     * Whether this concept is deprecated. It still reads, and a marking that
     * carries it gets a warning. Processing puts `deprecated_replacement` in
     * its place. With no replacement the concept is retired, and processing
     * drops it.
     *
     * A concept that heads a `list`, or stands for its whole's, is different,
     * because dropping it would lose who the marking names. It goes to a
     * replacement that heads a list, and its own list goes with it. It stays as
     * marked when nothing replaces it, when the marking already has the
     * replacement or a value in its list, or when that list could not hold every
     * value of this one. It also stays when going would change what the marking
     * means: when something that refuses the marking would no longer refuse it,
     * or when the scheme would add different values to it.
     *
     * A part that states the concept without a list goes to the replacement only
     * when its whole did. A part is judged against its whole as converted, so
     * one that states the replacement alone takes the converted whole's list. A
     * rollup combines its parts as converted.
     */
    deprecated?: boolean;
    /** Human-readable deprecation message. */
    deprecated_message?: string;
    /**
     * Concept ID that should be used instead of this deprecated concept. When
     * both head a list, the list goes to the replacement too.
     */
    deprecated_replacement?: string;
    /** Human-readable definition of this concept from its governing authority. */
    definition?: string;
    /** Usage guidance for when and how to apply this concept. */
    guidance?: string;
    /**
     * Where in the governing document this concept was read from. Free text,
     * e.g. `Example Policy Guide, Retention, retrieved 2026-07-25` or
     * `Example Guide, rule 2.1`.
     *
     * Provenance only: nothing parses it, matches on it, or renders it.
     * Distinct from `definition` (what the concept means) and `guidance` (what
     * the controlling authority says about handling it).
     */
    citation?: string;
    /** Regulatory or handling notices attached to this concept. */
    notices?: ConceptNoticeDoc[];
    /** Applicability metadata. */
    applicability?: ConceptApplicabilityDoc;
    /** Free-text input configuration. */
    text_input?: TextInputDoc;
    /**
     * A category whose values this concept stands for: the values the whole
     * holds in it.
     *
     * Some schemes let a part leave out a list because it is the same as its
     * whole's, and write a word in its place. The concept is that word. When a
     * part holding it is read against a whole, the part takes the whole's
     * values in the named category, so its rules judge the list the word
     * stands for. The concept stays in the part, and a format that sets
     * `omit_whole_values` writes the part back the way it was read.
     *
     * A part that writes values of its own in the category takes nothing and
     * is judged by its own facts. A part that leaves the category to the word
     * needs a verified whole, one that reads and is valid. Without one (no
     * whole given, a whole that does not read, or a whole that reads but is
     * invalid) the part carries a `stand-in-requires-whole` error naming the
     * word, whatever format it was read in. A verified whole that holds nothing
     * in the category leaves the part to the scheme's own rules. Only a part is
     * judged so: a whole may hold the same concept as a value of its own. In a
     * rollup the word goes through its own category's rollup like any other
     * concept.
     *
     * Names a category declared in the same scheme. Only in a scheme with a
     * part block.
     */
    stands_for_whole?: string;
    /**
     * The category that is this concept's list, or `none`. `list: recipients`
     * on a concept says that the concept has a list, the recipients.
     *
     * The concept and its list go together. When the category holds a value,
     * the engine asserts the concept too. When something takes the concept out
     * of a marking, whether a rule, a rollup step or an offered fix, its list
     * goes with it. The list may be empty; a rule says when that is wrong.
     *
     * A layout only says where things are written, so it never decides this.
     * Where a format writes a concept in the same group as the values of
     * another category, the concept must say whether that category is its list.
     * Write `list: none` when the two only sit together. A concept that
     * declares a list may sit beside other categories as well. A concept that
     * heads a phrase must name a category the phrase writes. A category is the
     * list of one concept at most.
     *
     * Names a category declared in the same scheme or in its base, and not one
     * the concept belongs to. Different from `stands_for_whole`, which is for a
     * word a part writes in place of its whole's values.
     *
     * @minLength 1
     */
    list?: string;
    /**
     * Opaque host metadata carried with the concept. The engine neither reads
     * nor interprets it; it travels so a host can hang its own record on a
     * concept without a second file keyed by id.
     */
    metadata?: Record<string, unknown>;
}

/**
 * Category label: either a plain string or a view-keyed map.
 *
 * The map form lets a category carry alternate labels per render format (e.g.
 * `{ default: 'Access Tier', abbr: 'tier' }`).
 */
export type CategoryLabelDoc =
    | string
    | {
          /** The label used when no other view is asked for. */
          default: string;
          [view: string]: string;
      };

/** A category default applied only when its condition holds. */
export interface ConditionalDefaultConceptDoc extends Documented {
    /** Concept ID to assert when the category is empty. */
    concept: string;
    /**
     * Evaluated against assertions after inference and before any category
     * defaults are added, independently of category declaration order.
     * An unresolved condition does not fill the default.
     */
    when: WhenDoc;
}

/** A category: a dimension of a marking that groups related concepts. */
export interface CategoryDoc extends Documented {
    /**
     * Unique category identifier. `none` is reserved: a concept writes
     * `list: none` to say it has no list.
     */
    id: string;
    /** Human-readable label for UI display. */
    label: CategoryLabelDoc;
    /**
     * This category's part marking, written in the scheme the document's
     * `marking_scheme` names. Text, never interpreted: no engine parses it,
     * checks it, acts on it, or reports it. Only when the marking scheme
     * declares a part block.
     */
    marking?: string;
    /**
     * Advisory shape of this category's free-text values, for a host that wants
     * to hint at the expected form in an input box. Provenance and UI only:
     * nothing parses it, matches on it, or validates against it. A value's real
     * shape is its concept's `text_input.encoding`.
     */
    format_hint?: string;
    /** When true, only one concept can be selected. */
    single?: boolean;
    /**
     * Rollup operator used when aggregating multiple markings.
     *
     * `pipeline` means the category is resolved by an entry in
     * `scheme.rollup_pipelines[]`. `intersection` treats groups as
     * `RollupIntersectDoc` describes.
     */
    rollup: 'max' | 'min' | 'union' | 'intersection' | 'first' | 'pipeline';
    /** Sort order for concepts within this category during rendering. */
    sort?:
        | 'position'
        | 'alphabetical'
        | Array<'position' | 'alphabetical'>;
    /**
     * Numeric positions keyed by concept ID, used by this category's `position`
     * sort instead of the concept's resolved position. Other concepts retain
     * their own positions. Equal positions use the next sort key, then declared
     * concept order. These values affect only this category and never severity.
     */
    position_overrides?: Record<string, number>;
    /** Default concept when this category is empty; a string is unconditional. */
    default_concept?: string | ConditionalDefaultConceptDoc;
    /**
     * When true, the category grades its concepts by severity `rank`: every
     * concept it grades must declare one or the scheme fails to load, and a
     * coverage comparison counts a whole-marking concept here as covering a
     * part's concept of equal or lower rank. It does not change rendering.
     */
    hierarchy_root?: boolean;
    /** Scope IDs this category is visible in. */
    scopes?: string[];
    /**
     * Position of the category within the rendered output (lower = earlier).
     *
     * Any number, not only a whole one: a fraction is how a category is
     * slotted between two others without renumbering the rest.
     */
    position?: number;
    /**
     * Where in the governing document this category was read from. Free text,
     * e.g. `2016 IC Markings Register, Table 3 row 24`.
     *
     * Provenance only: nothing parses it, matches on it, or renders it.
     */
    citation?: string;
}

/**
 * One intersection a rollup step computes: what every contributing marking
 * holds in a category, or across several categories read together.
 *
 * Expandable groups are expanded to their members only to compare the
 * markings. Any other group is compared as one code, even where its `members`
 * are listed. The result keeps each code that some marking states and every
 * marking fully covers; an expandable group is covered when all of its members
 * are. It then adds each common member that no kept code covers. A kept group
 * that sets `consumes_members` is then written without its members.
 *
 * A marking that writes nothing in these categories takes no part: it does not
 * empty the result. To let such a marking decide, test for it in the step's
 * `when`. This differs from a category's own `intersection` rollup, which
 * counts every marking, so one that writes nothing leaves nothing shared.
 *
 * Every category named belongs to the step's own pipeline, and none rolls up
 * by `max` or `min`: an intersection could leave the highest or lowest value
 * out, so such a category rolls up on its own.
 *
 * The result of a `list` carries the value that heads it, in that value's own
 * category. The loader refuses the intersection where another action of the
 * same run replaces, clears or intersects that category, or a `latest` of
 * another pipeline decides it, because the value would come back beside what
 * was decided. A `keep` that names the value, or a `union` of its category,
 * allows it.
 *
 * Exactly one of `category` and `categories` is declared.
 */
export interface RollupIntersectDoc extends Documented {
    /** The category intersected. */
    category?: string;
    /**
     * Categories read together as one set and intersected across the inputs.
     * The first names the category whose header the result carries.
     *
     * @minItems 1
     */
    categories?: string[];
    /**
     * Concept asserted when the intersection is empty. Firing it also clears
     * every category the step intersects. It adds a value where it is
     * asserted and does not decide that category.
     */
    empty_fallback?: string;
    /**
     * Concepts that, if they are all the intersection holds, make it count as
     * empty.
     */
    fallback_if_only?: string[];
}

/**
 * What a rollup step does to the merged result when it fires.
 *
 * In one rollup, exactly one thing decides each category: a step that ran and
 * names it, or the category's own `rollup`.
 *
 * - `keep` and `union` decide the pipeline's first category.
 * - `intersect` and `clear_categories` decide the categories they name.
 * - `latest` decides every category of the pipeline.
 * - `add`, `move`, `remove` and a fallback change values but decide nothing.
 *
 * What a step decided stands: no later rollup adds to it. A category no step
 * that ran decides, the first one included, rolls up by its own `rollup`. For
 * `pipeline` that keeps every value its parts hold. A concept a step leaves out
 * takes its `list` along, so a list never brings back the concept that heads
 * it.
 *
 * The loader refuses a scheme in which two actions of one run could decide one
 * category differently. A run is one step of each pipeline, or every step of a
 * pipeline whose `mode` is `all`.
 *
 * - In one step, `keep` with `union` agree, and so do clearing and
 *   intersecting a category, which leaves what the parts share.
 * - In two steps, two `union`s agree, two clearings agree, and two `keep`s
 *   hold what either names. A `keep` without `union` says that nothing else
 *   stays, so it does not agree with a `union`. Two steps that both run cannot
 *   each intersect one category.
 *
 * Nor may an action bring in a value that a decision could have left out: see
 * `add`, `intersect` and `move`. A step decides, or moves values between, only
 * categories its own pipeline lists.
 */
export interface RollupStepActionDoc extends Documented {
    /**
     * Assert these concepts in the pipeline's first category. Without `union`
     * they replace every other concept the parts hold there, and a concept
     * they replace takes its `list` along. With `union` they join what the
     * parts hold.
     */
    keep?: string | string[];
    /**
     * Remove these concepts from the result. A concept that declares a `list`
     * takes it along: the step clears that category too, even when the step
     * does not name the category in `clear_categories` and even when the
     * concept was not in the result. A step that removes the control naming a
     * source therefore also drops the sources it names.
     */
    remove?: string[];
    /**
     * Intersect a category's concepts across the inputs, with an optional
     * fallback. `RollupIntersectDoc` says how groups are compared. A list
     * runs in order until one intersection falls back; the intersections after
     * it are skipped.
     *
     * What the intersection leaves is the result for every category it names.
     */
    intersect?: RollupIntersectDoc | RollupIntersectDoc[];
    /**
     * Also clear these categories from the result. Not needed for the list of
     * a concept the step removes. Use it to clear a list whose concept stays.
     * None rolls up by `max` or `min`: clearing it would leave the highest or
     * lowest value out.
     */
    clear_categories?: string[];
    /** Union all assertions from the inputs for the pipeline's first category. */
    union?: boolean;
    /**
     * Add concepts to specific categories in the result, to re-home a concept
     * into a scheme-defined category during merge. The loader refuses adding
     * to a category that a step of the same run intersects, because a part may
     * not share the concept added.
     */
    add?: Array<Documented & {
        /** Id of the concept or concepts to add. */
        concept: string | string[];
        /** Id of the category to add them to. */
        category: string;
    }>;
    /**
     * Move concepts from one category into another in the result (copy, then
     * remove from the source). Concepts named in `exclude` are not moved; they
     * stay in the source category. `keep_intersection: true` also keeps in the
     * source every concept that appears in the source category on every
     * contributing part, but only when at least one concept named in `exclude`
     * is among them. That shared excluded concept anchors the parts as one
     * joint source. When no excluded concept is on every part, every concept
     * not named in `exclude` moves, shared or not.
     *
     * A moved concept is part of its new category for every later step. The
     * loader refuses a move into a category that an earlier step, or another
     * action of this one, intersects, clears or replaces, because the move
     * would add to what was decided. Move the values in an earlier step. It
     * also refuses a move into a `list` where it would refuse intersecting
     * that list, because the moved values would bring in the concept that
     * heads it.
     */
    move?: Documented & {
        /** Id of the source category. */
        from: string;
        /** Id of the destination category. */
        to: string;
        /** Ids of concepts that stay in the source category. */
        exclude?: string | string[];
        /**
         * Also keep in the source the concepts every contributing part
         * shares, as described above.
         */
        keep_intersection?: boolean;
    };
    /**
     * Decide every category of the pipeline from one contributing marking,
     * so facts that belong together stay together.
     *
     * A contributor is one input's facts in the pipeline's categories; an
     * input that holds none is skipped, and inputs with the same facts count
     * once, where one day written in two forms its concept accepts is the
     * same end. Contributors are compared by rank first, category by category in
     * the pipeline's `categories` order, as a `max` rollup ranks; a
     * contributor that holds nothing in a category ranks there as the
     * category's lowest concept. Among contributors equal in rank, the one
     * whose end is latest wins. A contributor's end is the day its facts of
     * the `ends` concepts name, read in any form each concept's encoding
     * accepts; a concept not listed in `ends` gives no end. The winner
     * supplies all of its facts in the pipeline's categories. A winner with
     * no end that outranks the rest wins.
     *
     * Nothing is chosen, and every contributor's facts stay for the scheme's
     * own checks to judge, when:
     *
     * - a contributor holds an end concept whose value names no day, or its
     *   ends name different days;
     * - contributors equal in rank share the latest end, or one of them has
     *   no end;
     * - the winner has an end and a contributor it outranks ends later, or
     *   holds no end to compare.
     *
     * Where the scheme lets a category hold several values, facts kept this
     * way may still make a valid marking. Every category of the pipeline uses
     * `rollup: pipeline`, and each ranks all of its concepts or none of them.
     */
    latest?: RollupLatestDoc;
}

/** How a `latest` rollup step tells which contributor ends last. */
export interface RollupLatestDoc extends Documented {
    /**
     * Concepts whose value is the day a contributor ends. Each takes
     * `text_input` with a `calendar-date` encoding and belongs to one of the
     * pipeline's categories. A contributor's facts of these concepts must
     * all name one day for it to have an end.
     *
     * @minItems 1
     */
    ends: string[];
}

/** A rollup-pipeline step: a condition and what happens when it holds. */
export interface RollupPipelineStepDoc extends Documented {
    /**
     * Trigger condition for this step. Omit for unconditional fallback step.
     * It decides only whether the step runs: a step that runs acts on every
     * contributing part, not only on the parts that met the condition.
     */
    when?: WhenDoc;
    /** How to combine and remove concepts when this step fires. */
    then?: RollupStepActionDoc;
}

/** A rollup pipeline: resolves one or more pipeline-rolled categories. */
export interface RollupPipelineDoc extends Documented, Explained {
    /** Unique pipeline identifier. */
    id: string;
    /** Category IDs resolved together by this pipeline. */
    categories: string[];
    /**
     * Pipeline steps. Which steps run depends on `mode`. They run in the order
     * written, and each condition reads the parts as they were marked, with
     * the concepts earlier steps moved in their new category.
     */
    steps: RollupPipelineStepDoc[];
    /** `ordered` (default) or `all`; see SchemeDefinition. */
    mode?: 'ordered' | 'all';
}

/** One way a part is written inside running text: the pattern that finds it and the template that writes it. */
export interface EmbeddedMarkingStyleDoc extends Documented {
    /** Regex with one capture group around the marking inside the wrapper. */
    pattern: string;
    /**
     * The text written when a part is inserted, with `{marking}` replaced by
     * the rendered marking. Holds `{marking}` exactly once, and what it
     * writes is read back by `pattern`, so the engine supplies no wrapper of
     * its own.
     */
    template: string;
}

/**
 * A declaration for input a format's field tree genuinely cannot describe.
 *
 * The ordinary case needs none of these. A format's fields already say what the
 * marking is made of, and recognition reads that same tree, so a phrase group,
 * a typed value, a view, and an alias all recognize themselves. What is left is
 * the rare shape whose spelling carries no vocabulary at all.
 *
 * Deliberately narrow. One pattern, no variants, no priority: a recognizer
 * proposes candidate bindings into the same evidence graph, under the same work
 * budgets, competing on evidence like everything else. It never asserts a
 * concept directly, and it never runs as a second pass after a canonical read
 * has failed, because a fallback that only fires on failure is a way of turning
 * an unrecognized input into a confident one.
 */
export interface RecognizerDoc extends Documented {
    /** Recognizer identifier, used in diagnostics. */
    id: string;
    /** One bounded pattern from the supported regex subset. */
    pattern: string;
    /** The format whose field tree these captures feed. */
    format: string;
    /** Capture group to field name, within `format`. */
    binds: Array<Documented & {
        /**
         * Capture-group index in `pattern`.
         *
         * @asType integer
         */
        group: number;
        /** Name of the field in `format` that receives the captured text. */
        field: string;
    }>;
    /** Human-readable explanation surfaced with the recognition. */
    message?: string;
}

/** A single normalize/repair rule: input rewrite during parse. */
export interface NormalizeRuleDoc extends Documented {
    /** Rule identifier. */
    id: string;
    /**
     * Repair type: `dedup` removes repeated tokens, and `case` corrects letter
     * case.
     */
    type: 'dedup' | 'case';
    /** Human-readable explanation. */
    explanation: string;
    /** Brief description (used by tooling alongside `explanation`). */
    description?: string;
    /**
     * For `case`: the regex that selects the input that needs correcting.
     */
    pattern?: string;
    /**
     * For `case`: the grammar's canonical case, `'upper'` (the default) or
     * `'lower'`.
     */
    correction?: string;
}

/**
 * Parse configuration: exceptional recognizers, and the repair rules applied
 * before recognition.
 *
 * No tokenizer settings and no comparison policy. Every boundary in a marking
 * belongs to the field that writes it, and a spelling is compared against the
 * vocabulary without regard to case or the whitespace around it.
 */
export interface ParseConfigDoc extends Documented {
    /** Declarations for input no field tree can describe. */
    recognizers?: RecognizerDoc[];
    /** Normalize/repair rules applied during parse. */
    normalize?: NormalizeRuleDoc[];
}

/** How a format's text is framed: its encoding, not its layout. */
export type SyntaxDoc = Documented & (
    | {
          /** Plain text. */
          type: 'text';
      }
    | {
          /** XML attributes on one element. */
          type: 'xml-attributes';
          /** Namespace to write the attributes in, when the format has one. */
          namespace?: Documented & {
              /** The namespace prefix the attributes are written with. */
              prefix: string;
              /** The namespace URI the prefix is bound to. */
              uri: string;
          };
      }
);

/**
 * A boundary-specific separator: what is written between two named adjacent
 * children of a group.
 *
 * This is data about a boundary, not a change to either child's own separator.
 * Naming two children that are not adjacent in `fields` is a compile error, so
 * an author cannot declare an order the field list does not have.
 *
 * A join is written only when both of the children it sits between produced
 * something, which is the same rule every other separator in this contract
 * follows: a separator joins nonempty results. An absent child takes the
 * boundary before it with it rather than leaving a stray literal at the edge.
 */
export interface JoinDoc extends Documented {
    /** The two adjacent children, by `name` or by category id. */
    between: [string, string];
    /** What is written between them. */
    separator: string;
}

/**
 * How a tiered concept composes inside one field: what attaches a tier level to
 * the one above it, and the view each half of the composed token is written in.
 *
 * The composition rule belongs to the field that writes the category, not to
 * the whole format, because two fields may legitimately write the same tier
 * family differently. A concept that declares the tier view uses it; one that
 * does not keeps the field's view.
 *
 * A composed token has two halves and they are not obliged to agree. The head
 * is the level being composed with; the child is the level this entry governs.
 * A format that spells its concepts out in full may still want the head short
 * inside a composed token, because the composed form is a name in its own right
 * and the spelled-out head reads as a sentence rather than a marking. `view`
 * sets the child's; `head_view` sets the head's; the field's view is what
 * either falls back to. Neither reaches the head written on its own, which is
 * not part of a composed token and keeps the field's view like any other value.
 */
export interface TierCompositionDoc extends Documented {
    /** The tier label this entry governs. */
    tier: string;
    /**
     * What attaches this tier level to the one it composes with.
     *
     * Not `separator`. Everywhere else in this contract a separator joins
     * siblings: a field's values, a group's children, a format's fields. This
     * is a child-to-parent boundary. Reading "the subprogram tier's
     * separator is a hyphen" aloud does not say which boundary is meant, and a
     * reader who knows the rest of the contract guesses the wrong one. "The
     * subprogram tier is attached by a hyphen" says it.
     */
    attached_by: string;
    /** View for the composed token's child; falls back to the field's view. */
    view?: string;
    /**
     * View for the composed token's head, the level this one composes with.
     *
     * Absent means the field's view, which is the head written the same way it
     * is written standing alone. Naming a view here changes the head only
     * inside a composed token: the same concept written on its own is a value
     * of this field like any other and is unaffected.
     */
    head_view?: string;
}

/**
 * One piece of a conditional affix: text, and when it is written.
 *
 * An entry with no `when` is unconditional and always contributes.
 */
export interface AffixPartDoc extends Documented {
    /** The text this part writes. */
    text: string;
    /** When this part is written. Absent means always. */
    when?: WhenDoc;
}

/**
 * A prefix or suffix: one string, or an ordered list of conditional parts.
 *
 * The list form is the concatenation rule. Every entry whose condition holds
 * contributes its text, in the order the author wrote them, so independent
 * conditions each add their own piece: a whole marking takes a separator when
 * one category is present and a leading word when another category holds a
 * particular concept, and both when both hold. Nesting can only express the all-or-nothing case,
 * and enumerating the combinations as alternatives costs one option per subset.
 *
 * A part whose condition is false contributes nothing, and an affix whose parts
 * all contribute nothing is an absent affix: it does not frame an otherwise
 * empty result.
 */
export type AffixDoc = string | AffixPartDoc[];

/** Affix written around every value of a field, as opposed to once around all of them. */
export interface EachAffixDoc extends Documented {
    /** Written before each value. */
    prefix?: string;
    /** Written after each value. */
    suffix?: string;
}

/** The properties every field shape carries. */
export interface FieldCommonDoc extends Documented {
    /**
     * Human label for the field. Required on groups and alternatives, because
     * a `joins` entry and a diagnostic both have to be able to name them.
     */
    name?: string;
    /**
     * When this field applies. One predicate, read by both sides: the field is
     * written only when it holds, and a reading of the input that would make it
     * false is not a reading of this field.
     */
    when?: WhenDoc;
    /**
     * Whether the field standing empty is a state of this group at all.
     *
     * Every field is optional by default, and on the read side that default is
     * load-bearing in a way it is easy to miss: a group all of whose fields may
     * stand empty reads any one of them on its own. A format that binds two
     * categories beside a level therefore also reads a bare level, and becomes
     * a rival account of text another format already reads whole. The
     * alternative is not a tie-break, because nothing here is settled by
     * declaration order, position or count. It is saying the thing the
     * document could not say: a reading in which this field matched nothing is
     * not a reading of this group.
     *
     * Symmetric, because a representation that cannot be read is not one. Set
     * here, the field is bound in every reading of the group that encloses it,
     * and a state holding nothing for it is a state the group does not write:
     * the group comes out empty, the facts its other fields would have carried
     * are reported omitted, and another field or another format writes them.
     * An omission, not a conflict: the group declined, and declining is what a
     * format that does not represent a state is supposed to do.
     *
     * The same word at a format's top level says it of the whole format, whose
     * fields are one sequence. Inside `alternatives` it belongs to the option
     * it is written in and says nothing about the others, because each option
     * is a whole representation of the field and they do not share a reading.
     *
     * It is a statement about this group's shape, never about the concept the
     * field binds and never about whether a marking is well formed: a category
     * that must be filled for a marking to make sense is `required` on the
     * category, which is a different question with a different answer.
     */
    required?: boolean;
    /** Concept view for this field, overriding the enclosing view. */
    view?: string;
    /** Written once before the field's nonempty result. */
    prefix?: AffixDoc;
    /**
     * Spellings of this field's prefix that are read and never written.
     *
     * A format writes one spelling of a line and documents in the wild carry
     * more than one. A block whose reviewer line opens `Reviewed By: ` can also
     * arrive with the longer prefix `First Reviewed By: `. A reader that
     * accounts for every character refuses that spelling unless the format
     * names it. Two `alternatives` that can both write one state are a
     * conflict by design and never a winner by order, and a `Recognizer`
     * describes a whole region rather than one line inside a block.
     *
     * This is the tolerant half of the tree, written down. The canonical pass
     * reads `prefix` and nothing else; a spelling named here is admitted only
     * by the tolerant pass, beside the case difference, the declared alias, a
     * concept's spelling in another of its views and the separator
     * substitution it already admits, and every use is reported as an `alias`
     * correction against the characters it read. The render side never reads
     * this, which is what "never written" means. A format that declares none
     * reads only `prefix`.
     *
     * Only meaningful beside `prefix`, and no two fields of one format may
     * claim one spelling, as a prefix or as an alias of one. A line that opens
     * two fields is not a reading a format can settle, and nothing here is
     * settled by declaration order.
     */
    prefix_aliases?: string[];
    /** Written once after the field's nonempty result. */
    suffix?: AffixDoc;
    /**
     * What this field joins: its own values on a category field, its nonempty
     * children on a group.
     */
    separator?: string;
    /**
     * Spellings of this field's separator that are read and never written.
     *
     * The sibling of `prefix_aliases`, one level down: a prefix says where a
     * field opens and a separator says where one of its values ends, and a
     * document in the wild spells the second as freely as the first. A list a
     * format writes with `, ` arrives joined by `; ` or by a bare space, and a
     * reader that accounts for every character reads the whole run as one
     * value rather than quietly guessing a boundary.
     *
     * Not the same as the substitutions the tolerant pass already makes. Those
     * are spacing and de-doubling variants of the declared separator, and they
     * deliberately invent no boundary the declared separator does not already
     * put in the same place. This is the author saying that these other
     * characters are that boundary, in this field, which is a statement only
     * the document can make.
     *
     * Tolerant pass only, never written, and every use is reported as a
     * `separator` correction naming the characters read and the separator the
     * format writes instead: the same correction a spacing substitution
     * carries, because it is the same claim about the same boundary. The render
     * side never reads this.
     *
     * Only meaningful beside `separator`. A spelling named here may not be
     * another field's declared separator or another field's prefix in the same
     * format: a boundary that is also a field's own syntax is not a reading the
     * format can settle, and nothing here is settled by declaration order.
     */
    separator_aliases?: string[];
    /** `xml-attributes` syntax only: the attribute's local name. */
    attribute?: string;
}

/**
 * One concept of a field's category, written together with the fields that
 * belong to it.
 *
 * A category's own order says where each of its concepts is written. Some of
 * them introduce something: a release control is written with the countries it
 * releases to, and the control and the list are one phrase rather than two
 * fields that happen to be adjacent. Written as two fields, the list has to sit
 * somewhere in the format's own sequence, and the rest of the category has to
 * sit beside it, which means the format has decided, once, whether the plain
 * controls come before the list or after. A register that writes one control
 * before the list and another after it has no such answer, and neither choice
 * is right for more than half of them.
 *
 * A phrase is the sentence that says it. The head is a concept of this field's
 * category, so the category's order already places it, and the phrase is
 * written at the head's position among the field's other values. Nothing else
 * moves: the plain controls keep their own places, before or after, because the
 * order decides and no field had to know where a control sits.
 *
 * Read back as one unit, for the same reason. The head and its fields are one
 * value of this field, so a reading that takes the head without its list, or
 * the list without its head, is not a reading of this phrase.
 *
 * The head is excluded from the field's plain values automatically. It is
 * written here, and `exclude_concepts` is for a concept another field writes.
 *
 * This says where a heading and its list are written. To write several values
 * together as one irregular form, see `GroupFieldDoc.phrase_replacements`.
 */
export interface PhraseDoc extends Documented {
    /**
     * The concept of this field's category that heads the phrase, and whose
     * position in that category's order the phrase is written at.
     */
    head: string;
    /** The fields written with the head. */
    fields: FieldDoc[];
    /**
     * Where the head sits relative to its fields. `first` by default, which is
     * a heading; `last` is the list that names its control afterwards.
     */
    head_position?: 'first' | 'last';
    /** Written once before the phrase. */
    prefix?: AffixDoc;
    /** Written once after the phrase. */
    suffix?: AffixDoc;
    /** What joins the head to its fields, and the fields to each other. */
    separator?: string;
}

/** A field bound to a category, optionally narrowed to particular concepts. */
/** What a category field carries besides the binding itself. */
export interface CategoryFieldCommonDoc extends FieldCommonDoc {
    /**
     * Concepts of this category that are written with fields of their own.
     *
     * Each phrase is emitted at the position its head holds in the category's
     * own order, so one field can write a control before a list-bearing control
     * and another after it without any field knowing where a control sits.
     */
    phrases?: PhraseDoc[];
    /**
     * Concepts bound by another field of this format, excluded here so the two
     * bindings are disjoint. Selection metadata, not parser precedence.
     */
    exclude_concepts?: string[];
    /** Affix written around each value, as opposed to once around all of them. */
    each?: EachAffixDoc;
    /** How a tiered concept composes inside this field. */
    tiers?: TierCompositionDoc[];
    /**
     * Whether this field writes only what its own view spells.
     *
     * A concept's spelling in a view falls back to `default`, which is what
     * lets a scheme name a view on the concepts that differ in it and leave
     * the rest alone. A field standing for a closed set cannot take that
     * fallback: an attribute whose published vocabulary enumerates exactly
     * what it accepts has no spelling for anything else, and writing the
     * `default` one puts a token in it that nothing reads back.
     *
     * Set here, a concept with no spelling in this field's view is left out of
     * this field and reported as omitted; every other field still writes it,
     * and the render stands, because an omission is the answer a closed set
     * gives rather than a fact the output lost. Recognition is unchanged: this
     * engine reads more tolerantly than it writes everywhere, and a field told
     * what it may write has not been told to stop understanding things.
     *
     * It is a statement about the field's vocabulary, never about the concept,
     * and never about which of two readings is right.
     */
    view_only?: boolean;
    /**
     * Concepts of this field's category its view deliberately does not spell.
     *
     * A `view_only` field leaves out a concept its view has no spelling for,
     * and a scheme check warns about each one, because most often the author
     * meant the field to carry it and forgot the spelling. Naming a concept
     * here says the omission is the vocabulary's, not the author's: the check
     * stays quiet about it, and the render still leaves it out and still
     * reports it as omitted.
     *
     * Only with `view_only`. An entry that names no concept this field binds,
     * or one the field's view does spell, is reported: the field writes the
     * same output, but the declaration no longer says what it does.
     */
    unspelled?: string[];
}

/**
 * A field bound to a category, optionally narrowed to particular concepts.
 *
 * Written one of two ways, and a field that does neither has no binding at all:
 * it names the category, or it names a concept that determines one. Naming a
 * concept that belongs to exactly one category makes `category` redundant, and
 * writing it out anyway puts two facts in the document where one decides the
 * other. A concept in several categories is a real choice and the field has to
 * make it, which is why the second form still accepts `category`.
 */
export type CategoryFieldDoc =
    | (CategoryFieldCommonDoc & {
          /** The category this field writes. */
          category: string;
          /** Narrow the binding to one concept: a fixed slot such as a header. */
          concept?: string;
      })
    | (CategoryFieldCommonDoc & {
          /**
           * The category this field writes. Omitted, `concept` determines it,
           * which it can only do when it belongs to exactly one category.
           */
          category?: string;
          /** The single concept this field writes. */
          concept: string;
      });

/**
 * One phrase a group writes in an irregular form.
 *
 * A phrase is several values written together. Most phrases are regular: the
 * group writes each value in its own spelling and joins them. A row names the
 * one that is not, the way a concept's `views` name the spelling of one value.
 * `{ phrase: [NORTH, LEVEL_TWO], written_as: N2 }` says that `NORTH` with
 * `LEVEL_TWO` is written `N2`.
 *
 * `written_as` is a spelling and not a value. Rules, access policies and
 * conditions name the values of the phrase, and never the written form.
 */
export interface PhraseReplacementDoc extends Documented {
    /**
     * The concept ids that make up the phrase, in the order the group writes
     * them. Each belongs to exactly one category of the group and takes no
     * typed text. None is written in the list of a heading (`phrases`), which
     * is read as one phrase already. When a layer removes one of them, the row
     * goes with it.
     *
     * @minItems 2
     */
    phrase: string[];
    /**
     * What is written in place of the phrase. It may not contain the format's
     * `separator`, and may not start or end with text a format of the same
     * surface writes between values. It may not be text such a format already
     * writes for something else, whether for one value or for several.
     *
     * @minLength 1
     */
    written_as: string;
    /**
     * Human-readable name of the phrase. This and the three texts below
     * describe the values rather than one spelling of them, so rows for the
     * same values in other formats share them and only one row states them.
     */
    name?: string;
    /** Human-readable definition of the phrase from its governing authority. */
    definition?: string;
    /** Usage guidance for when and how to apply the phrase. */
    guidance?: string;
    /**
     * Where in the governing document the phrase was read from. Free text,
     * e.g. `Example Policy Guide, Table 3`.
     *
     * Provenance only: nothing parses it, matches on it, or renders it.
     */
    citation?: string;
}

/** A field made of ordered child fields. */
export interface GroupFieldDoc extends FieldCommonDoc {
    /** The children, in the order they are written. */
    fields: FieldDoc[];
    /** Separators for particular boundaries between adjacent children. */
    joins?: JoinDoc[];
    /**
     * Phrases of this group that are written in an irregular form.
     *
     * When the group holds exactly the values of a row and no others, it
     * writes the row's `written_as` in place of the values and what joins
     * them. The group's own `prefix` and `suffix` still frame it. Read back,
     * the written form stands for all of the row's values. The regular phrase
     * is still read, and is reported as an `alias` correction.
     *
     * Not available under `xml-attributes` syntax, where each value is written
     * in an attribute of its own. Not the same as a category field's
     * `phrases`, which place a heading and its list; see `PhraseDoc`.
     *
     * @minItems 1
     */
    phrase_replacements?: PhraseReplacementDoc[];
}

/**
 * One semantic field with several possible representations.
 *
 * Not first-match-wins: exactly one binding is active for any given state, and
 * two active at render is a representation conflict, never a silent pick.
 * Inside this field a descendant may stand for an already-implied, value-free
 * ancestor, following the full parent graph; it never hides an explicit,
 * distinct, or contradictory instruction.
 */
export interface AlternativesFieldDoc extends FieldCommonDoc {
    /** The possible representations of this one field. */
    alternatives: FieldDoc[];
}

/**
 * An attribute whose value the format fixes, written when a predicate holds.
 *
 * Every other field carries a fact out of the state and writes it. This one
 * writes the literal the document names, and it is read back as a check that
 * the same predicate holds: finding the attribute says the state satisfies
 * `when`, and an input that carries it while the predicate fails is not a
 * reading of this format. It binds no concept, and that is the point. A
 * structured representation can require a flag attribute that says something
 * about the representation rather than about the marking, and binding a concept
 * to it would make one way of writing a state hold a fact another way of
 * writing the same state does not.
 *
 * `when` is required. A fixed attribute written for every state says nothing
 * about any of them and the read side learns nothing from finding it, which
 * makes it a constant belonging to the format's syntax rather than a field.
 *
 * `xml-attributes` syntax only.
 */
export interface FixedAttributeFieldDoc extends Documented {
    /** The attribute's local name. */
    attribute: string;
    /** The literal written as the attribute's value. */
    value: string;
    /** When the attribute is written, and what finding it asserts on the way back in. */
    when: WhenDoc;
    /**
     * The surfaces whose output this attribute belongs to, each named once.
     * Required in a format that writes more than one surface, because the
     * attribute binds no category to say. Omitted in a format that writes one
     * surface, it is that surface. It decides only which output writes the
     * attribute: reading it, and what its `when` can see, are unchanged.
     *
     * @minItems 1
     */
    output_surfaces?: string[];
    /** Human label for the field, for `joins` entries and diagnostics. */
    name?: string;
}

/** One field of a format. Exactly one binding shape per field. */
export type FieldDoc =
    | CategoryFieldDoc
    | GroupFieldDoc
    | AlternativesFieldDoc
    | FixedAttributeFieldDoc;

/**
 * Everything a format declares except the surfaces it writes. A format is this
 * plus exactly one of `surface` or `surfaces`; see {@link FormatDoc}.
 */
export interface FormatCommonDoc extends Documented {
    /**
     * Format identifier. `render.default` and the views of `render.surfaces`
     * refer to it, and callers name it as an input format. In a scheme
     * without `render.surfaces` it is also an output format. In a scheme with
     * them it is a form of one view on each surface it serves, and it names
     * an output only when exactly one view names it; see
     * `RenderConfigDoc.surfaces`.
     */
    id: string;
    /**
     * This format's part marking, written in the scheme the document's
     * `marking_scheme` names. Text, never interpreted: no engine parses it,
     * checks it, acts on it, or reports it. Only when the marking scheme
     * declares a part block.
     */
    marking?: string;
    /** Layout: `inline` runs the fields together, `block` puts each on its own line. */
    mode: 'inline' | 'block';
    /** Encoding. Absent means plain text. */
    syntax?: SyntaxDoc;
    /** Default concept view for fields that do not name one. */
    view?: string;
    /** Written once before the nonempty whole. */
    prefix?: AffixDoc;
    /** Written once after the nonempty whole. */
    suffix?: AffixDoc;
    /**
     * Joins the nonempty top-level fields. Required once there is more than one
     * field and no `joins` entry covers the boundary.
     */
    separator?: string;
    /**
     * Spellings of this format's own separator that are read and never written.
     *
     * The same word as on a field, said of the boundary between the format's
     * top-level fields. See `FieldCommonDoc.separator_aliases`: tolerant pass
     * only, never written, every use a `separator` correction, and no spelling
     * here may be another field's separator or another field's prefix.
     */
    separator_aliases?: string[];
    /**
     * Write a part's stand-in in place of the values it took from its whole.
     *
     * A part that holds a stand-in (a concept that declares
     * `stands_for_whole`) and was read against a whole holds the whole's
     * values in the category the stand-in names. This format leaves those
     * values out, so the part is written back with the word it was read
     * with. It applies only to a part read on its own: a rollup is a whole,
     * and is always written with its values. A print filter only: every
     * condition in this format still sees the values. Only in a scheme with
     * a part block, and only where some concept declares `stands_for_whole`.
     */
    omit_whole_values?: boolean;
    /** The fields, in the order they are written. */
    fields: FieldDoc[];
    /** Separators for particular boundaries between adjacent top-level fields. */
    joins?: JoinDoc[];
}

/**
 * A format: one way this scheme's markings are written.
 *
 * The field list is the canonical output order. It does not demand that input
 * arrive in that order; the same tree recognizes a reordered marking and says
 * what it corrected.
 *
 * A format writes one surface, named in `surface`, or several at once, named in
 * `surfaces`, when its syntax carries more than one part of a marking in one
 * place, such as one XML attribute list. Exactly one of the two is declared. A
 * format writes several surfaces only in a scheme that declares its outputs by
 * surface in `render.surfaces`: without them every format is an output under
 * its own id, and an output writes one surface.
 */
export type FormatDoc = FormatCommonDoc &
    (
        | {
              /**
               * The semantic part of a marking this format writes: a scheme
               * scope id. `surfaces` is absent.
               */
              surface: string;
              /** Absent: this format writes the one surface `surface` names. */
              surfaces?: never;
          }
        | {
              /** Absent: this format writes the surfaces `surfaces` lists. */
              surface?: never;
              /**
               * The scheme scope ids this format writes together, two or more
               * and each once. Declared only in a scheme with
               * `render.surfaces`. `surface` is absent.
               *
               * @minItems 2
               */
              surfaces: string[];
          }
    );

/** A guarded alternative to a view's format. */
export interface OutputCaseDoc extends Documented {
    /** When this case holds, evaluated against the whole state of the operation. */
    when: WhenDoc;
    /** The format written while this case holds. It must write the view's surface. */
    format: string;
}

/** The format that writes an output, and the guarded cases that swap in another. */
export interface OutputTargetDoc extends Documented {
    /** The format written when no case holds. It must write the view's surface. */
    format: string;
    /**
     * Conditions under which another format writes this output instead.
     *
     * Cases are alternatives, not a priority list. Every case is evaluated
     * against the whole state of the operation: exactly one holding selects
     * its format, none holding selects `format`, and more than one holding, or
     * one that cannot be decided, refuses the output rather than picking for
     * it.
     */
    cases?: OutputCaseDoc[];
}

/**
 * A named view of one surface: an output a caller can ask for by id, and what
 * text is read as.
 *
 * A view is written in its `format`, or in a case's format while that case
 * holds, and is read in those and in each format `also_read_in` lists. Those
 * are the view's forms, though a request that names the view as its input
 * format reads only the ones the view writes, as `RenderConfigDoc.surfaces`
 * states. Every format of a scheme that declares `render.surfaces` is a form
 * of one view on each surface it serves, so text read in a form on one surface
 * is read as that surface's view, and has the view's role.
 *
 * A view `full` that is a whole, written in `full_line` and still read in the
 * retired `full_line_2019`, is `{ id: full, role: whole, format: full_line,
 * also_read_in: [full_line_2019] }`.
 *
 * A view id names an output, not a concept spelling. Two views can write
 * through formats that spell concepts the same way, and a format's concept
 * `view` needs no output named after it.
 */
export interface OutputViewDoc extends OutputTargetDoc {
    /** View id, unique within its surface. */
    id: string;
    /**
     * The role of the markings this is a view of.
     *
     * Text read as this view is a marking of this role, so a request about it
     * that names no output and no role is written in its surface's
     * default for this role. Absent, the view has no role, as an attribute
     * list or a block that is neither a whole nor a part has none, and text
     * read as it has none either.
     *
     * Text read in a form has one role, so the views on other surfaces that
     * name one of this view's forms state the role this view states, or no
     * role when this view states none. `part` only in a scheme with a part
     * block.
     */
    role?: ProcessingRole;
    /**
     * Formats this view is also read in and never written in, such as a
     * spelling the scheme retired but still reads in older documents.
     *
     * Each is a format of the view's surface, listed once, that no other view
     * of that surface names. None is the view's `format` or a case's format,
     * which the view is read in already.
     *
     * They are read when a request names no input format, or names one of
     * them by its own id. A request that names this view reads only the forms
     * this view writes, as `RenderConfigDoc.surfaces` states.
     *
     * @minItems 1
     */
    also_read_in?: string[];
}

/**
 * A surface's default view for each role, where the right default depends on
 * whether the marking is a whole or a part.
 *
 * `{ whole: full, part: short }` writes a whole marking in `full` and a part
 * in `short`. `whole` is required and `part` falls back to it, so
 * `{ whole: block }` and `{ whole: block, part: block }` mean what the view id
 * `block` means. A marking with no role is written as a whole, the same way
 * the engine reads a call that names no role as a call about the whole
 * marking. Each value is one of the surface's own views, and no other key is
 * allowed.
 *
 * Where `part` names a view of its own, that view is a view of part markings
 * and the `whole` view is not, so a marking written in either is read back as
 * that view and written in it again: a part, as a part, and a whole, as a
 * whole or as a marking with no role. The exception is text that a form of a
 * view of another role writes the same way: it reads back with no role, as
 * `RenderConfigDoc.surfaces` decides, and a request that names neither an
 * output nor a role writes it as a whole.
 */
export interface DefaultViewByRoleDoc extends Documented {
    /**
     * The view a whole marking, or a marking with no role, is written in.
     * Where the surface has views of whole markings, one of them.
     */
    whole: string;
    /**
     * The view a part marking is written in. Where the surface has views of
     * part markings, one of them, and a view of part markings whenever it is
     * not the `whole` view. Absent, the `whole` view. Only in a scheme with a
     * part block.
     */
    part?: string;
}

/**
 * The outputs one surface offers: its named views, in order, and the one it
 * writes when a request does not choose.
 *
 * A surface `sensitivity` whose everyday view is `full`, whose part markings
 * are written `short`, and which also writes `xml` for a caller that asks for
 * it by name declares those three views, `full` a whole and `short` a part,
 * and `default: { whole: full, part: short }`. A surface `retention` with one
 * view, `block`, declares `default: block`. A request for a view a surface
 * does not declare gets that surface's default for the marking's role.
 */
export interface SurfaceOutputDoc extends Documented {
    /** The scheme scope id these outputs write. */
    surface: string;
    /**
     * The view written when a request names none, or names one this surface
     * does not declare: a view id, or a view per role.
     *
     * A view id means every marking is written in that view, whatever its
     * role. That is all a surface with one view, or one right default for
     * every marking, needs. A `DefaultViewByRoleDoc` names the view for
     * a whole and, when it differs, for a part. Either way each view named is
     * one of `views`, the same way `render.default` is always one of
     * `render.formats`.
     *
     * A surface that has views of a role writes a marking of that role in one
     * of them. A default that would write it in a view of another role, or of
     * none, is refused there: a view id that is not of that role, a map value
     * that is not, or a `whole` that a part falls back to.
     */
    default: string | DefaultViewByRoleDoc;
    /**
     * The views a caller can ask for, in display and result order.
     *
     * @minItems 1
     */
    views: OutputViewDoc[];
}

/**
 * Render configuration: the formats a scheme reads and writes, and, when it
 * declares them by surface, the outputs it offers.
 */
export interface RenderConfigDoc extends Documented {
    /**
     * Named outputs per surface. When declared, these are the scheme's outputs
     * and `formats` is the library of their forms: every format is a form of
     * one view on each surface it serves, written by that view or only read
     * in for it. A format that a surface it serves has no view for is
     * refused, and so is one named by two views of a surface. The views that
     * name one format on different surfaces state one role between them, or
     * none, because text read in a form has one role. Results are keyed by
     * output address, `surface/view`, one entry per view, surfaces in this
     * order and views in theirs.
     *
     * Text is read as a view of the surface whose categories it carries.
     * Recognition settles the facts first, and views never change what they
     * are. It then decides the view among the views of that surface whose
     * forms read those facts:
     *
     * - The one view with a form that writes the text exactly as given.
     * - Failing that, the one view with a form that read every token in its
     * own spelling.
     * - Failing that, a role: among the views still tied (those with a form
     * that writes the text exactly, else those with a form that read every
     * token in its own spelling, else every view whose forms read the
     * facts), when all are of one role, that role, with the role's default
     * view when it is one of them.
     * - Otherwise no view and no role.
     *
     * Where a view is decided, recognition takes its corrections from a form
     * of that view, so no correction points at another view's spelling. Text
     * a form writes exactly is not corrected, whether or not one view is
     * decided.
     *
     * Text that carries the categories of more than one surface, in one form
     * views of those surfaces share or in parts read in different forms, is
     * read as no one view. Each surface's part of it is decided as a view on
     * its own, as above, and takes its corrections from the view decided for
     * it. The text's role is the one those parts agree on, counting only the
     * parts that have a role: a part read as a view with no role, or with no
     * role decided, leaves the role to the others.
     *
     * What the engine writes for a valid marking, on one surface or several,
     * must read back as right as written: `inputWasValid` is true, nothing is
     * corrected, and the same output writes the same text again.
     *
     * Recognition reports the view in `recognition.inputFormat`, its surface
     * in `recognition.scope` and the role in `recognition.role`, each only
     * when it is decided, and never the form the text happened to be read in.
     *
     * A result writes the surfaces its input was read on: those of the
     * categories it asserted, before or after repair, together with the
     * surface a request's `scope` field names and the surfaces of the view
     * or format a request names as its input format. With none of those it
     * writes the default scope's surface, so the default scope is always one
     * of the surfaces listed here. A fact inferred afterwards adds no surface.
     *
     * When a request names no output, each surface the result writes is
     * written in its default for the marking's role: the view its `default`
     * names for that role, or the one view it names for every role. The role
     * is the request's role when it gives one. Otherwise it is the
     * role recognition decides for the text, the one `recognition.role`
     * reports. Text whose role is not decided has no role, and neither has a
     * marking given as facts with no role. A marking with no role is
     * written as a whole. An aggregate's rollup is a whole and is written as
     * one; the role an aggregate request gives describes the contributors it
     * reads. This is the one rule for an unnamed output, and every operation
     * follows it but a scan, which keeps a marking it finds in the view it was
     * read as when that view writes the form it was read in, and writes each
     * one in the output its `ScanResult.defaultOutputFormat` names. Wherever the list below
     * says a surface writes its default, it is this default for the marking's
     * role.
     *
     * Wherever a request takes an output format, it names one output, and the
     * result is that output alone. No other surface is written beside it, and
     * it is written whether or not the result writes its surface otherwise:
     *
     * - `surface/view`. That surface writes that view, or its default when it
     * declares no view by that id. A surface this list does not declare is
     * refused, never guessed.
     * - A view id, such as `full`. Every surface the result writes that
     * declares that view writes it, and together they are the one output.
     * When none of them declares it, it is the view by that id on the
     * default scope's surface, else on the first surface in this list that
     * declares it.
     * - The id of a format that exactly one view names as one of its forms,
     * written or only read. It stands for that view's `surface/view`.
     * - A declared surface id. That surface writes its default.
     * - The id of any other format, such as one that views on several
     * surfaces name. That format writes the marking on its own.
     *
     * An id is read in the order of this list, so a bare `x` that is a view
     * of one surface and a form of another surface's view asks for view `x`,
     * and a format one view names wins over a surface id spelled the same
     * way. An id that is none of these is refused; it is never answered as
     * though the request had named none.
     *
     * When the outputs a request writes are more than one, the first of them
     * in surface order that writes every other one's scope beside its own is
     * written alone, as one string: on its own surface it writes each
     * category those scopes own, as the coverage it reports for its format
     * says. The others would write the same facts again. When none does,
     * each is written.
     *
     * Wherever a request takes an input format, it names what the text is
     * read as:
     *
     * - A view id. The text is read in the forms the views by that id write,
     * each one's `format` and case formats, on every surface that declares
     * one, and in no other format.
     * - `surface/view`. The text is read in the forms that view writes only.
     * - The id of a format. The text is read in that form alone.
     *
     * A form a view is only read in, one its `also_read_in` lists, is read
     * when the request names no input format, or names that form by its own
     * id. Naming the view does not read it: a view's written forms are how it
     * spells a marking, and a form it is only read in is a spelling the
     * scheme still tolerates, not one the view stands for.
     *
     * A view id wins over a format id spelled the same way here too, and any
     * other id is refused. Whatever the request names, recognition reports
     * the view the text was read as, decided as above among the views it
     * allows.
     *
     * Each id in an address is percent-encoded the way `encodeURIComponent`
     * encodes it, in requests and in result keys alike, so an id may hold a
     * `/`. An address is split on its one literal `/` before its parts are
     * decoded, and one with more than one literal `/` or a malformed escape is
     * refused. Every field that carries an output address (the keys of
     * `renders`, `RenderFormatLayout.id`, `FormatView.id`,
     * `defaultOutputFormat` and the role defaults, `ScanResult.defaultOutputFormat`,
     * `recognition.inputFormat`, `UnrepresentableOutput.output`) holds the
     * same encoded string.
     *
     * Absent, every format is an output under its own id and `default` picks
     * one. The two are not combined.
     *
     * @minItems 1
     */
    surfaces?: SurfaceOutputDoc[];
    /**
     * Written between the outputs of two surfaces when one rendered string
     * carries both, unless their syntax merges them, as attributes on one XML
     * element do. Required when `surfaces` lists more than one surface, and
     * not declared without `surfaces`.
     */
    surface_separator?: string;
    /**
     * ID of the format used when none is specified. Not declared beside
     * `surfaces`, where each surface names its own default view.
     */
    default?: string;
    /** Render formats. */
    formats?: FormatDoc[];
    /**
     * Display-color source. A category ID takes its color from the resolved
     * concept in that single-valued category. An ordered rule array supports
     * compound defaults; first matching rule wins. The two modes are mutually
     * exclusive.
     */
    color_from?: string | MarkingColorRuleDoc[];
}

/** A view filter: view-time concept filter consulted by render and suggest. */
export interface FilterDoc extends Documented {
    /** Filter identifier. */
    id: string;
    /** Trigger condition. */
    when?: WhenDoc;
    /** Contexts the filter applies in (e.g. ['render', 'suggest']). */
    in?: string[];
    /**
     * Render formats the filter applies in, by format ID. Absent or empty means
     * every format, the same convention as `in`. Use it when a concept is
     * legitimate in the marking but has no encoding in one output format.
     *
     * Only render consults this; `suggest()` is never format-scoped.
     */
    formats?: string[];
    /** Concept or category IDs to remove when the filter fires. */
    remove?: string[];
    /** Human-readable explanation. */
    explanation?: string;
}

/**
 * Where a concept import's records come from, as the people who publish them
 * want to be credited.
 *
 * @public
 */
export interface AttributionDoc extends Documented {
    /** Display name of the list, such as `GENC Standard Edition 3.0`. */
    name: string;
    /** SPDX identifier or short license token, such as `CC-BY-4.0`. */
    license: string;
    /** Canonical URL where the license terms can be inspected. */
    license_url?: string;
    /** Suggested citation for the list. */
    citation?: string;
}

/**
 * One category membership a concept import gives, applied only to the records
 * that satisfy its condition.
 *
 * A bare string entry in `categories` gives every record the same membership.
 * That is right for a category every record belongs to and wrong for one that
 * holds for most of them, which is why this form exists: the membership is
 * still declared once, and the condition says which records it reaches.
 *
 * `when` and `unless` are conditions over the record. A bare field holds when
 * it is present and not empty; `field == 'X'`, `field != 'X'` and
 * `field in ['X', 'Y']` compare record values as strings. Declare one or the
 * other, whichever reads as the plainer sentence.
 *
 * @public
 */
export interface ConceptImportCategoryDoc extends Documented {
    /** Expression for the category id this entry gives. */
    id: string;
    /** Give the membership only to records this condition holds for. */
    when?: string;
    /** Give the membership to every record except those this condition holds for. */
    unless?: string;
}

/**
 * How each record of a concept import becomes a concept.
 *
 * Every value is an expression evaluated against one record, in a small
 * JMESPath subset: field paths, literal and wildcard indexes, quoted literals,
 * `@`, `+` concatenation, and `??` for the first present operand. A mapping
 * produces concepts and nothing else. The categories it names are declared in
 * `data.categories`, and the rules, formats and views that use the concepts
 * are declared where they always are.
 *
 * @public
 */
export interface ConceptImportMappingDoc extends Documented {
    /**
     * Condition evaluated against each record. A record it holds for produces
     * no concept.
     *
     * Use it when the list is the right source of truth and a few of its
     * records have no place in this scheme. Every field the condition names
     * must exist on the records, or the scheme fails to load.
     */
    omit?: string;
    /** How each record's fields become a concept. */
    concept: Documented & {
        /** Expression for the concept id. A record that yields none is refused. */
        id: string;
        /** Expression for the display name. Falls back to the id. */
        name?: string;
        /** Expressions for the concept's aliases, one per entry. */
        aliases?: string[];
        /**
         * Expression for the concept's parent concept ids: one id or a list of
         * them.
         */
        parents?: string;
        /**
         * The categories each concept belongs to: an expression or list of
         * expressions for category ids, or conditional memberships.
         */
        categories?: (string | ConceptImportCategoryDoc)[] | string;
        /**
         * Expressions for the concept's display representations, keyed by view
         * name. The `default` view falls back to the name.
         */
        views?: Record<string, string>;
        /**
         * Expression for the concept's numeric rank. A value that does not
         * convert to a number leaves the concept unranked.
         */
        rank?: string;
        /**
         * Expression for the concept's numeric render position. A value that
         * does not convert to a number gives position 0.
         */
        position?: string;
        /**
         * Expression that marks the concept deprecated when it yields a truthy
         * value.
         */
        deprecated?: string;
        /** Expression for the concept's `definition`. */
        definition?: string;
        /** Expression for the concept's `guidance`. */
        guidance?: string;
        /**
         * Expression for the concept's `citation`. A list whose citation is
         * the same for every record supplies a quoted literal.
         */
        citation?: string;
    };
}

/**
 * A list of records pasted into the scheme, and how each record becomes a
 * concept.
 *
 * It is how a scheme carries a list someone else publishes, such as a country
 * code standard, without retyping every entry as a concept. The records are
 * kept exactly as published; the mapping says what each one means here. To
 * take a newer edition of the list, paste its records and publish a new
 * version of the scheme.
 *
 * The concepts it produces sit beside `data.concepts`. A concept declared in
 * `data.concepts` with the same id as an imported one is the one used, which
 * is how an author corrects one record of a list they do not control. Between
 * two imports, the first that produces an id is the one used. Across a layered
 * stack, layer precedence decides first: an imported concept counts as
 * declared by the document that declares the import, and the later
 * declaration wins (see `LayerBinding`).
 *
 * @public
 */
export interface ConceptImportDoc extends Documented {
    /**
     * Identifier of this import within the scheme. A layer names it to remove
     * the import and every concept it produced.
     *
     * @minLength 1
     */
    id: string;
    /** Who publishes the records, and how to credit them. */
    attribution: AttributionDoc;
    /**
     * The records, as the publisher wrote them: one object per entry.
     *
     * @minItems 1
     */
    records: Array<Record<string, unknown>>;
    /**
     * Optional pin on the records: the sha256 digest of their RFC 8785
     * canonical JSON, written `sha256:` followed by 64 lowercase hex digits.
     * When it is set, the scheme loads only if the records still hash to it,
     * so a pasted list cannot change without the pin changing with it.
     *
     * @pattern ^sha256:[0-9a-f]{64}$
     */
    snapshot_id?: string;
    /** How each record becomes a concept. */
    mapping: ConceptImportMappingDoc;
}

/** The `data` block: categories and concepts. */
export interface SchemeDataDoc extends Documented {
    /** Categories: dimensions of the marking. */
    categories?: CategoryDoc[];
    /** Concepts, each carrying its own `id`. */
    concepts?: ConceptDoc[];
    /** Lists of records pasted into the scheme, each producing concepts. */
    concept_imports?: ConceptImportDoc[];
}

/**
 * The scheme a document's markings are written in, named by id and,
 * optionally, version. Every document that can be marked names one this way;
 * a scheme document may also write `self`. See `SchemeBlock.marking_scheme`.
 */
export interface MarkingSchemeRefDoc extends Documented {
    /**
     * The marking scheme's id.
     *
     * @minLength 1
     */
    id: string;
    /** The marking scheme's version. Omitted, any version. */
    version?: string;
}

/**
 * A scheme another document depends on: the scheme a guide's outcomes, an
 * access policy's rules, or one side of a crosswalk are written in.
 */
export interface SchemeDependencyDoc extends Documented {
    /**
     * The scheme's id.
     *
     * @minLength 1
     */
    id: string;
    /**
     * The scheme version, or a semver range such as `>=2.0.0`. Omitted, any
     * version.
     */
    version?: string;
}

/** A singular and plural display-word pair, as a document declares it. */
export interface TermDoc extends Documented {
    /** The word for one, such as `rule`. */
    singular?: string;
    /** The word for more than one, such as `rules`. */
    plural?: string;
}

/**
 * Display words a document advertises for UI consumers: an open map from a
 * term key (such as `rule` or `concept`) to its words. A presentation hint
 * only; no engine reads it.
 */
export type VocabularyDoc = Record<string, TermDoc>;

/** What a role is called: the word for one and, when it is not `singular` with an `s`, for more than one. */
export interface RoleTermDoc extends Documented {
    /** The word for one, such as `header`. */
    singular: string;
    /** The word for more than one, such as `headers`. Absent, `singular` followed by `s`. */
    plural?: string;
}

/**
 * A test of whether the document carries a marking in a role, whatever it
 * says. Only a role requirement's `when` takes it, in place of a condition.
 */
export interface PresenceTestDoc extends Documented {
    /**
     * The role whose presence makes the marking required. A document audit
     * counts a marking in that role once it finds one, whether or not it
     * reads in full or is valid: a whole is any line it takes for a whole,
     * and a part is any part mark it finds, a mark it cannot read included.
     * `part` needs the scheme's `part` block. A whole is never required
     * when a whole is present, so `whole.required` cannot name `whole`.
     */
    present: ProcessingRole;
}

/** The condition under which a document needs a marking in a role. */
export interface RequiredWhenDoc extends Documented {
    /**
     * Holds when the document needs the marking. Either a condition or a
     * presence test, `{ present: whole }` or `{ present: part }`, which holds
     * when the document carries a marking in that role.
     *
     * A document audit asks a condition after it has found the document's
     * markings: of the facts of the document's first whole, with each part it
     * read as a contributor, and with the role being required as the
     * marking's role. A condition about the parts is written with
     * `target: contributors`: `{ target: contributors, quantifier: any, all:
     * [{ named_condition: some-restricted }] }` holds when some part is
     * restricted. A condition about the whole's own facts holds only when the
     * whole reads with those facts. To require a marking because the document
     * carries a whole or a part at all, whatever it says, use a presence
     * test. Named conditions come from `named_conditions`. While the
     * condition does not hold, the marking is optional.
     */
    when: WhenDoc | PresenceTestDoc;
}

/**
 * Whether a document needs a marking in a role: always (`true`), never
 * (`false`), or while a condition or presence test holds (`{ when }`).
 */
export type RoleRequirementDoc = boolean | RequiredWhenDoc;

/** A test of facts. The requirement specifies which role it applies to. */
interface RequirementPredicateDoc extends Omit<ConditionDoc, 'role'> {
    role?: never;
}

/** One test in a requirement's condition. */
type RequirementTestDoc = RequirementPredicateDoc | NamedConditionRefDoc | RequirementGroupDoc;

/** The same condition operators as a rule, without role tests at any depth. */
interface RequirementGroupDoc extends Omit<WhenQuantifierDoc, 'any' | 'all' | 'none'> {
    /** At least one test holds. */
    any?: RequirementTestDoc[];
    /** Every test holds. */
    all?: RequirementTestDoc[];
    /** No test holds. */
    none?: RequirementTestDoc[];
}

/** A condition on the whole's facts, including its contributors when supplied. */
type RequirementWhenDoc = string | Array<string | RequirementTestDoc> | RequirementTestDoc;

/** A category requirement that a layer can replace or remove by id. */
interface RequirementBaseDoc extends Documented {
    /**
     * Stable id reported as `ruleId` on errors from this requirement.
     * @minLength 1
     * @pattern ^[^_]
     */
    id: string;
    /** What to tell the author when the requirement is unmet. */
    message?: string;
    /** Source of the requirement. */
    citation?: string;
}

/**
 * Each listed category needs a settled fact. Missing categories each get an error.
 */
interface AllCategoriesDoc {
    /**
     * Distinct category ids.
     * @minItems 1
     * @uniqueItems true
     */
    all_of: string[];
    any_of?: never;
}

/**
 * A settled fact in any listed category suffices. The categories can coexist.
 * The group is judged only when the request covers every member's scope.
 */
interface AlternativeCategoriesDoc {
    /**
     * Distinct category ids.
     * @minItems 1
     * @uniqueItems true
     */
    any_of: string[];
    all_of?: never;
}

/**
 * Every applicable requirement must hold. Defaults and inferences count once
 * settled. Rejected values and unrecognized text supply no facts.
 *
 * A marking requirement applies in either role. Ordinary requirements are
 * skipped on an empty set of settled facts and on aggregate contributors.
 * An establishing requirement applies even there. While any such requirement
 * is unmet, the picker offers only establishing choices if any are available.
 *
 * A whole requirement applies to a whole, including a request with no role.
 * A document requirement applies when judging a whole with parts (even an
 * empty list) and in a document audit, where facts from separate occurrences
 * of the whole can together satisfy it. Neither requires a whole to exist.
 */
export type CategoryRequirementDoc = RequirementBaseDoc &
    (
        | ((AllCategoriesDoc | AlternativeCategoriesDoc) & {
              /** The requirement must hold for an input to establish a marking. */
              establishes?: 'marking';
              /** An unqualified requirement applies to both marking roles. */
              applies_to?: never;
              /** A marking requirement applies unconditionally. */
              when?: never;
          })
        | (AllCategoriesDoc & {
              /** Judge this requirement on a whole or on its document. */
              applies_to: 'whole' | 'document';
              /** Omit to apply unconditionally. Named conditions may not test role. */
              when?: RequirementWhenDoc;
              /** A whole or document requirement cannot establish a marking. */
              establishes?: never;
          })
    );

/**
 * What a scheme says about its wholes. Every scheme has wholes: a marking
 * that is not read as a part is a whole. Leaving the block out means a whole
 * is called "whole", is read in no listed format, and is never required.
 *
 * A layer inherits omitted fields and replaces the fields it states.
 * Its `required` may
 * stay the same or require more than the stack below it (`false`, then
 * `{ when }`, then `true`), never less.
 * Two conditional requirements are the same only when they are equal.
 */
export interface WholeBlockDoc extends Documented {
    /** What a whole is called, such as `{ singular: header, plural: headers }`. Absent, "whole". */
    called?: RoleTermDoc;
    /**
     * The formats a whole is read in, for a scheme without `render.surfaces`.
     * A scheme with them lists nothing here: each view states its own `role`.
     *
     * A line read in one of these formats is a whole. A format both blocks
     * list is read as a whole, so a scheme whose wholes and parts share a
     * format tells a part by `part.embedded` alone.
     *
     * @minItems 1
     */
    read_in?: string[];
    /**
     * Whether a document needs a whole marking: `true`, `false` (the default)
     * or `{ when }`, which may test `{ present: part }`. While it holds, a
     * document with no whole is flagged.
     */
    required?: RoleRequirementDoc;
}

/**
 * What a scheme says about its parts. A scheme without this block has no
 * parts: nothing in a document is read as a part, a document audit requires
 * none, and a request that names the part role is refused.
 *
 * A layer writes only the fields it changes, and may give a stack its first
 * `part` block. Each field it states replaces the stack's; each it leaves out
 * is inherited. A layer that writes `part` states `required`. That `required`
 * may stay the same or require more than the stack below it (`false`, then
 * `{ when }`, then `true`), never less. Two
 * conditional requirements are the same only when they are equal; a layer
 * that gives a stack its first `part` block may state any value.
 */
export interface PartBlockDoc extends Documented {
    /** What a part is called, such as `{ singular: section mark, plural: section marks }`. Absent, "part". */
    called?: RoleTermDoc;
    /**
     * The formats a part is read in, for a scheme without `render.surfaces`.
     * A scheme with them lists nothing here: each view states its own `role`.
     * A line read in one of these formats, and in none `whole.read_in`
     * lists, is a part.
     *
     * @minItems 1
     */
    read_in?: string[];
    /**
     * The ways a part is written inside running text. Text a pattern wraps
     * is a part, whatever format it reads in. The first entry is the one a
     * host writes.
     *
     * @minItems 1
     */
    embedded?: EmbeddedMarkingStyleDoc[];
    /**
     * `every-paragraph`: a part leads every paragraph. A host prompts for a
     * part on each new paragraph. A document audit needs reader evidence
     * before treating an unread wrapper as an attempted part marking.
     * Needs `embedded`, and cannot be stated with `governs: until-next`.
     */
    leads?: 'every-paragraph';
    /**
     * How much text a part governs in a document audit: `paragraph` (the
     * default), the line its mark stands on; or `until-next`, from its mark
     * through to the next part mark, for a scheme where one mark heads a
     * section.
     */
    governs?: 'paragraph' | 'until-next';
    /**
     * When true, a marking is read in the role its request gives, a request
     * that gives none reads a whole, and a part's rules can read the whole it
     * is part of. Whether or not it is, `process`, `validate` and `explain`
     * compare a part that is valid on its own with a whole that reads and is
     * valid.
     */
    read_with_whole?: boolean;
    /**
     * Whether a document needs part markings: `true`, `false` or `{ when }`, which may
     * test `{ present: whole }` or `{ present: part }`. Always stated. While
     * it holds, document text no part governs is flagged. Anything but `false` needs a way to find a part in
     * text: `embedded`, `read_in`, or a view of parts.
     */
    required: RoleRequirementDoc;
}

/**
 * The concepts that receive the basis a marking rests on. The basis counts
 * guides, and cites a guide once: its citation, then its word for several
 * rules and the reference of each rule of that guide the marking rests on, in
 * the guide's order. Rules of more than one guide are the basis for
 * `several`. Guides are taken in order of their id and version.
 */
export interface SchemeProvenanceBasisDoc extends Documented {
    /**
     * A text concept that holds the citation of the one guide a marking rests
     * on, with the reference of each of its rules that applies.
     */
    one: string;
    /** The concept that stands for a basis in more than one guide. */
    several?: string;
    /**
     * A text concept, in a category that holds several values, that receives
     * one value for each guide the marking rests on when `several` applies:
     * the guide cited once with its rules, as `one` cites it. An output must
     * write its category for the list to be shown.
     */
    list?: string;
}

/** The concepts that receive how long a marking's guidance lasts. */
export interface SchemeProvenanceDurationDoc extends Documented {
    /** A text concept with a calendar-date encoding. */
    date?: string;
    /** A text concept that holds an event in words. */
    event?: string;
}

/**
 * Where a scheme records what guidance supplies: the basis a marking rests on,
 * the person applying it, and how long it lasts. A scheme without it records
 * none of these, and guidance still shows them.
 *
 * Every named concept must exist. `basis.one`, `applied_by` and
 * `duration.event` take `text_input`; `duration.date` takes `text_input` with
 * a `calendar-date` encoding. At least one of `basis`, `applied_by` and
 * `duration` is present, and `duration` names at least one concept. A scheme
 * layer that states `provenance` replaces it whole.
 *
 * @public
 */
export interface SchemeProvenanceDoc extends Documented {
    /**
     * Provenance is recorded only on a marking where this holds, and a rule
     * contributes its basis and duration only when its own outcome satisfies
     * it. Absent, always.
     *
     * A rule's duration is a fact of its own outcome, which the scheme's
     * rollup then combines with the other rules' outcomes, so a pipeline with
     * a `latest` step compares an end a rule states with one worked out from
     * another rule's duration. A rule that states no end, an outcome that
     * states an end other than its rule's duration, a duration in years with
     * no document date, and a duration of a kind `duration` names no concept
     * for are limitations, and an output that writes a duration category is
     * not valid while one stands.
     */
    when?: WhenDoc;
    /** The concepts that receive the basis. */
    basis?: SchemeProvenanceBasisDoc;
    /**
     * A text concept that receives the name of the person applying the
     * guidance, as the host identified them.
     */
    applied_by?: string;
    /** The concepts that receive the duration. */
    duration?: SchemeProvenanceDurationDoc;
}

/** Accepts a field's setting for a tier in which the field writes no value. */
interface AcceptedTierWarningDoc extends Documented {
    /** The warning this entry accepts, by the id the check reports. */
    warning: 'plan/unbound-tier-view';
    /** The category whose field the warning is about, by id. */
    category: string;
    /** The tier the field's setting names. */
    tier: string;
    /** The format the warning is about, by id. Omit to cover every format. */
    format?: string;
    /**
     * Why the warning is expected, in a sentence for the next author.
     *
     * @pattern \S
     */
    reason: string;
}

/** Accepts a category that takes free text beside fixed wording. */
interface AcceptedWordingWarningDoc extends Documented {
    /** The warning this entry accepts, by the id the check reports. */
    warning: 'plan/reserved-literal-collision';
    /** The category whose field the warning is about, by id. */
    category: string;
    /** The format the warning is about, by id. Omit to cover every format. */
    format?: string;
    /**
     * Why the warning is expected, in a sentence for the next author.
     *
     * @pattern \S
     */
    reason: string;
}

/**
 * One warning the author has looked at and expects, with the reason.
 *
 * ```yaml
 * accepted_warnings:
 *   - warning: plan/unbound-tier-view
 *     category: site
 *     tier: station
 *     reason: Each region adds its own stations in a layer.
 * ```
 *
 * Read aloud: this scheme accepts the warning that no site is written in the
 * tier station, because each region adds its own stations in a layer.
 *
 * Checking the scheme reports a warning an entry covers as accepted, with its
 * reason, instead of among the warnings. An entry covers a warning about the
 * same category, the same tier and, when it names one, the same format. An
 * entry that covers nothing has no effect.
 *
 * Only these two warnings can be accepted. An error never can. The tier
 * warning stays while the same field writes a value below another of its
 * values in a tier the field has no setting for, because the tier may be
 * misnamed and the value written wrongly.
 */
export type AcceptedWarningDoc =
    | AcceptedTierWarningDoc
    | AcceptedWordingWarningDoc;

/** The body inside the top-level `scheme:` envelope. */
export interface SchemeBlock extends Documented {
    /** Unique scheme identifier (e.g. 'tlp-v2', 'cedar-valley-protection'). */
    id: string;
    /** Semantic version (e.g. `3.0.0`, `20161231.0.0`). */
    version: string;
    /** Human-readable scheme name. */
    name: string;
    /**
     * The scheme this document's markings are written in: a reference to
     * another scheme, or `self` when this scheme marks itself.
     *
     * With `self`, the markings are read against this scheme at this
     * document's own version, so the id and version are not repeated and a
     * version bump needs no edit here.
     *
     * Authoring data only. Loading and compiling the scheme never read it, and
     * no engine resolves the scheme it names.
     */
    marking_scheme?: MarkingSchemeRefDoc | 'self';
    /**
     * The whole marking of this scheme document, written in the scheme
     * `marking_scheme` names. Every `marking` on an element of this document
     * is a part of it.
     *
     * Text, never interpreted: no engine parses it, checks it, or acts on it.
     * A scheme summary reports it unchanged for display.
     */
    marking?: string;
    /** Longer description of what this scheme covers. */
    description?: string;
    /** Official description or definition of this scheme. */
    definition?: string;
    /** Usage notes, restrictions, or guidelines for this scheme. */
    guidance?: string;
    /**
     * Distribution tier this document belongs to. Names which catalog carries
     * it; it grants nothing and is read by packaging, not by the engine.
     */
    tier?: string;
    /** Defaults to `scheme`. Set `layer` to extend a base scheme. */
    type?: 'scheme' | 'layer';
    /** Required only for `type: layer` and forbidden otherwise. */
    layer?: LayerBlockDoc;
    /**
     * Display terms keyed by name. Each declares `singular` and an optional
     * `plural`, which defaults to the singular followed by `s`.
     * `handbook` names the scheme reference and `marking` labels marking
     * fields (default `Marking`). Use `whole.called` and `part.called` for roles.
     * Example: `{ handbook: { singular: "Register" }, marking: { singular: "label" } }`.
     */
    vocabulary?: VocabularyDoc;
    /** Wholes: what they are called, how they are read, and when one is required. */
    whole?: WholeBlockDoc;
    /** Parts. Absent: this scheme has no parts. */
    part?: PartBlockDoc;
    /**
     * The scope a marking is in when nothing names one: one of `scopes`, by
     * id.
     *
     * Required whenever a scheme declares at least one scope, and the only way
     * to name the default: the scheme names its default scope once, as a
     * surface names its default view. A layer may leave it out and keep the
     * default of the stack it sits on, or state it to name another; a layer
     * that gives the stack its first scopes names one.
     */
    default_scope?: string;
    /** Display label for the scope selector. */
    scope_label?: string;
    /** Scope definitions, in the order a selector offers them. */
    scopes?: Array<Documented & {
        /** The scope id. */
        id: string;
        /** The scope's display label. */
        label: string;
    }>;
    /**
     * Reusable conditions referenced with `{ named_condition: <id> }`. Each is
     * one condition or one `any`, `all` or `none` block, and may carry a `name`
     * and an `explanation`. A layer may also reference definitions inherited
     * from its base and required layers.
     */
    named_conditions?: Record<string, NamedConditionDoc>;
    /**
     * Required categories for markings, wholes and documents. Each entry
     * names the categories it requires with either `all_of` or `any_of`.
     * @minItems 1
     */
    requirements?: CategoryRequirementDoc[];
    /** Categories, concepts, and concept imports. */
    data: SchemeDataDoc;
    /** Scheme rules: conditions and the actions they trigger. */
    rules?: SchemeRuleDoc[];
    /** Rollup pipelines for categories with `rollup: pipeline`. */
    rollup_pipelines?: RollupPipelineDoc[];
    /** Parse configuration. */
    parse?: ParseConfigDoc;
    /** Render configuration. */
    render?: RenderConfigDoc;
    /** Where this scheme records what guidance supplies. */
    provenance?: SchemeProvenanceDoc;
    /** View filters. */
    filters?: FilterDoc[];
    /**
     * Warnings about this scheme that its author expects, each with the reason.
     * It changes what checking the scheme reports and nothing else: no marking
     * is read, judged or written differently. A layer adds its entries to those
     * below it, and the last entry that covers a warning gives the reason. An
     * entry stops covering an unused tier once a later layer adds a value with a
     * `tier` or `parents` to that category; that layer lists its own entry for a
     * tier that is still empty.
     *
     * @minItems 1
     */
    accepted_warnings?: AcceptedWarningDoc[];
    /**
     * UI metadata: the engine knows `label_presets`; other keys are opaque.
     * `vocabulary` is a top-level SchemeBlock field, not a `ui` sub-key, so it
     * is schema-validated the same way as guide's and access's.
     */
    ui?: Record<string, unknown>;
}

/**
 * Top-level YAML document shape: `{ scheme: { ... } }`.
 *
 * This interface is the source of truth for `scheme.schema.json`. Edit fields
 * here and rerun `node libs/schemas/build.mjs` to regenerate the schema.
 */
export interface SchemeDefinition {
    /** Root `scheme:` envelope. */
    scheme: SchemeBlock;
}
