# @ezclassify/validator

Validates the scheme, guide, access, context and crosswalk documents you
author for EzClassify. It checks that each document is well-formed against the
same JSON Schemas the product publishes. It does not validate markings: to
check a marking such as a CAPCO or CUI banner line, use an EzClassify runtime.
No license, no account, and no network.

```bash
npx @ezclassify/validator my-scheme.yaml
npx @ezclassify/validator schemes/          # walks a directory
npx @ezclassify/validator --kind guide g.yaml
```

It reads the kind off the document's envelope key, so a scheme file
(`scheme:`), a guide (`guide:`), an access policy (`access:`), a context
(`context:`), and a crosswalk (`crosswalk:`) all validate without being told
which is which. `--kind` forces one when you want a file checked as something
it does not announce.

Directories are walked recursively. A file inside one that carries no
recognized envelope is skipped, because a scheme folder legitimately holds
other YAML and JSON. A file you name explicitly is always validated, so you
always get an answer about the file you asked about.
Malformed YAML or JSON inside a walked directory is reported as a failure:
its envelope cannot be checked until it parses.

## What it checks, and what it does not

It checks required fields, types, enums, and document structure. Scheme checks
also report invalid rule-field combinations and authored-format plan problems,
such as references or delimiters that cannot describe usable output. Findings
include a document pointer; errors fail validation, while warnings leave an
otherwise valid document accepted.

A scheme can list warnings its author expects under `accepted_warnings`, each
with a reason:

```yaml
scheme:
    id: river-survey
    accepted_warnings:
        - warning: plan/unbound-tier-view
          category: site
          tier: station
          reason: Each region adds its own stations in a layer.
```

This scheme accepts the warning that no site is written in the tier `station`,
because each region adds its own stations in a layer. The warning moves from
`warnings` to `accepted`, and nothing else about the document changes.

- Two warnings can be accepted: `plan/unbound-tier-view`, for a tier setting with
  no values, and `plan/reserved-literal-collision`, for free text beside fixed
  wording in one category. Naming anything else is an error, and so is leaving
  out the reason. A warning can be accepted when it carries a `place`.
- An entry covers its category in every format. Add `format` to cover one.
- The tier warning stays while the field writes a value below another of its
  values in a tier it has no setting for, because the tier may be misnamed and
  the value written wrongly. It also stays when this package cannot see every
  value: in a layer, which it reads without its base, and in a scheme whose
  concept import gives its concepts parents. A runtime reads the whole stack.
- In a stack, a base's entry stops covering an unused tier once a later layer adds
  a value with a `tier` or `parents` to that category. The layer lists its own
  entry for a tier that is still empty.

A rule that requires the values of one category in another, with
`target: { values_of: owners }`, is refused when its two categories could never
satisfy it: they are the same, one does not exist, the `category` holds one value,
no concept belongs to both, or a concept in both takes typed text. A layer is
checked without its base, so only the first of these is reported there. Checking
one file leaves out what only the composed scheme can show: a layer that removes
the `category`, a `values_of` category that another document should define, or
imported concepts that leave nothing in both; a runtime refuses those at load.

It does not check behavior. Whether your rules fire the way you meant, whether
a layer composes the way you intended, whether an access policy denies what you
think it denies: those are questions for a runtime, and no schema can answer
them. Nothing in this package loads a scheme, resolves a layer, evaluates a
rule, or makes an access decision.

`--quiet` suppresses the per-file success lines and accepted warnings. Failures
and other warnings are still printed.

## Exit codes

| Code | Meaning                                                     |
| ---- | ----------------------------------------------------------- |
| `0`  | Every document validated.                                   |
| `1`  | At least one document failed, or no documents were found.   |
| `2`  | Usage error: an unknown option, a bad `--kind`, no targets. |

A mistyped path is reported as a failed document rather than ending the run, so
one bad argument does not hide the answer for everything else you named.

## As a library

```js
import { validateFile, validateTargets } from '@ezclassify/validator';

const result = validateFile('my-scheme.yaml');
// { file, ok, kind, errors: [{ path, message }], warnings: [], accepted: [] }
```

## License

Apache-2.0. See [LICENSE](./LICENSE).
