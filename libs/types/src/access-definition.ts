import type { Documented } from './authoring.js';
import type { AccessRule } from './access';
import type { LayerBinding } from './layer';
import type {
    MarkingSchemeRefDoc,
    SchemeDependencyDoc,
    VocabularyDoc,
} from './scheme-definition';

/**
 * An access layer adds rules for concepts the base policy leaves unmapped.
 * Inherited rules and named conditions remain in force. The loader rejects
 * duplicate rule ids, duplicate condition names, removals and restorations.
 */
export interface AccessLayer extends LayerBinding {}

/**
 * What a data gate asks of the data before a rule is evaluated.
 *
 * - `has_concept`: the category holds the concept named in `value`.
 * - `has_content`: the category holds anything.
 * - `has_no_content`: the category holds nothing.
 * - `min_rank`: the category holds a concept ranked at or above `value`.
 *
 * A gate is a condition on the marking, not a comparison with a reader. It
 * reads the marking as every condition does: the codes the marking states, and
 * the members of an `expandable` group in a category an `expand_group` rule
 * names. It does not read the members of any other group.
 *
 * @public
 */
export type AccessGateOperator =
    | 'has_concept'
    | 'has_content'
    | 'has_no_content'
    | 'min_rank';

/**
 * How a check compares its operands.
 *
 * - `is_in`: the left value is one of the right values.
 * - `contains_any`: the two sets share at least one value.
 * - `superset`: the left set holds every right value.
 * - `equals`: the two values are equal.
 * - `gte`: the left value is at or above the right one.
 * - `after`: the left value, a date and time, is later than the moment the
 *   request is decided. It reads no right operand.
 *
 * When the data names a group, the check reads the group's `members`, whether
 * or not the group is `expandable`, and through any groups among them:
 *
 * - `is_in` and `contains_any`: the subject holds the group or any one member.
 * - `superset`: the subject holds the group or all of its members. One member
 *   is not enough. Each value the data names is needed on its own.
 * - `gte`: the subject holds the group, or reaches the highest of the group's
 *   own rank and its members' ranks.
 *
 * A group the subject holds is only itself: it matches data that names that
 * group, and no data that names its members. For `gte`, it meets the same group
 * whatever the ranks are, and for any other value it has only its own rank,
 * never one from its members.
 *
 * Ranks count only in the category compared. A value with no rank there has no
 * level, so `gte` denies, even when both sides are the same value. The one
 * exception is a group the data names and the subject holds. When the data names
 * a group and a member of it has no rank there, no other value meets it.
 *
 * A literal in `value` is compared by rank only, the one the scheme gives it:
 * holding the same value is not enough.
 *
 * Outside `gte`, a comparison with no `data_category` compares the values as
 * written.
 *
 * @public
 */
export type AccessCheckOperator =
    | 'is_in'
    | 'contains_any'
    | 'superset'
    | 'equals'
    | 'gte'
    | 'after';

/**
 * One test of the data: a category, an operator, and the operand the operator
 * needs.
 *
 * @public
 */
export interface AccessDataTestDoc extends Documented {
    /** The category tested. */
    category: string;
    /** What the test asks of the category. */
    operator: AccessGateOperator;
    /** A concept id for `has_concept`, a rank for `min_rank`. */
    value?: string | number;
}

/**
 * A reference to a reusable gate declared in the policy's own
 * `named_conditions`. The reference holds when the named gate holds of the
 * data.
 *
 * A reference resolves within the policy that writes it, never in the scheme.
 * A reference to a name the policy does not declare, and a cycle of
 * references, are load errors the engine enforces; the schema cannot.
 *
 * @public
 */
export interface AccessNamedConditionRefDoc extends Documented {
    /** The id of a condition in this policy's `named_conditions`. */
    named_condition: string;
}

/**
 * A block that combines gates. It names at least one of `all`, `any` and
 * `none`, and holds when every key it names holds.
 *
 * @public
 */
export interface AccessConditionBlockDoc extends Documented {
    /** Holds when every item holds. At least one item. */
    all?: AccessRuleGateDoc[];
    /** Holds when at least one item holds. At least one item. */
    any?: AccessRuleGateDoc[];
    /** Holds when no item holds. At least one item. */
    none?: AccessRuleGateDoc[];
}

/**
 * A data gate: the rule applies unless this is definitely false of the data.
 * A gate the data cannot decide, such as a rank test over a concept with no
 * rank, applies the rule, so a gate can only keep a rule from applying when the
 * data settles it.
 *
 * A gate is exactly one of a single test, a reference to a named condition, or
 * a block of `all`, `any` and `none`. A block item is itself a gate, so blocks
 * nest. A gate never mixes the forms.
 *
 * @public
 */
export type AccessRuleGateDoc =
    | AccessDataTestDoc
    | AccessNamedConditionRefDoc
    | AccessConditionBlockDoc;

/**
 * One comparison of a subject attribute, a request context value, the data's
 * concepts in a category, or a literal.
 *
 * The left operand is `user`, or `context` when there is no `user`. The right
 * operand is the first of `context`, `data_category` and `value` that is not
 * already the left one.
 *
 * @public
 */
