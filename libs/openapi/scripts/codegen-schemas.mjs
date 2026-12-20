#!/usr/bin/env node
/**
 * Generates JSON Schemas for every TypeScript type used as a request or
 * response body in the REST API. emit-openapi.ts merges the result into the
 * assembled OpenAPI document and writes the reviewable dump of it beside this
 * file as components.generated.yaml.
 *
 * Inputs:
 *
 * - `libs/openapi/scripts/codegen-roots.ts` (barrel of root types)
 * - `libs/openapi/scripts/tsconfig.codegen.json` (program for
 *   ts-json-schema-generator)
 *
 * Output shape: a `components.schemas` block with $refs rewritten to
 * `#/components/schemas/<name>` (OpenAPI form, not JSON-Schema's
 * `#/definitions/<name>`) using the public TypeScript names directly. Every
 * schema here is emitted closed.
 *
 * Whether a schema stays closed is not decided here. Requests are closed and
 * responses are open, and which of the two a schema is depends on where the
 * assembled document reaches it from, not on its name. emit-openapi.ts owns
 * that pass, because it is the only place that has the paths block.
 *
 * Usage: import { generateSchemas } from './codegen-schemas.mjs'
 *
 * @module
 */

import { constrainResults } from '../../schemas/result-constraints.mjs';
import { createGenerator } from 'ts-json-schema-generator';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const ROOT_TYPES = [
    // Wire-types shared by Context routes
    'SchemeScope',
    'SchemeScopes',
    'ContextSchemeApplyPresetRequest',
    // Wire-types: response bodies
    'RenderResult',
    'SchemeSummary',
    'Health',
    'Readiness',
    'ReadyStatus',
    'ReadinessWarning',
    // Engine types: response bodies
    'ValidateResult',
    'ProcessResult',
    'ExplanationTrace',
    'AggregateResult',
    'SuggestResult',
    'SuggestResultsByCategory',
    'AccessDecision',
    'AccessRuleDescription',
    'AccessRequirementsDescription',
    'ConceptDescription',
    'ScanResult',
    'GuideScanResult',
    'EvaluationResult',
    'CheckCoverageResult',
    'DiffResult',
    'Notice',
    'DocumentAuditReport',
    'ArtifactKind',
    'AssertionConfidence',
    'CalendarDateSpelling',
    'CalendarDateValueEncoding',
    'CalendarDateViewSpellings',
    'CompositeEncodingFieldType',
    'CompositeValueEncoding',
    'RenderResultsByFormat',
    'TextValueEncoding',
    'RecognitionResult',
    'RecognitionWithCorrections',
    'RecognitionStatus',
    'RenderAssessment',
    'DocumentOverallVerdict',
    'DocumentPartAssessment',
    'DocumentWholeOccurrence',
    'ChangeAction',
    'GuideFactKind',
    'GuideFindingDecision',
    'GuideRule',
    'ProcessingRole',
    'TraceInference',
    'TraceRepair',
    'TraceValidationIssue',
    'WarningKind',
    'SchemeStructuralView',
    'GuideStructuralView',
    'ConceptView',
    'CategoryView',
    'FormatView',
    'LabelPresetView',
    'GuideRuleView',
    'ErrorResponse',
    // Context-scoped (path-based) bodies and responses
    'ContextDocumentAuditRequest',
    'ContextDocumentDecisionRequest',
    'ContextSchemeProcessRequest',
    'ContextSchemeValidateRequest',
    'ContextSchemeExplainRequest',
    'ContextSchemeRenderRequest',
    'ContextSchemeDiffRequest',
    'ContextSchemeNoticesRequest',
    'ContextSchemeScanRequest',
    'ContextSchemeAggregateRequest',
    'ContextSchemeSuggestRequest',
    'ContextSchemeSuggestForCategoriesRequest',
    'ContextSchemeCheckCoverageRequest',
    'ContextAccessCheckRequest',
    'ContextAccessDescribeRequirementsRequest',
    'AccessRules',
    'ContextCrosswalkTranslateRequest',
    'CrosswalkDescription',
    'ContextGuideScanRequest',
    'ContextGuideEvaluateRequest',
    'ContextList',
    'ContextVersions',
    'ContextComponentDescriptor',
    'ContextCrosswalkDescriptor',
    'ContextSchemeDescriptor',
    'ContextSchemeRole',
    'ContextDescription',
    'ContextDocumentAuditResult',
    'ContextDocumentDecisionResult',
    'ContextSchemeProcessResult',
    'ContextSchemeValidateResult',
    'ContextSchemeExplainResult',
    'ContextSchemeRenderResult',
    'ContextSchemeDiffResult',
    'ContextSchemeViewResult',
    'ContextSchemeNoticesResult',
    'ContextSchemeScanResult',
    'ContextSchemeAggregateResult',
    'ContextSchemeSuggestResult',
    'ContextSchemeSuggestForCategoriesResult',
    'ContextSchemeCoverageResult',
    'ContextSchemeConceptDescriptionResult',
    'ContextAccessDecisionResult',
    'ContextAccessRequirementsResult',
    'ContextGuideScanResult',
    'ContextGuideEvaluationResult',
    'ContextGuideViewResult',
    'ContextCrosswalkTranslationResult',
];

