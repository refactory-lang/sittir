import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix, sep } from 'node:path';
import { liesUnder } from '@semmetree/model/path-facts';
import { type BindingFacts, type ClaimFact, isNamedSlot, type SlotFact, type NamedSlotFact, type SlotModel, SUB_GRAMMARS, VOCABULARY_DIR } from './facts.ts';
import { capturePaths, envelopeTargets, kindVocabs, slotTargets, readsByKind, refinedContainers } from './routes.ts';
import { boundKindName, camel, snake } from './names.ts';
import { grammarDisplayName } from '../grammars.ts';
import { type PathFacts, pathFacts, withoutFacts } from './path-facts.ts';
import { runPinned } from './read.ts';

export const AUGMENTATION = 'augment.ts';
export const EMPTY_LISTS_KEPT_APART = 'empty-lists-kept-apart.json';
export const COMPOSITIONS = 'compositions.ts';

export const compositionOf = (grammar: string): string => `${grammarDisplayName(grammar)}Features`;
export const FEATURES = 'features';
export const MODIFIED = 'Modified';
export const MODIFIER = 'Modifier';
export const TEXT = 'Text';
export const TEXTS = 'texts';
export const TEXT_PATHS = 'TextPaths';
export const SLOT = 'Slot';
export const GATED = 'gate.In';
export const REFINED_BY = 'RefinedBy';
export const PATH_FACTS = 'PathFacts';
export const SUB_KIND_OF = 'SubKindOf';
export const SYNONYMS = 'Synonyms';
export const DEFAULT_FORM = 'DefaultForm';
export const ANY_WITH = 'AnyWith';
export const NEVER = 'never';
export const EXCLUDE = 'Exclude';
export const ANY = 'Any';

export type ArityArm = 'one' | 'list' | { readonly features: readonly string[]; readonly within: readonly ArityArm[]; readonly without: readonly ArityArm[] };

export interface DeclaredSlot {
	readonly name: string;
	readonly optional: boolean;
	readonly type: string;
	readonly arity?: SlotArity;
	readonly gatedArity?: readonly ArityArm[];
	readonly modifier: boolean;
	readonly references: readonly string[];
	readonly literals: readonly string[];
	readonly keys?: readonly string[];
	readonly slotted?: true;
	readonly admitsNull?: true;
	readonly fact?: true;
}

export interface Declared {
	readonly qname: string;
	readonly path: string | undefined;
	readonly parent: string | undefined;
	readonly heritage: readonly string[];
	readonly restated: readonly string[];
	readonly slots: readonly DeclaredSlot[];
	readonly text?: true;
	readonly target?: string;
	readonly shared?: true;
	readonly within?: readonly string[];
	readonly without?: readonly string[];
	readonly facts?: readonly string[];
	readonly defaultForm?: { readonly name: string } | { readonly place: string };
}

export type DefaultForm = { readonly path: string } | { readonly place: string };

export interface DeclaredKind extends Declared {
	readonly path: string;
}

export interface DeclaredAlias extends Declared {
	readonly target: string;
}

export interface VocabularyAlias {
	readonly name: string;
	readonly path: string;
	readonly targetName: string;
	readonly target: string;
	readonly feature: string | undefined;
}

export const isKind = (d: Declared): d is DeclaredKind => d.path !== undefined;

export const isAlias = (d: Declared): d is DeclaredAlias => d.target !== undefined;

export const byCodepoint = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export interface Feature {
	readonly name: string;
	readonly key: string;
	readonly parents: readonly string[];
	readonly dir: string;
	readonly stubs: readonly Declared[];
	readonly unexported: readonly string[];
}

export type SynonymTable = ReadonlyMap<string, readonly string[]>;

export interface Synonyms {
	readonly levels: ReadonlyMap<string, SynonymTable>;
	readonly modifiers: SynonymTable;
}

export interface VocabularySource {
	readonly kinds: readonly DeclaredKind[];
	readonly aliases: readonly DeclaredAlias[];
	readonly modules: ReadonlyMap<string, string>;
	readonly synonyms: Synonyms;
	readonly features: readonly Feature[];
	readonly facts: PathFacts;
	readonly defaultForms: ReadonlyMap<string, DefaultForm>;
	readonly compositions: ReadonlyMap<string, readonly string[]>;
	readonly texts: readonly string[];
}

export interface FeatureIndex {
	readonly marker: { readonly name: string; readonly key: string; readonly parents: readonly string[] } | null;
	readonly exports: readonly string[];
}

export type SlotArity = 'list' | 'either';

