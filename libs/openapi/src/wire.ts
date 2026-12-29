/**
 * Wire-format request and response body types for the REST API.
 *
 * These types describe the JSON shapes that travel over HTTP: base64 encoding,
 * field projection, and Context-bound operations. Every name here is
 * a published `components.schemas` entry in openapi.yaml, so the authoring
 * source belongs in the same repository that publishes the spec.
 *
 * They stay a separate module from the definition types in
 * `@ezclassify/types`. Definition types describe artifacts at rest; these
 * describe HTTP bodies. Collapsing the two would let a scheme-definition change
 * silently widen the HTTP surface.
 *
 * Result types the handler returns unchanged (ProcessResult, AggregateResult,
 * and the rest) come from `@ezclassify/types`, which defines them.
 */

import type {
    AccessDecision,
    AccessRequirementsDescription,
    AccessRuleDescription,
    AggregateResult,
    Assertion,
    Notice,
    ConceptDescription,
    ContextCrosswalkDescriptor,
    ContextOperationResult,
    ContextSchemeDescriptor,
    CheckCoverageResult,
    CrosswalkTranslationResult,
    DiffResult,
    DocumentResponseProfile,
    GuideActor,
    GuideFindingDetermination,
    EmbeddedMarkingStyle,
    EvaluationResult,
    ExplanationTrace,
    GuideDeterminationInput,
    GuideSelection,
    GuideScanResult,
    GuideStructuralView,
    ProcessResult,
    MarkingDocument,
    MarkingInput,
    ProcessingRole,
    ReadinessWarning,
    ReferenceSurfaceLabel,
    RenderResult,
    RenderPreservation,
    ScanDocumentMarkings,
    ScanOutcome,
    Vocabulary,
    SchemeStructuralView,
    SuggestResult,
    SuggestResultsByCategory,
    ValidateResult,
} from '@ezclassify/types';

export type {
    ContextDocumentAuditResult,
    ContextDocumentDecisionResult,
} from '@ezclassify/types';

/** One scope a scheme declares, as the scopes resource lists it. */
export interface SchemeScope {
    /** Scope identifier, referenced by `scopes` on concepts and categories. */
    id: string;
    /** Display label for the scope selector. */
    label: string;
}

/**
 * Context scheme scopes response: the declared scopes in declaration order.
 * Empty when the scheme declares none.
 *
 * An array rather than a map, because the order is the order a selector offers
 * them in and a JSON object does not carry order. Which scope is the default
 * is the summary's `defaultScope`; no entry here marks it.
 */
export type SchemeScopes = SchemeScope[];

/** Context scheme apply-preset request. */
export interface ContextSchemeApplyPresetRequest {
    /** ID of the label preset to expand. */
    presetId: string;
    /**
     * The format the expanded marking is rendered in. Omitted or empty, the
     * scheme's default format. For a scheme that declares `render.surfaces`,
     * an output as the scheme document's `render.surfaces` defines it.
     */
    outputFormat?: string;
}

