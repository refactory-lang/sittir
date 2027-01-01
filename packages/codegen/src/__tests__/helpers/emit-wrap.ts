/**
 * Shared emitWrap driver for codegen emitter tests.
 * Non-test module — safe to import without registering test cases.
 */

import { FactoryEmitter, type EmitFactoriesConfig } from '../../emitters/factories.ts';
import { WrapEmitter, type EmitWrapConfig } from '../../emitters/wrap.ts';

export function emitWrap(config: Omit<EmitWrapConfig, 'settersOf'> & EmitFactoriesConfig): string {
	const factoryEmitter = new FactoryEmitter(config);
	const wrapEmitter = new WrapEmitter({ ...config, settersOf: (kind) => factoryEmitter.settersOf(kind) });
	for (const [kind, node] of config.nodeMap.nodes) {
		factoryEmitter.dispatchNode(kind, node);
		wrapEmitter.dispatchNode(kind, node);
	}
	return wrapEmitter.finalize();
}
