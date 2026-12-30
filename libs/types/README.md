# @ezclassify/types

Canonical document, wire, and adapter interfaces shared by the EzClassify runtime, clients, and UI. This package declares contracts; it does not evaluate marking or access policy.

## Contents

- Adapter contracts all engine implementations satisfy: `SchemeEngineAdapter`, `GuideEngineAdapter`, `AccessEngineAdapter`, and the composed `ContextAdapter`. Each has a `Local` narrowing that returns values and a `Remote` narrowing that returns Promises; every method on a base contract works either way
- Input contracts (`SchemeDefinition`, `GuideDefinition`, `AccessDefinition`): the shapes expected for scheme/guide/access YAML/JSON documents
- View types (`SchemePublicView`, `SchemeMetaView`, `CategoryView`, `ConceptView`): typed read-only projections returned by engine operations
- Process/scan result types, assertion types, and diagnostic types
- A small set of runtime helpers, the only exports that are not types: `isContextAdapter` narrows an injected engine to the composed `ContextAdapter`; `resolveVocabulary`, `roleNoun`, and `referenceSurfaceLabel` (with the `GENERIC_ROLE_NOUNS` and `GENERIC_REFERENCE_SURFACE_NOUNS` fallbacks) decide the display word an artifact wears; `describeOutcome` renders a guide rule's outcome and `buildCategoryMap` indexes a flat marking by category. These helpers ship here so producers and consumers use the same representation

The shapes are hand-written to match the wire format; no code generation required. The helpers are pure, dependency-free, and hold no state.

The package also has an `@ezclassify/types/internal` entry. It holds the in-memory shapes an engine works with after loading a document, and it exists for EzClassify's own runtime packages, which take it at the same release-train version as the rest of the release. It is not for use outside EzClassify: nothing in it is a published contract, and it changes between releases without notice. Type against the root entry.

## Install

```bash
npm install @ezclassify/types
```

The long-running operations take an optional `signal`, so the emitted
declarations reference the global `AbortSignal`. Node 22 and every current
browser provide it. If you compile against `"lib": ["ES2022"]` with no DOM lib
and no `@types/node`, add one of those or the declarations will not resolve
that name.

## Author notes

Use `documentation` to explain an authoring decision on a document or on
the declaration it concerns. For example, a category can explain why it
leaves a requirement to a rule.

```yaml
- id: department
  label: Department
  required: false
  rollup: union
  documentation: |-
      Contractors supply a sponsor instead of a department.
      The affiliation rule accepts either one.
```

The field holds plain text. Anyone who receives the exported YAML or JSON
can read it. The engine ignores it when evaluating rules. Use `citation` for
the source of a requirement and `message` for what a rule tells the user.

## Conditions over contributors

A boolean condition block can evaluate the same expression against each input
that contributed to an aggregate:

```yaml
when:
    target: contributors
    quantifier: any
    all:
        - { category: level, operator: min_rank, value: 1 }
        - { category: handling, operator: not_has_concept, value: SHARE }
```

Both predicates must match the same contributor. `quantifier` combines the
per-contributor results using `any`, `all` (the default), or `none`. Missing or
empty contributor sets never satisfy a contributor block. The quantifier is
valid only with `target: contributors`; the runtime rejects other combinations.
A leaf condition with `target: contributors` requires every contributor to
satisfy it.

## Conditions against a list of values

`subset_of` compares a category with another category named in `value`, or with
the concepts listed in `values`. This condition holds when `handling` holds
nothing except `SHARE` and `INTERNAL`:

```yaml
when: { category: handling, operator: subset_of, values: [SHARE, INTERNAL] }
```

Put it under `none` to ask whether the category holds a concept outside the
list:

```yaml
when:
    none:
        - { category: handling, operator: subset_of, values: [SHARE, INTERNAL] }
```

An empty category satisfies the first form and not the second. A group concept
is compared as it stands in the marking and is not expanded to its members.

A rule that relaxes something when only the listed concepts are present needs a
`has_content` condition beside the list, or it also relaxes a marking that says
nothing about the category:

```yaml
when:
    all:
        - { category: handling, is: has_content }
        - { category: handling, operator: subset_of, values: [SHARE, INTERNAL] }
```

## Naming a condition

A named condition can carry a name and a sentence, the same two fields a rule
and a rollup pipeline have. Tools show them in place of the id:

```yaml
named_conditions:
    has-recipient:
        name: Has a recipient
        explanation: The marking names at least one recipient.
        category: recipients
        is: has_content
rules:
    - id: recipient-forbids-seal
      when: { named_condition: has-recipient }
      action: forbid
      target: SEALED
```

Write the test as one condition or as an `any`, `all` or `none` block. Neither
field changes a result, and a condition written inline in a rule has neither.

