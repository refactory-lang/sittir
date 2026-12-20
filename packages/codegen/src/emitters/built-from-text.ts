import type { NodeMap } from '../compiler/types.ts';
import { EmitCollector, emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import { type AssembledAlias, type AssembledKeyword, type AssembledNode, type AssembledPattern, type AssembledPunctuation } from '../compiler/model/node-map.ts';
import { referencedKinds } from './shared.ts';
import { textLeafForm } from '../compiler/model/bare-text.ts';
import { type NodeInterior } from '../compiler/model/interior.ts';
import { leafReDeclaration } from './factories.ts';
import type { KindEnumEntry } from '../compiler/model/kind-discriminant.ts';

type LeafGuard = NonNullable<ReturnType<typeof leafReDeclaration>>;

export type BuiltFromText =
	| { readonly form: 'fixed'; readonly kind: string; readonly node: AssembledKeyword | AssembledPunctuation | AssembledAlias<AssembledKeyword | AssembledPunctuation> }
	| { readonly form: 'affixed'; readonly kind: string; readonly node: AssembledNode }
	| { readonly form: 'interior'; readonly kind: string; readonly node: AssembledNode; readonly interior: NodeInterior }
	| { readonly form: 'stored'; readonly kind: string; readonly node: AssembledPattern | AssembledAlias<AssembledPattern>; readonly pattern: RegExp; readonly guard: LeafGuard };

interface TextlessLeaf {
	readonly form: 'textless';
	readonly kind: string;
}

export interface BuiltFromTextCtx {
	readonly nodeMap: NodeMap;
	readonly kindEntries: readonly KindEnumEntry[];
	readonly referenced: ReadonlySet<string>;
	readonly layout: ReadonlySet<string>;
}

function builtFromTextOf(kind: string, node: AssembledNode, ctx: BuiltFromTextCtx): BuiltFromText | TextlessLeaf | undefined {
	const { nodeMap, kindEntries, referenced } = ctx;
	const form = textLeafForm(kind, node, nodeMap, kindEntries);
	switch (form?.form) {
		case 'fixed':
			return { form: 'fixed', kind, node: node as Extract<BuiltFromText, { form: 'fixed' }>['node'] };
		case 'affixed':
			return { form: 'affixed', kind, node };
		case 'interior':
			return { form: 'interior', kind, node, interior: form.interior };
		case 'pattern': {
			const guard = leafReDeclaration(kind, node);
			if (form.pattern === undefined || guard === undefined) return referenced.has(kind) ? { form: 'textless', kind } : undefined;
			return { form: 'stored', kind, node: node as Extract<BuiltFromText, { form: 'stored' }>['node'], pattern: form.pattern, guard };
		}
		default:
			return undefined;
	}
}

function classifiedLeaves(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): (BuiltFromText | TextlessLeaf)[] {
	const ctx = { nodeMap, kindEntries, referenced: referencedKinds(nodeMap), layout: nodeMap.layout };
	return [...nodeMap.nodes].flatMap(([kind, node]) => builtFromTextOf(kind, node, ctx) ?? []);
}

export function textlessLeafKinds(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string[] {
	return classifiedLeaves(nodeMap, kindEntries).flatMap((entry) => (entry.form === 'textless' ? [entry.kind] : []));
}

export function builtFromText(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): BuiltFromText[] {
	const collector = new EmitCollector('');
	const leaves = classifiedLeaves(nodeMap, kindEntries).flatMap(
		(entry) =>
			collector.guard(() => {
				if (entry.form === 'textless') {
					throw emitShapeFailure({
						code: 'leaf-without-text-pattern',
						ownerKind: entry.kind,
						message: `leaf registry: '${entry.kind}' has a factory but no text pattern`,
						proposal: `an external scanner token authors its shape in renderAs: renderAs: (_$) => ({ ${entry.kind}: <pattern or string> })`
					});
				}
				return [entry];
			}) ?? []
	);
	collector.assertClear();
	return leaves;
}

export function storedTextKinds(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): Extract<BuiltFromText, { form: 'stored' }>[] {
	return builtFromText(nodeMap, kindEntries).filter((entry): entry is Extract<BuiltFromText, { form: 'stored' }> => entry.form === 'stored');
}
