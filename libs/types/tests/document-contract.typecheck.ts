import { expectTypeOf } from 'vitest';
import type {
    AccessDecision,
    AccessRequirementsDescription,
    AccessRuleDescription,
    AccessRuleResult,
    AggregateExplanation,
    ArtifactReference,
    Assertion,
    AssertionReference,
    AssertionSupport,
    AssessmentLimitation,
    Change,
    CheckCoverageResult,
    ConceptColor,
    ConceptModernization,
    ContentEvidenceSpan,
    ContextDocumentAuditResult,
    ContextDocumentDecisionResult,
    ContextOperationResult,
    ContextResolution,
    DecisionProposalOrigin,
    DisplayedAssertion,
    DocumentAssessmentInput,
    DocumentAuditReport,
    DocumentDecisionInput,
    DocumentDecisionResult,
    DocumentGuideAssessment,
    DocumentPassage,
    DocumentResponseCounts,
    DocumentResponseProfile,
    DocumentResponseProjection,
    DocumentUnmarkedSpan,
    EvaluationResult,
    Fix,
    GuideActor,
    GuideBasis,
    GuideBreakdownEntry,
    GuideCompilationStatus,
    GuideCompiledDetail,
    GuideCompiledResult,
    GuideComputedRule,
    GuideContentEvaluation,
    GuideDecisionRecord,
    GuideDecisionResult,
    GuideDeterminationInput,
    GuideDuration,
    GuideEvaluationUnitInput,
    GuideFactReference,
    GuideFindingDetermination,
    GuideNomination,
    GuideRule,
    GuideRuleOutcome,
    GuideScanResult,
    GuideScanSpan,
    GuideSearchResult,
    GuideSelection,
    GuideSummary,
    GuideTargetResult,
    GuideUnitCoverage,
    GuideUnitEvaluation,
    ManualGuideSelection,
    ManualGuideSelectionInput,
    MarkingValidation,
    RecognitionResult,
    RenderedSurface,
    RuleReference,
    TextSpan,
    ValidateResult,
    ValidationError,
    Vocabulary,
    Warning,
} from '../src/index';

expectTypeOf<ArtifactReference>().toEqualTypeOf<{
    kind: 'scheme' | 'layer' | 'guide' | 'access' | 'crosswalk' | 'context';
    id: string;
    version: string;
    digest?: string;
}>();
expectTypeOf<RuleReference>().toEqualTypeOf<{
    artifact: ArtifactReference;
    ruleId: string;
    ruleDigest: string;
}>();
expectTypeOf<AssertionReference>().toEqualTypeOf<{
    categoryId: string;
    conceptId: string;
    value?: string;
}>();
expectTypeOf<ContentEvidenceSpan>().toEqualTypeOf<{
    start: number;
    end: number;
    offsetEncoding: 'utf-8-bytes';
    rule: RuleReference;
    matched?: string;
}>();
expectTypeOf<GuideFactReference>().toEqualTypeOf<{
    kind: 'accepted-finding' | 'manual-selection' | 'projected-finding';
    factId: string;
}>();
expectTypeOf<AssertionSupport>().toEqualTypeOf<{
    supportId: string;
    assertion: AssertionReference;
    rules: RuleReference[];
    evidence: ContentEvidenceSpan[];
    factReferences: GuideFactReference[];
}>();

expectTypeOf<AssessmentLimitation>().toEqualTypeOf<{
    code: string;
    scope?: string;
    reason: string;
}>();
expectTypeOf<DocumentResponseProfile>().toEqualTypeOf<
    'summary' | 'standard' | 'full'
>();
expectTypeOf<DocumentResponseCounts>().toEqualTypeOf<{
    nominations: number;
    evidenceSpans: number;
    guideUnits: number;
}>();
expectTypeOf<DocumentResponseProjection>().toEqualTypeOf<{
    profile: DocumentResponseProfile;
    detailsComplete: boolean;
    omittedFields: string[];
    counts: DocumentResponseCounts;
}>();
expectTypeOf<ContextResolution>().toEqualTypeOf<{
    contextId: string;
    requestedVersion?: string;
    resolvedVersion: string;
    artifacts: ArtifactReference[];
}>();
expectTypeOf<ContextOperationResult<string>>().toEqualTypeOf<{
    resolution: ContextResolution;
    result: string;
}>();
expectTypeOf<ContextDocumentAuditResult>().toEqualTypeOf<{
    resolution: ContextResolution;
    result: DocumentAuditReport;
    responseProjection: DocumentResponseProjection;
}>();
expectTypeOf<ContextDocumentDecisionResult>().toEqualTypeOf<{
    resolution: ContextResolution;
    result: DocumentDecisionResult;
    responseProjection: DocumentResponseProjection;
}>();

