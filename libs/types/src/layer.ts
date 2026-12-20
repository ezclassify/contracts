import type { Documented } from './authoring.js';

/**
 * A fully qualified dependency of a layer. Its version identifies the exact
 * artifact in the stack, so a different version cannot satisfy the binding.
 *
 * @pattern ^[^@\s]+@[^@\s]+$
 * @minLength 3
 */
export type LayerDependency = `${string}@${string}`;

/**
 * A layer extends a specific version of a scheme, guide, crosswalk or access
 * policy. Set `type: layer` and declare the binding in the `layer` block.
 * In a Context, list the layer under the matching base reference. The loader
 * rejects a different base id or version.
 *
 * ## Composition
 *
 * The loader applies layers in declaration order after the base. Each layer
 * declares additions and replacements in the same sections as the base.
 *
 * Scheme, guide and crosswalk layers can also remove and restore elements by
 * kind and id. For example, `{ concept: 'X' }` identifies a scheme concept.
 * If two declarations share an id, the later declaration replaces the earlier
 * one. This includes concepts from imports. The composed result contains only
 * the effective definition, with no record of the replaced element.
 *
 * An access layer may only add rules and named conditions. The loader
 * rejects duplicate rule ids and condition names across the stack.
 */
export interface LayerBinding extends Documented {
    /** The artifact or layer this one stacks on, as `id@version`. */
    base: LayerDependency;
    /** Layers that must appear earlier in the stack, each as `id@version`. */
    requires?: LayerDependency[];
}
