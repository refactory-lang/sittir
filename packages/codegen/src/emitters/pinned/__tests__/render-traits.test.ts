import { beforeAll, describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import type { NodeRsItem, PrepareFunctionInput } from '../../inputs/render-module.ts';
import { emitThroughPin } from './support.ts';

const entries = { node: 'AnyNode', view: 'AnyNodeRecord', trivia: 'TriviaNode' };

const bare: PrepareFunctionInput = { name: 'prepare_bare', parts: 'BarePrepare', gaps: [], seats: [], units: [], slots: [] };

const full: PrepareFunctionInput = {
	name: 'prepare_full',
	parts: 'FullPrepare',
	rootFlanks: { fields: ['a', 'b'], after: 'SITE_AFTER' },
	edges: { kindId: 9, after: 'b' },
	gaps: [{ field: 'items', key: '_items' }],
	seats: [
		{ field: 'items', table: 'ITEMS_SEATS', runs: { table: 'ITEMS_RUNS', any: 'ITEMS_ANY' } },
		{ field: 'rest', table: 'REST_SEATS' }
	],
	delimiter: { site: 'SITE_DELIMITER', sourceKindId: 9 },
	separator: { type: 'FullNode', key: '_items', site: 'SITE_SEPARATOR' },
	units: [{ field: 'mark', site: 'SITE_MARK' }],
	slots: ['items'],
	delimiters: {
		open: 'start',
		close: 'end',
		contents: ['content'],
		spec: {
			kind: 'raw',
			kindId: 9,
			arms: [{ text: '"', singleLine: true }],
			run: '#',
			maxRun: 255,
			closeLead: '"',
			escape: '\\',
			freeText: [{ kind: 'text', kindId: 4 }],
			excluded: [[10, 13]],
			opened: [],
			gate: ['f']
		}
	}
};

const items: readonly NodeRsItem[] = [
	{ kind: 'kindOf', type: 'FieldNode', by: 'field' },
	{ kind: 'kindOf', type: 'OwnNode', by: 'kindIds', kindIds: [3] },
	{ kind: 'kindOf', type: 'NoneNode', by: 'kindIds', kindIds: [] },
	{ kind: 'kindOf', type: 'ManyNode', by: 'variants', arms: [{ variant: 'A', holds: true }, { variant: 'B', kindIds: [1, 2] }, { variant: 'C' }, { variant: 'Verbatim', holds: true, kindIds: [5] }] },
	{ kind: 'renderImpl', type: 'ChoiceNode', by: 'choice', call: 'render_choice' },
	{ kind: 'renderImpl', type: 'UnitNode', by: 'literal', call: 'render_unit' },
	{ kind: 'renderImpl', type: 'WordNode', by: 'layout', fields: 'WordFields', call: 'render_word', kindId: 7, role: 'Owner' },
	{ kind: 'renderImpl', type: 'TextsNode', by: 'texts', arms: [{ variant: 'Plus', text: '+' }, { variant: 'Minus', text: '-' }] },
	{ kind: 'renderImpl', type: 'SpacedNode', by: 'texts', arms: [{ variant: 'Plus', text: '+', sites: { before: 'SITE_B', after: 'SITE_A' } }, { variant: 'Minus', text: '-' }] },
	{
		kind: 'renderImpl',
		type: 'SlotNode',
		by: 'variants',
		path: 'SlotNode',
		held: 'inner',
		arms: [
			{ tag: 'held', variant: 'A' },
			{ tag: 'held', variant: 'B', boxed: true, tight: true },
			{ tag: 'fixed', variant: 'C', call: 'render_c' },
			{ tag: 'fixed', variant: 'D', call: 'render_d', edgedKindId: 8, before: 'SITE_B', after: 'SITE_A', tight: true },
			{ tag: 'depth', variant: 'E', delta: -1 },
			{ tag: 'blank', variant: 'Blank' }
		]
	},
	{ kind: 'prepareImpl', type: 'UnitNode', by: 'nothing' },
	{ kind: 'prepareImpl', type: 'WordNode', by: 'function', call: 'prepare_word' },
	{ kind: 'prepareImpl', type: 'SlotNode', by: 'variants', arms: [{ variant: 'A', holds: 'node' }, { variant: 'B', holds: 'edges' }, { variant: 'C' }] },
	{ kind: 'prepareImpl', type: 'PlainNode', by: 'variants', arms: [{ variant: 'A' }], codecOnly: true },
	{ kind: 'prepareFunction', ...bare },
	{ kind: 'prepareFunction', ...full },
	{ kind: 'seatTarget', type: 'SlotNode', by: 'variants', arms: [{ variant: 'A' }, { variant: 'B', edgedKindId: 8 }], rest: ['C', 'D'] },
	{ kind: 'seatTarget', type: 'EdgesNode', by: 'variants', arms: [{ variant: 'B', edgedKindId: 8 }], rest: [] },
	{ kind: 'seatTarget', type: 'WordNode', by: 'node', kindId: 7 },
	{ kind: 'seatTarget', type: 'WrapNode', by: 'node', through: { field: 'content' } },
	{ kind: 'seatTarget', type: 'MayNode', by: 'node', through: { field: 'content', optional: true } },
	{ kind: 'edged', type: 'WordNode', kindId: 7 },
	{ kind: 'delimiterToken', type: 'StartNode', fields: 'StartFields', facet: 'run', content: 'text', gate: 'prefix', verbatim: 'verbatim' },
	{ kind: 'setFacet', type: 'StartNode', facet: 'run' },
	{ kind: 'fromTriviaText', type: 'TriviaNode', layouts: [{ kind: '_SPACE', variant: 'Space' }, { kind: 'BREAK', variant: 'Break', holdsText: true }] },
	{ kind: 'triviaSeam', type: 'TriviaNode', gaps: [{ variant: 'Space', kinds: { member: 'SPACE' } }], depths: [{ variant: 'Indent', delta: 1 }, { variant: 'Dedent', delta: -1 }] },
	{ kind: 'alias', name: 'NodeLayout', type: { path: ['sittir_core', 'layout'], name: 'NodeLayout', args: [{ name: 'TriviaNode', args: [] }] } },
	{
		kind: 'recordsCodec',
		items: [
			{ kind: 'choiceFunction', type: 'ChoiceNodeRecord', view: true, name: 'render_choice_record', path: 'ChoiceNodeRecord', held: 'inner', arms: [{ tag: 'held', variant: 'A' }] },
			{ kind: 'renderImpl', type: 'WordNodeRecord', view: true, by: 'layout', fields: 'WordFields', call: 'render_word', role: 'Token', verbatim: 'verbatim' }
		]
	},
	{ kind: 'wordMatcher', ascii: [false, true], joinPairs: ['&&', '->'] },
	{ kind: 'dispatch' },
	{ kind: 'recordsCodec', items: [{ kind: 'renderRecord', ...entries }] },
	{ kind: 'nodeParts', ...entries },
	{ kind: 'grammarNodes', trivia: 'TriviaNode', nodes: ['AnyNode', 'WordNode'] }
];

const squash = (text: string): string => text.replace(/\s+/g, '').replace(/,(?=[)\]}>])/g, '');

