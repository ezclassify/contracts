import type { RouteDecl } from './types.js';
import type {
    ContextDocumentDecisionResult,
    CtxDocumentDecisionRequest,
} from '../wire.js';
import { documentRouteErrors } from './document-route-errors.js';
import { deploymentBounds } from './deployment-bounds.js';

/**
 * POST /v1/ctx/:ctxId/:version/document/decision: record one decision on a
 * guide finding and audit the document with it applied.
 */
export const decl: RouteDecl<
    CtxDocumentDecisionRequest,
    ContextDocumentDecisionResult
> = {
    operationId: 'ctxDocumentDecision',
    method: 'POST',
    path: '/v1/ctx/:ctxId/:version/document/decision',
    summary: 'Record a decision on a guide finding in a context',
    description:
        'Applies one analyst decision to a guide finding and answers with the audit of the document that decision leads to, as `document/audit` would for the same document with the decision added. `determination` replaces any determination on the same finding. A determination on a finding the document does not hold is refused with 400 `INVALID_INPUT` and `detail.reason` set to `unknown-finding`. The operation `document/audit` ignores such a determination instead. A `documentDate` that is not a real calendar date, an `actor` whose `id` or `name` is empty after trimming or holds a control character or line break, and a `reason` holding a control character other than a line break or tab are refused with 400 `INVALID_INPUT` and `detail.reason` set to `invalid-document-date`, `invalid-actor` and `invalid-reason` respectively. A runtime with an administrative audit log writes the decision there before it answers and reports `recorded: true`; one without a log answers `recorded: false`, and a runtime that has a log but could not write the record answers 500 rather than claim it. The record is always returned in full, whatever the response profile, and when `recorded` is false it is what the runtime would keep. It holds the person deciding, the rule and its reference, the passage the finding was found in, the matched text, the document date and digest, and the marking the decision led to. `actor` is the person as the host identified them: the runtime does not verify it, and its own audit entry for the decision also binds the authenticated caller. It is a REST operation only and is not offered as an MCP tool. The standard response profile is the default. ' +
        deploymentBounds,
    tags: ['context', 'document'],
    pathParams: ['ctxId', 'version'],
    errorResponses: documentRouteErrors,
    requestSchema: { ref: 'CtxDocumentDecisionRequest' },
    requestExample: {
        text: 'Document body text here.',
        documentDate: '2026-12-05',
        actor: {
            id: 'jrivera@agency.example',
            name: 'J. Rivera, Program Analyst',
        },
        determination: {
            findingId:
                'sha256:9f1c0a6d2b7e4f83a5c1d9e07b3a62f48c5d1e9a7b0364f2d8c6a1e5b9f30472',
            decision: 'accepted',
        },
        responseProfile: 'standard',
    },
    responseDescription: 'Resolved Context document decision result',
    responseSchema: { ref: 'ContextDocumentDecisionResult' },
} as const;