export interface VocabularySlot {
	readonly optional: boolean;
	readonly arity?: SlotArity;
	readonly gatedArity?: readonly ArityArm[];
	readonly modifier: boolean;
	readonly slot?: true;
	readonly features?: readonly string[];
	readonly excluded?: true;
	readonly scalar?: VocabularyScalar;
	readonly text?: true;
	readonly admitsNull?: true;
}

export type VocabularyScalar = 'number' | 'bigint';

const scalarOf = (type: string): { readonly scalar?: VocabularyScalar } => {
	const arms = type.split('|').map((arm) => arm.trim());
	if (arms.length === 0 || !arms.every((arm) => arm === 'number' || arm === 'bigint')) return {};
	return { scalar: arms.includes('number') ? 'number' : 'bigint' };
};

const textOf = (m: DeclaredSlot): { readonly text?: true } => (m.name === '$value' && m.type === 'string' ? { text: true } : {});

export interface VocabularyKind {
	readonly name: string;
	readonly own: ReadonlyMap<string, VocabularySlot>;
	readonly parent: string | undefined;
	readonly text?: true;
	readonly defaultForm?: DefaultForm;
	readonly feature?: string;
	readonly owner?: string;
}

export interface Vocabulary {
	readonly kinds: ReadonlyMap<string, VocabularyKind>;
	readonly aliases: readonly VocabularyAlias[];
	readonly namespaces: ReadonlySet<string>;
	readonly nestedValues: ReadonlySet<string>;
	readonly shortened: ReadonlySet<string>;
	readonly subNamespaces: ReadonlySet<string>;
	readonly modifiers: ReadonlySet<string>;
	readonly synonyms: Synonyms;
	slots(path: string): ReadonlyMap<string, VocabularySlot>;
	slotsOfEveryComposition(path: string): ReadonlyMap<string, VocabularySlot>;
	featuresOf(composition: string): ReadonlySet<string>;
	readonly emptyListsKeptApart: ReadonlyMap<string, readonly string[]>;
	composedAs(composition: string): Vocabulary;
}

const FEATURE_INDEX = 'index.ts';

export function isVocabularySource(name: string): boolean {
	const segments = name.split('/');
	if (!name.endsWith('.ts')) return false;
	if (segments.length === 1) return name !== AUGMENTATION;
	return segments[0] === FEATURES && segments.length > 2;
}

export const vocabularySources = (dir: string = VOCABULARY_DIR): readonly string[] =>
	readdirSync(dir, { recursive: true, encoding: 'utf8' })
		.map((name) => name.split(sep).join(posix.sep))
		.filter(isVocabularySource)
		.sort(byCodepoint);

const readFailure = (name: string) => (error: unknown): never => {
	throw new Error(`reading the vocabulary file ${name}: ${error instanceof Error ? error.message : String(error)}`);
};

const declaredIn = (dir: string, name: string): Promise<Declared[]> => runPinned('vocabularyDeclared', readFileSync(join(dir, name), 'utf8')).catch(readFailure(name));

const synonymTable = (table: Declared): SynonymTable =>
	new Map(
		table.slots.map((slot) => {
			if (slot.literals.length === 0) throw new Error(`vocabulary: ${table.qname}.${slot.name} lists its synonyms as a union of string literals`);
			return [slot.name, slot.literals];
		})
	);

export async function readVocabularySource(dir: string): Promise<VocabularySource> {
	const sources = vocabularySources(dir);
	const files = sources.filter((name) => !name.includes(posix.sep));
	const kinds: DeclaredKind[] = [];
	const aliases: DeclaredAlias[] = [];
	const modules = new Map<string, string>();
	const levels = new Map<string, SynonymTable>();
	const modifiers: Declared[] = [];
	const compositions = new Map<string, readonly string[]>();
	const texts: string[] = [];
	const orders: (readonly string[])[] = [];
	const declared = await Promise.all(files.map((file) => declaredIn(dir, file)));
	for (const [i, file] of files.entries()) {
		const all = declared[i] ?? [];
		const levelOf = new Map(all.filter(isKind).filter((d) => !d.path.includes('.')).map((d) => [`${d.qname}${SYNONYMS}`, d.path]));
		for (const d of all.filter(isKind)) {
			kinds.push(d);
			modules.set(d.qname.replace(/\..*$/, ''), file);
		}
		aliases.push(...all.filter(isAlias));
		if (file === COMPOSITIONS) for (const d of all) compositions.set(d.qname, d.heritage);
		for (const d of all) {
			const level = levelOf.get(d.qname);
			if (level !== undefined && levels.has(level)) throw new Error(`vocabulary: ${d.qname} is declared more than once; a level has one table`);
			if (level !== undefined) levels.set(level, synonymTable(d));
			if (d.qname === `${MODIFIER}${SYNONYMS}`) modifiers.push(d);
			if (d.qname === PATH_FACTS) orders.push(d.facts ?? []);
			if (d.qname === TEXT_PATHS) texts.push(...(d.slots.find((slot) => slot.name === TEXTS)?.keys ?? []));
		}
	}
	if (modifiers.length > 1) throw new Error(`vocabulary: ${MODIFIER}${SYNONYMS} is declared ${modifiers.length} times; the modifiers have one table`);
	const root = join(dir, FEATURES);
	const features = existsSync(root) ? await readFeatures(dir, sources) : [];
	const order = orders.flat();
	return {
		kinds: withoutFacts(kinds, order),
		aliases,
		modules,
		synonyms: { levels, modifiers: modifiers[0] === undefined ? new Map() : synonymTable(modifiers[0]) },
		features: features.map((feature) => ({ ...feature, stubs: withoutFacts(feature.stubs, order) })),
		facts: pathFacts(order, declared.flat(), features),
		defaultForms: defaultFormsOf([...declared.flat(), ...features.flatMap(({ stubs }) => stubs)]),
		compositions,
		texts: texts.sort(byCodepoint)
	};
}

