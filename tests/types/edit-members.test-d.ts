/**
 * The members that edit a node: `$withEdits(callback)` beside `$with`'s setters, `$update(callback)` on every node of a tree, and
 * `$trivia.with(sides)` on every node that holds sides but a leaf. The callback's `draft` and `build` get their types
 * from the node they are called on, on a union of kinds, a narrowed node, an optional branch and what a setter returns
 * alike. Each marked line is refused for the reason it gives.
 *
 * Compile-time only: `pnpm run type-check:cross-language`.
 */

import type { Draft, DraftBuilders, Engine } from '@sittir/types';
import type { ExecStatement, PythonAPI } from '@sittir/python';
import type { FunctionItem, Identifier, LineComment, RustAPI, SourceFile, StructItem } from '@sittir/rust';
import type { EmptyStatementBlock, StatementBlock } from '@sittir/typescript';

declare const rust: Engine<RustAPI>;
declare const fn: FunctionItem.Parsed;
declare const built: FunctionItem.Bound;
declare const item: FunctionItem.Parsed | StructItem.Parsed;
declare const file: SourceFile.Parsed;
declare const exec: ExecStatement.Parsed;
declare const name: Identifier.Parsed;
declare const block: StatementBlock.Parsed;
declare const comment: LineComment.Parsed;

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
declare function same<T extends true>(): T;
type RustBuild = DraftBuilders<Engine<RustAPI>['build']>;
type PythonBuild = DraftBuilders<Engine<PythonAPI>['build']>;

const copied = fn.$withEdits((draft, build) => {
	same<Same<typeof draft, Draft<FunctionItem.Parsed>>>();
	same<Same<typeof build, RustBuild>>();
	draft.name = 'renamed';
	draft.body.statements.pop();
});
same<Same<typeof copied, FunctionItem.Bound>>();
const updated = fn.$update((draft, build) => {
	same<Same<typeof draft, Draft<FunctionItem.Parsed>>>();
	same<Same<typeof build, RustBuild>>();
	draft.name = build.identifier('current');
});
same<Same<typeof updated, void>>();
built.$withEdits((draft) => void (draft.name = 'renamed')).$with.name(rust.build.identifier('again'));
built.$update((draft) => void (draft.async = true));

const either = item.$withEdits((draft) => {
	same<Same<typeof draft, Draft<FunctionItem.Parsed | StructItem.Parsed>>>();
	if (draft.$type === rust.kinds.FunctionItem) draft.name = 'f';
	else draft.name = 'S';
});
same<Same<typeof either, FunctionItem.Bound | StructItem.Bound>>();
item.$update((draft) => same<Same<typeof draft, Draft<FunctionItem.Parsed | StructItem.Parsed>>>());

const call = rust.build.callExpression({ function: rust.build.identifier('f'), arguments: rust.build.arguments() });
call.$withEdits((draft, build) => {
	same<Same<typeof build, RustBuild>>();
	draft.function = build.identifier('g');
	draft.arguments.push(build.identifier('x'));
});
call.$update((draft) => void draft.arguments.pop());

exec.$withEdits((draft, build) => {
	same<Same<typeof build, PythonBuild>>();
	void draft.$type;
});
exec.$update((draft) => void draft.$trivia.leading());

const renamed = fn.$with.name(rust.build.identifier('g'));
renamed.$withEdits((draft) => void (draft.name = 'h'));
renamed.$update((draft) => void (draft.name = 'h'));
built.$with.name(rust.build.identifier('g')).$withEdits((draft) => void (draft.name = 'h'));
file.$with.statements().$update((draft) => void draft.statements.push(fn));
comment.$withEdits((draft) => void draft.$type) satisfies LineComment.Bound;
// @ts-expect-error $with is the object of setters; a callback goes to $withEdits
fn.$with(() => undefined);

name.$update((draft) => {
	const spelled: string = draft.text;
	draft.text = `${spelled}1`;
	draft.$trivia.with({ leading: ['/* c */'] });
	return spelled;
});
// @ts-expect-error a leaf has no slot to set, so no $with
void name.$with;
// @ts-expect-error a leaf has no slot to set, so no $withEdits
void name.$withEdits;
// @ts-expect-error a leaf's sides change through $update
name.$trivia.with({ leading: [] });
name.$trivia.leading();

const lone = rust.build.identifier('x');
const relabelled = lone.$update((draft) => {
	const kind: typeof rust.kinds.Identifier = draft.$type;
	draft.text += '1';
	draft.$trivia.with({ leading: ['/* c */'] });
	// @ts-expect-error a leaf's text is a string
	draft.text = kind;
	// @ts-expect-error the kind of a part does not change
	draft.$type = kind;
});
same<Same<typeof relabelled, void>>();
// @ts-expect-error a built leaf's kind is read
lone.$type = rust.kinds.Identifier;
// @ts-expect-error a built leaf's text changes through $update
lone.$text = () => 'x';
// @ts-expect-error a leaf built on its own holds no comments
void lone.$trivia;
// @ts-expect-error a leaf has no slot to set, so no $withEdits
void lone.$withEdits;

fn.$trivia.with({ leading: ['// c'], trailing: [] }) satisfies FunctionItem.Parsed;
fn.$trivia.with({});
// @ts-expect-error a function has no inner side
fn.$trivia.with({ inner: [] });
// @ts-expect-error a side is an array of entries
fn.$trivia.with({ leading: '// c' });
declare const empty: EmptyStatementBlock.Parsed;
empty.$trivia.with({ inner: ['/* TODO */'] }) satisfies EmptyStatementBlock.Parsed;
block.$trivia.with({ leading: [] });

// @ts-expect-error a callback has finished when it returns
fn.$withEdits(async (draft) => void (draft.name = 'x'));
// @ts-expect-error a callback has finished when it returns
fn.$update((draft) => Promise.resolve(draft));
