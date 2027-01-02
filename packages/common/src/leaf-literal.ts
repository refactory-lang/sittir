import { currentHandle, editorsOf, renderText, type EngineHandle } from './engine-scope.ts';
import { refuseReleasedLeaf } from './built-ref.ts';
import { calledOn, HANDLE, LEAF_TEXT, RELEASE_COUNT, type LeafHandle, type RouteStep } from './handle.ts';
import { NODE_BRAND } from './node-brand.ts';

export function leafText(this: LeafHandle): string {
	const literal = (this as { readonly [LEAF_TEXT]?: string })[LEAF_TEXT];
	if (literal !== undefined) return literal;
	const arena = this.$tree.arena;
	if (arena === undefined) throw new Error('a leaf handle names no built arena');
	if (this[RELEASE_COUNT] !== arena.releaseCount) {
		refuseReleasedLeaf(this, arena);
		return arena.textOfBuilt(this.$textRef);
	}
	return arena.textOfBuilt(this.$textRef);
}

export interface LeafPlace {
	readonly holder: object;
	readonly at: number | string | readonly RouteStep[];
	readonly item: number;
}

export let placeOf: (leaf: LeafLiteral) => LeafPlace | undefined;
export let isPlaced: (leaf: LeafLiteral) => boolean;
export let notePlace: (leaf: LeafLiteral, holder: object | undefined, at: LeafPlace['at'], item: number) => void;

export class LeafLiteral {
	static {
		placeOf = (leaf) => (leaf.#holder === undefined ? undefined : { holder: leaf.#holder, at: leaf.#at, item: leaf.#item });
		isPlaced = (leaf) => leaf.#holder !== undefined;
		notePlace = (leaf, holder, at, item) => {
			leaf.#holder = holder;
			leaf.#at = at;
			leaf.#item = item;
		};
	}

	readonly $type: number;
	readonly $text: () => string;
	[LEAF_TEXT]: string;
	[HANDLE]: EngineHandle | undefined;
	#holder: object | undefined = undefined;
	#at: LeafPlace['at'] = 0;
	#item = -1;

	constructor(type: number, text: string, handle: EngineHandle | undefined) {
		this.$type = type;
		this.$text = leafText;
		this[LEAF_TEXT] = text;
		this[HANDLE] = handle;
	}

	get [NODE_BRAND](): true {
		return true;
	}

	$render(): string {
		return renderText(this[HANDLE], this);
	}

	toString(): string {
		return this.$render();
	}

	$engine(): EngineHandle['current'] | undefined {
		return this[HANDLE]?.current;
	}

	$update(callback: unknown): void {
		const leaf = calledOn<LeafLiteral>(this, '$update');
		editorsOf(leaf[HANDLE]).updateDraft(leaf, callback);
	}
}

export class WordLiteral extends LeafLiteral {}

export function leafLiteral(type: number, text: string, handle: EngineHandle | undefined = currentHandle()): LeafLiteral {
	return new LeafLiteral(type, text, handle);
}
