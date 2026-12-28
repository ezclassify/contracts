import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

// @ts-expect-error: the validator is plain ESM JavaScript with no types.
import { validateDocument } from '../src/index.mjs';
import {
    compilePlan,
    resolveTierHeadRelation,
    severityOf,
    // @ts-expect-error: the validator is plain ESM JavaScript with no types.
} from '../src/plan.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.join(here, 'fixtures', 'format-contract');

interface Doc {
    scheme: Record<string, unknown>;
}

function load(group: 'design' | 'falsification', file: string): Doc {
    return parseYaml(
        fs.readFileSync(path.join(FIXTURES, group, file), 'utf8'),
    ) as Doc;
}

function filesIn(group: 'design' | 'falsification'): string[] {
    return fs
        .readdirSync(path.join(FIXTURES, group))
        .filter((name) => name.endsWith('.yaml'))
        .sort();
}

interface Diagnostic {
    id: string;
    severity: 'error' | 'warning';
    path: string;
    message: string;
}

function diagnostics(document: Doc): Diagnostic[] {
    return compilePlan(document).diagnostics as Diagnostic[];
}

/** Every diagnostic id, in the order reported, duplicates included. */
function diagnosticIds(document: Doc): string[] {
    return diagnostics(document).map((entry) => entry.id);
}

/** Error ids only: what makes a document invalid. */
function errorIds(document: Doc): string[] {
    return diagnostics(document)
        .filter((entry) => entry.severity === 'error')
        .map((entry) => entry.id);
}

/** Warning ids only: what a valid document is told about anyway. */
function warningIds(document: Doc): string[] {
    return diagnostics(document)
        .filter((entry) => entry.severity === 'warning')
        .map((entry) => entry.id);
}

function tierHeadRelation(document: Doc) {
    const scheme = document.scheme as any;
    const field = scheme.render.formats[0].fields[0];
    return resolveTierHeadRelation({
        concepts: scheme.data.concepts,
        tiers: field.tiers.map((tier: any) => ({
            tier: tier.tier,
            view: tier.view,
            headView: tier.head_view,
        })),
        fieldView: scheme.render.formats[0].view ?? 'default',
        path: '/scheme/render/formats/0/fields/0',
    }) as {
        headByConcept: Map<string, string>;
        ambiguousConcepts: Set<string>;
        diagnostics: Diagnostic[];
    };
}

// Compare the complete diagnostic lists, including repeated occurrences.
const EXPECTED: Record<string, { errors: string[]; warnings: string[] }> = {
    'D-indeterminate-separator.yaml': {
        errors: [
            'plan/indeterminate-separator',
            'plan/indeterminate-separator',
        ],
        warnings: [],
    },
    'D-non-adjacent-join.yaml': {
        errors: ['plan/non-adjacent-join'],
        warnings: [],
    },
    'D-separator-spelling.yaml': {
        errors: [],
        warnings: ['plan/reserved-literal-collision'],
    },
    'D-unbound-tier-view.yaml': {
        // Two entries, two severities, and the fixture was written with both
        // cases in it before either was distinguished. The first names a view
        // none of the tier's concepts declares, so the composed token has
        // nothing to print and no layer repairs the concepts that already
        // exist. The second names a tier nothing carries, which is what a base
        // document says when the layer that populates the tier has not been
        // composed onto it yet.
        errors: ['plan/unbound-tier-view'],
        warnings: ['plan/unbound-tier-view'],
    },
    'D-unresolved-after-category.yaml': {
        errors: ['plan/unresolved-reference'],
        warnings: [],
    },
    'D-unresolved-recognizer.yaml': {
        errors: ['plan/unresolved-reference', 'plan/unresolved-reference'],
        warnings: [],
    },
    'F01-canonical-inline.yaml': { errors: [], warnings: [] },
    'F02-tolerant-case-order.yaml': { errors: [], warnings: [] },
    'F03-overlapping-bindings.yaml': {
        errors: ['plan/overlapping-bindings', 'plan/overlapping-bindings'],
        warnings: [],
    },
    'F04-unknown-tail.yaml': {
        errors: [],
        warnings: ['plan/unframable-value'],
    },
    'F05-unframable-value.yaml': {
        errors: [],
        warnings: ['plan/unframable-value'],
    },
    'F06-unknown-placeholder.yaml': {
        errors: [
            'plan/unknown-placeholder',
            'plan/unknown-placeholder',
            'plan/unknown-placeholder',
        ],
        warnings: ['plan/unframable-value'],
    },
    'F07-unresolved-condition.yaml': {
        errors: ['plan/unresolved-condition'],
        warnings: [],
    },
    'F08-calendar-dates.yaml': { errors: [], warnings: [] },
    'F09-event-companion-date.yaml': {
        errors: [],
        warnings: ['plan/unframable-value'],
    },
    'F10-source-kind.yaml': {
        errors: [],
        warnings: ['plan/unframable-value', 'plan/reserved-literal-collision'],
    },
    'F11-group-order.yaml': { errors: [], warnings: [] },
    'F12-contextual-position.yaml': { errors: [], warnings: [] },
    'F13-hierarchy-and-header.yaml': {
        errors: ['plan/hierarchy-cycle', 'plan/overlapping-bindings'],
        warnings: [],
    },
    'F14-duplicate-attribute.yaml': {
        errors: ['plan/duplicate-attribute'],
        warnings: [],
    },
    'F14a-attribute-unrelated-category.yaml': {
        errors: ['plan/duplicate-attribute'],
        warnings: [],
    },
    'F14b-attribute-ancestor-pair.yaml': {
        errors: ['plan/duplicate-attribute'],
        warnings: [],
    },
    'F15-repeat-vs-distinct.yaml': { errors: [], warnings: [] },
    'F16-empty-match.yaml': {
        errors: [],
        warnings: [],
    },
    'F17-deprecation.yaml': { errors: [], warnings: [] },
    'F18-tiers-and-groups.yaml': { errors: [], warnings: [] },
    'F19-surfaces-and-defaults.yaml': {
        errors: [],
        warnings: ['plan/unframable-value'],
    },
    'F21-reserved-literal.yaml': {
        errors: [],
        warnings: ['plan/unframable-value', 'plan/reserved-literal-collision'],
    },
    'F22-complementary-alternatives.yaml': { errors: [], warnings: [] },
    'F23-uncovered-alternatives.yaml': {
        errors: [],
        warnings: [],
    },
    'F24-fixed-attribute.yaml': { errors: [], warnings: [] },
    'F24a-fixed-attribute-unconditional.yaml': {
        errors: ['plan/unresolved-condition'],
        warnings: [],
    },
    'F25-composed-head-view.yaml': { errors: [], warnings: [] },
    'F25a-unbound-head-view.yaml': {
        errors: ['plan/unbound-tier-view'],
        warnings: [],
    },
    'F26-required-field.yaml': { errors: [], warnings: [] },
    'F27-phrases.yaml': { errors: [], warnings: [] },
    'F27a-phrase-head-not-bound.yaml': {
        errors: ['plan/phrase-head-not-bound'],
        warnings: [],
    },
    'F27b-overlapping-phrases.yaml': {
        errors: ['plan/overlapping-phrases'],
        warnings: [],
    },
    'F27c-unknown-phrase-head.yaml': {
        errors: ['plan/unresolved-reference'],
        warnings: [],
    },
    'F28-prefix-aliases.yaml': { errors: [], warnings: [] },
    'F28a-colliding-prefix-alias.yaml': {
        errors: ['plan/prefix-alias-collision'],
        warnings: [],
    },
    'F28b-prefix-alias-without-prefix.yaml': {
        errors: ['plan/unresolved-reference'],
        warnings: [],
    },
    'F28c-conditional-prefix-alias.yaml': { errors: [], warnings: [] },
    'F29-separator-aliases.yaml': { errors: [], warnings: [] },
    'F29a-colliding-separator-alias.yaml': {
        errors: ['plan/separator-alias-collision'],
        warnings: [],
    },
    'F29b-separator-alias-without-separator.yaml': {
        errors: ['plan/unresolved-reference'],
        warnings: [],
    },
    'F29c-separator-alias-opens-a-field.yaml': {
        errors: ['plan/separator-alias-collision'],
        warnings: [],
    },
    'F30-conflicting-tier-head-view.yaml': {
        errors: ['plan/conflicting-tier-head-view'],
        warnings: [],
    },
    'F31-ambiguous-tier-head.yaml': {
        errors: ['plan/ambiguous-tier-head'],
        warnings: [],
    },
    'F32-phrase-replacements.yaml': { errors: [], warnings: [] },
    'F32a-phrase-not-written.yaml': {
        errors: ['plan/phrase-replacement-not-written'],
        warnings: [],
    },
    'F32b-one-value-phrase.yaml': {
        errors: ['plan/phrase-replacement-not-written'],
        warnings: [],
    },
    'F32c-empty-written-form.yaml': {
        errors: ['plan/phrase-replacement-unreadable'],
        warnings: [],
    },
    'F32d-written-form-with-separator.yaml': {
        errors: ['plan/phrase-replacement-unreadable'],
        warnings: [],
    },
    'F32e-shared-written-form.yaml': {
        errors: ['plan/phrase-replacement-collision'],
        warnings: [],
    },
    'F32f-written-form-is-a-regular-phrase.yaml': {
        errors: ['plan/phrase-replacement-collision'],
        warnings: [],
    },
    'F32g-written-form-is-a-value.yaml': {
        errors: ['plan/phrase-replacement-collision'],
        warnings: [],
    },
    'F32h-unknown-phrase-value.yaml': {
        errors: ['plan/unresolved-reference'],
        warnings: [],
    },
    'F32i-phrase-with-typed-text.yaml': {
        errors: ['plan/phrase-replacement-not-written'],
        warnings: ['plan/reserved-literal-collision'],
    },
    'F32j-repeated-phrase.yaml': {
        errors: ['plan/overlapping-phrase-replacements'],
        warnings: [],
    },
    'F32k-written-form-differs-by-format.yaml': {
        errors: ['plan/phrase-replacement-collision'],
        warnings: [],
    },
    'F32l-phrase-described-twice.yaml': {
        errors: ['plan/overlapping-phrase-replacements'],
        warnings: [],
    },
    'F32m-phrase-in-attributes.yaml': {
        errors: ['plan/phrase-replacement-not-written'],
        warnings: [],
    },
    'F32n-phrase-with-a-heading-and-its-list.yaml': {
        errors: ['plan/phrase-replacement-unreadable'],
        warnings: [],
    },
    'F32o-written-form-with-join.yaml': {
        errors: ['plan/phrase-replacement-unreadable'],
        warnings: [],
    },
    'F34-list-with-two-owners.yaml': {
        errors: ['plan/unsettled-list'],
        warnings: [],
    },
    'F33-layer-restates-format.yaml': { errors: [], warnings: [] },
    'F33a-layer-unreadable-written-form.yaml': {
        errors: ['plan/phrase-replacement-unreadable'],
        warnings: [],
    },
};

