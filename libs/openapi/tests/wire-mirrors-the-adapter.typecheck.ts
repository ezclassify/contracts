import { expectTypeOf } from 'vitest';
import type {
    Assertion,
    CrosswalkTranslationInput,
    MarkingInput,
    RemoteContextAdapter,
    RemoteContextSchemeEngineAdapter,
    RemoteSchemeEngineAdapter,
    SchemeEngineAdapter,
} from '@ezclassify/types';
import type {
    CrosswalkDescription,
    ContextCrosswalkTranslateRequest,
    ContextDescription,
    ContextComponentDescriptor,
    ContextSchemeExplainRequest,
    ContextSchemeProcessRequest,
    ContextSchemeScanRequest,
    ContextSchemeValidateRequest,
    ContextSchemeRenderResult,
    ContextSchemeScanResult,
} from '../src/wire.js';

// Access checks and requirement descriptions read the same marking.
expectTypeOf<
    Parameters<RemoteContextAdapter['checkContextAccess']>[0]
>().toEqualTypeOf<MarkingInput>();
expectTypeOf<
    Parameters<RemoteContextAdapter['accessRequirements']>[0]
>().toEqualTypeOf<MarkingInput>();

// Both boundaries accept one textual or structured crosswalk source.
expectTypeOf<keyof CrosswalkTranslationInput>().toEqualTypeOf<
    keyof ContextCrosswalkTranslateRequest
>();
expectTypeOf<CrosswalkTranslationInput>().toExtend<ContextCrosswalkTranslateRequest>();
/**
 * The process option bag and the process request body, pinned key for key.
 *
 * `validateOnly` sat on every adapter's option bag for months while the request
 * body refused it: a remote adapter either dropped it silently or sent it and
 * got a 400. The adapter type is what a caller codes against, so whatever it
 * offers has to be something the route accepts. `marking` is the positional
 * argument on the adapter and a field on the wire; `signal` cancels the call on
 * the caller's side and never travels. Everything else must match both ways,
 * and `check:openapi` holds the published document to this body, so the chain
 * from adapter to schema has no link a test does not hold.
 */
type ProcessOptions<
    Adapter extends { process: (...args: never[]) => unknown },
> = Exclude<keyof NonNullable<ProcessOptionBag<Adapter['process']>>, 'signal'>;
// The last overload of each process method is the context-bound form,
// `(input, options)`, which is the one the Context route serves.
type ProcessOptionBag<Process> = Process extends (
    input: string | Assertion[],
    options?: infer Options,
) => unknown
    ? Options
    : never;
type WireProcessFields = Exclude<keyof ContextSchemeProcessRequest, 'marking'>;

expectTypeOf<
    ProcessOptions<SchemeEngineAdapter>
>().toEqualTypeOf<WireProcessFields>();
expectTypeOf<
    ProcessOptions<RemoteSchemeEngineAdapter>
>().toEqualTypeOf<WireProcessFields>();
expectTypeOf<
    ProcessOptions<RemoteContextSchemeEngineAdapter>
>().toEqualTypeOf<WireProcessFields>();

// Field for field, too: a key that matched with a different type would pass the
// check above and still be refused by the route. The Context-bound adapter is
// the one this route serves; the other two lanes are held to the same bag
// exactly by adapter-symmetry.typecheck.ts in @ezclassify/types.
expectTypeOf<
    Omit<
        NonNullable<
            ProcessOptionBag<RemoteContextSchemeEngineAdapter['process']>
        >,
        'signal'
    >
>().toEqualTypeOf<Omit<ContextSchemeProcessRequest, 'marking'>>();

/**
 * The validate option bag and the validate request body.
 *
 * Validate takes text or facts. On the adapter that is one positional argument
 * of either type; on the wire it is `marking` or `assertions`, because the MCP
 * catalog builder refuses a field that is a string or an array. Everything else
 * is the option bag, key for key and type for type, and none of it changes how
 * the marking is settled.
 */