## Adding a value and checking for one

`add` puts a value in. `require` only checks:

```yaml
rules:
    - id: internal-adds-seal
      when: INTERNAL
      action: add
      target: SEALED
      category: handling
      message: An internal marking is sealed.
    - id: event-requires-date
      when: REVIEW_EVENT
      action: require
      target: REVIEW_DATE
      message: Provide the date of the event.
```

The first adds `SEALED` to `handling`, and the marking is still checked for it.
If another rule forbids `SEALED`, the marking is refused with the message. The
second never adds a date; it asks for one, and finds it in any category.

`category` belongs on `add` and is refused on a `require` that lists its
targets. To check for a value
in one category without adding it, use `require_any` with that category. This
matters for a concept in several categories: a department may own a document and
also be on its sharing list, and only one of the two is what the rule needs.
`require_any` passes when one target is there, so write one rule for each target
when all of them are needed.

`require_any` never adds a value. Like `require`, it is a prerequisite in a
picker unless its `phases` leave out `suggest`.

## Requiring the values of one category in another

Sometimes the values a rule needs are the ones the author wrote somewhere else.
Every team that owns a project must also be on its sharing list:

```yaml
- id: owners-can-see-it
  action: require
  target: { values_of: owners }
  category: shared_with
  message: Every owner must be able to see the project. Share it with each of them.
```

Read it as "require the values of owners in shared_with". `values_of` names the
category whose values are needed, and `category` says where they must also be.

| Marking                                        | Result                                       |
| ---------------------------------------------- | -------------------------------------------- |
| `PLAN//OWNERS ATLAS//SHARED WITH ATLAS, CEDAR` | Valid. Every owner is on the list.           |
| `PLAN//OWNERS ATLAS, BIRCH//SHARED WITH ATLAS` | One error. The fix adds `BIRCH`.             |
| `PLAN//OWNERS ATLAS, BIRCH`                    | One error. The fix adds `ATLAS` and `BIRCH`. |
| `PLAN//OWNERS BIRCH//SHARED WITH PARTNERS`     | Valid where the scheme expands `PARTNERS`.   |
| `PLAN//SHARED WITH CEDAR`                      | Valid. There is no owner to ask for.         |

The rule only checks. It never adds a value, and the author decides whether to
accept the fix. The fix adds every missing value and never takes out an owner.
There is no fix when the sharing list cannot hold a missing value or has no room
for it, or when adding one would break another rule and no combined fix works.

The rule reads the settled marking, so a value that a default or another rule put
on the list counts. A group counts as those of its members that belong to
`shared_with`, and only where it is `expandable` and an `expand_group` rule for
`shared_with` applies.

A scheme is refused when the two categories are the same, when they have no
concept in common, when `category` holds only one value, or when a concept in both
takes typed text.

To require a fixed value on the same list, write a second rule with `require_any`.
[`scheme-with-required-values.yaml`](https://github.com/ezclassify/contracts/blob/main/libs/types/examples/scheme-with-required-values.yaml)
has both.

## A concept and its list

Some concepts come with a list: a sharing control and the recipients it names.
The concept says which category that is:

```yaml
- id: SHARE_WITH
  name: Share with
  categories: [handling]
  views: { default: SHARE WITH }
  list: recipients
```

The two go together. A marking that holds a recipient also holds `SHARE_WITH`,
and whatever removes `SHARE_WITH` removes the recipients. That includes a rollup
step that says `remove: [SHARE_WITH]` and nothing about the recipients: the
combined marking has neither.

A layout never decides this. When a format writes a concept in the same group
as the values of another category, the concept has to say whether that category
is its list. If they only sit together, write `list: none`.

## Writing a phrase in an irregular form

A group writes its values in their own spellings. Some values are written
differently when they appear together, the way an irregular verb does not follow
its conjugation. The group says which ones:

```yaml
- name: Region and level
  separator: ' '
  fields: [{ category: region }, { category: level }]
  phrase_replacements:
      - phrase: [NORTH, LEVEL_TWO]
        written_as: N2
        name: Northern two
```

A marking that holds `NORTH` and `LEVEL_TWO` is written `N2`, and `N2` is read
as both values. Every other region and level is written as before.

A row names concept ids. `N2` is a spelling and not a value, so rules and access
policies keep naming `NORTH` and `LEVEL_TWO`. A row can also carry a
`definition`, `guidance` and `citation`. Rows for the same values in other
formats share these texts, so only one row states them.

The public view lists a phrase under each format that writes it, in `phrases`.
There every concept comes with its category, taken from the group field that
writes it. A concept can belong to several categories, and `NORTH` in another
category of the same marking is not part of this phrase.

## License

Apache-2.0. See [LICENSE](./LICENSE).
