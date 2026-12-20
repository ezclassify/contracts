import type { RouteDecl } from './types.js';
import { deploymentBounds, payloadTooLarge } from './deployment-bounds.js';
import { schemeSelector } from './scheme-selector.js';
import type {
    ContextSchemeProcessResult,
    ContextSchemeProcessRequest,
} from '../wire.js';

/**
 * POST /v1/ctx/:ctxId/:version/scheme/process: process a marking using the
 * context's composed scheme, for someone writing it.
 */
export const decl: RouteDecl<
    ContextSchemeProcessRequest,
    ContextSchemeProcessResult
> = {
    operationId: 'ctxSchemeProcess',
    method: 'POST',
    path: '/v1/ctx/:ctxId/:version/scheme/process',
    summary: 'Process a marking in a context',
    description:
        'The author\'s call. Reads `marking` text, chosen `assertions` or both against the context\'s composed scheme (base + layers), settles it, and returns everything validate returns plus what an author needs: the corrections to the text, verified fixes that clear one or more errors without introducing any, the outputs named in `outputs` and, when `suggestFor` names categories, the picker options for them. The :version segment may be omitted to default to "latest"; the resolved version is returned in the X-EzClassify-Resolved-Version response header. ' + deploymentBounds,
    tags: ['context', 'scheme'],
    pathParams: ['ctxId', 'version'],
    queryParams: [schemeSelector],
    errorResponses: [
        {
            status: 400,
            ref: 'BadRequest',
            description:
                'Invalid or missing request fields, or an `inputFormat`, an `outputFormat`, an `outputs` address or a `suggestFor` category the scheme does not declare.',
        },
        { status: 404, ref: 'NotFound' },
        payloadTooLarge,
        { status: 500, ref: 'InternalError' },
    ],
    requestSchema: { ref: 'ContextSchemeProcessRequest' },
    requestExample: { marking: 'EXAMPLE-HIGH' },
    responseDescription: 'Processing result',
    responseSchema: { ref: 'ContextSchemeProcessResult' },
} as const;
