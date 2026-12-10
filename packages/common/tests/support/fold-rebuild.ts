import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import type { Language, LanguageAPI } from '@sittir/types';

/** Each source parsed, read, built back through the builders and rendered, in object and arena storage and with the structure checked at run time or not: the render is the source. */
export function describeFoldRebuild<API extends LanguageAPI>(grammar: Language<API>, rows: readonly (readonly [fold: string, source: string])[]): void {
	const modes = (['object', 'arena'] as const).flatMap((nodeStorage) => (['compileTimeOnly', 'runtime'] as const).map((verifyStructure) => [nodeStorage, verifyStructure] as const));
	describe.each(modes)('a fold read and built back, in %s storage, verifying structure %s', async (nodeStorage, verifyStructure) => {
		const runtime = await portableRuntime(await sharedEngine(() => createEngine(grammar, { api: 'strict', nodeStorage, verifyStructure })));

		it.each(rows)('%s: %j renders as its source', (_fold, source) => {
			const parsed = runtime.engine.parse(source);
			const built = runtime.build(runtime.read(parsed as never) as never);
			expect(String(runtime.engine.render(built as never))).toBe(source);
		});
	});
}
