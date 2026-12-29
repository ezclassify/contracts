import type { AccessRuleDoc } from './access-definition';
import type { Assertion, ConceptColor, Vocabulary, Warning } from './scheme';
import type { ArtifactReference, RuleReference } from './provenance';

/**
 * Strategy for comparing subject attributes against data assertions in a category
 * during an access check.
 *
 * - `gte`: user's ranked concept must be at or above the data concept's rank
 * - `superset`: user's concept set must include all data concepts
 * - `includes`: user's concept set must include at least one data concept
 * - `exact`: user's concepts must exactly match the data concepts
 *
 * When the data names a group, the check reads the group's `members`, whether
 * or not the group is `expandable`. For `includes` the user holds the group or
 * any one member. For `superset` and `exact` the user holds the group or all of
 * its members. For `gte` the user holds the group, or reaches the highest of the
 * group's own rank and its members' ranks in the category.
 * `AccessCheckOperator` says how a group the user holds is read.
 *
 * Declared on `AccessRuleDoc.strategy` for simple attribute-mapping rules.
 */
export type AccessRule = 'gte' | 'superset' | 'includes' | 'exact';

/** What a single qualified access rule decided about the marking. */
export type AccessRuleResult = {
    /** Qualified rule identity and semantic digest. */
    rule: RuleReference;
    /** Name to show in a decision explanation. */
    name: string;
    /**
     * Deprecated-to-current concept substitutions that processing applied to
     * the data before this rule was evaluated.
     *
     * Present only when the data carried a deprecated concept. It completes the
     * explanation of the decision: the marking the document bears, the current
     * concept it resolved to, and the outcome for that concept. A
     * consumer showing why access was granted or denied should surface it, so
     * the verdict is never reported against a concept the reader never saw.
     */
    modernizedFrom?: ConceptModernization[];
} & (
    | {
          /** The rule applied and denied access. */
          outcome: 'denied';
          /**
           * Why the rule denied access.
           * @minLength 1
           */
          reason: string;
      }
    | {
          /** The rule granted access or did not match the marking. */
          outcome: 'granted' | 'not-applicable';
          /** Explanation when provided. */
          reason?: string;
      }
);

/**
 * Overall access decision with per-rule breakdown.
 *
 * Returned by `AccessEngineAdapter.check()`. `granted` is `true` only when
 * every applicable rule granted access. Inspect `rules` to surface
 * per-category denial reasons in an authorization UI: every denial carries a human-readable `reason`. A check that reaches its work
 * ceiling is refused rather than answered, so `granted: false` always means a
 * rule denied.
 */
export interface AccessDecision {
    /** True when all applicable rules granted access. */
    granted: boolean;
    /** One result per rule in the policy, in policy order. */
    rules: AccessRuleResult[];
    /**
     * Warnings from preparing and evaluating the target, including automatic
     * changes. Present on granted and denied decisions; empty when none apply.
     */
    warnings: Warning[];
}

/**
 * One deprecated-to-current concept substitution that processing applied before
 * an access rule was evaluated.
 *
 * The two display strings are the forms a reader sees in the marking.
 */
export interface ConceptModernization {
    /** Current concept the access rule was evaluated against. */
    conceptId: string;
    /** Deprecated concept the data was actually marked with. */
    replacedConceptId: string;
    /** Resolved operational display for `conceptId`. */
    conceptDisplay: string;
    /** Resolved operational display for `replacedConceptId`. */
    replacedConceptDisplay: string;
}

/**
 * Public information about an access rule. Show the name and any explanation
 * the policy author supplied. Use `attributesNeeded` to collect inputs for
 * an access check.
 */
export interface AccessRuleDescription {
    /** Qualified rule being described. */
    rule: RuleReference;
    /** Access artifact that owns the rule. */
    access: ArtifactReference;
    /** Scheme artifact whose assertions the rule evaluates. */
    scheme: ArtifactReference;
    /** Human-readable rule name. */
    name: string;
    /** Public explanation supplied by the policy author. */
    description?: string;
    /** Subject or environment paths required to evaluate the rule. */
    attributesNeeded: string[];
    /** Qualified rules this rule depends on. */
    dependsOn: RuleReference[];
    /** Qualified rules this rule overrides. */
    overrides: RuleReference[];
}

/** One settled assertion and the text that represents it to a reader. */
export interface DisplayedAssertion {
    /** The complete assertion, including its source and confidence. */
    assertion: Assertion;
    /** Resolved form to show when explaining the requirement. */
    display: string;
}

/** Aggregated immutable-policy requirements for a trusted target. */
export interface AccessRequirementsDescription {
    /** Normalized marking when the caller supplied or derived one. */
    marking?: string;
    /** Resolved display color of the marking, when the scheme supplies one. */
    displayColor?: ConceptColor;
    /** Settled assertions in print order, each with its display text. */
    assertions: DisplayedAssertion[];
    /** Access artifact whose policy was described. */
    access: ArtifactReference;
    /** Scheme artifact used to normalize the target. */
    scheme: ArtifactReference;
    /** Qualified rules activated by the trusted target. */
    appliedRules: RuleReference[];
    /** Per-rule immutable-policy descriptions. */
    rules: AccessRuleDescription[];
    /** Union of subject and environment paths needed to evaluate the target. */
    combinedAttributesNeeded: string[];
}

/** Which scheme an access policy governs. */
export interface AccessPolicyTargetScheme {
    /** Scheme ID this access policy applies to. */
    id: string;
    /**
     * Optional specific version or version range. Absent means any version.
     */
    version?: string;
}

/**
 * The `access` envelope that wraps all access-policy fields on disk.
 *
 * @internal Runtime, post-load shape. The published document format is
 * {@link AccessDefinition}. Authors and tools that read/write access YAML/JSON
 * should target `AccessDefinition`, not this interface.
 */
export interface AccessPolicyEnvelope {
    /**
     * Unique identifier for this access policy (e.g.
     * `cedar-valley-protection-against-okta-prod`).
     */
    id: string;
    /**
     * Semantic version of this access policy document, independent of the
     * target scheme.
     */
    version?: string;
    /** Human-readable name for catalogs and error messages. */
    name?: string;
    /** Optional longer description shown where the policy is listed. */
    description?: string;
    /**
     * The access document's own overall marking, from `access.marking`. Carried
     * for display and never interpreted.
     */
    marking?: string;
    /**
     * Optional display-term overrides consulted by runtime UI components. Keys
     * are consumer-defined; each consumer merges with its own defaults via
     * `resolveVocabulary`. The `"accessHandbook"` key renames this access
     * document's own reference-surface noun (e.g. `{ accessHandbook: {
     * singular: "Access Guide" } }`); resolve it with
     * `referenceSurfaceLabel(access.vocabulary, 'accessHandbook')`, never by
     * reading the raw map directly.
     */
    vocabulary?: Vocabulary;
    /** The scheme this access policy applies to. */
    targetScheme: AccessPolicyTargetScheme;
    /** Resolved rule list, post-load, in document order. */
    rules: AccessRuleDoc[];
}

/**
 * A first-class access-rules document. Access rules are separate from the
 * marking scheme; load this document into AccessEngine independently via
 * AccessEngine.fromJSON(accessDoc).
 *
 * @internal Runtime, post-load representation. See
 * {@link AccessPolicyEnvelope} for the field-level breakdown and the
 * pointer to the public {@link AccessDefinition} wire format.
 */
export interface AccessPolicy {
    /** Root `access:` wrapper. All fields live inside this envelope. */
    access: AccessPolicyEnvelope;
}
