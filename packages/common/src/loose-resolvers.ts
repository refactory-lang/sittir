import type { Admit, AnyUntypedNode } from '@sittir/types';
import { describeValue, isNodeValue } from './utils.ts';

type LooseInput = unknown;

type Built<F> = F extends (...args: never[]) => infer R ? R : never;

type EnumMembers = () => readonly (readonly [string, number])[];

export interface LooseResolverTables<M> {
	readonly leafRegistry: {
		readonly [kind: string]: {
			readonly values?: readonly string[];
			readonly pattern?: RegExp;
			readonly factory: (text: string) => AnyUntypedNode | number;
			readonly word?: (text: string) => AnyUntypedNode | number;
		};
	};
	readonly affixedKinds: ReadonlySet<string>;
	readonly slotlessTextKinds: ReadonlySet<string>;
	readonly textKindsByRank: readonly string[];
	readonly envelopeTextLeaves: Readonly<Record<string, readonly string[] | undefined>>;
	readonly fromMap: M;
	readonly fromOptioned: Readonly<Record<string, ((rest: unknown, options: object) => unknown) | undefined>>;
	readonly slotKeys: Readonly<Record<string, readonly string[] | undefined>>;
	readonly keywordBranchByText: Readonly<Record<string, string | undefined>>;
	readonly keywordBranchBuild: Readonly<Record<string, (() => AnyUntypedNode | number) | undefined>>;
	readonly keywordBranchByKindId: Readonly<Record<number, string | undefined>>;
	readonly stringCapableBranches: ReadonlySet<string>;
	readonly kindIdStored: ReadonlySet<number>;
	readonly bareAccepts: Readonly<Record<string, ReadonlySet<number> | undefined>>;
	readonly enumsOfMember: Readonly<Record<number, readonly string[] | undefined>>;
	readonly kindNames: ReadonlyMap<number, string>;
	readonly wrapKindIds: Readonly<Record<string, number | undefined>>;
	readonly wrapElementKinds: Readonly<Record<string, string | undefined>>;
	readonly wrapDirectKinds: ReadonlySet<string>;
	readonly wrapOptionalSoleKinds: ReadonlySet<string>;
	readonly wrapWithChildren: (kind: string, children: readonly unknown[]) => unknown;
	readonly kindIdNames: Readonly<Record<number, string>>;
	readonly resolveScalar?: (value: boolean | number | bigint) => AnyUntypedNode | number | undefined;
}

