import type { RouteDecl } from './types.js';
import { schemeSelector } from './scheme-selector.js';
import type { ContextSchemeConceptDescriptionResult } from '../wire.js';

/**
 * GET /v1/ctx/:ctxId/:version/scheme/describe-concept: describe a concept by
 * id+category in a context.
 */
export const decl: RouteDecl<undefined, ContextSchemeConceptDescriptionResult> =
    {
        operationId: 'ctxSchemeDescribeConcept',
        method: 'GET',
        path: '/v1/ctx/:ctxId/:version/scheme/describe-concept',
        summary: 'Describe a concept in a context',
        description:
            'Returns structured description and metadata for the specified concept within a category, scoped to the context\'s composed scheme. The :version segment may be omitted to default to "latest".',
        tags: ['context', 'scheme'],
        pathParams: ['ctxId', 'version'],
        queryParams: [
            {
                name: 'conceptId',
                description: 'Concept identifier to describe.',
                required: true,
                schema: 'string',
            },
            {
                name: 'categoryId',
                description: 'Category identifier the concept belongs to.',
                required: true,
                schema: 'string',
            },
            {
                name: 'view',
                description:
                    "The view to name the concept in: a key of the concept's `views`. Omitted, its default view.",
                required: false,
                schema: 'string',
            },
            schemeSelector,
        ],
        errorResponses: [
            { status: 400, ref: 'BadRequest' },
            {
                status: 404,
                ref: 'NotFound',
                description:
                    'The context is not found, or the concept or category is not one its scheme declares. An unknown concept or category carries `code: NOT_FOUND` and a `detail` naming the query parameter and the id; a request refused before routing carries the constant codeless refusal body, so a caller can tell an unknown concept from a context it may not reach.',
            },
            {
                status: 413,
                ref: 'PayloadTooLarge',
                description:
                    'The query names a concept or category id too long for the deployment\'s work ceiling to read, so the call is refused with 413 and code `WORK_LIMIT`. Only the caller\'s query can cause this answer. The route reads no body, so it never answers `BODY_LIMIT`.',
            },
            {
                status: 500,
                ref: 'InternalError',
                description:
                    'Describing the concept reached the work ceiling on the scheme\'s authored catalog rather than on the query. That is a defect in the scheme\'s content, answered as the other views of authored documents answer one.',
            },
        ],
        responseDescription: 'Concept description',
        responseSchema: { ref: 'ContextSchemeConceptDescriptionResult' },
    } as const;