function rewriteRefs(node) {
    if (Array.isArray(node)) {
        for (const v of node) rewriteRefs(v);
        return;
    }
    if (node && typeof node === 'object') {
        if (
            typeof node.$ref === 'string' &&
            node.$ref.startsWith('#/definitions/')
        ) {
            node.$ref = node.$ref.replace(
                '#/definitions/',
                '#/components/schemas/',
            );
        }
        for (const v of Object.values(node)) rewriteRefs(v);
    }
}

/**
 * Build the components.schemas object from TS types: runs
 * ts-json-schema-generator once and rewrites $refs to the OpenAPI form. Returns
 * the plain JS object that emit-openapi.ts merges into the OpenAPI document and
 * then opens the response side of.
 */
export function generateSchemas() {
    const generator = createGenerator({
        path: path.resolve(__dirname, 'codegen-roots.ts'),
        tsconfig: path.resolve(__dirname, 'tsconfig.codegen.json'),
        expose: 'export',
        topRef: true,
        jsDoc: 'extended',
        additionalProperties: false,
        skipTypeCheck: true,
        sortProps: true,
        functions: 'hide',
    });

    const merged = {};
    for (const t of ROOT_TYPES) {
        const s = generator.createSchema(t);
        if (s.definitions) {
            for (const [k, v] of Object.entries(s.definitions)) {
                merged[k] = v;
            }
        }
    }

    rewriteRefs(merged);
    collapseGenericAliases(merged);
    promoteNamedContractRefs(merged);
    constrainResults(merged);
    // Preserve one open error class for all statuses.
    merged.ErrorResponse.if = {
        required: ['code'],
        properties: {
            code: { const: 'RATE_LIMITED', description: 'Rate limit refusal.' },
        },
    };
    merged.ErrorResponse.then = { required: ['retryAfter'] };
    constrainMarkingSources(merged);
    for (const [name, tag] of Object.entries({
        CrosswalkTranslationResult: 'status',
        CrosswalkForbidMatch: 'kind',
        Suggestion: 'kind',
        ValueEncoding: 'type',
        UnrepresentableValue: 'reason',
    })) {
        discriminate(merged, name, tag);
    }

    return Object.fromEntries(
        Object.keys(merged)
            .sort()
            .map((name) => [name, merged[name]]),
    );
}

function namedRef(node, name) {
    const ref = { $ref: `#/components/schemas/${name}` };
    if (node?.description) ref.description = node.description;
    return ref;
}

/**
 * Ts-json-schema-generator preserves named object references in many positions
 * but expands aliases, union branches, and some array members structurally.
 * Promote the reviewed public document/access seams back to their canonical
 * component names without changing any JSON property, requirement, or value.
 */