describe('scheme format examples', () => {
    for (const file of filesIn('design')) {
        it(`${file} is schema-valid and compiles clean`, () => {
            const document = load('design', file);
            const result = validateDocument(document);
            expect(result.errors, file).toEqual([]);
            expect(result.ok).toBe(true);
        });
    }

    it('includes every published format example', () => {
        expect(filesIn('design')).toEqual([
            'block-alternatives.yaml',
            'conditional-affix.yaml',
            'contextual-aliases.yaml',
            'each.yaml',
            'groups.yaml',
            'inline-fields.yaml',
            'joins.yaml',
            'notice-slot.yaml',
            'recognizers.yaml',
            'suffix-order.yaml',
            'surface-outputs-layer.yaml',
            'surface-outputs.yaml',
            'swap-alternatives.yaml',
            'tiers.yaml',
            'typed-values.yaml',
            'xml-attributes.yaml',
        ]);
    });

    it('the release header group is one of the formats in the groups fixture', () => {
        const document = load('design', 'groups.yaml');
        const formats = (
            document.scheme.render as { formats: Array<{ id: string }> }
        ).formats;
        expect(formats.map((format) => format.id)).toContain('release_banner');
    });
});

describe('compile-only plan walker', () => {
    it('keeps category and concept identifiers distinct when each contains the claim separator', () => {
        const document = structuredClone(load('design', 'inline-fields.yaml'));
        const scheme = document.scheme as any;
        const [level, handling] = scheme.data.categories;
        const [levelOne, , compartmentA] = scheme.data.concepts;
        scheme.data.categories = [
            { ...level, id: 'a::b' },
            { ...handling, id: 'a' },
        ];
        scheme.data.concepts = [
            { ...levelOne, id: 'c', categories: ['a::b'] },
            { ...compartmentA, id: 'b::c', categories: ['a'] },
        ];
        scheme.render.formats[0].fields = [
            { category: 'a::b', concept: 'c' },
            { category: 'a', concept: 'b::c' },
        ];

        // Both ids may contain ::, but (a::b, c) and (a, b::c) are different
        // facts. Public validation must accept their schema-valid format.
        expect(validateDocument(document).errors).toEqual([]);
        expect(validateDocument(document).ok).toBe(true);

        for (const duplicate of [
            { category: 'a::b', concept: 'c' },
            { category: 'a', concept: 'b::c' },
        ]) {
            const overlap = structuredClone(document);
            (overlap.scheme as any).render.formats[0].fields.push(duplicate);
            const result = validateDocument(overlap);
            expect(result.ok).toBe(false);
            expect(
                result.errors.map((error: { id: string }) => error.id),
            ).toEqual(['plan/overlapping-bindings']);
            expect(result.errors[0].message).toContain(
                `write \`${duplicate.concept}\` from \`${duplicate.category}\``,
            );
        }
    });

    it('builds a plan tree without recognizing or rendering anything', () => {
        const plan = compilePlan(load('design', 'groups.yaml'));
        expect(plan.diagnostics).toEqual([]);
        expect(plan.formats).toHaveLength(3);

        const [origin] = plan.formats;
        expect(origin.id).toBe('fgi_origin_portion');
        expect(origin.surface).toBe('banner');
        // prefix '//' wraps the sequence of top-level fields
        expect(origin.root.kind).toBe('affix');
        expect(origin.root.prefix).toEqual([{ text: '//' }]);
        const top = origin.root.node;
        expect(top.kind).toBe('sequence');
        // one top-level field: the named group
        expect(top.children).toHaveLength(1);
        const group = top.children[0];
        expect(group.kind).toBe('sequence');
        expect(group.separator).toBe(' ');
        expect(
            group.children.map((child: { kind: string }) => child.kind),
        ).toEqual(['binding', 'binding']);
        expect(group.children[0].category).toBe('owner');
        expect(group.children[0].view).toBe('portion');
    });

    it('records a join against the boundary it covers', () => {
        const plan = compilePlan(load('design', 'joins.yaml'));
        expect(plan.diagnostics).toEqual([]);
        const root = plan.formats[0].root;
        expect([...root.joins.entries()]).toEqual([[0, ' ']]);
    });

    it('carries the tier composition onto the binding that writes it', () => {
        const plan = compilePlan(load('design', 'tiers.yaml'));
        expect(plan.diagnostics).toEqual([]);
        expect(plan.formats[0].root.children[0].tiers).toEqual([
            { tier: 'subprogram', attached_by: '-', view: 'abbreviated' },
            { tier: 'element', attached_by: ' ', view: 'abbreviated' },
        ]);
    });

    it('keeps the per-value affix distinct from the field affix', () => {
        const plan = compilePlan(load('design', 'each.yaml'));
        expect(plan.diagnostics).toEqual([]);
        const field = plan.formats[0].root.children[0];
        expect(field.kind).toBe('affix');
        expect(field.prefix).toEqual([{ text: 'PROG-' }]);
        expect(field.node.each).toEqual({ prefix: 'SP-' });
    });

    it('frames an alternatives field with its own prefix', () => {
        // The prefix belongs to the field, not to the options: the line says
        // `Review On: ` whichever instruction is written after it.
        const plan = compilePlan(load('design', 'block-alternatives.yaml'));
        expect(
            plan.diagnostics.filter(
                (one: Diagnostic) => one.severity === 'error',
            ),
        ).toEqual([]);
        const field = plan.formats[0].root.children[3];
        expect(field.kind).toBe('affix');
        expect(field.prefix).toEqual([{ text: 'Review On: ' }]);
        expect(field.node.kind).toBe('alternatives');
    });

    it('carries the attribute name onto the binding that writes it', () => {
        // Without this, a runtime holding the plan has the value but not the
        // name it is written under, and has to resolve the node's YAML path
        // back into the document to emit or recognize a single attribute.
        const plan = compilePlan(load('design', 'xml-attributes.yaml'));
        expect(plan.diagnostics).toEqual([]);
        const structured = plan.formats.find(
            (format: { id: string }) => format.id === 'structured',
        );
        const named = structured.root.children.map(
            (child: {
                kind: string;
                attribute?: string;
                node?: { attribute?: string };
            }) =>
                child.kind === 'conditional'
                    ? [child.kind, child.node?.attribute]
                    : [child.kind, child.attribute],
        );
        expect(named).toEqual([
            ['binding', 'reviewDate'],
            ['binding', 'reviewEvent'],
            ['conditional', 'reviewDate'],
        ]);
    });

    it('a swapped field order compiles when the two orders cover every state', () => {
        // The counterexample as a case rather than as a report. A whole marking
        // that writes owner-then-level in one state and level-then-owner in the
        // other is two representations of one field, which is what
        // `alternatives` is for. swap-alternatives gives its format an
        // unconditional `//` prefix, so the empty-match check never reaches the
        // fields. F22 takes the unconditional frame away, which is what a real
        // banner does (the separator is written only when there is something to
        // lead), and then the whole question is whether the alternation can
        // come out empty.
        //
        // It cannot, and the walker says why: the guards are a named
        // condition and its `none`, so no state selects neither option, and
        // each option writes a required category, so no selected option is
        // silent.
        const document = load(
            'falsification',
            'F22-complementary-alternatives.yaml',
        );
        expect(validateDocument(document).errors).toEqual([]);
        expect(diagnostics(document)).toEqual([]);
    });

    it.each([
        ['single member', ['OWNER_HOME'], false],
        ['two members', ['OWNER_HOME', 'OWNER_OTHER'], true],
        ['empty list', [], false],
    ])(
        'models a %s none condition in an unframed format',
        (_label, ids, canBeEmpty) => {
            const document = load(
                'falsification',
                'F22-complementary-alternatives.yaml',
            );
            const conditions = document.scheme.named_conditions as Record<
                string,
                { none: Array<{ has: string }> }
            >;
            conditions['owner-is-not-home'].none = ids.map((id) => ({
                has: id,
            }));

            expect(validateDocument(document).errors).toEqual([]);
            expect(diagnostics(document)).toEqual([]);
            expect(compilePlan(document).formats[0].root.canBeEmpty).toBe(
                canBeEmpty,
            );
        },
    );

    it('accepts finite uncovered alternatives without claiming nonempty output', () => {
        // F23 is F22 with the second guard changed to an unrelated condition.
        // The guards can leave both options unselected. The validator accepts
        // this finite format without an empty-match diagnostic; its compiled
        // root canBeEmpty is true. Runtime rendering and detection own actual
        // empty-output behavior.
        //
        // F22 is the contrast: complementary guards give canBeEmpty false.
        const document = load(
            'falsification',
            'F23-uncovered-alternatives.yaml',
        );
        expect(validateDocument(document).errors).toEqual([]);
        const reported = diagnostics(document);
        expect(reported).toEqual([]);
    });

    it('allows a finite optional inline format without an empty-match diagnostic', () => {
        // F16 has no predicates at all: every field is optional. That makes an
        // empty render legitimate; it does not create a repeated nullable node
        // in this finite tree. Discovery and scanning own zero-width progress.
        const reported = diagnostics(
            load('falsification', 'F16-empty-match.yaml'),
        );
        expect(reported).toEqual([]);
    });

    it('records which children a sequence is not a reading of without', () => {
        // The indices sit on the sequence rather than as a flag on each child.
        // The rule belongs to the group: the same child node read somewhere it
        // is optional is the same node, and a reader asking "is this sequence
        // a reading?" has the answer in one place instead of having to look
        // inside every child it just walked.
        const plan = compilePlan(
            load('falsification', 'F26-required-field.yaml'),
        );
        expect(plan.diagnostics).toEqual([]);
        const top = plan.formats[0].root;
        expect(top.kind).toBe('sequence');
        expect([...top.required]).toEqual([1]);
        const group = top.children[1];
        expect(group.kind).toBe('sequence');
        expect([...group.required]).toEqual([0]);
    });

    it('hangs a phrase off the binding whose category places it', () => {
        // A phrase is a value of the field it sits on, not a field beside it.
        // It hangs off the binding for that reason: the category's order is
        // what places it, and the binding is the node that knows the category.
        // Putting it in the sequence instead would give it a position of its
        // own, which is exactly the thing this key exists to avoid.
        const plan = compilePlan(load('falsification', 'F27-phrases.yaml'));
        expect(plan.diagnostics).toEqual([]);
        const handling = plan.formats[0].root.children[1];
        expect(handling.kind).toBe('binding');
        expect(
            handling.phrases.map((one: { head: string }) => one.head),
        ).toEqual(['H_TWO', 'H_FOUR']);
        expect(handling.phrases[0].headLast).toBe(false);
        expect(handling.phrases[1].headLast).toBe(true);
        expect(handling.phrases[0].path).toBe(
            '/scheme/render/formats/0/fields/1/phrases/0',
        );
        // The phrase's own fields are an ordinary sequence, so everything a
        // group can say inside one - separators, joins, affixes, nesting - is
        // said the same way and by the same code.
        expect(handling.phrases[0].node.kind).toBe('sequence');
        expect(handling.phrases[0].node.children[0].category).toBe(
            'recipients',
        );
    });

    it('frames the whole phrase rather than its fields', () => {
        // `prefix` on a phrase is written before the phrase, head included.
        // Wrapping the fields in it would put it between the head and its
        // list, which is the boundary `separator` names and is a different
        // thing. So the parts ride on the phrase and the fields stay a plain
        // sequence.
        const document = load('falsification', 'F27-phrases.yaml');
        const field = (
            document.scheme.render as {
                formats: Array<{
                    fields: Array<{
                        phrases?: Array<Record<string, unknown>>;
                    }>;
                }>;
            }
        ).formats[0].fields[1];
        field.phrases![0].prefix = '(';
        field.phrases![0].suffix = ')';
        const plan = compilePlan(document);
        expect(plan.diagnostics).toEqual([]);
        const phrase = plan.formats[0].root.children[1].phrases[0];
        expect(phrase.prefix).toEqual([{ text: '(' }]);
        expect(phrase.suffix).toEqual([{ text: ')' }]);
        expect(phrase.node.kind).toBe('sequence');
    });

    it('leaves a field with no phrases without the key', () => {
        // Absent rather than an empty list, because a binding that never heard
        // of phrases and one that declares none are the same binding. Every
        // reader asks `phrases?` and gets the same answer from both.
        const plan = compilePlan(
            load('falsification', 'F26-required-field.yaml'),
        );
        expect(plan.formats[0].root.children[0].kind).toBe('binding');
        expect(plan.formats[0].root.children[0].phrases).toBeUndefined();
    });

    it('still claims a phrase head once, from the field that writes it', () => {
        // The head is not excluded from the field's eligible concepts. It is a
        // concept this field writes; the phrase says where and with what. So
        // the overlap check sees one claim on it, and a second field that also
        // wrote it would still be caught.
        const document = load('falsification', 'F27-phrases.yaml');
        expect(compilePlan(document).diagnostics).toEqual([]);
        const format = (
            document.scheme.render as {
                formats: Array<{ fields: Array<Record<string, unknown>> }>;
            }
        ).formats[0];
        format.fields.push({ concept: 'H_TWO', category: 'handling' });
        expect(errorIds(document)).toContain('plan/overlapping-bindings');
    });

    it('leaves a sequence with no required child with an empty set', () => {
        // Absence is the default and it is spelled, not left undefined, so a
        // reader never has to tell "no required children" from "not computed".
        const plan = compilePlan(load('falsification', 'F16-empty-match.yaml'));
        const top = plan.formats[0].root;
        expect(top.required).toBeInstanceOf(Set);
        expect([...top.required]).toEqual([]);
    });

    it('leaves the emptiness condition exactly where it was', () => {
        // `required` adds empty states rather than removing them: a group
        // whose required child has nothing writes nothing at all. Folding that
        // into the emptiness condition would conflate a group that declines
        // for a stated reason with an optional group that can write nothing.
        // The run time holds the state and knows which field declined.
        //
        // The pair is the falsification: strike the two `required` words out
        // of F26 and every emptiness answer in the plan is the same one.
        const withRequired = compilePlan(
            load('falsification', 'F26-required-field.yaml'),
        );
        const document = load('falsification', 'F26-required-field.yaml');
        const format = (
            document.scheme.render as {
                formats: Array<{
                    fields: Array<{
                        required?: boolean;
                        fields?: Array<{ required?: boolean }>;
                    }>;
                }>;
            }
        ).formats[0];
        delete format.fields[1].required;
        delete format.fields[1].fields![0].required;
        const without = compilePlan(document);

        expect([...without.formats[0].root.required]).toEqual([]);
        const emptiness = (root: {
            canBeEmpty: boolean;
            children: Array<{ canBeEmpty: boolean }>;
        }): unknown => [
            root.canBeEmpty,
            root.children.map((child) => child.canBeEmpty),
        ];
        expect(emptiness(withRequired.formats[0].root)).toEqual(
            emptiness(without.formats[0].root),
        );
    });

    it('only unconditional all_of makes a particular field mandatory in every marking', () => {
        const doc = load('falsification', 'D-separator-spelling.yaml');
        const emptiness = (requirements: unknown[]) => {
            doc.scheme.requirements = requirements;
            return compilePlan(doc).formats[0].root.children.map(
                (field: { canBeEmpty: boolean }) => field.canBeEmpty,
            );
        };
        const id = 'handling-required';
        const all_of = ['handling'];
        expect(emptiness([{ id, all_of }])).toEqual([false, true]);
        expect(emptiness([{ id, all_of, establishes: 'marking' }])).toEqual([
            false,
            true,
        ]);
        expect(emptiness([{ id, any_of: ['handling', 'owner'] }])).toEqual([
            true,
            true,
        ]);
        for (const applies_to of ['whole', 'document']) {
            expect(emptiness([{ id, all_of, applies_to }])).toEqual([
                true,
                true,
            ]);
        }
    });

    it('proves a branch pair exhaustive from a required category too', () => {
        // The third form of complementarity, and the one that is not syntactic:
        // the guards are two different concept assertions, not a predicate and
        // its negation, and between them they name everything a required
        // single-valued category can hold. A state denying both denies the
        // whole category, and the scheme says the category is always occupied.
        const document = {
            scheme: {
                id: 'exhaustive-by-requiredness',
                version: '1.0.0',
                name: 'Exhaustive by requiredness',
                requirements: [{ id: 'origin-required', all_of: ['origin'] }],
                default_scope: 'banner',
                scopes: [{ id: 'banner', label: 'Banner' }],
                data: {
                    categories: [
                        {
                            id: 'origin',
                            label: 'Origin',
                            rollup: 'first',
                            single: true,
                        },
                    ],
                    concepts: [
                        {
                            id: 'ORIGIN_A',
                            name: 'Origin A',
                            views: { default: 'A' },
                            categories: ['origin'],
                        },
                        {
                            id: 'ORIGIN_B',
                            name: 'Origin B',
                            views: { default: 'B' },
                            categories: ['origin'],
                        },
                    ],
                },
                render: {
                    default: 'banner',
                    formats: [
                        {
                            id: 'banner',
                            surface: 'banner',
                            mode: 'inline',
                            view: 'default',
                            separator: '//',
                            fields: [
                                {
                                    name: 'Origin',
                                    alternatives: [
                                        {
                                            name: 'A first',
                                            when: { has: 'ORIGIN_A' },
                                            category: 'origin',
                                            concept: 'ORIGIN_A',
                                        },
                                        {
                                            name: 'B first',
                                            when: { has: 'ORIGIN_B' },
                                            category: 'origin',
                                            concept: 'ORIGIN_B',
                                        },
                                    ],
                                },
                            ],
                        },
                    ],
                },
            },
        } as unknown as Doc;
        expect(diagnostics(document)).toEqual([]);

        // Removing requiredness admits a state selecting neither branch. The
        // finite format is still valid and emits no empty-match diagnostic.
        const optional = JSON.parse(JSON.stringify(document)) as Doc;
        delete optional.scheme.requirements;
        expect(diagnosticIds(optional)).toEqual([]);
    });

    it('a fixed-value attribute is a field that binds no concept', () => {
        // The shape carries a literal and a predicate and nothing else. It is
        // read back as a check that the predicate holds, which is why the
        // predicate is required: written for every state it would say nothing
        // about any of them.
        const document = load('falsification', 'F24-fixed-attribute.yaml');
        expect(validateDocument(document).errors).toEqual([]);
        expect(diagnostics(document)).toEqual([]);
        const plan = compilePlan(document);
        const last = plan.formats[0].root.children.at(-1);
        expect(last.kind).toBe('conditional');
        expect(last.node).toMatchObject({
            kind: 'fixed',
            attribute: 'shared',
            value: 'true',
        });
        expect(last.node.category).toBeUndefined();
        expect(last.node.concept).toBeUndefined();
    });

    it('a composed token names a view for each of its two halves', () => {
        // `view` was the only knob and it set the child's, so a format that
        // wanted the head short inside a composed token and long outside one
        // had nothing to say it with. The plan carries both, and the head view
        // is checked against the concepts that actually appear as heads.
        const document = load('falsification', 'F25-composed-head-view.yaml');
        expect(validateDocument(document).errors).toEqual([]);
        expect(diagnostics(document)).toEqual([]);
        const plan = compilePlan(document);
        expect(plan.formats[0].root.children[0].tiers).toEqual([
            { tier: 'subprogram', attached_by: '-', head_view: 'abbreviated' },
        ]);

        // A head view nothing declares cannot print, exactly as an unbound
        // child view cannot, and the path says which half it is about.
        const unbound = load('falsification', 'F25a-unbound-head-view.yaml');
        const reported = diagnostics(unbound);
        expect(reported.map((one: { id: string }) => one.id)).toEqual([
            'plan/unbound-tier-view',
        ]);
        expect(reported[0].path.endsWith('/head_view')).toBe(true);

        // A rule whose tier has members but no head this field also writes is
        // the layering case the tier rule itself already distinguishes: a
        // warning, because a layer may bring the head in.
        const headless = JSON.parse(JSON.stringify(document)) as Doc;
        (headless.scheme.data as { concepts: Array<{ id: string }> }).concepts =
            (
                headless.scheme.data as { concepts: Array<{ id: string }> }
            ).concepts.filter((one) => one.id !== 'PROGRAM_ROOT');
        (
            headless.scheme.data as {
                concepts: Array<{ parents?: string[] }>;
            }
        ).concepts[0].parents = ['PROGRAM_ROOT'];
        // Both formats declare the rule, so both report it.
        expect(diagnosticIds(headless)).toEqual([
            'plan/unbound-tier-view',
            'plan/unbound-tier-view',
        ]);
        expect(errorIds(headless)).toEqual([]);
    });

    it('rejects conflicting spellings for one composition head in every declaration order', () => {
        const document = load(
            'falsification',
            'F30-conflicting-tier-head-view.yaml',
        );
        expect(errorIds(document)).toEqual(['plan/conflicting-tier-head-view']);
        expect(validateDocument(document).ok).toBe(false);

        const reordered = structuredClone(document);
        const scheme = reordered.scheme as any;
        scheme.data.concepts.reverse();
        scheme.render.formats[0].fields[0].tiers.reverse();
        expect(errorIds(reordered)).toEqual([
            'plan/conflicting-tier-head-view',
        ]);

        // With no head_view, a head that is itself tiered uses its own tier's
        // view. That effective spelling must agree with an explicit head_view
        // on another child boundary.
        const inherited = structuredClone(document);
        const inheritedScheme = inherited.scheme as any;
        inheritedScheme.data.concepts.find(
            (concept: { id: string }) => concept.id === 'HEAD',
        ).tier = 'head';
        const inheritedTiers =
            inheritedScheme.render.formats[0].fields[0].tiers;
        inheritedTiers.unshift({
            tier: 'head',
            attached_by: '~',
            view: 'abbreviated',
        });
        delete inheritedTiers.find(
            (tier: { tier: string }) => tier.tier === 'alpha',
        ).head_view;
        inheritedTiers.find(
            (tier: { tier: string }) => tier.tier === 'beta',
        ).head_view = 'default';
        expect(errorIds(inherited)).toEqual([
            'plan/conflicting-tier-head-view',
        ]);

        // View ids describe spellings rather than semantic identities. Two
        // names that resolve to the same text make the same composed token and
        // therefore do not conflict.
        const sameSpelling = structuredClone(document);
        (sameSpelling.scheme.data as any).concepts.find(
            (concept: { id: string }) => concept.id === 'HEAD',
        ).views.abbreviated = 'HEAD';
        expect(errorIds(sameSpelling)).toEqual([]);
        expect(validateDocument(sameSpelling).ok).toBe(true);
    });

    it('publishes the same tier-head relation for resolved external vocabularies', () => {
        const conflict = load(
            'falsification',
            'F30-conflicting-tier-head-view.yaml',
        );
        const reversedConflict = structuredClone(conflict);
        (reversedConflict.scheme as any).data.concepts.reverse();
        (
            reversedConflict.scheme as any
        ).render.formats[0].fields[0].tiers.reverse();
        for (const document of [conflict, reversedConflict]) {
            const relation = tierHeadRelation(document);
            expect([...relation.headByConcept.entries()].sort()).toEqual([
                ['ALPHA', 'HEAD'],
                ['BETA', 'HEAD'],
            ]);
            expect(relation.diagnostics.map((one) => one.id)).toEqual([
                'plan/conflicting-tier-head-view',
            ]);
        }

        const ambiguous = load('falsification', 'F31-ambiguous-tier-head.yaml');
        const reversedAmbiguous = structuredClone(ambiguous);
        const reversedConcepts = (reversedAmbiguous.scheme as any).data
            .concepts;
        reversedConcepts.reverse();
        reversedConcepts
            .find((concept: { id: string }) => concept.id === 'CHILD')
            .parents.reverse();
        for (const document of [ambiguous, reversedAmbiguous]) {
            const relation = tierHeadRelation(document);
            expect([...relation.ambiguousConcepts]).toEqual(['CHILD']);
            expect(relation.headByConcept.has('CHILD')).toBe(false);
            expect(relation.diagnostics.map((one) => one.id)).toEqual([
                'plan/ambiguous-tier-head',
            ]);

            const narrowed = structuredClone(document);
            (narrowed.scheme as any).data.concepts = (
                narrowed.scheme as any
            ).data.concepts.filter(
                (concept: { id: string }) => concept.id !== 'HEAD_ONE',
            );
            const narrowedRelation = tierHeadRelation(narrowed);
            expect([...narrowedRelation.headByConcept.entries()]).toEqual([
                ['CHILD', 'HEAD_TWO'],
            ]);
            expect(narrowedRelation.diagnostics).toEqual([]);
        }
    });

    it('rejects multiple eligible composition parents without banning taxonomy parents', () => {
        const document = load('falsification', 'F31-ambiguous-tier-head.yaml');
        expect(errorIds(document)).toEqual(['plan/ambiguous-tier-head']);
        expect(validateDocument(document).ok).toBe(false);

        const reordered = structuredClone(document);
        const reorderedConcepts = (reordered.scheme.data as any).concepts;
        reorderedConcepts.reverse();
        reorderedConcepts
            .find((concept: { id: string }) => concept.id === 'CHILD')
            .parents.reverse();
        expect(errorIds(reordered)).toEqual(['plan/ambiguous-tier-head']);

        // HEAD_TWO remains a taxonomy parent, but this format does not write
        // it. Put it first to prove validation resolves the one eligible head
        // instead of accepting whichever parent declaration order presents.
        const oneEligible = structuredClone(document);
        const concepts = (oneEligible.scheme.data as any).concepts;
        concepts.find(
            (concept: { id: string }) => concept.id === 'HEAD_TWO',
        ).categories = ['taxonomy'];
        concepts.find(
            (concept: { id: string }) => concept.id === 'CHILD',
        ).parents = ['HEAD_TWO', 'HEAD_ONE'];
        expect(errorIds(oneEligible)).toEqual([]);
        expect(validateDocument(oneEligible).ok).toBe(true);
    });

    it('the expected-diagnostic table covers every falsification fixture', () => {
        // A new fixture with no row would otherwise be checked by nothing.
        expect(filesIn('falsification')).toEqual(Object.keys(EXPECTED).sort());
    });

    for (const [file, expected] of Object.entries(EXPECTED)) {
        it(`${file} reports exactly its named diagnostics`, () => {
            const document = load('falsification', file);
            expect(errorIds(document), file).toEqual(expected.errors);
            expect(warningIds(document), file).toEqual(expected.warnings);
        });
    }

    it('a warning does not make a document invalid', () => {
        // F05 is the framing case. The document is well-formed; the values that
        // cannot be written are a run-time result, so the document is not
        // refused.
        const result = validateDocument(
            load('falsification', 'F05-unframable-value.yaml'),
        );
        expect(result.ok).toBe(true);
        expect(result.errors).toEqual([]);
        expect(
            result.warnings.map((entry: { id: string }) => entry.id),
        ).toEqual(['plan/unframable-value']);
        expect(severityOf('plan/unframable-value')).toBe('warning');
        expect(severityOf('plan/overlapping-bindings')).toBe('error');
    });

    it('every diagnostic the walker can report has a fixture that fires it', () => {
        const fired = new Set<string>();
        for (const file of filesIn('falsification')) {
            for (const id of diagnosticIds(load('falsification', file))) {
                fired.add(id);
            }
        }
        expect([...fired].sort()).toEqual(
            [
                'plan/duplicate-attribute',
                'plan/ambiguous-tier-head',
                'plan/conflicting-tier-head-view',
                'plan/hierarchy-cycle',
                'plan/indeterminate-separator',
                'plan/non-adjacent-join',
                'plan/overlapping-bindings',
                'plan/overlapping-phrase-replacements',
                'plan/overlapping-phrases',
                'plan/phrase-head-not-bound',
                'plan/phrase-replacement-collision',
                'plan/phrase-replacement-not-written',
                'plan/phrase-replacement-unreadable',
                'plan/prefix-alias-collision',
                'plan/reserved-literal-collision',
                'plan/separator-alias-collision',
                'plan/unbound-tier-view',
                'plan/unframable-value',
                'plan/unknown-placeholder',
                'plan/unresolved-condition',
                'plan/unresolved-reference',
                'plan/unsettled-list',
            ].sort(),
        );
    });

    it('names a category that does not exist', () => {
        const document = load('falsification', 'F01-canonical-inline.yaml');
        (document.scheme.render as any).formats[0].fields[0].category =
            'no-such-category';
        expect(diagnosticIds(document)).toContain('plan/unresolved-reference');
    });

    it('rejects a narrowed concept outside the field category', () => {
        const document = load('falsification', 'F01-canonical-inline.yaml');
        const fields = (document.scheme.render as any).formats[0].fields;
        fields[1] = { category: 'level', concept: 'HANDLING_A' };

        const result = validateDocument(document);
        expect(result.ok).toBe(false);
        expect(result.warnings).toEqual([]);
        expect(diagnostics(document)).toMatchObject([
            {
                id: 'plan/unresolved-reference',
                severity: 'error',
                path: '/scheme/render/formats/0/fields/1/concept',
            },
        ]);

        fields[1] = { category: 'handling', concept: 'HANDLING_A' };
        expect(validateDocument(document).ok).toBe(true);
        expect(diagnostics(document)).toEqual([]);

        // The category can be inferred when the concept has exactly one.
        fields[1] = { concept: 'HANDLING_A' };
        expect(validateDocument(document).ok).toBe(true);
        expect(diagnostics(document)).toEqual([]);

        // An explicit choice remains valid when a concept belongs to both.
        const multiCategory = structuredClone(document);
        const multiScheme = multiCategory.scheme as any;
        multiScheme.data.concepts
            .find((concept: { id: string }) => concept.id === 'HANDLING_A')
            .categories.push('level');
        multiScheme.render.formats[0].fields[0] = {
            category: 'level',
            concept: 'HANDLING_A',
        };
        multiScheme.render.formats[0].fields[1] = {
            category: 'handling',
            concept: 'HANDLING_A',
        };
        expect(validateDocument(multiCategory).ok).toBe(true);
        expect(diagnostics(multiCategory)).toEqual([]);

        fields[1] = { category: 'no-such-category', concept: 'HANDLING_A' };
        expect(diagnostics(document).map((one) => one.path)).toEqual([
            '/scheme/render/formats/0/fields/1/category',
        ]);

        fields[1] = { category: 'handling', concept: 'NO_SUCH_CONCEPT' };
        expect(diagnostics(document).map((one) => one.path)).toEqual([
            '/scheme/render/formats/0/fields/1/concept',
        ]);
    });

    /**
     * The gate that keeps the others honest. Each rule is mutated on a fixture
     * that otherwise passes, and has to go red. A rule nobody can trip is a
     * rule that proves nothing about the ones that pass.
     */
    describe('sensitivity: removing the reason turns each rule red', () => {
        it('dropping a field separator trips the separator rule', () => {
            const document = load('design', 'inline-fields.yaml');
            delete (document.scheme.render as any).formats[0].fields[1]
                .separator;
            expect(diagnosticIds(document)).toContain(
                'plan/indeterminate-separator',
            );
        });

        it('dropping the exclusion trips the overlap rule', () => {
            const document = load('design', 'groups.yaml');
            const release = (document.scheme.render as any).formats[2];
            delete release.fields[1].exclude_concepts;
            expect(diagnosticIds(document)).toContain(
                'plan/overlapping-bindings',
            );
        });

        it('widening a single-valued category trips the attribute rule', () => {
            const document = load('design', 'xml-attributes.yaml');
            // The attribute pair is provably exclusive only because the category it
            // draws from holds one concept at a time.
            (document.scheme.data as any).categories[0].single = false;
            expect(diagnosticIds(document)).toContain(
                'plan/duplicate-attribute',
            );
        });

        it('reordering the joined pair trips the adjacency rule', () => {
            const document = load('design', 'joins.yaml');
            const fields = (document.scheme.render as any).formats[0].fields;
            [fields[1], fields[2]] = [fields[2], fields[1]];
            expect(diagnosticIds(document)).toContain('plan/non-adjacent-join');
        });

        it('renaming a tier view trips the tier rule', () => {
            const document = load('design', 'tiers.yaml');
            (document.scheme.render as any).formats[0].fields[0].tiers[0].view =
                'no-such-view';
            expect(diagnosticIds(document)).toContain('plan/unbound-tier-view');
        });

        it('a plain block format with free text carries the framing warning', () => {
            // Plain text has no escape, so the warning is the accounting for a
            // value the format cannot write back.
            const document = load('design', 'block-alternatives.yaml');
            expect(errorIds(document)).toEqual([]);
            expect(warningIds(document)).toEqual([
                'plan/unframable-value',
                'plan/unframable-value',
            ]);
        });

        it('a parent chain that closes trips the hierarchy rule', () => {
            const document = load('design', 'tiers.yaml');
            (document.scheme.data as any).concepts[0].parents = [
                'PROGRAM_LEAF',
            ];
            expect(diagnosticIds(document)).toContain('plan/hierarchy-cycle');
        });

        it('renaming a named condition trips the condition rule', () => {
            const document = load('design', 'groups.yaml');
            (document.scheme as any).named_conditions = {};
            expect(diagnosticIds(document)).toContain(
                'plan/unresolved-condition',
            );
        });

        it('a second placeholder in a view trips the placeholder rule', () => {
            const document = load('design', 'typed-values.yaml');
            (document.scheme.data as any).concepts[0].views.default =
                '{year}-{value}';
            expect(diagnosticIds(document)).toContain(
                'plan/unknown-placeholder',
            );
        });

        it('an unrelated single-valued membership does not prove exclusivity', () => {
            // The permissive direction. F14a compiles clean the moment the
            // proof is taken from the concept's whole membership set instead of
            // the category the field writes.
            const document = load(
                'falsification',
                'F14a-attribute-unrelated-category.yaml',
            );
            expect(errorIds(document)).toEqual(['plan/duplicate-attribute']);

            // Bind the fields to the single-valued category they actually share
            // and the pair becomes provable, which is the same rule reading the
            // other way.
            const fields = (document.scheme.render as any).formats[0].fields;
            fields[0].category = 'kind';
            fields[1].category = 'kind';
            expect(errorIds(document)).toEqual([]);
        });

        it('a parent chain between the two concepts defeats the cardinality proof', () => {
            const document = load(
                'falsification',
                'F14b-attribute-ancestor-pair.yaml',
            );
            expect(errorIds(document)).toEqual(['plan/duplicate-attribute']);

            // Break the chain and the same two fields are provably exclusive:
            // the closure no longer asserts one alongside the other.
            delete (document.scheme.data as any).concepts[1].parents;
            expect(errorIds(document)).toEqual([]);
        });

        it('the attribute pair stops being provable once its category is not the bound one', () => {
            const document = load('design', 'xml-attributes.yaml');
            expect(errorIds(document)).toEqual([]);
            // Put REVIEW_DATE in a second category and bind the field to that
            // one instead. The concepts still share `review`, but the field no
            // longer writes it, so the reading this format produces is not the
            // one the cardinality constrains.
            const concepts = (document.scheme.data as any).concepts;
            concepts[0].categories = ['review', 'review_date'];
            (document.scheme.render as any).formats[0].fields[0].category =
                'review_date';
            expect(errorIds(document)).toContain('plan/duplicate-attribute');
        });

        it('a predicate concept in two categories is no longer bounded by one cardinality', () => {
            // The `when` side of the proof. REVIEW_EVENT is a member of one
            // single-valued category, so asserting it rules out the other
            // writer's concept. Give it a second category and it can be
            // asserted there instead, with both fields active.
            const document = load('design', 'xml-attributes.yaml');
            expect(errorIds(document)).toEqual([]);
            const concepts = (document.scheme.data as any).concepts;
            concepts[1].categories = ['review', 'review_date'];
            // The field that writes it now has to name its category too, so
            // pin that down and keep the attribute question the only one left.
            (document.scheme.render as any).formats[0].fields[1].category =
                'review';
            (document.scheme.render as any).formats[1].fields[1].category =
                'review';
            expect(errorIds(document)).toEqual([
                'plan/duplicate-attribute',
                'plan/duplicate-attribute',
            ]);
        });

        it('a concept in two categories has to say which one the field binds', () => {
            const document = load('design', 'xml-attributes.yaml');
            (document.scheme.data as any).concepts[1].categories = [
                'review',
                'review_date',
            ];
            expect(errorIds(document)).toContain('plan/unresolved-reference');
        });

        it('renaming a conditional prefix condition trips the condition rule', () => {
            const document = load('design', 'conditional-affix.yaml');
            expect(errorIds(document)).toEqual([]);
            delete (document.scheme as any).named_conditions['owner-is-home'];
            expect(errorIds(document)).toContain('plan/unresolved-condition');
        });

        it('renaming the recognizer target trips the reference rule', () => {
            const document = load('design', 'recognizers.yaml');
            expect(errorIds(document)).toEqual([]);
            (document.scheme as any).parse.recognizers[0].binds[0].field =
                'citation';
            expect(errorIds(document)).toEqual(['plan/unresolved-reference']);
        });

        it('renaming the aliased category trips the reference rule', () => {
            const document = load('design', 'contextual-aliases.yaml');
            expect(errorIds(document)).toEqual([]);
            (
                document.scheme.data as any
            ).concepts[2].input_aliases[0].after_category = 'nope';
            expect(errorIds(document)).toEqual(['plan/unresolved-reference']);
        });

        it('two alternatives writing one concept is the shape, not an overlap', () => {
            const document = load('design', 'swap-alternatives.yaml');
            expect(errorIds(document)).toEqual([]);
        });

        for (const where of ['after', 'before'] as const) {
            it(`a field lifted out ${where} the alternatives is an overlap`, () => {
                // Both orders, because the answer must not depend on which
                // field the walker happened to reach first. Folding one claim
                // per alternative field into the format is what makes the
                // conflict visible either way.
                const document = load('design', 'swap-alternatives.yaml');
                const fields = (document.scheme.render as any).formats[0]
                    .fields;
                const lifted = structuredClone(fields[0].alternatives[0]);
                if (where === 'after') fields.push(lifted);
                else fields.unshift(lifted);
                expect(errorIds(document)).toContain(
                    'plan/overlapping-bindings',
                );
            });
        }

        it('two fields inside ONE alternative are an ordinary overlap', () => {
            // Exactly one alternative is active, so two of them writing a
            // concept is the shape. Two fields inside the SAME one are both
            // active together, which is the overlap the rule is for.
            const document = load('design', 'swap-alternatives.yaml');
            (
                document.scheme.render as any
            ).formats[0].fields[0].alternatives[0].fields.push({
                category: 'owner',
                separator: ' ',
            });
            expect(errorIds(document)).toContain('plan/overlapping-bindings');
        });

        it('a concept that implies both writers defeats the cardinality proof', () => {
            // The ancestor case generalized. It is not enough that neither
            // writer's concept implies the other: anything that implies both
            // puts both in the category at once through the same closure.
            const document = load(
                'falsification',
                'F14b-attribute-ancestor-pair.yaml',
            );
            const data = document.scheme.data as any;
            delete data.concepts[1].parents;
            expect(errorIds(document)).toEqual([]);

            data.categories.push({
                id: 'other',
                label: 'Other',
                rollup: 'union',
            });
            data.concepts.push({
                id: 'BOTH',
                name: 'Both instructions',
                views: { default: 'BOTH' },
                categories: ['other'],
                parents: ['BROAD', 'NARROW'],
            });
            expect(errorIds(document)).toEqual(['plan/duplicate-attribute']);
        });

        it('a recognizer may name a field by the concept it narrows to', () => {
            const document = load('design', 'recognizers.yaml');
            const field = (document.scheme.render as any).formats[0].fields[1];
            delete field.category;
            field.concept = 'REFERENCE_NUMBER';
            (document.scheme as any).parse.recognizers[0].binds[0].field =
                'REFERENCE_NUMBER';
            expect(errorIds(document)).toEqual([]);
        });

        it('reports a reserved-literal collision inside one category too', () => {
            // The hazard is free text and a fixed word reachable in the same
            // field. An `alternatives` wrapper is one way to get there and not
            // the common one: a category that holds both kinds of concept is,
            // and a rule that only looked at alternatives said nothing about it.
            const document = load('design', 'block-alternatives.yaml');
            const concepts = (document.scheme.data as any).concepts;
            delete concepts[4].text_input.encoding;
            // One category now holds the free-text date and a fixed word.
            concepts.push({
                id: 'REVIEW_RETIRED',
                name: 'Retired instruction',
                views: { default: 'RETIRED' },
                categories: ['review'],
            });
            const collisions = compilePlan(document).diagnostics.filter(
                (one: Diagnostic) =>
                    one.id === 'plan/reserved-literal-collision',
            );
            expect(collisions.map((one: Diagnostic) => one.path)).toContain(
                '/scheme/render/formats/0/fields/3/alternatives/0',
            );
        });

        it('a reserved-literal collision does not refuse the document', () => {
            // Enforcement is the run-time unrepresentable-value result against
            // the value that actually collided. A category holding an
            // instruction spelled as a word and one written as a description is
            // ordinary; refusing it would be a claim about the domain.
            const document = load('design', 'block-alternatives.yaml');
            delete (document.scheme.data as any).concepts[4].text_input
                .encoding;
            expect(diagnosticIds(document)).toContain(
                'plan/reserved-literal-collision',
            );
            expect(errorIds(document)).toEqual([]);
        });

        it('two options of one alternation may write one attribute', () => {
            // The alternation is the proof: one option is active, so the
            // element carries the name once. Two fields outside one still
            // have to prove it, which the next case checks stays true.
            const document = load('design', 'xml-attributes.yaml');
            const format = (document.scheme.render as any).formats[0];
            format.fields = [
                {
                    name: 'DelevelCode instruction',
                    alternatives: [
                        { attribute: 'reviewDate', concept: 'REVIEW_DATE' },
                        { attribute: 'reviewDate', concept: 'REVIEW_EVENT' },
                    ],
                },
            ];
            expect(errorIds(document)).toEqual([]);
        });

        it('two fields outside one alternation still have to prove it', () => {
            const document = load('design', 'xml-attributes.yaml');
            const format = (document.scheme.render as any).formats[0];
            format.fields = [
                { attribute: 'reviewDate', concept: 'REVIEW_DATE' },
                { attribute: 'reviewDate', concept: 'REVIEW_EVENT_DATE' },
            ];
            expect(diagnosticIds(document)).toContain(
                'plan/duplicate-attribute',
            );
        });

        it('untyping the value trips the reserved-literal rule', () => {
            const document = load('design', 'block-alternatives.yaml');
            // The block alternatives are safe because the date is encoded. Take
            // the encoding away and the free value can spell the code beside it.
            delete (document.scheme.data as any).concepts[4].text_input
                .encoding;
            expect(diagnosticIds(document)).toContain(
                'plan/reserved-literal-collision',
            );
        });
    });
});

