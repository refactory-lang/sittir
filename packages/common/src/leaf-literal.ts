import { currentHandle, renderText, type EngineHandle } from './engine-scope.ts';
import { refuseReleasedLeaf } from './built-ref.ts';
import { HANDLE, LEAF_TEXT, RELEASE_COUNT, type Held, type LeafHandle } from './handle.ts';
import { Source } from './source.ts';
import { SOURCE } from './source-stamp.ts';

export const LEAF_VIEW: unique symbol = Symbol('sittir.leafView');
export const LEAF_LITERAL: unique symbol = Symbol('sittir.leafLiteral');
export const LEAF_HOLDER: unique symbol = Symbol('sittir.leafHolder');

export type LeafView = (literal: LeafLiteral, holder: Held) => object;

export interface HeldLeaf {
	readonly [LEAF_LITERAL]: LeafLiteral;
	readonly [LEAF_HOLDER]: object;
}

export interface LeafLiteral {
	readonly $type: number;
	$text(): string;
	$render(): string;
	$engine(): unknown;
	readonly [LEAF_TEXT]: string;
	readonly [HANDLE]: EngineHandle | undefined;
	readonly [LEAF_VIEW]: LeafView | undefined;
	readonly [LEAF_LITERAL]: LeafLiteral;
}

export function viewOfLiteral(value: unknown, holder: object): unknown {
	if (typeof value !== 'object' || value === null) return value;
	const leaf = value as Partial<HeldLeaf>;
	const literal = leaf[LEAF_LITERAL];
	if (literal === undefined || leaf[LEAF_HOLDER] === holder) return value;
	const view = literal[LEAF_VIEW];
	if (view === undefined) return literal;
	const made = view(literal, holder as Held) as { $_layout?: unknown };
	const { $_layout: sides } = value as { readonly $_layout?: unknown };
	if (sides !== undefined) made.$_layout = sides;
	return made;
}

export function heldLeafLiteral(value: unknown, holder: object): LeafLiteral | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	const leaf = value as Partial<HeldLeaf>;
	return leaf[LEAF_HOLDER] === holder ? leaf[LEAF_LITERAL] : undefined;
}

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

function literalRender(this: LeafLiteral): string {
	return renderText(this[HANDLE], this);
}

function literalEngine(this: LeafLiteral): EngineHandle['current'] | undefined {
	return this[HANDLE]?.current;
}

export function leafLiteral(type: number, text: string, view?: LeafView, handle: EngineHandle | undefined = currentHandle()): LeafLiteral {
	const literal = {
		$type: type,
		$text: leafText,
		$render: literalRender,
		$engine: literalEngine,
		[LEAF_TEXT]: text,
		[HANDLE]: handle,
		[LEAF_VIEW]: view,
		[LEAF_LITERAL]: undefined as unknown as LeafLiteral,
		[SOURCE]: Source.Factory
	};
	literal[LEAF_LITERAL] = literal as LeafLiteral;
	return Object.freeze(literal) as LeafLiteral;
}
