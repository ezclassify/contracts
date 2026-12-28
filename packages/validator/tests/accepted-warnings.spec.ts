import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
// @ts-expect-error -- the validator ships as plain ESM JavaScript, no types.
import { SCHEMAS, validateDocument, validateFile } from '../src/index.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../..');
const contractFixtures = path.join(here, 'fixtures/format-contract');
const fixtures = path.join(contractFixtures, 'accepted-warnings');
const example = path.join(
    repoRoot,
    'libs/types/examples/scheme-with-accepted-warnings.yaml',
);

const TIER = 'plan/unbound-tier-view';
const COLLISION = 'plan/reserved-literal-collision';

interface Finding {
    id: string;
    path: string;
    message: string;
    place?: { format: string; category: string; tier?: string };
    reason?: string;
    acceptedAt?: string;
}

interface Result {
    ok: boolean;
    errors: Finding[];
    warnings: Finding[];
    accepted: Finding[];
}

const load = (file: string): any => parseYaml(fs.readFileSync(file, 'utf8'));
const check = (document: unknown): Result => validateDocument(document);
const ids = (findings: Finding[]) => findings.map((one) => one.id);

/** What each finding is about, without where it is. */
const places = (findings: Finding[]) =>
    findings.map(({ id, place }) => ({ id, place }));

/** Findings as they are before anything is accepted, in a stable order. */
const unaccepted = (findings: Finding[]) =>
    findings
        .map(({ reason: _reason, acceptedAt: _at, ...finding }) =>
            JSON.stringify(finding),
        )
        .sort();

/** The example, which accepts both of its kinds of warning. */
const survey = () => load(example);

/** The example with these entries instead of its own. */
function accepting(...entries: object[]) {
    const document = survey();
    document.scheme.accepted_warnings = entries;
    return document;
}

const station = {
    warning: TIER,
    category: 'site',
    tier: 'station',
    reason: 'Expected.',
};
const source = { warning: COLLISION, category: 'source', reason: 'Expected.' };

const everyContractFixture = ['design', 'falsification'].flatMap((group) =>
    fs
        .readdirSync(path.join(contractFixtures, group))
        .filter((name) => name.endsWith('.yaml'))
        .map((name) => path.join(contractFixtures, group, name)),
);

describe('accepted warnings', () => {
    // The runtime reads the same documents and must find the same things.
    it.each([
        ['scheme-with-accepted-warnings', example],
        ['misnamed-tier', path.join(fixtures, 'misnamed-tier.yaml')],
        ['not-acceptable', path.join(fixtures, 'not-acceptable.yaml')],
    ])('%s gives its recorded findings', (name, file) => {
        const { errors, warnings, accepted } = validateFile(file);
        expect({ errors, warnings, accepted }).toEqual(
            JSON.parse(
                fs.readFileSync(
                    path.join(fixtures, `${name}.expected.json`),
                    'utf8',
                ),
            ),
        );
    });

    it('moves a covered warning, whole, and keeps the order', () => {
        const document = survey();
        const after = check(document);
        delete document.scheme.accepted_warnings;
        const before = check(document);
        expect(before.accepted).toEqual([]);
        expect(before.warnings).toHaveLength(4);
        expect(after.warnings).toEqual([]);
        expect(
            after.accepted.map(
                ({ reason: _reason, acceptedAt: _at, ...finding }) => finding,
            ),
        ).toEqual(before.warnings);
    });

    it('covers one format when the entry names it, and every format otherwise', () => {
        const one = check(accepting({ ...station, format: 'record' }));
        expect(places(one.accepted)).toEqual([
            {
                id: TIER,
                place: { format: 'record', category: 'site', tier: 'station' },
            },
        ]);
        expect(one.warnings).toHaveLength(3);
        const all = check(accepting(station));
        expect(all.accepted.map((entry) => entry.place!.format)).toEqual([
            'label',
            'record',
        ]);
    });

    it('takes the reason from the last entry that covers a warning', () => {
        const { accepted } = check(
            accepting(
                { ...station, format: 'label', reason: 'First.' },
                { ...station, reason: 'Second.' },
                { ...station, category: 'source', reason: 'Another.' },
            ),
        );
        expect(accepted).toHaveLength(2);
        for (const entry of accepted) {
            expect(entry.reason).toBe('Second.');
            expect(entry.acceptedAt).toBe('/scheme/accepted_warnings/1');
        }
    });

    it('says nothing about an entry that covers nothing', () => {
        const none = check(
            accepting(
                { ...station, category: 'no-such-category' },
                { ...station, tier: 'no-such-tier' },
                { ...station, format: 'no-such-format' },
                { ...source, category: 'site' },
            ),
        );
        const document = survey();
        delete document.scheme.accepted_warnings;
        expect(none).toEqual(check(document));
    });
});

