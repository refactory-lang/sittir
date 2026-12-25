import { Delimiter } from '@sittir/model/delimiter';
import type * as Rust from '@sittir/rust';
import type { RenderEntriesInput, WordMatcherInput } from '../inputs/render-module.ts';
import { generatedNotice } from '../../util/generated-source.ts';
import type { PinnedRustBuilders, PinnedRustKinds } from './engine.ts';
import { rustCodeOf, type RustItem, type RustStatement, type RustType } from './rust-code.ts';

const HEAD_COMMENT = [
	'',
	'Per-kind view structs and render bodies, AnyNode enum + per-kind',
	'node structs + typed dispatch (render_node_dispatch) + node',
	'bridge helpers.'
];

const ALLOWED: readonly { readonly lints: readonly string[]; readonly clippy?: true; readonly reason: string }[] = [
	{
		lints: ['dead_code', 'unused_imports', 'non_snake_case', 'non_camel_case_types', 'unused_mut', 'unused_variables'],
		reason: 'One template serves every grammar: a grammar need not use every emitted item, import or binding, and type names follow tree-sitter kind spellings'
	},
	{ clippy: true, lints: ['large_enum_variant'], reason: 'Choice payload sizes are checked by the generated pinned ceiling assertions' },
	{ clippy: true, lints: ['used_underscore_items'], reason: "A hidden kind's const is named for its grammar rule, whose leading underscore marks it hidden, not unused" },
	{
		clippy: true,
		lints: ['unnecessary_wraps', 'trivially_copy_pass_by_ref', 'needless_pass_by_value'],
		reason: 'each generated function role has one signature: a render function takes its node by reference and returns RenderResult, and a conversion into AnyNode takes its node by value, whatever one body needs'
	}
];

