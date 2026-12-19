import type { AggregateExplanation, Vocabulary } from './scheme';
import type { RuleReference } from './provenance';

/** A span where a pattern matched in the scanned text. */
export interface MatchSpan {
    /**
     * Start offset of the match in the scanned text, in UTF-16 code units.
     *
     * @asType integer
     */
    start: number;
    /**
     * End offset of the match, exclusive, in UTF-16 code units.
     *
     * @asType integer
     */
    end: number;
    /** The matched text. */
    matched: string;
}

/** A named pattern matcher: returns all match spans in a body of text. */
export interface GuideMatcher {
    /** Unique name (e.g. 'ipv4', 'cidr', 'email'). */
    name: string;
    /** Human-readable label for documentation. */
    label: string;
    /**
     * Find all occurrences in text. Returns spans with start/end positions.
     *
     * @param text - Text to search.
     */
    match(text: string): MatchSpan[];
}

/**
 * A named pattern matcher specification. Use built-in types like 'ipv4',
 * 'email', 'coordinates', or 'regex' with a custom pattern.
 *
 * @internal
 */
export interface GuideMatchSpec {
    /**
     * Matcher type: a built-in name (ipv4, cidr, ipv6, mac_address, email,
     * hostname, url, coordinates, mgrs, phone, ssn, credit_card, date, uuid)
     * or 'regex' for custom. Domain-specific packs (usgov, healthcare,
     * financial, ...) add further names when registered.
     *
     * @minLength 1
     */
    type: string;
    /** Custom regex pattern: only used when type is 'regex'. */
    pattern?: string;
    /** Display label: overrides the matcher's built-in label. */
    label?: string;
    /**
     * Case-sensitivity for a `type: 'regex'` leaf. When true the pattern
     * compiles without the `i` flag, so an `[A-Z]` class means uppercase only.
     * Absent or false, the pattern matches case-insensitively. Ignored on
     * non-`regex` leaves.
     */
    caseSensitive?: boolean;
    /**
     * `runtime: true` marks a matcher provided by the host at runtime. Such a
     * leaf is always valid at load; if the named matcher is not registered it
     * matches nothing here, and resolves normally where it is registered.
     */
    runtime?: boolean;
}

/**
 * Proximity measured in whitespace-delimited tokens.
 *
 * @internal
 */
export interface TokenWindow {
    /**
     * The largest distance allowed between two spans, counted in
     * whitespace-delimited tokens between their nearest edges.
     *
     * @asType integer
     * @minimum 0
     */
    tokens: number;
}

/**
 * Proximity measured in raw characters.
 *
 * @internal
 */
export interface CharacterWindow {
    /**
     * The largest distance allowed between two spans, counted in characters
     * (UTF-16 code units) between their nearest edges. Spans that touch or
     * overlap are 0 apart.
     *
     * @asType integer
     * @minimum 0
     */
    chars: number;
}

/**
 * A bounded proximity window. Exactly one token or character bound is present,
 * so a windowed operation can never widen to the whole line accidentally.
 *
 * @internal
 */
export type Win = TokenWindow | CharacterWindow;

/** Span emitted by a near-expression match. */
export type MatchNearEmit = 'a' | 'b' | 'envelope';

/** Relative position accepted by a context-expression cue. */
export type MatchContextSide = 'before' | 'after' | 'both';

/** Validator outcome retained by a validation expression. */
export type MatchValidationKeep = 'pass' | 'fail';

/**
 * The `any` combinator: a union of child spans under one label. Used to express
 * a multi-format value as several small, individually screened leaves instead
 * of one giant alternation.
 *
 * @internal
 */
export interface MatchAnyNode {
    /**
     * The alternatives. A span any of them matches is a match.
     *
     * @minItems 1
     */
    any: MatchNode[];
    /** Display label for this node's matches. Defaults to `any`. */
    label?: string;
}

/**
 * The `all` combinator: every child must match, and all children must overlap
 * within `within` of the first child's span. The emitted span is the first
 * child's (the anchor). Used to require several signals co-occur.
 *
 * @internal
 */