describe('what an accepted warning cannot hide', () => {
    it('a misnamed tier, even when the scheme already accepts the warning', () => {
        const document = survey();
        const gauge = {
            id: 'UPPER_GAUGE',
            name: 'Upper gauge',
            views: { default: 'GAUGE 4' },
            categories: ['site'],
            parents: ['NORTH_UPPER'],
            tier: 'station',
        };
        // Named as the field names it, the value fills the tier.
        document.scheme.data.concepts.push(gauge);
        const right = check(document);
        expect(ids([...right.warnings, ...right.accepted])).not.toContain(TIER);

        // Misnamed, or given no tier, it is written as a separate site.
        for (const tier of ['statoin', undefined]) {
            gauge.tier = tier as string;
            const wrong = check(document);
            expect(ids(wrong.warnings), String(tier)).toEqual([TIER, TIER]);
            for (const warning of wrong.warnings)
                expect(warning).not.toHaveProperty('place');
        }

        // A field that does not write it is not affected by it.
        const [label] = document.scheme.render.formats;
        label.fields[0].exclude_concepts = ['UPPER_GAUGE'];
        const narrowed = check(document);
        expect(ids(narrowed.warnings)).toEqual([TIER]);
        expect(narrowed.warnings[0].path).toContain('/formats/1/');
        expect(places(narrowed.accepted)).toContainEqual({
            id: TIER,
            place: { format: 'label', category: 'site', tier: 'station' },
        });
    });

    it('an error, including one with the same id', () => {
        const document = load(
            path.join(
                contractFixtures,
                'falsification/D-unbound-tier-view.yaml',
            ),
        );
        const before = check(document);
        document.scheme.accepted_warnings = ['subprogram', 'element'].map(
            (tier) => ({ ...station, category: 'program', tier }),
        );
        const after = check(document);
        expect(ids(before.errors)).toEqual([TIER]);
        expect(ids(before.warnings)).toEqual([TIER]);
        expect(after).toEqual(before);
        expect(after.ok).toBe(false);
        expect(after.accepted).toEqual([]);
    });

    it('a new gap in another category', () => {
        const document = survey();
        document.scheme.data.categories.push({
            id: 'crew',
            label: 'Crew',
            rollup: 'union',
        });
        document.scheme.data.concepts.push({
            id: 'DAY',
            name: 'Day crew',
            views: { default: 'DAY' },
            categories: ['crew'],
        });
        document.scheme.render.formats[0].fields.unshift({
            category: 'crew',
            separator: '/',
            tiers: [{ tier: 'station', attached_by: ' ' }],
        });
        const { warnings, accepted } = check(document);
        expect(places(warnings)).toEqual([
            {
                id: TIER,
                place: { format: 'label', category: 'crew', tier: 'station' },
            },
        ]);
        expect(accepted).toHaveLength(4);
    });

    it('anything this package cannot see', () => {
        // A layer is read without its base, whose values may be misnamed.
        const layer = survey();
        layer.scheme.type = 'layer';
        layer.scheme.layer = { base: 'river-survey-base@1.0.0' };
        const alone = check(layer);
        expect(alone.errors).toEqual([]);
        expect(ids(alone.warnings)).toEqual([TIER, TIER]);
        expect(ids(alone.accepted)).toEqual([COLLISION, COLLISION]);

        // Imported values have no tier, and here they may have parents.
        const imported = survey();
        const concept: Record<string, unknown> = {
            id: 'code',
            categories: ["'site'"],
        };
        imported.scheme.data.concept_imports = [
            {
                id: 'gauges',
                attribution: { name: 'Gauge list', license: 'proprietary' },
                records: [{ code: 'G4', reach: 'NORTH' }],
                mapping: { concept },
            },
        ];
        expect(check(imported).warnings).toEqual([]);
        concept.parents = 'reach';
        expect(ids(check(imported).warnings)).toEqual([TIER, TIER]);

        // A parent an import supplies may be one the field writes.
        delete concept.parents;
        imported.scheme.data.concepts.push({
            id: 'STAFF',
            name: 'Staff gauge',
            views: { default: 'STAFF' },
            categories: ['site'],
            parents: ['G4'],
        });
        expect(ids(check(imported).warnings)).toEqual([TIER, TIER]);
    });
});

