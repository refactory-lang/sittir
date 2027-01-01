import { join } from 'node:path';
import { grammarPackageDir, semmetreeDirOf } from '@semmetree/codegen/grammars';
import { languageAt, type ParserLanguage, type TSNode } from '../validate/common.ts';

export function ourLanguageOf(grammar: string): Promise<ParserLanguage> {
	return languageAt(join(semmetreeDirOf({ dir: grammarPackageDir(grammar) }), 'parser.wasm'));
}

export interface NamedNode {
	readonly span: string;
	readonly type: string;
	readonly grammarType: string;
	readonly aliased: boolean;
	readonly parent: string | undefined;
}

export function namedNodes(root: TSNode): NamedNode[] {
	const nodes: NamedNode[] = [];
	const pending: [TSNode, string | undefined][] = [[root, undefined]];
	for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
		const [node, parent] = next;
		if (node.isNamed && !node.isError) nodes.push({ span: `${node.startIndex}-${node.endIndex}`, type: node.type, grammarType: node.grammarType, aliased: node.grammarId !== node.typeId, parent });
		for (const child of node.children) if (child !== null) pending.push([child, node.type]);
	}
	return nodes;
}

export function namedSpans(root: TSNode, except: ReadonlySet<string> = new Set()): Set<string> {
	return new Set(namedNodes(root).flatMap(({ span, type, parent }) => (except.has(type) || except.has(`${parent}>${type}`) ? [] : [span])));
}