/** Context scheme summary response. */
export interface SchemeSummary {
    /** Scheme identifier from the scheme metadata. */
    id: string;
    /** Scheme semantic version. */
    version: string;
    /** Display name from the scheme metadata. */
    name: string;
    /** Free-text description from the scheme metadata. Omitted when the scheme has none. */
    description?: string;
    /** Human-readable definition of the scheme, for tooltips and about panels. */
    definition?: string;
    /** Usage guidance for the scheme, shown in reference views. */
    guidance?: string;
    /**
     * The scheme document's own overall marking, exactly as its
     * `scheme.marking` writes it. Display only: never interpreted. Omitted
     * when the document declares none.
     */
    marking?: string;
    /** Single-category scheme-default color source, when category mode is used. */
    colorFrom?: string;
    /**
     * Whether a part is read with its whole (`part.read_with_whole`). Omitted
     * or false for a scheme without parts.
     */
    roleAware?: boolean;
    /**
     * Whether the scheme declares parts. False: nothing is read as a part, no
     * part is required, and a request that names the part role is refused.
     */
    hasParts: boolean;
    /**
     * True if the scheme declares category requirements for a whole or
     * a document. A whole's rendered text may omit facts in another scope.
     */
    hasWholeCategoryRequirements: boolean;
    /**
     * Display vocabulary: the scheme's `vocabulary` terms, followed by `whole`
     * and `part` from `whole.called` and `part.called` when stated.
     */
    vocabulary?: Vocabulary;
    /**
     * Display label for this scheme's own reference component, the Handbook:
     * the scheme's override or the generic "Handbook" / "Handbooks" when it
     * declares none. Always populated.
     */
    referenceSurfaceLabel: ReferenceSurfaceLabel;
    /**
     * Render format IDs grouped by role. For a scheme without
     * `render.surfaces`, `whole.read_in` and `part.read_in`, which the
     * scanner reads a marking's role from. For a scheme with them, the
     * scanner takes the role from the view a marking was read as, and these
     * lists are derived from the views for a caller that picks a format per
     * role: each role lists the forms of the views that state it, `format`,
     * case formats and `also_read_in` in that order, surfaces and views in
     * declared order and each format once.
     */
    roleFormats?: {
        /** Format ids a whole marking is read in. */
        whole: string[];
        /** Format ids a part marking is read in. */
        part: string[];
    };
    /**
     * Ways a marking may appear embedded in free text. Omitted when the scheme
     * declares none, which is how a client tells that inline marking is off.
     */
    embeddedMarking?: EmbeddedMarkingStyle[];
    /**
     * Default scope id applied when a marking asserts no scope explicitly.
     * Present exactly when the scheme declares scopes. Pairs with the
     * per-category `scopes` lists on the categories sub-resource so a remote
     * adapter can reconstruct which categories a scope-only assertion set
     * targets: the metadata the assertion-set aggregate path needs to render
     * scoped categories that the whole-marking format would otherwise drop.
     */
    defaultScope?: string;
    /**
     * Display label for the scope selector shown in UIs. Omitted when the
     * scheme declares none. Carried here so `getSchemeMeta` answers the same
     * for a remote adapter as it does for a local one; without it the selector
     * is labeled from the scheme document in one mode and left unlabeled in
     * the other.
     */
    scopeLabel?: string;
    /** The resolved output when the caller specifies neither a role nor a format. */
    defaultOutputFormat?: string;
    /**
     * Resolved default output for a part. Absent if the scheme has no parts.
     * A scheme with render surfaces returns a `surface/view` address.
     */
    defaultPartOutputFormat?: string;
    /**
     * Resolved default output for a whole. A scheme with render surfaces
     * returns a `surface/view` address. `roleFormats` lists readable formats.
     */
    defaultWholeOutputFormat?: string;
}

/**
 * Replica readiness state reported by GET /v1/ready. `ready` once the replica
 * may receive traffic after RuntimeHost initialization and required-artifact
 * checks. License expiration never takes a mission runtime out of service.
 */
export type ReadyStatus = 'ready' | 'starting';

/** Response body for GET /v1/ready */
export interface Readiness {
    /** Replica readiness state; see `ReadyStatus`. */
    status: ReadyStatus;
    /**
     * Degraded conditions an operator should act on, in a stable order. Absent
     * when there are none. A warning never changes `status`: a ready replica
     * that carries one stays ready. Present only for an authenticated caller.
     */
    warnings?: ReadinessWarning[];
}

/** Response body for GET /v1/health */
export interface Health {
    /** Always `"ok"` while the server is running. */
    status: 'ok';
    /** Engine package version exposed to clients. */
    engineVersion: string;
    /**
     * OpenAPI spec version from info.version in openapi.yaml. SDKs compare this
     * against their vendored spec.
     */
    openapiVersion: string;
    /**
     * Version of the wire interface this server speaks, fixed at `v1`. A client
     * can compare it against the version it was built for before making calls.
     */
    abiVersion: 'v1';
}

