import { expect, it } from 'vitest';
import type { Engine } from '@sittir/types';
import python, { type PythonAPI } from '../src/index.ts';

async function engineWithMemory() {
	const engine = await python.createEngine();
	const memory = () => {
		const built = engine.diagnostics.arenaMemory?.();
		if (built === undefined) throw new Error('the engine builds no arena');
		return built;
	};
	return { engine, memory };
}

function keyword(engine: Engine<PythonAPI>) {
	const holder = engine.build.keywordArgument({ parameter: engine.build.identifier('x'), value: engine.build.identifier('y') });
	return { holder, leaf: holder.parameter() };
}

it('a comment written through a placed leaf is its holder\'s, which frees it', async () => {
	const { engine, memory } = await engineWithMemory();
	const { holder, leaf } = keyword(engine);
	leaf.$update((draft) => {
		draft.$trivia.with({ trailing: [engine.build.comment('# c')] });
	});
	expect(memory().live).toBeGreaterThan(0);
	engine.release(holder);
	expect(memory().live).toBe(0);
});

it('a leaf literal placed again after its first holder is released takes sides through its new holder only', async () => {
	using engine = await python.createEngine();
	const name = engine.build.identifier('x');
	const old = engine.build.keywordArgument({ parameter: name, value: engine.build.identifier('y') });
	engine.release(old);
	const current = engine.build.keywordArgument({ parameter: name, value: engine.build.identifier('y') });
	current.parameter().$update((draft) => {
		draft.$trivia.with({ trailing: [engine.build.comment('# c')] });
	});
	engine.release(current);
	expect(engine.diagnostics.arenaMemory?.()?.live).toBe(0);
});

it.each([
	['trailing', 'leading'],
	['leading', 'trailing']
] as const)('a refused %s-to-%s side update through a leaf whose holder was released keeps the new comment releasable', async (oldSide, newSide) => {
	using engine = await python.createEngine({ nodeStorage: 'arena' });
	for (let n = 0; n < 128; n++) {
		const { holder, leaf } = keyword(engine);
		const old = engine.build.comment('# old');
		leaf.$update((draft) => {
			draft.$trivia.with({ [oldSide]: [old] });
		});
		const written = holder.parameter();
		engine.release(holder);
		expect(engine.diagnostics.arenaMemory?.()?.live).toBe(0);
		const fresh = engine.build.comment('# fresh');
		expect(() =>
			written.$update((draft) => {
				draft.$trivia.with({ [newSide]: [fresh] });
			})
		).toThrow('was released');
		expect(engine.render(fresh).toString()).toContain('fresh');
		engine.release(fresh);
		engine.release(old);
		expect(engine.diagnostics.arenaMemory?.()?.live).toBe(0);
	}
});

it("seals each full chunk's counts to the entries it holds, which it still holds and releases", async () => {
	const { engine, memory } = await engineWithMemory();
	const statements = Array.from({ length: 20_000 }, (_, n) => engine.build.expressionStatement(engine.build.identifier(`x${n}`)));
	const module = engine.build.module(...statements);
	const { chunks, counts } = memory();
	expect(counts / chunks).toBeLessThan(0.12);
	engine.release(module);
	expect(memory().live).toBe(0);
});

it("a parsed node's $with releases the record it builds before naming its source, so a released edit leaves nothing live", async () => {
	const { engine, memory } = await engineWithMemory();
	const fn = engine.parse('def f():\n    pass\n').statements()[0];
	if (fn === undefined || !engine.is.functionDefinition(fn)) throw new Error('expected a function definition');
	for (let n = 0; n < 3; n++) engine.release(fn.$with.name(engine.build.identifier('g')));
	expect(memory().live).toBe(0);
});
