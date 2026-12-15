export const flagFormOf = <S extends { readonly key: string; readonly builder?: string }>(
	steps: readonly S[],
	flags: Readonly<Record<string, { readonly presets: readonly { readonly steps: readonly S[] }[] }>>
): { readonly flag: string; readonly set: boolean } | undefined => {
	for (const [flag, { presets }] of Object.entries(flags))
		for (const { steps: placed } of presets) {
			if (placed.length === 0 || placed.length > steps.length || placed.some((at) => at.builder === undefined)) continue;
			if (placed.every((at, i) => at.key === steps[i]!.key)) return { flag, set: placed.every((at, i) => at.builder === steps[i]!.builder) };
		}
	return undefined;
};