/** A request location, resource or operation-specific reason for a refusal. */
export interface ErrorDetail {
    /**
     * Open set of reasons within a code. For an unfamiliar reason, use
     * the code. A missing request member has reason `required` (400).
     * An undeclared member or parameter has reason `undeclared-field`.
     * A repeated JSON key or query parameter has reason `duplicate-key`.
     * Both return 400. Use `field` for a body member and `parameter` for
     * a query or path parameter.
     *
     * Both document operations can return 400 `INVALID_INPUT` with
     * `empty-document`, `invalid-document-date`, `invalid-actor`,
     * `invalid-reason`, `conflicting-guide-determination`,
     * `conflicting-manual-selection` or `manual-selection-duplicates-finding`.
     * Only a decision can return `unknown-finding` (400). Both operations
     * return `stale-manual-selection` with 409 `CONFLICT`.
     */
    reason?: string;
    /**
     * JSON Pointer into the request body. For a missing member, the pointer
     * names where that member was required.
     */
    field?: string;
    /** Name of the query or path parameter at fault. */
    parameter?: string;
    /** Resource named by the request, when its identity may be disclosed. */
    resource?: {
        /** Kind of resource, such as `scheme`, `guide` or `concept`. */
        kind: string;
        /** The identifier or selector the caller supplied. */
        id: string;
    };
    /**
     * Work ceiling reached, when known. Values include `input-length`,
     * `transitions`, `lookups`, `live-states` and `sweep`.
     */
    limit?: string;
}

/**
 * An HTTP error. The response header `X-Request-Id` identifies this call.
 * A refusal before routing uses a constant `NOT_FOUND` body without detail.
 */
export interface ErrorResponse {
    /**
     * Stable, open classification. Clients must accept unfamiliar codes.
     * Current codes are `INVALID_INPUT` (400), `NOT_FOUND` (404),
     * `METHOD_NOT_ALLOWED` (405), `CONFLICT` (409), `BODY_LIMIT` or
     * `WORK_LIMIT` (413), `MISSING_COMPONENT` (422), `RATE_LIMITED` (429),
     * `INTERNAL` (500), `UNAVAILABLE` (503) and `TIMEOUT` (504).
     */
    code: string;
    /** Human-readable explanation. Use `code` and `detail` for program decisions. */
    message: string;
    /** Structured information safe to disclose to this caller. */
    detail?: ErrorDetail;
    /**
     * Seconds until the rate-limit window resets. On 429 this matches
     * `Retry-After`. Follow the header when retrying a request.
     *
     * @asType integer
     * @minimum 0
     */
    retryAfter?: number;
}

/** POST /v1/ctx/{ctxId}/{version?}/document/audit */
export interface ContextDocumentAuditRequest {
    /** Full document text to scan for markings. */
    text: string;
    /** Optional analyst decisions applied to nominations for this document. */
    guideDeterminations?: GuideDeterminationInput;
    /** Detail projection applied after the complete audit is evaluated. */
    responseProfile?: DocumentResponseProfile;
    /**
     * The document's date, a real calendar date as YYYY-MM-DD, which a
     * duration in years counts from. Absent, such a duration is not
     * resolved. A date that is not a real calendar date is refused with 400
     * `INVALID_INPUT` and `detail.reason` set to `invalid-document-date`.
     *
     * @pattern ^\d{4}-\d{2}-\d{2}$
     */
    documentDate?: string;
    /**
     * The person applying guidance. Absent, no marking names them. An actor
     * with an `id` or `name` that is empty after trimming, or that contains a
     * control character or a line break, is refused with 400 `INVALID_INPUT`
     * and `detail.reason` set to `invalid-actor`.
     */
    actor?: GuideActor;
}

/**
 * POST /v1/ctx/{ctxId}/{version?}/document/decision. The audit's members, with
 * the person deciding required, and the determination to record.
 */
export interface ContextDocumentDecisionRequest
    extends ContextDocumentAuditRequest {
    /**
     * The person deciding, as the host identified them. The runtime does not
     * verify it.
     */
    actor: GuideActor;
    /** The determination. It replaces any determination on the same finding. */
    determination: GuideFindingDetermination;
}


/**
 * POST /v1/ctx/{ctxId}/{version?}/scheme/process: the author's call.
 *
 * Supply typed `marking` text, `assertions` already chosen, or both. The
 * engine settles them together as one marking. An empty string with
 * assertions processes only those chosen facts.
 */
