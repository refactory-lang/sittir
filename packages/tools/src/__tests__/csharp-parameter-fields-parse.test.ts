import { describe, expect, it } from 'vitest';
import { treeParser, type TSNode } from '../validate/common.ts';
import { ourLanguageOf } from './upstream-parse.ts';

const inClass = (member: string): string => `class C { ${member} }\n`;
const inMethod = (statement: string): string => `class C { void m() { ${statement} } }\n`;

const PARAMETERS: readonly (readonly [string, Readonly<Record<string, string>>])[] = [
	[inClass('void M(scoped ref int x) {}'), { scoped: 'scoped', mode: 'ref', type: 'int', name: 'x' }],
	[inClass('void M(scoped ref readonly int x) {}'), { scoped: 'scoped', mode: 'ref readonly', type: 'int', name: 'x' }],
	[inClass('void M(scoped int x) {}'), { scoped: 'scoped', type: 'int', name: 'x' }],
	[inClass('void M(ref int x) {}'), { mode: 'ref', type: 'int', name: 'x' }],
	[inClass('void M(in int x) {}'), { mode: 'in', type: 'int', name: 'x' }],
	[inClass('void M(out int x) {}'), { mode: 'out', type: 'int', name: 'x' }],
	[inClass('void M(ref readonly int x) {}'), { mode: 'ref readonly', type: 'int', name: 'x' }],
	[inClass('void M(this C c) {}'), { extension: 'this', type: 'C', name: 'c' }],
	[inClass('void M(this ref C c) {}'), { extension: 'this', mode: 'ref', type: 'C', name: 'c' }],
	[inClass('void M(ref this C c) {}'), { mode: 'ref', extension: 'this', type: 'C', name: 'c' }],
	[inClass('void M(this scoped ref C c) {}'), { extension: 'this', scoped: 'scoped', mode: 'ref', type: 'C', name: 'c' }],
	[inClass('void M(scoped ref scoped x) {}'), { scoped: 'scoped', mode: 'ref', type: 'scoped', name: 'x' }],
	[inClass('void M(scoped scoped x) {}'), { scoped: 'scoped', type: 'scoped', name: 'x' }],
	[inClass('void M(int scoped) {}'), { type: 'int', name: 'scoped' }],
	[inMethod('var f = (scoped ref int a) => a;'), { scoped: 'scoped', mode: 'ref', type: 'int', name: 'a' }]
];

const MISREAD: readonly (readonly [string, Readonly<Record<string, string>>])[] = [[inClass('void M(scoped scoped) {}'), { scoped: 'scoped', name: 'scoped' }]];

function parameterFields(root: TSNode): Record<string, string>[] {
	const parameters: TSNode[] = [];
	const pending = [root];
	for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
		if (node.type === 'parameter') parameters.push(node);
		for (const child of node.children) if (child !== null) pending.push(child);
	}
	return parameters.map((parameter) =>
		Object.fromEntries(
			parameter.children.flatMap((child, index) => {
				const field = parameter.fieldNameForChild(index);
				return field === null || child === null ? [] : [[field, child.text]];
			})
		)
	);
}

async function fieldsOf(text: string): Promise<Record<string, string>[]> {
	using parser = treeParser(await ourLanguageOf('csharp'));
	using tree = parser.parse(text);
	expect(tree.root.hasError).toBe(false);
	return parameterFields(tree.root);
}

describe("csharp reads each parameter modifier into its own field, the mode apart from the type, in the order the compiler admits them", () => {
	it.each(PARAMETERS)('reads %j as %j', async (text, fields) => {
		expect(await fieldsOf(text)).toEqual([fields]);
	});

	it.each(MISREAD)('reads %j as %j, the modifier without a type the user ruled to keep (2026-12-18)', async (text, fields) => {
		expect(await fieldsOf(text)).toEqual([fields]);
	});
});
