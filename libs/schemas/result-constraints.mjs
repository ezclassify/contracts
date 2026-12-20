/**
 * Open responses may gain fields, but some existing fields are incompatible.
 * The schema generator elides optional never properties. Restore the specific
 * exclusions on both paths that publish result schemas.
 */
export function constrainResults(definitions) {
    // One access record, with a reason required for denials. Both branches
    // have the same members, so consumers need no union carrier.
    const access = definitions.AccessRuleResult;
    if (access) {
        const denied = access.anyOf.find(
            (arm) => arm.properties.outcome.const === 'denied',
        );
        const other = access.anyOf.find((arm) => arm.properties.outcome.enum);
        if (
            !denied?.required.includes('reason') ||
            !other ||
            Object.keys(denied.properties).sort().join() !==
                Object.keys(other.properties).sort().join()
        ) {
            throw new Error(
                'AccessRuleResult no longer has a common record with explained denials',
            );
        }
        delete access.anyOf;
        Object.assign(access, other);
        access.properties.outcome = {
            type: 'string',
            enum: [
                ...other.properties.outcome.enum,
                denied.properties.outcome.const,
            ],
            description:
                'Granted or denied when the rule applied, not-applicable when it did not match the marking.',
        };
        access.properties.reason = {
            ...denied.properties.reason,
            description:
                'Why the rule reached its decision. Required for a denial.',
        };
        access.if = {
            required: ['outcome'],
            properties: { outcome: denied.properties.outcome },
        };
        access.then = { required: ['reason'] };
    }
    if (definitions.Assertion) {
        definitions.Assertion.not = { required: ['sourceRule', 'sourceCode'] };
    }
    for (const name of ['ValidationError', 'Change']) {
        const entry = definitions[name];
        if (!entry) continue;
        entry.if = {
            required: ['kind'],
            properties: {
                kind:
                    name === 'ValidationError'
                        ? {
                              enum: ['rule', 'required-category'],
                              description:
                                  'An authored rule or category requirement.',
                          }
                        : { const: 'rule', description: 'An authored rule.' },
            },
        };
        entry.then = { required: ['ruleId'] };
        entry.else = { not: { required: ['ruleId'] } };
    }
    const error = definitions.ValidationError;
    if (error) {
        error.else.if = {
            properties: {
                kind: {
                    enum: [
                        'invalid-assertion-value',
                        'missing-assertion-value',
                    ],
                    description: 'A submitted value could not be accepted.',
                },
            },
        };
        error.else.then = {
            required: ['affectedConcepts'],
            properties: {
                affectedConcepts: {
                    minItems: 1,
                    maxItems: 1,
                    description: 'The single rejected fact.',
                },
            },
        };
    }
    const exclude = (name, field) => {
        const schema = definitions[name];
        if (schema) schema.not = { required: [field] };
    };
    exclude('CrosswalkCompletedTranslationResult', 'forbiddenBy');
    exclude('CrosswalkForbiddenTranslationResult', 'target');
    exclude('ConceptSuggestion', 'presetId');
    exclude('PresetSuggestion', 'conceptId');

    // A reference requires an evaluated report, even in a partial scan.
    const unread = definitions.UnreadMark;
    if (unread) {
        unread.if = {
            required: ['proposedFixes'],
            properties: {
                proposedFixes: {
                    minItems: 1,
                    description: 'At least one correction is offered.',
                },
            },
        };
        unread.then = {
            required: ['errors'],
            properties: {
                errors: {
                    minItems: 1,
                    description:
                        'The errors that the offered corrections address.',
                },
            },
        };
    }
}

/**
 * Standalone draft-07 model readers discover fields on the record itself.
 * Expose the shared record and keep the named variants as validation rules. The
 * OpenAPI equivalent uses oneOf and a discriminator.
 */
export function projectSuggestionRecord(definitions) {
    const record = definitions.Suggestion;
    if (!record) return;
    const refs = record.anyOf;
    const variants = refs.map(
        ({ $ref }) => definitions[$ref.split('/').at(-1)],
    );
    if (
        variants.length !== 2 ||
        variants.some((v) => !v?.required.includes('kind'))
    ) {
        throw new Error(
            'Expected two suggestion variants distinguished by kind',
        );
    }
    const tags = variants.map((v) => v.properties.kind.const);
    if (
        new Set(tags).size !== 2 ||
        tags.some((tag) => typeof tag !== 'string')
    ) {
        throw new Error('Suggestion kinds must be distinct strings');
    }
    const properties = {};
    for (const variant of variants) {
        for (const [key, field] of Object.entries(variant.properties)) {
            if (key === 'kind') continue;
            const { description, ...shape } = field;
            if (properties[key]) {
                const { description: other, ...prior } = properties[key];
                if (JSON.stringify(prior) !== JSON.stringify(shape)) {
                    throw new Error('Inconsistent suggestion field ' + key);
                }
            }
            properties[key] = field;
        }
    }
    properties.kind = {
        type: 'string',
        enum: tags,
        description: 'Which kind of choice the picker offers.',
    };
    record.properties = properties;
    record.type = 'object';
    record.required = variants[0].required.filter((key) =>
        variants[1].required.includes(key),
    );
    record.if = { properties: { kind: variants[0].properties.kind } };
    [record.then, record.else] = refs;
    delete record.anyOf;
}
