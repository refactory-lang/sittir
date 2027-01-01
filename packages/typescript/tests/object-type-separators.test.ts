import { describe, expect, it } from 'vitest';
import typescript from '../src/index.ts';
import { createEngine } from '@semmetree/common';
import { TSKindId } from '../src/kinds.ts';

const ts = await createEngine(typescript);

describe('object type and interface members separated by a line break', () => {
	it.each([
		'type T = {\n  a: number\n  b: number\n}\n',
		'interface X {\n  hook: string\n  g(): void;\n}\n',
		'type S = {\n length: number\n (string): string\n [index:string] : number\n}\n',
		'type T = { a: number, b: string; c: 1 }\n'
	])('parses and renders %j without an error', (source) => {
		const tree = ts.parse(source);
		expect(tree.$errors).toEqual([]);
		expect(tree.$render!().toString()).toBe(source);
	});

	it('reads a line break between members as the automatic semicolon', () => {
		const statement = ts.parse('type T = {\n  a: number\n  b: number\n}\n').statements()[0];
		if (statement === undefined || typeof statement === 'number' || !ts.is.typeAliasDeclaration(statement)) throw new Error('expected a type alias');
		const value = statement.value();
		if (!ts.is.objectType(value)) throw new Error('expected an object type');
		expect(value.$query().$descendants.ofType(ts.kinds.ObjectTypeContent).at(0)?.separator()).toBe(TSKindId.AutomaticSemicolon);
	});

	it('renders a snapshot of a line-separated list with the line break, not the token name', () => {
		const statement = ts.parse('type T = {\n  a: string\n  b: number\n};\n').statements()[0];
		if (statement === undefined || typeof statement === 'number' || !ts.is.typeAliasDeclaration(statement)) throw new Error('expected a type alias');
		const value = statement.value();
		if (!ts.is.objectType(value)) throw new Error('expected an object type');
		expect(ts.render(value.$snapshot()).toString()).toBe('{\n  a: string\n  b: number\n}');
	});

	it('renders alike, as read, detached and with a member added, whether or not a `:` after the brace leaves the last break unrecorded', () => {
		const texts = ['type X = A extends B\n  ? {\n    a: C\n    b: D\n  }\n  : E;\n', 'type X = A extends B\n  ? E\n  : {\n    a: C\n    b: D\n  };\n'].map((source) => {
			const tree = ts.parse(source);
			expect(tree.$errors).toEqual([]);
			expect(tree.$render!().toString()).toBe(source);
			const descendants = tree.$query().$descendants;
			const list = descendants.ofType(ts.kinds.ObjectTypeContent).at(0)!;
			const added = list.$with.items(...list.items(), ts.build.propertySignature({ name: 'z' }));
			return [ts.render(descendants.ofType(ts.kinds.ObjectType).at(0)!.$snapshot()).toString(), added.$render!().toString()];
		});
		expect(texts[0]).toEqual(['{\n  a: C\n  b: D\n}', 'a: C\nb: D\nz']);
		expect(texts[1]).toEqual(texts[0]);
	});
});
