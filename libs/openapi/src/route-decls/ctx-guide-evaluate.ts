import type { RouteDecl } from './types.js';
import { payloadTooLarge } from './deployment-bounds.js';
import type {
    ContextGuideEvaluationResult,
    ContextGuideEvaluateRequest,
} from '../wire.js';

/**
 * POST /v1/ctx/:ctxId/:version/guide/evaluate: evaluate one guide's selected
 * rules, or roll up a selection that spans the context's guides.
 */
export const decl: RouteDecl<
    ContextGuideEvaluateRequest,
    ContextGuideEvaluationResult
> = {
    operationId: 'ctxGuideEvaluate',
    method: 'POST',
    path: '/v1/ctx/:ctxId/:version/guide/evaluate',
    summary: 'Evaluate selected guide rules in a context',
    description:
        "Group selected rule IDs by guide in `selections`. An empty `ruleIds` array selects no rules for that named guide. Two guides can use the same rule ID independently. Each guide evaluates its own selected rules, with its own dependencies and overrides, and the outcomes are rolled up per target scheme. No guide overrides or depends on another. Returns the engine's structured evaluation result.",
    tags: ['context', 'guide'],
    pathParams: ['ctxId', 'version'],
    errorResponses: [
        {
            status: 400,
            ref: 'BadRequest',
            description:
                'Invalid or missing request fields or a rule that cannot be selected in the named guide.',
        },
        {
            status: 404,
            ref: 'NotFound',
            description:
                'Context or version not found, or the Context has no guide with a `guideId` the request names, which carries `NOT_FOUND` with `detail.resource.kind` set to `guide`.',
        },
        {
            status: 422,
            ref: 'UnprocessableEntity',
            description: '`MISSING_COMPONENT` means a selection names a guide and the Context has no guides.',
        },
        payloadTooLarge,
        { status: 500, ref: 'InternalError' },
    ],
    requestSchema: { ref: 'ContextGuideEvaluateRequest' },
    requestExample: {
        selections: [
            { guideId: 'my-guide', ruleIds: ['rule-001', 'rule-003'] },
        ],
    },
    responseDescription: 'Guide evaluation result',
    responseSchema: { ref: 'ContextGuideEvaluationResult' },
} as const;
