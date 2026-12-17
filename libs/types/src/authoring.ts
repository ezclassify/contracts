/** A document or a declaration whose author can explain a design decision. */
export interface Documented {
    /**
     * Plain text for other authors explaining why this declaration was made.
     * The note travels with the document, including on export. It has no effect
     * on evaluation and is separate from guidance shown to end users.
     */
    documentation?: string;
}
