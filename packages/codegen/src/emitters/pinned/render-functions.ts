import { Delimiter } from '@sittir/model/delimiter';
import type * as Rust from '@sittir/rust';
import type {
	FixedLiteralFunctionInput,
	JoinArmMember,
	LeafFunctionInput,
	RenderFunctionInput,
	RenderListInput,
	RenderStatementInput,
	RenderTestInput,
	RenderViewInput,
	SeparatorSpacingInput
} from '../inputs/render-module.ts';
import type { PinnedRustBuilders, PinnedRustKinds } from './engine.ts';
import { rustKit } from './rust-code.ts';

type Item = string | Rust.Expression.Bound;
type Statement = Rust.Statement.Bound | Rust.IfExpression.Bound | Rust.ForExpression.Bound;
type Arm = Extract<RenderStatementInput, { readonly tag: 'if' }>['arms'][number];

export const renderFunctionsOf = (t: PinnedRustBuilders, kinds: PinnedRustKinds) => {
	const { path, num, str, inCore, coreMember, layoutKinds } = rustKit(t);

	type Called = string | ReturnType<typeof path> | ReturnType<typeof inCore> | ReturnType<typeof coreMember> | Rust.GenericFunction.Bound | Rust.FieldExpression.Bound;
	const call = (called: Called, ...[first, ...rest]: readonly Item[]) =>
		t.callExpression({ function: called, arguments: first === undefined ? t.arguments() : t.arguments(first, ...rest) });
	const on = (object: Item, method: string, ...args: Item[]) => call(t.fieldExpression({ object, property: method }), ...args);
	const read = (name: string) => on('node', name);
	const layout = () => read('layout');
	const inLayout = (name: string) => coreMember('layout', 'BodyLayout', name);
	const ofItems = (name: string) => coreMember('view', 'SlotItems', name);
	const kindId = (id: number) => call(inCore('types', 'KindId'), num(id));
	const option = (name: string) => path('options', name);
	const some = (value: Item) => call('Some', value);
	const maybeOption = (name: string | undefined) => (name === undefined ? 'None' : some(option(name)));
	const joinArm = (arm: JoinArmMember) => coreMember('render', 'JoinArm', arm);
	const ref = (argument: Item) => t.referenceExpression.bare({ argument });
	const kindSlice = (ids: readonly number[]) => {
		const [first, ...rest] = ids.map(kindId);
		return ref(first === undefined ? t.arrayExpression.list() : t.arrayExpression.list(first, ...rest));
	};
	const sinkRead = () => ref(t.unaryExpression({ operator: kinds.Star, argument: 'w' }));
	const ok = () => call('Ok', kinds.UnitExpression);

	const done = (expression: Item) => t.expressionStatement.withSemi(expression);
	const tried = (expression: Item) => done(t.tryExpression(expression));
	const sink = (method: string, ...args: Item[]) => on('w', method, ...args);
	const bind = (name: string, value: Item) => t.letDeclaration({ name, value });
	const field = (name: string, value: Item) => t.fieldInitializer({ name, value });
	const either = (condition: Item, held: Item, otherwise: Item) =>
		t.ifExpression({ condition, consequence: t.block({ trailingExpression: held }), alternative: t.block({ trailingExpression: otherwise }) });
	const joined = (operator: typeof kinds.PipePipe | typeof kinds.AmpAmp, first: Item, ...rest: readonly Item[]) => rest.reduce<Item>((left, right) => t.binaryExpression({ left, operator, right }), first);

	const testOf = (test: RenderTestInput): Item => {
		if (test.tag === 'kindIn') return on(test.field, 'kind_in', sinkRead(), kindSlice(test.kindIds));
		const [first, ...rest] = [...test.fields.map((name) => on(name, 'is_present')), ...(test.inner === true ? [call(inLayout('has_inner'), layout())] : [])];
		return joined(kinds.PipePipe, first!, ...rest);
	};

	const writeSlot = (value: Item) => tried(call(coreMember('view', 'Slot', 'write_slot'), ref(value), str(''), str(''), 'w'));

	const branch = ([arm, ...rest]: readonly Arm[], fallback: readonly RenderStatementInput[] | undefined): Rust.IfExpression.Bound => {
		const alternative = rest.length > 0 ? branch(rest, fallback) : fallback === undefined ? undefined : t.block({ statements: statementsOf(fallback) });
		return t.ifExpression({ condition: testOf(arm!.when), consequence: t.block({ statements: statementsOf(arm!.body) }), ...(alternative === undefined ? {} : { alternative }) });
	};

	const statementOf = (statement: RenderStatementInput): readonly Statement[] => {
		switch (statement.tag) {
			case 'text':
				return [tried(sink('text', str(statement.text)))];
			case 'joinArm':
				return [done(sink('join_arm', joinArm(statement.arm)))];
			case 'seam':
				return [done(sink(statement.lexeme === true ? 'lexeme_seam' : 'seam', layoutKinds(statement.kinds)))];
			case 'site':
				return [done(sink('site_at', option(statement.site)))];
			case 'edge': {
				const { kindId: id, side, flank } = statement;
				const at = [kindId(id), coreMember('options', 'Side', side === 'before' ? 'Before' : 'After'), t.fieldExpression({ object: call(inLayout('edges'), layout()), property: side })];
				return [done(flank === undefined ? sink('edge', ...at) : sink('root_edge', ...at, flank ? kinds.TrueKeyword : kinds.FalseKeyword))];
			}
			case 'indent':
				return [done(sink('indent'))];
			case 'dedent':
				return [done(sink('dedent', layoutKinds(statement.kinds)))];
			case 'innerGap':
				return [tried(call(inLayout('render_inner'), layout(), 'w'))];
			case 'slot': {
				const render = on(statement.field, 'render', 'w');
				return [
					tried(
						statement.unit === undefined
							? render
							: call(inLayout('render_unit'), layout(), str(statement.unit), call(inCore('types', 'ItemIndex'), num(0)), 'w', t.closureExpression.expr({ parameters: 'w', body: render }))
					)
				];
			}
			case 'write':
				return [writeSlot(read(statement.read))];
			case 'writeItems': {
				const items = statement.read;
				const item = t.letCondition({ pattern: t.tupleStructPattern({ type: 'Some', arguments: ['item'] }), value: call(ofItems('item'), ref(items), 'index') });
				return [
					bind(items, read(items)),
					t.forExpression({
						target: 'index',
						iterable: t.rangeExpression.bounded({ start: num(0), operator: kinds.DotDot, end: call(ofItems('count'), ref(items)) }),
						body: t.block({ statements: [t.ifExpression({ condition: item, consequence: t.block({ statements: [writeSlot('item')] }) })] })
					})
				];
			}
			case 'if':
				return [branch(statement.arms, statement.fallback)];
			case 'repeat':
				return [
					t.forExpression({
						target: kinds.WildcardPattern,
						iterable: t.rangeExpression.bounded({ start: num(0), operator: kinds.DotDot, end: statement.count }),
						body: t.block({ statements: statementsOf(statement.body) })
					})
				];
		}
	};
	const statementsOf = (body: readonly RenderStatementInput[]): Statement[] => body.flatMap(statementOf);

	const delimiter = () => read('delimiter');
	const spacing = ({ stamped, site }: SeparatorSpacingInput) =>
		t.structExpression({ type: 'SeparatorSpacing', body: t.fieldInitializerList(field('stamped', stamped === undefined ? 'None' : read(stamped)), field('site', maybeOption(site))) });
	const listView = (name: string, list: RenderListInput) => {
		const { items, candidates } = list;
		const held = () => (items === undefined ? 'NO_ITEMS' : read(items.read));
		const single = () => t.binaryExpression({ left: call(ofItems('count'), ref(held())), operator: kinds.EqEq, right: num(1) });
		const leading = (member: string) => coreMember('view', 'Leading', member);
		const trailing = (member: string) => coreMember('view', 'Trailing', member);
		const written = () => leading(list.leading.opensItems === true ? 'OpensItems' : 'Written');
		const leads = { optional: () => on(written(), 'if_asked', delimiter()), mandatory: written, none: () => leading('No') }[list.leading.mode]();
		const trails = { optional: () => call(trailing('of'), delimiter()), mandatory: () => trailing('Always'), none: () => trailing('No') }[list.trailing.mode]();
		const { singleElement } = list.trailing;
		const closes = () => {
			if (singleElement === undefined || singleElement.exceptKindIds.length === 0) return single();
			const item = call(ofItems('item'), ref(held()), num(0));
			const excepted = call(coreMember('view', 'KindTest', 'kind_in'), ref(item), sinkRead(), kindSlice(singleElement.exceptKindIds));
			return joined(kinds.AmpAmp, single(), t.unaryExpression({ operator: kinds.Bang, argument: excepted }));
		};
		const separator = () => str(list.separator);
		const picked = `${name}_separator`;
		return [
			...(candidates === undefined
				? []
				: [
						t.letDeclaration({
							name: picked,
							type: t.functionType.fnForm({ parameters: t.parametersElements('KindId'), returnType: t.referenceType({ lifetime: t.lifetime('static'), type: kinds.StrKeyword }) }),
							value: t.closureExpression.expr({
								parameters: 'kind',
								body: t.matchExpression({
									subject: 'kind',
									body: [
										...candidates.map(({ kindId: id, text }) => t.matchArm.withComma({ pattern: t.tupleStructPattern({ type: 'KindId', arguments: [num(id)] }), body: str(text) })),
										t.lastMatchArm({ pattern: kinds.WildcardPattern, body: separator() })
									]
								})
							})
						})
					]),
			bind(
				name,
				t.structExpression({
					type: 'ListView',
					body: t.fieldInitializerList(
						{ delimiter: Delimiter.Trailing },
						field('items', held()),
						field('template', str(list.template)),
						field('token', candidates === undefined ? separator() : on(read('separator_kind'), 'map_or', separator(), picked)),
						field('before', spacing(list.before)),
						field('after', spacing(list.after)),
						field('leading', list.leading.opensItems === true ? either(single(), leading('OpensItems'), leads) : leads),
						field('trailing', singleElement === undefined ? trails : either(closes(), trailing('Always'), trails)),
						field('head', maybeOption(list.head)),
						field('tail', maybeOption(list.tail)),
						field('units', items === undefined ? 'None' : call(inLayout('list_units'), layout(), str(items.units))),
						field('join', joinArm(list.join))
					)
				})
			)
		];
	};

	const view = (value: Item, template: string) => call(path('View', 'new'), value, str(template));
	const viewOf = (input: RenderViewInput): readonly Statement[] => {
		const name = input.field;
		switch (input.tag) {
			case 'empty':
				return [bind(name, str(''))];
			case 'read':
				return [bind(name, read(input.read))];
			case 'template':
				return [bind(name, view(input.read === undefined ? t.genericFunction({ function: 'None', typeArguments: t.referenceType({ type: kinds.StrKeyword }) }) : read(input.read), input.template))];
			case 'presence': {
				const variant = path(input.type, input.variant);
				const written = input.edged === true ? call(variant, call(coreMember('options', 'Edges', 'default'))) : variant;
				return [bind(name, view(call(coreMember('view', 'Presence', 'new'), read(input.read), written), input.template))];
			}
			case 'list':
				return listView(name, input);
		}
	};

	const parameter = (name: string, type: string) => t.parameter({ name, type: t.referenceType({ type }) });
	const written = (name: string, from: { readonly parameter: ReturnType<typeof parameter>; readonly fields?: string } | undefined, statements: readonly Statement[], trailingExpression: Item) => {
		const sinkParameter = t.parameter({ name: 'w', type: t.referenceType({ exclusive: true, type: t.dynamicType(inCore('render', 'RenderSink')) }) });
		return t.functionItem({
			name,
			...(from?.fields === undefined ? {} : { typeParameters: t.typeParameters(t.typeParameter({ name: 'N', bounds: t.traitBounds(from.fields, t.removedTraitBound('Sized')) })) }),
			parameters: t.parameters(from === undefined ? t.parametersElements(sinkParameter) : t.parametersElements(from.parameter, sinkParameter)),
			returnType: inCore('render', 'RenderResult'),
			body: t.block({ statements, trailingExpression })
		});
	};

	const render = ({ name, fields, views, body }: RenderFunctionInput) => written(name, { parameter: parameter('node', 'N'), fields }, [...views.flatMap(viewOf), ...statementsOf(body)], ok());

	const leaf = (input: LeafFunctionInput) =>
		written(
			input.name,
			input.writes === 'text' ? { parameter: parameter('t', 'N'), fields: input.fields } : { parameter: parameter('t', input.type) },
			input.kindId === undefined ? [] : [done(sink('leaf_kind', kindId(input.kindId)))],
			input.writes === 'text' ? sink('text', on('t', 'text')) : on('t', 'render', 'w')
		);

	const literal = (body: readonly RenderStatementInput[]) => {
		const last = body.at(-1);
		if (last?.tag !== 'text') {
			const result = t.genericFunction({ function: 'Ok', typeArguments: [kinds.UnitType, inCore('render', 'RenderError')] });
			return t.block({ statements: statementsOf(body), trailingExpression: call(result, kinds.UnitExpression) });
		}
		const text = sink('text', str(last.text));
		return body.length === 1 ? text : t.block({ statements: statementsOf(body.slice(0, -1)), trailingExpression: text });
	};
	const fixed = ({ name, own, role, body }: FixedLiteralFunctionInput) =>
		written(
			name,
			undefined,
			own?.depth === true
				? [t.ifExpression({ condition: sink('standalone_depth', kindId(own.kindId)), consequence: t.block({ statements: [done(t.returnExpression(ok()))] }) })]
				: [],
			call(
				path('NodeLayout', 'render'),
				'None',
				own === undefined ? 'None' : some(kindId(own.kindId)),
				coreMember('layout', 'TriviaRole', role),
				'w',
				t.closureExpression.expr({ parameters: 'w', body: literal(body) })
			)
		);

	return { render, leaf, fixed };
};
