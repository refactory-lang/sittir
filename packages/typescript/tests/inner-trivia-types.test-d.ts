/**
 * Type-level pins: only an empty form of a kind that has an inner gap offers `inner`; every other
 * node's `$trivia` is `leading` and `trailing`.
 *
 * Compile-time only: `pnpm --filter @sittir/typescript type-check`.
 */

import typescript from '../src/index.ts';
import type * as T from '../src/types.ts';
import { createEngine } from '@sittir/common';

const engine = await createEngine(typescript);

const placed = engine.build.awaitExpression(engine.build.identifier('a')).expression();
if (engine.is.identifier(placed)) {
	// @ts-expect-error a kind with no inner gap has no inner position
	placed.$trivia.inner();

	placed.$trivia.leading();
}

// @ts-expect-error a leaf builder's result holds no trivia until a builder places it
void engine.build.identifier('a').$trivia;

declare const parsedArgs: T.Arguments.Parsed;
// @ts-expect-error an edited node is never typed as an empty form, so it has no inner position
parsedArgs.$with.elements().$trivia.inner();
parsedArgs.$with.elements().$trivia.leading();

declare const plainNarrowed: T.StatementBlock & { readonly $type: T.StatementBlock['$type'] };
if (engine.isEmptyNode(plainNarrowed)) plainNarrowed.$trivia.with({ inner: [engine.build.commentLine(' TODO')] }) satisfies T.EmptyStatementBlock;

declare const boundNarrowed: T.StatementBlock.Bound & { readonly $type: T.StatementBlock['$type'] };
if (engine.isEmptyNode(boundNarrowed)) boundNarrowed.$trivia.with({ inner: [engine.build.commentLine(' TODO')] }) satisfies T.EmptyStatementBlock;

declare const parsedNarrowed: T.StatementBlock.Parsed & { readonly $type: T.StatementBlock['$type'] };
if (engine.isEmptyNode(parsedNarrowed)) parsedNarrowed.$trivia.with({ inner: [engine.build.commentLine(' TODO')] }) satisfies T.EmptyStatementBlock.Parsed;

declare const tagged: T.StatementBlock.Bound & { readonly reviewTag: 'tracked' };
if (engine.isEmptyNode(tagged)) {
	tagged.reviewTag satisfies 'tracked';
	tagged.$update((draft) => {
		draft.$trivia.with({ inner: [engine.build.commentLine(' TODO')] });
	});
}
