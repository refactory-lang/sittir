import type * as Rust from '@sittir/rust';
import type { NodeRsEmitInput, NodeRsItem, RustArgumentInput, RustAttributeInput, RustDeclarationInput, RustTypeInput, SizeAssertionInput } from '../inputs/render-module.ts';
import { pinnedGapsOf } from './code.ts';
import type { PinnedRead, PinnedRustBuilders, PinnedRustKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';
import { renderFunctionsOf } from './render-functions.ts';
import { rustKit } from './rust-code.ts';

type Statement = Rust.AttributeItem.Bound | Rust.StructItemBrace.Bound | Rust.EnumItem.Bound | Rust.ConstItem.Bound | Rust.FunctionItem.Bound;
type Type = string | Rust.Type.Bound;
type Token = Rust.DelimTokenTree.Bound | Rust.StringLiteral.Bound | Rust.IntegerLiteral.Bound | Rust.TSKindId;

const RULE = 'the byte rule in boxed-payloads.ts sizes it';

export function emitNodeRs(builders: PinnedRustBuilders, input: NodeRsEmitInput, pin: string, kinds: PinnedRustKinds, read: PinnedRead): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { num, str, core, inCore } = rustKit(t);
	const functions = renderFunctionsOf(t, kinds);
	const tree = t.delimTokenTree;
	const parsed = <T>(text: string): readonly T[] => read(text) as unknown as readonly T[];

	const typeOf = ({ path, name, args }: RustTypeInput): Type => {
		const named = path === undefined ? name : path.length === 1 ? t.qualifiedIdentifier({ qualifier: core, name }) : inCore(path[1], name);
		const [first, ...rest] = args.map((arg) => (arg === true ? kinds.TrueKeyword : typeOf(arg)));
		return first === undefined ? named : t.genericType({ type: named, typeArguments: [first, ...rest] });
	};
	const word = (name: string) => t.identifier(name);
	type Tokens = readonly (Token | ReturnType<typeof word>)[];
	const separated = (separator: Token, groups: readonly Tokens[]): Tokens => groups.flatMap((group, at) => (at === 0 ? group : [separator, ...group]));
	const pathOf = (segments: readonly string[], absolute = false): Tokens => [
		...(absolute ? [kinds.ColonColon] : []),
		...separated(kinds.ColonColon, segments.map((segment) => [word(segment)]))
	];
	const listed = (args: readonly RustArgumentInput[]): Tokens => separated(kinds.Comma, args.map(tokensOf));
	const tokensOf = (arg: RustArgumentInput): Tokens => {
		switch (arg.tag) {
			case 'path':
				return pathOf(arg.segments, arg.absolute);
			case 'number':
				return [num(arg.value)];
			case 'text':
				return [str(arg.text)];
			case 'kindIds':
				return [kinds.Amp, tree.bracket(...separated(kinds.Comma, arg.ids.map((id) => [...pathOf(['sittir_core', 'types', 'KindId'], true), tree.paren(num(id))])))];
			case 'list':
				return [tree.bracket(...listed(arg.items))];
			case 'tuple':
				return [tree.paren(...listed(arg.items))];
			case 'either':
				return separated(kinds.Pipe, arg.items.map(tokensOf));
			case 'call':
				return [word(arg.name), tree.paren(...listed(arg.args))];
			case 'named':
				return [word(arg.name), kinds.Eq, ...tokensOf(arg.value)];
		}
	};
	const attributeOf = ({ name, args }: RustAttributeInput) =>
		t.attributeItem(args === undefined ? t.attribute({ path: name }) : t.attribute.input({ path: name, arguments: tree.paren(...listed(args)) }));

	const declaration = (declared: RustDeclarationInput): readonly Statement[] => [
		...declared.attributes.map(attributeOf),
		declared.tag === 'struct'
			? t.structItem.brace({
					visibilityModifier: 'pub',
					name: declared.name,
					body: declared.fields.map(({ attributes, public: visible, name, type }) => ({
						attributeItems: attributes.map(attributeOf),
						fieldDeclaration: t.fieldDeclaration({ ...(visible ? { visibilityModifier: 'pub' as const } : {}), name, type: typeOf(type) })
					}))
				})
			: t.enumItem({
					visibilityModifier: 'pub',
					name: declared.name,
					body: declared.variants.map(({ attributes, name, payload }) => ({
						attributeItems: attributes.map(attributeOf),
						enumVariant: t.enumVariant({ name, ...(payload === undefined ? {} : { body: t.orderedFieldDeclarationList(typeOf(payload)) }) })
					}))
				})
	];

	const compared = {
		exactly: { operator: kinds.EqEq, message: ({ name, bytes }: SizeAssertionInput) => `${name} is not the ${bytes} bytes ${RULE}` },
		over: { operator: kinds.Gt, message: ({ name, bytes }: SizeAssertionInput) => `${name} is within the ${bytes}-byte payload ceiling, but ${RULE} over` },
		within: { operator: kinds.LtEq, message: ({ name, bytes }: SizeAssertionInput) => `${name} is over the ${bytes}-byte payload ceiling, but ${RULE} within` }
	} as const;
	const pointerWidth = () => attributeOf({ name: 'cfg', args: [{ tag: 'named', name: 'target_pointer_width', value: { tag: 'text', text: '64' } }] });
	const size = (asserted: SizeAssertionInput): readonly Statement[] => {
		const { operator, message } = compared[asserted.is];
		const held = [kinds.ColonColon, kinds.Lt, word(asserted.name), kinds.Gt, tree.paren()] as const;
		return [
			...(asserted.is === 'exactly' ? [pointerWidth()] : []),
			t.constItem({
				name: '_',
				type: kinds.UnitType,
				value: t.macroInvocation({
					callee: 'assert',
					arguments: tree.paren(...pathOf(['core', 'mem', 'size_of'], true), ...held, operator, num(asserted.bytes), kinds.Comma, str(message(asserted)))
				})
			})
		];
	};

	const statementsOf = (item: NodeRsItem): readonly Statement[] => {
		switch (item.kind) {
			case 'text':
				return parsed(item.text);
			case 'declaration':
				return declaration(item);
			case 'size':
				return size(item);
			case 'render':
				return [functions.render(item)];
			case 'renderLeaf':
				return [functions.leaf(item)];
			case 'renderFixed':
				return [functions.fixed(item)];
		}
	};
	const statements = input.items.flatMap((item, at) => {
		const [first, ...rest] = statementsOf(item);
		if (first === undefined) return [];
		const joined = at === 0 || (item.kind === 'size' && input.items[at - 1]!.kind === 'size');
		return [joined ? first : first.$trivia.leading('\n\n', ...first.$trivia.leading()), ...rest];
	});
	return { root: t.sourceFile({ statements }), diagnostics: [] };
}
