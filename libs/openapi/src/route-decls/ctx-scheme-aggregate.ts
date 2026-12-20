import type { RouteDecl } from './types.js';
import { deploymentBounds, payloadTooLarge } from './deployment-bounds.js';
import { schemeSelector } from './scheme-selector.js';
import type {
    ContextSchemeAggregateResult,
    ContextSchemeAggregateRequest,
} from '../wire.js';

/**
 * POST /v1/ctx/:ctxId/:version/scheme/aggregate: aggregate markings
 * using the context's scheme.
 */
export const decl: RouteDecl<
    ContextSchemeAggregateRequest,
    ContextSchemeAggregateResult
> = {
    operationId: 'ctxSchemeAggregate',
    method: 'POST',
    path: '/v1/ctx/:ctxId/:version/scheme/aggregate',
    summary: 'Aggregate markings in a context',
    description:
        'Rolls up the contributors into a whole. Supply exactly one of `markings` (strings) and `assertionSets` (a list of facts for each contributor, including values and facts from other scopes). Contributors default to wholes, such as documents in a folder. For parts of one document, set `role` to "part" and supply `document.whole` when known. The result includes `explanations` of what contributed to the rollup. The :version segment may be omitted to default to "latest". ' + deploymentBounds,
    tags: ['context', 'scheme'],
    pathParams: ['ctxId', 'version'],
    queryParams: [schemeSelector],
    errorResponses: [
        {
            status: 400,
            ref: 'BadRequest',
            description:
                'Invalid or missing request fields; a request that carries both `markings` and `assertionSets`, or neither; `inputFormat` sent with `assertionSets`; or an `inputFormat` or `outputFormat` the scheme does not declare.',
        },
        { status: 404, ref: 'NotFound' },
        payloadTooLarge,
        { status: 500, ref: 'InternalError' },
    ],
    requestSchema: { ref: 'ContextSchemeAggregateRequest' },
    requestExample: { markings: ['LEVEL-A', 'LEVEL-B'] },
    responseDescription: 'Aggregation result',
    responseSchema: { ref: 'ContextSchemeAggregateResult' },
} as const;
