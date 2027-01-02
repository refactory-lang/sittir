import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { scopeBuilders } from '@semmetree/common/engine';
import { storedSlotRead, type ViewNode } from '@semmetree/common/utils';
import { PACKAGES_DIR } from '../src/grammars.ts';
import python from '../../python/src/index.ts';
import regex from '../../regex/src/index.ts';
import rust from '../../rust/src/index.ts';
import scm from '../../scm/src/index.ts';
import typescript from '../../typescript/src/index.ts';

type Slot = {
	name: string;
	propertyName: string;
	required: boolean;
	multiple: boolean;
	registered?: boolean;
	storageInfo?: string;
	optionDefaultArm?: number;
	values?: readonly { kind: string; name?: string; parseKind?: string; value?: string }[];
	chain?: { storage: readonly string[]; slots: readonly string[] };
};
type ModelNode = {
	kind: string;
	irKey?: string;
	modelType: string;
	slots?: readonly Slot[];
	factoryShape?: string;
	factoryFields?: readonly string[];
	unit?: boolean;
	fullForm?: unknown;
	delimiterPreference?: { open: string; facet: { name: string; optionDefaultArm?: string } };
};
type Built = Record<string, (() => unknown) | undefined>;
type Engine = { render(node: unknown): unknown; kinds: Record<string, unknown>; build: { identifier(text: string): unknown; stringDouble(element: string): unknown }; dispose(): unknown };
type Coercers = Record<string, ((...a: unknown[]) => any) | undefined>;
type Sample = { ok: true; value: unknown; text?: string } | { ok: false; reason: string };
type Hop = { parent: ModelNode; slot: Slot; child: ModelNode };

const GRAMMARS: readonly { name: string; definition: unknown }[] = [
	{ name: 'typescript', definition: typescript },
	{ name: 'python', definition: python },
	{ name: 'rust', definition: rust },
	{ name: 'scm', definition: scm },
	{ name: 'regex', definition: regex }
];

const MAX_HOPS = 3;

const DECLARED_GAPS = [
	'python:string_end.content',
	'python:string_end.quote',
	'rust:raw_string_literal_end.hashes',
	'rust:raw_string_literal_start.hashes'
];

const CONFIG_SAMPLES: Record<string, (engine: Engine) => unknown> = {
	setter_parameter: (engine) => ({ pattern: engine.kinds.This }),
	case_pattern: (engine) => engine.kinds.True,
	statement: (engine) => engine.kinds.EmptyStatement,
	string: (engine) => engine.build.stringDouble('a')
};

function nodesOf(grammar: string): ModelNode[] {
	const text = readFileSync(join(PACKAGES_DIR, grammar, '.smtree', 'node-model.json5'), 'utf8');
	return text
		.split('\n')
		.filter((line) => line.startsWith('\t\t{"kind"'))
		.map((line) => JSON.parse(line.trim().replace(/,$/, '')) as ModelNode);
}

const pascal = (name: string) => name.replace(/(^|_)([a-z0-9])/g, (_, __, c: string) => c.toUpperCase());

function declaredSample(slot: Slot, engine: Engine, preferredDefault: string | undefined): Sample {
	const alternatives = (slot.values ?? []).filter((v) => v.value !== undefined || v.parseKind !== undefined);
	if (slot.storageInfo === 'boolean') return { ok: true, value: true };
	if (alternatives.length === 0) return { ok: false, reason: `no declared form (${slot.name})` };
	for (const alternative of alternatives) {
		const kindId = alternative.parseKind !== undefined ? engine.kinds[pascal(alternative.parseKind)] : undefined;
		const isDefault =
			(preferredDefault !== undefined && alternative.value === preferredDefault) ||
			(slot.optionDefaultArm !== undefined && kindId === slot.optionDefaultArm);
		if (isDefault) continue;
		if (kindId !== undefined) return { ok: true, value: slot.multiple ? [kindId] : kindId, text: alternative.value };
		if (alternative.value !== undefined) return { ok: true, value: alternative.value, text: alternative.value };
	}
	return { ok: false, reason: `no declared form other than the default (${slot.name})` };
}

