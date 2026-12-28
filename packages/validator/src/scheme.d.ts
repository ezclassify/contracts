import type { DocumentValidationResult } from './validation-result.js';

/**
 * Validate a parsed scheme document: its schema shape and rule checks, then,
 * when those pass, the compiled plan of its formats. A layer's formats may name
 * what its base declares, which the runtime resolves on the composed scheme.
 *
 * @param document - A parsed scheme document, `{ scheme: ... }`
 * @returns Errors and warnings from every check that ran, and the warnings the
 *   scheme accepts
 */
export function validateSchemeDocument(
    document: unknown,
): DocumentValidationResult<'scheme'>;

/**
 * Validate a parsed scheme document's schema shape and rule checks only,
 * without compiling its formats.
 *
 * @param document - A parsed scheme document, `{ scheme: ... }`
 * @returns The schema and rule errors; the other lists are always empty
 */
export function validateSchemeShape(
    document: unknown,
): DocumentValidationResult<'scheme'>;