expectTypeOf<DecisionProposalOrigin>().toEqualTypeOf<
    'analyst-authored' | 'agent-drafted' | 'host-imported'
>();
expectTypeOf<GuideFindingDetermination>().toEqualTypeOf<{
    findingId: string;
    decision: 'accepted' | 'rejected';
    reason?: string;
    proposalOrigin?: DecisionProposalOrigin;
}>();
expectTypeOf<GuideActor>().toEqualTypeOf<{ id: string; name: string }>();
expectTypeOf<DocumentPassage>().toEqualTypeOf<{
    start: number;
    end: number;
    text?: string;
}>();
expectTypeOf<ManualGuideSelectionInput>().toEqualTypeOf<{
    documentDigest: string;
    rule: RuleReference;
    evidence: ContentEvidenceSpan[];
    reason: string;
    proposalOrigin?: DecisionProposalOrigin;
}>();
expectTypeOf<ManualGuideSelection>().toEqualTypeOf<{
    selectionId: string;
    documentDigest: string;
    rule: RuleReference;
    evidence: ContentEvidenceSpan[];
    reason: string;
    proposalOrigin?: DecisionProposalOrigin;
}>();
expectTypeOf<GuideDeterminationInput>().toEqualTypeOf<{
    findings: GuideFindingDetermination[];
    manualSelections: ManualGuideSelectionInput[];
}>();
expectTypeOf<GuideNomination>().toEqualTypeOf<{
    findingId: string;
    origin: 'lexical';
    rule: RuleReference;
    ruleName: string;
    reference?: string;
    description?: string;
    rationale?: string;
    duration?: GuideDuration;
    passage: DocumentPassage;
    evidence: ContentEvidenceSpan[];
    proposedAssertions: AssertionReference[];
    proposedRendered: string;
    displayColor?: ConceptColor;
    unitId: string;
    covered: boolean;
}>();
expectTypeOf<RenderedSurface>().toEqualTypeOf<{
    scope: string;
    label: string;
    rendered: string;
    displayColor?: ConceptColor;
    valid: boolean;
    errors: ValidationError[];
}>();
expectTypeOf<GuideBasis>().toEqualTypeOf<{
    citation: string;
    rule: RuleReference;
}>();
expectTypeOf<GuideComputedRule>().toEqualTypeOf<{
    rule: RuleReference;
    activatedBy: RuleReference[];
}>();
expectTypeOf<GuideCompiledDetail>().toEqualTypeOf<{
    evaluation: EvaluationResult;
    process: ValidateResult;
}>();
expectTypeOf<GuideSelection>().toEqualTypeOf<{
    guideId: string;
    ruleIds: string[];
}>();
expectTypeOf<GuideRule['rule']>().toEqualTypeOf<RuleReference>();
expectTypeOf<GuideRule>().not.toHaveProperty('ruleId');
expectTypeOf<GuideScanResult>().toMatchTypeOf<GuideRule>();
expectTypeOf<GuideSearchResult>().toMatchTypeOf<GuideRule>();
expectTypeOf<GuideRuleOutcome['concepts']>().toEqualTypeOf<
    AssertionReference[] | undefined
>();
expectTypeOf<GuideScanSpan>().toEqualTypeOf<{
    span: TextSpan;
    label?: string;
}>();
expectTypeOf<GuideTargetResult>().toEqualTypeOf<{
    scheme: ArtifactReference;
    effectiveMarkings: string[];
    rendered: string;
    displayColor?: ConceptColor;
    explanations?: AggregateExplanation[];
}>();
expectTypeOf<EvaluationResult>().toEqualTypeOf<{
    selectedRules: GuideRule[];
    activeComputedRules: GuideRule[];
    targets: GuideTargetResult[];
    breakdown: GuideBreakdownEntry[];
    contributingBreakdown: GuideBreakdownEntry[];
}>();
expectTypeOf<GuideBreakdownEntry>().toEqualTypeOf<{
    rule: RuleReference;
    outcome: GuideRuleOutcome;
    isComputed: boolean;
    wasOverridden: boolean;
    overriddenBy?: RuleReference;
}>();
expectTypeOf<GuideCompiledResult>().toEqualTypeOf<{
    explanations?: AggregateExplanation[];
    assertions: Assertion[];
    rendered: string;
    displayColor?: ConceptColor;
    valid: boolean;
    errors: ValidationError[];
    warnings: Warning[];
    surfaces: RenderedSurface[];
    basis: GuideBasis[];
    directRules: RuleReference[];
    computedRules: GuideComputedRule[];
    overriddenRules: RuleReference[];
    supportIds: string[];
    detail?: GuideCompiledDetail;
}>();
expectTypeOf<GuideEvaluationUnitInput>().toEqualTypeOf<{
    unitId: string;
    start: number;
    end: number;
}>();
expectTypeOf<GuideUnitEvaluation>().toEqualTypeOf<{
    unitId: string;
    start: number;
    end: number;
    determined: GuideCompiledResult | null;
    projected: GuideCompiledResult | null;
}>();
expectTypeOf<GuideContentEvaluation>().toEqualTypeOf<{
    documentDigest: string;
    nominations: GuideNomination[];
    determinations: GuideFindingDetermination[];
    manualSelections: ManualGuideSelection[];
    unresolvedFindingIds: string[];
    acceptedFindingIds: string[];
    rejectedFindingIds: string[];
    supportCatalog: AssertionSupport[];
    units: GuideUnitEvaluation[];
    limitations: AssessmentLimitation[];
}>();
expectTypeOf<GuideCompilationStatus>().toEqualTypeOf<
    | 'not-evaluated'
    | 'no-findings'
    | 'pending-determination'
    | 'determined-sufficient'
    | 'determined-insufficient'
