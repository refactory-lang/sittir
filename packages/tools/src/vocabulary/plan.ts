import { liesUnder } from '@semmetree/model/path-facts';
import { posix } from 'node:path';
import { ANY_WITH, type DeclaredKind, type Feature, type DeclaredSlot, type PathFacts, type Synonyms, type VocabularyAlias, type VocabularySource, aliasTargets, byCodepoint, camel, declaredAliases, type DefaultForm, HOST_NAMESPACES, isKind, lineageOf, namePaths, NEVER, pathChildren, SUB_GRAMMARS } from '@semmetree/codegen/bindings';

export interface Kind {
	readonly qname: string;
	readonly path: string;
	readonly parent: string | undefined;
	readonly feature: Feature | undefined;
	readonly gates: readonly Feature[];
	readonly value?: string;
	readonly text: boolean;
	readonly defaultForm?: DefaultForm;
	readonly restated: readonly string[];
}

export interface Owned {
	readonly feature: Feature;
	readonly slot: DeclaredSlot;
}

export interface Plan {
	readonly features: ReadonlyMap<string, Feature>;
	readonly kinds: ReadonlyMap<string, Kind>;
	readonly aliases: readonly VocabularyAlias[];
	readonly shared: ReadonlyMap<string, Feature>;
	readonly owned: ReadonlyMap<string, ReadonlyMap<string, Owned>>;
	readonly modifiers: ReadonlyMap<string, ReadonlyMap<string, Feature | undefined>>;
	readonly levels: ReadonlyMap<string, readonly string[]>;
	readonly facts: PathFacts;
	readonly crossings: readonly string[];
	readonly issues: readonly string[];
	readonly notes: readonly string[];
}

type Declaration =
	| { readonly gated: false; readonly by: Feature | undefined; readonly slot: DeclaredSlot }
	| { readonly gated: true; readonly by: Feature; readonly slot: DeclaredSlot };

export const RESERVED_ALIASES: ReadonlySet<string> = new Set(['features', 'gate', 'V']);

export const stubAlias = (feature: Feature): string => posix.basename(feature.dir).replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
const owner = (feature: Feature | undefined): string => feature?.name ?? 'the base';

export function closure(name: string, features: ReadonlyMap<string, Feature>): Set<string> {
	const out = new Set<string>();
	const visit = (n: string): void => {
		const feature = features.get(n);
		if (feature === undefined || out.has(n)) return;
		out.add(n);
		for (const parent of feature.parents) visit(parent);
	};
	visit(name);
	return out;
}

const extending = (descendant: Feature | undefined, ancestor: Feature | undefined, features: ReadonlyMap<string, Feature>): boolean =>
	descendant !== undefined && ancestor !== undefined && closure(descendant.name, features).has(ancestor.name);

function gatesOf(kind: Kind, line: readonly string[], addedAt: ReadonlyMap<string, readonly Feature[]>, features: ReadonlyMap<string, Feature>): readonly Feature[] {
	const adding = new Set((kind.text ? [kind.path] : line).flatMap((at) => addedAt.get(at) ?? []));
	return [...adding].filter((feature) => ![...adding].some((other) => other !== feature && extending(other, feature, features))).sort((a, b) => byCodepoint(a.name, b.name));
}

export const composes = (composed: ReadonlySet<string>, kind: Kind | undefined): boolean => kind === undefined || kind.gates.every(({ name }) => composed.has(name));

