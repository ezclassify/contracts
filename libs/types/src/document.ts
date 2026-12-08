import type {
    Assertion,
    Change,
    CoverageReport,
    Fix,
    RecognitionResult,
    ValidateResult,
    ValidationError,
    Vocabulary,
    Warning,
} from './scheme';
import type { EvaluationResult, GuideDuration } from './guide';
import type {
    ArtifactReference,
    AssertionReference,
    AssertionSupport,
    ContentEvidenceSpan,
    RuleReference,
} from './provenance';

/**
 * Zero-based UTF-8 byte offset carried as a JSON integer.
 *
 * @asType integer
 */
type DocumentByteOffset = number;

/** Analyst determination for a nominated guide finding. */
export type GuideFindingDecision = 'accepted' | 'rejected';

/**
 * Structural verdict derived from authored document markings. Every value
 * describes the text the audit scanned: under a `scan-incomplete` limitation
 * the rest of the document was not scanned.
 *
 * - `pass`: markings are present, every one is valid as written, the whole
 * covers its parts, and nothing the scheme requires is missing.
 * - `inadequate-coverage`: a marking is not valid as written, or the whole
 * does not cover its parts.
 * - `procedural-gap`: the markings are valid, and the document misses a
 * marking or a step.
 * - `mixed`: both of the two above.
 * - `unmarked`: the document carries no markings at all, not even an attempt
 * that does not read. This is the same under every scheme and says nothing
 * about whether the scheme requires markings: `markingRequirements` and
 * `proceduralFlags` report that. What an unmarked document is, and what
 * happens to it, is the caller's decision.
 */
export type DocumentOverallVerdict =
    | 'pass'
    | 'inadequate-coverage'
    | 'procedural-gap'
    | 'mixed'
    | 'unmarked';

/** Explains why an assessment dimension or conclusion is constrained. */
export interface AssessmentLimitation {
    /** Stable machine-readable limitation code. */
    code: string;
    /** Optional operation scope affected by the limitation. */
    scope?: string;
    /** Human-readable explanation safe for the selected response profile. */
    reason: string;
}

/**
 * Stable INVALID_INPUT detail values emitted by document operations.
 *
 * - `unknown-finding`: answered only by the decision route, with status 400,
 *   when the decision names a finding the document does not hold. The audit
 *   route ignores such a determination instead of refusing it.
 * - `invalid-document-date`: the `documentDate` is not a real calendar date.
 * - `invalid-actor`: the `actor` has an `id` or `name` that is empty after
 *   trimming, or that contains a control character or a line break.
 * - `invalid-reason`: a determination's `reason` contains a control character
 *   other than a line break or a tab.
 * - `unknown-held-scope`: a `held` entry names a scope the scheme and the
 *   accepted guidance do not write.
 * - `duplicate-held-scope`: `held` names the same scope twice, or names a
 *   scope the submitted text also carries.
 */
export type DocumentInputErrorDetail =
    | 'empty-document'
    | 'invalid-unicode'
    | 'conflicting-guide-determination'
    | 'conflicting-manual-selection'
    | 'manual-selection-duplicates-finding'
    | 'stale-manual-selection'
    | 'unknown-finding'
    | 'invalid-document-date'
    | 'invalid-actor'
    | 'invalid-reason'
    | 'unknown-held-scope'
    | 'duplicate-held-scope';

/**
 * Controls how much evidence detail a document operation returns.
 *
 * - `summary`: statuses and counts, without the guide evaluation.
 * - `standard`: the default. Each nomination carries its passage and the
 *   passage's text, which is all a caller needs to show a match to a person.
 * - `full`: also the matched text of every evidence span, the text of every
 *   authored part, and the complete guide and scheme breakdowns.
 */
export type DocumentResponseProfile = 'summary' | 'standard' | 'full';

/** Counts the full, unprojected semantic result of a document operation. */
export interface DocumentResponseCounts {
    /** Number of lexical nominations. @asType integer */
    nominations: number;
    /** Number of evidence spans. @asType integer */
    evidenceSpans: number;
    /** Number of evaluated guide units. @asType integer */
    guideUnits: number;
}

/** Describes the explicit projection applied after full evaluation. */
export interface DocumentResponseProjection {
    /** Requested response detail profile. */
    profile: DocumentResponseProfile;
    /** True only when the full profile returned every detail. */
    detailsComplete: boolean;
    /** JSON-pointer paths omitted by the selected profile. */
    omittedFields: string[];
    /** Counts from the full result before projection. */
    counts: DocumentResponseCounts;
}

/** Resolution identity shared by every branch of one Context operation. */
export interface ContextResolution {
    /** Resolved Context identifier. */
    contextId: string;
    /**
     * The version the request named, an alias such as `latest` included, and
     * `latest` when the request named none. `resolvedVersion` is the concrete
     * version that answered. Absent only from a resolution produced in process
     * without a request.
     */
    requestedVersion?: string;
    /** Concrete Context version used by the operation. */
    resolvedVersion: string;
    /** Ordered artifacts participating in the composition. */
    artifacts: ArtifactReference[];
}

