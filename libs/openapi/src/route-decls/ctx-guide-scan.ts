import type { RouteDecl } from './types.js';
import { deploymentBounds, payloadTooLarge } from './deployment-bounds.js';
import type {
    ContextGuideScanResult,
    ContextGuideScanRequest,
} from '../wire.js';

/**
 * POST /v1/ctx/:ctxId/:version/guide/scan: scan text against the context's
 * guides.
 */
export const decl: RouteDecl<ContextGuideScanRequest, ContextGuideScanResult> =
    {
        operationId: 'ctxGuideScan',
        method: 'POST',
        path: '/v1/ctx/:ctxId/:version/guide/scan',
        summary: 'Scan text against context guides',
        description:
            'Scans the provided text against the guides attached to the context and returns per-guide scan results. Match spans are half-open UTF-8 byte offsets in `text`. The optional `guideId` body field restricts the scan to a single guide; otherwise every guide in the context is consulted. ' + deploymentBounds,
        tags: ['context', 'guide'],
        pathParams: ['ctxId', 'version'],
        errorResponses: [
            { status: 400, ref: 'BadRequest' },
            {
                status: 404,
                ref: 'NotFound',
                description:
                    'Context or version not found, or the Context has no guide with the `guideId` the request names, which carries `NOT_FOUND` with `detail.resource.kind` set to `guide`.',
            },
            {
                status: 422,
                ref: 'UnprocessableEntity',
                description: '`MISSING_COMPONENT` means the Context has no guides.',
            },
            payloadTooLarge,
            { status: 500, ref: 'InternalError' },
        ],
        requestSchema: { ref: 'ContextGuideScanRequest' },
        requestExample: {
            text: 'This document is LEVEL-HIGH and cites the district handbook.',
        },
        responseDescription: 'Matched guide rules',
        responseSchema: { ref: 'ContextGuideScanResult' },
    } as const;
