// An edited file reads, prints and is edited on when what it was read from is
// gone and other files were read where that lay, whichever way it was edited and
// also while another file of the same text is still open.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { snapshotOf } from '../src/utils.ts';
import rust from '../../rust/src/index.ts';

const SOURCE = "/// docs\nfn a( x:X ) { b(1 , 2); /* in */ c('東'); } // end\n\nfn d( ) {}\n";
const OTHER = "/// DOCS\nfn z( y:Y ) { q(3 , 4); /* IN */ r('南'); } // END\n\nfn w( ) {}\n";
const edited = SOURCE.replace('fn a(', 'fn n(').replace("c('東')", 'k()');
const editedAgain = edited.replace('b(1 , 2)', 'm(1 , 2)').replace('fn d( )', 'fn e( )');

const EDITS: Readonly<Record<string, (root: any, edit: (draft: any, build: any) => void) => any>> = {
	'an edited copy': (root, edit) => root.$withEdits(edit),
	'an update': (root, edit) => {
		root.$update(edit);
		return root;
	}
};

const change = (draft: any, build: any): void => {
	const [fn] = draft.statements;
	fn.name = 'n';
	fn.body.statements[1].content.expression = build.callExpression({ function: build.identifier('k'), arguments: build.arguments() });
};
const changeAgain = (draft: any): void => {
	draft.statements[0].body.statements[0].content.expression.function = 'm';
	draft.statements[1].name = 'e';
};
const commentsOf = (root: any): readonly string[] => {
	const [fn] = root.statements();
	const entries = [fn.$trivia.leading(), fn.body().statements()[0].$trivia.trailing(), fn.$trivia.trailing()].flat();
	return entries.filter((entry) => typeof entry === 'object').map((comment) => String(comment).trim());
};

/** What `root` holds in its slots, without where that stood and what stands beside it. */
const valuesOf = (root: any): unknown => JSON.parse(JSON.stringify(snapshotOf(root), (key, value: unknown) => (key === '$_layout' ? undefined : value)));

describe.each(['object', 'arena'] as const)('in %s storage', (nodeStorage) => {
	describe.each(Object.entries(EDITS))('%s of a file that was read', (way, edit) => {
		it.each([false, true])('is whole after the file is gone, another one of its text still open: %s', async (open) => {
			using engine: any = await createEngine(rust, { nodeStorage });
			const other = open ? engine.parse(SOURCE) : undefined;
			const root = engine.parse(SOURCE);
			const next = edit(root, change);
			expect([String(next), String(next)]).toEqual([edited, edited]);
			expect(commentsOf(next)).toEqual(['/// docs', '/* in */', '// end']);
			if (next !== root) {
				expect(String(root)).toBe(SOURCE);
				engine.release(root);
			}
			const reads = Array.from({ length: 20 }, () => engine.parse(OTHER));
			expect([String(next), commentsOf(next).join('|')]).toEqual([edited, '/// docs|/* in */|// end']);
			const last = edit(next, changeAgain);
			expect([String(last), String(last)]).toEqual([editedAgain, editedAgain]);
			const fresh = engine.parse(editedAgain);
			expect(valuesOf(last)).toEqual(valuesOf(fresh));
			expect(reads.map(String)).toEqual(reads.map(() => OTHER));
			if (other !== undefined) expect([String(other), commentsOf(other)[1]]).toEqual([SOURCE, '/* in */']);
			for (const gone of new Set([...reads, fresh, next, last, ...(other === undefined ? [] : [other])])) engine.release(gone);
			if (nodeStorage === 'arena') expect(engine.diagnostics.arenaMemory().live, way).toBe(0);
		});
	});

	it('a query of a file that was read finds the same after prints that write it another way', async () => {
		using engine: any = await createEngine(rust, { nodeStorage });
		const root = engine.parse(SOURCE);
		const found = (): readonly unknown[] => {
			const { $descendants } = root.$query();
			const named = $descendants.ofType(engine.kinds.FunctionItem).where((slots: any) => slots.name.eq('d'));
			return [[...$descendants.ofType(engine.kinds.CallExpression)].map(String), [...named].map(String), JSON.stringify(root.$snapshot())];
		};
		const before = found();
		expect(before.slice(0, 2)).toEqual([['b(1 , 2)', "c('東')"], ['fn d( ) {}']]);
		expect(String(engine.render(root, { layout: { newline: '\r\n' } }))).toBe(SOURCE.replaceAll('\n', '\r\n'));
		expect(engine.diagnostics.renderTemplates(root)).not.toBe(SOURCE);
		expect(found()).toEqual(before);
		expect(String(root)).toBe(SOURCE);
	});
});