/** Concrete Context operation envelope shared by local and remote surfaces. */
export interface ContextOperationResult<T> {
    /** Single resolved composition used throughout the operation. */
    resolution: ContextResolution;
    /** Typed operation result. */
    result: T;
    /** Projection metadata, present only for document operations. */
    responseProjection?: DocumentResponseProjection;
}

/**
 * The person the host identified as applying guidance. The host takes it from
 * its sign-in; it is never typed into the document. The runtime does not
 * verify it: it is the person as the host identified them, and the runtime's
 * own audit entry for a decision also binds the authenticated caller.
 *
 * The runtime refuses an actor whose `id` or `name` is empty after trimming,
 * or contains a control character or a line break, with 400 `INVALID_INPUT`
 * and the detail `invalid-actor`. It sets no limit on their length beyond the
 * deployment's request body limit.
 */
export interface GuideActor {
    /**
     * The identifier the host knows the person by.
     *
     * @minLength 1
     */
    id: string;
    /**
     * The person's name, and position where the host has it, as a marking
     * writes it.
     *
     * @minLength 1
     */
    name: string;
}

/** Records an explicit analyst decision about one lexical nomination. */
export interface GuideFindingDetermination {
    /**
     * The nominated occurrence decided on. Its identifier is the content
     * address of the rule and the passage it was found in. It depends on the
     * rule and the passage's words only, so it stays the same while that
     * passage reads the same, wherever it moves, and a decision carries across
     * revisions of the scheme and the composition. Identical passages of one
     * rule are told apart by their order in the document. It changes, and the
     * finding is asked about again, when the rule itself or the passage's
     * words change. Markings in the passage do not count. The audit ignores a
     * determination naming a finding the document does not hold; the decision
     * route refuses a decision on one with `unknown-finding`.
     */
    findingId: string;
    /** Analyst decision for the nominated occurrence. */
    decision: GuideFindingDecision;
    /**
     * Optional note from the analyst on the decision. It may run to several
     * lines. The runtime refuses a reason that contains a control character
     * other than a line break or a tab, with 400 `INVALID_INPUT` and the detail
     * `invalid-reason`. It sets no limit on its length beyond the deployment's
     * request body limit.
     */
    reason?: string;
    /** Optional provenance for how the decision proposal was drafted. */
    proposalOrigin?: DecisionProposalOrigin;
}

/** Describes how a decision proposal entered the analyst workflow. */
export type DecisionProposalOrigin =
    | 'analyst-authored'
    | 'agent-drafted'
    | 'host-imported';

/** Input for an analyst-selected rule that lexical scanning missed. */
export interface ManualGuideSelectionInput {
    /** Digest of the exact document revision reviewed. */
    documentDigest: string;
    /** Qualified loaded rule selected by the analyst. */
    rule: RuleReference;
    /** Evidence in the submitted document supporting the selection. */
    evidence: ContentEvidenceSpan[];
    /** Analyst-supplied reason for the selection. */
    reason: string;
    /** Optional provenance for how the selection proposal was drafted. */
    proposalOrigin?: DecisionProposalOrigin;
}

/** Validated manual guide fact bound to a document revision. */
export interface ManualGuideSelection extends ManualGuideSelectionInput {
    /** Deterministic selection identity. */
    selectionId: string;
}

/** Set-semantic analyst input supplied to guide evaluation. */
export interface GuideDeterminationInput {
    /** Decisions for lexical nominations. */
    findings: GuideFindingDetermination[];
    /** Qualified rules manually selected by the analyst. */
    manualSelections: ManualGuideSelectionInput[];
}

/**
 * The passage a finding was found in: one or more whole paragraphs holding
 * the evidence. Findings of one rule whose passages overlap are one finding.
 */
export interface DocumentPassage {
    /** Zero-based inclusive UTF-8 byte offset. @asType integer */
    start: DocumentByteOffset;
    /** Zero-based exclusive UTF-8 byte offset. @asType integer */
    end: DocumentByteOffset;
    /** Frozen byte-offset encoding. */
    offsetEncoding: 'utf-8-bytes';
    /** The passage's text, present in the standard and full response profiles. */
    text?: string;
}

