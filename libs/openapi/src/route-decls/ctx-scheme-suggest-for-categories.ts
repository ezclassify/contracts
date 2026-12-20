import type { RouteDecl } from './types.js';
import { payloadTooLarge } from './deployment-bounds.js';
import { schemeSelector } from './scheme-selector.js';
import type {
    ContextSchemeSuggestForCategoriesResult,
    ContextSchemeSuggestForCategoriesRequest,
} from '../wire.js';

/**
 * POST /v1/ctx/:ctxId/:version/scheme/suggest-for-categories: suggest
 * completions for several categories of the context's composed scheme. The
 * wire name of the adapter's `suggestForCategories`.
 */
export const decl: RouteDecl<
    ContextSchemeSuggestForCategoriesRequest,
    ContextSchemeSuggestForCategoriesResult
> = {
    operationId: 'ctxSchemeSuggestForCategories',
    method: 'POST',
    path: '/v1/ctx/:ctxId/:version/scheme/suggest-for-categories',
    summary: 'Suggest completions for several categories in a context',
    description:
        'Returns alternatives keyed by category id, as in `suggestionsFor` on a process result. The engine checks establishing requirements on the settled marking before computing replacements. An unknown category id is refused. Omit :version to use the latest version.',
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
    requestSchema: { ref: 'ContextSchemeSuggestForCategoriesRequest' },
    requestExample: {
        assertions: [
            {
                categoryId: 'level',
                conceptId: 'level-high',
                confidence: 'certain',
                source: 'user',
            },
        ],
        categoryIds: ['level', 'audience'],
    },
    responseDescription: 'Suggestion results keyed by category id',
    responseSchema: { ref: 'ContextSchemeSuggestForCategoriesResult' },
} as const;
