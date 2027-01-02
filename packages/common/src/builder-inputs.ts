import type { LanguageSlots, StructureRow } from '@semmetree/types';

export interface BuilderInputs {
	readonly config: Readonly<Record<string, unknown>>;
	readonly options: Readonly<Record<string, unknown>>;
	readonly elements: readonly unknown[] | undefined;
}

export function builderInputs(slots: LanguageSlots, kind: number, shape: StructureRow | undefined, read: (accessor: string) => unknown): BuilderInputs {
	const optionKeys = new Set(shape?.options ?? []);
	const positional = shape?.lists?.find(([, , arrival]) => typeof arrival === 'number')?.[0];
	const config: Record<string, unknown> = {};
	const options: Record<string, unknown> = {};
	let elements: readonly unknown[] | undefined = positional === undefined ? undefined : [];
	slots.visitSlots(kind, (accessor) => {
		const value = read(accessor);
		if (value === undefined) return true;
		if (accessor === positional) elements = value as readonly unknown[];
		else if (optionKeys.has(accessor)) options[accessor] = value;
		else config[accessor] = value;
		return true;
	});
	return { config, options, elements };
}