describe.skipIf(!isBootstrapped(bootstrapDir()))('the trait impls and prepare functions through the pinned builders', () => {
	let text = '';
	let squashed = '';

	beforeAll(() => {
		const emitted = emitThroughPin('src/render/node.rs', { items });
		expect(emitted.diagnostics).toEqual([]);
		text = emitted.text!;
		squashed = squash(text);
	});

	const has = (...lines: readonly string[]): void => expect(squashed).toContain(squash(lines.join('\n')));
	const implOf = (trait: string, type: string): string => {
		const start = text.indexOf(`impl ::sittir_core::${trait} for ${type} {`);
		expect(start, `${trait} for ${type}`).toBeGreaterThan(-1);
		return text.slice(start, text.indexOf('\n}', start) + 2);
	};
	const id = (value: number): string => `::sittir_core::types::KindId(${value})`;

	it('answers a kind question from the stored kind, the own ids or the variant held', () => {
		has('fn kind_in(&self, kinds: &[::sittir_core::types::KindId]) -> bool { kinds.contains(&self.kind) }');
		expect(implOf('view::KindOf', 'OwnNode')).toContain(`[${id(3)}].iter().any(|k| kinds.contains(k))`);
		expect(squash(implOf('view::KindOf', 'NoneNode'))).toMatch(/->bool\{false\}\}$/);
		has(
			'match self { Self::A(inner) => inner.kind_in(kinds),',
			`Self::B => [${id(1)}, ${id(2)}].iter().any(|k| kinds.contains(k)), Self::C => false,`,
			`Self::Verbatim(_) => [${id(5)}].iter().any(|k| kinds.contains(k)) }`
		);
	});

	it('renders through a function, a layout, a text or the variant held', () => {
		expect(implOf('render::Render', 'ChoiceNode')).toContain('render_choice(self, w)');
		expect(implOf('render::Render', 'UnitNode')).toContain('render_unit(w)');
		has(`{ NodeLayout::render(self.layout.as_deref(), Some(${id(7)}), ::sittir_core::layout::TriviaRole::Owner, w, |w| render_word(self, w)) }`);
		has('w.text(match self { Self::Plus => "+", Self::Minus => "-" })');
		has('Self::Plus => { w.site_at(options::SITE_B); w.text("+")?; w.site_at(options::SITE_A); Ok(()) } Self::Minus => w.text("-") }');
		const tight = 'w.seam(::sittir_core::layout_kinds::LayoutKinds::TIGHT);';
		has(
			'SlotNode::A(inner) => inner.render(w),',
			`SlotNode::B(inner) => { ${tight} inner.as_ref().render(w) },`,
			'SlotNode::C => render_c(w),',
			`SlotNode::D(edges) => { w.site_at(options::SITE_B); let written = { ${tight} ::sittir_core::render::render_edged(${id(8)}, edges, w, render_d) }; written?; w.site_at(options::SITE_A); Ok(()) }`,
			'SlotNode::E => { w.layout_depth(-1); Ok(()) }',
			'SlotNode::Blank => Ok(()) }'
		);
	});

	it('prepares nothing, through a function, or through the variant held', () => {
		expect(squash(implOf('prepare::Prepare', 'UnitNode'))).toContain(squash('fn prepare(&mut self, _ctx: &::sittir_core::prepare::RenderContext<\'_>) -> Result<(), ::sittir_core::render::RenderError> { Ok(()) } fn read_coordinate('));
		const word = implOf('prepare::Prepare', 'WordNode');
		for (const line of ['prepare_word(self, &mut (), ctx)', 'Some(self.layout.edges_mut())', '::sittir_core::layout::Layout::snapshot_edge(&self.layout)', '::sittir_core::layout::Layout::source_coordinate(&self.layout)', '<Self as ::sittir_core::read::ReadNode>::router(grammar, display).is_some()'])
			expect(word).toContain(line);
		const slot = squash(implOf('prepare::Prepare', 'SlotNode'));
		expect(slot).toContain('{SlotNode::A(t)=>t.prepare(ctx),SlotNode::B(_)=>Ok(()),SlotNode::C=>Ok(())}');
		expect(slot).toContain('{SlotNode::A(t)=>t.gap_edges(),SlotNode::B(edges)=>Some(edges),SlotNode::C=>None}');
		expect(slot).toContain('{SlotNode::A(t)=>t.snapshot_edge(),SlotNode::B(_)=>None,SlotNode::C=>None}');
		expect(implOf('prepare::Prepare', 'PlainNode')).not.toMatch(/gap_edges|read_coordinate/);
	});

	it('writes the steps of a prepare function in one order, and only the ones a kind has', () => {
		const layout = '::sittir_core::prepare::LayoutTarget';
		const signature = (name: string, parts: string): string =>
			`fn ${name}<N: ${parts} + ?Sized>(node: &mut N, overlay: &mut N::Overlay, ctx: &::sittir_core::prepare::RenderContext<'_>) -> Result<(), ::sittir_core::render::RenderError> {`;
		const start = `let mut parts = node.prepare_parts(); ${layout}::prepare(&mut parts.layout, overlay, ctx)?;`;
		has(`${signature('prepare_bare', 'BarePrepare')} ${start} Ok(()) }`);
		const ends = (end: string, names: readonly string[]): string => `[${names.map((name) => `::sittir_core::prepare::EdgeItems::${end}(&parts.${name}, overlay)`).join(', ')}].into_iter().flatten().next()`;
		const setting = '::sittir_core::prepare::Setting::fill';
		has(
			`${signature('prepare_full', 'FullPrepare')} ${start}`,
			`let inner = ${layout}::inner_item(&parts.layout, overlay);`,
			`let first = ::sittir_core::prepare::outermost(${ends('first_item', ['a', 'b'])}, inner.clone(), ::sittir_core::options::Side::Before);`,
			`let last = ::sittir_core::prepare::outermost(${ends('last_item', ['b', 'a'])}, inner, ::sittir_core::options::Side::After);`,
			`let stamped = ${layout}::flanks(&parts.layout, overlay);`,
			'let flanks = ::sittir_core::prepare::root_flanks(first, last, stamped, &[], options::allowed(options::SITE_AFTER), &options::WHITESPACE, ctx);',
			`::sittir_core::prepare::fill_edges(${layout}::edges_mut(&mut parts.layout, overlay), flanks);`,
			`{ let arms = (None, ::sittir_core::prepare::ArmOf::arm_among(&parts.b, overlay, ctx, ctx.options.edge_arm_sites(${id(9)}, ::sittir_core::options::Side::After)));`,
			`::sittir_core::prepare::prepare_edges(${layout}::edges_mut(&mut parts.layout, overlay), ${id(9)}, arms, ctx); }`,
			`{ let slot = ${layout}::slot(&parts.layout, overlay, "_items"); ::sittir_core::prepare::SlotTarget::fill_gaps(&mut parts.items, overlay, slot.as_deref()); }`,
			'::sittir_core::prepare::SeatSlot::fill_runs(&mut parts.items, overlay, options::ITEMS_SEATS, options::ITEMS_RUNS, options::ITEMS_ANY, ctx);',
			'::sittir_core::prepare::SeatSlot::fill_seats(&mut parts.items, overlay, options::ITEMS_SEATS, ctx);',
			'::sittir_core::prepare::SeatSlot::fill_seats(&mut parts.rest, overlay, options::REST_SEATS, ctx);',
			`let delimiter = ::sittir_core::prepare::source_trailing_delimiter(${layout}::sides(&parts.layout, overlay).as_ref(), ${id(9)}, ctx.options.delimiter_at(options::SITE_DELIMITER), ctx);`,
			`${setting}(&mut parts.delimiter, overlay, delimiter);`,
			`if let Some(kind) = ${layout}::slot(&parts.layout, overlay, "_items").and_then(|slot| slot.separator).and_then(FullNode::separator_kind_of) { ${setting}(&mut parts.separator_kind, overlay, kind); }`,
			`${setting}(&mut parts.separator_kind, overlay, ctx.options.site_arm(options::SITE_SEPARATOR).arm);`,
			'::sittir_core::prepare::UnitSlot::fill_unit(&mut parts.mark, overlay, ctx.options.site_arm(options::SITE_MARK).arm);',
			'::sittir_core::prepare::SlotTarget::prepare(&mut parts.items, overlay, ctx)?;',
			'::sittir_core::delimiters::fill(&mut parts.start, &mut parts.end, overlay, &::sittir_core::delimiters::DelimiterSpec {',
			'kind: "raw", arms: &[::sittir_core::delimiters::DelimiterArm { text: "\\"", single_line: true }], run: Some(\'#\'), max_run: Some(255), close_lead: "\\"", escape: Some(\'\\\\\'),',
			`id: ${id(9)}, free_text: &[::sittir_core::delimiters::ContentKind { kind: ${id(4)}, name: "text" }], excluded: &[(10, 13)], opened: &[], gate: Some(&["f"]), whitespace: &options::WHITESPACE },`,
			'ctx, |overlay: &N::Overlay, w: &mut dyn ::sittir_core::render::RenderSink| { ::sittir_core::prepare::RenderSlot::render_slot(&parts.content, overlay, ctx, w)?; Ok(()) })?;',
			'Ok(()) }'
		);
	});

	it('finds a seat in a variant, in the node itself or in the slot it wraps', () => {
		const site = (value: number): string => `::sittir_core::prepare::seat_site(table, ${id(value)})`;
		const slot = squash(implOf('prepare::SeatTarget', 'SlotNode'));
		expect(slot).toContain(squash(`match self { Self::A(t) => t.seat_target(table, ctx), Self::B(edges) => ${site(8)}.map(|site| (edges, site)), Self::C { .. } | Self::D { .. } => None }`));
		expect(slot).toContain(squash("ctx: &::sittir_core::prepare::RenderContext<'_>) -> Option<(&mut ::sittir_core::options::Edges, ::sittir_core::types::SiteId)>"));
		expect(implOf('prepare::SeatTarget', 'EdgesNode')).toContain('_ctx:');
		expect(squash(implOf('prepare::SeatTarget', 'WordNode'))).toContain(squash(`{ if let Some(site) = ${site(7)} { return Some((self.layout.edges_mut(), site)); } None }`));
		const through = (subject: string): string =>
			squash(
				`match ${subject} { Some(::sittir_core::SlotValue::Node(inner)) => return inner.seat_target(table, ctx), Some(::sittir_core::SlotValue::Coord(coord)) => { if let Some(site) = ::sittir_core::prepare::coord_seat((&*coord).into(), table, ctx) { return Some((self.layout.edges_mut(), site)); } } None => {} } None`
			);
		expect(squash(implOf('prepare::SeatTarget', 'WrapNode'))).toContain(through('Some(&mut self.content)'));
		expect(squash(implOf('prepare::SeatTarget', 'MayNode'))).toContain(through('self.content.as_mut()'));
	});

	it('writes the edges, delimiter and trivia impls', () => {
		expect(squash(implOf('options::Edged', 'WordNode'))).toContain(`fnkind_id(&self)->::sittir_core::types::KindId{${id(7)}}`);
		const token = squash(implOf('delimiters::DelimiterToken', 'StartNode'));
		for (const [name, read] of [['facet', 'StartFields::run(self)'], ['content', 'StartFields::text(self)'], ['gate', 'StartFields::prefix(self)']] as const)
			expect(token).toContain(squash(`fn ${name}(&self) -> Option<::sittir_core::utf8::Text<'_>> { ${read} }`));
		expect(token).toContain('{StartFields::verbatim(self).is_some()}');
		has('fn set_facet(&mut self, text: String) { self.run = Some(text); }');
		has(
			'if text.kind == kind::_SPACE { return Some(TriviaNode::Space); } if text.kind == kind::BREAK { return Some(TriviaNode::Break(text)); } None }',
			'}',
			'impl ::sittir_core::trivia::TriviaSeam for TriviaNode {'
		);
		has('match self { TriviaNode::Space => Some(::sittir_core::layout_kinds::LayoutKinds::SPACE), _ => None }');
		has('match self { TriviaNode::Indent => 1, TriviaNode::Dedent => -1, _ => 0 }');
		has('match delta.signum() { 1 => Some(TriviaNode::Indent), -1 => Some(TriviaNode::Dedent), _ => None }');
		has('pub type NodeLayout = ::sittir_core::layout::NodeLayout<TriviaNode>;');
	});

	it('puts the record codec\'s items inside its macro as Rust items', () => {
		has(
			"::sittir_core::records_codec! { fn render_choice_record(t: &ChoiceNodeRecord<'_>, w: &mut dyn ::sittir_core::render::RenderSink) -> ::sittir_core::render::RenderResult { match t { ChoiceNodeRecord::A(inner) => inner.render(w) } }",
			"impl ::sittir_core::render::Render for WordNodeRecord<'_> {"
		);
		has(
			'{ ::sittir_core::arena::RecordLayout::render(WordFields::layout(self), None, ::sittir_core::layout::TriviaRole::Token, w, |w| match WordFields::verbatim(self) { Some(text) => w.text(text), None => render_word(self, w) }) } } }'
		);
	});

	it('writes the entry points and the grammar\'s word matcher with their comments', () => {
		has('static GRAMMAR_WORD_MATCHER: ::sittir_core::spacing::WordMatcher = ::sittir_core::spacing::WordMatcher::new([false, true], char::is_alphanumeric).with_join_pairs(&[(38, 38), (45, 62)]); // "&&" "->"');
		expect(text).toMatch(/\/\/\/ policy could drift\. .*\n\/\/\/ document; .*\npub fn render_node_dispatch\(/);
		expect(text).toMatch(/::sittir_core::records_codec! \{\n\/\/\/ Render the record `root` names:/);
		has('Ok(()) => render_node_dispatch(&node, ctx), Err(error) => Err(error)');
		has('::sittir_core::codec::release::<TriviaNode, _>(node); Ok((NodeSource::Factory, rendered?))');
		has('::sittir_core::grammar_nodes!(TriviaNode; AnyNode, WordNode);');
	});
});
