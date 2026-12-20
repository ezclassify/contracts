import type { RouteDecl } from './types.js';
import { payloadTooLarge } from './deployment-bounds.js';
import type {
    ContextAccessRequirementsResult,
    ContextAccessDescribeRequirementsRequest,
} from '../wire.js';

/**
 * POST /v1/ctx/:ctxId/:version/access/describe-requirements: describe access
 * requirements for a marking in a context.
 */
export const decl: RouteDecl<
    ContextAccessDescribeRequirementsRequest,
    ContextAccessRequirementsResult
> = {
    operationId: 'ctxAccessDescribeRequirements',
    method: 'POST',
    path: '/v1/ctx/:ctxId/:version/access/describe-requirements',
    summary: 'Describe access requirements for a target in a context',
    description:
        'Describes requirements imposed by immutable policy for a trusted target supplied as `marking`, structured `assertions`, or both. Both target forms are normalized through the same Context scheme path used by access check. These are policy requirements for the supplied target, not remediation instructions and not advice to change immutable `userAttributes`. A call that reaches the deployment\'s work ceiling is refused with 413 and code `WORK_LIMIT`, never answered with a partial list, and a body over the deployment\'s size limit is refused with 413 and code `BODY_LIMIT`.',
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
    requestSchema: { ref: 'ContextAccessDescribeRequirementsRequest' },
    requestExample: { marking: 'LEVEL-HIGH' },
    responseDescription: 'Resolved Context access requirements',
    responseSchema: { ref: 'ContextAccessRequirementsResult' },
} as const;
