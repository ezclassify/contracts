import type { RouteDecl } from './types.js';
import { deploymentBounds, payloadTooLarge } from './deployment-bounds.js';
import { schemeSelector } from './scheme-selector.js';
import type {
    ContextSchemeExplainResult,
    ContextSchemeExplainRequest,
} from '../wire.js';

/**
 * POST /v1/ctx/:ctxId/:version/scheme/explain: the step-by-step trace of how
 * the context's composed scheme settles a marking.
 */
export const decl: RouteDecl<
    ContextSchemeExplainRequest,
    ContextSchemeExplainResult
> = {
    operationId: 'ctxSchemeExplain',
    method: 'POST',
    path: '/v1/ctx/:ctxId/:version/scheme/explain',
    summary: 'Explain how a marking is processed in a context',
    description:
        'Processes the input exactly as the process operation does and returns the trace of that processing instead of its result: what was read, what was repaired, what the scheme\'s rules inferred, what was found wrong, and what was written. Use it to answer why a marking came out the way it did. The :version segment may be omitted to default to "latest"; the resolved version is returned in the X-EzClassify-Resolved-Version response header. ' + deploymentBounds,
    tags: ['context', 'scheme'],
    pathParams: ['ctxId', 'version'],
    queryParams: [schemeSelector],
    errorResponses: [
        {
            status: 400,
            ref: 'BadRequest',
            description:
                'Invalid or missing request fields, or an `inputFormat` or `outputFormat` the scheme does not declare.',
        },
        { status: 404, ref: 'NotFound' },
        payloadTooLarge,
        { status: 500, ref: 'InternalError' },
    ],
    requestSchema: { ref: 'ContextSchemeExplainRequest' },
    requestExample: { marking: 'EXAMPLE-HIGH' },
    responseDescription: 'Explanation trace',
    responseSchema: { ref: 'ContextSchemeExplainResult' },
} as const;