export function plan(source: VocabularySource): Plan {
	const issues: string[] = [];
	const notes: string[] = [];
	const features = checkedFeatures(source, issues);

	const declaredKinds: { readonly d: DeclaredKind; readonly feature: Feature | undefined; readonly line?: Feature; readonly value?: string }[] = [
		...source.kinds.map((d) => ({ d, feature: undefined })),
		...[...features.values()].flatMap((feature) => feature.stubs.filter(isKind).map((d) => ({ d, feature }))),
		...source.facts.derived.map((d) => ({ d, feature: features.get(d.feature), line: features.get(d.line.feature ?? ''), value: d.value }))
	];
	const addedAt = new Map(declaredKinds.map(({ d, feature, line }) => [d.path, [line, feature].filter((adding) => adding !== undefined)]));
	const pathOf = new Map<string, { readonly path: string; readonly feature: Feature | undefined }>();
	for (const { d, feature } of declaredKinds) {
		const prior = pathOf.get(d.qname);
		if (prior === undefined) pathOf.set(d.qname, { path: d.path, feature });
		else if (prior.path !== d.path) issues.push(`${d.qname}: ${owner(prior.feature)} gives it the path ${prior.path}, and ${owner(feature)} gives it ${d.path}`);
	}
	const kinds = new Map<string, Kind>();
	const byQname = new Map<string, Kind>();
	const declarations = new Map<string, Map<string, Declaration[]>>();
	const declare = (path: string, d: Declaration): void => {
		const byName = declarations.get(path) ?? new Map<string, Declaration[]>();
		byName.set(d.slot.name, [...(byName.get(d.slot.name) ?? []), d]);
		declarations.set(path, byName);
	};
	for (const { d, feature, value } of declaredKinds) {
		if (pathOf.get(d.qname)?.path !== d.path) continue;
		const prior = kinds.get(d.path);
		if (prior !== undefined) {
			issues.push(`${d.path}: declared by ${owner(prior.feature)} and ${owner(feature)}`);
			continue;
		}
		if (!source.modules.has(topSegment(d.qname))) {
			issues.push(`${d.path}: ${owner(feature)} declares it in ${topSegment(d.qname)}, a namespace no base file declares`);
			continue;
		}
		const parent = d.parent === undefined ? undefined : pathOf.get(d.parent)?.path;
		if (d.parent !== undefined && parent === undefined) issues.push(`${d.path} extends ${d.parent}, which is not a kind`);
		if (parent !== undefined && (parent === d.path || !liesUnder(d.path, parent))) issues.push(`${d.path} extends ${parent}, which is not a level above it`);
		const defaultForm = source.defaultForms.get(d.path);
		const kind: Kind = { qname: d.qname, path: d.path, parent, feature, gates: [], ...(value === undefined ? {} : { value }), text: d.text === true, ...(defaultForm === undefined ? {} : { defaultForm }), restated: [] };
		kinds.set(d.path, kind);
		byQname.set(d.qname, kind);
		for (const slot of d.slots) declare(d.path, { gated: false, by: feature, slot });
	}
	for (const kind of kinds.values()) {
		const parent = kind.parent === undefined ? undefined : kinds.get(kind.parent);
		if (parent?.feature === undefined || kind.value !== undefined) continue;
		if (kind.feature === undefined) issues.push(`${kind.path} is a base kind under ${parent.path}, which ${parent.feature.name} adds`);
		else if (!closure(kind.feature.name, features).has(parent.feature.name)) {
			notes.push(`${kind.feature.name} adds ${kind.path} under ${parent.path}, which ${parent.feature.name} adds, and does not extend it`);
		}
	}
	for (const fact of source.facts.order) {
		if (!source.facts.values.some((value) => value.fact === fact)) issues.push(`${fact}: a fact a path keeps, and no feature declares a value of it`);
		if (!source.facts.lines.some((line) => line.fact === fact && line.takes)) issues.push(`${fact}: a fact a path keeps, and no kind takes it`);
	}
	const valueNames = new Set(source.facts.values.map(({ qname }) => qname));
	for (const line of source.facts.lines) for (const name of line.values) if (!valueNames.has(name)) issues.push(`${line.path} says it takes ${name}, which no feature declares as a value of ${line.fact}`);
	for (const line of source.facts.lines)
		if (!line.takes && !source.facts.lines.some((above) => above.takes && above.fact === line.fact && liesUnder(line.path, above.path))) issues.push(`${line.path} says it takes no ${line.fact}, and no kind above it takes one`);
	for (const feature of features.values()) {
		for (const stub of feature.stubs) {
			if (isKind(stub) || stub.target !== undefined || stub.shared === true) continue;
			const kind = byQname.get(stub.qname);
			if (kind === undefined) issues.push(`${feature.name}: ${stub.qname} adds slots to a kind the vocabulary does not declare`);
			else for (const slot of stub.slots) declare(kind.path, { gated: true, by: feature, slot });
		}
	}

	const lines = new Map([...kinds.keys()].map((path) => [path, lineageOf(path, (at) => kinds.get(at))]));
	for (const kind of kinds.values()) kinds.set(kind.path, { ...kind, gates: gatesOf(kind, lines.get(kind.path) ?? [], addedAt, features) });
	const owned = ownership(declarations, kinds, lines, features, issues);
	const leavesOut = (path: string, list: readonly Declaration[]): boolean => kinds.get(path)?.value !== undefined && list.every(({ slot }) => slot.type === NEVER);
	for (const kind of kinds.values()) kinds.set(kind.path, { ...kind, restated: restatedAt(kind.path, lines, declarations).filter((name) => !leavesOut(kind.path, declarations.get(kind.path)!.get(name)!)) });
	const flags = new Map([...kinds.keys()].map((path) => [path, flagsOf(path, lines, declarations, owned)] as const));
	const flagsAt = flagsAtOf(kinds, flags);
	issues.push(...flagSegments(kinds, flagsAt));
	issues.push(...flagOwners(declarations, owned, lines, features));
	const aliases = declaredAliases(source);
	issues.push(...synonymCollisions(source.synonyms, kinds, aliases, declarations, lines, flagsAt));
	for (const [path, slots] of owned) {
		for (const [name, o] of slots) {
			for (const [other, byName] of declarations) {
				const list = byName.get(name);
				if (other === path || list === undefined || leavesOut(other, list)) continue;
				const by = owned.get(other)?.get(name)?.feature;
				if (by === o.feature || (by === undefined && list.every((d) => d.gated))) continue;
				const declaring = by ?? kinds.get(other)?.feature;
				const declaresItself = by === undefined && declaring !== undefined && list.every((d) => d.slot.type === o.slot.type);
				const declarer = by?.name ?? `the kind, which ${owner(declaring)} adds,`;
				if (lines.get(other)?.includes(path) && !declaresItself && !extending(declaring, o.feature, features))
					issues.push(`${o.feature.name} owns ${name} at ${path}, and ${declarer} declares it at ${other}, which inherits it, without extending ${o.feature.name}`);
				if (lines.get(path)?.includes(other) && !extending(o.feature, declaring, features))
					issues.push(`${o.feature.name} owns ${name} at ${path}, and ${declarer} declares it at ${other}, which it inherits from, and ${o.feature.name} does not extend ${owner(declaring)}`);
			}
		}
	}
	const ownedNames = new Set([...owned.values()].flatMap((slots) => [...slots.keys()]));
	for (const name of [...ownedNames].sort(byCodepoint)) {
		const left = [...declarations]
			.filter(([path, byName]) => kinds.get(path)?.feature === undefined && !owned.get(path)?.has(name) && byName.get(name)?.some((d) => !d.gated) === true)
			.map(([path]) => path)
			.sort(byCodepoint);
		if (left.length > 0) notes.push(`${name} is gated at some kinds and stays in the base at ${left.length}: ${left.join(', ')}`);
	}

	issues.push(...aliasIssues(aliases, kinds));
	const crossings = crossingsOf(aliases, declarations, namePaths(declaredKinds.map(({ d }) => d)));
	const levelArms = levels([...kinds.values()], aliases);
	const shared = new Map<string, Feature>();
	for (const feature of features.values()) {
		for (const stub of feature.stubs) {
			if (stub.shared !== true) continue;
			const prior = shared.get(stub.qname);
			if (prior !== undefined) issues.push(`${stub.qname}: declared by ${prior.name} and ${feature.name}; a shared union has one owner`);
			shared.set(stub.qname, feature);
			if (!levelArms.has(stub.qname.slice(0, stub.qname.lastIndexOf('.')))) issues.push(`${stub.qname}: ${feature.name} declares it in a namespace that is no level`);
		}
	}

	return { features, kinds, aliases, shared, owned, modifiers: flags, levels: levelArms, facts: source.facts, crossings, issues, notes };
}