function promoteNamedContractRefs(schemas) {
    const propertyRefs = [
        ['ArtifactReference', 'kind', 'ArtifactKind'],
        ['Assertion', 'confidence', 'AssertionConfidence'],
        ['DocumentAuditReport', 'overallVerdict', 'DocumentOverallVerdict'],
        ['Change', 'action', 'ChangeAction'],
        ['GuideFactReference', 'kind', 'GuideFactKind'],
        ['GuideFindingDetermination', 'decision', 'GuideFindingDecision'],
        ['ContextSchemeValidateRequest', 'role', 'ProcessingRole'],
        ['ContextSchemeProcessRequest', 'role', 'ProcessingRole'],
        ['ContextSchemeExplainRequest', 'role', 'ProcessingRole'],
        ['ContextSchemeAggregateRequest', 'role', 'ProcessingRole'],
        ['ScanResult', 'role', 'ProcessingRole'],
        ['Warning', 'kind', 'WarningKind'],
        ['ValidateResult', 'recognition', 'RecognitionResult'],
        ['ValidateResult', 'assessment', 'RenderAssessment'],
        ['ProcessResult', 'recognition', 'RecognitionWithCorrections'],
        ['ProcessResult', 'assessment', 'RenderAssessment'],
        ['ProcessResult', 'suggestionsFor', 'SuggestResultsByCategory'],
        ['RecognitionResult', 'status', 'RecognitionStatus'],
        ['RecognitionWithCorrections', 'status', 'RecognitionStatus'],
        ['MarkingValidation', 'recognition', 'RecognitionResult'],
        ['RenderResult', 'assessment', 'RenderAssessment'],
        ['CompositeEncodingField', 'type', 'CompositeEncodingFieldType'],
        ['CalendarDateValueEncoding', 'views', 'CalendarDateViewSpellings'],
        ['ProcessResult', 'renders', 'RenderResultsByFormat'],
    ];
    for (const [schemaName, propertyName, targetName] of propertyRefs) {
        const properties = schemas[schemaName]?.properties;
        if (!schemas[targetName])
            throw new Error(`Missing named contract ${targetName}`);
        if (!properties?.[propertyName]) {
            throw new Error(
                `Missing reviewed contract ${schemaName}.${propertyName}`,
            );
        }
        properties[propertyName] = namedRef(
            properties[propertyName],
            targetName,
        );
    }

    const arrayItemRefs = [
        ['DocumentAuditReport', 'wholes', 'DocumentWholeOccurrence'],
        ['DocumentAuditReport', 'parts', 'DocumentPartAssessment'],
        ['EvaluationResult', 'selectedRules', 'GuideRule'],
        ['EvaluationResult', 'activeComputedRules', 'GuideRule'],
        ['ExplanationTrace', 'repairs', 'TraceRepair'],
        ['ExplanationTrace', 'validationErrors', 'TraceValidationIssue'],
        ['ExplanationTrace', 'inferences', 'TraceInference'],
        ['CalendarDateValueEncoding', 'accepts', 'CalendarDateSpelling'],
    ];
    for (const [schemaName, propertyName, targetName] of arrayItemRefs) {
        const property = schemas[schemaName]?.properties?.[propertyName];
        if (!schemas[targetName])
            throw new Error(`Missing named contract ${targetName}`);
        if (!property?.items) {
            throw new Error(
                `Missing reviewed contract ${schemaName}.${propertyName}[]`,
            );
        }
        property.items = namedRef(property.items, targetName);
    }

    // A named map alias is expanded structurally like any other alias, so the
    // value shape it was declared with comes back inline. Promoting it keeps a
    // map's value a named schema in every SDK instead of an anonymous one.
    const dictionaryValueRefs = [
        ['CalendarDateViewSpellings', 'CalendarDateSpelling'],
        ['SuggestResultsByCategory', 'SuggestResult'],
    ];
    for (const [schemaName, targetName] of dictionaryValueRefs) {
        const schema = schemas[schemaName];
        if (!schemas[targetName])
            throw new Error(`Missing named contract ${targetName}`);
        if (!schema?.additionalProperties) {
            throw new Error(`Missing reviewed dictionary ${schemaName}`);
        }
        schema.additionalProperties = namedRef(
            schema.additionalProperties,
            targetName,
        );
    }

    const unionBranchRefs = [
        [
            'ValueEncoding',
            [
                'TextValueEncoding',
                'CalendarDateValueEncoding',
                'CompositeValueEncoding',
            ],
        ],
    ];
    for (const [schemaName, targets] of unionBranchRefs) {
        if (!Array.isArray(schemas[schemaName]?.anyOf)) {
            throw new Error(`Missing reviewed union ${schemaName}`);
        }
        for (const targetName of targets) {
            if (!schemas[targetName])
                throw new Error(`Missing named contract ${targetName}`);
        }
        schemas[schemaName].anyOf = targets.map((targetName, index) =>
            namedRef(schemas[schemaName].anyOf[index], targetName),
        );
    }
}

/**
 * Inlines TS generic-instantiation schemas like
 * `ContextOperationResult<AccessDecision>` into their alias wrappers.
 * ts-json-schema-generator emits both the alias (`ContextAccessDecisionResult`
 * ⇒ `{$ref: '#/.../ContextOperationResult<AccessDecision>'}`) and the
 * underlying generic shape under the bracketed name. The bracketed names are
 * valid JSON Schema but break Go's oapi-codegen (which URL-encodes them into
 * invalid Go identifiers like `ContextOperationResult3CAccessDecision3E`). For
 * every schema whose name contains `<` or `>`, we walk the dict and inline its
 * body into every $ref-only alias that targets it, then drop the bracketed
 * entry.
 */
