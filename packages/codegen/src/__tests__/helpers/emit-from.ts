/**
 * Shared emitFrom driver for codegen emitter tests.
 * Non-test module — safe to import without registering test cases.
 */

import { nameRefusedWords } from '@semmetree/model/portable-table';
import { FromEmitter, type CoerceEmitDraft, type EmitFromConfig } from '../../emitters/from.ts';
import { emitThroughPin } from '../../emitters/pinned/__tests__/support.ts';

export function coerceDraft(config: EmitFromConfig): CoerceEmitDraft {
	const fromEmitter = new FromEmitter(config);
	for (const [kind, node] of config.nodeMap.nodes) {
		fromEmitter.dispatchNode(kind, node);
	}
	return fromEmitter.finalize();
}

export function coerceText({ items, words }: CoerceEmitDraft): string {
	return emitThroughPin('src/factories/coerce.ts', { items, words: nameRefusedWords(words, []).named }).text!;
}

export function emitFrom(config: EmitFromConfig): string {
	return coerceText(coerceDraft(config));
}