describe('where a warning is does not matter', () => {
    const move: Record<string, (scheme: any) => void> = {
        'a field inserted first': (scheme) => {
            scheme.data.categories.push({
                id: 'crew',
                label: 'Crew',
                rollup: 'max',
                single: true,
            });
            scheme.data.concepts.push({
                id: 'DAY',
                name: 'Day crew',
                views: { default: 'DAY' },
                categories: ['crew'],
            });
            for (const format of scheme.render.formats)
                format.fields.unshift({ category: 'crew' });
        },
        'formats in another order': (scheme) => scheme.render.formats.reverse(),
        'tiers in another order': (scheme) => {
            for (const format of scheme.render.formats)
                format.fields[0].tiers.reverse();
        },
        'fields wrapped in a group': (scheme) => {
            for (const format of scheme.render.formats)
                format.fields = [
                    {
                        name: 'all',
                        separator: format.separator,
                        fields: format.fields,
                    },
                ];
        },
    };

    it.each(Object.keys(move))('%s', (name) => {
        const document = survey();
        const before = check(document);
        move[name](document.scheme);
        const after = check(document);
        expect(after.errors).toEqual([]);
        expect(after.warnings).toEqual([]);
        const settled = (result: Result) =>
            result.accepted
                .map(({ path: _path, ...finding }) => JSON.stringify(finding))
                .sort();
        expect(settled(after)).toEqual(settled(before));
        // It moved: the same finding is at another path.
        const where = (result: Result) =>
            result.accepted
                .map((one) => JSON.stringify([one.id, one.place, one.path]))
                .sort();
        expect(where(after)).not.toEqual(where(before));
    });
});

