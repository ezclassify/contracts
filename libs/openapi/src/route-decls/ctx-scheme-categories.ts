import type { RouteDecl } from './types.js';
import { schemeSelector } from './scheme-selector.js';
import type { CategoryView } from '@ezclassify/types';

/** GET /v1/ctx/:ctxId/:version/scheme/categories: the context's category list. */
export const decl: RouteDecl<undefined, CategoryView[]> = {
    operationId: 'ctxSchemeCategories',
    method: 'GET',
    path: '/v1/ctx/:ctxId/:version/scheme/categories',
    summary: 'Get the scheme categories in a context',
    description:
        "Returns the categories of the composed scheme in declared order. Each view gives the category label and any declared scopes and sort order. Omit :version to use the latest version. The X-EzClassify-Resolved-Version header identifies the version used.",
    tags: ['context', 'scheme'],
    pathParams: ['ctxId', 'version'],
    queryParams: [
        schemeSelector,
    ],
    errorResponses: [
        { status: 404, ref: 'NotFound' },
        { status: 500, ref: 'InternalError' },
    ],
    responseDescription: 'Category list',
    responseSchema: { arrayOf: 'CategoryView' },
} as const;
