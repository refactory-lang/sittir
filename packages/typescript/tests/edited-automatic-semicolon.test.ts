import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import { editedRender } from '../../common/tests/support/edited-render.ts';
import typescript from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(typescript, { nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(typescript, { nodeStorage: 'object' }))
};

const NEXT_DEPLOY = 'if (originalMode === undefined) delete process.env.NEXT_TEST_MODE\nelse process.env.NEXT_TEST_MODE = originalMode\n';

describe.each(Object.keys(engines) as (keyof typeof engines)[])('an automatic semicolon keeps its line break when the code around it is edited (%s storage)', (storage) => {
	it.each([
		['if (c) x()\nelse y()\n', 'c'],
		['if (c) x()\nelse y()\n', 'x'],
		[NEXT_DEPLOY, 'originalMode'],
		[NEXT_DEPLOY, 'delete process.env.NEXT_TEST_MODE'],
		['if (c) {\n  x()\n}\nelse y()\n', 'c'],
		['function f(): void\nfunction f() {}\n', 'f'],
		['class A {\n  m(): void\n  m() {}\n}\n', 'm'],
		['do x()\nwhile (y)\n', 'y'],
		['class A {\n  a\n  *b() {}\n}\n', 'a\n*b() {}'],
		['if (c) { x() } else y()\n', 'c'],
		['f(() => { x() })\n', 'x']
	])('%j, edited at %j, renders on source', (source, text) => {
		expect(editedRender(engines[storage], source, text)).toBe(source);
	});

	it('takes the options\' gap after the automatic semicolon in a block given a statement more', () => {
		const ts = engines[storage];
		const [block] = ts.parse('f(() => { x() })\n').$query().$descendants.ofType(ts.kinds.StatementBlock);
		expect(String(block!.$with.statements(ts.build.expressionStatement(ts.build.identifier('y')) as never, ...block!.statements()).$render())).toBe('{\n  y;\n  x()\n}');
	});

	it.each(['x\n++y\n', 'x\n--y\n', 'let a\n(b)\n'])('%j keeps the line break after its automatic semicolon when its statements are rebuilt', (source) => {
		const root = engines[storage].parse(source) as unknown as { statements(): readonly unknown[]; $with: { statements(...items: readonly unknown[]): { $render(): unknown } } };
		const rebuilt = String(root.$with.statements(...root.statements()).$render());
		expect(rebuilt.split('\n').filter((line) => line !== '')).toEqual(source.split('\n').filter((line) => line !== ''));
	});

	it.each(['const x = 1', 'x()', 'if (c) { x() }'])('%j, which ends at its automatic semicolon, renders untouched on source', (source) => {
		const { root } = engines[storage].diagnostics.parseAndRead(source);
		expect(engines[storage].render(root as never).toString()).toBe(source);
	});
});
