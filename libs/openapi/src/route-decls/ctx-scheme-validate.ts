import type { RouteDecl } from './types.js';
import { deploymentBounds, payloadTooLarge } from './deployment-bounds.js';
import { schemeSelector } from './scheme-selector.js';
import type {
    ContextSchemeValidateRequest,
    ContextSchemeValidateResult,
} from '../wire.js';

/**
 * POST /v1/ctx/:ctxId/:version/scheme/validate: judge a marking against the
 * context's composed scheme, for someone reading it.
 */
export const decl: RouteDecl<
    ContextSchemeValidateRequest,
    ContextSchemeValidateResult
> = {
    operationId: 'ctxSchemeValidate',
    method: 'POST',
    path: '/v1/ctx/:ctxId/:version/scheme/validate',
    summary: 'Validate a marking in a context',
    description:
        'The reader\'s call. Judges a marking, given as text or as the facts it states, against the context\'s composed scheme (base + layers). The marking is settled exactly as process settles it, so `valid` and `inputWasValid` mean what they mean on every route. `scope`, `role` and `document` say what the marking is judged as, as they do on process. Returns the settled facts, the verdicts, errors and warnings, the changes settling made, the marking written back with what that writing left out, how recognition read it, the notices it requires, and its display color. Fix paths and corrections to the text belong to process. The :version segment may be omitted to default to "latest"; the resolved version is returned in the X-EzClassify-Resolved-Version response header. ' + deploymentBounds,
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
    requestSchema: { ref: 'ContextSchemeValidateRequest' },
    requestExample: { marking: 'EXAMPLE-HIGH' },
    responseDescription: 'Validation result',
    responseSchema: { ref: 'ContextSchemeValidateResult' },
} as const;