function defaultFormsOf(declared: readonly Declared[]): ReadonlyMap<string, DefaultForm> {
	const pathOf = new Map(declared.filter(isKind).map(({ qname, path }) => [qname, path]));
	const out = new Map<string, DefaultForm>();
	for (const { qname, defaultForm } of declared) {
		if (defaultForm === undefined) continue;
		const path = pathOf.get(qname);
		if (path === undefined) throw new Error(`vocabulary: ${qname} has a ${DEFAULT_FORM} and is no kind`);
		if (out.has(path)) throw new Error(`vocabulary: ${qname} has two ${DEFAULT_FORM}s`);
		if ('place' in defaultForm) {
			out.set(path, defaultForm);
			continue;
		}
		const form = pathOf.get(defaultForm.name);
		if (form === undefined || pathAbove(form) !== path) throw new Error(`vocabulary: the ${DEFAULT_FORM} of ${qname} is V.${defaultForm.name}, which is no kind right beneath it`);
		out.set(path, { path: form });
	}
	return out;
}

async function readFeatures(dir: string, sources: readonly string[]): Promise<Feature[]> {
	const root = join(dir, FEATURES);
	const dirs: string[] = [];
	const visit = (at: string): void => {
		for (const entry of readdirSync(join(root, at), { withFileTypes: true }).sort((a, b) => byCodepoint(a.name, b.name))) {
			if (!entry.isDirectory()) continue;
			const sub = at === '' ? entry.name : posix.join(at, entry.name);
			dirs.push(sub);
			visit(sub);
		}
	};
	visit('');
	return Promise.all(dirs.map((at) => readFeature(dir, at, sources)));
}

async function readFeature(dir: string, at: string, sources: readonly string[]): Promise<Feature> {
	const folder = posix.join(FEATURES, at);
	const index = posix.join(folder, FEATURE_INDEX);
	const { marker, exports } = await runPinned('vocabularyFeatureIndex', readFileSync(join(dir, index), 'utf8')).catch(readFailure(index));
	if (marker === null) throw new Error(`${index} declares no marker interface`);
	const files = sources.filter((name) => posix.dirname(name) === folder && posix.basename(name) !== FEATURE_INDEX).map((name) => posix.basename(name));
	const exported = new Set(exports);
	return {
		name: marker.name,
		key: marker.key,
		parents: marker.parents,
		dir: at,
		stubs: (await Promise.all(files.map((file) => declaredIn(dir, posix.join(folder, file))))).flat(),
		unexported: files.filter((file) => !exported.has(`./${file}`))
	};
}

export function lineageOf(
	path: string,
	kindOf: (path: string) => { readonly parent: string | undefined } | undefined
): string[] {
	const out: string[] = [];
	for (let at: string | undefined = path; at !== undefined; ) {
		const kind = kindOf(at);
		if (kind === undefined) return out;
		out.push(at);
		at = kind.parent;
	}
	return out;
}

export function pathChildren(paths: Iterable<string>): ReadonlyMap<string, ReadonlySet<string>> {
	const children = new Map<string, Set<string>>();
	for (const path of paths) {
		const segments = path.split('.');
		for (let i = 1; i < segments.length; i++) {
			const parent = segments.slice(0, i).join('.');
			(children.get(parent) ?? children.set(parent, new Set()).get(parent))?.add(segments[i]!);
		}
	}
	return children;
}

