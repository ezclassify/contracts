/**
 * Checks on a scheme's rules that the schema cannot state in a way an author
 * can act on.
 *
 * The schema accepts a rule whose fields have the right types. Some rules are
 * still wrong in a way only the combination of fields shows, and the generic
 * schema message ("must have required property") would not say what the author
 * most likely meant. Those are reported here, by stable id, with a message that
 * names the fix.
 */

/** Every diagnostic the rule checks can report. */
export const RULE_DIAGNOSTICS = Object.freeze({
    /**
     * A `restrict` rule names no `category`. `restrict` says which values one
     * category may hold, so without the category it says nothing. A rule that
     * asks for at least one of its targets is a `require_any`.
     */
    RESTRICT_WITHOUT_CATEGORY: 'rule/restrict-without-category',
    /** A `require` rule names a `category`. `require` only checks. */
    REQUIRE_WITH_CATEGORY: 'rule/require-with-category',
    /** An `add` rule names no `category`, so it does not say where to add. */
    ADD_WITHOUT_CATEGORY: 'rule/add-without-category',
    /** An `add` rule runs only in contexts where nothing is added. */
    ADD_WHERE_NOTHING_IS_ADDED: 'rule/add-where-nothing-is-added',
    /** Rule ids beginning with `_` are reserved for the engine. */
    RESERVED_ID: 'rule/reserved-id',
});

/** The contexts in which an `add` rule puts its targets in. */
const ADDING_PHASES = ['pre-merge', 'post-merge'];

/** Whether a rule's `phases` leave out every context that adds values. */
const addsNothing = (rule) =>
    Array.isArray(rule.phases) &&
    !rule.phases.some((phase) => ADDING_PHASES.includes(phase));

/** The prefix reserved for engine ids. */
const ENGINE_ID_PREFIX = '_';

/**
 * Report what is wrong with the rules of a scheme document.
 *
 * Reads `scheme.rules` only and ignores anything that is not a rule object, so
 * it is safe to run on a document the schema has not accepted; the schema
 * reports the shape errors.
 *
 * @param {unknown} document A parsed scheme document (`{ scheme: ... }`).
 * @returns {{ id: string; path: string; message: string }[]}
 */
export function ruleDiagnostics(document) {
    const rules = document?.scheme?.rules;
    if (!Array.isArray(rules)) return [];
    const diagnostics = [];
    rules.forEach((rule, index) => {
        if (rule === null || typeof rule !== 'object') return;
        const path = `/scheme/rules/${index}`;
        const named =
            typeof rule.id === 'string' && rule.id !== ''
                ? `rule \`${rule.id}\``
                : 'this rule';
        // An id of the wrong type is a schema error, reported there.
        if (
            typeof rule.id === 'string' &&
            rule.id.startsWith(ENGINE_ID_PREFIX)
        ) {
            diagnostics.push({
                id: RULE_DIAGNOSTICS.RESERVED_ID,
                path,
                message: `${named} has an id that begins with \`${ENGINE_ID_PREFIX}\`, which is reserved for the engine. Rename the rule so its id does not begin with \`${ENGINE_ID_PREFIX}\`.`,
            });
        }
        if (rule.action === 'require' && rule.category !== undefined) {
            // Dropping the category is not offered: the rule would then accept
            // a target in any category, which can accept what it refused.
            const check =
                'use `action: require_any` with the category, and one rule for each target when all of them are needed';
            const fix = addsNothing(rule)
                ? `To check for the targets in that category, ${check}.`
                : `If the rule should put the targets in that category, use \`action: add\`. If it should only check that they are there, ${check}.`;
            diagnostics.push({
                id: RULE_DIAGNOSTICS.REQUIRE_WITH_CATEGORY,
                path,
                message: `${named} uses \`require\` with a \`category\`, but \`require\` looks in every category and never adds a value. ${fix}`,
            });
        }
        if (rule.action === 'add' && addsNothing(rule)) {
            diagnostics.push({
                id: RULE_DIAGNOSTICS.ADD_WHERE_NOTHING_IS_ADDED,
                path,
                message: `${named} uses \`add\` but its \`phases\` name neither \`pre-merge\` nor \`post-merge\`, so it would never add anything. Name one of them. To only check for the targets in that category, use \`action: require_any\` with the category, and one rule for each target when all of them are needed.`,
            });
        }
        // A named category passes here. One of the wrong type is a schema
        // error, reported there.
        if (rule.category !== undefined && rule.category !== '') return;
        if (rule.action === 'add') {
            diagnostics.push({
                id: RULE_DIAGNOSTICS.ADD_WITHOUT_CATEGORY,
                path,
                message: `${named} uses \`add\` without a \`category\`. Name the category the targets are added to. To only check that they are present, in any category, use \`action: require\`.`,
            });
        }
        if (rule.action !== 'restrict') return;
        diagnostics.push({
            id: RULE_DIAGNOSTICS.RESTRICT_WITHOUT_CATEGORY,
            path,
            message: `${named} uses \`restrict\` without a \`category\`. A \`restrict\` rule limits one category to its targets, so it must name that category. To require at least one of the targets instead, use \`action: require_any\`.`,
        });
    });
    return diagnostics;
}