export interface ContextSchemeProcessRequest {
    /** Typed text. Supply this, `assertions` or both. */
    marking?: string;
    /**
     * The format of the supplied `marking` text. For a scheme that declares
     * `render.surfaces`, the view it is read as, or one of its forms, as the
     * scheme document's `render.surfaces` defines them. Omitted or empty,
     * recognition works it out and reports what the text was read as on
     * `recognition.inputFormat`.
     */
    inputFormat?: string;
    /**
     * The output the result is rendered in. It selects output only: it never
     * narrows what may be read. For a scheme that declares `render.surfaces`,
     * an output as the scheme document's `render.surfaces` defines it.
     *
     * Omitted or empty, the scheme's default format, or with `render.surfaces`,
     * the written surfaces' defaults for the marking's role, one alone when it
     * writes the others' scopes, by the rule `render.surfaces` states for a
     * request that names no output.
     */
    outputFormat?: string;
    /**
     * The facts already chosen, settled together with what `marking` states as
     * one marking.
     */
    assertions?: Assertion[];
    /** The role of this marking. Defaults to `whole`. */
    role?: ProcessingRole;
    /**
     * The containing whole for a part or the parts a whole must cover.
     * Omitting `parts` judges a whole on its own. An empty `parts` list
     * still applies the scheme's document-level requirements.
     */
    document?: MarkingDocument;
    /**
     * Scheme scope to judge. If omitted, the marking must cover all required
     * categories for its role. With a scope, document requirements apply to
     * that scope and the scopes of the supplied facts.
     */
    scope?: string;
    /**
     * The outputs to write into `renders`, each an output address spelled
     * exactly as a key of `renders` is: `surface/view` for a scheme that
     * declares `render.surfaces`, a format id otherwise. Omitted or empty,
     * `renders` is empty. An address the scheme does not declare is refused.
     */
    outputs?: string[];
    /**
     * Category ids to answer picker options for, against the settled facts,
     * in `suggestionsFor`. Omitted, nothing is suggested and the field is
     * absent from the result. An id the scheme does not declare is refused.
     */
    suggestFor?: string[];
    /** Named conditions to evaluate on the settled marking, in order. Unknown names are refused. */
    evaluateConditions?: string[];
}

/**
 * POST /v1/ctx/{ctxId}/{version?}/scheme/explain: the trace of a process call.
 *
 * Supply `marking` text, chosen `assertions` or both, as on process.
 * Output lists, suggestions and named condition results belong to process.
 */
export interface ContextSchemeExplainRequest {
    /** Typed text. Supply this, `assertions` or both. */
    marking?: string;
    /**
     * The format of the supplied `marking` text. For a scheme that declares
     * `render.surfaces`, the view it is read as, or one of its forms, as the
     * scheme document's `render.surfaces` defines them. Omitted or empty,
     * recognition works it out.
     */
    inputFormat?: string;
    /**
     * The output the trace's `rendered` is written in. For a scheme that
     * declares `render.surfaces`, an output as the scheme document's
     * `render.surfaces` defines it. Omitted or empty, the scheme's default
     * format, or with `render.surfaces`, the written surfaces' defaults for the
     * marking's role, one alone when it writes the others' scopes, by the rule
     * `render.surfaces` states for a request that names no output.
     */
    outputFormat?: string;
    /**
     * The facts already chosen, settled together with what `marking` states as
     * one marking.
     */
    assertions?: Assertion[];
    /** The role of this marking. Defaults to `whole`. */
    role?: ProcessingRole;
    /**
     * The containing whole for a part or the parts a whole must cover.
     * Omitting `parts` judges a whole on its own. An empty `parts` list
     * still applies the scheme's document-level requirements.
     */
    document?: MarkingDocument;
    /**
     * Scheme scope to judge. If omitted, the marking must cover all required
     * categories for its role. With a scope, document requirements apply to
     * that scope and the scopes of the supplied facts.
     */
    scope?: string;
}

/** POST /v1/ctx/{ctxId}/{version?}/scheme/scan */
export interface ContextSchemeScanRequest {
    /** Text to scan for embedded markings. */
    text: string;
    /**
     * The format the markings in `text` are written in. For a scheme that
     * declares `render.surfaces`, the view they are read as, or one of its
     * forms, as the scheme document's `render.surfaces` defines them.
     * Omitted or empty, recognition works it out.
     */
    inputFormat?: string;
    /**
     * The output each found marking is rendered back in. For a scheme that
     * declares `render.surfaces`, an output as the scheme document's
     * `render.surfaces` defines it. Omitted or empty, each marking is written
     * as `ScanResult.defaultOutputFormat` describes.
     */
    outputFormat?: string;
    /**
     * The markings the document carries outside `text`, for text that is one
     * piece of a larger document, such as one field of a form. Whether the
     * scheme requires a part marking, and so what `unmarked` reports, is
     * judged for the document `text` and these markings form together.
     * Absent, `text` is the whole document.
     */
    document?: ScanDocumentMarkings;
}

