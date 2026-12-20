import { expectTypeOf } from 'vitest';
import type {
    AssertionReference,
    Change,
    Fix,
    MarkingInput,
    ScanDocumentMarkings,
    ProcessResult,
    Suggestion,
    TextSpan,
    ValidationError,
} from '../src';

// The picker can dispatch each choice using its own identity.
declare const row: Suggestion;
if (row.kind === 'preset') {
    expectTypeOf(row.presetId).toBeString();
    // @ts-expect-error a shortcut does not select one concept
    void row.conceptId;
} else {
    expectTypeOf(row.conceptId).toBeString();
    expectTypeOf(row.categoryId).toBeString();
    expectTypeOf(row.requires).toEqualTypeOf<
        { conceptId: string; display: string }[] | undefined
    >();
    // @ts-expect-error a concept is selected by its category and id
    void row.presetId;
}

// Each rejected value can be shown beside its own input. A second error
// with the same kind can be addressed by a different fix.
declare const result: ProcessResult;
declare const error: ValidationError;
expectTypeOf(error.id).toBeString();
expectTypeOf(error.kind).toEqualTypeOf<string>();
expectTypeOf(error.affectedConcepts).toEqualTypeOf<
    AssertionReference[] | undefined
>();
expectTypeOf(error.didYouMean).toEqualTypeOf<
    AssertionReference[] | undefined
>();
expectTypeOf<Fix['resolves']>().toEqualTypeOf<ValidationError['id'][]>();
expectTypeOf<Fix['keeps' | 'adds' | 'removes']>().toEqualTypeOf<
    AssertionReference[]
>();
expectTypeOf<Change['adds' | 'removes']>().toEqualTypeOf<
    AssertionReference[] | undefined
>();
expectTypeOf(result.conditionResults).toEqualTypeOf<
    { name: string; outcome: 'holds' | 'fails' | 'unsettled' }[] | undefined
>();
for (const correction of result.recognition?.corrections ?? []) {
    expectTypeOf(correction.span).toEqualTypeOf<TextSpan>();
}

const whole = { marking: '', assertions: [] } satisfies MarkingInput;
const document = { whole } satisfies ScanDocumentMarkings;
void document;
const facts = { assertions: [] } satisfies MarkingInput;
void facts;
// @ts-expect-error A supplied whole must have at least one source.
const absent: MarkingInput = {};
void absent;
