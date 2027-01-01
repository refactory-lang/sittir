import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import typescript from '../src/index.ts';

type Spanned = { readonly $_layout: { readonly at: { readonly $span: { readonly start: number; readonly end: number } } } };

const SOURCE = 'function é() {}\nfunction 🎉() {}\nfunction ab() {}\nclass C {\n  #é = 1;\n  #🎉 = 2;\n  #ab = 3;\n}\n';
const encoded = Buffer.from(SOURCE);
const spanOf = (node: unknown) => (node as Spanned).$_layout.at.$span;
const textOf = (node: unknown): string => {
	const { start, end } = spanOf(node);
	return encoded.subarray(start, end).toString();
};
const bytesAt = (text: string) => {
	const start = encoded.indexOf(Buffer.from(text));
	return { start, end: start + Buffer.byteLength(text) };
};

describe.each(['object', 'arena'] as const)('a query over non-ASCII text, in %s storage', (nodeStorage) => {
	it("matches an identifier's slot by its characters, each node at its byte span", async () => {
		using ts = await createEngine(typescript, { nodeStorage });
		const functions = () => ts.parse(SOURCE).$query().$descendants.ofType(ts.kinds.FunctionDeclaration);
		const single = [...functions().where((c) => c.name.match(/^.$/u))];
		expect(single.map(textOf)).toEqual(['function é() {}', 'function 🎉() {}']);
		expect(single.map(spanOf)).toEqual([bytesAt('function é() {}'), bytesAt('function 🎉() {}')]);
		expect([...functions().where((c) => c.name.eq('🎉'))].map(textOf)).toEqual(['function 🎉() {}']);
	});

	it("matches a token interior's group by its characters", async () => {
		using ts = await createEngine(typescript, { nodeStorage });
		const names = () => ts.parse(SOURCE).$query().$descendants.ofType(ts.kinds.PrivatePropertyIdentifier);
		expect([...names().where((c) => c.content.match(/^.$/u))].map(textOf)).toEqual(['#é', '#🎉']);
		expect([...names().where((c) => c.content.eq('🎉'))].map(spanOf)).toEqual([bytesAt('#🎉')]);
	});
});
