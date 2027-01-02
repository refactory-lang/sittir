import type * as Rust from '@semmetree/rust';
import type { BoundaryArm, BoundaryMark } from '../boundary-arms.ts';
import type {
	AddressNodeInput,
	ArmSiteInput,
	RefusalTestInput,
	RenderOptionsEmitInput,
	SeatPathInput
} from '../inputs/render-options.ts';
import type { DocOpening } from '@semmetree/model/portable-table';
import { pinnedGapsOf } from './code.ts';
import type { PinnedRustBuilders, PinnedRustKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';
import { rustKit } from './rust-code.ts';

type Item = string | Rust.Expression.Bound;
type Type = string | Rust.Type.Bound;
type Token =
	| Rust.Identifier.Bound
	| Rust.DelimTokenTree.Bound
	| Rust.StringLiteral.Bound
	| Rust.IntegerLiteral.Bound
	| Rust.RawStringLiteral.Bound
	| Rust.TSKindId;

export function emitRenderOptions(
	builders: PinnedRustBuilders,
	input: RenderOptionsEmitInput,
	pin: string,
	kinds: PinnedRustKinds
): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { path, num, str, core, inCore, coreMember, layoutKinds } = rustKit(t);
	const inOptions = (name: string) => inCore('options', name);
	const addressVariant = (name: string) => coreMember('options', 'AddressNode', name);

	const newId = (type: string, value: Rust.IntegerLiteral.Bound) =>
		t.callExpression({ function: type, arguments: t.arguments(value) });
	const kindId = (id: number) => newId('KindId', num(id));
	const siteId = (id: number) => newId('SiteId', num(id));
	const some = (value: Item) => t.callExpression({ function: 'Some', arguments: t.arguments(value) });
	const bool = (value: boolean) => (value ? kinds.TrueKeyword : kinds.FalseKeyword);
	const maybeSite = (id: number | undefined) => (id === undefined ? 'None' : some(siteId(id)));

	const array = (items: readonly Item[]) => {
		const [first, ...rest] = items;
		return first === undefined ? t.arrayExpression.list() : t.arrayExpression.list(first, ...rest);
	};
	const slice = (items: readonly Item[]) => t.referenceExpression.bare({ argument: array(items) });
	const field = (name: string, value: Item) => t.fieldInitializer({ name, value });
	const struct = (
		type: ReturnType<typeof inCore> | ReturnType<typeof addressVariant>,
		first: ReturnType<typeof field> | Rust.ShorthandFieldInitializer.Bound,
		...rest: (ReturnType<typeof field> | Rust.ShorthandFieldInitializer.Bound)[]
	) => t.structExpression({ type, body: t.fieldInitializerList(first, ...rest) });
	const tuple = (first: Item, ...rest: [Item, ...Item[]]) => t.tupleExpression({ elements: [first, ...rest] });

	const gap = <N extends { readonly $trivia: { leading(...trivia: string[]): N } }>(node: N): N =>
		node.$trivia.leading('\n\n');
	const documented = <N extends { readonly $trivia: { leading(...trivia: (string | Rust.LineComment.Bound)[]): N } }>(
		node: N,
		line: string
	): N => node.$trivia.leading('\n\n', t.lineComment.docOuter(` ${line}`), '\n');

	const strRef = () => t.referenceType({ type: kinds.StrKeyword });
	const staticStr = () => t.referenceType({ lifetime: t.lifetime('static'), type: kinds.StrKeyword });
	const sliceRef = (element: Type) => t.referenceType({ type: t.sliceType(element) });
	const pubConst = (name: string, type: Type, value: Item) =>
		t.constItem({ visibilityModifier: 'pub', name, type, value });
	const table = (name: string, type: Type, value: ReturnType<typeof slice>) =>
		t.staticItem({ visibilityModifier: 'pub', name, type: sliceRef(type), value });

	const mustUse = () => gap(t.attributeItem(t.attribute({ path: 'must_use' })));

	const mark = (value: BoundaryMark) => {
		const of = (name: string, argument: ReturnType<typeof siteId> | ReturnType<typeof layoutKinds>) =>
			t.callExpression({
				function: coreMember('options', 'BoundaryMark', name),
				arguments: t.arguments(argument)
			});
		switch (value.at) {
			case 'site':
				return of('Site', siteId(value.site));
			case 'flank':
				return of('Flank', siteId(value.site));
			case 'seam':
				return of('Seam', layoutKinds(value.kinds));
		}
	};
	const boundary = (arm: BoundaryArm) =>
		struct(
			inOptions('BoundaryArm'),
			field('next', kindId(arm.next)),
			field('field', arm.field === undefined ? 'None' : some(newId('FieldId', num(arm.field)))),
			field('marks', slice(arm.marks.map(mark)))
		);
	const armSite = ({ arm, site }: ArmSiteInput) =>
		struct(inOptions('ArmSite'), field('arm', kindId(arm)), field('site', siteId(site)));

	const optionOf = (element: Type) => t.genericType({ type: 'Option', typeArguments: element });
	const cells = <V>(name: string, type: Type, values: readonly (V | null)[], cell: (value: V) => Item) =>
		table(name, type, slice(values.map((value) => (value === null ? 'None' : some(cell(value))))));
	const seatPath = (value: SeatPathInput) =>
		value.via === 'content'
			? path('SeatPath', 'Content')
			: t.callExpression({
					function: path('SeatPath', 'Field'),
					arguments: t.arguments(newId('FieldId', num(value.field)))
				});

	const fieldQualified =
		input.seatWrappers.some((row) => row?.via === 'field') ||
		input.edgeSites.some((row) => [...row.beforeBounds, ...row.afterBounds].some((arm) => arm.field !== undefined));
	const uses = [
		t
			.useDeclaration({
				argument: t.scopedUseList({
					path: t.qualifiedIdentifier({ qualifier: core, name: 'options' }),
					list: t.useList('KindFlags', 'ResolvedOptions', 'SeatPath')
				})
			})
			.$trivia.leading(
				t.lineComment(' @generated - render options: site table and resolver. Do not hand-edit.'),
				'\n\n'
			),
		t.useDeclaration({
			argument: t.scopedUseList({
				path: t.qualifiedIdentifier({ qualifier: core, name: 'types' }),
				list: fieldQualified
					? t.useList('Delimiter', 'EdgeRow', 'FieldId', 'FlankId', 'KindId', 'SiteId')
					: t.useList('Delimiter', 'EdgeRow', 'FlankId', 'KindId', 'SiteId')
			})
		})
	];

	const [firstSite, ...otherSites] = [
		...input.spacingSites.map((site, i) => pubConst(site.constName, 'SiteId', siteId(i))),
		...input.delimiterSites.map((site, i) => pubConst(site.constName, 'FlankId', newId('FlankId', num(i))))
	];
	const sites = firstSite === undefined ? [] : [gap(firstSite), ...otherSites];

	const tables = [
		documented(
			table(
				'SPACING_SITES',
				t.tupleType(strRef(), strRef(), strRef(), sliceRef('KindId')),
				slice(
					input.spacingSites.map((s) =>
						tuple(str(s.display), str(s.address), str(s.label), slice(s.allowedIds.map(kindId)))
					)
				)
			),
			'(kind, address, label, allowed kind ids), in canonical path order.'
		),
		documented(
			table(
				'EDGE_SITES',
				inOptions('EdgeSite'),
				slice(
					input.edgeSites.map((e) =>
						struct(
							inOptions('EdgeSite'),
							field('before', maybeSite(e.before)),
							field('after', maybeSite(e.after)),
							field('before_arms', slice(e.beforeArms.map(armSite))),
							field('after_arms', slice(e.afterArms.map(armSite))),
							field('before_bounds', slice(e.beforeBounds.map(boundary))),
							field('after_bounds', slice(e.afterBounds.map(boundary)))
						)
					)
				)
			),
			'The edge seams and boundary arms of every kind that owns either, in kind id order.'
		),
		documented(
			cells('EDGE_ROWS', optionOf('EdgeRow'), input.edgeRows, (row) => newId('EdgeRow', num(row))),
			'Per kind id, its row in `EDGE_SITES`.'
		),
		documented(
			table('KIND_FLAGS', 'KindFlags', slice(input.kindFlags.map((flags) => newId('KindFlags', num(flags))))),
			"Per kind id, its `KindFlags`: `ANON` (the parser's anonymous token), `LINE_TERMINATED`, `LINE_BREAK_TERMINATED`, `OWN_TEXT`, `JOINS_NEXT`, `TERMINATOR_ONLY`, `LAYOUT_BREAKS`, `SWALLOWS_CR`, `KEEPS_TEXT`."
		),
		documented(
			pubConst('LEAF_EDGES', sliceRef('u16'), slice(input.leafEdges.map(num))),
			'Per kind id, the layout kinds its leaf pattern takes before it (low byte) and after it (high byte); 0 where the kind has no stamp.'
		),
		documented(
			table(
				'DELIMITER_SITES',
				t.tupleType(strRef(), strRef(), 'Delimiter', 'Delimiter'),
				slice(
					input.delimiterSites.map((s) =>
						tuple(
							str(s.display),
							str(s.key),
							newId('Delimiter', num(s.allowed)),
							newId('Delimiter', num(s.defaultBits))
						)
					)
				)
			),
			'(kind, `<slot>_delimiter` key, allowed delimiters, default delimiters), in site order.'
		),
		gap(pubConst('INDENT_KIND', 'KindId', kindId(input.indentId))),
		pubConst('DEDENT_KIND', 'KindId', kindId(input.dedentId)),
		documented(
			table(
				'DEPTH_SITES',
				t.tupleType(strRef(), sliceRef('SiteId')),
				slice(input.depthSites.map((d) => tuple(str(d.kind), slice(d.sites.map(siteId)))))
			),
			'(kind, its indent-capable sites in rule order): an indent opened at one site is dedented at a later one of the same kind.'
		)
	];

	const lastArm = t.lastMatchArm({ pattern: kinds.WildcardPattern, body: str('') });
	const textArms = input.whitespace.map((w) =>
		t.matchArm.withComma({
			pattern: t.tupleStructPattern({ type: 'KindId', arguments: [num(w.id)] }),
			body: str(w.text)
		})
	);
	const spacingText = [
		mustUse(),
		t.functionItem({
			visibilityModifier: 'pub',
			name: 'spacing_text',
			parameters: t.parameters(t.parametersElements(t.parameter({ name: 'kind', type: 'KindId' }))),
			returnType: staticStr(),
			body: t.block({ trailingExpression: t.matchExpression({ subject: 'kind', body: [...textArms, lastArm] }) })
		})
	];
	const siteTable = (name: string) =>
		t.indexExpression({
			object: name,
			index: t.callExpression({
				function: t.fieldExpression({ object: 'site', property: 'index' }),
				arguments: t.arguments()
			})
		});
	const lookup = (name: string, parameter: string, returnType: Type, from: string, column: number) => [
		mustUse(),
		t.functionItem({
			visibilityModifier: 'pub',
			name,
			parameters: t.parameters(t.parametersElements(t.parameter({ name: 'site', type: parameter }))),
			returnType,
			body: t.block({
				trailingExpression: t.fieldExpression({ object: siteTable(from), property: num(column) })
			})
		})
	];

	const whitespace = [
		...spacingText,
		...lookup(
			'allowed',
			'SiteId',
			t.referenceType({ lifetime: t.lifetime('static'), type: t.sliceType('KindId') }),
			'SPACING_SITES',
			3
		),
		documented(
			pubConst('LAYOUT_KINDS', sliceRef('KindId'), slice(input.whitespace.map((w) => kindId(w.id)))),
			'Every layout kind (each `_layout` member, the depth movers among them where the grammar has them), the domain of `spacing_text`.'
		),
		documented(
			pubConst(
				'GAPS',
				sliceRef(t.tupleType(kinds.U8Keyword, 'KindId')),
				slice(input.gaps.map((g) => tuple(num(g.bit), kindId(g.id))))
			),
			'The kind id the grammar gives each gap kind, by `LayoutKinds` bit.'
		),
		gap(
			pubConst(
				'WHITESPACE',
				inCore('render', 'WhitespaceTable'),
				struct(
					inCore('render', 'WhitespaceTable'),
					field('text_of', 'spacing_text'),
					field('indent', 'INDENT_KIND'),
					field('dedent', 'DEDENT_KIND'),
					field('leaf_edges', 'LEAF_EDGES'),
					field('gaps', 'GAPS')
				)
			)
		),
		documented(
			table(
				'SITE_SPECS',
				inOptions('SiteSpec'),
				slice(
					input.spacingSites.map((s) =>
						struct(
							inOptions('SiteSpec'),
							field('default_arm', kindId(s.defaultId)),
							field(
								'strength',
								coreMember('spacing', 'SeamStrength', s.strength)
							)
						)
					)
				)
			),
			'Per spacing site, in vector order: the arm its table holds by default and the strength that default carries.'
		)
	];

	const seats = input.seatTables.map((seat) =>
		documented(
			cells(seat.name, optionOf('SiteId'), seat.cells, siteId),
			"Per kind id, the site a seated element's after gap reads."
		)
	);
	const runs = input.runTables.flatMap((run) => [
		documented(
			table(
				run.name,
				t.tupleType('SiteId', 'SiteId'),
				slice(run.rows.map((row) => tuple(siteId(row.seat), siteId(row.run))))
			),
			"Per seat site of an item that ends a run, that kind's own run site."
		),
		t
			.constItem({ visibilityModifier: 'pub', name: run.anyName, type: optionOf('SiteId'), value: maybeSite(run.any) })
			.$trivia.leading(t.lineComment.docOuter(" The run site every other kind's run takes."), '\n')
	]);
	const perKind = [
		documented(
			cells('SEAT_WRAPPERS', optionOf('SeatPath'), input.seatWrappers, seatPath),
			'Per kind id of a wrapper, the way its seat passes through to the node it holds.'
		),
		documented(
			cells('SEPARATOR_SITES', optionOf('SiteId'), input.separatorSites, siteId),
			"Per kind id of a list, the site its items' separator reads."
		),
		documented(
			cells('TOKEN_SEAMS', optionOf(inCore('layout_kinds', 'LayoutKinds')), input.tokenSeams, layoutKinds),
			'Per kind id of a token whose render writes no text, the seam it writes in its place.'
		)
	];

	const call = (callee: Item) => t.callExpression({ function: callee, arguments: t.arguments() });
	const method = (object: Item, name: string) => call(t.fieldExpression({ object, property: name }));
	const owned = (text: string) => method(str(text), 'to_string');
	const shorthand = (name: string) => t.shorthandFieldInitializer({ name });
	const startsWith = (text: string) =>
		t.callExpression({ function: t.fieldExpression({ object: 'text', property: 'starts_with' }), arguments: t.arguments(method(str(text), 'as_bytes')) });
	const opensDoc = ({ opens, unless }: DocOpening): Item =>
		unless.reduce<Item>((held, longer) => t.binaryExpression({ left: held, operator: kinds.AmpAmp, right: t.unaryExpression({ operator: kinds.Bang, argument: startsWith(longer) }) }), startsWith(opens));
	const [firstOpening, ...otherOpenings] = input.docComments;
	const docComment =
		firstOpening === undefined
			? []
			: [
					gap(
						t.functionItem({
							name: 'doc_comment',
							parameters: t.parameters(t.parametersElements(t.parameter({ name: 'text', type: sliceRef(kinds.U8Keyword) }))),
							returnType: kinds.BoolKeyword,
							body: t.block({
								trailingExpression: otherOpenings.reduce<Item>((left, opening) => t.binaryExpression({ left, operator: kinds.PipePipe, right: opensDoc(opening) }), opensDoc(firstOpening))
							})
						})
					)
				];

	const delimiterDefaults = method(
		t.callExpression({
			function: t.fieldExpression({ object: method('DELIMITER_SITES', 'iter'), property: 'map' }),
			arguments: t.arguments(
				t.closureExpression.expr({ parameters: 's', body: t.fieldExpression({ object: 's', property: num(3) }) })
			)
		}),
		'collect'
	);
	const defaults = [
		mustUse(),
		t.functionItem({
			visibilityModifier: 'pub',
			name: 'defaults',
			parameters: t.parameters(),
			returnType: 'ResolvedOptions',
			body: t.block({
				trailingExpression: t.structExpression({
					type: 'ResolvedOptions',
					body: t.fieldInitializerList(
						field(
							'spacing',
							t.callExpression({
								function: path('ResolvedOptions', 'default_spacing'),
								arguments: t.arguments('SITE_SPECS')
							})
						),
						field('delimiter', delimiterDefaults),
						field('edges', 'EDGE_SITES'),
						field('edge_rows', 'EDGE_ROWS'),
						field('kind_flags', 'KIND_FLAGS'),
						field('seat_wrappers', 'SEAT_WRAPPERS'),
						field('separator_sites', 'SEPARATOR_SITES'),
						field('token_seams', 'TOKEN_SEAMS'),
						field('sites', 'SITE_SPECS'),
						shorthand('allowed'),
						field('doc_comment', firstOpening === undefined ? 'None' : some('doc_comment')),
						field('line_may_end_after', method(str(input.lineMayEndAfter.join('')), 'as_bytes')),
						field('newline_outside', method(str(input.newlineOutside), 'as_bytes')),
						field('width', 'None'),
						field('newline', owned(input.newline)),
						input.indent === ''
							? t.baseFieldInitializer(call(path('ResolvedOptions', 'default')))
							: field('indent', owned(input.indent))
					)
				})
			})
		}),
		...lookup('delimiter_allowed', 'FlankId', 'Delimiter', 'DELIMITER_SITES', 2)
	];

	const addressNode = (node: AddressNodeInput): ReturnType<typeof struct> => {
		if (node.kind === 'branch')
			return struct(
				addressVariant('Branch'),
				field('key', str(node.key)),
				field('path', str(node.path)),
				field('children', slice(node.children.map(addressNode)))
			);
		return struct(
			addressVariant(node.kind),
			field('key', str(node.key)),
			field(
				'sites',
				slice(
					node.sites.map((site) =>
						struct(inOptions('SiteRef'), field('site', site.constName), field('path', str(site.path)))
					)
				)
			)
		);
	};
	const addresses = gap(table('ADDRESSES', inOptions('AddressNode'), slice(input.addresses.map(addressNode))));

	const tablesField = [
		shorthand('allowed'),
		shorthand('delimiter_allowed'),
		field('depth_sites', 'DEPTH_SITES'),
		field('indent', 'INDENT_KIND'),
		field('dedent', 'DEDENT_KIND'),
		field('indent_chars', str(input.indentChars)),
		field('newline_arms', slice(input.newlineArms.map(str))),
		field('width', bool(input.width))
	] as const;
	const sitesImpl = [
		gap(
			t.attributeItem(
				t.attribute.input({
					path: 'derive',
					arguments: t.delimTokenTree.paren(
						t.identifier('Debug'),
						kinds.Comma,
						t.identifier('Clone'),
						kinds.Comma,
						t.identifier('Copy'),
						kinds.Comma,
						t.identifier('Default'),
						kinds.Comma,
						t.identifier('PartialEq'),
						kinds.Comma,
						t.identifier('Eq')
					)
				})
			)
		),
		t.structItem.unit({ visibilityModifier: 'pub', name: 'Sites' }),
		gap(
			t.implItem.positiveClause({
				trait: inOptions('OptionSites'),
				type: 'Sites',
				body: [
					t.constItem({
						name: 'TABLES',
						type: inOptions('OptionTables'),
						value: struct(inOptions('OptionTables'), field('addresses', 'ADDRESSES'), ...tablesField)
					})
				]
			})
		),
		gap(
			t.typeItem({
				visibilityModifier: 'pub',
				name: 'Options',
				value: t.genericType({ type: inOptions('Options'), typeArguments: 'Sites' })
			})
		)
	];

	const testAttribute = () => gap(t.attributeItem(t.attribute({ path: 'test' })));
	const word = (name: string) => t.identifier(name);
	const tree = t.delimTokenTree.paren;
	const assertEq = (first: Token | ReturnType<typeof word>, ...rest: (Token | ReturnType<typeof word>)[]) =>
		t.expressionStatement.withSemi(t.macroInvocation({ callee: 'assert_eq', arguments: tree(first, ...rest) }));
	const testFn = (
		name: string,
		...statements: [
			ReturnType<typeof assertEq> | ReturnType<typeof letOf> | ReturnType<typeof perSite>,
			...(ReturnType<typeof assertEq> | ReturnType<typeof letOf> | ReturnType<typeof perSite>)[]
		]
	) => [testAttribute(), t.functionItem({ name, parameters: t.parameters(), body: t.block({ statements }) })];
	const refusal = (name: string, { json, error }: RefusalTestInput) =>
		testFn(
			name,
			assertEq(
				word('resolve'),
				tree(str(json)),
				kinds.Comma,
				word('Err'),
				tree(str(error), kinds.Dot, word('to_string'), tree())
			)
		);
	const letOf = (name: string, value: Item) => t.letDeclaration({ name, value });
	const perSite = (value: number) => {
		const spacingAt = (base: string) =>
			[word(base), kinds.Dot, word('spacing'), t.delimTokenTree.bracket(word('i')), kinds.Dot, word('arm')] as const;
		return t.forExpression({
			target: 'i',
			iterable: t.rangeExpression.bounded({
				start: num(0),
				operator: kinds.DotDot,
				end: method(t.fieldExpression({ object: 'table', property: 'spacing' }), 'len')
			}),
			body: t.block({
				statements: [
					assertEq(
						...spacingAt('table'),
						kinds.Comma,
						kinds.IfKeyword,
						word('named'),
						kinds.Dot,
						word('iter'),
						tree(),
						kinds.Dot,
						word('any'),
						tree(
							kinds.Pipe,
							word('site'),
							kinds.Pipe,
							word('site'),
							kinds.Dot,
							word('index'),
							tree(),
							kinds.EqEq,
							word('i')
						),
						t.delimTokenTree.brace(word('KindId'), tree(num(value))),
						word('else'),
						t.delimTokenTree.brace(...spacingAt('expected'))
					)
				]
			})
		});
	};

	const serde = t.qualifiedIdentifier({ name: 'serde_json' });
	const resolve = t.functionItem({
		name: 'resolve',
		parameters: t.parameters(t.parametersElements(t.parameter({ name: 'json', type: strRef() }))),
		returnType: t.genericType({ type: 'Result', typeArguments: ['ResolvedOptions', 'String'] }),
		body: t.block({
			statements: [
				t.letDeclaration({
					name: t.tupleStructPattern({
						type: t.qualifiedIdentifier({
							qualifier: t.qualifiedIdentifier({ qualifier: serde, name: 'Value' }),
							name: 'Object'
						}),
						arguments: [word('obj')]
					}),
					value: method(
						t.callExpression({
							function: t.qualifiedIdentifier({ qualifier: serde, name: 'from_str' }),
							arguments: t.arguments('json')
						}),
						'unwrap'
					),
					alternative: t.block({ trailingExpression: t.macroInvocation({ callee: 'unreachable', arguments: tree() }) })
				})
			],
			trailingExpression: t.callExpression({
				function: t.fieldExpression({
					object: t.tryExpression(
						t.callExpression({
							function: path('Options', 'read'),
							arguments: t.arguments(t.referenceExpression.bare({ argument: 'obj' }))
						})
					),
					property: 'resolve'
				}),
				arguments: t.arguments(t.referenceExpression.bare({ argument: call('defaults') }))
			})
		})
	});
	const { branch, differing, refused, unbalanced } = input.tests;
	const tests = t.modItem.inline({
		name: 'resolve_tests',
		body: [
			t.useDeclaration({ argument: t.useWildcard({ path: kinds.Super }) }),
			gap(resolve),
			...testFn(
				'no_options_leaves_the_defaults',
				assertEq(word('resolve'), tree(str('{}')), kinds.Comma, word('Ok'), tree(word('defaults'), tree()))
			),
			...testFn(
				'an_unknown_key_is_refused',
				assertEq(
					word('resolve'),
					tree(t.rawStringLiteral({ prefix: 'r', stringContent: '{"no_such_address":1}' })),
					kinds.Comma,
					word('Err'),
					tree(str('options: unknown key no_such_address'), kinds.Dot, word('to_string'), tree())
				)
			),
			...(branch === undefined ? [] : refusal('an_unknown_key_beneath_a_branch_names_the_branch', branch)),
			...(differing === undefined
				? []
				: testFn(
						'a_differing_admitted_value_changes_only_its_own_sites',
						letOf(
							'table',
							method(t.callExpression({ function: 'resolve', arguments: t.arguments(str(differing.json)) }), 'unwrap')
						),
						letOf('expected', call('defaults')),
						letOf('named', array(differing.consts)),
						perSite(differing.value),
						assertEq(
							word('table'),
							kinds.Dot,
							word('delimiter'),
							kinds.Comma,
							word('expected'),
							kinds.Dot,
							word('delimiter')
						),
						assertEq(word('table'), kinds.Dot, word('indent'), kinds.Comma, word('expected'), kinds.Dot, word('indent'))
					)),
			...(refused === undefined ? [] : refusal('a_value_the_site_does_not_admit_is_refused_with_its_path', refused)),
			...(unbalanced === undefined ? [] : refusal('an_unbalanced_indent_is_refused', unbalanced))
		]
	});
	const cfgTest = gap(t.attributeItem(t.attribute.input({ path: 'cfg', arguments: tree(word('test')) })));

	const root = t.sourceFile({
		statements: [
			...uses,
			gap(pubConst('SPACING_SITE_COUNT', 'usize', num(input.spacingSites.length))),
			pubConst('DELIMITER_SITE_COUNT', 'usize', num(input.delimiterSites.length)),
			...sites,
			...tables,
			...whitespace,
			...seats,
			...runs,
			...perKind,
			...docComment,
			...defaults,
			addresses,
			...sitesImpl,
			cfgTest,
			tests
		]
	});
	return { root, diagnostics: [] };
}
