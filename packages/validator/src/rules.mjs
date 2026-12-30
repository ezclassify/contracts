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
    /**
     * A `require` rule that lists its targets names a `category`. `require`
     * only checks, and it looks in every category.
     */
    REQUIRE_WITH_CATEGORY: 'rule/require-with-category',
    /** An `add` rule names no `category`, so it does not say where to add. */
    ADD_WITHOUT_CATEGORY: 'rule/add-without-category',
    /** An `add` rule runs only in contexts where nothing is added. */
    ADD_WHERE_NOTHING_IS_ADDED: 'rule/add-where-nothing-is-added',
    /** Rule ids beginning with `_` are reserved for the engine. */
    RESERVED_ID: 'rule/reserved-id',
    /** A `target` holds more than one selector. */
    SEVERAL_SELECTORS: 'rule/several-selectors',
    /** A `target` selector is on an action that does not take it. */
    SELECTOR_NOT_TAKEN: 'rule/selector-not-taken',
    /** A `values_of` rule does not say where the values must also be. */
    VALUES_OF_WITHOUT_CATEGORY: 'rule/values-of-without-category',
    /** A `values_of` rule compares a category with itself. */
    VALUES_OF_SAME_CATEGORY: 'rule/values-of-same-category',
    /** A `values_of` rule names a category the scheme does not have. */
    VALUES_OF_UNKNOWN_CATEGORY: 'rule/values-of-unknown-category',
    /** The `category` of a `values_of` rule holds only one value. */
    VALUES_OF_SINGLE_CATEGORY: 'rule/values-of-single-category',
    /** The two categories of a `values_of` rule have no concept in common. */
    VALUES_OF_NOTHING_SHARED: 'rule/values-of-nothing-shared',
    /**
     * A concept in both categories of a `values_of` rule takes typed text,
     * which an offered fix could not carry over.
     */
    VALUES_OF_TYPED_TEXT: 'rule/values-of-typed-text',
});

/** The actions that take each selector. */
const SELECTOR_ACTIONS = Object.freeze({
    children_of: ['require_any', 'forbid', 'restrict'],
    values_of: ['require'],
});

/** The selectors a rule's `target` holds. */
const selectorsOf = ({ target }) =>
    target !== null && typeof target === 'object' && !Array.isArray(target)
        ? Object.keys(SELECTOR_ACTIONS).filter((name) =>
              Object.hasOwn(target, name),
          )
        : [];

/** Whether a value could be an id. One of the wrong type is a schema error. */
const isId = (value) => typeof value === 'string' && value !== '';

/** Names in a sentence: `a`, `b` or `c`. */
const oneOf = (names) =>
    names
        .map((name) => `\`${name}\``)
        .join(', ')
        .replace(/, (?=[^,]*$)/, ' or ');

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
        const selectors = selectorsOf(rule);
        diagnostics.push(...selectorDiagnostics(rule, selectors, named, path));
        if (
            rule.action === 'require' &&
            rule.category !== undefined &&
            !selectors.includes('values_of')
        ) {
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

/** Report a selector its rule cannot use, from the rule alone. */
function selectorDiagnostics(rule, selectors, named, path) {
    if (selectors.length === 0) return [];
    if (selectors.length > 1)
        return [
            {
                id: RULE_DIAGNOSTICS.SEVERAL_SELECTORS,
                path: `${path}/target`,
                message: `${named} has ${selectors.map((name) => `\`${name}\``).join(' and ')} in one \`target\`. A target holds one selector, so write a rule for each.`,
            },
        ];
    const [selector] = selectors;
    const actions = SELECTOR_ACTIONS[selector];
    // An action the contract does not list is a schema error.
    if (typeof rule.action === 'string' && !actions.includes(rule.action))
        return [
            {
                id: RULE_DIAGNOSTICS.SELECTOR_NOT_TAKEN,
                path: `${path}/target`,
                message: `${named} uses \`${selector}\` with \`${rule.action}\`, which does not take it. Use \`${selector}\` with ${oneOf(actions)}, or list the targets.`,
            },
        ];
    if (selector !== 'values_of') return [];
    const source = rule.target.values_of;
    if (rule.category === undefined || rule.category === '')
        return [
            {
                id: RULE_DIAGNOSTICS.VALUES_OF_WITHOUT_CATEGORY,
                path,
                message: `${named} uses \`values_of\` without a \`category\`. Name the category that must also hold ${isId(source) ? `the values of \`${source}\`` : 'those values'}.`,
            },
        ];
    if (rule.category === source)
        return [
            {
                id: RULE_DIAGNOSTICS.VALUES_OF_SAME_CATEGORY,
                path: `${path}/category`,
                message: `${named} requires the values of \`${source}\` in \`${source}\`, which always holds them. Name a different \`category\`.`,
            },
        ];
    return [];
}

/**
 * Report a `values_of` rule whose two categories cannot do what it asks.
 *
 * A layer may name a category it inherits, so a layer is not checked. A concept
 * import may supply a concept both categories hold, so a scheme with imports is
 * not told that nothing is shared. A runtime checks both on the composed
 * scheme.
 *
 * @param {object} document A parsed scheme document the schema accepts.
 * @returns {{ id: string; path: string; message: string }[]}
 */
export function valuesOfDiagnostics(document) {
    const { scheme } = document;
    if (scheme.type === 'layer') return [];
    const categories = new Map(
        (scheme.data?.categories ?? []).map((one) => [one.id, one]),
    );
    const concepts = scheme.data?.concepts ?? [];
    const imports = (scheme.data?.concept_imports ?? []).length > 0;
    const diagnostics = [];
    (scheme.rules ?? []).forEach((rule, index) => {
        if (!selectorsOf(rule).includes('values_of')) return;
        const path = `/scheme/rules/${index}`;
        const named = `rule \`${rule.id}\``;
        const source = rule.target.values_of;
        const { category } = rule;
        const unknown = [
            [source, `${path}/target/values_of`],
            [category, `${path}/category`],
        ].filter(([id]) => !categories.has(id));
        for (const [id, at] of unknown)
            diagnostics.push({
                id: RULE_DIAGNOSTICS.VALUES_OF_UNKNOWN_CATEGORY,
                path: at,
                message: `${named} names \`${id}\`, which is not a category of this scheme.`,
            });
        if (unknown.length > 0) return;
        if (categories.get(category).single === true)
            diagnostics.push({
                id: RULE_DIAGNOSTICS.VALUES_OF_SINGLE_CATEGORY,
                path: `${path}/category`,
                message: `${named} requires the values of \`${source}\` in \`${category}\`, which holds only one value. Name a category that can hold several.`,
            });
        const shared = concepts.filter((concept) =>
            [source, category].every((id) => concept.categories?.includes(id)),
        );
        if (shared.length === 0 && !imports)
            diagnostics.push({
                id: RULE_DIAGNOSTICS.VALUES_OF_NOTHING_SHARED,
                path,
                message: `${named} requires the values of \`${source}\` in \`${category}\`, but no concept belongs to both. Add \`${category}\` to the \`categories\` of the concepts that can be in either.`,
            });
        for (const concept of shared.filter((one) => one.text_input))
            diagnostics.push({
                id: RULE_DIAGNOSTICS.VALUES_OF_TYPED_TEXT,
                path,
                message: `${named} requires the values of \`${source}\` in \`${category}\`, and \`${concept.id}\` belongs to both and takes typed text. A fix adds a concept and could not carry the text, so \`${concept.id}\` can belong to only one of them.`,
            });
    });
    return diagnostics;
}
