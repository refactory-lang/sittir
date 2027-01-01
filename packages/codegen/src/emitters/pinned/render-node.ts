import type * as Rust from '@semmetree/rust';
import type { NodeRsEmitInput, NodeRsItem, RustArgumentInput, RustAttributeInput, RustDeclarationInput, RustTypeInput, SizeAssertionInput } from '../inputs/render-module.ts';
import { pinnedGapsOf } from './code.ts';
import type { PinnedPrint, PinnedRead, PinnedRustBuilders, PinnedRustKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';
import { renderEntriesOf } from './render-entries.ts';
import { renderFunctionsOf } from './render-functions.ts';
import { prepareFunctionOf } from './render-prepare.ts';
import { renderTraitsOf } from './render-traits.ts';
import { rustKit, type RustType } from './rust-code.ts';

type Statement = Extract<Rust.Statement.Bound, { readonly $trivia: unknown }>;
type Laid = { readonly [K in NodeRsItem['kind']]: (item: Extract<NodeRsItem, { readonly kind: K }>) => readonly Statement[] };
type Token = Rust.DelimTokenTree.Bound | Rust.StringLiteral.Bound | Rust.IntegerLiteral.Bound | Rust.TSKindId;

const RULE = 'the byte rule in boxed-payloads.ts sizes it';

export function emitNodeRs(builders: PinnedRustBuilders, input: NodeRsEmitInput, pin: string, kinds: PinnedRustKinds, read: PinnedRead, print: PinnedPrint): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { num, str, inCore, inRoot } = rustKit(t);
	const functions = renderFunctionsOf(t, kinds);
	const traits = renderTraitsOf(t, kinds);
	const entries = renderEntriesOf(t, kinds);
	const prepareFunction = prepareFunctionOf(t, kinds);
	const tree = t.delimTokenTree;

	const typeOf = ({ path, name, args }: RustTypeInput): RustType => {
		const named = path === undefined ? name : path.length === 1 ? inRoot(name) : inCore(path[1], name);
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
				return [kinds.Amp, tree.bracket(...separated(kinds.Comma, arg.ids.map((id) => [...pathOf(['semmetree_core', 'types', 'KindId'], true), tree.paren(num(id))])))];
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
			...(asserted.is !== 'within' ? [pointerWidth()] : []),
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

	const spaced = (statement: Statement): Statement => statement.$trivia.leading('\n\n', ...statement.$trivia.leading());
	const apart = ([first, ...rest]: readonly Statement[]): readonly Statement[] => [first!, ...rest.map(spaced)];
	const recordsCodec = (items: readonly NodeRsItem[]): readonly Statement[] =>
		read(`::semmetree_core::records_codec! {\n${print(t.sourceFile({ statements: laid(items) }))}}`) as unknown as readonly Statement[];
	const grammarNodes = (trivia: string, nodes: readonly string[]): Statement =>
		t.expressionStatement.withSemi(
			t.macroInvocation({ callee: inRoot('grammar_nodes'), arguments: tree.paren(word(trivia), kinds.Semi, ...separated(kinds.Comma, nodes.map((name) => [word(name)]))) })
		);

	const written: Laid = {
		head: ({ grammar }) => entries.head(grammar),
		declaration,
		alias: ({ name, type }) => [t.typeItem({ visibilityModifier: 'pub', name, value: typeOf(type) })],
		kindOf: (item) => [traits.kindOf(item)],
		renderImpl: (item) => [traits.render(item)],
		choiceFunction: (item) => [traits.choice(item)],
		delimiterToken: (item) => [traits.delimiterToken(item)],
		renderRecord: (item) => apart(entries.records(item)),
		recordsCodec: ({ items }) => recordsCodec(items),
		prepareImpl: (item) => [traits.prepare(item)],
		prepareFunction: (item) => [prepareFunction(item)],
		seatTarget: (item) => [traits.seatTarget(item)],
		edged: (item) => [traits.edged(item)],
		setFacet: (item) => [traits.setFacet(item)],
		fromTriviaText: (item) => [traits.fromTriviaText(item)],
		triviaSeam: (item) => [traits.triviaSeam(item)],
		render: (item) => [functions.render(item)],
		renderLeaf: (item) => [functions.leaf(item)],
		renderFixed: (item) => [functions.fixed(item)],
		wordMatcher: (item) => [entries.wordMatcher(item)],
		dispatch: () => apart(entries.dispatch()),
		nodeParts: (item) => apart(entries.parts(item)),
		grammarNodes: ({ trivia, nodes }) => [grammarNodes(trivia, nodes)],
		size
	};
	const statementsOf = <K extends NodeRsItem['kind']>(item: Extract<NodeRsItem, { readonly kind: K }>) => (written[item.kind as K] as Laid[K])(item);
	const laid = (items: readonly NodeRsItem[]): readonly Statement[] =>
		items.flatMap((item, at) => {
			const [first, ...rest] = statementsOf(item);
			if (first === undefined) return [];
			const joined = at === 0 || (item.kind === 'size' && items[at - 1]!.kind === 'size');
			return [joined ? first : spaced(first), ...rest];
		});
	return { root: t.sourceFile({ statements: laid(input.items) }), diagnostics: [] };
}