const topSegment = (path: string): string => path.replace(/\..*$/, '');

const lastPathSegment = (path: string): string => path.slice(path.lastIndexOf('.') + 1);

function aliasIssues(aliases: readonly VocabularyAlias[], kinds: ReadonlyMap<string, Kind>): string[] {
	const out: string[] = [];
	const holds = (at: string): boolean => [...kinds.keys()].some((path) => path.startsWith(`${at}.`));
	const names = (namespace: string, segment: string): boolean =>
		[...kinds.keys()].some((path) => path.startsWith(`${namespace}.`) && path.slice(namespace.length + 1).split('.').includes(segment));
	const mayDepart = (alias: VocabularyAlias): boolean => {
		const [root, segment] = [topSegment(alias.path), lastPathSegment(alias.target)];
		return (SUB_GRAMMARS.has(root) && topSegment(alias.target) === root) || names(alias.path.slice(0, alias.path.lastIndexOf('.')), segment);
	};
	const ownerOf = (alias: VocabularyAlias): string => alias.feature ?? 'the base';
	const seen = new Map<string, VocabularyAlias>();
	for (const alias of aliases) {
		const prior = seen.get(alias.path);
		if (prior !== undefined) out.push(`${alias.path}: an alias declared by ${ownerOf(prior)} and ${ownerOf(alias)}; an alias has one owner`);
		seen.set(alias.path, alias);
		if (kinds.has(alias.path)) out.push(`${alias.path}: ${ownerOf(alias)} declares it as an alias, and it is a kind`);
		else if (holds(alias.path)) out.push(`${alias.path}: ${ownerOf(alias)} declares it as an alias, and it is a namespace`);
		if (!kinds.has(alias.target) && !holds(alias.target)) {
			out.push(`${alias.path}: its target ${alias.target} is neither a kind nor a namespace`);
			continue;
		}
		if (lastPathSegment(alias.path) !== lastPathSegment(alias.target) && !mayDepart(alias)) out.push(`${alias.path}: an alias path is its namespace and its target's last segment, and its target is ${alias.target}`);
		const named = alias.targetName.replace(/\.Any$/, '');
		const expected = holds(alias.target) ? `${named}.Any` : named;
		if (alias.targetName !== expected) out.push(`${alias.path}: its target is written V.${alias.targetName}; write V.${expected}, which covers what lies beneath ${alias.target}`);
		if ([alias.target, ...aliasTargets(alias.target, aliases)].some((at) => liesUnder(alias.path, at))) out.push(`${alias.path}: the alias to ${alias.target} closes a cycle; inclusion is a DAG`);
	}
	return out;
}

