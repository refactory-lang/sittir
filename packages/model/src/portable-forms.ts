export const modifierFormOf = <S extends { readonly key: string; readonly builder?: string }>(
	steps: readonly S[],
	flags: Readonly<Record<string, { readonly presets: readonly { readonly steps: readonly S[]; readonly builder?: string }[] }>>
): { readonly modifier: string; readonly set: boolean } | undefined => {
	for (const [flag, { presets }] of Object.entries(flags))
		for (const { steps: placed, builder } of presets) {
			const builders = placed.map((at, i) => at.builder ?? (i === placed.length - 1 && placed.length < steps.length ? builder : undefined));
			if (placed.length === 0 || placed.length > steps.length || builders.includes(undefined)) continue;
			if (placed.every((at, i) => at.key === steps[i]!.key)) return { modifier: flag, set: builders.every((named, i) => named === steps[i]!.builder) };
		}
	return undefined;
};