export function arityOfArms(arms: readonly ArityArm[], composed?: ReadonlySet<string>): SlotArity | undefined {
	const held = (among: readonly ArityArm[]): readonly ('one' | 'list')[] =>
		among.flatMap((arm) => {
			if (typeof arm === 'string') return [arm];
			if (composed === undefined) return [...held(arm.within), ...held(arm.without)];
			return held(arm.features.every((feature) => composed.has(feature)) ? arm.within : arm.without);
		});
	const all = held(arms);
	return !all.includes('list') ? undefined : all.includes('one') ? 'either' : 'list';
}

export const takesLists = (slot: Pick<VocabularySlot, 'arity'> | undefined): boolean => slot?.arity === 'list' || slot?.arity === 'either';

const TEXT_VALUE: VocabularySlot = { optional: false, modifier: false, text: true };

type DefaultFormsOf = { readonly kinds: ReadonlyMap<string, Pick<VocabularyKind, 'defaultForm'>> };

const pathAbove = (path: string): string => path.slice(0, Math.max(path.lastIndexOf('.'), 0));

export function headOf({ kinds }: DefaultFormsOf, path: string): string | undefined {
	const head = pathAbove(path);
	const form = kinds.get(head)?.defaultForm;
	return form !== undefined && 'path' in form && form.path === path ? head : undefined;
}

export function defaultPlaceOf({ kinds }: DefaultFormsOf, path: string): string | undefined {
	const form = kinds.get(path)?.defaultForm;
	return form !== undefined && 'place' in form ? form.place : undefined;
}

export const isDefaultForm = (vocabulary: DefaultFormsOf, { vocab, place }: Pick<ClaimFact, 'vocab' | 'place'>): boolean => place !== undefined && place === defaultPlaceOf(vocabulary, vocab);

export const textKind = (vocabulary: Vocabulary, path: string): boolean => vocabulary.kinds.get(path)?.text === true;

export const textValued = (vocabulary: Vocabulary, path: string): boolean =>
	vocabulary.kinds.has(path) && !textKind(vocabulary, path) && vocabulary.slots(path).get('$value')?.text === true;

export function composedFeatures(source: VocabularySource): (composition: string) => ReadonlySet<string> {
	const parentsOf = new Map(source.features.map((feature) => [feature.name, feature.parents]));
	return (composition) => {
		const heritage = source.compositions.get(composition);
		if (heritage === undefined) throw new Error(`vocabulary: ${COMPOSITIONS} declares no composition ${composition}`);
		const found = new Set<string>();
		const add = (name: string): void => {
			if (found.has(name)) return;
			const composed = source.compositions.get(name);
			if (composed !== undefined) return composed.forEach(add);
			const parents = parentsOf.get(name);
			if (parents === undefined) throw new Error(`vocabulary: ${composition} extends ${name}, which is neither a feature nor a composition`);
			found.add(name);
			parents.forEach(add);
		};
		heritage.forEach(add);
		return found;
	};
}

export function vocabularyNamespaces(kinds: Iterable<string>): ReadonlySet<string> {
	const paths = new Set(kinds);
	const namespaces = new Set<string>();
	for (const path of paths) {
		const segments = path.split('.');
		for (let end = 1; end < segments.length; end++) {
			const prefix = segments.slice(0, end).join('.');
			if (!paths.has(prefix)) namespaces.add(prefix);
		}
	}
	return namespaces;
}

export function namePaths(kinds: Iterable<{ readonly qname: string; readonly path: string }>): (name: string) => string {
	const known = new Map([...kinds].map((kind) => [kind.qname, kind.path]));
	const pathOf = (name: string): string => {
		const declared = known.get(name);
		if (declared !== undefined) return declared;
		const cut = name.lastIndexOf('.');
		const path = cut < 0 ? snake(name) : `${pathOf(name.slice(0, cut))}.${snake(name.slice(cut + 1))}`;
		known.set(name, path);
		return path;
	};
	return pathOf;
}

export function declaredAliases(source: VocabularySource): readonly VocabularyAlias[] {
	const pathOf = namePaths([...source.kinds, ...source.features.flatMap((feature) => feature.stubs.filter(isKind)), ...source.facts.derived]);
	const resolved = (d: DeclaredAlias, feature: string | undefined): VocabularyAlias => ({
		name: d.qname,
		path: pathOf(d.qname),
		targetName: d.target,
		target: pathOf(d.target.replace(/\.Any$/, '')),
		feature
	});
	return [...source.aliases.map((d) => resolved(d, undefined)), ...source.features.flatMap((feature) => feature.stubs.filter(isAlias).map((d) => resolved(d, feature.name)))].sort((a, b) => byCodepoint(a.path, b.path));
}

