import { join } from 'node:path';
import { grammarPackageDir, sittirDirOf } from '@sittir/codegen/grammars';
import { languageAt, upstreamWasmPath, type ParserLanguage, type TSNode } from '../validate/common.ts';

export async function upstreamLanguageOf(grammar: string): Promise<ParserLanguage> {
	const wasm = upstreamWasmPath(grammar);
	if (wasm === undefined) throw new Error(`no upstream parser for ${grammar}`);
	return languageAt(wasm);
}

export function ourLanguageOf(grammar: string): Promise<ParserLanguage> {
	return languageAt(join(sittirDirOf({ dir: grammarPackageDir(grammar) }), 'parser.wasm'));
}

export function namedSpans(root: TSNode, except: ReadonlySet<string> = new Set()): Set<string> {
	const spans = new Set<string>();
	const pending = [root];
	for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
		if (node.isNamed && !node.isError && !except.has(node.type) && !except.has(`${node.parent?.type}>${node.type}`)) spans.add(`${node.startIndex}-${node.endIndex}`);
		for (const child of node.children) if (child !== null) pending.push(child);
	}
	return spans;
}
