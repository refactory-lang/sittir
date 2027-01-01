import { Delimiter } from '@semmetree/model/delimiter';
import type * as Rust from '@semmetree/rust';
import type {
	FixedLiteralFunctionInput,
	JoinArmInput,
	LeafFunctionInput,
	RenderFunctionInput,
	RenderListInput,
	RenderStatementInput,
	RenderTestInput,
	RenderViewInput,
	SeparatorSpacingInput
} from '../inputs/render-module.ts';
import type { PinnedRustBuilders, PinnedRustKinds } from './engine.ts';
import { rustCodeOf, type RustItem as Item, type RustStatement as Statement } from './rust-code.ts';

type Arm = Extract<RenderStatementInput, { readonly tag: 'if' }>['arms'][number];

export const renderFunctionsOf = (t: PinnedRustBuilders, kinds: PinnedRustKinds) => {
	const { path, num, str, inCore, coreMember, layoutKinds, call, on, ref, array, kindId, option, some, ok, done, tried, bind, block, field, shared, types, parameter } = rustCodeOf(t, kinds);

	const read = (name: string) => on('node', name);
	const layout = () => read('layout');
	const inLayout = (name: string) => coreMember('layout', 'BodyLayout', name);
	const ofItems = (name: string) => coreMember('view', 'SlotItems', name);
	const maybeOption = (name: string | undefined) => (name === undefined ? 'None' : some(option(name)));
	const joinArm = ({ arm, ends }: JoinArmInput) => (ends === undefined ? coreMember('render', 'JoinArm', arm) : on(coreMember('render', 'JoinArm', arm), 'ending', str(ends)));
	const kindSlice = (ids: readonly number[]) => ref(array(ids.map(kindId)));
	const sinkRead = () => ref(t.unaryExpression({ operator: kinds.Star, argument: 'w' }));

	const sink = (method: string, ...args: Item[]) => on('w', method, ...args);
	const either = (condition: Item, held: Item, otherwise: Item) =>
		t.ifExpression({ condition, consequence: block([], held), alternative: block([], otherwise) });
	const joined = (operator: typeof kinds.PipePipe | typeof kinds.AmpAmp, first: Item, ...rest: readonly Item[]) => rest.reduce<Item>((left, right) => t.binaryExpression({ left, operator, right }), first);

	const testOf = (test: RenderTestInput): Item => {
		if (test.tag === 'kindIn') return on(test.field, 'kind_in', sinkRead(), kindSlice(test.kindIds));
		const [first, ...rest] = [...test.fields.map((name) => on(name, 'is_present')), ...(test.inner === true ? [call(inLayout('has_inner'), layout())] : [])];
		return joined(kinds.PipePipe, first!, ...rest);
	};

	const writeSlot = (value: Item) => tried(call(coreMember('view', 'Slot', 'write_slot'), ref(value), str(''), str(''), 'w'));

	const branch = ([arm, ...rest]: readonly Arm[], fallback: readonly RenderStatementInput[] | undefined): Rust.IfExpression.Bound => {
		const alternative = rest.length > 0 ? branch(rest, fallback) : fallback === undefined ? undefined : block(statementsOf(fallback));
		return t.ifExpression({ condition: testOf(arm!.when), consequence: block(statementsOf(arm!.body)), ...(alternative === undefined ? {} : { alternative }) });
	};

	const statementOf = (statement: RenderStatementInput): readonly Statement[] => {
		switch (statement.tag) {
			case 'text':
				return [tried(sink('text', str(statement.text)))];
			case 'joinArm':
				return [done(sink('join_arm', joinArm(statement)))];
			case 'joinsNext':
				return [done(sink('joins_next'))];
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
						body: block([t.ifExpression({ condition: item, consequence: block([writeSlot('item')]) })])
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
						body: block(statementsOf(statement.body))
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
		const held = () => (items === undefined ? inCore('view', 'NO_ITEMS') : read(items.read));
		const single = () => t.binaryExpression({ left: call(ofItems('count'), ref(held())), operator: kinds.EqEq, right: num(1) });
		const leading = (member: string) => coreMember('view', 'Leading', member);
		const trailing = (member: string) => coreMember('view', 'Trailing', member);
		const written = () => leading(list.leading.opensItems === true ? 'OpensItems' : 'Written');
		const leads = { optional: () => on(written(), 'if_asked', delimiter()), mandatory: written, none: () => leading('No') }[list.leading.mode]();
		const trails = { optional: () => call(trailing('of'), delimiter()), mandatory: () => trailing('Always'), none: () => trailing('No') }[list.trailing.mode]();
		const { singleElement, exceptLastKindIds } = list.trailing;
		const itemIs = (index: Item, kindIds: readonly number[]) => call(coreMember('view', 'KindTest', 'kind_in'), ref(call(ofItems('item'), ref(held()), index)), sinkRead(), kindSlice(kindIds));
		const closes = () => {
			if (singleElement === undefined || singleElement.exceptKindIds.length === 0) return single();
			return joined(kinds.AmpAmp, single(), t.unaryExpression({ operator: kinds.Bang, argument: itemIs(num(0), singleElement.exceptKindIds) }));
		};
		const lastIndex = () => on(call(ofItems('count'), ref(held())), 'wrapping_sub', num(1));
		const follows = exceptLastKindIds === undefined ? trails : either(itemIs(lastIndex(), exceptLastKindIds), trailing('No'), trails);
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
						field('trailing', singleElement === undefined ? follows : either(closes(), trailing('Always'), follows)),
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

	const written = (name: string, from: { readonly parameter: ReturnType<typeof parameter>; readonly fields: string } | undefined, statements: readonly Statement[], trailingExpression: Item) => {
		const sinkParameter = parameter('w', types.sink);
		return t.functionItem({
			name,
			...(from === undefined ? {} : { typeParameters: t.typeParameters(t.typeParameter({ name: 'N', bounds: t.traitBounds(from.fields, t.removedTraitBound('Sized')) })) }),
			parameters: t.parameters(from === undefined ? t.parametersElements(sinkParameter) : t.parametersElements(from.parameter, sinkParameter)),
			returnType: types.renderResult,
			body: block(statements, trailingExpression)
		});
	};

	const render = ({ name, fields, views, body }: RenderFunctionInput) => written(name, { parameter: parameter('node', shared('N')), fields }, [...views.flatMap(viewOf), ...statementsOf(body)], ok());

	const leaf = ({ name, fields, kindId: own, joinsNext }: LeafFunctionInput) => {
		const text = sink('text', on('t', 'text'));
		const kind = own === undefined ? [] : [done(sink('leaf_kind', kindId(own)))];
		const from = { parameter: parameter('t', shared('N')), fields };
		return joinsNext === true ? written(name, from, [...kind, tried(text), done(sink('joins_next'))], ok()) : written(name, from, kind, text);
	};

	const literal = (body: readonly RenderStatementInput[]) => {
		const last = body.at(-1);
		if (last?.tag !== 'text') {
			const result = t.genericFunction({ function: 'Ok', typeArguments: [kinds.UnitType, types.renderError] });
			return block(statementsOf(body), call(result, kinds.UnitExpression));
		}
		const text = sink('text', str(last.text));
		return body.length === 1 ? text : block(statementsOf(body.slice(0, -1)), text);
	};
	const fixed = ({ name, own, role, body }: FixedLiteralFunctionInput) =>
		written(
			name,
			undefined,
			own?.depth === true
				? [t.ifExpression({ condition: sink('standalone_depth', kindId(own.kindId)), consequence: block([done(t.returnExpression(ok()))]) })]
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
