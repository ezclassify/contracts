/**
 * The warnings a scheme's author expects, listed in `accepted_warnings`.
 *
 * Accepting a warning changes where a check reports it and nothing else. The
 * plan walker decides which warnings can be accepted, by giving them a `place`;
 * this module compares places with entries and never reads a path.
 */
import { PLAN_DIAGNOSTICS } from './plan.mjs';

/** The warnings an entry may name. */
const ACCEPTABLE = Object.freeze([
    PLAN_DIAGNOSTICS.UNBOUND_TIER_VIEW,
    PLAN_DIAGNOSTICS.RESERVED_LITERAL_COLLISION,
]);

/**
 * Report each entry that names something other than a warning that can be
 * accepted. The schema refuses the same entries, in words that do not say what
 * may be named.
 *
 * Safe to run on a document the schema has not accepted.
 *
 * @param {unknown} document A parsed scheme document (`{ scheme: ... }`).
 * @returns {{ id: string; path: string; message: string }[]}
 */
export function acceptedWarningDiagnostics(document) {
    const entries = document?.scheme?.accepted_warnings;
    if (!Array.isArray(entries)) return [];
    return entries.flatMap((entry, index) => {
        const named = entry?.warning;
        if (typeof named !== 'string' || ACCEPTABLE.includes(named)) return [];
        return [
            {
                id: 'accepted-warning/not-acceptable',
                path: `/scheme/accepted_warnings/${index}/warning`,
                message: `${JSON.stringify(named)} cannot be accepted. A scheme can accept only these warnings: ${ACCEPTABLE.map((id) => JSON.stringify(id)).join(', ')}. Remove this entry.`,
            },
        ];
    });
}

/** Whether an entry covers a warning. */
function covers(entry, { id, place }) {
    return (
        entry.warning === id &&
        entry.category === place.category &&
        entry.tier === place.tier &&
        (entry.format === undefined || entry.format === place.format)
    );
}

/**
 * Split a valid scheme's warnings into those to show and those its author
 * accepted. Both keep the order they were found in. The last entry that covers
 * a warning gives the reason.
 *
 * @param {object} document A parsed scheme document the schema accepts.
 * @param {object[]} warnings The warnings found in it.
 * @returns {{ warnings: object[]; accepted: object[] }}
 */
export function acceptWarnings(document, warnings) {
    const entries = document.scheme.accepted_warnings ?? [];
    const kept = [];
    const accepted = [];
    for (const warning of warnings) {
        const at = warning.place
            ? entries.findLastIndex((entry) => covers(entry, warning))
            : -1;
        if (at === -1) kept.push(warning);
        else
            accepted.push({
                ...warning,
                reason: entries[at].reason,
                acceptedAt: `/scheme/accepted_warnings/${at}`,
            });
    }
    return { warnings: kept, accepted };
}
