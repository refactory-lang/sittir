import { describe, expect, expectTypeOf, it } from 'vitest';
import type { ir } from '../src/ir.ts';
import type { Blankline, BlockComment, Dedent, DoubleBlankline, Indent, LineComment, Newline, RustTypeMap, Space, Tab, Tight } from '../src/types.ts';
import rust from '../src/index.ts';
import { createEngine } from '@semmetree/common';
import { snapshotOf } from '@semmetree/common/utils';

const rs = await createEngine(rust);
const placed = (name: string) => rs.build.functionItem({ name: rs.build.identifier(name), parameters: rs.build.parameters(), body: rs.build.block() }).name();

const sided = (name: string, sides: object) => {
	const holder = rs.build.functionItem({ name: rs.build.identifier(name), parameters: rs.build.parameters(), body: rs.build.block() });
	holder.name().$update((draft: any) => {
		Object.assign(draft.$trivia, sides);
	});
	return holder.name();
};

describe('$trivia getters, inner and refusals', () => {
	it('is its positions, and with, which gives a changed copy; a leaf has its positions alone', () => {
		const node = rs.build.block();
		const copy = node.$trivia.with({ leading: [rs.build.comment(' lead')] });
		expect([String(node), String(copy)]).toEqual(['{}', '// lead\n{}']);
		expect(placed('a').$trivia).not.toHaveProperty('with');
	});

	it('reads back what each position was set to, [] where nothing was', () => {
		const a = sided('a', { leading: [rs.build.comment(' lead')], trailing: [rs.build.comment(' tail')] });
		expect(a.$trivia.leading().map((entry) => (typeof entry === 'number' ? entry : entry.$type))).toEqual([rs.kinds.LineComment]);
		expect(a.$trivia.trailing()).toHaveLength(1);
		expect(placed('b').$trivia.leading()).toEqual([]);
	});

	it('holds an inner comment in an empty block and renders it inside the braces', () => {
		const block = rs.build.block().$trivia.with({ inner: [rs.build.comment(' TODO')] });
		expect(block.$trivia.inner()).toHaveLength(1);
		expect(block.$render()).toContain('// TODO');
	});

	it('refuses inner on a node that is not empty', () => {
		const block = rs.build.block({ statements: [rs.build.expressionStatement(rs.build.identifier('a'))] });
		expect(() => block.$trivia.with({ inner: [rs.build.comment(' x')] } as never)).toThrow(/not empty; attach to a child with leading\/trailing/);
	});

	it('has no inner position on a kind with no inner gap', () => {
		expect(placed('a').$trivia).not.toHaveProperty('inner');
		expect(() => sided('a', { inner: [rs.build.comment(' x')] })).toThrow(/inner/);
	});

	it('has innerAt only where the grammar keys its gaps', () => {
		expect(rs.build.block().$trivia).toHaveProperty('inner');
		expect(rs.build.block().$trivia).not.toHaveProperty('innerAt');
	});

	it('refuses adding a child to a node that holds inner comments', () => {
		const block = rs.build.block().$trivia.with({ inner: [rs.build.comment(' TODO')] });
		expect(() => block.$with.statements(rs.build.expressionStatement(rs.build.identifier('a')))).toThrow(/leading\/trailing/);
	});

	it('detaches the coordinate of a read node that gains an inner comment', () => {
		const [fn] = rs.parse('fn f() {}').statements();
		if (fn === undefined || !rs.is.functionItem(fn)) throw new Error('expected a function');
		const read = fn.body();
		if (!rs.isEmptyNode(read)) throw new Error('expected an empty block');
		expect(read.$trivia.with({ inner: [rs.build.comment(' later')] }).$render()).toContain('// later');
	});
});