const levelOf = (path: string): string | undefined => {
	const root = topSegment(path);
	return HOST_NAMESPACES.has(root) ? 'host' : SUB_GRAMMARS.has(root) ? root : undefined;
};

function crossingsOf(aliases: readonly VocabularyAlias[], declarations: ReadonlyMap<string, ReadonlyMap<string, readonly Declaration[]>>, pathOf: (name: string) => string): string[] {
	const out: string[] = [];
	for (const alias of aliases) {
		const at = levelOf(alias.path);
		const to = levelOf(alias.target);
		if (at !== undefined && to !== undefined && at !== to) out.push(`${alias.path}: its target ${alias.target} lies across a sub-grammar boundary`);
	}
	for (const [path, byName] of declarations) {
		for (const [name, list] of byName) {
			const spelled = list.flatMap(({ slot }) => slot.references.filter((reference) => !lastPathSegment(reference).startsWith(ANY_WITH)));
			const roots = [...new Set(spelled.map((reference) => topSegment(pathOf(reference))))].filter((root) => levelOf(root) !== undefined).sort(byCodepoint);
			if (new Set(roots.map(levelOf)).size > 1) out.push(`${path}.${name}: its type spells kinds of ${roots.slice(0, -1).join(', ')} and ${roots.at(-1)} outside an AnyWith type`);
		}
	}
	return out.sort(byCodepoint);
}

function restatedAt(path: string, lines: ReadonlyMap<string, readonly string[]>, declarations: ReadonlyMap<string, ReadonlyMap<string, readonly Declaration[]>>): string[] {
	const inherited = new Set((lines.get(path) ?? []).filter((at) => at !== path).flatMap((at) => [...(declarations.get(at)?.keys() ?? [])]));
	return [...(declarations.get(path)?.keys() ?? [])].filter((name) => inherited.has(name)).sort(byCodepoint);
}