// The engine reports these two warnings in the same words, and an author reads
// whichever checker ran.
describe('the wording an author reads', () => {
    const messages = (document: Doc, id: string): string[] =>
        diagnostics(document)
            .filter((one) => one.id === id && one.severity === 'warning')
            .map((one) => one.message);

    const noteScheme = (
        text: Record<string, unknown>,
        extra: Record<string, unknown> = {},
    ): Doc => ({
        scheme: {
            id: 'free-text',
            version: '1.0.0',
            name: 'Free text',
            data: {
                categories: [{ id: 'note', label: 'Note', rollup: 'union' }],
                concepts: [
                    {
                        id: 'TEXT',
                        views: '{value}',
                        categories: ['note'],
                        text_input: { encoding: { type: 'text' } },
                        ...text,
                    },
                    {
                        id: 'FIXED',
                        name: 'Fixed value',
                        views: { default: 'Fixed', short: 'Fx' },
                        categories: ['note'],
                    },
                    {
                        id: 'QUOTED',
                        name: 'Quoted value',
                        views: 'Say "so"',
                        categories: ['note'],
                    },
                ],
            },
            render: {
                formats: [
                    {
                        id: 'long',
                        surface: 'banner',
                        mode: 'inline',
                        fields: [{ category: 'note', separator: '/' }],
                    },
                ],
            },
            ...extra,
        },
    });

    const collision = (called: string): string =>
        `This field accepts free text for ${called} and also this fixed wording: "Fixed", "Say \\"so\\"". Free text that is exactly the same as fixed wording is read as the fixed value. Change the fixed wording if the two must stay apart; otherwise, leave it as it is.`;

    it('says a tier setting does nothing when the field writes no value in it', () => {
        expect(
            messages(
                load('falsification', 'D-unbound-tier-view.yaml'),
                'plan/unbound-tier-view',
            ),
        ).toEqual([
            'This field has a setting for values in the tier "element", but it writes no value in that tier, so the setting does nothing. Keep it if a layer will add values in that tier. Otherwise, remove it.',
        ]);
    });

    it.each([
        ['its name', { name: 'Typed text' }, '"Typed text"'],
        ['its id without a name', {}, '"TEXT"'],
        [
            'the text its field writes',
            { name: 'Typed text', views: { default: 'Typed' } },
            '"Typed"',
        ],
        [
            'that text after the value it hangs from',
            {
                name: 'Typed text',
                views: { default: 'Typed' },
                parents: ['FIXED'],
                tier: 'sub',
            },
            '"Fx-Typed"',
            {
                render: {
                    formats: [
                        {
                            id: 'long',
                            surface: 'banner',
                            mode: 'inline',
                            fields: [
                                {
                                    category: 'note',
                                    separator: '/',
                                    tiers: [
                                        {
                                            tier: 'sub',
                                            attached_by: '-',
                                            head_view: 'short',
                                        },
                                    ],
                                },
                            ],
                        },
                    ],
                },
            },
        ],
        [
            'its name without the mark it starts with',
            { name: '(U) Typed text' },
            '"Typed text"',
            {
                part: {
                    required: false,
                    embedded: [
                        {
                            pattern: '\\(([^()]+)\\)',
                            template: '({marking}) ',
                        },
                    ],
                },
            },
        ],
    ])(
        'names free text beside fixed wording by %s',
        (_, text, called, extra = {}) => {
            expect(
                messages(
                    noteScheme(text, extra),
                    'plan/reserved-literal-collision',
                ),
            ).toEqual([collision(called)]);
        },
    );

    it('names it by the format a surface writes a whole in by default', () => {
        const field = { category: 'note', separator: '/' };
        const format = { surface: 'banner', mode: 'inline', fields: [field] };
        const document = noteScheme(
            { name: 'Typed text', views: { default: 'Typed', short: 'Ty' } },
            {
                render: {
                    surfaces: [
                        {
                            surface: 'banner',
                            default: { whole: 'short' },
                            views: [
                                { id: 'long', format: 'long' },
                                { id: 'short', format: 'short' },
                            ],
                        },
                    ],
                    formats: [
                        { ...format, id: 'long' },
                        { ...format, id: 'short', view: 'short' },
                    ],
                },
            },
        );
        const [inLong] = messages(document, 'plan/reserved-literal-collision');
        expect(inLong).toBe(collision('"Ty"'));
    });
});