/** Evidence-preserving lexical nomination requiring analyst review. */
export interface GuideNomination {
    /**
     * Deterministic identity of this finding: the content address of the rule
     * and the passage it was found in. It depends on the rule and the
     * passage's words only, so it stays the same while that passage reads the
     * same, wherever it moves, and a decision carries across revisions of the
     * scheme and the composition. Identical passages of one rule are told
     * apart by their order in the document. It changes, and the finding is
     * asked about again, when the rule itself or the passage's words change.
     * Markings in the passage do not count.
     */
    findingId: string;
    /**
     * Nomination source; lexical evidence is never authoritative itself.
     *
     * Always `lexical`, and fixed for this major version. A nomination is by
     * definition a rule's evidence matched in the document text, and the
     * counts, determinations and advisory results that refer to nominations
     * all mean lexical ones. A proposal from any other source (an analyst, an
     * agent, a host) reaches the analyst as a manual selection with its own
     * `proposalOrigin`. A new nomination source would change what this list
     * means, so it would arrive as a new field, not as a new value here.
     */
    origin: 'lexical';
    /** Qualified rule nominated by the evidence. */
    rule: RuleReference;
    /** The rule's name. */
    ruleName: string;
    /** The rule's reference in its guide, such as an item number. */
    reference?: string;
    /** The rule's text, as written. */
    description?: string;
    /** The rule's remarks, as written. */
    rationale?: string;
    /** How long the rule's outcome lasts, as the guide states it. */
    duration?: GuideDuration;
    /** The passage the evidence was found in: what the author is asked about. */
    passage: DocumentPassage;
    /** Evidence occurrences supporting the nomination. */
    evidence: ContentEvidenceSpan[];
    /** Assertions the rule would propose if accepted. */
    proposedAssertions: AssertionReference[];
    /**
     * What the rule's outcome reads as in the scheme, for display. A rule that
     * states a marking shows it as stated. Facts the rule names are written as
     * a marking's own text is, as `GuideCompiledResult.rendered` describes.
     */
    proposedRendered: string;
    /**
     * The scope id of the unit its answer writes to: the part or unmarked span
     * that holds all of its evidence, else `document`. A nomination whose
     * evidence spans more than one unit belongs to `document`.
     */
    scopeId: string;
    /**
     * Whether the authored marking of its unit already meets what its rule
     * requires, decided by the marking alone: it reads in full without errors
     * and its own text states the rule's outcome, value for value and, in a
     * category that rolls up by intersection or a pipeline, no more than it;
     * its whole meets the rule the same way; and no computed rule depends on
     * the rule. With no decision, accepting a covered finding would write no
     * marking anywhere in the document: its write set holds edits for record
     * surfaces only, which add the rule's basis and duration to the record. A
     * finding whose acceptance would change any marking is not covered.
     */
    covered: boolean;
}

/** Full guide and scheme breakdown retained by the full response profile. */
export interface GuideCompiledDetail {
    /** Complete guide evaluation breakdown. */
    evaluation: EvaluationResult;
    /**
     * What validate answers for the compiled assertions: the facts settled,
     * whether they stand, and why not. A compiled marking is checked, not
     * corrected, so it carries no fix paths.
     */
    process: ValidateResult;
}

/** One surface of a marking other than its default, with the facts it holds. */
export interface RenderedSurface {
    /** The scope id of the surface. */
    scopeId: string;
    /** The surface's display label. */
    label: string;
    /** The surface rendered in its default view. */
    rendered: string;
    /** The facts this surface writes, in print order. */
    assertions: Assertion[];
    /**
     * Whether the surface stands once settled: no entry of `errors` is an
     * error, as `ValidateResult.valid` defines it. A surface that writes a
     * category the scheme's `provenance.duration` records into is not valid
     * while a duration limitation of the audit stands.
     */
    valid: boolean;
    /**
     * The errors about what the surface writes, chosen as
     * `GuideCompiledResult.errors` describes, and, for each duration
     * limitation that stands against a category it writes, an error with
     * `constraintId` `_provenance.duration-not-recorded` whose message is the
     * limitation's reason.
     */
    errors: ValidationError[];
}

/** One basis a marking rests on, and the rule that supplied it. */
export interface GuideBasis {
    /**
     * The rule as a marking cites it: the guide's citation, then its word for
     * a rule and the rule's reference when the rule has one.
     */
    citation: string;
    /** The rule the basis came from. */
    rule: RuleReference;
    /**
     * The scope ids of the entries of `surfaces` that write the fact recording
     * this basis. Empty when no surface states it.
     */
    statedOn: string[];
}

/** A computed rule a compilation activated, and the rules that activated it. */
export interface GuideComputedRule {
    /** The computed rule. */
    rule: RuleReference;
    /** The decided rules whose conditions activated it. */
    activatedBy: RuleReference[];
}

