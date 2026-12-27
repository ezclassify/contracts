import type { RouteDecl } from './types.js';
import { payloadTooLarge } from './deployment-bounds.js';
import type {
    ContextAccessDecisionResult,
    ContextAccessCheckRequest,
} from '../wire.js';

/**
 * POST /v1/ctx/:ctxId/:version/access/check: evaluate access decision in a
 * context.
 */
export const decl: RouteDecl<
    ContextAccessCheckRequest,
    ContextAccessDecisionResult
> = {
    operationId: 'ctxAccessCheck',
    method: 'POST',
    path: '/v1/ctx/:ctxId/:version/access/check',
    summary: 'Check access decision in a context',
    description:
        'Evaluates the context\'s access policy against a TARGET (a `marking` string or its structured `assertions` form, merged when both are given) and the SUBJECT (`userAttributes`), with optional comparison `environment`. When decision audit is enabled, configured JSON Pointer paths select required user and resource identifiers from `environment`. Text that does not read as one complete valid marking is refused with 400, and so is any assertion marked `refused`, which came from such a marking. An empty `assertions` array is a blank marking and carries no such mark, so check `valid` on the result the facts came from, or send the marking text. The :version segment may be omitted to default to "latest". A call that reaches the deployment\'s work ceiling is refused with 413 and code `WORK_LIMIT`, never answered as a denial, so `granted: false` always means a rule denied. A body over the deployment\'s size limit is refused with 413 and code `BODY_LIMIT`.',
    tags: ['context', 'access'],
    pathParams: ['ctxId', 'version'],
    errorResponses: [
        { status: 400, ref: 'BadRequest' },
        { status: 404, ref: 'NotFound' },
        {
            status: 422,
            ref: 'UnprocessableEntity',
            description: '`MISSING_COMPONENT` means the Context has no access policy.',
        },
        payloadTooLarge,
        { status: 500, ref: 'InternalError' },
    ],
    requestSchema: { ref: 'ContextAccessCheckRequest' },
    requestExample: {
        marking: 'LEVEL-HIGH',
        userAttributes: { clearance: 'high' },
        environment: {
            audit: { userId: 'user-123', resourceId: 'record-12345' },
        },
    },
    responseDescription: 'Resolved Context access decision',
    responseSchema: { ref: 'ContextAccessDecisionResult' },
} as const;
