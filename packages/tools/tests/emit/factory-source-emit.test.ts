import { afterAll, describe, expect, it, vi } from 'vitest';
import { emitFactorySourceText } from '../../src/emit/factory-source.ts';
import { releaseTrackedEngines } from '../helpers/track-engines.ts';
import { withoutLayout } from './expect-printed.ts';

vi.mock('@semmetree/common', async (importOriginal) => (await import('../helpers/track-engines.ts')).trackingEngines(await importOriginal<typeof import('@semmetree/common')>()));
afterAll(releaseTrackedEngines);

describe('emitFactorySourceText (real rust grammar)', () => {
	it('prints a strict module for a one-function file', async () => {
		const source = await emitFactorySourceText('rust', 'fn main() {}\n', 'rebuildMain');
		expect(source).toContain("import rust from '@semmetree/rust';");
		expect(source).toContain('export function rebuildMain() {');
		expect(source).toContain('rs.build.sourceFile(');
		expect(withoutLayout(source)).toContain(withoutLayout("name: rs.build.identifier('main')"));
		expect(source).toContain('parameters: rs.build.parameters()');
	});
	// A comment rides the FOLLOWING node's trivia; construction carries it onto
	// the built node, as the `$with` setters do, since trivia is not config.
	it('builds through an engine over the grammar descriptor, importing Delimiter only when used', async () => {
		const source = await emitFactorySourceText('rust', '#[derive(Debug, Clone)]\nstruct S;\n', 'rebuildDerive');
		expect(source).not.toContain('createEngine(rust)');
		expect(source).toContain("import rust from '@semmetree/rust';");
		expect(source).toContain("const rs = await rust.createEngine({ api: 'strict' });");
		expect(source).not.toContain('Delimiter');
		expect(source).not.toContain('engine.');
	});

	it('prints a regular block comment from its text, leading, trailing and inner, on the strict surface', async () => {
		const source = await emitFactorySourceText('rust', '/* a */\nfn f() {} /* t */\n\nfn g() {\n    h(/* i */);\n}\n', 'rebuild');
		for (const text of [' a ', ' t ', ' i ']) {
			expect(withoutLayout(source)).toContain(withoutLayout(`rs.build.blockComment(rs.build.blockCommentRegular('${text}'))`));
		}
		expect(withoutLayout(source)).toContain('rs.build.arguments().$trivia.with({inner:[');
		expect(source).not.toContain('innerAt(');
	});

	it('prints an empty owner of inner trivia through its no-argument form', async () => {
		const source = await emitFactorySourceText('rust', 'fn f() { // TODO\n}\n', 'rebuild');
		expect(withoutLayout(source)).toContain(withoutLayout("rs.build.block().$trivia.with({ inner: [rs.build.lineComment(rs.build.lineCommentRegular(' TODO'))] })"));
	});

	it('prints a leading comment through its kind builder', async () => {
		const source = await emitFactorySourceText('rust', '// hello\nfn main() {}\n', 'rebuildMain');
		expect(withoutLayout(source)).toContain(withoutLayout("$trivia.with({ leading: [rs.build.lineComment(rs.build.lineCommentRegular(' hello'))] })"));
		expect(withoutLayout(source)).not.toMatch(/leading: ?\[['"]/);
	});
	it('prints a token tree through its form with kind-id punctuation', async () => {
		const source = await emitFactorySourceText('rust', '#[derive(Debug, Clone)]\nstruct S;\n', 'rebuildDerive');
		expect(source).toContain('rs.build.delimTokenTreeParen(');
		expect(source).toContain('rs.kinds.Comma');
		expect(source).not.toContain('tokenTreePunctuation');
	});
});

describe('emitFactorySourceText with nested configs', () => {
	it('tags a nested block with the kind, not with the keyword spelled like it', async () => {
		const source = await emitFactorySourceText('rust', 'fn f() { g(|| { h() }) }\n', 'rebuild', { surface: 'loose', nested: 'configs' });
		expect(source).toContain('$type: rs.kinds.Block,');
		expect(source).not.toContain('rs.kinds.BlockKeyword');
	});

	it('keeps a nested call whose options a config object has no place for', async () => {
		const source = await emitFactorySourceText('python', 'f("""a""")\n', 'rebuild', { surface: 'loose', nested: 'configs' });
		expect(withoutLayout(source)).toContain(withoutLayout(`{ quote: '"""' }`));
	});
});

describe('emitFactorySourceText (real python grammar)', () => {
	it('resolves an identifier by text, never by name coincidence with a kind', async () => {
		const source = await emitFactorySourceText(
			'python',
			'def f(x: list) -> None:\n    return None\n',
			'rebuildF'
		);
		expect(withoutLayout(source)).toContain(withoutLayout("py.build.identifier('list')"));
		expect(source).toContain('py.kinds.None');
		expect(source).not.toContain('py.kinds.List');
	});
});

describe('emitFactorySourceText (real scm grammar)', () => {
	// `grouping` seats its repeated `grouping_group` slot, configured as
	// `groupingGroups`: each element prints as its seat kind's config.
	it('prints a repeated seat\'s elements under the slot\'s model name', async () => {
		const source = await emitFactorySourceText('scm', '((a) (b))* @c\n', 'rebuild');
		expect(withoutLayout(source)).toContain(withoutLayout('groupingGroups: [{'));
		expect(source).not.toContain('anchor: false');
	});
});
