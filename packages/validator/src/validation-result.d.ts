/**
 * The kind of EzClassify document, named after the envelope key it carries at
 * its top level.
 */
export type DocumentKind =
    'access' | 'context' | 'crosswalk' | 'guide' | 'scheme';

/**
 * One problem found in a document. A schema failure carries `keyword` and
 * `params`; a rule or plan check carries a diagnostic `id` instead.
 */
export interface ValidationIssue {
    /**
     * JSON pointer to the offending value, such as `/scheme/rules/0`. Empty for
     * a problem with the document as a whole.
     */
    path: string;
    /** What is wrong, in words. */
    message: string;
    /** JSON Schema keyword that failed, such as `required` or `enum`. */
    keyword?: string;
    /** The failed keyword's parameters, such as the missing property name. */
    params?: Readonly<Record<string, unknown>>;
    /** Stable diagnostic id from a check beyond the schema. */
    id?: string;
    /**
     * What a warning is about, by id. Present only on a warning the scheme can
     * accept: an entry of `accepted_warnings` with the same category and tier
     * covers it.
     */
    place?: WarningPlace;
}

/**
 * What an acceptable warning is about. It names no position, so moving a field
 * changes the warning's `path` and not its place.
 */
export interface WarningPlace {
    /** Id of the format the warning is about. */
    format: string;
    /** Id of the category the format's field writes. */
    category: string;
    /** The tier the field's setting names, for a warning about one. */
    tier?: string;
}

/** A warning the document's author expects, with the reason they gave. */
export interface AcceptedIssue extends ValidationIssue {
    /** Stable diagnostic id of the warning. */
    id: string;
    /** What the warning is about. */
    place: WarningPlace;
    /** Why the author expects it, as written in the document. */
    reason: string;
    /** JSON pointer to the entry of `accepted_warnings` that covers it. */
    acceptedAt: string;
}

/** The result of validating a document whose kind is known. */
export interface DocumentValidationResult<K extends DocumentKind> {
    /** `true` when `errors` is empty. Warnings do not affect it. */
    ok: boolean;
    /** The kind the document was validated as. */
    kind: K;
    /** Problems that make the document invalid. */
    errors: ValidationIssue[];
    /** Problems worth knowing that do not make the document invalid. */
    warnings: ValidationIssue[];
    /**
     * Warnings the author accepted, which `warnings` leaves out. Empty when the
     * document is invalid, and for every kind but a scheme.
     */
    accepted: AcceptedIssue[];
}
