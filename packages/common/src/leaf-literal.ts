import { currentHandle, renderText, type EngineHandle } from './engine-scope.ts';
import { refuseReleasedLeaf } from './built-ref.ts';
import { HANDLE, LEAF_TEXT, RELEASE_COUNT, type LeafHandle } from './handle.ts';
import { Source } from './source.ts';
import { SOURCE } from './source-stamp.ts';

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

export class LeafLiteral {
	readonly $type: number;
	readonly $text: () => string;
	[LEAF_TEXT]: string;
	[HANDLE]: EngineHandle | undefined;
	[SOURCE]: Source;

	constructor(type: number, text: string, handle: EngineHandle | undefined) {
		this.$type = type;
		this.$text = leafText;
		this[LEAF_TEXT] = text;
		this[HANDLE] = handle;
		this[SOURCE] = Source.Factory;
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
}

export function leafLiteral(type: number, text: string, handle: EngineHandle | undefined = currentHandle()): LeafLiteral {
	return Object.freeze(new LeafLiteral(type, text, handle));
}
