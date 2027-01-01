/**
 * Type-level pins for inner trivia: only a node that realizes empty takes
 * inner entries, and the engine's `isEmptyNode` narrows a node to that form.
 *
 * Compile-time only: `pnpm --filter @semmetree/rust type-check`.
 */

import { type Arguments, type Block, type EmptyBlock, type EmptyMatchBlock } from '@semmetree/rust';
import rust from '@semmetree/rust';
import { createEngine } from '@semmetree/common';

const rs = await createEngine(rust);

const block: EmptyBlock = rs.build.block().$trivia.with({ inner: [rs.build.lineComment(' TODO')] });
block.$trivia.inner() satisfies readonly unknown[];

const matchBlock: EmptyMatchBlock = rs.build.matchBlock();
matchBlock.$trivia.with({ inner: [rs.build.lineComment(' TODO')] }) satisfies EmptyMatchBlock;

// A factory with arguments may build children, so it gives the plain form.
// @ts-expect-error a block with an expression has no inner gap
rs.build.block({ trailingExpression: rs.build.integerLiteral('1') }).$trivia.inner();

declare const parsed: Block;
// @ts-expect-error a block read from source is not known to be empty
parsed.$trivia.with({ inner: [rs.build.lineComment(' TODO')] });
if (rs.isEmptyNode(parsed)) parsed.$trivia.with({ inner: [rs.build.lineComment(' TODO')] }) satisfies EmptyBlock;

const item = rs.parse('fn a() {}\n').statements()[0]!;
if (rs.is.functionItem(item)) {
	const body = item.body();
	// @ts-expect-error a block an accessor returns is not known to be empty
	body.$trivia.with({ inner: [rs.build.lineComment(' TODO')] });
	if (rs.isEmptyNode(body)) body.$trivia.with({ inner: [rs.build.lineComment(' TODO')] });
	body.$update((draft) => {
		draft.$trivia.inner = [rs.build.lineComment(' TODO')];
	});
}

// @ts-expect-error a kind that never realizes empty has no isEmptyNode overload
rs.isEmptyNode(rs.build.functionItem({ name: 'f', parameters: rs.build.parameters(), body: rs.build.block() }));

const placed = rs.build.awaitExpression(rs.build.identifier('a')).expression();
if (rs.is.identifier(placed)) {
	placed.$trivia.leading();

	// @ts-expect-error $trivia is its positions; the node is not callable
	placed.$trivia(rs.build.lineComment(' c'));

	// @ts-expect-error a kind with no inner gap has no inner position
	placed.$trivia.inner();
}

// @ts-expect-error a leaf builder's result holds no trivia until a builder places it
void rs.build.identifier('a').$trivia;

declare const parsedArgs: Arguments.Parsed;
// @ts-expect-error an edited node is never typed as an empty form, so it has no inner position
parsedArgs.$with.elements().$trivia.inner();
parsedArgs.$with.elements().$trivia.leading();
