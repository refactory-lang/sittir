export interface KindEntryLike {
	readonly kind: string;
	readonly foldedKinds?: readonly string[];
	readonly symbolName?: string;
	readonly literalText?: string;
	readonly anon?: boolean;
	readonly literalRule?: boolean;
	readonly alias?: boolean;
	readonly hidden?: boolean;
	readonly supertype?: boolean;
	readonly terminal?: boolean;
	readonly visibleExternal?: boolean;
	readonly aliasedNonTerminal?: boolean;
	readonly parseId?: number;
	readonly parseName?: string;
	readonly copyOf?: readonly string[];
}

export function findEntryForKindName<T extends KindEntryLike>(entries: readonly T[], name: string): T | undefined {
	return (
		entries.find((entry) => entry.kind === name && entry.alias !== true) ??
		entries.find((entry) => entry.foldedKinds?.includes(name) === true) ??
		entries.find((entry) => entry.kind === `_${name}`) ??
		entries.find((entry) => entry.anon === true && entry.symbolName === name) ??
		entries.find((entry) => entry.anon !== true && (entry.symbolName === name || entry.parseName === name))
	);
}

export function treeNameOf(entry: KindEntryLike): string {
	return entry.symbolName ?? entry.kind;
}

const visibleTreeNameRows = new WeakMap<readonly KindEntryLike[], ReadonlyMap<string, readonly KindEntryLike[]>>();

function visibleRowsNamed(entries: readonly KindEntryLike[], name: string): readonly KindEntryLike[] {
	let rows = visibleTreeNameRows.get(entries);
	if (rows === undefined) {
		const named = new Map<string, KindEntryLike[]>();
		for (const entry of entries) {
			if (entry.anon === true || entry.hidden === true) continue;
			const treeName = treeNameOf(entry);
			(named.get(treeName) ?? named.set(treeName, []).get(treeName)!).push(entry);
		}
		rows = named;
		visibleTreeNameRows.set(entries, rows);
	}
	return rows.get(name) ?? [];
}

export function isRenamedEntry(entry: KindEntryLike, entries: readonly KindEntryLike[]): boolean {
	return (
		entry.alias !== true &&
		entry.anon !== true &&
		entry.literalRule !== true &&
		entry.visibleExternal !== true &&
		entry.hidden !== true &&
		entry.parseId === undefined &&
		entry.symbolName !== undefined &&
		entry.symbolName !== entry.kind &&
		visibleRowsNamed(entries, entry.symbolName).every((row) => row === entry || row.copyOf?.includes(entry.kind) === true)
	);
}

export function modelKindOfEntry(entry: KindEntryLike, entries: readonly KindEntryLike[]): string {
	return entry.symbolName !== undefined && (entry.alias === true || isRenamedEntry(entry, entries))
		? entry.symbolName
		: entry.kind;
}

const modelKindOwners = new WeakMap<readonly KindEntryLike[], ReadonlyMap<string, KindEntryLike>>();

function modelKindOwner(entries: readonly KindEntryLike[], kind: string): KindEntryLike | undefined {
	let owners = modelKindOwners.get(entries);
	if (owners === undefined) {
		const index = new Map<string, KindEntryLike>();
		for (const entry of entries) {
			const modelKind = modelKindOfEntry(entry, entries);
			if (!index.has(modelKind)) index.set(modelKind, entry);
		}
		owners = index;
		modelKindOwners.set(entries, owners);
	}
	return owners.get(kind);
}

export function findOwnKindEntry<T extends KindEntryLike>(entries: readonly T[], kind: string): T | undefined {
	const owner = modelKindOwner(entries, kind);
	if (owner === undefined) return undefined;
	const entry = findEntryForKindName(entries, kind);
	if (entry !== undefined && modelKindOfEntry(entry, entries) === kind) return entry;
	throw new Error(
		`generated-metadata: kind '${kind}' has catalog row '${owner.kind}' but resolves to ${entry === undefined ? 'no row' : `'${entry.kind}'`}`
	);
}

export function findAnonEntryForLiteralText<T extends KindEntryLike>(
	entries: readonly T[],
	text: string
): T | undefined {
	return entries.find((entry) => entry.anon === true && entry.literalText === text);
}

export function findEntryForLiteralText<T extends KindEntryLike>(entries: readonly T[], text: string): T | undefined {
	return (
		findAnonEntryForLiteralText(entries, text) ??
		entries.find((entry) => entry.literalRule === true && entry.literalText === text) ??
		entries.find((entry) => entry.terminal === true && entry.literalText === text)
	);
}
