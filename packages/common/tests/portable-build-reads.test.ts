import { describe, expect, it } from 'vitest';
import python from '@sittir/python';
import { createEngine } from '../src/create-engine.ts';
import { portableRuntime } from '../src/portable/runtime.ts';
import { sharedEngine } from '../src/testing.ts';

const engine = await sharedEngine(() => createEngine(python, { api: 'strict' }));
const runtime = await portableRuntime(engine);

const functionWithDoc = (doc: unknown) => ({ $path: 'file', statements: [{ $path: 'declaration.function', name: 'f', parameters: [], doc, statements: [] }] });
const built = (doc: unknown): string => String(engine.render(runtime.build(functionWithDoc(doc) as never) as never));

describe("a route's build places only what its read keeps", () => {
	it("builds the read's own docstring back as the docstring", () => {
		const source = 'def f():\n    "x"\n';
		const doc = (runtime.read(engine.parse(source) as never) as { statements: readonly { doc: unknown }[] }).statements[0]!.doc;
		expect(doc).toMatchObject({ $path: 'literal.string' });
		expect(built(doc)).toBe(source);
	});

	it.each([
		['a bare text', 'x', 'the text "x"'],
		['an expression the read keeps elsewhere', { $path: 'expression.call', function: 'f', arguments: [] }, 'expression.call']
	])('refuses %s in the docstring, naming its seat', (_, doc, what) => {
		expect(() => built(doc)).toThrow(new RegExp(`declaration\\.function's doc .*${what.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
	});
});

describe("a container seat's build places only what its read keeps", () => {
	const ifWith = (alternative: unknown) => ({ $path: 'file', statements: [{ $path: 'statement.if', condition: 'a', statements: ['x'], alternative }] });
	const builtIf = (alternative: unknown): string => String(engine.render(runtime.build(ifWith(alternative) as never) as never));

	it("builds the read's own else branch back", () => {
		const source = 'if a:\n    x\nelse:\n    y\n';
		const read = runtime.read(engine.parse(source) as never) as { statements: readonly { alternative: unknown }[] };
		expect(read.statements[0]!.alternative).toEqual(['y']);
		expect(builtIf(read.statements[0]!.alternative)).toBe(source);
	});

	it('refuses a block in the else seat its read keeps only an elif from, naming the seat', () => {
		expect(() => builtIf([{ $path: 'statement.block', statements: ['y'] }])).toThrow(/statement\.if's alternative .*statement\.block/);
	});
});
