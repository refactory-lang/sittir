import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import type { Language, LanguageAPI } from '@sittir/types';

/** Each source parsed, read, built back through the builders and rendered, in object and arena storage: the render is the source. */
export function describeFoldRebuild<API extends LanguageAPI>(grammar: Language<API>, rows: readonly (readonly [fold: string, source: string])[]): void {
	describe.each(['object', 'arena'] as const)('a fold read and built back, in %s storage', async (nodeStorage) => {
		const runtime = await portableRuntime(await sharedEngine(() => createEngine(grammar, { api: 'strict', nodeStorage })));

		it.each(rows)('%s: %j renders as its source', (_fold, source) => {
			const parsed = runtime.engine.parse(source);
			const built = runtime.build(runtime.read(parsed as never) as never);
			expect(String(runtime.engine.render(built as never))).toBe(source);
		});
	});
}