function refSample(
	refs: NonNullable<Slot['values']>,
	engine: Engine,
	byKind: ReadonlyMap<string, ModelNode>,
	depth: number
): unknown {
	const kindOf = (ref: NonNullable<Slot['values']>[number]) => ref.name ?? ref.parseKind ?? '';
	const fixed = refs.find((ref) => byKind.get(kindOf(ref))?.unit === true);
	if (fixed !== undefined) return engine.kinds[pascal(fixed.parseKind ?? '')];
	const ref = refs.find((candidate) => kindOf(candidate) === 'identifier') ?? refs[0]!;
	const configured = CONFIG_SAMPLES[kindOf(ref)];
	if (configured !== undefined) return configured(engine);
	const node = byKind.get(kindOf(ref));
	if (node?.slots === undefined || depth >= MAX_HOPS) return engine.build.identifier('a');
	const config: Record<string, unknown> = {};
	for (const slot of node.slots.filter((s) => s.required)) {
		const inner = (slot.values ?? []).filter((v) => v.kind === 'node-ref');
		const value = inner.length > 0 ? refSample(inner, engine, byKind, depth + 1) : (slot.values ?? []).find((v) => v.value !== undefined)?.value;
		config[slot.propertyName] = slot.multiple ? [value] : value;
	}
	if (node.modelType === 'list') return Object.values(config).flat();
	return { $type: engine.kinds[pascal(ref.parseKind ?? node.kind)], ...config };
}

function fillerFor(slot: Slot, engine: Engine, byKind: ReadonlyMap<string, ModelNode>): Sample {
	const values = slot.values ?? [];
	if (slot.storageInfo === 'boolean') return { ok: true, value: true };
	const configured = values.find((v) => v.kind === 'node-ref' && CONFIG_SAMPLES[v.parseKind ?? ''] !== undefined);
	const sample = configured === undefined ? undefined : CONFIG_SAMPLES[configured.parseKind ?? ''];
	if (sample !== undefined) return { ok: true, value: sample(engine) };
	const refs = values.filter((v) => v.kind === 'node-ref');
	if (refs.length > 0) {
		const value = refSample(refs, engine, byKind, 0);
		if (value !== undefined) return { ok: true, value: slot.multiple ? [value] : value };
		return { ok: false, reason: `no model sample for slot ${slot.name}` };
	}
	const terminal = values.find((v) => v.value !== undefined);
	if (terminal?.value !== undefined) return { ok: true, value: terminal.value };
	return { ok: false, reason: `no model sample for slot ${slot.name} (${slot.storageInfo ?? '?'})` };
}

function sampleAll(
	slots: readonly Slot[],
	engine: Engine,
	byKind: ReadonlyMap<string, ModelNode>
): { ok: true; values: Record<string, unknown> } | { ok: false; reason: string } {
	const values: Record<string, unknown> = {};
	for (const slot of slots) {
		const sample = fillerFor(slot, engine, byKind);
		if (!sample.ok) return { ok: false, reason: sample.reason };
		values[slot.propertyName] = sample.value;
	}
	return { ok: true, values };
}

const isUnion = (slot: Slot) => (slot.values ?? []).filter((v) => v.kind === 'node-ref').length > 1;

function ownerPaths(root: ModelNode, byKind: Map<string, ModelNode>): Hop[][] {
	const out: Hop[][] = [];
	const walk = (node: ModelNode, path: Hop[]) => {
		if (path.length >= MAX_HOPS) return;
		for (const slot of node.slots ?? []) {
			for (const ref of (slot.values ?? []).filter((v) => v.kind === 'node-ref')) {
				const childKind = ref.name ?? ref.parseKind;
				const child = childKind === undefined ? undefined : byKind.get(childKind);
				if (child === undefined || child === root || path.some((hop) => hop.child === child)) continue;
				const next = [...path, { parent: node, slot, child }];
				if ((child.slots ?? []).some((s) => s.registered === true)) out.push(next);
				walk(child, next);
			}
		}
	};
	walk(root, []);
	return out;
}

