import type { RouteDecl } from './types.js';
import { schemeSelector } from './scheme-selector.js';
import type { ContextSchemeViewResult } from '../wire.js';

/**
 * GET /v1/ctx/:ctxId/:version/scheme/view: structural view of the context's
 * composed scheme.
 */
export const decl: RouteDecl<undefined, ContextSchemeViewResult> = {
    operationId: 'ctxSchemeView',
    method: 'GET',
    path: '/v1/ctx/:ctxId/:version/scheme/view',
    summary: 'Build scheme structural view in a context',
    description:
        'Returns a categorized structural view of the context\'s composed scheme (base + layers), suitable for rendering a picker UI. The :version segment may be omitted to default to "latest"; the resolved version is returned in the X-EzClassify-Resolved-Version response header.',
    tags: ['context', 'scheme'],
    pathParams: ['ctxId', 'version'],
    queryParams: [schemeSelector],
    errorResponses: [
        { status: 400, ref: 'BadRequest' },
        { status: 404, ref: 'NotFound' },
        { status: 500, ref: 'InternalError' },
    ],
    responseDescription: 'Scheme view',
    responseSchema: { ref: 'ContextSchemeViewResult' },
} as const;