function checkedFeatures(source: VocabularySource, issues: string[]): Map<string, Feature> {
	const features = new Map<string, Feature>();
	for (const feature of source.features) {
		const prior = features.get(feature.name);
		if (prior === undefined) features.set(feature.name, feature);
		else issues.push(`${feature.name}: declared by features/${prior.dir} and features/${feature.dir}`);
	}
	const contextKeys = new Set([...source.kinds.map((d) => topSegment(d.path)), 'slots', 'texts', 'unmapped']);
	const byDir = new Map([...features.values()].map((f) => [f.dir, f]));
	const byKey = new Map<string, Feature>();
	const byAlias = new Map<string, Feature>();
	for (const feature of features.values()) {
		for (const parent of feature.parents) if (!features.has(parent)) issues.push(`${feature.name} extends ${parent}, which is not a feature`);
		const outer = byDir.get(posix.dirname(feature.dir));
		if (outer !== undefined && !feature.parents.includes(outer.name)) issues.push(`${feature.name} sits in features/${outer.dir} but does not extend ${outer.name}`);
		const sameKey = byKey.get(feature.key);
		if (sameKey !== undefined) issues.push(`${sameKey.name} and ${feature.name} have the marker key ${feature.key}`);
		byKey.set(feature.key, feature);
		if (contextKeys.has(feature.key)) issues.push(`${feature.name}'s marker key ${feature.key} is a key of every context`);
		const alias = stubAlias(feature);
		const sameAlias = byAlias.get(alias);
		if (sameAlias !== undefined || RESERVED_ALIASES.has(alias)) issues.push(`${feature.name}'s folder name gives the alias ${alias}, which ${sameAlias?.name ?? 'the augmentation'} already uses`);
		byAlias.set(alias, feature);
		for (const file of feature.unexported) issues.push(`features/${feature.dir}/index.ts does not export ${file}`);
	}
	return features;
}

function ownership(
	declarations: ReadonlyMap<string, ReadonlyMap<string, readonly Declaration[]>>,
	kinds: ReadonlyMap<string, Kind>,
	lines: ReadonlyMap<string, readonly string[]>,
	features: ReadonlyMap<string, Feature>,
	issues: string[]
): Map<string, Map<string, Owned>> {
	const owned = new Map<string, Map<string, Owned>>();
	for (const [path, byName] of declarations) {
		for (const [name, list] of byName) {
			const kindOwn = list.find((d) => !d.gated);
			const optional = list.filter((d) => d.gated && d.slot.optional);
			if (kindOwn === undefined && optional.length > 1) {
				issues.push(`${path}.${name}: owned by ${optional.map((d) => owner(d.by)).join(' and ')}`);
				continue;
			}
			const first = kindOwn ?? optional[0] ?? (list.length === 1 ? list[0] : undefined);
			if (first === undefined) {
				issues.push(`${path}.${name}: required by ${list.map((d) => owner(d.by)).join(' and ')}, and declared optional by none`);
				continue;
			}
			if (first.gated) {
				const slots = owned.get(path) ?? new Map<string, Owned>();
				slots.set(name, { feature: first.by, slot: first.slot });
				owned.set(path, slots);
			}
			if (first.gated && !first.slot.optional)
				for (const [at, line] of lines) {
					const adding = kinds.get(at)?.feature;
					if (line.includes(path) && kinds.get(at)?.gates.some((gate) => extending(gate, first.by, features)) !== true)
						issues.push(`${at}.${name}: required by ${first.by.name}${at === path ? '' : ` at ${path}`}, and ${owner(adding)} adds the kind without extending it`);
				}
			for (const d of list) {
				if (d === first) continue;
				const restates = d.gated && !d.slot.optional && first.slot.optional && d.slot.type === first.slot.type;
				if (!restates) {
					issues.push(`${path}.${name}: declared by ${owner(first.by)} and by ${owner(d.by)}`);
					continue;
				}
				if (first.by !== undefined && !closure(d.by.name, features).has(first.by.name)) {
					issues.push(`${d.by.name} restates ${path}.${name}, which ${first.by.name} owns, and does not extend ${first.by.name}`);
				}
			}
		}
	}
	return owned;
}