/** Deterministic guide compilation for one authority basis and unit. */
export interface GuideCompiledResult {
    /**
     * Effective compiled assertions, listed in print order as a validate
     * result's are.
     */
    assertions: Assertion[];
    /**
     * The marking's own text: the facts its own output writes. For a scheme
     * that declares `render.surfaces`, the own output is the default scope's
     * surface in the view the marking's role takes there, which writes the
     * facts of that scope its formats bind. For a scheme that declares one
     * format for every marking, it is that format, which writes every category
     * it binds, whatever the category's scope. A view's case writes only where
     * it holds for the marking's facts. Facts another declared output writes
     * are in `surfaces`; a fact the guidance or the record states that no
     * declared output writes is reported as the limitation `fact-not-written`.
     * Empty when the own output writes none of the marking's facts.
     */
    rendered: string;
    /**
     * Whether the marking's own text stands: no entry of `errors` is an
     * error, as `ValidateResult.valid` defines it. Each entry of `surfaces`
     * carries its own, so a host can write an output that stands while
     * another does not. `detail.process` judges every fact and keeps every
     * error.
     */
    valid: boolean;
    /**
     * The errors about what the marking's own output writes: an error whose
     * category is one it writes, that names a concept of such a category, or
     * that breaks a scheme rule whose condition or action names such a
     * category, and an error that names no category and no concept. An error
     * that no entry of `surfaces` reports is reported here too, so every
     * error of the judgment stands against some output.
     */
    errors: ValidationError[];
    /** Non-fatal scheme-processing warnings. */
    warnings: Warning[];
    /**
     * Each other scope whose output writes a fact of the marking, such as a
     * record of authority, written and judged as that scope, in scheme order.
     * For a scheme that declares `render.surfaces`, a scope's output is its
     * surface in its default view. For a scheme that declares one format for
     * every marking, it is the first other format whose surfaces name the
     * scope and leave out the default scope. A category default the scheme
     * fills there counts, as the scheme's own rendering writes it.
     */
    surfaces: RenderedSurface[];
    /**
     * Each accepted rule the marking rests on, one entry for each rule,
     * ordered by guide id and version and then by the rule's place in its
     * guide. Empty when the scheme records no basis. What the marking itself
     * records is the scheme's: see `SchemeProvenanceBasisDoc`.
     */
    basis: GuideBasis[];
    /** Direct rules contributing to the result. */
    directRules: RuleReference[];
    /**
     * The computed rules the decided rules activated, and which ones
     * activated each.
     */
    computedRules: GuideComputedRule[];
    /** Rules replaced by active overrides. */
    overriddenRules: RuleReference[];
    /** References into the evaluation support catalog. */
    supportIds: string[];
    /** Complete evaluation and process breakdown for the full profile. */
    detail?: GuideCompiledDetail;
}

/** Declares a document range to evaluate as one guide scope. */
export interface GuideEvaluationUnitInput {
    /** Opaque stable scope identifier. */
    scopeId: string;
    /** Zero-based inclusive UTF-8 byte offset. @asType integer */
    start: DocumentByteOffset;
    /** Zero-based exclusive UTF-8 byte offset. @asType integer */
    end: DocumentByteOffset;
    /** Frozen byte-offset encoding. */
    offsetEncoding: 'utf-8-bytes';
}

/** Range masked from lexical evaluation while preserving original offsets. */
export interface GuideContentExclusion {
    /** Zero-based inclusive UTF-8 byte offset. @asType integer */
    start: DocumentByteOffset;
    /** Zero-based exclusive UTF-8 byte offset. @asType integer */
    end: DocumentByteOffset;
    /** Frozen byte-offset encoding. */
    offsetEncoding: 'utf-8-bytes';
}

/**
 * A range of the submitted text in UTF-8 byte offsets. `start` equal to `end`
 * is an insert point.
 */
export interface DocumentByteRange {
    /** Zero-based inclusive UTF-8 byte offset. @asType integer */
    start: DocumentByteOffset;
    /** Zero-based exclusive UTF-8 byte offset. @asType integer */
    end: DocumentByteOffset;
}

/**
 * One replacement a host makes in the submitted text so the document states
 * what the accepted guidance requires. An edit touches only its own scope: two
 * marks on one line are two scopes, and the edit for one never rewrites the
 * other.
 */
export interface GuideEdit {
    /** The scope id of the unit or surface this edit writes. */
    scopeId: string;
    /**
     * The byte range of the submitted text this edit replaces: the mark for a
     * marked part, an insert point for unmarked text, one range for each
     * occurrence of the whole, or an authored record block. `start` equal to
     * `end` inserts. Null only for a scope the host submitted in `held`; the host
     * then writes `text` to the place it holds that scope.
     */
    target: DocumentByteRange | null;
    /**
     * What the host holds for this scope now. With a `target`, the submitted
     * text at that range, empty for an insert. With a null `target`, the text
     * of the `held` entry for this scope, which may be empty. A host applies
     * the edit only while it still holds this text for the scope; when it does
     * not, the assessment is stale and nothing is written until the host asks
     * again.
     */
    replaces: string;
    /**
     * The complete replacement, exactly as it is to stand: the scope written as
     * the scheme writes it in its role, including whatever the scheme's layout
     * puts around a part mark. A host writes it as it is and never adds,
     * removes or rearranges anything in it.
     */
    text: string;
    /**
     * The facts `text` states, as the runtime read it back. A host that holds
     * the scope as fields of its own fills them from these and never reads
     * them out of `text`.
     */
    assertions: Assertion[];
}

/**
 * A scope the accepted guidance could not be written to safely, and why. A
 * scope the set must write that is neither in the submitted text nor held is
 * refused, because the document has no place for it.
 * When writing a scope would drop or narrow what the author wrote there because
 * of another thing the author wrote, and not because of accepted guidance, the
 * scope is refused and its reason names both statements.
 */
