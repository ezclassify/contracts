import type { ErrorResponse } from './types.js';

/**
 * The 413 a route answers when its request body is larger than the deployment
 * accepts. Declared by every route whose body the server reads, and by no
 * other.
 */
export const payloadTooLarge = {
    status: 413,
    ref: 'PayloadTooLarge',
} as const satisfies ErrorResponse;

/**
 * What a deployment bounds on an operation that reads markings, stated in the
 * description of each one that takes a list of them.
 */
export const markingBounds =
    'A deployment bounds the request body and the work one call may spend: a body over its size limit is refused with 413, and a call that reaches its work ceiling answers invalid, with a `_recognition_incomplete` error and nothing rendered, never a partial result.';

/**
 * What a deployment bounds on the scheme scan, whose result reports how far
 * the scan got.
 */
export const scanBounds =
    'A deployment bounds the request body and the work one scan may spend: a body over its size limit is refused with 413, and a scan that reaches its work ceiling says so in `limits`, with `status` `resource-limit` and the ceiling in `limitHit`, rather than passing a partial read off as complete.';

/**
 * What a deployment bounds on the other operations that read a whole
 * document, stated in the description of each one.
 */
export const documentBounds =
    'A deployment bounds the size of the request body, and a body over that limit is refused with 413.';