type ValidateOptionBag<Validate> = Validate extends (
    input: string | Assertion[],
    options?: infer Options,
) => unknown
    ? Options
    : never;
expectTypeOf<
    Omit<
        NonNullable<
            ValidateOptionBag<RemoteContextSchemeEngineAdapter['validate']>
        >,
        'signal'
    >
>().toEqualTypeOf<
    Omit<ContextSchemeValidateRequest, 'marking' | 'assertions'>
>();
expectTypeOf<
    NonNullable<ContextSchemeValidateRequest['marking']>
>().toEqualTypeOf<
    Extract<Parameters<RemoteContextSchemeEngineAdapter['validate']>[0], string>
>();
expectTypeOf<
    NonNullable<ContextSchemeValidateRequest['assertions']>
>().toEqualTypeOf<
    Extract<
        Parameters<RemoteContextSchemeEngineAdapter['validate']>[0],
        Assertion[]
    >
>();

/**
 * The explain option bag and the explain request body: what process takes, less
 * `outputs` and `suggestFor`, on both sides.
 */
expectTypeOf<
    Omit<
        NonNullable<
            ProcessOptionBag<RemoteContextSchemeEngineAdapter['explain']>
        >,
        'signal'
    >
>().toEqualTypeOf<Omit<ContextSchemeExplainRequest, 'marking'>>();
expectTypeOf<Omit<ContextSchemeExplainRequest, 'marking'>>().toEqualTypeOf<
    Omit<
        ContextSchemeProcessRequest,
        'marking' | 'outputs' | 'suggestFor' | 'evaluateConditions'
    >
>();

/**
 * The scan option bag and the scan request body, and the scan outcome and the
 * scan response body. `text` is the positional argument on the adapter and a
 * field on the wire; `signal` never travels. A host that scans one field of a
 * form passes the rest of the document's markings in `document` and reads
 * `unmarked` back, so a field added to either side alone fails here.
 */
type ScanOptionBag<Scan> = Scan extends (
    text: string,
    options?: infer Options,
) => unknown
    ? Options
    : never;
expectTypeOf<
    Omit<
        NonNullable<ScanOptionBag<RemoteContextSchemeEngineAdapter['scan']>>,
        'signal'
    >
>().toEqualTypeOf<Omit<ContextSchemeScanRequest, 'text'>>();
expectTypeOf<
    Awaited<ReturnType<RemoteContextSchemeEngineAdapter['scan']>>
>().toEqualTypeOf<ContextSchemeScanResult['result']>();

// Discovery describes concrete context identity and ordered component provenance.
expectTypeOf<keyof ContextDescription>().toEqualTypeOf<
    | 'id'
    | 'version'
    | 'description'
    | 'scheme'
    | 'schemes'
    | 'guides'
    | 'access'
    | 'crosswalks'
>();
expectTypeOf<ContextDescription['version']>().toEqualTypeOf<string>();
expectTypeOf<
    ContextDescription['scheme']
>().toEqualTypeOf<ContextComponentDescriptor>();
expectTypeOf<ContextComponentDescriptor['layers']>().toEqualTypeOf<
    ContextComponentDescriptor[] | undefined
>();

// The crosswalk read carries exactly what describeCrosswalks answers, wrapped
// in one named member so the body stays an object a generator can extend.
expectTypeOf<keyof CrosswalkDescription>().toEqualTypeOf<'crosswalks'>();
expectTypeOf<CrosswalkDescription['crosswalks']>().toEqualTypeOf<
    Awaited<ReturnType<RemoteContextAdapter['describeCrosswalks']>>
>();

// The adapter and the Context operation return the same rendering.
expectTypeOf<ContextSchemeRenderResult['result']>().toEqualTypeOf<
    Awaited<ReturnType<RemoteContextSchemeEngineAdapter['render']>>
>();