export function aliasTargets(path: string, aliases: readonly Pick<VocabularyAlias, 'path' | 'target'>[]): readonly string[] {
	const found = new Set<string>();
	const visit = (at: string): void => {
		for (const alias of aliases) {
			if ((alias.path !== at && !alias.path.startsWith(`${at}.`)) || found.has(alias.target)) continue;
			found.add(alias.target);
			visit(alias.target);
		}
	};
	visit(path);
	return [...found].sort(byCodepoint);
}

export function vocabularyShortened(paths: Iterable<string>, membersOf: (path: string) => Iterable<string> = () => []): ReadonlySet<string> {
	const kinds = new Set(paths);
	const unique = (namespace: string): boolean => {
		const cut = namespace.lastIndexOf('.');
		const beneathParent = (name: string): string => (cut < 0 ? name : `${namespace.slice(0, cut)}.${name}`);
		const members = new Set([...(cut < 0 ? [] : membersOf(namespace.slice(0, cut)))].map(snake));
		return [...kinds]
			.filter((path) => path.startsWith(`${namespace}.`))
			.every((path) => {
				const child = path.slice(namespace.length + 1).split('.')[0]!;
				return !kinds.has(beneathParent(child)) && !members.has(child);
			});
	};
	return new Set([...vocabularyNamespaces(kinds)].filter(unique));
}

export const HOST_NAMESPACES: ReadonlySet<string> = new Set(['declaration', 'expression', 'statement']);

export function vocabularySubNamespaces(kinds: Iterable<string>): ReadonlySet<string> {
	const paths = [...kinds].map((path) => path.split('.'));
	const top = new Set(paths.map(([head = '']) => head));
	return new Set(paths.flatMap(([root = '', segment = '', ...beneath]) => (SUB_GRAMMARS.has(root) && top.has(segment) && beneath.length > 0 ? [`${root}.${segment}`] : [])));
}

export type BoundNaming = Pick<Vocabulary, 'shortened' | 'subNamespaces'>;

export interface BoundNameCollision {
	readonly name: string;
	readonly kind: string;
	readonly other: string;
}

export function boundNameCollisions(kinds: Iterable<string>, naming: BoundNaming): readonly BoundNameCollision[] {
	const shortens = (path: string): boolean => boundKindName(path, false, naming) !== boundKindName(path, false, { ...naming, shortened: new Set() });
	const holders = new Map<string, string[]>();
	for (const path of [...kinds].sort(byCodepoint)) {
		const name = boundKindName(path, false, naming);
		(holders.get(name) ?? holders.set(name, []).get(name)!).push(path);
	}
	return [...holders].flatMap(([name, paths]) => {
		if (paths.length < 2) return [];
		const taken = paths.filter(shortens);
		const named = taken.length > 0 ? taken : paths.slice(1);
		return named.map((kind) => ({ name, kind, other: paths.find((path) => !named.includes(path)) ?? paths.find((path) => path !== kind)! }));
	});
}

