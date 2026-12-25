import type * as Rust from '@sittir/rust';
import type { NodeRsEmitInput, NodeRsItem, RustAttributeInput, RustDeclarationInput, RustTypeInput, SizeAssertionInput } from '../inputs/render-module.ts';
import { pinnedGapsOf } from './code.ts';
import type { PinnedRead, PinnedRustBuilders, PinnedRustKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';
import { rustKit } from './rust-code.ts';

type Statement = Rust.AttributeItem.Bound | Rust.StructItemBrace.Bound | Rust.EnumItem.Bound | Rust.ConstItem.Bound;
type Type = string | Rust.Type.Bound;

const RULE = 'the byte rule in boxed-payloads.ts sizes it';

export function emitNodeRs(builders: PinnedRustBuilders, input: NodeRsEmitInput, pin: string, kinds: PinnedRustKinds, read: PinnedRead): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { num, str } = rustKit(t);
	const parsed = <T>(text: string): readonly T[] => read(text) as unknown as readonly T[];

	const core = t.qualifiedIdentifier({ name: 'sittir_core' });
	const inCore = (name: string) => t.qualifiedIdentifier({ qualifier: core, name });
	const inModule = (module: string, name: string) => t.qualifiedIdentifier({ qualifier: inCore(module), name });
	const typeOf = ({ path, name, args }: RustTypeInput): Type => {
		const named = path === undefined ? name : path.length === 1 ? inCore(name) : inModule(path[1], name);
		const [first, ...rest] = args.map((arg) => (arg.name === 'true' ? kinds.TrueKeyword : typeOf(arg)));
		return first === undefined ? named : t.genericType({ type: named, typeArguments: [first, ...rest] });
	};
	const attributesOf = (attributes: readonly RustAttributeInput[]): readonly Rust.AttributeItem.Bound[] =>
		attributes.length === 0 ? [] : parsed(attributes.map(({ name, args }) => (args === undefined ? `#[${name}]` : `#[${name}(${args})]`)).join('\n'));

	const declaration = (declared: RustDeclarationInput): readonly Statement[] => [
		...attributesOf(declared.attributes),
		declared.tag === 'struct'
			? t.structItem.brace({
					visibilityModifier: 'pub',
					name: declared.name,
					body: declared.fields.map(({ attributes, public: visible, name, type }) => ({
						attributeItems: attributesOf(attributes),
						fieldDeclaration: t.fieldDeclaration({ ...(visible ? { visibilityModifier: 'pub' as const } : {}), name, type: typeOf(type) })
					}))
				})
			: t.enumItem({
					visibilityModifier: 'pub',
					name: declared.name,
					body: declared.variants.map(({ attributes, name, payload }) => ({
						attributeItems: attributesOf(attributes),
						enumVariant: t.enumVariant({ name, ...(payload === undefined ? {} : { body: t.orderedFieldDeclarationList(typeOf(payload)) }) })
					}))
				})
	];

	const compared = {
		exactly: { operator: kinds.EqEq, message: ({ name, bytes }: SizeAssertionInput) => `${name} is not the ${bytes} bytes ${RULE}` },
		over: { operator: kinds.Gt, message: ({ name, bytes }: SizeAssertionInput) => `${name} is within the ${bytes}-byte payload ceiling, but ${RULE} over` },
		within: { operator: kinds.LtEq, message: ({ name, bytes }: SizeAssertionInput) => `${name} is over the ${bytes}-byte payload ceiling, but ${RULE} within` }
	} as const;
	const pointerWidth = () => t.attributeItem(t.attribute.input({ path: 'cfg', arguments: t.delimTokenTree.paren(t.identifier('target_pointer_width'), kinds.Eq, str('64')) }));
	const size = (asserted: SizeAssertionInput): readonly Statement[] => {
		const { operator, message } = compared[asserted.is];
		const sizeOf = [kinds.ColonColon, t.identifier('core'), kinds.ColonColon, t.identifier('mem'), kinds.ColonColon, t.identifier('size_of')] as const;
		const held = [kinds.ColonColon, kinds.Lt, t.identifier(asserted.name), kinds.Gt, t.delimTokenTree.paren()] as const;
		return [
			...(asserted.is === 'exactly' ? [pointerWidth()] : []),
			t.constItem({
				name: '_',
				type: kinds.UnitType,
				value: t.macroInvocation({
					callee: 'assert',
					arguments: t.delimTokenTree.paren(...sizeOf, ...held, operator, num(asserted.bytes), kinds.Comma, str(message(asserted)))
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