function flagsOf(
	path: string,
	lines: ReadonlyMap<string, readonly string[]>,
	declarations: ReadonlyMap<string, ReadonlyMap<string, readonly Declaration[]>>,
	owned: ReadonlyMap<string, ReadonlyMap<string, Owned>>
): Map<string, Feature | undefined> {
	const seen = new Set<string>();
	const flags = new Map<string, Feature | undefined>();
	for (const line of lines.get(path) ?? []) {
		for (const [name, list] of declarations.get(line) ?? []) {
			if (seen.has(name)) continue;
			seen.add(name);
			if (list.some((d) => d.slot.modifier)) flags.set(name, owned.get(line)?.get(name)?.feature);
		}
	}
	return flags;
}

function flagsAtOf(kinds: ReadonlyMap<string, Kind>, flags: ReadonlyMap<string, ReadonlyMap<string, Feature | undefined>>): (prefix: string) => ReadonlySet<string> {
	const kindAt = (prefix: string): string | undefined => {
		for (let at = prefix; ; at = at.slice(0, at.lastIndexOf('.'))) {
			if (kinds.has(at)) return at;
			if (!at.includes('.')) return undefined;
		}
	};
	return (prefix) => {
		const at = kindAt(prefix);
		return new Set(at === undefined ? [] : (flags.get(at)?.keys() ?? []));
	};
}

function flagOwners(
	declarations: ReadonlyMap<string, ReadonlyMap<string, readonly Declaration[]>>,
	owned: ReadonlyMap<string, ReadonlyMap<string, Owned>>,
	lines: ReadonlyMap<string, readonly string[]>,
	features: ReadonlyMap<string, Feature>
): string[] {
	const holders = new Map<string, Map<string, Feature | undefined>>();
	for (const [path, byName] of declarations)
		for (const [name, list] of byName) {
			if (!list.some((d) => d.slot.modifier)) continue;
			const at = holders.get(name) ?? new Map<string, Feature | undefined>();
			holders.set(name, at.set(path, owned.get(path)?.get(name)?.feature ?? list.find((d) => !d.gated)?.by));
		}
	const beneathOnly = (path: string, above: string): boolean => path !== above && liesUnder(path, above) && lines.get(path)?.includes(above) !== true;
	return [...holders].flatMap(([name, at]) =>
		[...at].flatMap(([path, by]) =>
			[...at]
				.filter(([above, aboveBy]) => beneathOnly(path, above) && by !== aboveBy && !extending(by, aboveBy, features))
				.map(([above, aboveBy]) => `${path}: ${owner(by)} declares the modifier ${name}, and ${owner(aboveBy)} declares it at ${above}, above it`)
		)
	);
}

function flagSegments(kinds: ReadonlyMap<string, Kind>, flagsAt: (prefix: string) => ReadonlySet<string>): string[] {
	const out = new Set<string>();
	for (const path of kinds.keys()) {
		const segments = path.split('.');
		for (const [i, segment] of segments.entries()) {
			const prefix = segments.slice(0, i).join('.');
			if (i > 0 && flagsAt(prefix).has(segment)) out.add(`${prefix}.${segment}: ${segment} is a modifier of ${prefix}`);
		}
	}
	return [...out];
}

const SEGMENT = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;

