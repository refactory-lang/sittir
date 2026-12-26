import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import rust from '../src/index.ts';

const engine = await createEngine(rust);
const SOURCE = 'fn a() {}\nfn b() { let x = 1; }\n';

describe.each([
	['a shallow read', 1],
	['a deep read', Infinity]
])('a comment written in place below the root, on %s', (_, depth) => {
	it.fails('renders inside an empty block', () => {
		const root = engine.parse(SOURCE, { depth });
		const first = root.statements()[0]!;
		if (!engine.is.functionItem(first)) throw new Error('expected a function');
		const body = first.body();
		if (!engine.isEmptyNode(body)) throw new Error('expected an empty block');
		body.$update((draft) => {
			draft.$trivia.with({ inner: [engine.build.lineComment(' inside')] });
		});
		expect(root.$render()).toBe('fn a() {\n    // inside\n}\nfn b() { let x = 1; }\n');
	});

	it.fails('renders before a nested statement', () => {
		const root = engine.parse(SOURCE, { depth });
		const second = root.statements()[1]!;
		if (!engine.is.functionItem(second)) throw new Error('expected a function');
		const statement = second.body().statements()[0];
		if (statement === undefined || !engine.is.letDeclaration(statement)) throw new Error('expected a let declaration');
		statement.$update((draft) => {
			draft.$trivia.with({ leading: [engine.build.lineComment(' before')] });
		});
		expect(root.$render()).toBe('fn a() {}\nfn b() { // before\n    let x = 1; }\n');
	});

	it.fails('renders a comment written on a node a query reached as one written through the accessors', () => {
		const root = engine.parse(SOURCE, { depth });
		const viewed = Array.from(root.$query().$descendants).find((node) => engine.is.letDeclaration(node));
		if (viewed === undefined || !engine.is.letDeclaration(viewed)) throw new Error('expected a let declaration');
		viewed.$update((draft) => {
			draft.$trivia.with({ leading: [engine.build.lineComment(' before')] });
		});
		expect(root.$render()).toBe('fn a() {}\nfn b() { // before\n    let x = 1; }\n');
	});

	it('leaves an untouched file rendering its bytes', () => {
		expect(engine.parse(SOURCE, { depth }).$render()).toBe(SOURCE);
	});
});