export const renderEntriesOf = (t: PinnedRustBuilders, kinds: PinnedRustKinds) => {
	const { path, str, num, inCore, inRoot, coreMember, ofTrait, call, at, on, ref, mutRef, array, option, some, ok, done, tried, bind, block, shared, generic, held, types, parameter } = rustCodeOf(t, kinds);

	const documented = <N extends { readonly $trivia: { leading(...trivia: (string | Rust.LineComment.Bound)[]): N } }>(node: N, ...lines: readonly string[]): N =>
		node.$trivia.leading(...lines.map((line) => t.lineComment.docOuter(` ${line}\n`)));
	const closure = (parameters: string | typeof kinds.WildcardPattern, body: RustItem) => t.closureExpression.expr({ parameters, body });
	const returned = (value: RustItem) => done(t.returnExpression(value));
	const recordError = coreMember('render', 'RenderError', 'Record');
	const recorded = (value: RustItem) => t.tryExpression(on(value, 'map_err', recordError));
	const rootKinds = path('kind', 'ROOT_KINDS');
	const fn = (
		{ name, exported, typeParameters, trailingComma }: { readonly name: string; readonly exported?: true; readonly typeParameters?: string; readonly trailingComma?: true },
		[first, ...rest]: readonly [Rust.Parameter.Bound, ...Rust.Parameter.Bound[]],
		returnType: RustType,
		statements: readonly RustStatement[],
		result: RustItem
	) =>
		t.functionItem({
			...(exported === true ? { visibilityModifier: 'pub' as const } : {}),
			name,
			...(typeParameters === undefined ? {} : { typeParameters: t.typeParameters(t.typeParameter({ name: typeParameters })) }),
			parameters: t.parameters(trailingComma === true ? t.parametersElements({ delimiter: Delimiter.Trailing }, first, ...rest) : t.parametersElements(first, ...rest)),
			returnType,
			body: block(statements, result)
		});

	const context = parameter('ctx', types.context);
	const sink = parameter('w', types.sink);
	const sourceAt = parameter('at', held(inCore('slot', 'NodeIdOrCoordinate')));
	const once = (argument: RustType, returnType: RustType) => t.abstractType(t.functionType.traitForm({ trait: 'FnOnce', parameters: t.parametersElements(argument), returnType }));
	const kindOf = () => on('w', 'kind_of', 'at');

	const head = (grammar: string) => {
		const [first, ...notes] = [...generatedNotice(grammar), ...HEAD_COMMENT].map((line) => t.lineComment(line === '' ? '' : ` ${line}`));
		const attributes = ALLOWED.map(({ lints, clippy, reason }) =>
			t.innerAttributeItem(
				t.attribute.input({
					path: 'allow',
					arguments: t.delimTokenTree.paren(
						...lints.flatMap((lint) => [...(clippy === true ? [t.identifier('clippy'), kinds.ColonColon] : []), t.identifier(lint), kinds.Comma]),
						t.identifier('reason'),
						kinds.Eq,
						str(reason)
					)
				})
			)
		);
		const [allowed, ...others] = attributes;
		return [
			allowed!.$trivia.leading(first!, ...notes.flatMap((line) => ['\n', line]), '\n\n'),
			...others,
			t.useDeclaration({ argument: t.scopedUseList({ path: inRoot('view'), list: t.useList('KindOf', 'KindTest', 'View', 'ListView', 'SeparatorSpacing', 'NO_ITEMS') }) }).$trivia.leading('\n\n'),
			t.useDeclaration({ argument: inCore('render', 'Render') }),
			t.useDeclaration({ argument: t.scopedUseList({ path: inRoot('types'), list: t.useList('KindId', 'Source', 'Span') }) }),
			t.useDeclaration({ argument: t.useAsClause({ path: inCore('layout', 'Layout'), name: '_' }) }).$trivia.leading('\n\n'),
			t.useDeclaration({ argument: t.useAsClause({ path: inCore('options', 'Edged'), name: '_' }) }),
			t.useDeclaration({ argument: t.qualifiedIdentifier({ qualifier: kinds.Super, name: 'options' }) }),
			t.useDeclaration({ argument: t.scopedUseList({ path: kinds.Super, list: t.useList(t.useAsClause({ path: 'field_ids', name: 'field' }), t.useAsClause({ path: 'kind_ids', name: 'kind' })) }) }),
			t.useDeclaration({ argument: inRoot('VerbatimNode') })
		];
	};

	const wordMatcher = ({ ascii, joinPairs }: WordMatcherInput) => {
		const pairs = joinPairs.map((pair) => t.tupleExpression(num(pair.charCodeAt(0)), num(pair.charCodeAt(1))));
		const words = array(ascii.map((word) => (word ? kinds.TrueKeyword : kinds.FalseKeyword)));
		const joining = joinPairs.length === 0 ? 'no two tokens of this grammar join into a third' : joinPairs.map((pair) => JSON.stringify(pair)).join(' ');
		return documented(
			t.staticItem({
				name: 'GRAMMAR_WORD_MATCHER',
				type: inCore('spacing', 'WordMatcher'),
				value: on(call(coreMember('spacing', 'WordMatcher', 'new'), words, path('char', 'is_alphanumeric')), 'with_join_pairs', ref(array(pairs)))
			}),
			"Word-class table derived from this grammar's Link-pinned word pattern."
		).$trivia.trailing(' ', t.lineComment(` ${joining}`));
	};

	const dispatch = () => {
		const slot = (variant: string) => t.qualifiedIdentifier({ qualifier: inRoot('SlotValue'), name: variant });
		return [
			documented(
				fn({ name: 'render_node_dispatch', exported: true }, [parameter('node', shared('RenderRoot')), context], types.bytes, [], call(
					'render_root',
					'ctx',
					closure('w', call(coreMember('view', 'KindTest', 'kind_in'), 'node', 'w', rootKinds)),
					closure(
						'w',
						t.matchExpression({
							subject: 'node',
							body: [
								t.matchArm.withComma({ pattern: t.tupleStructPattern({ type: slot('Coord'), arguments: ['coord'] }), body: call('write_source_root', on('coord', 'into'), 'w') }),
								t.lastMatchArm({ pattern: t.tupleStructPattern({ type: slot('Node'), arguments: ['node'] }), body: on('node', 'render', 'w'), trailingComma: kinds.Comma })
							]
						})
					)
				)),
				"Render a node tree to text. Takes the root's own `SlotValue`",
				'carrier, so the root renders through the SAME single `SpacingWriter`',
				'wrap; a second entry point would be a second place the root seam',
				"policy could drift. A root of the grammar's root kind renders as a",
				'document; a coordinate root writes as a source root does.'
			),
			documented(
				fn(
					{ name: 'render_root' },
					[context, parameter('document', once(types.readSink, kinds.BoolKeyword)), parameter('root', once(types.sink, types.renderResult))],
					types.bytes,
					[],
					call(inCore('render', 'write_root'), 'ctx', ref('GRAMMAR_WORD_MATCHER'), ref(option('WHITESPACE')), 'document', 'root')
				),
				"Write one root through `sittir_core`'s writer under this grammar's",
				'word matcher and whitespace table.'
			),
			documented(
				fn(
					{ name: 'write_source_root' },
					[sourceAt, sink],
					types.renderResult,
					[t.ifExpression({ condition: on(kindOf(), 'is_some_and', closure('kind', on('w', 'standalone_depth', 'kind'))), consequence: block([returned(ok())]) })],
					call(inCore('slot', 'write_coordinate'), 'at', kinds.FalseKeyword, 'w')
				),
				'Write the node `at` names as the root `render_root` writes: nothing',
				'for a depth token alone (`RenderSink::standalone_depth`), its bytes',
				'otherwise.'
			)
		];
	};

	const records = ({ node, view, trivia }: RenderEntriesInput) => {
		const read = shared(t.dynamicType(inCore('arena', 'ArenaRead')));
		const taken = [
			parameter('root', inCore('arena', 'CellAt')),
			parameter('reads', generic('Option', read)),
			parameter('built', read),
			parameter('store', shared(generic(inCore('trivia_store', 'TriviaStore'), trivia))),
			context
		] as const;
		const sources = at('ctx', 'sources');
		const fromSource = (value: RustItem) =>
			t.ifExpression({
				condition: t.letCondition({ pattern: t.tupleStructPattern({ type: 'Some', arguments: ['at'] }), value: recorded(call(inCore('arena', 'source_root'), 'root', 'built', 'reads', 'store', sources)) }),
				consequence: block([returned(value)])
			});
		const withNode = (body: RustItem) => call('with_record_node', 'root', 'reads', 'built', 'store', 'ctx', closure('node', body));
		const fromCell = ofTrait(held(view), generic(inCore('arena', 'RecordView'), t.lifetime('_'), trivia), 'from_cell');
		return [
			documented(
				fn(
					{ name: 'render_record', exported: true },
					taken,
					types.bytes,
					[fromSource(call('render_source_root', 'at', 'ctx'))],
					withNode(call('render_root', 'ctx', closure(kinds.WildcardPattern, call(coreMember('view', 'KindOf', 'kind_in'), 'node', rootKinds)), closure('w', on('node', 'render', 'w'))))
				),
				'Render the record `root` names: a parsed root its source renders as',
				'the coordinate a native read of its row renders as; any other',
				'prepared into a fresh overlay, then written through its view by the',
				'writer a node renders through.'
			),
			documented(
				fn(
					{ name: 'render_source_root', exported: true },
					[sourceAt, context],
					types.bytes,
					[bind('at', t.tryExpression(call(inCore('prepare', 'prepared_source'), 'at', 'ctx')))],
					call('render_root', 'ctx', closure('w', on(kindOf(), 'is_some_and', closure('kind', on(rootKinds, 'contains', ref('kind'))))), closure('w', call('write_source_root', 'at', 'w')))
				),
				'Render the node a read left that `at` names as a render root: its',
				"source bytes between its kind's edges, by the writer a node renders",
				'through.'
			),
			documented(
				fn(
					{ name: 'render_entry_record', exported: true, trailingComma: true },
					[...taken, sink],
					types.renderResult,
					[fromSource(call(inCore('slot', 'write_coordinate'), 'at', kinds.FalseKeyword, 'w'))],
					withNode(on('node', 'render', 'w'))
				),
				'Write the built record `root` names into `w` as a trivia entry in',
				'the side that holds it (`sittir_core::arena::RecordGrammar::render_entry`),',
				'as `render_record` renders it, where `w` stands.'
			),
			documented(
				fn(
					{ name: 'with_record_node', typeParameters: 'R' },
					[...taken, parameter('body', once(shared(held(view)), generic('Result', 'R', types.renderError)))],
					generic('Result', 'R', types.renderError),
					[
						bind(
							'prepared',
							t.tryExpression(call(t.genericFunction({ function: inCore('arena', 'prepare_root'), typeArguments: [trivia, node] }), 'reads', 'built', 'store', 'root', 'ctx'))
						),
						bind('view', recorded(call(coreMember('arena', 'RecordCtx', 'of'), at('root', 'node'), 'built', 'reads', sources, 'store', ref('prepared')))),
						bind('node', recorded(call(fromCell, 'view', at('root', 'cell'), 'None')))
					],
					call('body', ref('node'))
				),
				'The record `root` names, prepared into a fresh overlay, as `body`',
				'reads it through its view under `ctx`.'
			)
		];
	};

	const parts = ({ node, trivia }: RenderEntriesInput) => [
		t.useDeclaration({ argument: t.useAsClause({ path: inCore('types', 'Source'), name: 'NodeSource' }) }),
		documented(
			t.typeItem({ visibilityModifier: 'pub', name: 'RenderRoot', value: generic(inRoot('SlotValue'), node) }),
			'The render entry point. The root arrives in the same `SlotValue`',
			'carrier every slot position uses, so a root that is itself an',
			'unexpanded read stub reproduces its source instead of failing to',
			'deserialize as its own kind.'
		),
		fn(
			{ name: 'render_node_parts', exported: true },
			[t.parameter({ mutable: true, name: 'node', type: 'RenderRoot' }), context],
			generic('Result', t.tupleType('NodeSource', generic('Vec', kinds.U8Keyword)), types.renderError),
			[
				bind(
					'rendered',
					t.matchExpression({
						subject: call(coreMember('prepare', 'Prepare', 'prepare'), mutRef('node'), 'ctx'),
						body: [
							t.matchArm.withComma({ pattern: t.tupleStructPattern({ type: 'Ok', arguments: [t.tuplePattern()] }), body: call('render_node_dispatch', ref('node'), 'ctx') }),
							t.lastMatchArm({ pattern: t.tupleStructPattern({ type: 'Err', arguments: ['error'] }), body: call('Err', 'error'), trailingComma: kinds.Comma })
						]
					})
				),
				done(call(t.genericFunction({ function: inCore('codec', 'release'), typeArguments: [trivia, '_'] }), 'node'))
			],
			call('Ok', t.tupleExpression(path('NodeSource', 'Factory'), t.tryExpression('rendered')))
		)
	];

	return { head, wordMatcher, dispatch, records, parts };
};
