import { ERROR_KIND_ID } from './error-kind.ts';
import { handleDispose, OWN_LINK, RECEIVER, receiverOf, type Received, type RecordHandle, type RecordPosition } from './handle.ts';
import { nodeEquals } from './equals.ts';
import { refuseJSON } from './json-refusal.ts';
import type { TreeHandle } from './read.ts';
import { positionWords } from './record-view.ts';
import type { WrapNode } from './stored-slot.ts';
import { handleEngine, handleOf, handleQuery, handleRender, handleSnapshot, handleToString, handleUpdate, triviaSide } from './utils.ts';

function errorText(this: RecordHandle): string {
	return this.$tree.arena!.errorText(this);
}

function leading(this: Received<RecordPosition>, ...items: unknown[]): unknown {
	const node = receiverOf(this, '$trivia.leading');
	return triviaSide(node, handleOf(node), 'leading', items);
}

function trailing(this: Received<RecordPosition>, ...items: unknown[]): unknown {
	const node = receiverOf(this, '$trivia.trailing');
	return triviaSide(node, handleOf(node), 'trailing', items);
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
		$words: positionWords(data),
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
	node.$trivia = { leading, trailing, [RECEIVER]: node };
	return node;
}

export function viewingErrors(wrap: WrapNode): WrapNode {
	return (data, tree) => ((data as RecordPosition).$type === ERROR_KIND_ID ? viewError(data as RecordPosition, tree) : wrap(data, tree));
}
