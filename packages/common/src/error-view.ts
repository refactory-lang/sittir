import { ERROR_KIND_ID } from './error-kind.ts';
import { handleDispose, OWN_LINK, RECEIVER, type RecordHandle, type RecordPosition } from './handle.ts';
import { nodeEquals } from './equals.ts';
import { refuseJSON } from './json-refusal.ts';
import type { TreeHandle } from './read.ts';
import { positionAllocation } from './record-view.ts';
import type { WrapNode } from './stored-slot.ts';
import { handleEngine, handleQuery, handleRender, handleSnapshot, handleToString, handleUpdate, triviaLeading, triviaTrailing } from './utils.ts';

function errorText(this: RecordHandle): string {
	return this.$tree.arena!.errorText(this);
}

function viewError(data: RecordPosition, tree: TreeHandle): object {
	const root = data.$cellWord === OWN_LINK && data.$_layout !== undefined;
	const node = {
		$type: ERROR_KIND_ID,
		$tree: tree,
		$at: data.$at,
		$link: data.$link,
		$cellWord: data.$cellWord,
		$item: data.$item,
		$allocation: positionAllocation(data),
		$cache: undefined,
		$_layout: data.$_layout,
		$errors: (data as { readonly $errors?: unknown }).$errors,
		$text: errorText,
		$render: handleRender,
		toString: handleToString,
		toJSON: refuseJSON,
		$equals: nodeEquals,
		$trivia: undefined as unknown as object,
		$query: root ? handleQuery : undefined,
		$snapshot: root ? handleSnapshot : undefined,
		$engine: handleEngine,
		$update: handleUpdate,
		[Symbol.dispose]: handleDispose
	};
	node.$trivia = { leading: triviaLeading, trailing: triviaTrailing, [RECEIVER]: node };
	return node;
}

export function viewingErrors(wrap: WrapNode): WrapNode {
	return (data, tree) => ((data as RecordPosition).$type === ERROR_KIND_ID ? viewError(data as RecordPosition, tree) : wrap(data, tree));
}
