import type { ModuleImport, NamespaceMember, TypesItem } from './inputs/types.ts';
import { kindRefType } from './kind-discriminant.ts';
import { referencedTypeNames, wordsOf } from './type-expression.ts';

type Declared = Exclude<TypesItem, ModuleImport> | NamespaceMember;

export function referencedNames(items: readonly Declared[]): ReadonlySet<string> {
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
			case 'enum':
			case 'lookupTable':
				return;
		}
	};
	items.forEach(visit);
	return names;
}

export function usedImports(candidates: readonly ModuleImport[], used: ReadonlySet<string>): ModuleImport[] {
	return candidates.flatMap((candidate): ModuleImport[] => {
		if (candidate.kind === 'exportStar' || (candidate.kind === 'import' && candidate.reexport === true)) return [candidate];
		if (candidate.kind === 'namespaceImport') return used.has(candidate.name) ? [candidate] : [];
		const [first, ...rest] = candidate.specifiers.filter((spec) => used.has(spec.local ?? spec.name));
		return first === undefined ? [] : [{ ...candidate, specifiers: [first, ...rest] as const }];
	});
}