export interface MatchAllNode {
    /**
     * The signals that must all match. The first is the anchor whose span is
     * kept.
     *
     * @minItems 1
     */
    all: MatchNode[];
    /** How close every other child's match must lie to the anchor's. */
    within: Win;
    /** Display label for this node's matches. Defaults to `all`. */
    label?: string;
}

/**
 * The `not` combinator: keep each `of` candidate span only when NO `not` span
 * lies within `within` of it. Drops a candidate that has a competing cue
 * nearby.
 *
 * @internal
 */
export interface MatchNotNode {
    /**
     * The competing cue. A candidate with one of its spans nearby is dropped.
     */
    not: MatchNode;
    /** The candidate spans to keep or drop. */
    of: MatchNode;
    /** How close a `not` span must lie to a candidate to drop it. */
    within: Win;
    /** Display label for this node's matches. Defaults to `not`. */
    label?: string;
}

/**
 * The `near` combinator: pair an `a` span with a `b` span that lies within
 * `within`. `emit` selects which span survives: the `a` span (default), the `b`
 * span, or the envelope spanning both.
 *
 * @internal
 */
export interface MatchNearNode {
    /** The pairing to match. */
    near: MatchNearExpression;
    /** Display label for this node's matches. Defaults to `near`. */
    label?: string;
}

/**
 * Pairing expression used by the near combinator.
 *
 * @internal
 */
export interface MatchNearExpression {
    /** The first span of the pair. Kept by default. */
    a: MatchNode;
    /** The second span of the pair. */
    b: MatchNode;
    /** How close the `b` span must lie to the `a` span. */
    within: Win;
    /**
     * Which span survives a match: `a` (the default), `b`, or `envelope`, the
     * span covering both.
     */
    emit?: MatchNearEmit;
}

/**
 * The `context` combinator: keep each `candidate` span only when a `cue` span
 * lies within `within` on the given `side` (default `both`). Used to require a
 * positive cue (e.g. a ZIP only counts with a postal/state cue nearby).
 *
 * @internal
 */
export interface MatchContextNode {
    /** The candidate and the cue it needs. */
    context: MatchContextExpression;
    /** Display label for this node's matches. Defaults to `context`. */
    label?: string;
}

/**
 * Cue relationship used by the context combinator.
 *
 * @internal
 */
export interface MatchContextExpression {
    /** The spans to keep when the cue is present. */
    candidate: MatchNode;
    /** The span that must lie near a candidate for it to count. */
    cue: MatchNode;
    /** How close the cue must lie to the candidate. */
    within: Win;
    /**
     * Where the cue may lie relative to the candidate: `before`, `after`, or
     * `both` (the default).
     */
    side?: MatchContextSide;
}

/**
 * The `validate` combinator: run the named validator over each `candidate`
 * span's matched text and keep the candidate when the validator passes (`keep:
 * 'pass'`, the default) or when it fails (`keep: 'fail'`). The validator is
 * content-free arithmetic or structure registered in the validator registry; an
 * unknown name is a load-time error.
 *
 * @internal
 */
export interface MatchValidateNode {
    /** The validator to run and which outcome to keep. */
    validate: MatchValidationExpression;
    /** Display label for this node's matches. Defaults to `validate`. */
    label?: string;
}

/**
 * Validator invocation used by the validate combinator.
 *
 * @internal
 */
export interface MatchValidationExpression {
    /** The spans whose matched text the validator checks. */
    candidate: MatchNode;
    /**
     * Registered validator name.
     *
     * @minLength 1
     */
    with: string;
    /** Which outcome keeps a candidate: `pass` (the default) or `fail`. */
    keep?: MatchValidationKeep;
    /** Optional opaque arguments passed through to the validator. */
    args?: unknown;
}

/**
 * A declarative match expression: a `GuideMatchSpec` leaf, or one of the
 * combinator nodes composed over child nodes. A guide rule's `match` array is a
 * list of these.
 *
 * @internal
 */
export type MatchNode =
    | GuideMatchSpec
    | MatchAnyNode
    | MatchAllNode
    | MatchNotNode
    | MatchNearNode
    | MatchContextNode
    | MatchValidateNode;

/** A target scheme dependency declared by a guide. */
export interface GuideDependency {
    /** Scheme ID that must be loaded for this guide to evaluate. */
    id: string;
    /** Optional semver constraint (e.g. ">=2.0.0") or "*" for any version. */
    version?: string;
}

