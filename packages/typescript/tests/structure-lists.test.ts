import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(language, { verifyStructure: 'runtime', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { verifyStructure: 'runtime', nodeStorage: 'object' }))
};

describe.each([['arena', 'takes one of'], ['object', 'holds one value, not a list']] as const)('a terminator preference, its structure verified at run time, in %s storage', (storage, refusal) => {
	const ts = engines[storage];
	const statement = () => ts.parse('debugger;\n').$query().$descendants.ofType(ts.kinds.DebuggerStatement).at(0)!;

	it('takes its own terminator back', () => {
		const node = statement();
		expect(String(ts.render(node.$with.terminator(node.terminator()!)))).toBe('debugger;');
	});

	it('names a built leaf it refuses by its text', () => {
		const node = ts.build.debuggerStatement();
		expect(() => node.$with.terminator(ts.build.identifier('x') as never)).toThrow('DebuggerStatement.terminator: takes one of "\\n", ";", not "x"');
	});

	it('refuses a list, at the edit', () => {
		const node = statement();
		expect(() => node.$with.terminator([node.terminator()!] as never)).toThrow(`DebuggerStatement.terminator: ${refusal}`);
	});
});
