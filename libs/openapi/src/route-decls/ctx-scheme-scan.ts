import type { RouteDecl } from './types.js';
import { payloadTooLarge, scanBounds } from './deployment-bounds.js';
import { schemeSelector } from './scheme-selector.js';
import type {
    ContextSchemeScanResult,
    ContextSchemeScanRequest,
} from '../wire.js';

/**
 * POST /v1/ctx/:ctxId/:version/scheme/scan: scan free text for markings using
 * the context's scheme.
 */
export const decl: RouteDecl<
    ContextSchemeScanRequest,
    ContextSchemeScanResult
> = {
    operationId: 'ctxSchemeScan',
    method: 'POST',
    path: '/v1/ctx/:ctxId/:version/scheme/scan',
    summary: 'Scan text for markings in a context',
    description:
        'Scans the provided text for marking occurrences against the context\'s composed scheme and returns the results in a resolved Context envelope. Occurrence spans are half-open UTF-8 byte offsets in `text`. The :version segment may be omitted to default to "latest". ' + scanBounds,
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
    requestSchema: { ref: 'ContextSchemeScanRequest' },
    requestExample: {
        text: 'This document is LEVEL-HIGH and contains sensitive data.',
    },
    responseDescription: 'Scan results',
    responseSchema: { ref: 'ContextSchemeScanResult' },
} as const;