>();
expectTypeOf<GuideUnitCoverage>().toEqualTypeOf<{
    unitId: string;
    determinedCoverage: CheckCoverageResult | null;
    projectedCoverage: CheckCoverageResult | null;
}>();
expectTypeOf<GuideSummary>().toEqualTypeOf<{
    kind: ArtifactReference['kind'];
    id: string;
    version: string;
    digest?: string;
    name: string;
    issuer?: string;
    issued?: string;
    contact?: string;
    vocabulary?: Vocabulary;
}>();
expectTypeOf<DocumentGuideAssessment>().toEqualTypeOf<{
    status: GuideCompilationStatus;
    guides: GuideSummary[];
    nominationCount: number;
    unresolvedCount: number;
    acceptedCount: number;
    rejectedCount: number;
    evidenceSpanCount: number;
    evaluation?: GuideContentEvaluation;
    unitCoverage: GuideUnitCoverage[];
    determinedRequiredWhole: GuideCompiledResult | null;
    projectedRequiredWhole: GuideCompiledResult | null;
    determinedWholeCoverage: CheckCoverageResult | null;
    projectedWholeCoverage: CheckCoverageResult | null;
}>();

expectTypeOf<AccessRuleResult>().toEqualTypeOf<
    {
        rule: RuleReference;
        name: string;
        modernizedFrom?: ConceptModernization[];
    } & (
        | { outcome: 'denied'; reason: string }
        | { outcome: 'granted' | 'not-applicable'; reason?: string }
    )
>();
declare const accessRule: RuleReference;
// @ts-expect-error A denial must explain why access was refused.
const unexplained: AccessRuleResult = {
    rule: accessRule,
    name: 'Check',
    outcome: 'denied',
};
void unexplained;
expectTypeOf<AccessDecision>().toEqualTypeOf<{
    granted: boolean;
    rules: AccessRuleResult[];
    warnings: Warning[];
}>();
expectTypeOf<DisplayedAssertion>().toEqualTypeOf<{
    assertion: Assertion;
    display: string;
}>();
expectTypeOf<AccessRuleDescription>().toEqualTypeOf<{
    rule: RuleReference;
    access: ArtifactReference;
    scheme: ArtifactReference;
    name: string;
    description?: string;
    requirementText: string;
    whenText?: string;
    attributesNeeded: string[];
    dependsOn: RuleReference[];
    overrides: RuleReference[];
}>();
expectTypeOf<AccessRequirementsDescription>().toEqualTypeOf<{
    marking?: string;
    displayColor?: ConceptColor;
    assertions: DisplayedAssertion[];
    access: ArtifactReference;
    scheme: ArtifactReference;
    appliedRules: RuleReference[];
    rules: AccessRuleDescription[];
    combinedRequirementText: string;
    combinedAttributesNeeded: string[];
}>();