type Row = { kind: string; form: string; route: string; result: string };
type Gap = { key: string; text: string };
type Probed = { rows: Row[]; gaps: Gap[]; unbuildable: string[] };

function probe(engine: Engine, coercers: Coercers, view: ViewNode, root: ModelNode, nodes: ModelNode[], grammar: string): Probed {
	const byKind = new Map(nodes.map((node) => [node.kind, node]));
	const rows: Row[] = [];
	const gaps: Gap[] = [];
	const unbuildable: string[] = [];
	const build = coercers[`coerceTo${pascal(root.kind)}`];
	for (const path of ownerPaths(root, byKind)) {
		const owner = path[path.length - 1]!.child;
		const chain = [root, ...path.map((hop) => hop.child)];
		const label = `${grammar} ${[root.kind, ...path.map((hop) => `${hop.slot.name}>${hop.child.kind}`)].join('.')}`;
		if (build === undefined) {
			unbuildable.push(label);
			continue;
		}
		const ownerId = engine.kinds[pascal(owner.kind)];
		for (const option of (owner.slots ?? []).filter((s) => s.registered === true)) {
			const preferredDefault = chain.map((node) => node.delimiterPreference).find((p) => p?.facet.name === option.name)?.facet.optionDefaultArm;
			const sample = declaredSample(option, engine, preferredDefault);
			const restFor = (node: ModelNode, excluded: Slot | undefined) =>
				sampleAll(
					(node.slots ?? []).filter((s) => s.required && s !== excluded && !(node === owner && s.name === option.name)),
					engine,
					byKind
				);
			const rests = path.map((hop, index) => restFor(hop.child, path[index + 1]?.slot));
			const rootRest = restFor(root, path[0]!.slot);
			const kind = `${[root.kind, ...path.map((hop) => hop.slot.name)].join('.')}.${option.propertyName}`;
			if (!sample.ok) {
				gaps.push({ key: `${grammar}:${owner.kind}.${option.name}`, text: `${grammar} ${kind}: ${sample.reason}` });
				continue;
			}
			const failed = [rootRest, ...rests].find((r) => !r.ok);
			if (failed !== undefined) {
				gaps.push({ key: `${grammar}:${owner.kind}.${option.name}`, text: `${grammar} ${kind}: ${(failed as { reason: string }).reason}` });
				continue;
			}
			const route = `${root.factoryShape ?? 'none'}, ${path.length} hop${path.length > 1 ? 's' : ''} to ${owner.kind}`;
			const lexed = owner.modelType === 'lexedPattern';
			const nestedConfig = (tagged: boolean, withOption: boolean) => {
				const ownerConfig = {
					...(tagged ? { $type: ownerId } : {}),
					...(rests[path.length - 1] as { values: object }).values,
					...(withOption ? { [option.propertyName]: sample.value } : {})
				};
				let child: Record<string, unknown> | undefined = lexed && Object.keys(ownerConfig).length === 0 ? undefined : ownerConfig;
				for (let index = path.length - 1; index >= 0; index--) {
					const hop = path[index]!;
					const above = index === 0 ? rootRest : rests[index - 1]!;
					const parentValues = (above as { values: object }).values;
					if (child === undefined) {
						child = { ...parentValues };
						continue;
					}
					const held = isUnion(hop.slot) ? { $type: engine.kinds[pascal(hop.child.kind)], ...child } : child;
					child =
						hop.parent.factoryShape === 'elements'
							? ([held] as unknown as Record<string, unknown>)
							: { ...parentValues, [hop.slot.propertyName]: hop.slot.multiple ? [held] : held };
				}
				return child as Record<string, unknown>;
			};
			const measure = (built: Built): string => {
				const levels: Built[][] = [[built]];
				for (const hop of path) {
					levels.push(
						levels[levels.length - 1]!.flatMap((node) => {
							if (node[hop.slot.propertyName] === undefined) {
								const ahead = path.slice(path.indexOf(hop)).map((later) => engine.kinds[pascal(later.child.kind)]);
								return ahead.includes((node as { $type?: unknown }).$type) ? [node] : [];
							}
							const holder = hop.slot.chain?.storage[0] === hop.child.kind ? storedSlotRead(node, hop.slot.propertyName, `_${hop.slot.name}`, undefined, view) : node[hop.slot.propertyName]?.();
							return (Array.isArray(holder) ? holder : [holder]).filter((c): c is Built => c !== undefined && c !== null);
						})
					);
				}
				const owners = levels[path.length]!;
				const onOwner = owners.length > 0 && owners.every((o) => o[option.propertyName]?.() === sample.value);
				const onOther = levels.slice(0, path.length).some((nodesAt, level) =>
					chain[level]!.slots?.some((s) => s.registered === true && s.propertyName === option.propertyName) === true &&
					nodesAt.some((n) => n[option.propertyName]?.() === sample.value)
				);
				return onOwner && !onOther
					? 'honoured'
					: onOwner
						? 'honoured and also set on an ancestor'
						: onOther
							? 'misrouted to an ancestor'
							: 'dropped';
			};
			const run = (form: string, make: (withOption: boolean) => unknown) => {
				let result: string;
				try {
					if (lexed) {
						const withRender = String(engine.render(make(true)));
						const withoutRender = String(engine.render(make(false)));
						const text = (sample as { text?: string }).text ?? String(sample.value);
						result = withRender !== withoutRender && withRender.includes(text) ? 'honoured' : 'dropped';
					} else {
						const built = make(true) as Built;
						const rendered = String(engine.render(built));
						const text = (sample as { text?: string }).text;
						result = measure(built);
						if (result === 'honoured' && text !== undefined && !rendered.includes(text)) result = `not rendered: ${JSON.stringify(text)} is missing from ${JSON.stringify(rendered)}`;
					}
				} catch (error) {
					result = `threw: ${(error as Error).message.split('\n')[0]}`;
				}
				rows.push({ kind, form, route, result });
			};
			const atRoot = (config: unknown) => (root.factoryShape === 'elements' ? build!(...(config as unknown[])) : build!(config));
			run('config', (withOption) => atRoot(nestedConfig(false, withOption)));
			if (ownerId !== undefined) run('tagged', (withOption) => atRoot(nestedConfig(true, withOption)));
			if (root.factoryShape === 'forwarded' && path.length === 1 && root.factoryFields?.length === 1 && !(root.slots ?? []).some((s) => s.name === option.name)) {
				run('bag', (withOption) => {
					const bag = withOption ? { [option.propertyName]: sample.value } : undefined;
					return owner.factoryShape === 'spread' ? build!({ ...bag }) : build!({ ...(rests[0] as { values: object }).values }, bag);
				});
			}
		}
	}
	return { rows, gaps, unbuildable };
}

