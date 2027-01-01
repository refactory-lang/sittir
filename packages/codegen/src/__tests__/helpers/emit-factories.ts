/**
 * Shared emitFactories driver for codegen emitter tests.
 * Non-test module — safe to import without registering test cases.
 */

import { FactoryEmitter, type EmitFactoriesConfig } from '../../emitters/factories.ts';

export interface FactoryModules {
	readonly objects: string;
	readonly views: string;
	readonly records: string;
	readonly setters: string;
	readonly data: string;
	readonly setterFunctions: string;
	readonly drafts: string;
}

/** The object builders' module followed by the setters of the nodes they build, the data module both take their slots from, and the `$with` setter functions the views name. */
export function emitFactories(config: EmitFactoriesConfig): string {
	const { objects, views, setters, data, setterFunctions } = emitFactoryModules(config);
	return `${objects}\n${views}\n${setters}\n${data}\n${setterFunctions}`;
}

export function emitFactoryModules(config: EmitFactoriesConfig): FactoryModules {
	const factoryEmitter = new FactoryEmitter(config);
	for (const [kind, node] of config.nodeMap.nodes) {
		factoryEmitter.dispatchNode(kind, node);
	}
	return { objects: factoryEmitter.finalize(), views: factoryEmitter.finalizeViews(), records: factoryEmitter.finalizeRecords(), setters: factoryEmitter.finalizeSetters(), data: factoryEmitter.finalizeData(), setterFunctions: factoryEmitter.finalizeWith(), drafts: factoryEmitter.finalizeDrafts() };
}