export async function readVocabulary(dir: string): Promise<Vocabulary> {
	const source = await readVocabularySource(dir);
	const stubs = source.features.flatMap((feature) => feature.stubs);
	const declared = [...source.kinds, ...stubs.filter(isKind), ...source.facts.derived];
	const featureOf = new Map([
		...source.features.flatMap((feature) => feature.stubs.filter(isKind).map((stub) => [stub.qname, feature.name] as const)),
		...source.facts.derived.map((kind) => [kind.qname, kind.feature] as const)
	]);
	const pathByName = new Map(declared.map((d) => [d.qname, d.path]));
	const slotOf = (m: DeclaredSlot, held?: VocabularySlot): VocabularySlot => {
		const arity = m.arity ?? held?.arity;
		const gatedArity = m.gatedArity ?? held?.gatedArity;
		return {
			optional: m.optional || held?.optional === true,
			...(arity === undefined ? {} : { arity }),
			...(gatedArity === undefined ? {} : { gatedArity }),
			modifier: m.modifier,
			...(m.slotted === true ? { slot: true as const } : {}),
			...scalarOf(m.type),
			...textOf(m),
			...(m.admitsNull === true || held?.admitsNull === true ? { admitsNull: true as const } : {}),
			...(m.type === NEVER ? { excluded: true as const } : {})
		};
	};
	const own = new Map<string, Map<string, VocabularySlot>>(declared.map((d) => [d.qname, new Map(d.slots.map((m) => [m.name, slotOf(m)]))]));
	for (const feature of source.features)
		for (const stub of feature.stubs) {
			const slots = own.get(stub.qname);
			if (isKind(stub) || slots === undefined) continue;
			for (const m of stub.slots) {
				const held = slots.get(m.name);
				const features = held === undefined ? [feature.name] : held.features === undefined ? undefined : [...held.features, feature.name];
				slots.set(m.name, { ...slotOf(m, held), ...(features === undefined ? {} : { features }) });
			}
		}
	for (const d of declared)
		for (const name of d.restated)
			if (own.get(d.qname)?.has(name) !== true) throw new Error(`vocabulary: ${d.qname} restates ${name}, which it does not declare`);
	const kinds = new Map<string, VocabularyKind>();
	const pathOf = (qname: string | undefined): string | undefined => (qname === undefined ? undefined : pathByName.get(qname));
	const ownerOf = new Map(source.facts.derived.map(({ path, owner }) => [path, owner]));
	for (const d of declared) {
		const feature = featureOf.get(d.qname);
		const owner = ownerOf.get(d.path);
		const defaultForm = source.defaultForms.get(d.path);
		kinds.set(d.path, { name: d.qname, own: own.get(d.qname) ?? new Map(), parent: pathOf(d.parent), ...(d.text === true ? { text: true as const } : {}), ...(defaultForm === undefined ? {} : { defaultForm }), ...(feature === undefined ? {} : { feature }), ...(owner === undefined ? {} : { owner }) });
	}
	const textFamilies = new Set([...kinds].flatMap(([path, kind]) => (kind.own.get('$value')?.text === true ? (headOf({ kinds }, path) ?? []) : [])));
	const inComposition = ({ arity: _, ...slot }: VocabularySlot, arms: readonly ArityArm[], composed: ReadonlySet<string>): VocabularySlot => {
		const arity = arityOfArms(arms, composed);
		return arity === undefined ? slot : { ...slot, arity };
	};
	const slotsWithin = (composed: ReadonlySet<string> | undefined) => (path: string): ReadonlyMap<string, VocabularySlot> => {
		const all = new Map<string, VocabularySlot>();
		const seen = new Set<string>();
		for (const at of lineageOf(path, (line) => kinds.get(line)))
			for (const [name, slot] of kinds.get(at)?.own ?? []) {
				if (seen.has(name)) continue;
				seen.add(name);
				if (slot.excluded === true || (composed !== undefined && slot.features !== undefined && !slot.features.some((feature) => composed.has(feature)))) continue;
				all.set(name, composed === undefined || slot.gatedArity === undefined ? slot : inComposition(slot, slot.gatedArity, composed));
			}
		const kind = kinds.get(path);
		if (kind?.text === true && textFamilies.has(kind.parent ?? '')) all.set('$value', TEXT_VALUE);
		return all;
	};
	const flags = new Set([...kinds.values()].flatMap((kind) => [...kind.own].flatMap(([name, slot]) => (slot.modifier ? [name] : []))));
	const namespaces = vocabularyNamespaces(kinds.keys());
	const nestedValues = new Set(source.facts.values.flatMap(({ segments }) => segments.slice(1).map((segment, i) => `${snake(segments[i]!)}.${snake(segment)}`)));
	const shortened = vocabularyShortened(kinds.keys(), (path) => (kinds.has(path) ? slotsWithin(undefined)(path).keys() : []));
	const subNamespaces = vocabularySubNamespaces(kinds.keys());
	const featuresOf = composedFeatures(source);
	const aliases = declaredAliases(source);
	const keptApartFile = join(dir, EMPTY_LISTS_KEPT_APART);
	const emptyListsKeptApart = new Map<string, readonly string[]>(existsSync(keptApartFile) ? Object.entries(JSON.parse(readFileSync(keptApartFile, 'utf8')) as Record<string, readonly string[]>) : []);
	const view = (composed: ReadonlySet<string> | undefined): Vocabulary => ({
		kinds,
		aliases: composed === undefined ? aliases : aliases.filter((alias) => alias.feature === undefined || composed.has(alias.feature)),
		namespaces,
		nestedValues,
		shortened,
		subNamespaces,
		modifiers: flags,
		synonyms: source.synonyms,
		slots: slotsWithin(composed),
		slotsOfEveryComposition: slotsWithin(undefined),
		featuresOf,
		emptyListsKeptApart,
		composedAs: (composition) => view(featuresOf(composition))
	});
	return view(undefined);
}

export const contractTreePaths = ({ kinds, aliases }: Pick<Vocabulary, 'kinds' | 'aliases'>): readonly string[] =>
	[
		...new Set(
			[...kinds.keys(), ...aliases.map((alias) => alias.path)].flatMap((path) => path.split('.').map((_, i, segments) => segments.slice(0, i + 1).join('.')))
		)
	].sort(byCodepoint);