/** POST /v1/ctx/{ctxId}/{version?}/scheme/aggregate */
export interface ContextSchemeAggregateRequest {
    /**
     * Array of marking strings to aggregate. Mutually exclusive with
     * `assertionSets`: supply exactly one.
     */
    markings?: string[];
    /**
     * Already-parsed assertion sets to aggregate, one inner array per marking.
     * Skips the string-parse stage; the rest of the aggregate pipeline runs
     * identically to `markings`. Transports marking state losslessly (scope-only
     * assertions and capture values survive). Mutually exclusive with
     * `markings`.
     */
    assertionSets?: Assertion[][];
    /**
     * The format the strings in `markings` are written in. For a scheme that
     * declares `render.surfaces`, the view they are read as, or one of its
     * forms, as the scheme document's `render.surfaces` defines them.
     * Omitted or empty, recognition works it out. Refused with
     * `assertionSets`, which carries no text to read.
     */
    inputFormat?: string;
    /**
     * The format the combined marking is rendered in. Omitted or empty, the
     * scheme's default format. It selects output only. For a scheme that
     * declares `render.surfaces`, an output as the scheme document's
     * `render.surfaces` defines it.
     */
    outputFormat?: string;
    /**
     * Contributor role. Defaults to `whole` for a collection of wholes.
     * Specify `part` for the parts of one document. The rollup is a whole
     * in either case.
     */
    role?: ProcessingRole;
    /** The rest of the document when the contributors are parts. */
    document?: {
        /**
         * The containing whole. If assertions accompany its rendered text,
         * the assertions supply the complete facts.
         */
        whole?: MarkingInput;
    };
    /**
     * Scheme scope of the combined marking. Omit to judge every required
     * category of the whole. The scope applies to the rollup only.
     * Each contributor must satisfy its establishing requirements, even
     * when empty. Ordinary category requirements apply to the rollup only.
     */
    scope?: string;
}

/** POST /v1/ctx/{ctxId}/{version?}/scheme/check-coverage */
export interface ContextSchemeCheckCoverageRequest {
    /**
     * Whole marking to check. It must cover the facts the parts require
     * without adding anything the rollup cannot account for.
     */
    whole: string;
    /** Markings of the parts the whole must cover. */
    parts: string[];
    /**
     * Format of `whole` and `parts`. A scheme with render surfaces accepts
     * a view or one of its formats. Omit to recognize the format.
     */
    inputFormat?: string;
    /**
     * The format `rendered` is written in. Omitted or empty, the scheme's
     * default format. For a scheme that declares `render.surfaces`, an output
     * as the scheme document's `render.surfaces` defines it.
     */
    outputFormat?: string;
}

/**
 * POST /v1/ctx/{ctxId}/{version?}/scheme/validate: the reader's call.
 *
 * Supply exactly one of `marking` and `assertions`. The engine settles
 * the marking as it does on process. Both operations use the same `scope`,
 * `role` and `document` semantics and return the same verdicts.
 */
export interface ContextSchemeValidateRequest {
    /** The marking as text. Provide this or `assertions`, never both. */
    marking?: string;
    /**
     * The marking as facts as stated: what a document or an author states,
     * before any engine settled them. Never the `assertions` of an earlier
     * result, which are settled already and can read valid where the text they
     * came from did not. Provide this or `marking`, never both.
     */
    assertions?: Assertion[];
    /**
     * The format of the supplied `marking` text. For a scheme that declares
     * `render.surfaces`, the view it is read as, or one of its forms, as the
     * scheme document's `render.surfaces` defines them. Omitted or empty,
     * recognition works it out and reports what the text was read as on
     * `recognition.inputFormat`. Refused with `assertions`, which carries no
     * text to read.
     */
    inputFormat?: string;
    /**
     * The output the result is rendered in. It selects output only: it never
     * narrows what may be read. For a scheme that declares `render.surfaces`,
     * an output as the scheme document's `render.surfaces` defines it.
     *
     * Omitted or empty, the scheme's default format, or with `render.surfaces`,
     * the written surfaces' defaults for the marking's role, one alone when it
     * writes the others' scopes, by the rule `render.surfaces` states for a
     * request that names no output.
     */
    outputFormat?: string;
    /** The role of this marking. Defaults to `whole`. */
    role?: ProcessingRole;
    /**
     * The containing whole for a part or the parts a whole must cover.
     * Omitting `parts` judges a whole on its own. An empty `parts` list
     * still applies the scheme's document-level requirements.
     */
    document?: MarkingDocument;
    /**
     * Scheme scope to judge. If omitted, the marking must cover all required
     * categories for its role. With a scope, document requirements apply to
     * that scope and the scopes of the supplied facts.
     */
    scope?: string;
}