function synonymCollisions(
	synonyms: Synonyms,
	kinds: ReadonlyMap<string, Kind>,
	aliases: readonly VocabularyAlias[],
	declarations: ReadonlyMap<string, ReadonlyMap<string, readonly Declaration[]>>,
	lines: ReadonlyMap<string, readonly string[]>,
	modifiersAt: (prefix: string) => ReadonlySet<string>
): string[] {
	const out: string[] = [];
	const children = pathChildren([...kinds.keys(), ...aliases.map(({ path }) => path)]);
	const positionsOf = (level: string, canonical: string): string[] =>
		[...children].flatMap(([parent, segments]) => (topSegment(parent) === level && segments.has(canonical) ? [`${parent}.${canonical}`] : []));
	const spelling = (owner: string, word: string): void => {
		if (!SEGMENT.test(word)) out.push(`${owner}: the synonym ${word} is not spelled as a segment, in lower case with its words joined by _`);
	};
	const flagSynonyms = (flag: string): readonly string[] => synonyms.modifiers.get(flag) ?? [];
	for (const [level, table] of synonyms.levels) {
		for (const [canonical, words] of table) {
			for (const word of words) spelling(`${level}.${canonical}`, word);
			const positions = positionsOf(level, canonical);
			if (positions.length === 0) out.push(`${level}: the synonyms of ${canonical} have no position, since ${canonical} is no segment of the level`);
			for (const position of positions) {
				const parent = position.slice(0, position.lastIndexOf('.'));
				const siblings = [...(children.get(parent) ?? [])].filter((sibling) => sibling !== canonical);
				const flags = [...modifiersAt(parent)];
				for (const word of words) {
					if (siblings.includes(word)) out.push(`${position}: the synonym ${word} is the sibling segment ${parent}.${word}`);
					for (const sibling of siblings.filter((other) => byCodepoint(canonical, other) < 0 && table.get(other)?.includes(word) === true))
						out.push(`${position}: the synonym ${word} is also a synonym of the sibling ${parent}.${sibling}`);
					for (const flag of flags.filter((name) => camel(word) === name)) out.push(`${position}: the synonym ${word} is the modifier ${flag}, which ${parent} has`);
					for (const flag of flags.filter((name) => flagSynonyms(name).includes(word)))
						out.push(`${position}: the synonym ${word} is a synonym of the modifier ${flag}, which ${parent} has`);
				}
			}
		}
	}
	const allFlags = new Set([...kinds.keys()].flatMap((path) => [...modifiersAt(path)]));
	for (const [flag, words] of synonyms.modifiers) {
		if (!allFlags.has(flag)) out.push(`#${flag}: the modifiers' synonyms name it, and no kind has it as a modifier`);
		const holders = [...kinds.keys()].filter((path) => modifiersAt(path).has(flag));
		for (const word of words) {
			spelling(`#${flag}`, word);
			if (allFlags.has(camel(word))) out.push(`#${flag}: the synonym ${word} is the modifier ${camel(word)}`);
			for (const [other, theirs] of synonyms.modifiers)
				if (byCodepoint(flag, other) < 0 && theirs.includes(word)) out.push(`#${flag}: the synonym ${word} is also a synonym of the modifier ${other}`);
			const slotHolders = holders.filter(
				(holder) => camel(word) !== flag && (lines.get(holder) ?? []).some((at) => declarations.get(at)?.has(camel(word)) === true)
			);
			if (slotHolders.length > 0) out.push(`#${flag}: the synonym ${word} is a slot of ${slotHolders.join(', ')}, which have the modifier`);
			const beneath = [...children].flatMap(([parent, segments]) =>
				!modifiersAt(parent).has(flag)
					? []
					: [...segments].filter((child) => child === word || synonyms.levels.get(topSegment(parent))?.get(child)?.includes(word) === true).map((child) => `${parent}.${child}`)
			);
			if (beneath.length > 0) out.push(`#${flag}: the synonym ${word} spells ${beneath.join(', ')}, beneath kinds that have the modifier`);
		}
	}
	return out;
}

function levels(kinds: readonly { readonly qname: string; readonly path: string }[], aliases: readonly VocabularyAlias[]): Map<string, readonly string[]> {
	const levelPath = namePaths(kinds);
	const namespaces = new Set<string>();
	for (const kind of kinds) {
		const segments = kind.qname.split('.');
		namespaces.add(topSegment(kind.qname));
		for (let i = 1; i < segments.length; i++) namespaces.add(segments.slice(0, i).join('.'));
	}
	const sorted = [...kinds, ...aliases.map(({ name, path }) => ({ qname: name, path }))].sort((a, b) => byCodepoint(a.qname, b.qname));
	return new Map(
		[...namespaces].sort(byCodepoint).map((ns) => {
			const at = levelPath(ns);
			return [ns, sorted.filter((k) => liesUnder(k.path, at)).map((k) => k.qname)] as const;
		})
	);
}
