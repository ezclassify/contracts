import type { AggregateExplanation, ConceptColor, Vocabulary } from './scheme';
import type {
    ArtifactReference,
    AssertionReference,
    RuleReference,
    TextSpan,
} from './provenance';

/** A pattern match in the exact text supplied to the matcher. */
export interface MatchSpan {
    /** Half-open range in UTF-8 bytes of that text. */
    span: TextSpan;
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
     * Find all occurrences in the supplied text.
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
    /** Label to show for a scan match. Omit to report the span alone. */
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
    /** Label to show for a scan match. Omit to report the span alone. */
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
    /** Label to show for a scan match. Omit to report the span alone. */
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
    /** Label to show for a scan match. Omit to report the span alone. */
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
    /** Label to show for a scan match. Omit to report the span alone. */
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
    /** Label to show for a scan match. Omit to report the span alone. */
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
    /** Label to show for a scan match. Omit to report the span alone. */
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

/** The marking or resolved facts a guide rule contributes when active. */
export interface GuideRuleOutcome {
    /** Marking text supplied by the rule, when the rule states text. */
    rendered?: string;
    /** Display color of the marking when the target scheme supplies one. */
    displayColor?: ConceptColor;
    /** Direct facts with their categories resolved in the target scheme. */
    concepts?: AssertionReference[];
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
export interface GuideRule extends RuleReference {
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
    /** Qualified rules whose outcomes this rule replaces when active. */
    overrides?: RuleReference[];
}

/**
 * A guide rule as the engine holds it after loading, with the keywords and
 * matchers that find it in text and the condition that activates a computed
 * rule.
 *
 * @internal
 */
export interface LoadedGuideRule
    extends Omit<GuideRule, keyof RuleReference | 'overrides'> {
    /** Local rule identifier within the guide. */
    id: string;
    /** Local rule identifiers whose outcomes this entry replaces. */
    overrides?: string[];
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
 * combined by the engine into a marking per target scheme via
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
 * The rules a caller selected within one guide. A guide may appear once
 * in a request. An empty list explicitly evaluates that guide with no
 * selected rules. The same rule id in another guide names a different rule.
 */
export interface GuideSelection {
    /** The guide to evaluate in this Context. */
    guideId: string;
    /** Selected rule ids local to this guide. */
    ruleIds: string[];
}

/** Marking contributed by all active guide rules targeting one scheme. */
export interface GuideTargetResult {
    /** The exact scheme that combined the contributions. */
    scheme: ArtifactReference;
    /** The marking rendered by this scheme. */
    rendered: string;
    /** Resolved color when the scheme supplies one. */
    displayColor?: ConceptColor;
}

/** Evaluation of the caller's selections across the named guides. */
export interface EvaluationResult {
    /**
     * Explanations of the combined marking within each target scheme. A
     * compiled result carries its explanations directly.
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
    /** Markings contributed by the rules that survived overrides. */
    effectiveMarkings: string[];
    /**
     * One result per target scheme with contributions, in the order each
     * scheme first contributes. Empty when no rule contributed a marking.
     */
    targets: GuideTargetResult[];
    /**
     * One entry per evaluated rule: for each guide, its selected rules, then its
     * computed rules.
     */
    breakdown: GuideBreakdownEntry[];
    /** Entries in `breakdown` that contributed to a target marking. */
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

/** One match in the exact document text supplied to a guide scan. */
export interface GuideScanSpan {
    /** Half-open range in UTF-8 bytes of the scanned text. */
    span: TextSpan;
    /**
     * Matched keyword or author-supplied label. Omitted for a match with
     * no display label. The span itself identifies the matching source text.
     */
    label?: string;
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
     * The guide to name in a selection built from this hit. A rule may
     * originate in a layer, so the guide id can differ from `rule.artifact.id`.
     */
    guideId: string;
    /** Matched keywords and author-supplied labels, once each, in first-match order. */
    matchedKeywords: string[];
    /** Every place in the text where the rule fired, in the order found. */
    spans: GuideScanSpan[];
}