/** POST /v1/ctx/{ctxId}/{version?}/scheme/render */
export interface ContextSchemeRenderRequest {
    /** Assertions to render into a marking string. */
    assertions: Assertion[];
    /**
     * The format the assertions are rendered in. Omitted or empty, the
     * scheme's default format. For a scheme that declares `render.surfaces`,
     * an output as the scheme document's `render.surfaces` defines it.
     */
    outputFormat?: string;
    /**
     * What this render is being asked for. `projection` (default) renders what
     * the format writes and reports the rest on `assessment`. `full` fails
     * rather than answering when facts were omitted, conflicting, or
     * unrepresentable, so a caller transporting state cannot receive a
     * plausible string instead.
     */
    preservation?: RenderPreservation;
}

/** POST /v1/ctx/{ctxId}/{version?}/scheme/diff */
export interface ContextSchemeDiffRequest {
    /** First marking string. */
    a: string;
    /** Second marking string. */
    b: string;
    /**
     * The format `a` and `b` are written in. For a scheme that declares
     * `render.surfaces`, the view they are read as, or one of its forms, as
     * the scheme document's `render.surfaces` defines them. Omitted or
     * empty, recognition works it out.
     *
     * There is no output format: the response is three assertion arrays and no
     * string, so nothing here renders.
     */
    inputFormat?: string;
}

/** POST /v1/ctx/{ctxId}/{version?}/scheme/notices */
export interface ContextSchemeNoticesRequest {
    /**
     * Assertions from a prior process() call whose concept notices should be
     * collected.
     */
    assertions: Assertion[];
}

/**
 * POST /v1/ctx/{ctxId}/{version?}/scheme/suggest: the options a picker may
 * offer.
 *
 * The marking arrives as text in `marking` or as facts in `assertions`, exactly
 * one of the two; neither or both is a 400. Presence decides, as on validate:
 * an empty `marking` is text with nothing typed yet, and an empty `assertions`
 * is facts with none chosen. Text typed beside facts already chosen is what
 * process answers, with `suggestFor`.
 */
export interface ContextSchemeSuggestRequest {
    /**
     * The marking as text. An empty string asks for the initial choices.
     * Provide this or `assertions`, never both.
     */
    marking?: string;
    /**
     * The format `marking` is written in, when it is a marking string. For a
     * scheme that declares `render.surfaces`, the view it is read as, or one
     * of its forms, as the scheme document's `render.surfaces` defines them.
     * Omitted or empty, recognition works it out. Refused with `assertions`,
     * which carries no text to read.
     */
    inputFormat?: string;
    /**
     * The format suggestion previews are rendered in. For a scheme that
     * declares `render.surfaces`, an output as the scheme document's
     * `render.surfaces` defines it. An empty one is the same as none.
     */
    outputFormat?: string;
    /** Filter string to narrow suggestions. */
    filter?: string;
    /**
     * Omit to ask about the complete marking. A named scope limits
     * suggestions to its concepts and categories.
     */
    scope?: string;
    /**
     * The marking as facts already chosen. Provide this or `marking`, never
     * both.
     */
    assertions?: Assertion[];
    /**
     * Include concepts the active filter matches but a conflict with the
     * marking forbids. Each comes back with `gated: true`.
     */
    includeGated?: boolean;
}

/** POST /v1/ctx/{ctxId}/{version?}/scheme/suggest-for-categories */
export interface ContextSchemeSuggestForCategoriesRequest {
    /**
     * Supply all committed assertions. The engine checks establishing
     * requirements on the settled marking before computing replacements.
     * It normally sets aside each category's current choices. For a part
     * with multiple selections, it can use them to determine what the
     * enclosing whole permits.
     */
    assertions: Assertion[];
    /** Category ids to produce suggestions for. */
    categoryIds: string[];
    /**
     * The format suggestion previews are rendered in. For a scheme that
     * declares `render.surfaces`, an output as the scheme document's
     * `render.surfaces` defines it. An empty one is the same as none.
     *
     * There is no input format: this takes a committed assertion set, never
     * text.
     */
    outputFormat?: string;
    /**
     * Omit to ask about the complete marking. A named scope limits
     * suggestions to its concepts and categories.
     */
    scope?: string;
}

