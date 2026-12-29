/** A document or a declaration whose author can explain a design decision. */
export interface Documented {
    /**
     * Plain text for other authors explaining why this declaration was made.
     * The note travels with the document, including on export. It has no effect
     * on evaluation and is separate from guidance shown to end users.
     */
    documentation?: string;
}

/**
 * A declaration that reads as a name and a sentence wherever a tool shows it.
 * Neither field affects a result. Where one is absent, tools show the id.
 */
export interface Explained {
    /** Short human-readable name, e.g. `Has a recipient`. */
    name?: string;
    /**
     * One sentence saying what the declaration does or tests, e.g.
     * `The marking names at least one recipient.`
     */
    explanation?: string;
}
