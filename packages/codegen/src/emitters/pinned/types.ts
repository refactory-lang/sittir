import type { TypesEmitInput } from '../inputs/types.ts';
import { pinnedGapsOf, type B } from './code.ts';
import type { PinnedRead } from './engine.ts';
import type { EmitBuilt } from './index.ts';

export function emitTypes(builders: B, input: TypesEmitInput, pin: string, _kinds: unknown, read: PinnedRead): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	return { root: t.program({ statements: input.items.flatMap((item) => [...read(item.text)]) }), diagnostics: [] };
}