/**
 * Translate one source through a crosswalk. Supply exactly one of
 * `marking` and `assertions`.
 */
export interface ContextCrosswalkTranslateRequest {
    /** Crosswalk artifact id declared by the context. */
    crosswalkId: string;
    /**
     * SOURCE marking text, parsed against the crosswalk's source scheme before
     * translation. Provide this OR `assertions`, never both.
     */
    marking?: string;
    /**
     * SOURCE as structured assertions, for callers that already hold the
     * parsed form. Provide this OR `marking`, never both.
     */
    assertions?: Assertion[];
}

/**
 * Check access to a marking. Supply text, assertions or both. Additional
 * assertions join the facts read from the text. Nonblank text must read
 * as one complete valid marking on its own. An assertion marked `refused`
 * is not accepted: check the marking text instead.
 */
export interface ContextAccessCheckRequest {
    /** Marking text to read using the Context's scheme. */
    marking?: string;
    /** Facts to include with any facts read from `marking`. */
    assertions?: Assertion[];
    /** Attributes of the subject as defined by the access policy. */
    userAttributes: Record<string, unknown>;
    /**
     * Additional values the policy reads by path. When decision audit is
     * enabled, configured JSON Pointers select the required user and
     * resource identifiers from this object.
     */
    environment?: Record<string, unknown>;
}

/** Describe requirements for text, assertions or both, as on access check. */
export interface ContextAccessDescribeRequirementsRequest {
    /** Marking text to read using the Context's scheme. */
    marking?: string;
    /** Facts to include with any facts read from `marking`. */
    assertions?: Assertion[];
}

/**
 * Response body for GET /v1/ctx/{ctxId}/{version?}/access/rules: every rule in
 * the context's access policy, with the policy's own marking.
 */
export interface AccessRules {
    /**
     * The access policy document's own overall marking, exactly as its
     * `access.marking` writes it. Display only: never interpreted. Omitted when
     * the document declares none.
     */
    marking?: string;
    /** Descriptions for every rule in the access policy, in declared order. */
    rules: AccessRuleDescription[];
}

/**
 * Response body for GET /v1/ctx/{ctxId}/{version?}/crosswalk/describe: every
 * crosswalk the context holds.
 *
 * A dedicated read rather than a member of the context description, because a
 * crosswalk's reviewed mappings run to tens of kilobytes and every client reads
 * the description when it connects, translating or not.
 */
export interface CrosswalkDescription {
    /** Every crosswalk in the context, in declaration order. */
    crosswalks: ContextCrosswalkDescriptor[];
}

// Concrete Context operation envelopes. Each alias is a schema root so
// generated clients receive one stable named model per composed route.

/** Context envelope returned by scheme processing. */
export type ContextSchemeProcessResult = ContextOperationResult<ProcessResult>;

/** Context envelope returned by scheme validation. */
export type ContextSchemeValidateResult = ContextOperationResult<ValidateResult>;

/** Context envelope returned by a scheme explanation. */
export type ContextSchemeExplainResult =
    ContextOperationResult<ExplanationTrace>;

/** Context envelope returned by scheme rendering. */
export type ContextSchemeRenderResult =
    ContextOperationResult<RenderResult>;

/** Context envelope returned by scheme diff. */
export type ContextSchemeDiffResult = ContextOperationResult<DiffResult>;

/** Context envelope returned by scheme structural view. */
export type ContextSchemeViewResult =
    ContextOperationResult<SchemeStructuralView>;

/** Context envelope returned by scheme notice collection. */
export type ContextSchemeNoticesResult = ContextOperationResult<
    Notice[]
>;

/** Context envelope returned by scheme text scanning. */
export type ContextSchemeScanResult = ContextOperationResult<ScanOutcome>;

/** Context envelope returned by scheme aggregation. */
export type ContextSchemeAggregateResult =
    ContextOperationResult<AggregateResult>;

/** Context envelope returned by scheme suggestions. */
export type ContextSchemeSuggestResult = ContextOperationResult<SuggestResult>;