export const writtenPath = (vocabulary: Pick<Vocabulary, 'kinds'>, path: string): string => vocabulary.kinds.get(path)?.owner ?? path;

export function leavesOut(vocabulary: Pick<Vocabulary, 'kinds'>, path: string, name: string): boolean {
	const at = lineageOf(path, (line) => vocabulary.kinds.get(line)).find((line) => vocabulary.kinds.get(line)!.own.has(name));
	return at !== undefined && vocabulary.kinds.get(at)!.own.get(name)!.excluded === true;
}

export const declaredModifiers = (vocabulary: Vocabulary, path: string): readonly string[] =>
	vocabulary.kinds.has(path) ? [...vocabulary.slots(path)].flatMap(([name, slot]) => (slot.modifier ? [name] : [])) : [];

export function modifierSegment(vocabulary: Vocabulary, path: string): { readonly parent: string; readonly modifier: string } | undefined {
	const cut = path.lastIndexOf('.');
	if (cut < 0) return undefined;
	const parent = path.slice(0, cut);
	const flag = camel(path.slice(cut + 1));
	if (!declaredModifiers(vocabulary, parent).includes(flag)) return undefined;
	if (vocabulary.kinds.has(path)) throw new Error(`bindings: ${path} is a vocabulary kind and also ${parent}'s modifier ${flag}; one name names one thing`);
	return { parent, modifier: flag };
}

const flagsSpelledBy = (vocabulary: Vocabulary, path: string, written: string): string[] =>
	[...vocabulary.slots(path)].flatMap(([name, slot]) =>
		slot.modifier && vocabulary.synonyms.modifiers.get(name)?.some((synonym) => camel(synonym) === camel(written)) === true ? [name] : []
	);

export function canonicalPaths(vocabulary: Vocabulary): (path: string) => string {
	const children = pathChildren([...vocabulary.kinds.keys(), ...vocabulary.aliases.map(({ path }) => path)]);
	const segmentAt = (level: string, at: string, segment: string, last: boolean): string | undefined => {
		const path = `${at}.${segment}`;
		if (children.get(at)?.has(segment) === true || (last && modifierSegment(vocabulary, path) !== undefined)) return segment;
		const table = vocabulary.synonyms.levels.get(level);
		const spelled = [
			...[...(children.get(at) ?? [])].filter((child) => table?.get(child)?.includes(segment) === true),
			...(last && vocabulary.kinds.has(at) ? flagsSpelledBy(vocabulary, at, segment).map(snake) : [])
		];
		if (spelled.length > 1) throw new Error(`bindings: ${path} spells ${spelled.map((name) => `${at}.${name}`).join(' and ')}; a synonym spells one name at its position`);
		return spelled[0];
	};
	return (path) => {
		const [level = '', ...rest] = path.split('.');
		let at = level;
		for (const [i, segment] of rest.entries()) {
			const canonical = segmentAt(level, at, segment, i === rest.length - 1);
			if (canonical === undefined) return [at, ...rest.slice(i)].join('.');
			at = `${at}.${canonical}`;
		}
		return at;
	};
}

const flagResolved = (vocabulary: Vocabulary, claims: readonly ClaimFact[]): ClaimFact[] =>
	claims.map((claim) => {
		const segment = modifierSegment(vocabulary, claim.vocab);
		return segment === undefined ? claim : { ...claim, vocab: segment.parent, modifier: segment.modifier };
	});

const declares = (vocabulary: Vocabulary, paths: readonly string[], name: string): boolean =>
	paths.some((path) => vocabulary.slots(path).has(camel(name)) || flagsSpelledBy(vocabulary, path, name).length > 0);

function canonicalCapture(vocabulary: Vocabulary, paths: readonly string[], name: string, owner: string): string {
	const slotPath = paths.find((path) => vocabulary.slots(path).has(camel(name)));
	const spelled = paths.flatMap((path) => flagsSpelledBy(vocabulary, path, name).map((flag) => [path, flag] as const));
	const flags = [...new Set(spelled.map(([, flag]) => flag))];
	const [first] = spelled;
	if (slotPath !== undefined && first !== undefined)
		throw new Error(`bindings: ${owner}'s capture @${name} is a slot at ${slotPath} and spells the modifier ${first[1]} at ${first[0]}; one name names one thing`);
	if (flags.length > 1) throw new Error(`bindings: ${owner}'s capture @${name} spells the modifiers ${flags.join(' and ')}; a synonym spells one modifier`);
	return slotPath !== undefined ? name : (flags[0] ?? name);
}

