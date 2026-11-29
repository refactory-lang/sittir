import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import python from '../src/index.ts';
import { coerceToString } from '../src/factories/coerce.ts';

type ParsedString = { stringStart(): unknown; stringEnd(): unknown };

describe('a node a factory builds around arena parsed nodes', () => {
	it('refuses to render, naming the slot, rather than rendering the parsed nodes as their spans alone', async () => {
		using engine = await createEngine(python, { nodeStorage: 'arena' });
		const [parsed] = Array.from(engine.parse("x = r'a'\n").$query().$descendants.ofType(python.kinds.String)) as unknown as ParsedString[];
		const built = coerceToString({ stringStart: parsed!.stringStart(), contents: [], stringEnd: parsed!.stringEnd() } as never);
		expect(() => String(engine.render(built as never))).toThrow(/node in slot _string_start names no tree/);
	});
});