/**
 * Context envelope returned by per-category scheme suggestions: the options
 * keyed by category id, the same map a process call returns in
 * `suggestionsFor`.
 */
export type ContextSchemeSuggestForCategoriesResult =
    ContextOperationResult<SuggestResultsByCategory>;

/** Context envelope returned by a directional crosswalk translation. */
export type ContextCrosswalkTranslationResult =
    ContextOperationResult<CrosswalkTranslationResult>;

/** Context envelope returned by scheme coverage checks. */
export type ContextSchemeCoverageResult =
    ContextOperationResult<CheckCoverageResult>;

/** Context envelope returned by concept description. */
export type ContextSchemeConceptDescriptionResult =
    ContextOperationResult<ConceptDescription>;

/** Context envelope returned by trusted-target access checks. */
export type ContextAccessDecisionResult =
    ContextOperationResult<AccessDecision>;

/** Context envelope returned by immutable-policy requirement description. */
export type ContextAccessRequirementsResult =
    ContextOperationResult<AccessRequirementsDescription>;

/** Context envelope returned by guide text scanning. */
export type ContextGuideScanResult = ContextOperationResult<GuideScanResult[]>;

/** Context envelope returned by guide evaluation. */
export type ContextGuideEvaluationResult =
    ContextOperationResult<EvaluationResult>;

/** Context envelope returned by guide structural view. */
export type ContextGuideViewResult =
    ContextOperationResult<GuideStructuralView>;

/** POST /v1/ctx/{ctxId}/{version?}/guide/scan */
export interface ContextGuideScanRequest {
    /** Text to scan against the context's guides. */
    text: string;
    /**
     * Optional guide id to scope scanning to a single guide. An id the
     * Context does not hold, a blank one included, answers 404 with code
     * `NOT_FOUND` and `detail.resource.kind` set to `guide`.
     */
    guideId?: string;
}

/**
 * Evaluate each guide's rules with its own dependencies and overrides,
 * then roll up their contributions separately for each target scheme.
 */
export interface ContextGuideEvaluateRequest {
    /**
     * Selections grouped by guide. Use an empty `ruleIds` list to evaluate
     * a named guide with no rules selected.
     */
    selections: GuideSelection[];
}

/** Response body for GET /v1/ctx: the context ids this caller may use. */
export interface ContextList {
    /** Context ids the caller may use, sorted alphabetically. */
    contexts: string[];
}

/** Response body for GET /v1/ctx/{ctxId}: versions for a given context id. */
export interface ContextVersions {
    /** Echoed context id. */
    id: string;
    /** Every installed version the caller may use, sorted highest-first. */
    versions: string[];
}

/** Component reference echoed in a `ContextDescription`. */
export interface ContextComponentDescriptor {
    /** Component id from the context declaration. */
    id: string;
    /** Requested version literal (concrete semver or 'latest'). */
    version: string;
    /** Concrete version after `latest` resolution. */
    resolvedVersion: string;
    /** Layers nested beneath this component, in composition order. */
    layers?: ContextComponentDescriptor[];
}

/** Response body for GET /v1/ctx/{ctxId}/{version}: decomposed context. */
export interface ContextDescription {
    /** Context id. */
    id: string;
    /** Concrete context version after `latest` resolution. */
    version: string;
    /** Optional human-readable description copied from the declaration. */
    description?: string;
    /** The composed scheme (base of the layer stack). */
    scheme: ContextComponentDescriptor;
    /**
     * Every scheme this Context holds, primary first, each with the selector
     * that addresses it.
     *
     * The scheme sub-resources under this Context take `?scheme={selector}`,
     * and this is where the valid values come from. `scheme` above answers a
     * different question: it names the component the Context resolved and the
     * layers stacked on it, which is provenance rather than a selector.
     */
    schemes: ContextSchemeDescriptor[];
    /** Guide components in precedence order, or omitted when none. */
    guides?: ContextComponentDescriptor[];
    /**
     * Access policy component, or omitted when the context defines no access
     * doc.
     */
    access?: ContextComponentDescriptor;
    /**
     * Crosswalk components in declaration order, or omitted when the context
     * declares none. A crosswalk the context follows at `latest` reports here
     * the concrete version that answered. This is provenance; the source and
     * target schemes and the reviewed mappings are on `crosswalk/describe`.
     */
    crosswalks?: ContextComponentDescriptor[];
}