describe('loose trivia strings build ir.comment', () => {
	it('takes the full spelling or the interior alike', () => {
		const spelled = sided('a', { leading: ['// hi'] });
		const interior = sided('a', { leading: [' hi'] });
		expect(spelled.$trivia.leading()).toMatchObject([{ $type: rs.kinds.LineComment }]);
		expect(spelled.$trivia.leading().map((entry) => snapshotOf(entry as object))).toEqual(interior.$trivia.leading().map((entry) => snapshotOf(entry as object)));
		expect(spelled.$render()).toBe('// hi\na');
	});

	it('refuses whitespace text no whitespace kind spells exactly', () => {
		expect(() => sided('a', { leading: ['\n \n'] })).toThrow(/no whitespace kind is spelled/);
		expect(() => sided('a', { leading: ['\n\n\n\n'] })).toThrow(/no whitespace kind is spelled/);
	});

	it('builds a line comment from its full spelling, not a doubled marker', () => {
		expect(rs.build.lineComment('// TODO').$render()).toBe('// TODO\n');
		expect(rs.build.comment('// TODO').$render()).toBe('// TODO\n');
		expect(rs.build.comment(' TODO').$render()).toBe('// TODO\n');
	});

	it('refuses loose text a sibling arm would read back as, naming that arm', () => {
		expect(() => sided('a', { leading: ['/ doc'] })).toThrow(/ir\.lineComment\.docOuter/);
		expect(() => sided('a', { leading: ['/// doc'] })).toThrow(/ir\.lineComment\.docOuter/);
		expect(() => sided('a', { leading: ['//! doc'] })).toThrow(/ir\.lineComment\.docInner/);
		expect(() => sided('a', { leading: ['//// x'] })).toThrow(/ir\.lineCommentExtraSlashes/);
		expect(() => rs.build.lineComment('/ doc')).toThrow(/ir\.lineComment\.docOuter/);
		expect(sided('a', { leading: ['//x'] }).$render()).toBe('//x\na');
	});

	it('refuses a node entry whose kind is not trivia', () => {
		expect(() => sided('a', { leading: [rs.build.identifier('b') as never] })).toThrow(/identifier is not an extra/);
		expect(sided('a', { leading: [rs.build.blockComment(' b ')] }).$render()).toBe('/* b */ a');
	});

	it('takes an eligible whitespace kind, built or spelled exactly, as its kind id', () => {
		const built = sided('a', { leading: [rs.build.layout.blankline] });
		const spelled = sided('a', { leading: ['\n\n'] });
		expect(built.$trivia.leading()).toEqual([rs.kinds.Blankline]);
		expect(spelled.$trivia.leading()).toEqual([rs.kinds.Blankline]);
	});

	it('types a side as its concrete members: tight, the depth members, comments and whitespace', () => {
		expectTypeOf<RustTypeMap['trivia']>().toEqualTypeOf<Blankline | BlockComment | Dedent | DoubleBlankline | Indent | LineComment | Newline | Space | Tab | Tight>();
	});

	it('takes the tight member, which no extra spells, as the entry of a gap held tight', () => {
		const built = sided('a', { leading: [rs.build.layout.tight] });
		expect(built.$trivia.leading()).toEqual([rs.kinds.Tight]);
		expect(sided('a', { leading: [rs.kinds.Tight] }).$trivia.leading()).toEqual([rs.kinds.Tight]);
	});

	it('takes a depth member as an entry, the excess indentation a layout run carries', () => {
		const built = sided('a', { leading: [rs.build.layout.newline, rs.build.layout.indent, rs.build.layout.dedent] });
		expect(built.$trivia.leading()).toEqual([rs.kinds.Newline, rs.kinds.Indent, rs.kinds.Dedent]);
	});

	it('renders a whitespace entry in place of the spacing of the gap it sits in', () => {
		const stmt = (name: string): ReturnType<typeof ir.expressionStatement> =>
			rs.build.expressionStatement(rs.build.identifier(name));
		expect(rs.build.block({ statements: [stmt('a'), stmt('b')] }).$render()).toBe('{\n    a;\n    b;\n}');
		const spaced = rs.build.block({ statements: [stmt('a'), stmt('b').$trivia.with({ leading: [rs.build.layout.blankline] })] });
		expect(spaced.$render()).toBe('{\n    a;\n\n    b;\n}');
		const joined = rs.build.block({ statements: [stmt('a'), stmt('b').$trivia.with({ leading: [rs.build.layout.space] })] });
		expect(joined.$render()).toBe('{\n    a; b;\n}');
		const afterComment = rs.build.block({ statements: [stmt('a'), stmt('b').$trivia.with({ leading: ['// c', rs.build.layout.blankline] })] });
		expect(afterComment.$render()).toBe('{\n    a;\n    // c\n\n    b;\n}');
		const keepsBreak = rs.build.block({ statements: [stmt('a'), stmt('b').$trivia.with({ leading: ['// c', rs.build.layout.space] })] });
		expect(keepsBreak.$render()).toBe('{\n    a;\n    // c\n    b;\n}');
		expect(rs.build.block().$trivia.with({ inner: [rs.build.layout.blankline] }).$render()).toBe('{\n\n}');
	});
});
