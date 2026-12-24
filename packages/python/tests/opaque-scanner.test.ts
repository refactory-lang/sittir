import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import python from '../src/index.ts';
import { TSKindId } from '../src/kinds.ts';

interface Quoted {
	stringStart(): { readonly $with: { readonly quote: (quote: string) => unknown } };
}

describe('a string whose prefix the scanner accepts outside the prefix enum', () => {
	it.each(['object', 'arena'] as const)('reads raw, carried as opaque, where a holder of a token the grammar lexes would be a defect, in %s storage', async (nodeStorage) => {
		using engine = await createEngine(python, { api: 'strict', nodeStorage });
		const runtime = await portableRuntime(engine);
		const carried: string[] = [];
		const read = runtime.read(engine.parse('x = bf"a"\n') as never, (node, carry) => carried.push(`${engine.trivia.kindName(node.$type)}:${carry.reason}`));
		expect(carried).toEqual(['string:opaque']);
		const value = (read as { readonly statements: readonly { readonly value: object }[] }).statements[0]!.value;
		expect('$path' in value).toBe(false);
		expect(engine.trivia.kindName((value as { readonly $type: number }).$type)).toBe('string');
	});

	it.each(['object', 'arena'] as const)('spells its quote anew once a setter changed it, in %s storage', async (nodeStorage) => {
		using engine = await createEngine(python, { api: 'strict', nodeStorage });
		const start = Array.from(engine.parse('x = bf"a"\n').$query().$descendants as Iterable<Partial<Quoted>>).find((node) => typeof node.stringStart === 'function')!.stringStart!();
		expect(String(start)).toBe('bf"');
		expect(String(start.$with.quote("'"))).toBe("'");
	});

	it('reads its scanner token raw too, when the token is read on its own', async () => {
		using engine = await createEngine(python, { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const carried: string[] = [];
		runtime.read({ $type: TSKindId.StringStart, $verbatim: 'bf"' } as never, (node, carry) => carried.push(`${engine.trivia.kindName(node.$type)}:${carry.reason}`));
		expect(carried).toEqual(['string_start:opaque']);
	});
});