// One meaning of `valid` and `inputWasValid` at every door, the audit
// included: an audit's strict "right as written" verdict is `inputWasValid`.
// Every audited marking, whole or part, carries its facts and its recognition,
// so no caller reads a marking again after an audit. Each carries the color a
// host paints it in, as validate does, so no host needs the scheme's color
// rules.
expectTypeOf<MarkingValidation>().toEqualTypeOf<{
    assertions: Assertion[];
    recognition: RecognitionResult;
    valid: boolean;
    inputWasValid: boolean;
    errors: ValidationError[];
    proposedFixes: Fix[];
    appliedFixes: Change[];
    rendered: string;
    displayColor?: ConceptColor;
}>();
expectTypeOf<DocumentUnmarkedSpan>().toEqualTypeOf<{
    unitId: string;
    start: number;
    end: number;
    text?: string;
}>();
expectTypeOf<DocumentAuditReport>().toEqualTypeOf<{
    markingRequirements: {
        whole: boolean;
        part: boolean;
        wholeCategories?: string[];
    };
    whole: string | null;
    wholes: Array<{
        surfaces?: Array<{
            scope: string;
            marking: string;
            start: number;
            end: number;
        }>;
        marking: string;
        start: number;
        end: number;
    }>;
    wholeValidation: MarkingValidation | null;
    parts: Array<{
        marking: string;
        text?: string;
        start: number;
        end: number;
        unitId: string;
        validation: MarkingValidation;
    }>;
    wholeCoversParts: CheckCoverageResult | null;
    unmarkedSpans: DocumentUnmarkedSpan[];
    proceduralFlags: string[];
    overallVerdict:
        | 'pass'
        | 'inadequate-coverage'
        | 'procedural-gap'
        | 'mixed'
        | 'unmarked';
    vocabulary: Vocabulary | null;
    documentDigest: string;
    guideAssessment: DocumentGuideAssessment | null;
    limitations: AssessmentLimitation[];
}>();
expectTypeOf<DocumentAssessmentInput>().toEqualTypeOf<{
    text: string;
    guideDeterminations?: GuideDeterminationInput;
    responseProfile?: DocumentResponseProfile;
    documentDate?: string;
    actor?: GuideActor;
}>();
expectTypeOf<DocumentDecisionInput>().toEqualTypeOf<{
    text: string;
    guideDeterminations?: GuideDeterminationInput;
    responseProfile?: DocumentResponseProfile;
    documentDate?: string;
    actor: GuideActor;
    determination: GuideFindingDetermination;
}>();
expectTypeOf<GuideDecisionRecord>().toEqualTypeOf<{
    decisionDigest: string;
    decidedAt: string;
    actor: GuideActor;
    findingId: string;
    decision: 'accepted' | 'rejected';
    reason?: string;
    proposalOrigin?: DecisionProposalOrigin;
    guide: GuideSummary;
    rule: RuleReference;
    ruleName: string;
    reference?: string;
    passageText: string;
    passageTruncated: boolean;
    evidence: ContentEvidenceSpan[];
    documentDate?: string;
    documentDigest: string;
    result: GuideDecisionResult | null;
}>();
expectTypeOf<GuideDecisionResult>().toEqualTypeOf<{
    rendered: string;
    displayColor?: ConceptColor;
    assertions: AssertionReference[];
    surfaces: RenderedSurface[];
    basis: GuideBasis[];
}>();
expectTypeOf<DocumentDecisionResult>().toEqualTypeOf<{
    recorded: boolean;
    record: GuideDecisionRecord;
    report: DocumentAuditReport;
}>();
expectTypeOf<GuideDuration>().toEqualTypeOf<{
    years?: number;
    until?: string;
    event?: string;
}>();

const artifact: ArtifactReference = {
    kind: 'guide',
    id: 'guide',
    version: '1.0.0',
};
const rule: RuleReference = {
    artifact,
    ruleId: 'rule',
    ruleDigest: 'sha256:rule',
};
const span: ContentEvidenceSpan = {
    start: 0,
    end: 1,
    offsetEncoding: 'utf-8-bytes',
    rule,
};
const manual: ManualGuideSelectionInput = {
    documentDigest: 'sha256:document',
    rule,
    evidence: [span],
    reason: 'Analyst reason',
};
const projection: DocumentResponseProjection = {
    profile: 'standard',
    detailsComplete: false,
    omittedFields: ['/matched'],
    counts: {
        nominations: 1,
        evidenceSpans: 1,
        guideUnits: 1,
    },
};
void manual;
void projection;

// @ts-expect-error Qualified rules require a semantic digest.
const ruleWithoutDigest: RuleReference = { artifact, ruleId: 'rule' };
const invalidOffset: ContentEvidenceSpan = {
    start: 0,
    end: 1,
    // @ts-expect-error Evidence offsets use the frozen UTF-8 byte encoding.
    offsetEncoding: 'utf-16',
    rule,
};
// @ts-expect-error Manual selections require an analyst reason.
const manualWithoutReason: ManualGuideSelectionInput = {
    documentDigest: 'sha256:document',
    rule,
    evidence: [span],
};
// @ts-expect-error Response profiles are closed.
const invalidProfile: DocumentResponseProfile = 'compact';
const incompleteProjection: DocumentResponseProjection = {
    profile: 'summary',
    detailsComplete: false,
    omittedFields: [],
    // @ts-expect-error Projection counts describe every normative dimension.
    counts: { nominations: 0 },
};

void ruleWithoutDigest;
void invalidOffset;
void manualWithoutReason;
void invalidProfile;
void incompleteProjection;
