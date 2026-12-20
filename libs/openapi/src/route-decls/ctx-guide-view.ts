import type { RouteDecl } from './types.js';
import type { ContextGuideViewResult } from '../wire.js';

/**
 * GET /v1/ctx/:ctxId/:version/guide/view: structural view of the context-bound
 * guide.
 */
export const decl: RouteDecl<undefined, ContextGuideViewResult> =
    {
        operationId: 'ctxGuideView',
        method: 'GET',
        path: '/v1/ctx/:ctxId/:version/guide/view',
        summary: 'Build guide structural view in a context',
        description:
            'Returns a structural view of the context-bound guide (categories, rule index, outcomes) suitable for rendering a picker UI. Name a guide with the `guideId` query parameter when the context has more than one; without it the first guide answers.',
        tags: ['context', 'guide'],
        pathParams: ['ctxId', 'version'],
        queryParams: [
            {
                name: 'guideId',
                description:
                    'Id of the guide to view, when the context holds more than one. Omitted, the first guide. An id the context does not hold, a blank one included, answers 404 with code `NOT_FOUND` and `detail.resource.kind` set to `guide`. The first guide cannot substitute for an unknown guide.',
                required: false,
                schema: 'string',
            },
        ],
        errorResponses: [
            { status: 400, ref: 'BadRequest' },
            {
                status: 404,
                ref: 'NotFound',
                description:
                    'Context or version not found, or the Context has no guide with that `guideId`, which carries `NOT_FOUND` with `detail.resource.kind` set to `guide`.',
            },
            {
                status: 422,
                ref: 'UnprocessableEntity',
                description: '`MISSING_COMPONENT` means the Context has no guides.',
            },
            { status: 500, ref: 'InternalError' },
        ],
        responseDescription: 'Guide view',
        responseSchema: { ref: 'ContextGuideViewResult' },
    } as const;