export function looseResolvers<M extends object>(tables: LooseResolverTables<M>) {
	const {
		leafRegistry,
		affixedKinds,
		slotlessTextKinds,
		textKindsByRank,
		envelopeTextLeaves,
		fromMap,
		fromOptioned,
		slotKeys,
		keywordBranchByText,
		keywordBranchBuild,
		keywordBranchByKindId,
		stringCapableBranches,
		kindIdStored,
		bareAccepts,
		enumsOfMember,
		kindNames,
		wrapKindIds,
		wrapElementKinds,
		wrapDirectKinds,
		wrapOptionalSoleKinds,
		wrapWithChildren,
		kindIdNames,
		resolveScalar,
	} = tables;

	function refuseMember(v: unknown, members: EnumMembers | undefined, where: string | undefined): void {
		const member = members?.().find(([text]) => text === v);
		if (member !== undefined)
			throw new Error(`${where}: '${member[0]}' is an enum member, given by its kind id: kinds.${kindIdNames[member[1]]}`);
	}

	function wordAt(
		v: string,
		word: (text: string) => AnyUntypedNode | number,
		refused: ReadonlyMap<string, string>,
		where: string | undefined,
		members?: EnumMembers
	): AnyUntypedNode | number {
		const reason = refused.get(v);
		if (reason !== undefined) {
			refuseMember(v, members, where);
			throw new Error(`${where}: '${v}' ${reason}`);
		}
		return word(v);
	}

	function buildGuardedText(
		v: string,
		kind: string,
		refused?: ReadonlyMap<string, string>,
		where?: string,
		members?: EnumMembers
	): AnyUntypedNode | number {
		const entry = leafRegistry[kind]!;
		if (entry.values !== undefined && !entry.values.includes(v)) {
			refuseMember(v, members, where);
			throw new Error(`${JSON.stringify(v)} is not the text of ${kind}: expected one of ${JSON.stringify(entry.values)}`);
		}
		return refused === undefined || entry.word === undefined ? entry.factory(v) : wordAt(v, entry.word, refused, where, members);
	}

	function resolveBareText(
		v: string,
		kinds: readonly string[],
		refused?: ReadonlyMap<string, string>,
		where?: string,
		members?: EnumMembers
	): AnyUntypedNode | number | undefined {
		for (const kind of textKindsByRank) {
			const direct = kinds.includes(kind);
			const envelope = direct
				? undefined
				: kinds.find((k) => envelopeTextLeaves[k]?.includes(kind) === true && isFromKind(k));
			if (!direct && envelope === undefined) continue;
			const entry = leafRegistry[kind]!;
			if (!(entry.values !== undefined ? entry.values.includes(v) : entry.pattern?.test(v) === true)) continue;
			if (envelope !== undefined && isFromKind(envelope)) return resolveByKind(envelope, v) as AnyUntypedNode | number;
			return refused === undefined || entry.word === undefined
				? entry.factory(v)
				: wordAt(v, entry.word, refused, where, members);
		}
		return undefined;
	}

	function isFromKind(k: string): k is keyof M & string {
		return k in fromMap;
	}

	function fromOfTag(tag: unknown, candidates: readonly string[]): string {
		const name = typeof tag === 'number' ? kindNames.get(tag) : undefined;
		if (
			name !== undefined &&
			(isFromKind(name) || name in fromOptioned) &&
			candidates.some((c) => c === name || bareAccepts[c]?.has(tag as number))
		)
			return name;
		throw new Error(`the $type tag ${JSON.stringify(tag)} is not a kind id of [${candidates.join(', ')}]`);
	}

	function resolveByName(
		kind: string,
		rest: LooseInput,
		options?: object,
		refused?: ReadonlyMap<string, string>,
		where?: string
	): unknown {
		if (isFromKind(kind)) return resolveByKind(kind, rest, options, refused, where);
		return buildWithOptions(kind, rest, options ?? {});
	}

	function splitTag(v: unknown): { readonly tag: unknown; readonly rest: LooseInput } | undefined {
		if (typeof v !== 'object' || v === null || Array.isArray(v) || isNodeValue(v) || !('$type' in v)) return undefined;
		return { tag: (v as Record<string, unknown>)['$type'], rest: v };
	}

	function defined(options: object): Record<string, unknown> {
		return Object.fromEntries(Object.entries(options).filter(([, v]) => v !== undefined));
	}

	function strayKeys(value: object, kinds: readonly string[]): string[] {
		const known = new Set(kinds.flatMap((kind) => slotKeys[kind] ?? []));
		return Object.keys(value).filter((key) => !key.startsWith('$') && !known.has(key));
	}

	function isConfigBag(v: unknown): v is Record<string, unknown> {
		return typeof v === 'object' && v !== null && !Array.isArray(v) && !isNodeValue(v);
	}

	function untagged(kind: string, rest: LooseInput): LooseInput {
		if (!isConfigBag(rest) || !('$type' in rest)) return rest;
		const { $type: _tag, ...slots } = rest;
		for (const key of slotKeys[kind] ?? []) if (!Object.hasOwn(slots, key) && key in rest) slots[key] = rest[key];
		return slots;
	}

	function buildWithOptions(kind: string, rest: LooseInput, options: object): unknown {
		const optioned = fromOptioned[kind];
		if (optioned === undefined)
			throw new TypeError(`${kind} takes no options: ${Object.keys(defined(options)).join(', ')}`);
		return optioned(untagged(kind, rest), options);
	}

	function resolveByKind<K extends keyof M & string>(
		kind: K,
		rest: LooseInput,
		options?: object,
		refused?: ReadonlyMap<string, string>,
		where?: string
	): Built<M[K]> {
		const config = typeof rest === 'object' && rest !== null && !Array.isArray(rest) && !isNodeValue(rest);
		const text = kind in leafRegistry && config ? (rest as { text?: unknown }).text : undefined;
		if (typeof text === 'string') return buildGuardedText(text, kind, refused, where) as Built<M[K]>;
		if (options !== undefined && (kind in fromOptioned || Object.keys(defined(options)).length > 0))
			return buildWithOptions(kind, rest, options) as Built<M[K]>;
		const fn = fromMap[kind] as (rest: LooseInput) => Built<M[K]>;
		if (!(kind in leafRegistry) || !config) return fn(untagged(kind, rest));
		if (slotlessTextKinds.has(kind) || 'text' in (rest as object))
			throw new Error(`the ${kind} tag takes its text: { $type: <kind id>, text: "\u2026" }`);
		return fn(untagged(kind, rest));
	}

	function keywordOf(v: LooseInput, keywords: readonly (readonly [string, number])[]): number | undefined {
		return typeof v === 'string' ? keywords.find(([text]) => text === v)?.[1] : undefined;
	}

	function keywordOr<R>(
		v: LooseInput,
		keywords: readonly (readonly [string, number])[],
		orElse: () => R
	): number | R {
		return keywordOf(v, keywords) ?? orElse();
	}

	function resolveKindEnum<T>(v: LooseInput, stored: readonly number[], resolve: () => T): T {
		return typeof v === 'number' && stored.includes(v) ? (v as T) : resolve();
	}

	function resolveKindEnumItems<T>(
		v: LooseInput,
		stored: readonly number[],
		resolve: (v: LooseInput) => readonly T[]
	): readonly T[] {
		if (!Array.isArray(v)) return resolveKindEnum(v, stored, () => resolve(v));
		return v.flatMap((item: LooseInput) =>
			typeof item === 'number' && stored.includes(item) ? [item as T] : resolve([item])
		);
	}

	function resolveKindEnumScalar<T>(v: LooseInput, resolve: () => T): T {
		return typeof v === 'number' || typeof v === 'string' ? (v as T) : resolve();
	}

	function resolveOne<T>(
		v: LooseInput,
		leafKinds: readonly string[],
		branchKinds: readonly string[],
		defaultArm?: string,
		refused?: ReadonlyMap<string, string>,
		where?: string,
		members?: EnumMembers
	): Admit<T> {
		if (v === undefined || v === null) return v as Admit<T>;
		const kindId = isNodeValue(v) ? v.$type : typeof v === 'number' && kindIdStored.has(v) ? v : undefined;
		if (typeof kindId === 'number') {
			const kindName = kindNames.get(kindId);
			if (
				kindName !== undefined &&
				(leafKinds.includes(kindName) ||
					branchKinds.includes(kindName) ||
					(enumsOfMember[kindId] ?? []).some((e) => leafKinds.includes(e)))
			)
				return v as Admit<T>;
			const arms = branchKinds.filter((b) => bareAccepts[b]?.has(kindId) === true);
			const arm = arms.length <= 1 ? arms[0] : arms.find((b) => keywordBranchByKindId[kindId] === b);
			if (arm !== undefined && isFromKind(arm)) return resolveByKind(arm, v) as Admit<T>;
			if (isNodeValue(v)) return v as Admit<T>;
			if (arms.length > 1) {
				throw new Error(
					`_resolveOne: a bare ${kindName ?? kindId} fits more than one arm: [${arms.join(', ')}]; name the arm explicitly`
				);
			}
		}
		if (resolveScalar !== undefined && (typeof v === 'boolean' || typeof v === 'number' || typeof v === 'bigint')) {
			const scalar = resolveScalar(v);
			if (scalar !== undefined) return scalar as Admit<T>;
		}
		if (typeof v === 'string') {
			const leaf = resolveBareText(v, [...leafKinds, ...branchKinds], refused, where, members);
			if (leaf !== undefined) return leaf as Admit<T>;
			if (branchKinds.length === 0 && leafKinds.length === 1) return resolveOneLeaf<T>(v, leafKinds[0]!, refused, where, members);
			if (branchKinds.length === 0 && leafKinds.length > 1 && leafKinds.every((k) => affixedKinds.has(k))) {
				refuseMember(v, members, where);
				throw new Error(
					`_resolveOne: a bare string never picks among affixed leaves [${leafKinds.join(', ')}]; build one with its own factory`
				);
			}
		}
		if (typeof v === 'string') {
			const bk = keywordBranchByText[v];
			if (bk !== undefined && branchKinds.includes(bk)) {
				const build = keywordBranchBuild[bk];
				if (build !== undefined) return build() as Admit<T>;
				if (isFromKind(bk)) return resolveByKind(bk, {}) as Admit<T>;
			}
		}
		const tagged = splitTag(v);
		if (tagged !== undefined) {
			const built = resolveByName(
				fromOfTag(tagged.tag, [...leafKinds, ...branchKinds]),
				tagged.rest,
				undefined,
				refused,
				where
			) as LooseInput;
			return (isNodeValue(built) ? resolveOne<T>(built, leafKinds, branchKinds, defaultArm) : built) as Admit<T>;
		}
		if (branchKinds.length === 1 && typeof v === 'object' && !Array.isArray(v)) {
			const bk = branchKinds[0]!;
			if (isFromKind(bk)) return resolveByKind(bk, v) as Admit<T>;
		}
		if (!(typeof v === 'object' && !Array.isArray(v))) {
			const candidates = typeof v === 'string' ? branchKinds.filter((b) => stringCapableBranches.has(b)) : branchKinds;
			const target =
				candidates.length === 1 && branchKinds.length === 1
					? candidates[0]
					: defaultArm !== undefined && candidates.includes(defaultArm)
						? defaultArm
						: undefined;
			if (target !== undefined && Array.isArray(v) && target in wrapKindIds) {
				return wrapArray(target, v) as Admit<T>;
			}
			if (target !== undefined && isFromKind(target)) return resolveByKind(target, v) as Admit<T>;
			if (typeof v === 'string' && candidates.length > 0) {
				refuseMember(v, members, where);
				throw new Error(
					`_resolveOne: a bare string picks no arm among [${branchKinds.join(', ')}]; declare the arm (defaultArm()) or name it explicitly`
				);
			}
		}
		if (typeof v === 'object' || typeof v === 'number' || typeof v === 'bigint' || typeof v === 'boolean') {
			const strays =
				typeof v === 'object' && !Array.isArray(v) && !isNodeValue(v)
					? strayKeys(v, [...leafKinds, ...branchKinds])
					: [];
			throw new Error(
				`_resolveOne: cannot resolve value to any of [${[...leafKinds, ...branchKinds].join(', ')}]: ${describeValue(v)}${strays.length === 0 ? '' : ` (keys that are neither slots nor options of these kinds: ${strays.join(', ')})`}`
			);
		}
		if (typeof v === 'string' && leafKinds.length + branchKinds.length > 0) {
			const texts = textKindsByRank.filter((kind) => leafKinds.includes(kind) || branchKinds.includes(kind));
			refuseMember(v, members, where);
			throw new Error(
				`_resolveOne: ${JSON.stringify(v)} matches none of [${(texts.length > 0 ? texts : [...leafKinds, ...branchKinds]).join(', ')}]`
			);
		}
		return v as Admit<T>;
	}

	function resolveMany<T>(
		v: LooseInput,
		leafKinds: readonly string[],
		branchKinds: readonly string[],
		defaultArm?: string,
		refused?: ReadonlyMap<string, string>,
		where?: string,
		members?: EnumMembers
	): readonly Admit<T>[] {
		if (v === undefined || v === null) return [];
		const arr: readonly LooseInput[] = Array.isArray(v) ? v : [v];
		return arr.map((e) => resolveOne<T>(e, leafKinds, branchKinds, defaultArm, refused, where, members));
	}

	function listElements(
		input: readonly unknown[],
		wrapperKind: string | undefined,
		resolve: (elements: readonly unknown[]) => readonly unknown[],
		tagKinds: readonly string[],
		bagKinds?: readonly string[]
	): readonly unknown[] {
		const elements = input.map((e) => {
			if (typeof e !== 'object' || e === null || Array.isArray(e) || isNodeValue(e)) return e;
			const tagged = splitTag(e);
			if (tagged !== undefined) return resolveByName(fromOfTag(tagged.tag, tagKinds), tagged.rest);
			if (bagKinds === undefined || bagKinds.length === 0) return e;
			if (bagKinds.length > 1)
				throw new Error(
					`a bag in this list needs a $type tag naming one of [${bagKinds.join(', ')}]: ${describeValue(e)}`
				);
			return isFromKind(bagKinds[0]!) ? resolveByKind(bagKinds[0]!, e) : e;
		});
		const resolved = elements.map((e) =>
			wrapperKind !== undefined &&
			isNodeValue(e) &&
			typeof e.$type === 'number' &&
			kindNames.get(e.$type) === wrapperKind
				? e
				: resolve([e])[0]
		);
		return resolved;
	}

	function resolveOneLeaf<T>(
		v: LooseInput,
		kind: string,
		refused?: ReadonlyMap<string, string>,
		where?: string,
		members?: EnumMembers
	): Admit<T> {
		if (v === undefined || v === null) return v as Admit<T>;
		if (isNodeValue(v)) return v as Admit<T>;
		if (resolveScalar !== undefined && (typeof v === 'boolean' || typeof v === 'number' || typeof v === 'bigint')) {
			const scalar = resolveScalar(v);
			if (scalar !== undefined) return scalar as Admit<T>;
		}
		if (typeof v === 'string' && leafRegistry[kind] !== undefined)
			return buildGuardedText(v, kind, refused, where, members) as Admit<T>;
		const tagged = splitTag(v);
		if (tagged !== undefined)
			return resolveByName(fromOfTag(tagged.tag, [kind]), tagged.rest, undefined, refused, where) as Admit<T>;
		if (typeof v === 'object' || typeof v === 'number' || typeof v === 'bigint' || typeof v === 'boolean') {
			throw new Error(`_resolveOneLeaf: cannot resolve value to leaf kind '${kind}': ${describeValue(v)}`);
		}
		return v as Admit<T>;
	}

	function wrapArray<T>(kind: string, arr: readonly unknown[]): Admit<T> {
		const elementKind = wrapElementKinds[kind];
		if (wrapDirectKinds.has(kind) && elementKind !== undefined && elementKind in wrapKindIds) {
			if (arr.length === 0 && wrapOptionalSoleKinds.has(kind)) return wrapWithChildren(kind, []) as Admit<T>;
			return wrapWithChildren(kind, [wrapArray(elementKind, arr)]) as Admit<T>;
		}
		return wrapWithChildren(kind, arr) as Admit<T>;
	}

	function resolveOneBranch<T>(
		v: LooseInput,
		kind: string,
		altKinds?: readonly (string | number)[],
		optionalSlot?: boolean,
		options?: object
	): Admit<T> {
		if (v === undefined || v === null) return v as Admit<T>;
		if (optionalSlot === true && Array.isArray(v) && v.length === 0) return undefined as Admit<T>;
		const tagged = splitTag(v);
		if (tagged !== undefined) {
			const kn = fromOfTag(tagged.tag, [kind]);
			if (kn !== kind && kind in wrapKindIds)
				return resolveOneBranch<T>(resolveByName(kn, tagged.rest, options) as LooseInput, kind, altKinds);
		}
		if (isNodeValue(v)) {
			const wrapId = wrapKindIds[kind];
			if (wrapId !== undefined && v.$type !== wrapId) {
				if (altKinds !== undefined && altKinds.some((k) => k === v.$type)) return v as Admit<T>;
				return wrapWithChildren(kind, [v]) as Admit<T>;
			}
			return v as Admit<T>;
		}
		if (Array.isArray(v) && kind in wrapKindIds) {
			return wrapArray(kind, v) as Admit<T>;
		}
		if ((typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') && isFromKind(kind)) {
			return resolveByKind(kind, v, options) as Admit<T>;
		}
		if (typeof v === 'object' && !Array.isArray(v)) {
			const tagged = splitTag(v);
			if (tagged !== undefined) return resolveByName(fromOfTag(tagged.tag, [kind]), tagged.rest, options) as Admit<T>;
			if (isFromKind(kind)) return resolveByKind(kind, v, options) as Admit<T>;
			if (fromOptioned[kind] !== undefined) return buildWithOptions(kind, v, options ?? {}) as Admit<T>;
		}
		if (typeof v === 'object' || typeof v === 'number' || typeof v === 'bigint' || typeof v === 'boolean') {
			throw new Error(`_resolveOneBranch: cannot resolve value to branch kind '${kind}': ${describeValue(v)}`);
		}
		return v as Admit<T>;
	}

	function resolveManyLeaf<T>(
		v: LooseInput,
		kind: string,
		refused?: ReadonlyMap<string, string>,
		where?: string,
		members?: EnumMembers
	): readonly Admit<T>[] {
		if (v === undefined || v === null) return [];
		const arr: readonly LooseInput[] = Array.isArray(v) ? v : [v];
		return arr.map((e) => resolveOneLeaf<T>(e, kind, refused, where, members));
	}

	function resolveManyBranch<T>(
		v: LooseInput,
		kind: string,
		altKinds?: readonly (string | number)[],
		options?: object
	): readonly Admit<T>[] {
		if (v === undefined || v === null) return [];
		const arr: readonly LooseInput[] = Array.isArray(v) ? v : [v];
		return arr.map((e) => resolveOneBranch<T>(e, kind, altKinds, undefined, options));
	}

	function resolveBooleanKeyword<T>(v: LooseInput): T {
		if (v === undefined || v === null) return v as T;
		if (v === true || v === false) return v as T;
		if (typeof v === 'string') return true as T;
		if (isNodeValue(v)) return v as T;
		if (Array.isArray(v)) return v as T;
		return v as T;
	}

	function resolveBitflag<T>(v: LooseInput): T {
		if (v === undefined || v === null) return v as T;
		if (typeof v === 'number') return v as T;
		if (typeof v === 'string') return v as T;
		if (Array.isArray(v)) return v as T;
		if (isNodeValue(v)) return v as T;
		return v as T;
	}

	function isLooseConfig<C>(v: C | AnyUntypedNode): v is C {
		return !isNodeValue(v);
	}
	return {
		wordAt,
		buildGuardedText,
		resolveBareText,
		isFromKind,
		fromOfTag,
		resolveByName,
		splitTag,
		defined,
		strayKeys,
		isConfigBag,
		untagged,
		buildWithOptions,
		resolveByKind,
		keywordOf,
		keywordOr,
		resolveKindEnum,
		resolveKindEnumItems,
		resolveKindEnumScalar,
		resolveOne,
		resolveMany,
		listElements,
		resolveOneLeaf,
		wrapArray,
		resolveOneBranch,
		resolveManyLeaf,
		resolveManyBranch,
		resolveBooleanKeyword,
		resolveBitflag,
		isLooseConfig,
	};
}
