import type { RouteDecl } from './types.js';
import type {
    ContextDocumentAuditResult,
    ContextDocumentAuditRequest,
} from '../wire.js';
import { documentRouteErrors } from './document-route-errors.js';
import { deploymentBounds } from './deployment-bounds.js';

/**
 * POST /v1/ctx/:ctxId/:version/document/audit: audit a document against the
 * context's stack.
 */
export const decl: RouteDecl<
    ContextDocumentAuditRequest,
    ContextDocumentAuditResult
> = {
    operationId: 'ctxDocumentAudit',
    method: 'POST',
    path: '/v1/ctx/:ctxId/:version/document/audit',
    summary: 'Audit a document for marking coverage in a context',
    description:
        'Audits authored document markings and evaluates guide nominations without treating lexical matches as authoritative facts. Never accept a nomination without an explicit analyst decision bound to its finding ID, which names the rule and the passage it was found in and survives edits elsewhere in the document; a decision on a passage whose words changed no longer applies, and one that names a finding the document no longer holds is ignored. Send `documentDate` so a duration in years can be resolved, and `actor` so a marking can name the person applying guidance. Determined results include only accepted findings and manual selections, while projected results assume unresolved nominations and remain advisory. This operation answers authored correctness and guide review. The standard response profile is the default; summary suits only an initial large-document overview, standard is needed before analyst decisions or remediation, and full only when the matched text of every evidence span, part text or complete breakdowns are necessary; the passage text of every nomination is already in standard. responseProjection counts and omittedFields state what the profile left out; omitted detail is not absent evidence. ' + deploymentBounds,
    tags: ['context', 'document'],
    pathParams: ['ctxId', 'version'],
    errorResponses: documentRouteErrors('audit'),
    requestSchema: { ref: 'ContextDocumentAuditRequest' },
    requestExample: {
        text: 'Document body text here.',
        guideDeterminations: {
            findings: [],
            manualSelections: [],
        },
        responseProfile: 'standard',
    },
    responseDescription: 'Resolved Context document audit result',
    responseSchema: { ref: 'ContextDocumentAuditResult' },
} as const;
