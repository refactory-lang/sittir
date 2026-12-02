import { currentHandle, renderText, type EngineHandle } from './engine-scope.ts';
import { HANDLE, LEAF_TEXT } from './handle.ts';
import { Source } from './source.ts';
import { SOURCE } from './source-stamp.ts';

export const LEAF_VIEW: unique symbol = Symbol('sittir.leafView');
export const LEAF_LITERAL: unique symbol = Symbol('sittir.leafLiteral');
export const LEAF_HOLDER: unique symbol = Symbol('sittir.leafHolder');

export type LeafView = (literal: LeafLiteral, holder: object, handle: EngineHandle | undefined, text: string) => object;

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
	return view === undefined ? literal : view(literal, holder, literal[HANDLE], literal[LEAF_TEXT]);
}

export function heldLeafLiteral(value: unknown, holder: object): LeafLiteral | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	const leaf = value as Partial<HeldLeaf>;
	return leaf[LEAF_HOLDER] === holder ? leaf[LEAF_LITERAL] : undefined;
}

function literalText(this: LeafLiteral): string {
	return this[LEAF_TEXT];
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
		$text: literalText,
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
