import { describe, expect, it } from 'vitest';
import python from '@sittir/python';
import typescript from '@sittir/typescript';
import { createEngine } from '../src/create-engine.ts';
import { recordOf } from '../src/utils.ts';

const SOURCE = 'if a:\n    b\n';
const IF = { $path: 'statement.if', condition: 'a', statements: ['b'], alternative: [] };

describe.each(['arena', 'object'] as const)('a portable engine on %s storage', (nodeStorage) => {
	it('parses into structures and renders what its builders make of them', async () => {
		using engine = await createEngine(python, { api: 'portable', nodeStorage });
		const file = engine.parse(SOURCE);
		expect(file).toEqual({ $path: 'file', statements: [IF] });
		expect(engine.parse(new TextEncoder().encode(SOURCE))).toEqual(file);
		const built = engine.build.file(file as never);
		expect(recordOf(built) === undefined).toBe(nodeStorage === 'object');
		expect(engine.render(built).toString()).toBe(SOURCE);
	});

	it("projects a node a strict engine of its language parsed, and refuses another language's", async () => {
		using engine = await createEngine(python, { api: 'portable', nodeStorage });
		using strict = await createEngine(python, { api: 'strict', nodeStorage });
		using other = await createEngine(typescript, { api: 'strict', nodeStorage });
		expect(engine.project(strict.parse(SOURCE))).toEqual(engine.parse(SOURCE));
		expect(() => engine.project(other.parse('a;') as never)).toThrow('cannot project a typescript node through a python engine');
		expect(() => engine.render(other.parse('a;') as never).toString()).toThrow('cannot render a typescript node through a python engine');
	});

	it('keeps a node the vocabulary has no path for, which isNode tells apart, and reports it', async () => {
		using engine = await createEngine(python, { api: 'portable', nodeStorage });
		using strict = await createEngine(python, { api: 'strict', nodeStorage });
		const reasons: string[] = [];
		const broken = engine.project(strict.parse('x = $\n'), (_, carry) => reasons.push(carry.reason));
		expect(reasons).toEqual(['error']);
		expect(engine.isNode(broken) || engine.isNode((broken as unknown as { readonly statements: readonly unknown[] }).statements[0])).toBe(true);
		expect(engine.isNode(engine.parse(SOURCE))).toBe(false);
	});
});

describe('the options of a portable engine', () => {
	it('renders with the options it was made with', async () => {
		using engine = await createEngine(python, { api: 'portable', render: { layout: { indent: '\t' } } });
		expect(engine.render(engine.build.statement.if(IF as never)).toString()).toBe('if a:\n\tb\n');
	});

	it("hands a parse hook the low-level root and a render hook the low-level node, as every engine's hooks see them", async () => {
		const seen: number[] = [];
		using engine = await createEngine(python, {
			api: 'portable',
			intercept: [
				{
					parse: (_, next) => {
						const root = next();
						seen.push(root.$type);
						return root;
					},
					render: ({ node }, next) => {
						seen.push(typeof node === 'number' ? node : node.$type);
						return next();
					}
				}
			]
		});
		const file = engine.parse(SOURCE);
		expect(file).toMatchObject({ $path: 'file' });
		engine.render(engine.build.file(file as never)).toString();
		expect(seen).toEqual([python.kinds.Module, python.kinds.Module]);
	});

	it('refuses to parse once it is disposed', async () => {
		const engine = await createEngine(python, { api: 'portable' });
		engine.dispose();
		expect(() => engine.parse(SOURCE)).toThrow();
	});
});
