import type { RouteErrorResponse } from './types.js';

/**
 * The 413 an operation answers when its request body is over the deployment's
 * size limit or the call reaches the deployment's work ceiling. Declared by
 * every operation that runs engine work on caller input, and by no other.
 */
export const payloadTooLarge = {
    status: 413,
    ref: 'PayloadTooLarge',
} as const satisfies RouteErrorResponse;

/**
 * What a deployment bounds on an operation that runs engine work on caller
 * input, stated in the description of each one that takes a list of markings
 * or a whole document.
 */
export const deploymentBounds =
    'A deployment bounds the request body and the work one call may spend: a body over its size limit is refused with 413 and code `BODY_LIMIT`, and a call that reaches its work ceiling is refused with 413 and code `WORK_LIMIT`, never answered with a partial or invalid result.';

/**
 * What a deployment bounds on the scheme scan, the one operation that answers
 * when it reaches the work ceiling and reports how far it got.
 */
export const scanBounds =
    'A deployment bounds the request body and the work one scan may spend: a body over its size limit is refused with 413 and code `BODY_LIMIT`, and a scan that reaches its work ceiling answers with what it read and reports how far it got in `limits`, with `status` `resource-limit` and the ceiling in `limitHit`. An `inputFormat` or `outputFormat` so long that reading it spends the work ceiling of the scan is refused before the scan, with 413 and code `WORK_LIMIT`, rather than answered.';
