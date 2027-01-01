import { beforeAll, describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import type { NodeRsItem, RenderListInput, RenderStatementInput, RenderViewInput } from '../../inputs/render-module.ts';
import { emitThroughPin } from './support.ts';

const TIGHT: RenderStatementInput = { tag: 'seam', kinds: { member: 'TIGHT' } };

const list: { readonly tag: 'list' } & RenderListInput = {
	tag: 'list',
	items: { read: 'items', units: '_items' },
	template: '({})',
	separator: ',',
	before: {},
	after: {},
	leading: { mode: 'none' },
	trailing: { mode: 'none' },
	join: { arm: 'NONE' }
};

const views: readonly RenderViewInput[] = [
	{ field: 'variant', tag: 'empty' },
	{ field: 'name', tag: 'read', read: 'name' },
	{ field: 'type_', tag: 'template', read: 'type_', template: ': {}' },
	{ field: 'gone', tag: 'template', template: '{}' },
	{ field: 'mut_', tag: 'presence', read: 'mut_', type: 'MutNode', variant: 'Mut', template: '{}' },
	{ field: 'end', tag: 'presence', read: 'end', type: 'EndNode', variant: 'End', edged: true, template: '{}' },
	{ field: 'items', ...list, before: { stamped: 'before', site: 'SITE_BEFORE' }, head: 'SITE_HEAD', tail: 'SITE_TAIL', join: { arm: 'BOTH', ends: '&.' } },
	{ field: 'none', ...list, items: undefined },
	{ field: 'kinds', ...list, separator: ';', candidates: [{ kindId: 3, text: ',' }, { kindId: 4, text: ';' }], leading: { mode: 'optional' }, trailing: { mode: 'optional' } },
	{ field: 'one', ...list, leading: { mode: 'optional', opensItems: true }, trailing: { mode: 'mandatory', singleElement: { exceptKindIds: [] } } },
	{ field: 'lone', ...list, leading: { mode: 'mandatory' }, trailing: { mode: 'optional', singleElement: { exceptKindIds: [5, 6] } } },
	{ field: 'capped', ...list, trailing: { mode: 'optional', exceptLastKindIds: [7] } }
];

const body: readonly RenderStatementInput[] = [
	{ tag: 'edge', kindId: 9, side: 'before' },
	{ tag: 'joinArm', arm: 'PREVIOUS' },
	{ tag: 'text', text: 'let "\n' },
	{ tag: 'slot', field: 'name' },
	{ tag: 'site', site: 'SITE_X' },
	{ tag: 'slot', field: 'type_', unit: '_type' },
	{ tag: 'seam', kinds: { member: 'NEWLINE' }, lexeme: true },
	{ tag: 'indent' },
	{ tag: 'seam', kinds: { bits: 120 } },
	{ tag: 'dedent', kinds: { member: 'NONE' } },
	{ tag: 'innerGap' },
	{
		tag: 'if',
		arms: [
			{ when: { tag: 'present', fields: ['a', 'b'] }, body: [TIGHT] },
			{ when: { tag: 'kindIn', field: 'c', kindIds: [1, 2] }, body: [] }
		],
		fallback: [{ tag: 'text', text: '-' }]
	},
	{ tag: 'if', arms: [{ when: { tag: 'present', fields: ['a'], inner: true }, body: [TIGHT] }] },
	{ tag: 'repeat', count: 'commas', body: [{ tag: 'text', text: ',' }] },
	{ tag: 'write', read: 'left' },
	{ tag: 'writeItems', read: 'rest' },
	{ tag: 'edge', kindId: 9, side: 'after', flank: true }
];

const items: readonly NodeRsItem[] = [
	{ kind: 'render', name: 'render_x', fields: 'XFields', views, body },
	{ kind: 'render', name: 'render_y', fields: 'YFields', views: [], body: [] },
	{ kind: 'renderLeaf', name: 'render_word', fields: 'WordFields', kindId: 12 },
	{ kind: 'renderLeaf', name: 'render_plain', fields: 'PlainFields' },
	{ kind: 'renderLeaf', name: 'render_number', fields: 'NumberFields', joinsNext: true },
	{ kind: 'render', name: 'render_arm', fields: 'ArmFields', views: [], body: [{ tag: 'text', text: '1' }, { tag: 'joinsNext' }] },
	{ kind: 'renderFixed', name: 'render_pass', own: { kindId: 153 }, role: 'Owner', body: [{ tag: 'text', text: 'pass' }] },
	{ kind: 'renderFixed', name: 'render_bare', role: 'Token', body: [TIGHT, { tag: 'text', text: '\\' }] },
	{ kind: 'renderFixed', name: 'render_indent', own: { kindId: 7, depth: true }, role: 'Owner', body: [{ tag: 'indent' }, { tag: 'seam', kinds: { bits: 120 } }] }
];

const squash = (text: string): string => text.replace(/\s+/g, '').replace(/,(?=[)\]}])/g, '');

