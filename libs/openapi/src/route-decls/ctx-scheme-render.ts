import type { RouteDecl } from './types.js';
import { payloadTooLarge } from './deployment-bounds.js';
import { schemeSelector } from './scheme-selector.js';
import type {
    ContextSchemeRenderRequest,
    ContextSchemeRenderResult,
} from '../wire.js';

/**
 * POST /v1/ctx/:ctxId/:version/scheme/render: render assertions to a marking
 * string using the context's composed scheme.
 */
export const decl: RouteDecl<
    ContextSchemeRenderRequest,
    ContextSchemeRenderResult
> = {
    operationId: 'ctxSchemeRender',
    method: 'POST',
    path: '/v1/ctx/:ctxId/:version/scheme/render',
    summary: 'Render assertions in a context',
    description:
        'Renders assertions to a marking string using the context\'s composed scheme. To show an unfinished marking, use the process operation: this one refuses assertions marked `refused`. The :version segment may be omitted to default to "latest"; the resolved version is returned in the X-EzClassify-Resolved-Version response header.',
    tags: ['context', 'scheme'],
    pathParams: ['ctxId', 'version'],
    queryParams: [schemeSelector],
    errorResponses: [
        {
            status: 400,
            ref: 'BadRequest',
            description:
                'Invalid or missing request fields, or an `outputFormat` the scheme does not declare.',
        },
        { status: 404, ref: 'NotFound' },
        payloadTooLarge,
        { status: 500, ref: 'InternalError' },
    ],
    requestSchema: { ref: 'ContextSchemeRenderRequest' },
    responseDescription: 'Rendered marking',
    responseSchema: { ref: 'ContextSchemeRenderResult' },
} as const;