function collapseGenericAliases(merged) {
    const bracketed = Object.keys(merged).filter(
        (k) =>
            k.includes('<') ||
            k.includes('>') ||
            k.includes('%3C') ||
            k.includes('%3E'),
    );
    if (bracketed.length === 0) return;

    for (const targetName of bracketed) {
        const targetSchema = merged[targetName];
        const targetRefs = new Set([
            `#/components/schemas/${targetName}`,
            `#/components/schemas/${encodeURIComponent(targetName)}`,
            `#/components/schemas/${decodeURIComponent(targetName)}`,
        ]);
        for (const [aliasName, aliasSchema] of Object.entries(merged)) {
            if (aliasName === targetName) continue;
            if (!aliasSchema || typeof aliasSchema !== 'object') continue;
            if (
                typeof aliasSchema.$ref !== 'string' ||
                !targetRefs.has(aliasSchema.$ref)
            )
                continue;
            const description = aliasSchema.description;
            const inlined = JSON.parse(JSON.stringify(targetSchema));
            if (description) inlined.description = description;
            merged[aliasName] = inlined;
        }
        delete merged[targetName];
    }
}

/**
 * A source is selected by presence. Blank text and empty assertion arrays still
 * count. Keep fields on one record for SDK and tool generation.
 */
function constrainMarkingSources(schemas) {
    // Reuse the full record branch and express source presence below.
    // Otherwise tools see two competing records for a single marking.
    const input = schemas.MarkingInput;
    const record = input.anyOf.find(
        (variant) =>
            variant.properties?.marking && variant.properties?.assertions,
    );
    if (!record) throw new Error('Missing text and facts in MarkingInput');
    const { required, ...fields } = record;
    if (
        Object.keys(record.properties).length !== 2 ||
        record.additionalProperties !== false
    ) {
        throw new Error('MarkingInput must be closed over its two sources');
    }
    schemas.MarkingInput = {
        ...fields,
        description: input.description,
        minProperties: 1,
    };
    for (const name of [
        'ContextSchemeValidateRequest',
        'ContextSchemeSuggestRequest',
        'ContextSchemeProcessRequest',
        'ContextSchemeExplainRequest',
        'ContextSchemeAggregateRequest',
        'ContextCrosswalkTranslateRequest',
        'ContextAccessCheckRequest',
        'ContextAccessDescribeRequirementsRequest',
    ]) {
        const schema = schemas[name];
        const bulk = name === 'ContextSchemeAggregateRequest';
        const text = bulk ? 'markings' : 'marking';
        const facts = bulk ? 'assertionSets' : 'assertions';
        if (!schema?.properties?.[text] || !schema.properties[facts]) {
            throw new Error('Missing marking source in ' + name);
        }
        const exclusive =
            bulk ||
            [
                'ContextSchemeValidateRequest',
                'ContextSchemeSuggestRequest',
                'ContextCrosswalkTranslateRequest',
            ].includes(name);
        // Keep one SDK record. Presence rules constrain that record without
        // turning lists of required keys into anonymous model alternatives.
        schema.if = { required: [text] };
        if (exclusive) schema.then = { not: { required: [facts] } };
        schema.else = { required: [facts] };
        if (schema.properties.inputFormat) {
            schema.dependentRequired = { inputFormat: [text] };
        }
    }
}

/**
 * Derive discriminator mappings from the actual tag literals. Multiple values
 * can identify one variant. A missing or overlapping tag is a build error.
 */
function discriminate(schemas, name, propertyName) {
    const schema = schemas[name];
    const mapping = {};
    const resolve = (node) =>
        node?.$ref ? schemas[node.$ref.split('/').at(-1)] : node;
    for (const branch of schema.anyOf) {
        const variant = resolve(branch);
        const tag = resolve(variant?.properties?.[propertyName]);
        const values = tag?.enum ?? [tag?.const];
        if (!branch.$ref || !variant?.required?.includes(propertyName)) {
            throw new Error('Missing discriminator in ' + name);
        }
        for (const value of values) {
            if (typeof value !== 'string' || Object.hasOwn(mapping, value)) {
                throw new Error('Ambiguous discriminator in ' + name);
            }
            mapping[value] = branch.$ref;
        }
    }
    schema.oneOf = schema.anyOf;
    delete schema.anyOf;
    schema.discriminator = { propertyName, mapping };
}
