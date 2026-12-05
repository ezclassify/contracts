import type { RouteDecl } from './types.js';
import type {
    ContextDocumentDecisionResult,
    CtxDocumentDecisionRequestBody,
} from '../wire.js';
import { documentRouteErrors } from './document-route-errors.js';
import { deploymentBounds } from './deployment-bounds.js';

/**
 * POST /v1/ctx/:ctxId/:version/document/decision: record one decision on a
 * guide finding and audit the document with it applied.
 */
export const decl: RouteDecl<
    CtxDocumentDecisionRequestBody,
    ContextDocumentDecisionResult
> = {
    operationId: 'ctxDocumentDecision',
    method: 'POST',
    path: '/v1/ctx/:ctxId/:version/document/decision',
    summary: 'Record a decision on a guide finding in a context',
    description:
        'Applies one analyst decision to a guide finding and answers with the audit of the document that decision leads to, as `document/audit` would for the same document with the decision added. `decision` replaces any determination on the same finding. A runtime with an administrative audit log writes the decision there before it answers and reports `recorded: true`; one without a log answers `recorded: false`, and a runtime that has a log but could not write the record answers 500 rather than claim it. The record holds the person deciding, the rule and its reference, the passage the finding was found in, the matched text, the document date and digest, and the marking the decision led to. It is a REST operation only and is not offered as an MCP tool. The standard response profile is the default. ' +
        deploymentBounds,
    tags: ['context', 'document'],
    pathParams: ['ctxId', 'version'],
    errorResponses: documentRouteErrors,
    requestSchema: { ref: 'CtxDocumentDecisionRequestBody' },
    requestExample: {
        text: 'Document body text here.',
        documentDate: '2026-12-05',
        actor: {
            id: 'jrivera@agency.example',
            name: 'J. Rivera, Program Analyst',
        },
        decision: {
            findingId:
                'sha256:9f1c0a6d2b7e4f83a5c1d9e07b3a62f48c5d1e9a7b0364f2d8c6a1e5b9f30472',
            decision: 'accepted',
        },
        responseProfile: 'standard',
    },
    responseDescription: 'Resolved Context document decision result',
    responseSchema: { ref: 'ContextDocumentDecisionResult' },
} as const;