describe('an entry the document may not hold', () => {
    const at = '/scheme/accepted_warnings';

    it.each([
        'layer/leaves-out',
        'plan/overlapping-bindings',
        'plan/unframable-value',
        'ROUND_TRIP_OMISSION',
        'value_channel_lossy',
        'no-such-warning',
    ])('names %s', (warning) => {
        const { ok, errors, accepted } = check(
            accepting({ ...source, warning }),
        );
        expect(ok).toBe(false);
        expect(accepted).toEqual([]);
        const [refusal] = errors.filter(
            (error) => error.id === 'accepted-warning/not-acceptable',
        );
        expect(refusal.path).toBe(`${at}/0/warning`);
        expect(refusal.message).toContain(`"${warning}" cannot be accepted`);
        expect(refusal.message).toContain(`"${TIER}", "${COLLISION}"`);
    });

    const without = (entry: object, key: string) =>
        Object.fromEntries(Object.entries(entry).filter(([k]) => k !== key));

    it.each([
        ['no reason', without(source, 'reason')],
        ['an empty reason', { ...source, reason: '' }],
        ['a blank reason', { ...source, reason: ' \n\t' }],
        ['a reason under another name', { ...source, because: 'Expected.' }],
        ['no category', without(station, 'category')],
        ['no warning', without(source, 'warning')],
        ['no tier for the tier warning', without(station, 'tier')],
        ['a tier for the other warning', { ...source, tier: 'station' }],
        ['a list of formats', { ...source, format: ['label'] }],
    ])('has %s', (_what, entry) => {
        const { ok, errors, accepted } = check(accepting(entry));
        expect(ok).toBe(false);
        expect(accepted).toEqual([]);
        expect(errors.every((error) => error.path.startsWith(at))).toBe(true);
    });

    it('is missing from a list that says nothing', () => {
        expect(check(accepting()).ok).toBe(false);
    });

    it('may explain itself to other authors', () => {
        expect(
            check(accepting({ ...source, documentation: 'See the log.' })).ok,
        ).toBe(true);
    });

    it('has no place in any other kind of document', () => {
        for (const kind of ['guide', 'access', 'context', 'crosswalk'])
            expect(JSON.stringify(SCHEMAS[kind])).not.toContain(
                'accepted_warnings',
            );
    });
});

describe('what accepting a warning leaves alone', () => {
    it('gives every contract fixture the same findings with and without entries', () => {
        let covered = 0;
        for (const file of [...everyContractFixture, example]) {
            const document = load(file);
            delete document.scheme.accepted_warnings;
            const before = check(document);
            const entries = before.warnings.flatMap(({ id, place }) =>
                place
                    ? [
                          {
                              warning: id,
                              category: place.category,
                              ...(place.tier && { tier: place.tier }),
                              reason: 'Expected.',
                          },
                      ]
                    : [],
            );
            for (const list of [entries, [station, source]]) {
                if (list.length === 0) continue;
                const stated = structuredClone(document);
                stated.scheme.accepted_warnings = list;
                const after = check(stated);
                expect(after.ok, file).toBe(before.ok);
                expect(after.errors, file).toEqual(before.errors);
                expect(
                    unaccepted([...after.warnings, ...after.accepted]),
                    file,
                ).toEqual(unaccepted(before.warnings));
                covered += after.accepted.length;
            }
        }
        expect(covered).toBeGreaterThan(4);
    });

    it('keeps the entries out of every published result', () => {
        const published = [
            path.join(repoRoot, 'libs/openapi/openapi.json'),
            ...fs
                .readdirSync(
                    path.join(repoRoot, 'libs/schemas/generated/json-schemas'),
                )
                .map((name) =>
                    path.join(
                        repoRoot,
                        'libs/schemas/generated/json-schemas',
                        name,
                    ),
                ),
        ];
        for (const file of published)
            expect(fs.readFileSync(file, 'utf8'), file).not.toMatch(
                /accepted_?warnings/i,
            );
    });

    it('answers an accepted list for every kind and every failure', () => {
        expect(validateDocument({ guide: {} }).accepted).toEqual([]);
        expect(validateDocument({}).accepted).toEqual([]);
        expect(
            validateFile(path.join(here, 'no-such-file.yaml')),
        ).toHaveProperty('accepted', []);
    });
});

describe('the command', () => {
    const run = (...args: string[]) =>
        execFileSync(
            process.execPath,
            [
                path.join(
                    repoRoot,
                    'packages/validator/bin/ezclassify-validate.mjs',
                ),
                example,
                ...args,
            ],
            { encoding: 'utf8' },
        );

    it('prints each accepted warning with its reason, unless asked to be quiet', () => {
        const output = run();
        expect(output).not.toContain('warning ');
        expect(output.match(/accepted \/scheme\//g)).toHaveLength(4);
        expect(output).toContain(
            'Each region adds its own stations in a layer.',
        );
        expect(run('--quiet')).not.toContain('accepted');
    });
});