/** A section grouping guide rules for UI organization. */
export interface GuideCategory {
    /** Unique identifier within the guide. */
    id: string;
    /** Display label for the category heading. */
    label: string;
    /** Optional description shown below the heading. */
    description?: string;
}

/**
 * A reference to a concept in a dependent scheme. Resolved to a full Assertion
 * during guide evaluation.
 */
export interface ConceptRef {
    /** Concept ID: must exist in one of the guide's target schemes. */
    id: string;
    /** Category ID: required when the concept belongs to multiple categories. */
    category?: string;
    /** Value for text-input concepts (e.g., country codes, project names). */
    value?: string;
}

/** The effect of a guide rule: what it contributes to the marking. */
export interface GuideRuleOutcome {
    /**
     * Pre-rendered marking string: parsed by engine.process() during
     * evaluation.
     */
    rendered?: string;
    /**
     * Direct concept references: converted to assertions, then
     * engine.process()'d.
     */
    concepts?: ConceptRef[];
}

/**
 * How long a rule's outcome lasts, as the guide states it. Exactly one member
 * is present.
 *
 * @minProperties 1
 * @maxProperties 1
 */
export interface GuideDuration {
    /**
     * Whole years, counted from the date of the document the rule is applied
     * to, never from the guide's date.
     *
     * @asType integer
     * @minimum 1
     */
    years?: number;
    /**
     * A fixed date, a real calendar date as YYYY-MM-DD.
     *
     * @pattern ^\d{4}-\d{2}-\d{2}$
     */
    until?: string;
    /**
     * An event, in the guide's words.
     *
     * @minLength 1
     */
    event?: string;
}

/**
 * The tests a guide `when` condition can apply to the rules the user
 * selected. `has_concept` and `not_has_concept` name a rule by id in `value`;
 * the `count_*` tests (greater than, greater than or equal, equal, less than,
 * less than or equal) compare the number of selected rules with the number in
 * `value`; `has_content` holds when any rule is selected.
 */
export type GuideWhenOperator =
    | 'has_concept'
    | 'not_has_concept'
    | 'has_content'
    | 'count_gt'
    | 'count_gte'
    | 'count_eq'
    | 'count_lt'
    | 'count_lte';

/**
 * A guide condition that holds when the user selected one rule.
 *
 * @internal
 */
export interface GuideWhenHas {
    /** The id of a selectable rule of this guide. */
    has: string;
}

/**
 * A guide condition that tests the user's selection with an operator.
 *
 * @internal
 */
export interface GuideWhenTest {
    /** The test to apply. */
    operator: GuideWhenOperator;
    /**
     * A rule id for `has_concept` and `not_has_concept`, a count for the
     * `count_*` tests, absent for `has_content`.
     */
    value?: string | number;
}

/**
 * A block of conditions over the rules the user selected. Every list present
 * must hold: `any` when one of its nodes holds, `all` when each does, `none`
 * when none does.
 *
 * @internal
 */
export interface GuideWhen {
    /** At least one of these holds. */
    any?: GuideWhenNode[];
    /** Every one of these holds. */
    all?: GuideWhenNode[];
    /** None of these holds. */
    none?: GuideWhenNode[];
}

/**
 * One node of a guide `when` block: a condition, or a nested block.
 *
 * @internal
 */
export type GuideWhenNode = GuideWhenHas | GuideWhenTest | GuideWhen;

/**
 * A rule in a marking guide as a client sees it: what the rule covers and
 * what it contributes to the marking when active.
 *
 * `outcome.rendered` or `outcome.concepts` provides the marking contribution.
 * How the engine finds the rule in text and when a computed rule activates
 * stay with the engine. A scan of supplied text reports which rules it found
 * and the text they matched.
 *
 * A guide document authors its rules as `GuideRuleDoc` entries in
 * `guide.rules`.
 */
