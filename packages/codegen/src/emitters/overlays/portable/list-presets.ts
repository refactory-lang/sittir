import type { PortableBuildTable, PortablePreset } from '@semmetree/model/portable-table';

export interface ListPresetInput {
	readonly table: PortableBuildTable;
	readonly kindOf: (id: number) => string | undefined;
	readonly slotAt: (kind: string, key: string) => { readonly list: boolean; readonly kinds: readonly string[] } | undefined;
	readonly textOfKind: (id: number) => string | undefined;
	readonly claimsAt: (path: string, kind: string) => unknown;
	readonly modifierPlanned: (kind: string, modifier: string) => boolean;
}

const testsPlan = (held: unknown, kind: number | undefined, text: string | undefined): boolean => {
	if (Array.isArray(held)) return held.some((each) => testsPlan(each, kind, text));
	if (typeof held !== 'object' || held === null) return false;
	const plan = held as { readonly op?: unknown; readonly text?: unknown; readonly types?: readonly unknown[]; readonly of?: unknown; readonly plan?: unknown };
	if (plan.op === 'eq') return text !== undefined && plan.text === text;
	if (plan.op === 'is') return kind !== undefined && plan.types?.includes(kind) === true;
	if (plan.op === 'not') return false;
	if (plan.op === 'or') return Array.isArray(plan.of) && plan.of.length > 0 && plan.of.every((each) => testsPlan(each, kind, text));
	if (plan.op === 'and' || plan.op === 'child') return testsPlan(plan.of, kind, text);
	return testsPlan(plan.plan, kind, text);
};

export function uncoveredListPresets({ table, kindOf, slotAt, textOfKind, claimsAt, modifierPlanned }: ListPresetInput): readonly string[] {
	const crossesList = (kind: string, preset: PortablePreset): boolean => {
		let held: readonly string[] = [kind];
		for (const step of preset.steps) {
			const slots = held.flatMap((each) => slotAt(each, step.key) ?? []);
			if (slots.some((slot) => slot.list)) return true;
			held = [...new Set(slots.flatMap((slot) => slot.kinds))];
		}
		return false;
	};
	const uncovered: string[] = [];
	for (const [path, { arms }] of Object.entries(table.paths))
		for (const arm of arms) {
			const kind = kindOf(arm.kind);
			if (kind === undefined) continue;
			const presets = [
				...arm.presets.map((preset) => ({ modifier: undefined, preset })),
				...Object.entries(arm.modifiers).flatMap(([modifier, step]) => (step.presets ?? []).map((preset) => ({ modifier, preset })))
			];
			for (const { modifier, preset } of presets) {
				if ((preset.text === undefined && preset.kind === undefined) || !crossesList(kind, preset)) continue;
				if (modifier !== undefined && modifierPlanned(kind, modifier)) continue;
				const text = preset.text ?? (preset.kind === undefined ? undefined : textOfKind(preset.kind));
				if (testsPlan(claimsAt(path, kind), preset.kind, text)) continue;
				const written = preset.text !== undefined ? `text ${JSON.stringify(preset.text)}` : `kind ${preset.kind}`;
				uncovered.push(`${path} (${kind}) ${modifier === undefined ? 'presets' : `modifier ${modifier}`} ${preset.steps.map((step) => step.key).join('.')} ${written}`);
			}
		}
	return uncovered;
}