export interface GuideWriteRefusal {
    /** The scope id of the unit or surface that could not be written safely. */
    scopeId: string;
    /** Why the scope could not be written. */
    errors: ValidationError[];
}

/**
 * What a host writes to make the document state what the accepted guidance
 * requires. The set is checked as a whole on the document the edits produce:
 * every part mark reads in full and is valid beside the whole that will stand,
 * the whole holds what the accepted guidance asks of it, as described below,
 * every scope holds the accepted guidance's minimum, the record surfaces the
 * guidance requires are present and valid, and nothing the author wrote is
 * lost. The only loss allowed is a list in a category that rolls up by
 * intersection, narrowed to a non-empty subset by accepted guidance.
 *
 * What the accepted guidance asks of the document's whole is what guidance
 * matched on the document itself requires, by severity, and that the whole
 * covers, under the scheme's rollup, every part the guidance writes as it will
 * stand together with the parts the author wrote; it never asks the whole to
 * be brought into line with parts it does not change. A more severe ranked
 * value stands in for a less severe one only where the category holds a single
 * value or rolls up by max or min; in a list both stay.
 *
 * When the wholes the document carries do not all read to the same facts, the
 * runtime never brings them into line: if the accepted guidance needs the
 * whole written, the document scope is refused naming each whole; otherwise
 * nothing is written to the whole, and the audit reports the procedural flag
 * `whole-markings-inconsistent`.
 *
 * A scope the set must write that is neither in the submitted text nor held
 * makes the set not writable, because the document has no place for it.
 *
 * The set never lowers a marking. An accepted finding that cannot write a
 * lower marking leaves what the author wrote in place, and a host that
 * withdraws what it wrote restores its own text, never the author's.
 */
export interface GuideWriteSet {
    /**
     * Whether every edit is safe to apply together. True: apply every edit.
     * False: apply none, because one scope could not be written safely, and
     * show `refused`.
     */
    writable: boolean;
    /** The edits to apply. Empty when nothing needs writing, and always empty when not writable. */
    edits: GuideEdit[];
    /** The scopes that could not be written, with the reason for each. Empty when writable. */
    refused: GuideWriteRefusal[];
}

/** Determined and projected compilation for one document unit. */
export interface GuideUnitEvaluation extends GuideEvaluationUnitInput {
    /** Compilation over accepted findings and manual selections. */
    determined: GuideCompiledResult | null;
    /** Advisory compilation additionally assuming unresolved nominations. */
    projected: GuideCompiledResult | null;
}

/** Complete evidence and compilation result for document guide evaluation. */
export interface GuideContentEvaluation {
    /** Digest of the exact evaluated document bytes. */
    documentDigest: string;
    /** Canonically ordered lexical nominations. */
    nominations: GuideNomination[];
    /**
     * The analyst decisions applied. One naming a finding the document no
     * longer holds is not listed, so a host prunes by comparing.
     */
    determinations: GuideFindingDetermination[];
    /** Validated qualified manual selections. */
    manualSelections: ManualGuideSelection[];
    /**
     * Nomination IDs the author still has to answer: those with no decision
     * whose unit's marking does not already cover them. A covered nomination
     * without a decision is in none of the accepted, rejected and unresolved
     * lists.
     */
    unresolvedFindingIds: string[];
    /** Accepted nomination IDs. */
    acceptedFindingIds: string[];
    /** Rejected nomination IDs. */
    rejectedFindingIds: string[];
    /** De-duplicated assertion support graph. */
    supportCatalog: AssertionSupport[];
    /** Compilation results for the document and authored parts. */
    units: GuideUnitEvaluation[];
    /** Guide-dimension limitations. */
    limitations: AssessmentLimitation[];
}

/**
 * Closed status of the analyst-determined guide compilation dimension.
 * `determined-sufficient` means only that what was accepted is written; a
 * missing, empty or short whole is reported by the audit's own verdict and
 * flags. Nothing is left to write. A required fact that
 * no output writes is named by the `fact-not-written` limitation.
 */
export type GuideCompilationStatus =
    | 'not-evaluated'
    | 'no-findings'
    | 'pending-determination'
    | 'determined-sufficient'
    | 'determined-insufficient';

/**
 * Coverage of one unit against determined and projected requirements. Each
 * report compares the authored marking with the facts the compiled marking's
 * own output writes, as `GuideCompiledResult.rendered` describes, and its
 * `rendered` is that compiled marking's own text. A category default the
 * scheme fills is no part of what the compiled marking requires. With no
 * authored marking, every other such fact is missing, whether or not the
 * compiled marking stands on its own, and the unit is covered only when there
 * are none. Either way `missingLabels` are spelled as the output writes them,
 * and each fact in `missing` carries the source the compiled marking gives it:
 * `guide` for what the guidance states.
 */
export interface GuideScopeCoverage {
    /** Unit scope identifier. */
    scopeId: string;
    /** Coverage against currently accepted/manual facts. */
    determinedCoverage: CoverageReport | null;
    /** Advisory coverage assuming unresolved nominations are accepted. */
    projectedCoverage: CoverageReport | null;
}

