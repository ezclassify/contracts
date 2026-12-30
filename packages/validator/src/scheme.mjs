import {
    acceptWarnings,
    acceptedWarningDiagnostics,
} from './accepted-warnings.mjs';
import validate from './generated/scheme.validator.mjs';
import { compilePlan } from './plan.mjs';
import { schemaErrors } from './raw-validation.mjs';
import { ruleDiagnostics, valuesOfDiagnostics } from './rules.mjs';

/**
 * Validate a parsed scheme against the canonical schema and authored-format
 * plan rules, without Node.js or runtime code generation.
 */
export function validateSchemeDocument(document) {
    const result = validateSchemeShape(document);
    const { errors, warnings } = result;
    if (errors.length > 0) return result;

    errors.push(...valuesOfDiagnostics(document));
    const plan = compilePlan(document);
    for (const entry of plan.diagnostics) {
        const target = entry.severity === 'warning' ? warnings : errors;
        const { severity, ...issue } = entry;
        target.push(issue);
    }
    // An invalid document accepts nothing, so its warnings all stay in view.
    if (errors.length > 0) return { ...result, ok: false };
    return { ...result, ...acceptWarnings(document, warnings) };
}

/**
 * Validate schema shape without compiling the scheme's formats.
 *
 * Shape includes the rule checks: a rule whose fields combine into something
 * the engine refuses is reported here, with a message that names the fix, and
 * so is an entry of `accepted_warnings` that names a finding no scheme can
 * accept.
 */
export function validateSchemeShape(document) {
    const errors = [
        ...schemaErrors(validate, document),
        ...ruleDiagnostics(document),
        ...acceptedWarningDiagnostics(document),
    ];
    return {
        ok: errors.length === 0,
        kind: 'scheme',
        errors,
        warnings: [],
        accepted: [],
    };
}
