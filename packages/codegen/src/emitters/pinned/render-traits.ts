import type * as Rust from '@sittir/rust';
import type {
	ChoiceFunctionInput,
	DelimiterTokenImplInput,
	EdgedImplInput,
	FromTriviaTextImplInput,
	ImplSubjectInput,
	KindOfImplInput,
	PrepareImplInput,
	RenderArmInput,
	RenderImplInput,
	RenderMatchInput,
	SeatTargetImplInput,
	SetFacetImplInput,
	TriviaSeamImplInput
} from '../inputs/render-module.ts';
import type { PinnedRustBuilders, PinnedRustKinds } from './engine.ts';
import { rustCodeOf, type RustItem, type RustType } from './rust-code.ts';

type Parameter = Rust.Parameter.Bound;

export const renderTraitsOf = (t: PinnedRustBuilders, kinds: PinnedRustKinds) => {
	const { path, str, num, inCore, inRoot, coreMember, ofTrait, layoutKinds, call, at, on, ref, mutRef, array, kindId, option, some, ok, done, tried, bind, block, mutable, shared, generic, held, types, parameter } = rustCodeOf(t, kinds);

	const self = kinds.Self;
	const wildcard = kinds.WildcardPattern;
	const closure = (parameters: string, body: RustItem) => t.closureExpression.expr({ parameters, body });

	const taking = (receiver: ReturnType<typeof t.selfParameter>, parameters: readonly Parameter[]) => {
		const [first, ...rest] = parameters;
		return first === undefined
			? t.parametersElementsReceiver({ content: receiver })
			: t.parametersElementsReceiver({ content: receiver, parametersElementsReceiverGroup: [t.parametersElements(first, ...rest)] });
	};
	type Body = ReturnType<typeof block> | RustItem;
	const bodyOf = (body: Body) => (typeof body === 'object' && body.$type === kinds.Block ? (body as ReturnType<typeof block>) : block([], body as RustItem));
	const reads = (name: string, parameters: readonly Parameter[], returnType: RustType, body: Body) =>
		t.methodDeclaration({ name, parameters: taking(t.selfParameter({ reference: true }), parameters), returnType, body: bodyOf(body) });
	const changes = (name: string, parameters: readonly Parameter[], returnType: RustType, body: Body) =>
		t.methodDeclaration({ name, parameters: taking(t.selfParameter({ reference: true, mutable: true }), parameters), returnType, body: bodyOf(body) });
	const associated = (name: string, [first, ...rest]: readonly [Parameter, ...Parameter[]], returnType: RustType, body: Body) =>
		t.methodDeclaration({ name, parameters: t.parametersElements(first, ...rest), returnType, body: bodyOf(body) });

	const typeOf = ({ type, view }: ImplSubjectInput) => (view === true ? held(type) : type);
	const impl = (module: string, trait: string, subject: ImplSubjectInput, ...body: readonly ReturnType<typeof reads>[]) =>
		t.implItem.positiveClause({ trait: inCore(module, trait), type: typeOf(subject), body: [...body] });

	const variantOf = (owner: string, variant: string, holds?: string | typeof wildcard) =>
		holds === undefined ? path(owner, variant) : t.tupleStructPattern({ type: path(owner, variant), arguments: [holds] });
	type RestPattern = Rust.StructPattern.Bound;
	const anyOf = ([first, second, ...rest]: readonly RestPattern[]) => (second === undefined ? first! : t.orPattern.list({ elements: t.orPatternElements(first!, second, ...rest) }));
	type Pattern = ReturnType<typeof variantOf> | ReturnType<typeof anyOf> | ReturnType<typeof num> | ReturnType<typeof t.negativeLiteral> | typeof wildcard;
	type Arm = { readonly pattern: Pattern } & ({ readonly body: RustItem } | { readonly block: ReturnType<typeof block> });
	const matched = (subject: RustItem, arms: readonly Arm[]) => {
		const last = arms.at(-1)!;
		return t.matchExpression({
			subject,
			body: [
				...arms.slice(0, -1).map((arm) => ('block' in arm ? t.matchArm.blockEnding({ pattern: arm.pattern, body: arm.block }) : t.matchArm.withComma({ pattern: arm.pattern, body: arm.body }))),
				'block' in last ? t.lastMatchArm({ pattern: last.pattern, body: last.block }) : t.lastMatchArm({ pattern: last.pattern, body: last.body, trailingComma: kinds.Comma })
			]
		});
	};

	const among = (ids: readonly number[]): RustItem => (ids.length === 0 ? kinds.FalseKeyword : on(on(array(ids.map(kindId)), 'iter'), 'any', closure('k', on('kinds', 'contains', 'k'))));
	const kindOf = (input: KindOfImplInput) => {
		const answer = (): RustItem => {
			switch (input.by) {
				case 'field':
					return on('kinds', 'contains', ref(at(self, 'kind')));
				case 'kindIds':
					return among(input.kindIds);
				case 'variants':
					return matched(
						self,
						input.arms.map(({ variant, holds, kindIds }) =>
							holds === true && kindIds === undefined
								? { pattern: variantOf('Self', variant, 'inner'), body: on('inner', 'kind_in', 'kinds') }
								: { pattern: variantOf('Self', variant, holds === true ? wildcard : undefined), body: among(kindIds ?? []) }
						)
					);
			}
		};
		return impl('view', 'KindOf', input, reads('kind_in', [parameter('kinds', shared(t.sliceType(types.kindId)))], kinds.BoolKeyword, answer()));
	};

	const writeText = (text: string) => on('w', 'text', str(text));
	const site = (name: string) => done(on('w', 'site_at', option(name)));
	const tightened = (write: RustItem) => block([done(on('w', 'seam', layoutKinds({ member: 'TIGHT' })))], write);
	const renderArm = (owner: string, holds: string, arm: RenderArmInput): Arm => {
		switch (arm.tag) {
			case 'held': {
				const write = on(arm.boxed === true ? on(holds, 'as_ref') : holds, 'render', 'w');
				return { pattern: variantOf(owner, arm.variant, holds), body: arm.tight === true ? tightened(write) : write };
			}
			case 'fixed': {
				const { variant, call: name, edgedKindId, tight, before, after } = arm;
				const pattern = variantOf(owner, variant, edgedKindId === undefined ? undefined : 'edges');
				const plain = edgedKindId === undefined ? call(name, 'w') : call(inCore('render', 'render_edged'), kindId(edgedKindId), 'edges', 'w', name);
				const write = tight === true ? tightened(plain) : plain;
				if (before === undefined && after === undefined) return { pattern, body: write };
				return {
					pattern,
					block: block([...(before === undefined ? [] : [site(before)]), bind('written', write), tried('written'), ...(after === undefined ? [] : [site(after)])], ok())
				};
			}
			case 'depth':
				return { pattern: variantOf(owner, arm.variant), block: block([done(on('w', 'layout_depth', integer(arm.delta)))], ok()) };
			case 'blank':
				return { pattern: variantOf(owner, arm.variant), body: ok() };
		}
	};
	const integer = (value: number) => (value < 0 ? t.unaryExpression({ operator: kinds.Dash, argument: num(-value) }) : num(value));
	const renderMatch = (subject: RustItem, { path: owner, held: holds, arms }: RenderMatchInput) => matched(subject, arms.map((arm) => renderArm(owner, holds, arm)));

	const sink = parameter('w', types.sink);
	const writes = (input: RenderImplInput): RustItem => {
		switch (input.by) {
			case 'variants':
				return renderMatch(self, input);
			case 'choice':
				return call(input.call, self, 'w');
			case 'literal':
				return call(input.call, 'w');
			case 'layout': {
				const { fields, call: name, kindId: own, role, verbatim, view } = input;
				const typed = call(name, self, 'w');
				const body = verbatim === undefined ? typed : matchedText(call(path(fields, verbatim), self), typed);
				const layout = view === true ? call(path(fields, 'layout'), self) : on(at(self, 'layout'), 'as_deref');
				const rendered = view === true ? coreMember('arena', 'RecordLayout', 'render') : path('NodeLayout', 'render');
				return call(rendered, layout, own === undefined ? 'None' : some(kindId(own)), coreMember('layout', 'TriviaRole', role), 'w', closure('w', body));
			}
			case 'texts': {
				if (input.arms.every(({ sites }) => sites === undefined)) {
					return on('w', 'text', matched(self, input.arms.map(({ variant, text }) => ({ pattern: variantOf('Self', variant), body: str(text) }))));
				}
				return matched(
					self,
					input.arms.map(({ variant, text, sites }): Arm => {
						const pattern = variantOf('Self', variant);
						return sites === undefined ? { pattern, body: writeText(text) } : { pattern, block: block([site(sites.before), tried(writeText(text)), site(sites.after)], ok()) };
					})
				);
			}
		}
	};
	const matchedText = (read: RustItem, typed: RustItem) =>
		t.matchExpression({
			subject: read,
			body: [
				t.matchArm.withComma({ pattern: t.tupleStructPattern({ type: 'Some', arguments: ['text'] }), body: on('w', 'text', 'text') }),
				t.lastMatchArm({ pattern: 'None', body: typed })
			]
		});
	const render = (input: RenderImplInput) => impl('render', 'Render', input, reads('render', [sink], types.renderResult, writes(input)));
	const choice = (input: ChoiceFunctionInput) =>
		t.functionItem({ name: input.name, parameters: t.parameters(t.parametersElements(parameter('t', shared(typeOf(input))), sink)), returnType: types.renderResult, body: block([], renderMatch('t', input)) });

	const context = parameter('ctx', types.context);
	const unread = parameter('_ctx', types.context);
	const edges = mutable(inCore('options', 'Edges'));
	const readCoordinate = [
		associated(
			'read_coordinate',
			[parameter('cursor', mutable(held(inCore('tree_sitter', 'TreeCursor')))), parameter('ctx', mutable(held(inCore('read', 'ReadCtx'))))],
			generic('Option', generic('Result', 'Self', inCore('read', 'ReadError'))),
			some(call(inCore('read', 'read_coordinate'), 'cursor', 'ctx'))
		),
		associated(
			'reads_record',
			[parameter('grammar', types.kindId), parameter('display', types.kindId)],
			kinds.BoolKeyword,
			on(call(ofTrait('Self', inCore('read', 'ReadNode'), 'router'), 'grammar', 'display'), 'is_some')
		)
	];
	const answers = {
		gapEdges: (body: Body) => changes('gap_edges', [], generic('Option', edges), body),
		snapshotEdge: (body: Body) => reads('snapshot_edge', [], generic('Option', inCore('prepare', 'SnapshotEdge')), body),
		sourceCoordinate: (body: Body) => reads('source_coordinate', [], generic('Option', shared(inCore('slot', 'NodeCoordinate'))), body)
	};
	const prepare = (input: PrepareImplInput) => {
		const { type } = input;
		const prepares = (ctx: Parameter, body: Body) => changes('prepare', [ctx], types.prepared, body);
		switch (input.by) {
			case 'nothing':
				return impl('prepare', 'Prepare', input, prepares(unread, ok()), ...readCoordinate);
			case 'function': {
				const ofLayout = (name: string) => call(coreMember('layout', 'Layout', name), ref(at(self, 'layout')));
				return impl(
					'prepare',
					'Prepare',
					input,
					prepares(context, call(input.call, self, mutRef(kinds.UnitExpression), 'ctx')),
					answers.gapEdges(some(on(at(self, 'layout'), 'edges_mut'))),
					answers.snapshotEdge(ofLayout('snapshot_edge')),
					answers.sourceCoordinate(ofLayout('source_coordinate')),
					...readCoordinate
				);
			}
			case 'variants': {
				const { arms, codecOnly } = input;
				const asked = (method: string, otherwise: () => RustItem, args: readonly string[] = [], edged?: true) =>
					matched(
						self,
						arms.map(({ variant, holds }): Arm => {
							if (holds === 'node') return { pattern: variantOf(type, variant, 't'), body: on('t', method, ...args) };
							if (holds === 'edges' && edged === true) return { pattern: variantOf(type, variant, 'edges'), body: some('edges') };
							return { pattern: variantOf(type, variant, holds === 'edges' ? wildcard : undefined), body: otherwise() };
						})
					);
				const none = () => 'None';
				return impl(
					'prepare',
					'Prepare',
					input,
					prepares(arms.some(({ holds }) => holds === 'node') ? context : unread, asked('prepare', ok, ['ctx'])),
					...(arms.every(({ holds }) => holds === undefined)
						? []
						: [answers.gapEdges(asked('gap_edges', none, [], true)), answers.snapshotEdge(asked('snapshot_edge', none)), answers.sourceCoordinate(asked('source_coordinate', none))]),
					...(codecOnly === true ? [] : readCoordinate)
				);
			}
		}
	};

	const siteId = inCore('types', 'SiteId');
	const seatOf = generic('Option', t.tupleType(edges, siteId));
	const table = parameter('table', shared(t.sliceType(generic('Option', siteId))));
	const seatSite = (id: number) => call(inCore('prepare', 'seat_site'), 'table', kindId(id));
	const seatTarget = (input: SeatTargetImplInput) => {
		const target = (reaches: boolean, body: Body) => impl('prepare', 'SeatTarget', input, changes('seat_target', [table, reaches ? context : unread], seatOf, body));
		if (input.by === 'variants') {
			const rest = input.rest.map((variant) => t.structPattern({ type: path('Self', variant), fields: [kinds.RemainingFieldPattern] }));
			return target(
				input.arms.some(({ edgedKindId }) => edgedKindId === undefined),
				matched(self, [
					...input.arms.map(
						({ variant, edgedKindId }): Arm =>
							edgedKindId === undefined
								? { pattern: variantOf('Self', variant, 't'), body: on('t', 'seat_target', 'table', 'ctx') }
								: { pattern: variantOf('Self', variant, 'edges'), body: on(seatSite(edgedKindId), 'map', closure('site', t.tupleExpression('edges', 'site'))) }
					),
					...(rest.length === 0 ? [] : [{ pattern: anyOf(rest), body: 'None' }])
				])
			);
		}
		const { kindId: own, through } = input;
		const found = (site: RustItem) =>
			t.ifExpression({
				condition: t.letCondition({ pattern: t.tupleStructPattern({ type: 'Some', arguments: ['site'] }), value: site }),
				consequence: block([done(t.returnExpression(some(t.tupleExpression(on(at(self, 'layout'), 'edges_mut'), 'site'))))])
			});
		const slot = (variant: string, holds: string) => t.tupleStructPattern({ type: 'Some', arguments: [t.tupleStructPattern({ type: t.qualifiedIdentifier({ qualifier: inRoot('SlotValue'), name: variant }), arguments: [holds] })] });
		const passed = ({ field, optional }: NonNullable<typeof through>) => {
			const content = at(self, field);
			return t.matchExpression({
				subject: optional === true ? on(content, 'as_mut') : some(mutRef(content)),
				body: [
					t.matchArm.withComma({ pattern: slot('Node', 'inner'), body: t.returnExpression(on('inner', 'seat_target', 'table', 'ctx')) }),
					t.matchArm.blockEnding({
						pattern: slot('Coord', 'coord'),
						body: block([found(call(inCore('prepare', 'coord_seat'), on(t.parenthesizedExpression(ref(t.unaryExpression({ operator: kinds.Star, argument: 'coord' }))), 'into'), 'table', 'ctx'))])
					}),
					t.lastMatchArm({ pattern: 'None', body: t.block() })
				]
			});
		};
		return target(through !== undefined, block([...(own === undefined ? [] : [found(seatSite(own))]), ...(through === undefined ? [] : [passed(through)])], 'None'));
	};

	const edged = (input: EdgedImplInput) => {
		const layout = at(self, 'layout');
		return impl(
			'options',
			'Edged',
			input,
			reads('kind_id', [], types.kindId, kindId(input.kindId)),
			reads('edges', [], shared(inCore('options', 'Edges')), on(layout, 'edges')),
			changes('edges_mut', [], edges, on(layout, 'edges_mut'))
		);
	};

	const text = generic('Option', held(inCore('utf8', 'Text')));
	const delimiterToken = (input: DelimiterTokenImplInput) => {
		const { fields, facet, content, gate, verbatim } = input;
		const read = (name: string) => call(path(fields, name), self);
		return impl(
			'delimiters',
			'DelimiterToken',
			input,
			reads('facet', [], text, read(facet)),
			...(content === undefined ? [] : [reads('content', [], text, read(content))]),
			reads('opaque', [], kinds.BoolKeyword, on(read(verbatim), 'is_some')),
			reads('read', [], kinds.BoolKeyword, call(coreMember('layout', 'BodyLayout', 'read'), read('layout'))),
			...(gate === undefined ? [] : [reads('gate', [], text, read(gate))])
		);
	};
	const setFacet = (input: SetFacetImplInput) =>
		impl('delimiters', 'SetFacet', input, t.methodDeclaration({ name: 'set_facet', parameters: taking(t.selfParameter({ reference: true, mutable: true }), [parameter('text', 'String')]), body: block([done(t.assignmentExpression({ left: at(self, input.facet), right: some('text') }))]) }));

	const triviaText = inCore('trivia', 'TriviaText');
	const fromTriviaText = ({ type, layouts }: FromTriviaTextImplInput) =>
		impl(
			'trivia',
			'FromTriviaText',
			{ type },
			associated('from_text', [parameter('text', triviaText)], 'Self', call(path(type, 'Text'), 'text')),
			associated(
				'from_layout',
				[parameter(layouts.length === 0 ? '_text' : 'text', triviaText)],
				generic('Option', 'Self'),
				block(
					layouts.map(({ kind, variant, holdsText }) =>
						t.ifExpression({
							condition: t.binaryExpression({ left: at('text', 'kind'), operator: kinds.EqEq, right: path('kind', kind) }),
							consequence: block([done(t.returnExpression(some(holdsText === true ? call(path(type, variant), 'text') : path(type, variant))))])
						})
					),
					'None'
				)
			)
		);
	const triviaSeam = ({ type, gaps, depths }: TriviaSeamImplInput) => {
		const signed = (value: number) => (value < 0 ? t.negativeLiteral(num(-value)) : num(value));
		return impl(
			'trivia',
			'TriviaSeam',
			{ type },
			reads('seam_gap', [], generic('Option', inCore('layout_kinds', 'LayoutKinds')), matched(self, [...gaps.map((gap): Arm => ({ pattern: variantOf(type, gap.variant), body: some(layoutKinds(gap.kinds)) })), { pattern: wildcard, body: 'None' }])),
			...(depths.length === 0
				? []
				: [
						reads('depth', [], kinds.I32Keyword, matched(self, [...depths.map(({ variant, delta }): Arm => ({ pattern: variantOf(type, variant), body: integer(delta) })), { pattern: wildcard, body: num(0) }])),
						associated(
							'depth_member',
							[parameter('delta', kinds.I32Keyword)],
							generic('Option', 'Self'),
							matched(on('delta', 'signum'), [...depths.map(({ variant, delta }): Arm => ({ pattern: signed(delta), body: some(path(type, variant)) })), { pattern: wildcard, body: 'None' }])
						)
					])
		);
	};

	return { kindOf, render, choice, prepare, seatTarget, edged, delimiterToken, setFacet, fromTriviaText, triviaSeam };
};