export interface GuideRule {
    /** Unique identifier within the guide. */
    id: string;
    /**
     * The rule's own reference in its guide, such as an item number. Shown
     * with the guide's name when the rule may apply.
     */
    reference?: string;
    /** Human-readable display name. */
    name: string;
    /** Description of the data element this rule covers. */
    description?: string;
    /** Guide category ID for grouping in the UI. */
    category?: string;
    /**
     * What this rule contributes when active. At least one of rendered or
     * concepts must be set.
     */
    outcome: GuideRuleOutcome;
    /** Explanation of why this outcome applies. */
    rationale?: string;
    /** How long the rule's outcome lasts, as the guide states it. */
    duration?: GuideDuration;
    /**
     * Rule IDs whose outcomes this rule replaces when active. When omitted
     * (default), this rule's outcome is additive: it contributes alongside the
     * rules it depends on.
     */
    overrides?: string[];
}

/**
 * A guide rule as the engine holds it after loading, with the keywords and
 * matchers that find it in text and the condition that activates a computed
 * rule.
 *
 * @internal
 */
export interface LoadedGuideRule extends GuideRule {
    /**
     * Literal terms a text scan finds for this rule (absent on computed
     * rules).
     */
    keywords?: string[];
    /**
     * Pattern matchers for content evaluation. Each entry is a leaf spec
     * naming a built-in matcher or a custom regex, or a combinator node over
     * child nodes. Both `keywords` and `match` are checked.
     */
    match?: MatchNode[];
    /**
     * When present, the rule is computed: it activates when this block holds
     * over the rules the user selected, and it is not offered as a checkbox.
     */
    when?: GuideWhen;
}

/**
 * A marking guide document: a curated set of rules that help a user build an
 * accurate marking for a specific data type or workflow.
 *
 * Guides are independent of the marking scheme; they reference a scheme via
 * `targetSchemes` but load separately into `GuideEngine`. A rule's `outcome` is
 * merged by the engine into a single aggregate marking via
 * `GuideEngine.evaluate()`. Rules with `when` auto-activate based on other
 * rules' selection state and do not appear as user-visible checkboxes.
 *
 * @internal Runtime, post-load shape. The published document format is
 * `GuideDefinition`. Authors and tools that read/write guide YAML/JSON should
 * target `GuideDefinition`, not `Guide`.
 */
export interface Guide {
    /** Unique identifier. */
    id: string;
    /** Semantic version. */
    version: string;
    /** Display name. */
    name: string;
    /** Who issued the guide and owns the decisions in it. */
    issuer?: string;
    /**
     * The date the guide was issued or last reviewed, a real calendar date as
     * YYYY-MM-DD.
     *
     * @pattern ^\d{4}-\d{2}-\d{2}$
     */
    issued?: string;
    /** Whom to ask about this guide. Shown only: nothing is ever sent to it. */
    contact?: string;
    /**
     * How a marking cites this guide as its basis, in the words its owner
     * prescribes. Absent, the guide's `name`.
     */
    citedAs?: string;
    /** Long description. */
    description: string;
    /**
     * The guide document's own overall marking, from `guide.marking`. Carried
     * for display and never interpreted.
     */
    marking?: string;
    /**
     * Optional display-term overrides consulted by runtime UI components. Keys
     * are consumer-defined (e.g. "rule", "category"); each consumer merges with
     * its own defaults via `resolveVocabulary`. The `"guidebook"` key renames
     * this guide's own reference-surface noun (e.g. `{ guidebook: { singular:
     * "SGCs" } }`); resolve it with `referenceSurfaceLabel(guide.vocabulary,
     * 'guidebook')`, never by reading the raw map directly.
     */
    vocabulary?: Vocabulary;
    /** Target scheme dependencies: at least one required. */
    targetSchemes: GuideDependency[];
    /** Sections for organizing rules in the UI. */
    categories?: GuideCategory[];
    /** Resolved rule list, post-load, in document order. */
    rules: LoadedGuideRule[];
}

/** Per-rule breakdown in a guide evaluation result. */
export interface GuideBreakdownEntry {
    /** Qualified rule whose outcome was evaluated. */
    rule: RuleReference;
    /** Rule outcome evaluated by the guide engine. */
    outcome: GuideRuleOutcome;
    /** Whether the rule was activated from other guide facts. */
    isComputed: boolean;
    /** Whether an active rule replaced this rule's outcome. */
    wasOverridden: boolean;
    /** Qualified overriding rule when this outcome was replaced. */
    overriddenBy?: RuleReference;
}