/** A guide the audit searched, as a person cites it. */
export interface GuideSummary extends ArtifactReference {
    /** The guide's name. */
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
    /** Whom to ask about the guide. Shown only: nothing is ever sent to it. */
    contact?: string;
    /** The guide's display words, such as what it calls a rule. */
    vocabulary?: Vocabulary;
}

/** Guide dimension of a document audit. */
export interface DocumentGuideAssessment {
    /**
     * Conservative status of the determined compilation:
     * `determined-insufficient` when any unit, whole or part, is not covered.
     */
    status: GuideCompilationStatus;
    /** Every guide the audit searched, in the order the Context holds them. */
    guides: GuideSummary[];
    /** Number of lexical nominations. @asType integer */
    nominationCount: number;
    /**
     * Number of nominations the author still has to answer, as
     * `GuideContentEvaluation.unresolvedFindingIds` defines them. @asType integer
     */
    unresolvedCount: number;
    /** Number of accepted nominations. @asType integer */
    acceptedCount: number;
    /** Number of rejected nominations. @asType integer */
    rejectedCount: number;
    /** Number of evidence spans. @asType integer */
    evidenceSpanCount: number;
    /** Evidence and unit detail, omitted by the summary profile. */
    evaluation?: GuideContentEvaluation;
    /** Determined/projected coverage for each evaluation unit. */
    unitCoverage: GuideScopeCoverage[];
    /** Whole-document requirement from accepted/manual facts. */
    determinedRequiredWhole: GuideCompiledResult | null;
    /** Advisory whole-document requirement including unresolved facts. */
    projectedRequiredWhole: GuideCompiledResult | null;
    /**
     * Authored whole coverage of the determined requirement, compared on the
     * facts its own output writes, as `GuideScopeCoverage` describes. Null when
     * there is no determined requirement.
     */
    determinedWholeCoverage: CoverageReport | null;
    /**
     * Authored whole coverage of the projected requirement, compared as
     * `determinedWholeCoverage` is.
     */
    projectedWholeCoverage: CoverageReport | null;
    /**
     * What a host writes to make the document state what the accepted guidance
     * requires. Null when no finding is accepted.
     */
    writes: GuideWriteSet | null;
}

/**
 * How an audit judged one authored marking, whole or part.
 *
 * `valid` and `inputWasValid` mean exactly what `ValidateResult` defines them
 * to mean. An audit asks whether the marking was right as the author wrote it,
 * and that is `inputWasValid`; `valid` says whether it stands once the engine
 * has settled it, as it does everywhere else.
 *
 * It carries the marking's facts and how far recognition got with it, so a
 * caller that rolls markings up, checks access or offers a correction works
 * from the audit instead of reading each marking a second time.
 */
export interface MarkingValidation {
    /**
     * The facts the marking states, settled and listed in print order as a
     * validate result's `assertions` are, in the role the marking has in this
     * document.
     */
    assertions: Assertion[];
    /** What recognition made of the marking, as `ValidateResult.recognition`. */
    recognition: RecognitionResult;
    /** Whether the marking stands once settled, as `ValidateResult.valid`. */
    valid: boolean;
    /**
     * Whether the marking needed no change as written, as
     * `ValidateResult.inputWasValid`.
     */
    inputWasValid: boolean;
    /** What the scheme's rules find wrong with the settled marking. */
    errors: ValidationError[];
    /**
     * The ways to make the marking valid, each a whole marking the engine has
     * read back and found valid, as `ProcessResult.proposedFixes`. An audit
     * offers them because its caller is usually the author about to fix the
     * document.
     */
    proposedFixes: Fix[];
    /**
     * Every change the engine made while settling the marking, as
     * `ValidateResult.appliedFixes`. Empty when it made none, so a false
     * `inputWasValid` is always explained here or in `errors`.
     */
    appliedFixes: Change[];
    /**
     * The settled marking, written as validate writes it when the request
     * names no output: in the scheme's default format, or for a scheme that
     * declares `render.surfaces`, in the defaults for the role the marking has
     * in this document that the rule `RenderConfigDoc.surfaces` states for an
     * unnamed output selects.
     */
    rendered: string;
}

/**
 * A document range not governed by an authored marking: the text one part
 * marking would govern, so a host writes one mark per span.
 */
export interface DocumentUnmarkedSpan {
    /**
     * `unmarked-` followed by the span's one-based position among the unmarked
     * spans. Guide results for the span carry the same id.
     */
    scopeId: string;
    /** Zero-based inclusive offset in the accepted document. @asType integer */
    start: DocumentByteOffset;
    /** Zero-based exclusive offset in the accepted document. @asType integer */
    end: DocumentByteOffset;
    /** Frozen byte-offset encoding. */
    offsetEncoding: 'utf-8-bytes';
    /** Authored text, omitted outside the full response profile. */
    text?: string;
}