describe('a field that declares `unspelled`', () => {
    const withField = (field: Record<string, unknown>): Doc => ({
        scheme: {
            id: 'closed-view',
            version: '1.0.0',
            name: 'Closed view',
            data: {
                categories: [
                    { id: 'control', label: 'Control', rollup: 'union' },
                ],
                concepts: [
                    {
                        id: 'LISTED',
                        name: 'Listed',
                        views: { default: 'LSD', short: 'LS' },
                        categories: ['control'],
                    },
                    {
                        id: 'UNLISTED',
                        name: 'Unlisted',
                        views: { default: 'ULS' },
                        categories: ['control'],
                    },
                ],
            },
            render: {
                formats: [
                    {
                        id: 'closed',
                        surface: 'banner',
                        view: 'short',
                        fields: [
                            { category: 'control', separator: '/', ...field },
                        ],
                    },
                ],
            },
        },
    });

    it('is accepted on a view_only field', () => {
        expect(
            errorIds(withField({ view_only: true, unspelled: ['UNLISTED'] })),
        ).toEqual([]);
    });

    it('is refused on a field that is not view_only', () => {
        expect(diagnostics(withField({ unspelled: ['UNLISTED'] }))).toEqual([
            expect.objectContaining({
                id: 'plan/unspelled-without-view-only',
                severity: 'error',
                path: '/scheme/render/formats/0/fields/0/unspelled',
            }),
        ]);
    });
});

