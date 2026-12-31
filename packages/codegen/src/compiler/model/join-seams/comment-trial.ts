import type * as TS from 'web-tree-sitter';
import type { GrammarView } from './grammar-view.ts';
import { type ParseOracle, sameTree } from './oracle.ts';

export interface CommentSample {
	readonly kind: string;
	readonly text: string;
}

function extrasIn(root: TS.Node, into: Map<string, string>, kinds: ReadonlySet<string>): void {
	const stack: TS.Node[] = [root];
	while (stack.length > 0) {
		const node = stack.pop()!;
		if (node.isExtra) {
			if (kinds.has(node.grammarType) && !into.has(node.grammarType)) into.set(node.grammarType, node.text);
			continue;
		}
		for (let k = node.childCount - 1; k >= 0; k--) stack.push(node.child(k)!);
	}
}

export function commentSamplesOf(view: GrammarView, corpus: readonly string[], oracle: ParseOracle, endsLine: (kind: string) => boolean): readonly CommentSample[] {
	const kinds = view.namedExtras;
	const texts = new Map<string, string>();
	for (const kind of kinds) {
		const text = view.sampleStartingWith({ type: 'SYMBOL', name: kind }, '');
		if (text !== undefined) texts.set(kind, text);
	}
	const unsampled = new Set([...kinds].filter((kind) => !texts.has(kind)));
	for (const source of unsampled.size === 0 ? [] : corpus) {
		using tree = oracle.parse(source);
		extrasIn(tree.root, texts, unsampled);
	}
	return [...texts].map(([kind, text]) => ({ kind, text: endsLine(kind) ? `${text.trimEnd()}\n` : text }));
}

function extraAt(root: TS.Node, at: number, kind: string): boolean {
	const stack: TS.Node[] = [root];
	while (stack.length > 0) {
		const node = stack.pop()!;
		if (node.isExtra) {
			if (node.startIndex === at && node.grammarType === kind) return true;
			continue;
		}
		if (node.startIndex <= at && node.endIndex >= at) for (let k = 0; k < node.childCount; k++) stack.push(node.child(k)!);
	}
	return false;
}

export function commentsReadAt(oracle: ParseOracle, samples: readonly CommentSample[], source: string, original: TS.Node, at: number): readonly string[] {
	return samples.flatMap(({ kind, text }) => {
		using tree = oracle.parse(`${source.slice(0, at)}${text}${source.slice(at)}`);
		return !tree.root.hasError && extraAt(tree.root, at, kind) && sameTree(tree.root, original, (node) => !node.isExtra) ? [kind] : [];
	});
}