/** One authored document-wide marking occurrence. */
export interface DocumentWholeOccurrence {
    /** The whole marking as the document writes it. */
    marking: string;
    /** Zero-based inclusive UTF-8 byte offset. @asType integer */
    start: DocumentByteOffset;
    /** Zero-based exclusive UTF-8 byte offset. @asType integer */
    end: DocumentByteOffset;
    /** Frozen byte-offset encoding. */
    offsetEncoding: 'utf-8-bytes';
}

/**
 * One authored part marking, the region it governs, and how it was judged,
 * facts included.
 */
export interface DocumentPartAssessment {
    /** The part marking as the document writes it. */
    marking: string;
    /**
     * The text the part marking governs. Omitted outside the full response
     * profile.
     */
    text?: string;
    /** Zero-based inclusive UTF-8 byte offset. @asType integer */
    start: DocumentByteOffset;
    /** Zero-based exclusive UTF-8 byte offset. @asType integer */
    end: DocumentByteOffset;
    /** Frozen byte-offset encoding. */
    offsetEncoding: 'utf-8-bytes';
    /**
     * The scope id the part is evaluated under, `part-` followed by its
     * one-based position in the document. Guide results for the part carry the
     * same id.
     */
    scopeId: string;
    /** How the part marking was judged, with the facts it states. */
    validation: MarkingValidation;
}

/**
 * Marking requirements evaluated for this document from the scheme's
 * whole.required and part.required. A whole is required only when its block
 * says so; part is false under a scheme with no parts.
 */
export interface DocumentMarkingRequirements {
    /** Whether an authored document-wide marking is required. */
    whole: boolean;
    /** Whether authored part markings are required for document text. */
    part: boolean;
}

/** Authored structural and analyst-determined guide audit of one document. */
export interface DocumentAuditReport {
    /** Evaluated canonical marking requirements, independent of discovered evidence. */
    markingRequirements: DocumentMarkingRequirements;
    /** First authored document-wide marking, or null when absent. */
    whole: string | null;
    /** Every authored document-wide marking occurrence. */
    wholes: DocumentWholeOccurrence[];
    /**
     * How the first authored whole was judged, as a whole that must cover the
     * authored parts that read as markings, with the facts it states. Null
     * when the document has no authored whole.
     */
    wholeValidation: MarkingValidation | null;
    /** Authored part markings and their governed regions. */
    parts: DocumentPartAssessment[];
    /** Authored whole coverage of authored parts. */
    wholeCoversParts: CoverageReport | null;
    /** Text no part marking governs. Empty under a scheme with no parts. */
    unmarkedSpans: DocumentUnmarkedSpan[];
    /** Stable authored-procedure findings. */
    proceduralFlags: string[];
    /** Verdict derived only from authored structural dimensions. */
    overallVerdict: DocumentOverallVerdict;
    /** Scheme-provided display vocabulary. */
    vocabulary: Vocabulary | null;
    /** SHA-256 digest of the exact accepted UTF-8 document bytes. */
    documentDigest: string;
    /** Guide compilation dimension, or null when no guide applies. */
    guideAssessment: DocumentGuideAssessment | null;
    /**
     * Document-level assessment limitations. With scope `guide`, a code is one
     * of:
     *
     * - `duration-not-resolved`: a rule states a duration in years and there is
     *   no `documentDate`, counting it passes the last year a date can name,
     *   or the scheme's provenance names no concept for that kind of
     *   duration.
     * - `duration-not-combined`: a rule that applies states no duration and
     *   its outcome states no end, its outcome states an end other than its
     *   duration, or it states a duration and its own outcome does not meet
     *   the scheme's provenance `when` though the marking does.
     * - `basis-not-combined`: rules of more than one guide, and no concept for
     *   several.
     * - `fact-not-written`: the guidance or the record states a fact in a
     *   category that no output the scheme declares writes, so no text shows
     *   it. A fact the scheme infers, repairs or fills by default is not
     *   reported. The reason names the category.
     *
     * Each rule's duration is a fact of its own outcome, and the scheme's
     * rollup combines the outcomes. Where the rollup cannot tell ends apart
     * it keeps every one, and the scheme's own checks judge the surface that
     * writes them. A duration limitation makes the surface that writes the
     * duration not valid, so no valid surface carries an end that could not
     * be worked out.
     */
    limitations: AssessmentLimitation[];
}

/** A scope the host holds outside the submitted text, such as a field of its own. */
export interface DocumentHeldScope {
    /** Which scope it is: the document scope for the whole, or a surface's scope id. */
    scopeId: string;
    /** What it holds now, empty when it holds nothing. */
    text: string;
}