describe('a group that declares `phrase_replacements`', () => {
    const ROWS = '/scheme/render/formats/1/fields/0/phrase_replacements';

    /** The accepted fixture, whose second format has a group at field 0. */
    function accepted() {
        const document = load(
            'falsification',
            'F32-phrase-replacements.yaml',
        ) as any;
        const [short, long] = document.scheme.render.formats;
        return {
            document,
            concepts: document.scheme.data.concepts,
            categories: document.scheme.data.categories,
            short,
            long,
            group: long.fields[0],
        };
    }

    it('accepts a valid document, texts and read-only spelling included', () => {
        // `N2` is also an input alias of H_ONE, which writes other text.
        const { document } = accepted();
        expect(validateDocument(document)).toMatchObject({
            ok: true,
            errors: [],
            warnings: [],
        });
    });

    it('refuses the same form once the other field writes it', () => {
        const { document, concepts } = accepted();
        concepts.at(-1).views.short = 'N2';
        const [found, ...rest] = diagnostics(document);
        expect(rest).toEqual([]);
        expect(found.id).toBe('plan/phrase-replacement-collision');
        expect(found.message).toContain('already writes it for `H_ONE`');
    });

    it.each([
        ['names a value twice', ['NORTH', 'NORTH'], 'more than once'],
        [
            'names two values of a category that holds one',
            ['NORTH', 'SOUTH', 'LEVEL_ONE'],
            'holds one value at a time',
        ],
        [
            'lists values out of the order the group writes',
            ['LEVEL_ONE', 'NORTH'],
            'in that order',
        ],
    ])('refuses a phrase that %s', (_label, phrase, message) => {
        const { document, group } = accepted();
        group.phrase_replacements = [{ phrase, written_as: 'NEW' }];
        expect(diagnostics(document)).toEqual([
            expect.objectContaining({
                id: 'plan/phrase-replacement-not-written',
                path: `${ROWS}/0/phrase`,
                message: expect.stringContaining(message),
            }),
        ]);
    });

    it('refuses a value that two categories of the group hold', () => {
        const { document, concepts } = accepted();
        concepts[0].categories = ['region', 'level'];
        expect(
            diagnostics(document).map((entry) => [entry.id, entry.path]),
        ).toContainEqual([
            'plan/phrase-replacement-not-written',
            `${ROWS}/0/phrase`,
        ]);
    });

    it('refuses a value that a view_only field leaves out', () => {
        const { document, long, group } = accepted();
        long.view = 'formal';
        group.fields[0].view_only = true;
        const [found, ...rest] = diagnostics(document);
        expect(rest).toEqual([]);
        expect(found.id).toBe('plan/phrase-replacement-not-written');
        expect(found.message).toContain('does not spell it');
    });

    it.each([
        ['the separator of a field beside it', 'NEW/', {}],
        ['a join of another format', 'NEW-', { joins: '-' }],
        ['another spelling of a separator', 'and new', { alias: ' AND ' }],
        ['what another format writes between values', '+NEW', { short: '+' }],
    ])(
        'refuses a written form that starts or ends with %s',
        (_label, form, { joins, alias, short: other }: any) => {
            const { document, group, short, long } = accepted();
            if (joins !== undefined)
                short.fields[0].alternatives[1].joins = [
                    { between: ['region', 'level'], separator: joins },
                ];
            if (alias !== undefined) long.separator_aliases = [alias];
            if (other !== undefined) short.fields[1].separator = other;
            group.phrase_replacements[0].written_as = form;
            expect(diagnostics(document)).toEqual([
                expect.objectContaining({
                    id: 'plan/phrase-replacement-unreadable',
                    path: `${ROWS}/0/written_as`,
                    message: expect.stringContaining('starts or ends with'),
                }),
            ]);
        },
    );

    it('accepts a form that only ends in the letters of a separator', () => {
        const { document, group, long } = accepted();
        long.separator_aliases = [' AND '];
        group.phrase_replacements[0].written_as = 'HIGHLAND';
        expect(diagnostics(document)).toEqual([]);
    });

    it('refuses a written form of nothing but spaces', () => {
        const { document, group } = accepted();
        group.phrase_replacements[0].written_as = '  ';
        expect(errorIds(document)).toEqual([
            'plan/phrase-replacement-unreadable',
        ]);
    });

    it('refuses the value a form of another format on the surface writes', () => {
        // `L2` is LEVEL_TWO in the short format, and one surface is read as
        // one set of spellings.
        const { document, group } = accepted();
        group.phrase_replacements[0].written_as = 'L2';
        expect(errorIds(document)).toEqual([
            'plan/phrase-replacement-collision',
        ]);
    });

    it('compares nothing between formats of different surfaces', () => {
        const { document, long, group } = accepted();
        document.scheme.scopes.push({ id: 'notice', label: 'Notice' });
        long.surface = 'notice';
        group.phrase_replacements[0].written_as = 'L2';
        expect(diagnostics(document)).toEqual([]);
    });

    it('works out a regular phrase from joins, affixes and per-value text', () => {
        const { document, group } = accepted();
        group.separator = '~';
        group.joins = [{ between: ['region', 'level'], separator: ' ' }];
        group.fields[0].each = { prefix: '<', suffix: '>' };
        group.fields[1].prefix = 'at ';
        group.phrase_replacements = [
            { phrase: ['SOUTH', 'LEVEL_ONE'], written_as: 'LOWER SOUTH' },
            {
                phrase: ['NORTH', 'LEVEL_TWO'],
                written_as: '<SOUTH> at LEVEL ONE',
            },
        ];
        expect(diagnostics(document)).toEqual([
            expect.objectContaining({
                id: 'plan/phrase-replacement-collision',
                path: `${ROWS}/1/written_as`,
            }),
        ]);
    });

    it('refuses a form that holds what a join or `surface_separator` writes', () => {
        const { document, long, group } = accepted();
        const refused = () =>
            diagnostics(document).map(({ id, message }) => [
                id,
                /contains "(.*?)"/.exec(message)?.[1],
            ]);
        const unreadable = 'plan/phrase-replacement-unreadable';
        group.phrase_replacements[0].written_as = 'N-L';
        group.joins = [{ between: ['region', 'level'], separator: '-' }];
        expect(refused()).toEqual([[unreadable, '-']]);
        group.joins = undefined;
        long.fields.push({ name: 'Rest', fields: [] });
        long.joins = [
            { between: ['Region and level', 'handling'], separator: '-' },
        ];
        expect(refused()).toEqual([[unreadable, '-']]);
        long.fields.pop();
        long.joins = undefined;
        document.scheme.render.surface_separator = '-';
        expect(diagnostics(document)).toContainEqual(
            expect.objectContaining({
                id: unreadable,
                message: expect.stringContaining('surface_separator'),
            }),
        );
    });

    /** The group with a heading, its list and another value after them. */
    function headed(position?: 'last') {
        const parts = accepted();
        const { document, categories, concepts, group } = parts;
        categories.push(
            { id: 'sharing', label: 'Sharing', rollup: 'union' },
            { id: 'recipients', label: 'Recipients', rollup: 'union' },
        );
        concepts.push(
            {
                id: 'SHARE',
                name: 'Share',
                views: 'SHARE',
                categories: ['sharing'],
                list: 'recipients',
            },
            {
                id: 'ZED',
                name: 'Zed',
                views: 'ZED',
                categories: ['sharing'],
            },
            {
                id: 'ANN',
                name: 'Ann',
                views: 'ANN',
                categories: ['recipients'],
            },
        );
        group.fields = [
            { category: 'level' },
            {
                category: 'sharing',
                separator: ' ',
                phrases: [
                    {
                        head: 'SHARE',
                        separator: ' ',
                        head_position: position,
                        fields: [{ category: 'recipients', separator: ', ' }],
                    },
                ],
            },
        ];
        for (const format of document.scheme.render.formats) {
            format.fields = format.fields.filter(
                (field: any) => field.category !== 'handling',
            );
        }
        return parts;
    }

    it.each([
        ['last', ['LEVEL_ONE', 'ANN', 'SHARE']],
        [undefined, ['SHARE', 'ANN', 'ZED']],
        [undefined, ['LEVEL_ONE', 'ANN']],
    ] as const)(
        'refuses a value of the list of a heading written %s: %j',
        (position, phrase) => {
            const { document, group } = headed(position as any);
            group.phrase_replacements = [
                { phrase: [...phrase], written_as: 'NEW' },
            ];
            expect(diagnostics(document)).toEqual([
                expect.objectContaining({
                    id: 'plan/phrase-replacement-unreadable',
                    path: `${ROWS}/0/phrase`,
                    message: expect.stringContaining('`ANN` is written in the'),
                }),
            ]);
        },
    );

    it('accepts a heading without its list', () => {
        const { document, group } = headed();
        group.phrase_replacements = [
            { phrase: ['LEVEL_ONE', 'SHARE'], written_as: 'NEW' },
        ];
        expect(diagnostics(document)).toEqual([]);
    });

    it('leaves an id a concept import may produce to the runtime', () => {
        const { document, group } = accepted();
        document.scheme.data.concept_imports = [
            {
                id: 'regions',
                attribution: { name: 'Example list', license: 'CC0-1.0' },
                records: [{ code: 'EAST' }],
                mapping: { concept: { id: 'code', categories: "'region'" } },
            },
        ];
        group.phrase_replacements = [
            { phrase: ['EAST', 'LEVEL_ONE'], written_as: 'LOWER EAST' },
        ];
        expect(validateDocument(document).errors).toEqual([]);
        // The rest of the row is still checked.
        group.phrase_replacements[0].written_as = 'LEVEL ONE';
        expect(errorIds(document)).toEqual([
            'plan/phrase-replacement-collision',
        ]);
    });

    it('holds a layer to what its rows say on their own', () => {
        // The stack below a layer may declare EAST. No stack makes one value a
        // phrase.
        const { document, group } = accepted();
        document.scheme.type = 'layer';
        group.phrase_replacements = [
            { phrase: ['EAST', 'LEVEL_ONE'], written_as: 'E1' },
        ];
        expect(diagnostics(document)).toEqual([]);
        group.phrase_replacements[0].phrase = ['EAST'];
        expect(errorIds(document)).toEqual([
            'plan/phrase-replacement-not-written',
        ]);
    });
});

