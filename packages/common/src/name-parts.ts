const shownName = (name: unknown): string => {
	if (name === null || typeof name !== 'object') return String(name);
	return '$type' in name && typeof name.$type === 'number' ? `a node of kind ${name.$type}` : Array.isArray(name) ? 'a list' : 'an object';
};

export function nameOfParts<N, T>(
	owner: string,
	names: ArrayLike<N>,
	kinds: readonly number[],
	joined: (qualifier: N | T | undefined, name: N) => T,
	{ most = Infinity, wrapsFirst = false }: { readonly most?: number; readonly wrapsFirst?: boolean } = {}
): T {
	if (names.length > most) throw new Error(`${owner}: takes ${most} names at most, not ${names.length}`);
	for (let i = 0; i < names.length; i++) {
		const name: unknown = names[i];
		const plain = typeof name === 'string' || (typeof name === 'object' && name !== null && '$type' in name && kinds.includes(name.$type as number));
		if (!plain) throw new Error(`${owner}: name ${i + 1} takes a text or a plain name, not ${shownName(name)}`);
	}
	let built = joined(wrapsFirst ? joined(undefined, names[0]!) : names[0]!, names[1]!);
	for (let i = 2; i < names.length; i++) built = joined(built, names[i]!);
	return built;
}
