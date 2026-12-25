import type { ContentKindInput, DelimiterSpecInput, PrepareFunctionInput } from '../inputs/render-module.ts';
import type { PinnedRustBuilders, PinnedRustKinds } from './engine.ts';
import { rustCodeOf, type RustItem, type RustStatement } from './rust-code.ts';

export const prepareFunctionOf = (t: PinnedRustBuilders, kinds: PinnedRustKinds) => {
	const { str, num, char, inCore, coreMember, call, at, on, ref, mutRef, array, kindId, option, some, ok, done, tried, bind, block, field, mutable, types, parameter } = rustCodeOf(t, kinds);

	const options = at('ctx', 'options');
	const part = (name: string) => at('parts', name);
	const layout = () => part('layout');
	const target = (trait: string, method: string, ...args: RustItem[]) => call(coreMember('prepare', trait, method), ...args);
	const slotLayout = (key: string) => target('LayoutTarget', 'slot', ref(layout()), 'overlay', str(key));
	const edgesOf = () => target('LayoutTarget', 'edges_mut', mutRef(layout()), 'overlay');
	const side = (name: 'Before' | 'After') => coreMember('options', 'Side', name);
	const set = (name: string, value: RustItem) => done(target('Setting', 'fill', mutRef(part(name)), 'overlay', value));
	const armAt = (site: string) => at(on(options, 'site_arm', option(site)), 'arm');

	const rootFlanks = ({ fields, before, after }: NonNullable<PrepareFunctionInput['rootFlanks']>): readonly RustStatement[] => {
		const allowed = (site: string | undefined) => (site === undefined ? ref(array([])) : call(option('allowed'), option(site)));
		const outermost = (end: 'first_item' | 'last_item', names: readonly string[], inner: RustItem, of: 'Before' | 'After') =>
			call(
				inCore('prepare', 'outermost'),
				on(on(on(array(names.map((name) => target('EdgeItems', end, ref(part(name)), 'overlay'))), 'into_iter'), 'flatten'), 'next'),
				inner,
				side(of)
			);
		return [
			bind('inner', target('LayoutTarget', 'inner_item', ref(layout()), 'overlay')),
			bind('first', outermost('first_item', fields, on('inner', 'clone'), 'Before')),
			bind('last', outermost('last_item', [...fields].reverse(), 'inner', 'After')),
			bind('stamped', target('LayoutTarget', 'flanks', ref(layout()), 'overlay')),
			bind('flanks', call(inCore('prepare', 'root_flanks'), 'first', 'last', 'stamped', allowed(before), allowed(after), ref(option('WHITESPACE')), 'ctx')),
			done(call(inCore('prepare', 'fill_edges'), edgesOf(), 'flanks'))
		];
	};

	const edges = ({ kindId: id, before, after }: NonNullable<PrepareFunctionInput['edges']>): RustStatement => {
		const arm = (name: string | undefined, of: 'Before' | 'After') =>
			name === undefined ? 'None' : target('ArmOf', 'arm_among', ref(part(name)), 'overlay', 'ctx', on(options, 'edge_arm_sites', kindId(id), side(of)));
		const arms = t.tupleExpression(arm(before, 'Before'), arm(after, 'After'));
		const fill = (held: RustItem) => done(call(inCore('prepare', 'prepare_edges'), edgesOf(), kindId(id), held, 'ctx'));
		return before === undefined && after === undefined ? fill(arms) : block([bind('arms', arms), fill('arms')]);
	};

	const delimiterSpec = (spec: DelimiterSpecInput) => {
		const slice = (items: readonly RustItem[]) => ref(array(items));
		const optional = (value: RustItem | undefined) => (value === undefined ? 'None' : some(value));
		const character = (text: string | undefined) => optional(text === undefined ? undefined : char(text));
		const content = ({ kind, kindId: id }: ContentKindInput) => t.structExpression({ type: inCore('delimiters', 'ContentKind'), body: t.fieldInitializerList(field('kind', kindId(id)), field('name', str(kind))) });
		return t.structExpression({
			type: inCore('delimiters', 'DelimiterSpec'),
			body: t.fieldInitializerList(
				field('kind', str(spec.kind)),
				field(
					'arms',
					slice(
						spec.arms.map(({ text, singleLine }) =>
							t.structExpression({ type: inCore('delimiters', 'DelimiterArm'), body: t.fieldInitializerList(field('text', str(text)), field('single_line', singleLine ? kinds.TrueKeyword : kinds.FalseKeyword)) })
						)
					)
				),
				field('run', character(spec.run)),
				field('max_run', optional(spec.maxRun === undefined ? undefined : num(spec.maxRun))),
				field('close_lead', str(spec.closeLead)),
				field('escape', character(spec.escape)),
				field('id', kindId(spec.kindId)),
				field('free_text', slice(spec.freeText.map(content))),
				field('excluded', slice(spec.excluded.map(([low, high]) => t.tupleExpression(num(low), num(high))))),
				field('opened', slice(spec.opened.map(content))),
				field('gate', optional(spec.gate === undefined ? undefined : slice(spec.gate.map(str)))),
				field('whitespace', ref(option('WHITESPACE')))
			)
		});
	};
	const delimiters = ({ open, close, contents, spec }: NonNullable<PrepareFunctionInput['delimiters']>): RustStatement =>
		tried(
			call(
				inCore('delimiters', 'fill'),
				mutRef(part(open)),
				mutRef(part(close)),
				'overlay',
				ref(delimiterSpec(spec)),
				'ctx',
				t.closureExpression.expr({
					parameters: t.closureParameters(parameter('overlay', t.referenceType({ type: overlayType })), parameter('w', types.sink)),
					body: block(contents.map((name) => tried(target('RenderSlot', 'render_slot', ref(part(name)), 'overlay', 'ctx', 'w'))), ok())
				})
			)
		);
	const overlayType = t.qualifiedIdentifier({ qualifier: 'N', name: 'Overlay' });

	const gap = ({ field: name, key }: PrepareFunctionInput['gaps'][number]): RustStatement =>
		block([bind('slot', slotLayout(key)), done(target('SlotTarget', 'fill_gaps', mutRef(part(name)), 'overlay', on('slot', 'as_deref')))]);
	const seat = ({ field: name, table, runs }: PrepareFunctionInput['seats'][number]): readonly RustStatement[] => [
		...(runs === undefined ? [] : [done(target('SeatSlot', 'fill_runs', mutRef(part(name)), 'overlay', option(table), option(runs.table), option(runs.any), 'ctx'))]),
		done(target('SeatSlot', 'fill_seats', mutRef(part(name)), 'overlay', option(table), 'ctx'))
	];
	const delimiter = ({ site, sourceKindId }: NonNullable<PrepareFunctionInput['delimiter']>): readonly RustStatement[] => {
		const fallback = on(options, 'delimiter_at', option(site));
		const value = sourceKindId === undefined ? fallback : call(inCore('prepare', 'source_trailing_delimiter'), on(target('LayoutTarget', 'sides', ref(layout()), 'overlay'), 'as_ref'), kindId(sourceKindId), fallback, 'ctx');
		return [bind('delimiter', value), set('delimiter', 'delimiter')];
	};
	const separator = ({ type, key, site }: NonNullable<PrepareFunctionInput['separator']>): readonly RustStatement[] => [
		t.ifExpression({
			condition: t.letCondition({
				pattern: t.tupleStructPattern({ type: 'Some', arguments: ['kind'] }),
				value: on(on(slotLayout(key), 'and_then', t.closureExpression.expr({ parameters: 'slot', body: at('slot', 'separator') })), 'and_then', t.qualifiedIdentifier({ qualifier: type, name: 'separator_kind_of' }))
			}),
			consequence: block([set('separator_kind', 'kind')])
		}),
		set('separator_kind', armAt(site))
	];

	return (input: PrepareFunctionInput) =>
		t.functionItem({
			name: input.name,
			typeParameters: t.typeParameters(t.typeParameter({ name: 'N', bounds: t.traitBounds(input.parts, t.removedTraitBound('Sized')) })),
			parameters: t.parameters(t.parametersElements(parameter('node', mutable('N')), parameter('overlay', mutable(overlayType)), parameter('ctx', types.context))),
			returnType: types.prepared,
			body: block(
				[
					t.letDeclaration({ mutable: true, name: 'parts', value: on('node', 'prepare_parts') }),
					tried(target('LayoutTarget', 'prepare', mutRef(layout()), 'overlay', 'ctx')),
					...(input.rootFlanks === undefined ? [] : rootFlanks(input.rootFlanks)),
					...(input.edges === undefined ? [] : [edges(input.edges)]),
					...input.gaps.map(gap),
					...input.seats.flatMap(seat),
					...(input.delimiter === undefined ? [] : delimiter(input.delimiter)),
					...(input.separator === undefined ? [] : separator(input.separator)),
					...input.units.map(({ field: name, site }) => done(target('UnitSlot', 'fill_unit', mutRef(part(name)), 'overlay', armAt(site)))),
					...input.slots.map((name) => tried(target('SlotTarget', 'prepare', mutRef(part(name)), 'overlay', 'ctx'))),
					...(input.delimiters === undefined ? [] : [delimiters(input.delimiters)])
				],
				ok()
			)
		});
};
