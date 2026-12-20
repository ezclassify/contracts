/**
 * Open responses may gain fields, but some existing fields are incompatible.
 * The schema generator elides optional never properties. Restore the specific
 * exclusions on both paths that publish result schemas.
 */
export function constrainResults(definitions) {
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