describe.skipIf(!isBootstrapped(bootstrapDir()))('the render functions through the pinned builders', () => {
	let functions: ReadonlyMap<string, string>;
	const sink = '&mutdyn::semmetree_core::render::RenderSink';
	const result = '->::semmetree_core::render::RenderResult';

	beforeAll(() => {
		const { text, diagnostics } = emitThroughPin('src/render/node.rs', { items });
		expect(diagnostics).toEqual([]);
		functions = new Map(text.split(/\n\n(?=fn )/).map((each) => [each.match(/^fn (\w+)/)![1]!, squash(each)]));
	});

	const bodyOf = (name: string): string => functions.get(name)!;

	it('takes a node through its fields trait and writes to the sink', () => {
		expect(bodyOf('render_y')).toBe(`fnrender_y<N:YFields+?Sized>(node:&N,w:${sink})${result}{Ok(())}`);
	});

	it('binds each view before the first write', () => {
		expect(bodyOf('render_x')).toContain(
			`{letvariant="";letname=node.name();lettype_=View::new(node.type_(),":{}");letgone=View::new(None::<&str>,"{}");` +
				`letmut_=View::new(::semmetree_core::view::Presence::new(node.mut_(),MutNode::Mut),"{}");` +
				`letend=View::new(::semmetree_core::view::Presence::new(node.end(),EndNode::End(::semmetree_core::options::Edges::default())),"{}");`
		);
	});

	it('reads a list view from its items, separator, spacing, flanks and layout units', () => {
		expect(bodyOf('render_x')).toContain(
			`letitems=ListView{items:node.items(),template:"({})",token:",",before:SeparatorSpacing{stamped:node.before(),site:Some(options::SITE_BEFORE)},after:SeparatorSpacing{stamped:None,site:None},` +
				`leading:::semmetree_core::view::Leading::No,trailing:::semmetree_core::view::Trailing::No,head:Some(options::SITE_HEAD),tail:Some(options::SITE_TAIL),` +
				`units:::semmetree_core::layout::BodyLayout::list_units(node.layout(),"_items"),join:::semmetree_core::render::JoinArm::BOTH.ending("&.")`
		);
		expect(bodyOf('render_x')).toContain('letnone=ListView{items:::semmetree_core::view::NO_ITEMS,');
		expect(bodyOf('render_x')).toMatch(/letnone=[^;]*units:None,/);
	});

	it('picks the separator text by the kind the node read, with the declared one as the default', () => {
		expect(bodyOf('render_x')).toContain(`letkinds_separator:fn(KindId)->&'staticstr=|kind|matchkind{KindId(3)=>",",KindId(4)=>";",_=>";"};letkinds=ListView{`);
		expect(bodyOf('render_x')).toContain('token:node.separator_kind().map_or(";",kinds_separator),');
	});

	it('writes a flank by its mode, and a single element by its own rule', () => {
		const text = bodyOf('render_x');
		expect(text).toContain('leading:::semmetree_core::view::Leading::Written.if_asked(node.delimiter()),trailing:::semmetree_core::view::Trailing::of(node.delimiter()),');
		const single = 'if::semmetree_core::view::SlotItems::count(&node.items())==1';
		expect(text).toContain(
			`leading:${single}{::semmetree_core::view::Leading::OpensItems}else{::semmetree_core::view::Leading::OpensItems.if_asked(node.delimiter())},trailing:${single}{::semmetree_core::view::Trailing::Always}else{::semmetree_core::view::Trailing::Always},`
		);
		expect(text).toContain(
			`leading:::semmetree_core::view::Leading::Written,trailing:${single}&&!::semmetree_core::view::KindTest::kind_in(&::semmetree_core::view::SlotItems::item(&node.items(),0),&*w,&[::semmetree_core::types::KindId(5),::semmetree_core::types::KindId(6)]){::semmetree_core::view::Trailing::Always}else{::semmetree_core::view::Trailing::of(node.delimiter())},`
		);
	});

	it('writes no flank after a last element of the kinds that take none', () => {
		const count = '::semmetree_core::view::SlotItems::count(&node.items())';
		expect(bodyOf('render_x')).toContain(
			`trailing:if::semmetree_core::view::KindTest::kind_in(&::semmetree_core::view::SlotItems::item(&node.items(),${count}.wrapping_sub(1)),&*w,&[::semmetree_core::types::KindId(7)]){::semmetree_core::view::Trailing::No}else{::semmetree_core::view::Trailing::of(node.delimiter())},`
		);
	});

	it('writes each statement as one call on the sink', () => {
		const edge = (side: string, at: string): string => `::semmetree_core::types::KindId(9),::semmetree_core::options::Side::${side},::semmetree_core::layout::BodyLayout::edges(node.layout()).${at}`;
		expect(bodyOf('render_x')).toContain(
			`w.edge(${edge('Before', 'before')});w.join_arm(::semmetree_core::render::JoinArm::PREVIOUS);w.text("let\\"\\n")?;name.render(w)?;w.site_at(options::SITE_X);` +
				`::semmetree_core::layout::BodyLayout::render_unit(node.layout(),"_type",::semmetree_core::types::ItemIndex(0),w,|w|type_.render(w))?;` +
				`w.lexeme_seam(::semmetree_core::layout_kinds::LayoutKinds::NEWLINE);w.indent();w.seam(::semmetree_core::layout_kinds::LayoutKinds::from_bits(120));w.dedent(::semmetree_core::layout_kinds::LayoutKinds::NONE);` +
				`::semmetree_core::layout::BodyLayout::render_inner(node.layout(),w)?;`
		);
		expect(bodyOf('render_x')).toMatch(/w\.root_edge\(.*,true\);Ok\(\(\)\)\}$/);
		expect(bodyOf('render_x')).toContain(`w.root_edge(${edge('After', 'after')},true);`);
	});

	it('writes arms, repeats and the slots of a kind without a template', () => {
		const tight = 'w.seam(::semmetree_core::layout_kinds::LayoutKinds::TIGHT);';
		expect(bodyOf('render_x')).toContain(
			`ifa.is_present()||b.is_present(){${tight}}elseifc.kind_in(&*w,&[::semmetree_core::types::KindId(1),::semmetree_core::types::KindId(2)]){}else{w.text("-")?;}` +
				`ifa.is_present()||::semmetree_core::layout::BodyLayout::has_inner(node.layout()){${tight}}` +
				`for_in0..commas{w.text(",")?;}` +
				`::semmetree_core::view::Slot::write_slot(&node.left(),"","",w)?;` +
				`letrest=node.rest();forindexin0..::semmetree_core::view::SlotItems::count(&rest){ifletSome(item)=::semmetree_core::view::SlotItems::item(&rest,index){::semmetree_core::view::Slot::write_slot(&item,"","",w)?;}}`
		);
	});

	it('writes a leaf\'s text, after its kind when it has edges to read', () => {
		expect(bodyOf('render_word')).toBe(`fnrender_word<N:WordFields+?Sized>(t:&N,w:${sink})${result}{w.leaf_kind(::semmetree_core::types::KindId(12));w.text(t.text())}`);
		expect(bodyOf('render_plain')).toBe(`fnrender_plain<N:PlainFields+?Sized>(t:&N,w:${sink})${result}{w.text(t.text())}`);
	});

	it('says after its text that a token joins what follows', () => {
		expect(bodyOf('render_number')).toBe(`fnrender_number<N:NumberFields+?Sized>(t:&N,w:${sink})${result}{w.text(t.text())?;w.joins_next();Ok(())}`);
		expect(bodyOf('render_arm')).toContain('{w.text("1")?;w.joins_next();Ok(())}');
	});

	it('writes a fixed literal under its own layout, and ends a body without text in an explicit result', () => {
		const layout = (kind: string, role: string): string => `NodeLayout::render(None,${kind},::semmetree_core::layout::TriviaRole::${role},w,|w|`;
		const own = (id: number): string => `Some(::semmetree_core::types::KindId(${id}))`;
		expect(bodyOf('render_pass')).toBe(`fnrender_pass(w:${sink})${result}{${layout(own(153), 'Owner')}w.text("pass"))}`);
		expect(bodyOf('render_bare')).toContain(`{${layout('None', 'Token')}{w.seam(::semmetree_core::layout_kinds::LayoutKinds::TIGHT);w.text("\\\\")})}`);
		expect(bodyOf('render_indent')).toContain(
			`{ifw.standalone_depth(::semmetree_core::types::KindId(7)){returnOk(());}${layout(own(7), 'Owner')}{w.indent();w.seam(::semmetree_core::layout_kinds::LayoutKinds::from_bits(120));Ok::<(),::semmetree_core::render::RenderError>(())})}`
		);
	});
});
