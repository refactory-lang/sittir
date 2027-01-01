import { isPreference } from '../primitives/preference.ts';
import { parsePreferencePath, RUN_SEGMENT } from '../primitives/preference-path.ts';

export interface PathDeclaration {
	readonly path: string;
	readonly arm: string;
}

export interface AddressLabel {
	readonly address: string;
	readonly label: string;
}

export interface OptionsDeclarations {
	readonly declarations: readonly PathDeclaration[];
	readonly labels: readonly AddressLabel[];
	readonly indent: string | undefined;
}

export type OptionsConfig = Record<string, unknown>;

export const LABELS_KEY = '_labels';
export const INDENT_KEY = 'indent';

export function readOptionsBlock(options: OptionsConfig, kinds: ReadonlySet<string>): OptionsDeclarations {
	const declarations: PathDeclaration[] = [];
	const declared = new Set<string>();

	for (const [kind, relatives] of Object.entries(options)) {
		if (kind === LABELS_KEY || kind === INDENT_KEY) continue;
		if (!relatives || typeof relatives !== 'object') {
			throw new Error(`options: '${kind}' takes a map of paths relative to it`);
		}
		for (const [relative, value] of Object.entries(relatives as Record<string, unknown>)) {
			const path = `${kind}/${relative}`;
			if (!isPreference(value)) throw new Error(`options: '${path}' takes preference(arm)`);
			parsePreferencePath(path);
			if (declared.has(path)) throw new Error(`options: '${path}' declared twice`);
			declared.add(path);
			declarations.push({ path, arm: value.default });
		}
	}

	const labels: AddressLabel[] = [];
	const bound = new Set<string>();
	for (const [address, label] of Object.entries((options[LABELS_KEY] ?? {}) as Record<string, string>)) {
		parsePreferencePath(address);
		if (bound.has(address)) throw new Error(`options: _labels declares '${address}' twice`);
		bound.add(address);
		if (!declared.has(label)) throw new Error(`options: _labels '${address}' names no label '${label}'`);
		const root = parsePreferencePath(label)[0];
		if (root !== undefined && root.kind === 'name' && kinds.has(root.name)) {
			throw new Error(`options: label '${label}' names the kind '${root.name}' — a label's kind is virtual`);
		}
		labels.push({ address, label });
	}

	const declaredIndent = options[INDENT_KEY];
	if (declaredIndent !== undefined && !isPreference(declaredIndent)) {
		throw new Error(`options: '${INDENT_KEY}' takes preference(unit)`);
	}

	return { declarations, labels, indent: isPreference(declaredIndent) ? declaredIndent.default : undefined };
}

export interface RunDeclaration {
	readonly path: string;
	readonly kind: string;
	readonly slot: string;
	readonly item: string;
}

export function runDeclarationsOf(declarations: readonly PathDeclaration[]): RunDeclaration[] {
	return declarations.flatMap(({ path }) => {
		const segments = parsePreferencePath(path);
		if (!segments.some((segment) => segment.kind === 'name' && segment.name === RUN_SEGMENT)) return [];
		const [kind, slot, item, run, side] = segments;
		if (
			segments.length !== 5 ||
			kind?.kind !== 'name' ||
			slot?.kind !== 'fieldName' ||
			item?.kind !== 'kind-match' ||
			run?.kind !== 'name' ||
			run.name !== RUN_SEGMENT ||
			side?.kind !== 'name' ||
			side.name !== 'after'
		) {
			throw new Error(`options: '${path}': a run is declared as '<kind>/<slot>:/(<item kind>)/run/after'`);
		}
		return [{ path, kind: kind.name, slot: slot.name, item: item.name }];
	});
}

const CLOSING_TEXTS: readonly string[] = [';', ',', ')', ']'];

export interface BreakSpellings {
	readonly outside: string;
	readonly within: string;
}

export interface LayoutConfig {
	readonly newline?: 'lists' | BreakSpellings;
	readonly lineMayEndAfter?: readonly string[];
}

const isBreakSpellings = (value: unknown): boolean =>
	typeof value === 'object' && value !== null && Object.keys(value).length === 2 && ['outside', 'within'].every((place) => typeof (value as Record<string, unknown>)[place] === 'string');

export function layoutConfigOf(layout: unknown): LayoutConfig {
	if (layout === undefined) return {};
	const entries = typeof layout === 'object' && layout !== null ? Object.entries(layout) : [];
	const known = ([key, value]: readonly [string, unknown]): boolean =>
		(key === 'newline' && (value === 'lists' || isBreakSpellings(value))) || (key === 'lineMayEndAfter' && Array.isArray(value) && value.every((text) => CLOSING_TEXTS.includes(text)));
	if (entries.length === 0 || !entries.every(known)) {
		throw new Error(`options: layout takes { newline: 'lists' } or { newline: { outside, within } }, and { lineMayEndAfter: of ${JSON.stringify(CLOSING_TEXTS)} }, not ${JSON.stringify(layout)}`);
	}
	return layout as LayoutConfig;
}

export function listsMayBreak(layout: unknown): boolean {
	return layoutConfigOf(layout).newline === 'lists';
}

export function newlineOutside(layout: unknown): string {
	const { newline } = layoutConfigOf(layout);
	return typeof newline === 'object' ? newline.outside : '';
}

export function lineMayEndAfter(layout: unknown): readonly string[] {
	return layoutConfigOf(layout).lineMayEndAfter ?? [];
}
