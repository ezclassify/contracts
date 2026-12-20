import type { RouteDecl } from './types.js';
import { payloadTooLarge } from './deployment-bounds.js';
import { schemeSelector } from './scheme-selector.js';
import type {
    ContextSchemeSuggestResult,
    ContextSchemeSuggestRequest,
} from '../wire.js';

/**
 * POST /v1/ctx/:ctxId/:version/scheme/suggest: suggest concept completions for
 * a partial marking.
 */
export const decl: RouteDecl<
    ContextSchemeSuggestRequest,
    ContextSchemeSuggestResult
> = {
    operationId: 'ctxSchemeSuggest',
    method: 'POST',
    path: '/v1/ctx/:ctxId/:version/scheme/suggest',
    summary: 'Suggest marking completions in a context',
    description:
        'Returns concept suggestions for a partial marking input within the context\'s composed scheme: the options only. Whether the marking stands is what validate and process answer. The :version segment may be omitted to default to "latest".',
    tags: ['context', 'scheme'],
    pathParams: ['ctxId', 'version'],
    queryParams: [schemeSelector],
    errorResponses: [
        {
            status: 400,
            ref: 'BadRequest',
            description:
                'Invalid or missing request fields; a request that carries both `marking` and `assertions`, or neither; `inputFormat` sent with `assertions`; or an `inputFormat` or `outputFormat` the scheme does not declare.',
        },
        { status: 404, ref: 'NotFound' },
        payloadTooLarge,
        { status: 500, ref: 'InternalError' },
    ],
    requestSchema: { ref: 'ContextSchemeSuggestRequest' },
    requestExample: { marking: '' },
    responseDescription: 'Suggestion result',
    responseSchema: { ref: 'ContextSchemeSuggestResult' },
} as const;
