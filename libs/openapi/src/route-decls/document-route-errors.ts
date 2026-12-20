import type { RouteErrorResponse } from './types.js';
import { payloadTooLarge } from './deployment-bounds.js';

const invalidDocument =
    '`INVALID_INPUT` covers malformed requests. For a document error, `detail.reason` can identify blank text (`empty-document`), a bad date (`invalid-document-date`), invalid actor details (`invalid-actor`) or a determination note with a forbidden control character (`invalid-reason`). ' +
    'Accepting and rejecting the same finding gives `conflicting-guide-determination`. Conflicting values for one manual selection give `conflicting-manual-selection`. A selection citing only evidence already nominated by the same rule gives `manual-selection-duplicates-finding`. A selection must cite evidence.';

/** Only the decision operation requires the named finding to exist. */
export function documentRouteErrors(
    operation: 'audit' | 'decision',
): readonly RouteErrorResponse[] {
    return [
        {
            status: 400,
            ref: 'BadRequest',
            description:
                invalidDocument +
                (operation === 'decision'
                    ? ' A new determination that names a finding absent from the document gives `unknown-finding`.'
                    : ' The audit ignores determinations for absent findings.'),
        },
        { status: 404, ref: 'NotFound' },
        {
            status: 409,
            ref: 'Conflict',
            description:
                '`CONFLICT` with `detail.reason` set to `stale-manual-selection`. Check the document digest, rule, evidence and selection reason. A blank selection reason also counts as stale.',
        },
        payloadTooLarge,
        { status: 500, ref: 'InternalError' },
    ];
}