describe('the `list` of a concept', () => {
    /** Two concepts that may head the list `who`, laid out in one format. */
    function laidOut(fields: object[]) {
        const document = load('falsification', 'F01-canonical-inline.yaml');
        const { scheme } = document as any;
        scheme.data = {
            categories: ['tag', 'who', 'where'].map((id) => ({
                id,
                label: id,
                rollup: 'union',
            })),
            concepts: [
                { id: 'XX', name: 'X', views: 'XX', categories: ['tag'] },
                { id: 'YY', name: 'Y', views: 'YY', categories: ['tag'] },
                { id: 'ANN', name: 'Ann', views: 'ANN', categories: ['who'] },
                { id: 'BAY', name: 'Bay', views: 'BAY', categories: ['where'] },
            ],
        };
        delete scheme.rules;
        delete scheme.requirements;
        scheme.render.formats = [
            { ...scheme.render.formats[0], id: 'one', fields },
        ];
        scheme.render.default = 'one';
        return {
            document: scheme,
            concepts: scheme.data.concepts,
            whole: document,
        };
    }
    const found = (document: any) =>
        diagnostics(document).map(({ id, path }) => [id, path]);
    const plain = ['tag', 'who', 'where'].map((category) => ({
        category,
        separator: ', ',
    }));
    const headed = (head: string) => ({
        category: 'tag',
        separator: '/',
        phrases: [
            {
                head,
                separator: ' ',
                fields: [{ category: 'who', separator: ', ' }],
            },
        ],
    });
    const at = (concept: number) => `/scheme/data/concepts/${concept}/list`;

    it.each([
        ['no category', { XX: 'nope' }, 'plan/unresolved-reference', at(0)],
        ['its own category', { XX: 'tag' }, 'plan/unsettled-list', at(0)],
        [
            'the list of another concept',
            { XX: 'who', YY: 'who' },
            'plan/unsettled-list',
            at(1),
        ],
    ])('names %s', (_label, lists, id, path) => {
        const { whole, concepts } = laidOut(plain);
        for (const concept of concepts) {
            Object.assign(concept, { list: (lists as any)[concept.id] });
        }
        expect(found(whole)).toEqual([[id, path]]);
    });

    it('is left open in a layer, but for what the layer says itself', () => {
        const { document, whole, concepts } = laidOut([headed('XX')]);
        document.type = 'layer';
        concepts[0].list = 'inherited';
        expect(found(whole)).toEqual([]);
        concepts[0].list = 'tag';
        expect(found(whole)).toEqual([['plan/unsettled-list', at(0)]]);
    });

    const group = (...fields: object[]) => ({
        name: 'g',
        separator: ' ',
        fields,
    });
    const who = { category: 'who', separator: ', ' };
    it.each([
        ['a group', group({ concept: 'XX' }, who)],
        [
            'a group in it',
            group({ concept: 'XX' }, { ...group(who), name: 'in' }),
        ],
        [
            'an option in it',
            group({ concept: 'XX' }, { name: 'either', alternatives: [who] }),
        ],
        ['a phrase', headed('XX')],
        ['a phrase in an option', { name: 'o', alternatives: [headed('XX')] }],
    ])('is asked for where %s writes the two together', (_label, field) => {
        const { whole, concepts } = laidOut([field]);
        expect(found(whole)).toEqual([['plan/unsettled-list', at(0)]]);
        concepts[0].list = 'who';
        expect(found(whole)).toEqual([]);
    });

    it('may be `none` beside a list and not at the head of a phrase', () => {
        const beside = laidOut([group({ concept: 'XX' }, who)]);
        beside.concepts[0].list = 'none';
        expect(found(beside.whole)).toEqual([]);
        for (const list of ['none', 'where']) {
            const head = laidOut([headed('XX')]);
            head.concepts[0].list = list;
            expect(found(head.whole)).toEqual([
                [
                    'plan/unsettled-list',
                    '/scheme/render/formats/0/fields/0/phrases/0/head',
                ],
            ]);
        }
    });
});

