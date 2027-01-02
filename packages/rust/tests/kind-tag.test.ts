import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import rust from '../src/index.ts';

const rs = await createEngine(rust);

const parameter = (name: string, type: string) => ({ $type: rs.kinds.Parameter, name, type }) as const;

describe('a config bag names its kind with a kind id', () => {
	it('dispatches a tagged bag held in a list, whether the list is given as an array or as elements', () => {
		expect(rs.build.parameters(rs.build.parametersElements(parameter('b', 'i32'))).$render()).toBe('(b: i32)');
		expect(
			rs.build.parameters(rs.build.parametersElements(parameter('b', 'i32'), parameter('c', 'u8'))).$render()
		).toBe('(b: i32, c: u8)');
		expect(rs.build.parametersElements(parameter('b', 'i32'), parameter('c', 'u8')).$render()).toBe('b: i32, c: u8');
	});

	it('rejects an untagged bag where the list element could be more than one kind, asking for the tag', () => {
		expect(() => rs.build.parameters(rs.build.parametersElements({ name: 'b', type: 'i32' } as never))).toThrow(
			/^ParametersElements\.items: takes a \$type tag, or a config with the key content, not \{"name":"b"/
		);
	});

	it('rejects a kind name where a kind id is required', () => {
		expect(() =>
			rs.build.enumVariant({ name: 'V', body: { $type: 'field_declaration', name: 'a', type: 'i32' } as never })
		).toThrow(/^EnumVariant\.body: takes field_declaration_list, ordered_field_declaration_list, not \{"\$type":"field_declaration"/);
	});

	it('rejects a supertype tag, so the tag always names the kind that is built', () => {
		expect(() =>
			rs.build.enumVariant({ name: 'V', body: { $type: rs.kinds.Expression, name: 'a', type: 'i32' } as never })
		).toThrow(/^EnumVariant\.body: takes field_declaration_list, ordered_field_declaration_list, not _expression$/);
	});
});

describe('a kind tag must name a kind the slot admits, directly or through a wrapper', () => {
	const variant = (body: unknown) => rs.build.enumVariant({ name: 'V', body: body as never });

	it('builds a kind the slot seats through a wrapper', () => {
		expect(variant({ $type: rs.kinds.FieldDeclaration, name: 'a', type: 'i32' }).$render()).toBe('V {\n    a: i32,\n}');
	});

	it('builds from a tag exactly when the slot takes the node that tag builds', () => {
		const probes: { readonly bag: object; readonly node: () => unknown }[] = [
			{
				bag: { $type: rs.kinds.FieldDeclaration, name: 'a', type: 'i32' },
				node: () => rs.build.fieldDeclaration({ name: 'a', type: rs.kinds.I32Keyword })
			},
			{ bag: { $type: rs.kinds.Identifier, text: 'a' }, node: () => rs.build.identifier('a') },
			{ bag: { $type: rs.kinds.Block }, node: () => rs.build.block() }
		];
		const renders = (body: unknown): boolean => {
			try {
				variant(body).$render();
				return true;
			} catch {
				return false;
			}
		};
		for (const { bag, node } of probes)
			expect([JSON.stringify(bag), renders(bag)]).toEqual([JSON.stringify(bag), renders(node())]);
	});

	it('rejects a branch kind the slot does not admit, naming the candidates', () => {
		expect(() => variant({ $type: rs.kinds.Block })).toThrow(
			/^EnumVariant\.body: takes field_declaration_list, ordered_field_declaration_list, not block$/
		);
	});

	it('rejects a kind a list does not admit, naming the candidates', () => {
		expect(() => rs.build.parameters(rs.build.parametersElements({ $type: rs.kinds.Block } as never))).toThrow(
			/^ParametersElements\.items: takes parameter, variadic_parameter, _type, not block$/
		);
	});

	it('rejects an untagged bag mixed with parsed elements instead of dropping it', () => {
		const parsed = rs.build.parameters(rs.build.parametersElements(parameter('a', 'i32'))).$render();
		expect(parsed).toBe('(a: i32)');
		expect(() =>
			rs.build.parameters(
				rs.build.parametersElements(parameter('a', 'i32'), { name: 'verbose', type: 'bool' } as never)
			)
		).toThrow(/^ParametersElements\.items: takes a \$type tag, or a config with the key content, not \{"name":"verbose"/);
	});
});

describe('a bag with no slots is built, not passed through as a node', () => {
	it('builds an empty block bag from its $type alone', () => {
		expect(
			rs.build
				.functionItem({ name: 'f', parameters: rs.build.parameters(), body: { $type: rs.kinds.Block } as never })
				.$render()
		).toMatch(/^fn f\(\) \{\s*\}$/);
	});
});