/** Input shared by local and remote document audit operations. */
export interface DocumentAssessmentInput {
    /** Exact plain-text document to assess. */
    text: string;
    /** Explicit analyst decisions for this document. */
    guideDeterminations?: GuideDeterminationInput;
    /**
     * Scopes the host holds outside `text`. `held` carries only the whole
     * (the document scope) and the record surfaces the scheme declares, such
     * as a banner field or a record of authority kept as fields. The runtime
     * reads each held scope exactly as it would in the text and includes it in
     * the audit, so an edit for it has a null `target` and `replaces` equal to
     * this entry's `text`. A scope the submitted text also carries must not be
     * held. A scope id the scheme and the accepted guidance do not write is
     * refused with 400 `INVALID_INPUT` and the detail `unknown-held-scope`;
     * giving a scope both ways, or naming one twice, with the detail
     * `duplicate-held-scope`.
     */
    held?: DocumentHeldScope[];
    /** Requested response detail profile; defaults to standard. */
    responseProfile?: DocumentResponseProfile;
    /**
     * The document's date, a real calendar date as YYYY-MM-DD, which a
     * duration in years counts from. Absent, such a duration is not resolved
     * and the audit reports the limitation `duration-not-resolved`. A date
     * that is not a real calendar date is refused with 400 `INVALID_INPUT` and
     * the detail `invalid-document-date`.
     *
     * @pattern ^\d{4}-\d{2}-\d{2}$
     */
    documentDate?: string;
    /** The person applying guidance. Absent, no marking names them. */
    actor?: GuideActor;
}

/**
 * Input for recording one decision on a guide finding. It carries what an
 * audit takes, so the decision is applied to the same document, and names the
 * person deciding.
 */
export interface DocumentDecisionInput extends DocumentAssessmentInput {
    /** The person deciding, as the host identified them. */
    actor: GuideActor;
    /** The determination. It replaces any determination on the same finding. */
    determination: GuideFindingDetermination;
}

/** The whole marking a decision led to. */
export interface GuideDecisionResult {
    /** The marking's own text, as `GuideCompiledResult.rendered` defines it. */
    rendered: string;
    /** The facts the marking states. */
    assertions: AssertionReference[];
    /** The marking's other surfaces that hold facts, as `GuideCompiledResult.surfaces` defines them. */
    surfaces: RenderedSurface[];
    /** Each basis the marking rests on. */
    basis: GuideBasis[];
}

/** What a decision on a guide finding was, as the runtime keeps it. */
export interface GuideDecisionRecord {
    /**
     * Digest of the decision and what it was decided about: `findingId`,
     * `decision`, `proposalOrigin`, `guide`, `rule`, `ruleName`, `reference`,
     * `passageText`, `passageTruncated`, `evidence`, `documentDate` and
     * `documentDigest`. It does not cover the time, the person, the person's
     * `reason` or the `result`.
     *
     * It is not unique per record. The same decision confirmed again, or by
     * another person, has the same digest. A record is told apart by who
     * decided and when.
     */
    decisionDigest: string;
    /** When the runtime answered, as an ISO 8601 timestamp. */
    decidedAt: string;
    /**
     * The person who decided, as the host identified them. The runtime does
     * not verify it; its own audit entry for the decision also binds the
     * authenticated caller.
     */
    actor: GuideActor;
    /** The finding decided on. */
    findingId: string;
    /** The decision. */
    decision: GuideFindingDecision;
    /** The analyst's note, when one was given. */
    reason?: string;
    /** How the decision proposal was drafted, when the host said. */
    proposalOrigin?: DecisionProposalOrigin;
    /** The guide the rule belongs to. */
    guide: GuideSummary;
    /** The rule decided on. */
    rule: RuleReference;
    /** The rule's name. */
    ruleName: string;
    /** The rule's reference in its guide, such as an item number. */
    reference?: string;
    /**
     * The passage the finding was found in, cut on a character boundary at
     * 8 KiB: 8192 bytes of UTF-8.
     */
    passageText: string;
    /** True when `passageText` was cut. */
    passageTruncated: boolean;
    /** The evidence the rule matched, with the matched text. */
    evidence: ContentEvidenceSpan[];
    /**
     * The document's date, when the request gave one: a real calendar date,
     * as YYYY-MM-DD.
     *
     * @pattern ^\d{4}-\d{2}-\d{2}$
     */
    documentDate?: string;
    /** SHA-256 digest of the exact accepted UTF-8 document bytes. */
    documentDigest: string;
    /**
     * The whole marking the decision led to. Null when nothing was decided
     * into one.
     */
    result: GuideDecisionResult | null;
}

/** The outcome of recording a decision on a guide finding. */
export interface DocumentDecisionResult {
    /**
     * True only when the runtime's audit log wrote and synced the record. An
     * in-process engine and a runtime with no audit log answer false.
     */
    recorded: boolean;
    /**
     * The record, always in full whatever the response profile. When
     * `recorded` is false it is what the runtime would keep.
     */
    record: GuideDecisionRecord;
    /** The audit with the decision applied. */
    report: DocumentAuditReport;
}

/** Resolved Context envelope returned by document audit operations. */
export type ContextDocumentAuditResult =
    ContextOperationResult<DocumentAuditReport>;

/** Resolved Context envelope returned by the document decision operation. */
export type ContextDocumentDecisionResult =
    ContextOperationResult<DocumentDecisionResult>;