describe('a layer that restates a format', () => {
    /** The accepted layer, whose format names only what the base declares. */
    function restated() {
        const document = load(
            'falsification',
            'F33-layer-restates-format.yaml',
        ) as any;
        const [format] = document.scheme.render.formats;
        return { document, format };
    }

    it.each(filesIn('design'))(
        'accepts each format of %s with nothing it names declared',
        (file) => {
            const { render } = load('design', file).scheme as any;
            for (const format of render.formats ?? []) {
                const { document } = restated();
                document.scheme.render.formats = [format];
                expect(validateDocument(document).errors, format.id).toEqual(
                    [],
                );
            }
        },
    );

    it('refuses the same names in a scheme, which inherits nothing', () => {
        const { document } = restated();
        document.scheme.type = 'scheme';
        delete document.scheme.layer;
        const field = '/scheme/render/formats/0/fields';
        expect(
            diagnostics(document).map((entry) => [entry.id, entry.path]),
        ).toEqual(
            expect.arrayContaining([
                ['plan/unresolved-condition', `${field}/0`],
                ['plan/unresolved-reference', `${field}/0/fields/0/category`],
                ['plan/unresolved-reference', `${field}/1/exclude_concepts`],
                ['plan/unresolved-reference', `${field}/1/phrases/0/head`],
                ['plan/unresolved-reference', `${field}/2/concept`],
            ]),
        );
    });

    it('may write a surface it inherits beside a scope it adds', () => {
        const { document } = restated();
        document.scheme.scopes = [{ id: 'notice', label: 'Notice' }];
        expect(validateDocument(document).errors).toEqual([]);
    });

    it.each([
        [
            'two phrases with one head',
            (fields: any[]) => fields[1].phrases.push(fields[1].phrases[0]),
            'plan/overlapping-phrases',
        ],
        [
            'a phrase whose head the field excludes',
            (fields: any[]) => (fields[1].phrases[0].head = 'H_TWO'),
            'plan/phrase-head-not-bound',
        ],
        [
            'two fields that write one concept',
            (fields: any[]) => fields.push(fields[2]),
            'plan/overlapping-bindings',
        ],
        [
            'a join between fields that are not adjacent',
            (_fields: any[], format: any) =>
                (format.joins = [
                    { between: ['Region and level', 'H_TWO'], separator: ' ' },
                ]),
            'plan/non-adjacent-join',
        ],
    ])('still refuses %s', (_label, change, id) => {
        const { document, format } = restated();
        change(format.fields, format);
        expect(errorIds(document)).toEqual([id]);
    });

    it('still refuses one attribute written twice for one concept', () => {
        const { document, format } = restated();
        delete format.separator;
        format.syntax = { type: 'xml-attributes' };
        const field = (concept: string) => ({
            category: 'level',
            concept,
            attribute: 'level',
        });
        // The base may hold one level at a time, so two levels are left to it.
        format.fields = [field('LEVEL_ONE'), field('LEVEL_TWO')];
        expect(errorIds(document)).toEqual([]);
        format.fields = [field('LEVEL_ONE'), field('LEVEL_ONE')];
        expect(errorIds(document)).toContain('plan/duplicate-attribute');
    });
});