/**
 * One selected rule, named by the guide that holds it.
 *
 * Guides in a Context are independent, so two of them may use the same rule
 * id. A selection names the guide as well as the rule, and the two pairs are
 * two rules.
 */
export interface GuideRuleSelection {
    /** Id of the guide that holds the rule. */
    guideId: string;
    /** Id of the rule within that guide. */
    ruleId: string;
}

/** Aggregated guide output: one rolled-up marking per target scheme id. */
export interface AggregatedMarkings {
    [identifier: string]: string;
}

/**
 * Output of GuideEngine.evaluate(): the aggregate marking produced by
 * evaluating a set of selected guide rules. Parallels SchemeEngine.process() on
 * the scheme side.
 */
export interface EvaluationResult {
    /**
     * Decisions that combined the contributing rules' markings, in execution
     * order within each target scheme. In a compiled result, the decisions
     * appear on the compiled result itself.
     */
    explanations?: AggregateExplanation[];
    /**
     * The id of the guide evaluated. Absent when the result combines several
     * guides.
     */
    guideId?: string;
    /**
     * The selected rules that were evaluated. Rules with a `when` condition are
     * computed, not selected, and are not listed here.
     */
    selectedRules: GuideRule[];
    /** The computed rules whose `when` condition the selection satisfied. */
    activeComputedRules: GuideRule[];
    /**
     * The marking each contributing rule's outcome resolves to. Overridden
     * rules contribute none. In the detail of a guide compiled result, each is
     * written as the marking's own text, as `aggregatedMarking` is there.
     */
    effectiveMarkings: string[];
    /**
     * The effective markings rolled up into one marking by the target scheme.
     * Empty when no rule contributed, or when the result spans more than one
     * target scheme, in which case `aggregatedMarkings` holds one per scheme.
     */
    aggregatedMarking: string;
    /**
     * Aggregated output keyed by target scheme id. Present when guide
     * evaluation routed through more than one target scheme.
     */
    aggregatedMarkings?: AggregatedMarkings;
    /**
     * One entry per evaluated rule: for each guide, its selected rules, then its
     * computed rules.
     */
    breakdown: GuideBreakdownEntry[];
    /**
     * Subset of `breakdown` that actually contributed to `aggregatedMarking`
     * (i.e. `breakdown.filter(b => !b.wasOverridden)`). Precomputed so UI
     * layers stop re-filtering the full breakdown.
     */
    contributingBreakdown: GuideBreakdownEntry[];
}

/** A guide rule matched by keyword search. */
export interface GuideSearchResult {
    /** The rule that matched. */
    rule: GuideRule;
    /** Id of the guide that holds the rule, when the search spans guides. */
    guideId?: string;
    /** Query keywords that matched the rule. */
    matchedKeywords: string[];
    /**
     * Relevance score. Higher is more relevant; results are sorted by it,
     * highest first. Only the ordering is meaningful.
     */
    score: number;
}

/**
 * A span, by offsets into the scanned text, where a guide rule keyword or
 * pattern matched.
 */
export interface GuideScanSpan {
    /** The keyword that matched, or the label of the matcher that did. */
    keyword: string;
    /**
     * Offset in the scanned text where the match starts, in UTF-16 code units.
     *
     * @asType integer
     */
    start: number;
    /**
     * Offset in the scanned text just past the end of the match, in UTF-16
     * code units.
     *
     * @asType integer
     */
    end: number;
}

/**
 * A guide rule matched by text scanning, with every span where the rule's
 * keywords or matchers fired. Returned by the engine's `scanGuides` and the
 * standalone `scanTextForRules` / `scanMultipleGuides` helpers.
 *
 * Parallels the scheme-side scan result: one entry per rule hit, with offsets
 * into the scanned text.
 */
export interface GuideScanResult {
    /** The guide rule that matched. */
    rule: GuideRule;
    /**
     * The id of the guide the rule belongs to. Rule ids are unique only within
     * a guide, so a selection built from this hit names this guide.
     */
    guideId: string;
    /** Each keyword or matcher label that fired, once each. */
    matchedKeywords: string[];
    /** Every place in the text where the rule fired, in the order found. */
    spans: GuideScanSpan[];
}
