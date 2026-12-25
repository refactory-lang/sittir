import { afterEach, describe, expect, it } from 'vitest';
import rust from '../../rust/src/index.ts';
import { updateDraft, withDraft } from '../src/with-draft.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const SOURCE = 'type A = (V<u8>, i32 /* i */, W<u8>, i32 /* j */);\n';
const tupleOf = (root: any): any => root.statements()[0].value();
const named = (item: any, name: string): any => item.$with.type(name);

const TREES: Readonly<Record<string, (engine: any) => any>> = {
	parsed: (engine) => engine.parse(SOURCE),
	built: (engine) => {
		const { build } = engine;
		const generic = (type: string): unknown => build.genericType({ type, typeArguments: build.typeArguments('u8') });
		const int = tupleOf(engine.parse('type A = (V, i32);\n')).elements()[1];
		const noted = withDraft(build.tupleType(generic('V'), int, generic('W'), int), (draft: any) => {
			draft.elements[1].$trivia.with({ trailing: ['/* i */'] });
			draft.elements[3].$trivia.with({ trailing: ['/* j */'] });
		});
		return build.sourceFile({ statements: [build.typeItem({ name: 'A', value: noted })] });
	}
};

describe.each(['object', 'arena'] as const)('a keyword beside an edited item keeps its comment, in %s storage', (nodeStorage) => {
	let engine: any;
	afterEach(() => engine?.dispose());

	describe.each(Object.keys(TREES))('in a %s tree', (made) => {
		const open = async (): Promise<any> => {
			engine = await rust.createEngine({ nodeStorage });
			return TREES[made]!(engine);
		};

		const SETTERS: Readonly<Record<string, (tuple: any, items: readonly unknown[]) => unknown>> = {
			'its setter': (tuple, items) => tuple.$with.elements(...items),
			'a draft': (tuple, items) => withDraft(tuple, (draft: any) => void (draft.elements = items))
		};

		it.each(Object.entries(SETTERS))('when edited items are given in another order to %s', async (_, set) => {
			const tuple = tupleOf(await open());
			const [v, i, w, j] = tuple.elements();
			const [x, y] = [named(v, 'X'), named(w, 'Y')];
			expect(String(set(tuple, [y, j, x, i]))).toBe('(Y<u8>, i32 /* j */, X<u8>, i32 /* i */)');
			expect(String(set(tuple, [y, j]))).toBe('(Y<u8>, i32 /* j */)');
			expect(String(set(tuple, [x, i, y]))).toBe('(X<u8>, i32 /* i */, Y<u8>)');
			expect(String(set(tuple, [w, j, x, i]))).toBe('(W<u8>, i32 /* j */, X<u8>, i32 /* i */)');
		});

		it('when an item is edited twice, or two edits of it are given', async () => {
			const tuple = tupleOf(await open());
			const [v, i, w, j] = tuple.elements();
			const once = named(w, 'Y');
			expect(String(tuple.$with.elements(named(once, 'Z'), j, named(v, 'X'), i))).toBe('(Z<u8>, i32 /* j */, X<u8>, i32 /* i */)');
			expect(String(tuple.$with.elements(once, j, named(w, 'Z'), i))).toBe('(Y<u8>, i32 /* j */, Z<u8>, i32 /* i */)');
			expect(String(tuple.$with.elements(once, j, once, i))).toBe('(Y<u8>, i32 /* j */, Y<u8>, i32 /* i */)');
		});

		it('when an edited item was placed and is edited again', async () => {
			const tuple = tupleOf(await open());
			const [v, i, w, j] = tuple.elements();
			const x = named(v, 'X');
			const next = tuple.$with.elements(x, i, w, j);
			const [placed, first, other, second] = next.elements();
			expect(String(next.$with.elements(named(other, 'Y'), second, named(placed, 'Z'), first))).toBe('(Y<u8>, i32 /* j */, Z<u8>, i32 /* i */)');
			expect(String(next.$with.elements(named(other, 'Y'), second, named(x, 'Z'), first))).toBe('(Y<u8>, i32 /* j */, Z<u8>, i32 /* i */)');
		});

		it.runIf(made === 'built')('when the item an edit was made from was changed in the meantime', async () => {
			const root = await open();
			const y = named(tupleOf(root).elements()[2], 'Y');
			updateDraft(root, (draft: any, build: any) => void (draft.statements[0].value.elements[2].type = build.identifier('X')));
			const tuple = tupleOf(root);
			expect(String(tuple.$with.elements(y, tuple.elements()[3]))).toBe('(Y<u8>, i32 /* j */)');
		});

		it('when a draft edits items and moves them', async () => {
			const root = await open();
			const move = (draft: any, build: any): void => {
				const [v, i, w, j] = draft.elements;
				v.type = build.identifier('X');
				w.type = build.identifier('Y');
				draft.elements = [w, j, v, i];
			};
			const printed = '(Y<u8>, i32 /* j */, X<u8>, i32 /* i */)';
			expect(String(withDraft(tupleOf(root), move))).toBe(printed);
			updateDraft(root, (draft: any, build: any) => move(draft.statements[0].value, build));
			expect(String(root).trim()).toBe(`type A = ${printed};`);
		});

		it('when a draft puts the same keyword in the place of one', async () => {
			const tuple = tupleOf(await open());
			const int = tuple.elements()[1];
			const change = (edit: (elements: any) => void): string => String(withDraft(tuple, (draft: any) => edit(draft.elements)));
			expect(change((elements) => void (elements[3] = int))).toBe('(V<u8>, i32 /* i */, W<u8>, i32 /* j */)');
			expect(change((elements) => void elements.splice(0, 2, int))).toBe('(i32 /* i */, W<u8>, i32 /* j */)');
			expect(change((elements) => void elements.push(elements[1]))).toBe('(V<u8>, i32 /* i */, W<u8>, i32 /* j */, i32 /* i */)');
			expect(change((elements) => void elements.reverse())).toBe('(i32 /* j */, W<u8>, i32 /* i */, V<u8>)');
		});
	});
});
