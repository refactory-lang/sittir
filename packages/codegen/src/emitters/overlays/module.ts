import { asciiJson } from '../../util/generated-source.ts';
import type { PropertySignature, TypeExpression } from '../inputs/type-expression.ts';
import type { ObjectValueMember, ValueExpression } from '../inputs/value-expression.ts';
import { genericType, intersectionType, literalType, lookupType, objectType, propertyName, typeIdentifier, typeofType } from '../type-expression.ts';
import { callValue, dottedValue, memberValue, nameValue, objectValue, stringValue } from '../value-expression.ts';

export const BUILDER_SURFACES = ['loose', 'strict'] as const;
export type BuilderSurface = (typeof BUILDER_SURFACES)[number];

export const BUILDER_MODES = [
	{ mode: 'default', surface: 'loose', alias: 'looseIr' },
	{ mode: 'strict', surface: 'strict', alias: 'strictIr' }
] as const satisfies readonly { readonly mode: string; readonly surface: BuilderSurface; readonly alias: string }[];

export function irModuleOf(surface: BuilderSurface): string {
	return surface === 'loose' ? 'ir' : 'ir-strict';
}

const IMPORT_BINDERS = /^import\s+(?:type\s+)?(?:\*\s+as\s+(\w+)|\{([^}]*)\})\s+from/;

function importIsUsed(importLine: string, body: string): boolean {
	const m = IMPORT_BINDERS.exec(importLine);
	if (m === null) return true;
	const namespaceBinder = m[1];
	if (namespaceBinder !== undefined) return new RegExp(`\\b${namespaceBinder}\\.`).test(body);
	const named = (m[2] ?? '').split(',').map(
		(n) =>
			n
				.trim()
				.split(/\s+as\s+/)
				.pop()
				?.trim() ?? ''
	);
	return named.some((n) => n.length > 0 && new RegExp(`\\b${n}\\b`).test(body));
}

export function usedImports(imports: readonly string[], body: readonly string[]): string[] {
	const source = body.join('\n');
	return imports.filter((line) => importIsUsed(line, source));
}

export interface Ref {
	readonly value: ValueExpression;
	readonly type: TypeExpression;
	readonly usesBuilders: boolean;
	readonly refs: readonly string[];
	readonly local?: string;
	readonly members?: ReadonlyMap<string, Ref>;
	readonly spreads?: readonly Ref[];
}

export type Member = { readonly key: string; readonly ref: Ref } | { readonly spread: Ref };

export const BUILDERS_PARAM = '$builders';
export const BUILDERS_TYPE = 'Builders';
export const BUILDERS_ACCESS = '$at';
export const OVERLAY_NAMESPACE = 'Overlay';
export const ROUTES_TYPE = 'Routes';
export const GROUP_TYPE = 'Group';
export const GROUPS_TYPE = 'Groups';
export const IR_TYPE = 'Ir';
export const ANY_BUILDERS_TYPE = 'AnyBuilders';

const OBJECT = nameValue('Object');

export function keyedRef(key: string): Ref {
	return { value: callValue(nameValue(BUILDERS_ACCESS), stringValue(key)), type: lookupType(typeIdentifier(BUILDERS_TYPE), literalType(key)), usesBuilders: true, refs: [] };
}

export function groupTypeOf(key: string): TypeExpression {
	return genericType(`${OVERLAY_NAMESPACE}.${GROUP_TYPE}`, typeIdentifier(BUILDERS_TYPE), literalType(key));
}

export function moduleRef(namespace: string, name: string): Ref {
	return { value: dottedValue(namespace, name), type: typeofType(`${namespace}.${name}`), usesBuilders: false, refs: [] };
}

export function routesType(steps: readonly string[]): TypeExpression {
	return steps.reduce<TypeExpression>((type, step) => lookupType(type, literalType(step)), genericType(`${OVERLAY_NAMESPACE}.${ROUTES_TYPE}`, typeIdentifier(BUILDERS_TYPE)));
}

export function localRef(name: string): Ref {
	return { value: nameValue(name), type: routesType([name]), usesBuilders: true, local: name, refs: [name] };
}

export function memberAt(locals: ReadonlyMap<string, Ref>, ref: Ref, steps: readonly string[]): Ref | undefined {
	if (steps.length === 0) return ref;
	if (ref.members === undefined && ref.spreads === undefined) {
		const base = ref.local === undefined ? undefined : locals.get(ref.local);
		return base === undefined || base === ref ? undefined : memberAt(locals, base, steps);
	}
	const [head, ...rest] = steps as [string, ...string[]];
	const next = ref.members?.get(head) ?? ref.spreads?.map((spread) => memberAt(locals, spread, [head])).find((found) => found !== undefined);
	return next === undefined ? undefined : memberAt(locals, next, rest);
}

export function propertyKey(key: string): string {
	return /^[A-Za-z_$][\w$]*$/.test(key) ? key : asciiJson(key);
}

const allOf = (types: readonly TypeExpression[]): TypeExpression => {
	const flat = types.flatMap((type) => (type.kind === 'intersectionType' ? type.members : [type]));
	const [first, second, ...rest] = flat;
	if (first === undefined) return objectType([]);
	return second === undefined ? first : intersectionType(first, second, ...rest);
};

export const refsOf = (...parts: readonly (readonly string[])[]): string[] => [...new Set(parts.flat())];

export function objectOf(members: readonly Member[]): Ref {
	const props = members.flatMap((member): PropertySignature[] => ('spread' in member ? [] : [{ name: propertyName(member.key), readonly: true, type: member.ref.type }]));
	const types = [...(props.length === 0 ? [] : [objectType(props)]), ...members.flatMap((member) => ('spread' in member ? [member.spread.type] : []))];
	const usesBuilders = members.some((member) => ('spread' in member ? member.spread : member.ref).usesBuilders);
	const refs = refsOf(...members.map((member) => ('spread' in member ? member.spread : member.ref).refs));
	const values = members.map((member): ObjectValueMember => ('spread' in member ? { spread: member.spread.value } : { key: member.key, value: member.ref.value }));
	return { value: objectValue(values, true), type: allOf(types), usesBuilders, refs };
}

export function withMembers(callable: Ref | undefined, owned: boolean, members: readonly Member[]): Ref {
	if (callable !== undefined && members.length === 0) return callable;
	const object = objectOf(members);
	const tree = {
		members: new Map(members.flatMap((member): [string, Ref][] => ('spread' in member ? [] : [[member.key, member.ref]]))),
		spreads: members.flatMap((member) => ('spread' in member ? [member.spread] : []))
	};
	const freeze = (value: ValueExpression): ValueExpression => callValue(memberValue(OBJECT, 'freeze'), value);
	if (callable === undefined) return { value: freeze(object.value), type: object.type, usesBuilders: object.usesBuilders, refs: object.refs, ...tree };
	const target = owned ? callable.value : callValue(nameValue('delegate'), callable.value);
	return {
		value: freeze(callValue(memberValue(OBJECT, 'assign'), target, object.value)),
		type: allOf([callable.type, object.type]),
		usesBuilders: callable.usesBuilders || object.usesBuilders,
		refs: refsOf(callable.refs, object.refs),
		...tree
	};
}
