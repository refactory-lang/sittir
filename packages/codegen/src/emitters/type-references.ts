import type { ModuleImport, NamespaceMember, TypesItem } from './inputs/types.ts';
import { kindRefType } from './kind-discriminant.ts';
import { referencedTypeNames, wordsOf } from './type-expression.ts';
import { referencedValueNames } from './value-expression.ts';
import { ANY_BUILDERS_TYPE } from './overlays/module.ts';

type Declared = Exclude<TypesItem, ModuleImport> | NamespaceMember;

export function referencedNames(items: readonly Declared[], text: readonly string[] = []): ReadonlySet<string> {
	const names = new Set<string>();
	const visit = (item: Declared): void => {
		switch (item.kind) {
			case 'typeAlias':
				referencedTypeNames(item.type).forEach((name) => names.add(name));
				for (const parameter of item.typeParameters ?? []) if (parameter.constraint !== undefined) referencedTypeNames(parameter.constraint).forEach((name) => names.add(name));
				return;
			case 'interface':
				for (const type of item.extends ?? []) referencedTypeNames(type).forEach((name) => names.add(name));
				for (const member of item.members) referencedTypeNames({ kind: 'objectType', members: [member] }).forEach((name) => names.add(name));
				for (const text of item.verbatimMembers ?? []) wordsOf(text).forEach((name) => names.add(name));
				return;
			case 'namespace':
				item.members.forEach(visit);
				return;
			case 'kindNameReader':
				names.add('TSKindId');
				for (const entry of item.cases) referencedTypeNames(kindRefType(entry.ref)).forEach((name) => names.add(name));
				return;
			case 'builderNamespace':
				names.add(item.interface);
				names.add(ANY_BUILDERS_TYPE);
				for (const decl of item.decls) {
					referencedTypeNames(decl.type).forEach((name) => names.add(name));
					referencedValueNames(decl.value).forEach((name) => names.add(name));
				}
				referencedValueNames(item.returns).forEach((name) => names.add(name));
				return;
			case 'constant':
				referencedTypeNames(item.type).forEach((name) => names.add(name));
				referencedValueNames(item.value).forEach((name) => names.add(name));
				return;
			case 'enum':
			case 'lookupTable':
				return;
		}
	};
	items.forEach(visit);
	for (const line of text) wordsOf(line).forEach((name) => names.add(name));
	return names;
}

export function usedImports(candidates: readonly ModuleImport[], referenced: ReadonlySet<string>): ModuleImport[] {
	const used = new Set([...referenced, ...candidates.flatMap((candidate) => (candidate.kind === 'exportTypes' ? candidate.names : []))]);
	return candidates.flatMap((candidate): ModuleImport[] => {
		if (candidate.kind === 'exportStar' || candidate.kind === 'exportTypes' || candidate.kind === 'exportFrom' || (candidate.kind === 'import' && candidate.reexport === true)) return [candidate];
		if (candidate.kind === 'namespaceImport') return used.has(candidate.name) ? [candidate] : [];
		const [first, ...rest] = candidate.specifiers.filter((spec) => used.has(spec.local ?? spec.name));
		return first === undefined ? [] : [{ ...candidate, specifiers: [first, ...rest] as const }];
	});
}
