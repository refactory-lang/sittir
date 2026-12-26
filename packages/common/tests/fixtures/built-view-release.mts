// Run with `node --expose-gc --import tsx <objects|records>`:
// prints one JSON line reporting a built block's statement once nothing but
// the block names that statement, so the block's arena makes its views anew
// from the records. Reports whether the block's snapshot is unchanged, whether
// the statement's call is a node, its function leaf, what the call's `$with`
// builds, and a side written on the call. Then a parsed name, with a comment of
// its own, that only a built call names: its structure, whether the call holds
// it as a leaf placed at its own site, and the call's render. Then a parsed
// type name only a built call names: its kind and text, and the call's render.
// A child process, because a collection can only be forced under `--expose-gc`.
import { arenaRefOf } from '../../src/built-ref.ts';
import { sitedLeaf } from '../../src/node-data.ts';
import { isNode, nodeText, snapshotOf } from '../../src/utils.ts';
import { structureOf } from '../../../../examples/helpers.ts';
import rust from '../../../rust/src/index.ts';
import { TSKindId } from '../../../rust/src/kinds.ts';
import { functionItemOf, identifierOf, kindOf } from './function-item.mts';

if (typeof globalThis.gc !== 'function') throw new Error('run with --expose-gc');
const collect = globalThis.gc;

async function settle(): Promise<void> {
	for (let round = 0; round < 10; round += 1) {
		collect();
		await new Promise((resolve) => setTimeout(resolve, 25));
	}
}

async function engineOf(construction: string) {
	if (construction === 'objects') return rust.createEngine({ nodeStorage: 'object' });
	if (construction === 'records') return rust.createEngine();
	throw new Error('name the construction: objects or records');
}

const rs = await engineOf(process.argv[2] ?? '');
const b = rs.build;
const statement = (name: string) => b.expressionStatement(b.callExpression({ function: b.identifier(name), arguments: b.arguments() }));
const block = b.block({ statements: [statement('x')] }).$with.statements(statement('y'), ...b.block({ statements: [statement('x')] }).statements());
const attemptValue = (f: () => unknown): unknown => {
	try {
		return f();
	} catch (error) {
		return `throws: ${(error as Error).message.slice(0, 90)}`;
	}
};
const attempt = (f: () => unknown): string => String(attemptValue(f));
const snapshotText = () => attempt(() => JSON.stringify(snapshotOf(block)));
const before = snapshotText();
const named = b.callExpression({ function: identifierOf(functionItemOf(rs.parse('fn f /* kept */() {}\n'))), arguments: b.arguments() });
const typeItem = rs.parse('type A = Foo;\n').statements()[0];
if (typeof typeItem !== 'object' || typeItem.$type !== TSKindId.TypeItem) throw new Error(`expected a type item, got ${kindOf(typeItem)}`);
const typed = b.callExpression({
	// @ts-expect-error a type name is no expression: the call holds one on purpose
	function: typeItem.value(),
	arguments: b.arguments()
});
await settle();
const unchanged = snapshotText() === before;
const first = block.statements()[0];
if (typeof first !== 'object' || first.$type !== TSKindId.ExpressionStatement) throw new Error(`expected an expression statement, got ${kindOf(first)}`);
const content = first.content();
if (content.$type !== TSKindId.ExpressionStatementTerminated) throw new Error(`expected an expression with its semicolon, got ${kindOf(content)}`);
const call = content.expression();
if (typeof call !== 'object' || call.$type !== TSKindId.CallExpression) throw new Error(`expected a call expression, got ${kindOf(call)}`);
const node = isNode(call);
const leaf = attempt(() => rs.render(call.function()).toString());
let edited: ReturnType<typeof call.$with.function> | undefined;
const editing = attempt(() => (edited = call.$with.function(b.identifier('z'))));
const siding = attempt(() => call.$update((draft) => void draft.$trivia.with({ trailing: [b.blockComment(b.blockCommentRegular(' c '))] })));
const done = edited;
console.log(
	JSON.stringify({
		unchanged,
		node,
		leaf,
		edited: done === undefined ? editing : attempt(() => rs.render(done).toString()),
		editedBuilt: done !== undefined && arenaRefOf(done) !== undefined,
		sided: siding.startsWith('throws') ? siding : attempt(() => rs.render(block).toString()),
		parsedName: attemptValue(() => {
			const name = named.function();
			if (typeof name !== 'object') throw new Error(`expected a node, got ${kindOf(name)}`);
			return structureOf(snapshotOf(name));
		}),
		sited: attemptValue(() => {
			const name = named.function();
			if (typeof name !== 'object') throw new Error(`expected a node, got ${kindOf(name)}`);
			return sitedLeaf(name) !== undefined;
		}),
		namedRender: attempt(() => rs.render(named).toString()),
		typeName: attemptValue(() => {
			const name = typed.function();
			if (typeof name !== 'object') throw new Error(`expected a node, got ${kindOf(name)}`);
			return { $type: name.$type, $text: nodeText(name) };
		}),
		typedRender: attempt(() => rs.render(typed).toString())
	})
);