describe.each(['object', 'arena'] as const)('a nested child option reaches the child it belongs to, %s storage', (nodeStorage) => {
	it('every form of every option-bearing slot honours the option on the child alone, or throws naming it', async () => {
		const failures: string[] = [];
		const declared = new Set<string>();
		for (const { name, definition } of GRAMMARS) {
			const engine = (await createEngine(definition as never, { nodeStorage })) as unknown as Engine;
			const coercers = scopeBuilders(engine, { ...(await import(`../../${name}/src/factories/coerce.ts`)) }) as unknown as Coercers;
			const { viewNode } = (await import(`../../${name}/src/objects/views.ts`)) as { readonly viewNode: ViewNode };
			try {
				const nodes = nodesOf(name);
				for (const root of nodes) {
					const { rows, gaps } = probe(engine, coercers, viewNode, root, nodes, name);
					for (const gap of gaps) {
						if (DECLARED_GAPS.includes(gap.key)) declared.add(gap.key);
						else failures.push(gap.text);
					}
					for (const row of rows) {
						if (row.result === 'honoured') continue;
						failures.push(`${name} ${row.kind} [${row.form}; ${row.route}]: ${row.result}`);
					}
				}
			} finally {
				engine.dispose();
			}
		}
		expect([...declared].sort()).toEqual([...DECLARED_GAPS].sort());
		expect(failures).toEqual([]);
	});
});
