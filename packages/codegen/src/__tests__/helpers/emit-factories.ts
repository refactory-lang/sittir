/**
 * Shared emitFactories driver for codegen emitter tests.
 * Non-test module — safe to import without registering test cases.
 */

import { FactoryEmitter, type EmitFactoriesConfig } from '../../emitters/factories.ts';

export interface FactoryModules {
	readonly objects: string;
	readonly records: string;
	readonly data: string;
	readonly drafts: string;
}

/** The object builders' module followed by the data module they take their slots from. */
export function emitFactories(config: EmitFactoriesConfig): string {
	const { objects, data } = emitFactoryModules(config);
	return `${objects}\n${data}`;
}

export function emitFactoryModules(config: EmitFactoriesConfig): FactoryModules {
	const factoryEmitter = new FactoryEmitter(config);
	for (const [kind, node] of config.nodeMap.nodes) {
		factoryEmitter.dispatchNode(kind, node);
	}
	return { objects: factoryEmitter.finalize(), records: factoryEmitter.finalizeRecords(), data: factoryEmitter.finalizeData(), drafts: factoryEmitter.finalizeDrafts() };
}