export function aliasedPath(vocabulary: Pick<Vocabulary, 'kinds' | 'aliases'>, path: string): string | undefined {
	if (vocabulary.kinds.has(path)) return undefined;
	const [nearest] = vocabulary.aliases.filter((alias) => liesUnder(path, alias.path)).sort((a, b) => b.path.length - a.path.length);
	if (nearest === undefined) return undefined;
	const target = `${nearest.target}${path.slice(nearest.path.length)}`;
	return aliasedPath(vocabulary, target) ?? target;
}

export const namesOnly = ({ namespaces }: Pick<Vocabulary, 'namespaces'>, { vocab, named }: Pick<ClaimFact, 'vocab' | 'named'>): boolean => named !== undefined && namespaces.has(vocab);

export function claimedPaths(vocabulary: Vocabulary): (path: string) => Pick<ClaimFact, 'vocab' | 'named'> {
	const canonical = canonicalPaths(vocabulary);
	return (path) => {
		const named = canonical(path);
		const target = aliasedPath(vocabulary, named);
		return target === undefined ? { vocab: named } : { vocab: canonical(target), named };
	};
}

export function canonicalFacts(facts: BindingFacts, vocabulary: Vocabulary, model: SlotModel): BindingFacts {
	const read = claimedPaths(vocabulary);
	const claims = facts.claims.map((claim) => {
		const at = read(claim.vocab);
		return at.vocab === claim.vocab ? claim : { ...claim, ...at };
	});
	const reads = readsByKind(model, flagResolved(vocabulary, claims), vocabulary);
	const vocabs = kindVocabs(model, reads, refinedContainers(model, reads, facts.containers));
	const readable = capturePaths(model, reads);
	const attached = slotTargets(model, reads);
	const pathsOf = (slot: NamedSlotFact): string[] => {
		const at = attached(slot);
		return at.some((path) => flagsSpelledBy(vocabulary, path, slot.name).length > 0) ? at : readable(slot);
	};
	const renamed = new Map<string, string>();
	return {
		...facts,
		claims,
		templates: facts.templates.map((template) => ({ ...template, vocabs: template.vocabs.map((path) => read(path).vocab) })),
		slots: facts.slots.flatMap((slot): SlotFact[] => {
			if (!isNamedSlot(slot)) return [slot];
			const paths = pathsOf(slot);
			if (slot.tested === true && !declares(vocabulary, attached(slot), slot.name)) return [];
			const name = canonicalCapture(vocabulary, paths, slot.name, slot.owner);
			const named = name === slot.name ? slot : { ...slot, name };
			if (named.route !== 'kind') {
				renamed.set(`${slot.owner} ${slot.name}`, name);
				return [named];
			}
			const referenced = renamed.get(`${named.owner} ${named.slot}`) ?? named.slot;
			return [referenced === named.slot ? named : { ...named, slot: referenced }];
		}),
		containers: facts.containers.map((container) => {
			const paths = envelopeTargets(model, container, vocabs);
			return {
				...container,
				captures: container.captures.flatMap((capture) => {
					if (capture.tested === true && !declares(vocabulary, paths, capture.name)) return [];
					const name = canonicalCapture(vocabulary, paths, capture.name, container.kind);
					return [name === capture.name ? capture : { ...capture, name }];
				})
			};
		})
	};
}

export function resolveModifiers(facts: BindingFacts, vocabulary: Vocabulary, model: SlotModel): BindingFacts {
	const claims = flagResolved(vocabulary, facts.claims);
	const pathsOf = slotTargets(model, readsByKind(model, claims, vocabulary));
	return {
		...facts,
		claims,
		modifiersByPath: new Map([...new Set(claims.map((claim) => claim.vocab))].map((path) => [path, new Set(declaredModifiers(vocabulary, path))])),
		slots: facts.slots.map((slot) => {
			if (!isNamedSlot(slot)) return slot;
			const declared = pathsOf(slot).flatMap((path) => {
				const found = vocabulary.slots(path).get(camel(slot.name));
				return found === undefined ? [] : [[path, found.modifier] as const];
			});
			const flagAt = declared.find(([, flag]) => flag);
			const dataAt = declared.find(([, flag]) => !flag);
			if (flagAt !== undefined && dataAt !== undefined)
				throw new Error(`bindings: ${slot.owner}'s capture @${slot.name} is a modifier at ${flagAt[0]} and data at ${dataAt[0]}; one name names one thing`);
			return flagAt === undefined ? slot : { ...slot, modifier: true };
		})
	};
}