export interface AccessComparisonDoc extends Documented {
    /** Dot-path into the subject's attributes. */
    user?: string;
    /** Dot-path into the caller-provided request context. */
    context?: string;
    /**
     * A category whose concepts in the data are compared. A group there is
     * read as `AccessCheckOperator` says.
     */
    data_category?: string;
    /** How the operands are compared. */
    operator: AccessCheckOperator;
    /** A literal compared against, when neither other operand is. */
    value?: unknown;
}

/**
 * A block that combines comparisons. It names at least one of `all` and
 * `any`, and holds when every key it names holds.
 *
 * There is no `none`. Negating a comparison would turn a subject attribute
 * the subject does not have, which denies on its own, into a grant.
 *
 * @public
 */
export interface AccessCheckBlockDoc extends Documented {
    /** Holds when every item holds. At least one item. */
    all?: AccessRuleCheckDoc[];
    /** Holds when at least one item holds. At least one item. */
    any?: AccessRuleCheckDoc[];
}

/**
 * The check a check rule makes.
 *
 * A check is exactly one of a single comparison or a block of `all` and
 * `any`. A block item is itself a check, so blocks nest. A check never mixes
 * the forms.
 *
 * @public
 */
export type AccessRuleCheckDoc = AccessComparisonDoc | AccessCheckBlockDoc;

/**
 * One access rule as a policy authors it.
 *
 * A simple rule maps a subject attribute onto a category: `attribute`,
 * `category` and `strategy`. A check rule compares operands in a `check`
 * block instead. Either may carry a data gate in `when`.
 *
 * @public
 */
export interface AccessRuleDoc extends Documented {
    /**
     * Unique identifier for this rule: at most 256 characters, with no white
     * space at either end. Decision output and audit records name the rule
     * by this id.
     *
     * @minLength 1
     * @maxLength 256
     * @pattern ^\S(?:[\s\S]*\S)?$
     */
    id: string;
    /** Human-readable name for this rule, shown in access decision output. */
    name: string;
    /** Public explanation for readers. Keep author notes in `documentation`. */
    description?: string;
    /**
     * This rule's part marking, written in the scheme the document's
     * `marking_scheme` names. Text, never interpreted: no engine parses it,
     * checks it, acts on it, or reports it.
     */
    marking?: string;
    /** Simple rule: the subject attribute compared (a dot-path). */
    attribute?: string;
    /** The category this rule evaluates. */
    category?: string;
    /**
     * Simple rule: how the attribute is compared with the data's concepts in
     * `category`. Required with `attribute`; a check rule does not read it.
     */
    strategy?: AccessRule;
    /** Simple rule: the concept view the attribute's values are written in. */
    view?: string;
    /** Simple rule: maps attribute values onto concept ids. */
    values?: Record<string, string>;
    /**
     * Apply the rule unless the data definitely fails this gate. The gate reads
     * a group's members only where the scheme expands the group, as
     * `AccessGateOperator` says.
     */
    when?: Documented & {
        /** The data gate. */
        data?: AccessRuleGateDoc;
    };
    /** Check rule: the comparison it makes. */
    check?: AccessRuleCheckDoc;
    /**
     * The reason given when this rule denies access. `{variable}` names a
     * value the decision fills in.
     */
    deny_reason?: string;
}

/**
 * Top-level YAML document for an access policy. This is the published 1.0
 * document format; the runtime `AccessPolicy` is the engine's resolved
 * in-memory shape after loading and is not part of the published contract.
 *
 * @public
 */
export interface AccessDefinition {
    /** Root `access:` envelope. */
    access: Documented & {
        /** Unique access policy identifier. */
        id: string;
        /** Semantic version of this access policy. */
        version?: string;
        /** Human-readable access policy name. */
        name?: string;
        /**
         * The scheme this document's markings are written in. An access policy
         * is not a scheme, so it always names one by reference.
         *
         * Authoring data only: no engine resolves the scheme it names.
         */
        marking_scheme?: MarkingSchemeRefDoc;
        /**
         * The whole marking of this access policy document, written in the
         * scheme `marking_scheme` names. Every `marking` on one of its rules is
         * a part of it.
         *
         * Text, never interpreted: no engine parses it, checks it, or acts on
         * it. The policy's summary reports it unchanged for display.
         */
        marking?: string;
        /** Longer description of what this access policy governs. */
        description?: string;
        /**
         * Display words this policy advertises for UI consumers. A presentation
         * hint only.
         */
        vocabulary?: VocabularyDoc;
        /** Defaults to `access`. Set `layer` to extend a base access policy. */
        type?: 'access' | 'layer';
        /** Required only for `type: layer` and forbidden otherwise. */
        layer?: AccessLayer;
        /** The scheme whose markings this policy decides access to. */
        target_scheme: SchemeDependencyDoc;
        /**
         * Reusable gates, referenced from a rule's `when.data` or from another
         * condition with `{ named_condition: <id> }`. A reference to an unknown
         * name and a cycle of references are load errors.
         */
        named_conditions?: Record<string, AccessRuleGateDoc>;
        /**
         * The policy's rules, evaluated in order. A policy with an empty list
         * asks nothing of anyone, so it grants access.
         */
        rules: AccessRuleDoc[];
    };
}
