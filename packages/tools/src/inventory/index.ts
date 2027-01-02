import { readFileSync, writeFileSync } from 'node:fs';
import type { GrammarDiagnostic } from '@semmetree/model/diagnostics';
import type { NodeModelRecord } from '@semmetree/model/node-model';
import { relative } from 'node:path';
import { bindingIssues, compileQuery } from './bindings.ts';
import {
	type GrammarBindings,
	type Derivation,
	type GrammarInput,
	type GrammarBindingsReport,
	aliasTargets,
	bindingGrammars,
	bindingsModulePath,
	bindingsPath,
	claimsRoot,
	portableGrammars,
	readBindings,
	bindingsStaleness,
	boundKindName,
	byCodepoint,
	derive,
	deriveGrammarBindings,
	grammarBindingsHash,
	grammarInput,
	loadBindingsHash,
	modelNode,
	portableRowHasFacts,
	printBindingsModule,
	readVocabulary,
	resolveRoutes,
	type Vocabulary,
	vocabularyDisagreements,
	VOCABULARY_DIR
} from '@semmetree/codegen/bindings';
import { REPO_ROOT, assertGrammar, grammarPackageDir } from '@semmetree/codegen/grammars';
import type { GrammarName } from '@semmetree/model/grammars';
import { compileGrammarOf, evaluateGrammar, invoke, load } from '../codegen-surface.ts';
import { readNodeModelFile } from '../validate/common.ts';
import { formatGrammarDiagnostics } from '@semmetree/model/grammar-diagnostics';

export { VOCABULARY_DIR, vocabularyDisagreements };
export interface BindingsInventoryOptions {
	readonly grammars?: readonly string[];
	readonly check?: boolean;
	readonly slots?: boolean;
	readonly write?: boolean;
}

export interface CompileReport {
	readonly grammar: string;
	readonly patterns: number;
	readonly error: string | null;
}

export async function compileBindings(grammars: readonly GrammarName[]): Promise<CompileReport[]> {
	const out: CompileReport[] = [];
	for (const grammar of grammars) {
		const text = readFileSync(bindingsPath(grammar), 'utf8');
		try {
			const compiled = await compileQuery(grammar, text);
			out.push({ grammar, patterns: compiled.patterns, error: null });
		} catch (e) {
			const issues = await bindingIssues(grammar, text);
			const error =
				issues.length > 0
					? issues.map((issue) => `line ${issue.line}: ${issue.message}`).join('\n  ')
					: e instanceof Error
						? e.message
						: String(e);
			out.push({ grammar, patterns: 0, error });
		}
	}
	return out;
}

export async function loadInputs(grammars: readonly GrammarName[]): Promise<GrammarInput[]> {
	return Promise.all(
		grammars.map(async (grammar) => {
			const record = readNodeModelFile(grammar);
			if (record === undefined) throw new Error(`bindings-inventory: no node model for ${grammar}`);
			const input = await grammarInput(grammar, await evaluateGrammar(grammar), JSON.parse(record) as NodeModelRecord);
			if (input === undefined) throw new Error(`bindings-inventory: ${grammar} has no bindings.scm`);
			return input;
		})
	);
}

export interface BindingsModule {
	readonly text: string;
	readonly bindings: GrammarBindings;
	readonly report: GrammarBindingsReport;
}

export function vocabularySlots(vocabulary: Vocabulary): ReadonlyMap<string, ReadonlySet<string>> {
	return new Map([...vocabulary.kinds.keys()].map((path) => [path, new Set(vocabulary.slots(path).keys())]));
}

export async function bindingsModule(grammar: GrammarName): Promise<BindingsModule> {
	const base = await evaluateGrammar(grammar, { unbound: true });
	const layer = await invoke('evaluatePackage', 'evaluatePackageLayer', await invoke('grammars', 'grammarPackage', grammar), { unbound: true });
	const unbound = await compileGrammarOf(grammar, { unbound: true });
	const model = await invoke('nodeModel', 'buildNodeModel', unbound.nodeMap, unbound.generatedIdTables);
	const input = await grammarInput(grammar, base, model);
	if (input === undefined) throw new Error(`bindings-inventory: ${grammar} has no bindings.scm`);
	const { bindings, report, diagnostics } = deriveGrammarBindings({
		file: relative(REPO_ROOT, bindingsPath(grammar)),
		facts: input.bindings,
		base,
		wordMatcher: unbound.nodeMap.wordMatcher,
			layerRules: layer.rules,
		vocabSlots: vocabularySlots(input.vocabulary),
		naming: input.vocabulary,
		routes: resolveRoutes(input),
		model: input.model
	});
	await invoke('grammarDiagnostics', 'assertGatePasses', diagnostics, undefined);
	return { text: await printBindingsModule(grammar, bindings, grammarBindingsHash(grammar)), bindings, report };
}

export async function generatedLayerFixpoint(grammar: GrammarName): Promise<readonly GrammarDiagnostic[]> {
	const [{ generatedLayerDiagnostics }, { packageSourceEntry }, { grammarPackage }] = await Promise.all([load('evaluate'), load('resolveGrammar'), load('grammars')]);
	return generatedLayerDiagnostics(packageSourceEntry(grammarPackage(grammar)));
}

export interface GeneratedLayerReport {
	readonly failed: boolean;
	readonly text: string;
}

export async function generatedLayerReport(grammars: readonly GrammarName[]): Promise<GeneratedLayerReport> {
	const lines: string[] = [];
	let failed = false;
	for (const grammar of grammars) {
		const stale = bindingsStaleness(grammar, await loadBindingsHash(grammarPackageDir(grammar)));
		if (stale !== undefined) {
			failed = true;
			lines.push(stale);
			continue;
		}
		const unsettled = await generatedLayerFixpoint(grammar);
		if (unsettled.length > 0) failed = true;
		lines.push(
			unsettled.length === 0
				? `${grammar}: grammar.bindings.ts is enrich's fixpoint over grammar.smtree.ts`
				: `${grammar}: grammar.bindings.ts is not enrich's fixpoint over grammar.smtree.ts\n${formatGrammarDiagnostics(unsettled)}`
		);
	}
	return { failed, text: lines.join('\n') };
}

export function grammarBindingsSummary(grammar: string, { bindings, report }: Omit<BindingsModule, 'text'>): string {
	const pct = (n: number, d: number): string => `${n}/${d} (${d === 0 ? 0 : Math.round((1000 * n) / d) / 10} %)`;
	const sites = [...bindings.patches.values()].flat(2).length;
	const lines = [
		`${grammar}: ${Object.keys(bindings.renames).length} renames, ${Object.keys(report.aliases).length} aliases, ${report.fieldRenames.length} field renames, ${report.fieldWraps.length} field wraps, ${bindings.splits.length} splits, ${sites} patch sites (${bindings.patches.size} rules)`,
		`  claims realized as kinds ${pct(report.realizedKinds.length + report.realizedByParent.length, report.claims)} (${report.realizedByParent.length} by the parent)`,
		`  slots realized as field names ${pct(report.realizedSlots.length, report.slots)}; implicit routes fielded ${report.implicitSlots.length}${report.implicitSlots.length > 0 ? ` (${report.implicitSlots.join(', ')})` : ''}`
	];
	const byCause = new Map<string, string[]>();
	for (const r of report.residue) (byCause.get(r.cause) ?? byCause.set(r.cause, []).get(r.cause)!).push(r.row);
	for (const [cause, rows] of [...byCause].sort((a, b) => b[1].length - a[1].length)) {
		lines.push(`  residue ${String(rows.length).padStart(3)}  ${cause}: ${rows.slice(0, 4).join('; ')}${rows.length > 4 ? '; …' : ''}`);
	}
	return lines.join('\n');
}

export async function deriveVocabulary(grammars?: readonly GrammarName[]): Promise<Derivation> {
	return derive(await loadInputs(grammars ?? (await portableGrammars())));
}

const KIND_SETS: readonly string[] = ['expression', 'type', 'pattern', 'statement', 'declaration.member'];

export interface KindSetRow {
	readonly grammar: string;
	readonly namespace: string;
	readonly rule: string;
	readonly uncovered: readonly string[];
	readonly unadmitted: readonly string[];
}

export function kindSetRows(input: GrammarInput): KindSetRow[] {
	const { readEntries, containers } = resolveRoutes(input);
	const { aliases } = input.vocabulary;
	const readsOf = (kind: string, seen: Set<string>): string[] => {
		if (seen.has(kind)) return [];
		seen.add(kind);
		const subtypes = modelNode(input.model, kind)?.subtypes ?? [];
		if (subtypes.length > 0) return subtypes.flatMap((subtype) => readsOf(subtype, seen));
		const read = readEntries.get(kind) ?? [];
		return read.length > 0 ? read.map((entry) => entry.vocab) : (containers.get(kind)?.kinds ?? []).flatMap((inner) => readsOf(inner, seen));
	};
	return KIND_SETS.flatMap((namespace) => {
		const rule = [boundKindName(namespace, true, input.vocabulary), namespace].find((name) => (modelNode(input.model, name)?.subtypes.length ?? 0) > 0);
		if (rule === undefined) return [];
		const read = [...new Set(readsOf(rule, new Set()))];
		const targets = aliasTargets(namespace, aliases);
		const unadmitted = aliases.filter((alias) => alias.path.startsWith(`${namespace}.`) && !read.some((at) => portableRowHasFacts(alias.path, aliasTargets(alias.path, aliases), at)));
		return [{ grammar: input.grammar, namespace, rule, uncovered: read.filter((at) => !portableRowHasFacts(namespace, targets, at)).sort(byCodepoint), unadmitted: unadmitted.map((alias) => alias.path) }];
	});
}

const kindSetLine = ({ grammar, namespace, rule, uncovered, unadmitted }: KindSetRow): string =>
	`  ${grammar} ${namespace} (${rule}): ${uncovered.length} admitted with no alias [${uncovered.join(', ')}]; ${unadmitted.length} aliases the rule does not admit [${unadmitted.join(', ')}]`;

export function summarize(d: Derivation): string {
	const lines: string[] = [];
	const total = [...d.unmapped.values()].reduce((a, b) => a + b, 0);
	lines.push(
		`vocab kinds ${d.allvocab.size}, prefixes ${d.prefixes.size}, content-derived ${d.contentDerived.size}, slots ${[...d.slots.values()].reduce((a, m) => a + m.size, 0)}`
	);
	lines.push(
		`refinements ${d.refinements.size}, unmapped references ${total} over ${d.unmapped.size} kinds, set-inclusion cycles ${d.cycles.length === 0 ? 'none' : d.cycles.join('; ')}`
	);
	lines.push(
		`container captures with no direct target ${d.untargeted.length === 0 ? 'none' : `${d.untargeted.join('; ')}: claim each container as a vocabulary kind of its own`}`
	);
	lines.push(
		`container slots left uncaptured ${d.uncaptured.length === 0 ? 'none' : `${d.uncaptured.join('; ')}: capture each slot, or mark it @dropped with its reason`}`
	);
	if (d.unknownPredicates.length > 0)
		lines.push(`predicates with an operator the derivation does not know ${d.unknownPredicates.join('; ')}`);
	if (d.wildcardContainers.length > 0)
		lines.push(`wildcard claims that land on a list or container, not on its members ${d.wildcardContainers.join('; ')}`);
	if (d.unreadClaims.length > 0) lines.push(`claims no read reaches:\n  ${d.unreadClaims.join('\n  ')}`);
	if (d.uncapturedKinds.length > 0) lines.push(`kinds a captured slot holds and no capture takes:\n  ${d.uncapturedKinds.join('\n  ')}`);
	if (d.unenteredForms.length > 0) lines.push(`forms with no entry for their supertype's claim ${d.unenteredForms.join('; ')}`);
	if (d.stoppedReads.length > 0) lines.push(`base claims a split copy's own claim stops ${d.stoppedReads.join('; ')}`);
	const top = [...d.unmapped].sort((a, b) => b[1] - a[1]).slice(0, 12);
	if (top.length > 0) lines.push(`  ${top.map(([k, n]) => `${k.slice(1, -1)}×${n}`).join(' ')}`);
	return lines.join('\n');
}

export function slotsTable(d: Derivation): string {
	const lines: string[] = [];
	for (const v of [...d.slots.keys()].sort()) {
		const claimers = d.claimers.get(v) ?? new Set();
		if (claimers.size < 2 || d.refinements.has(v)) continue;
		lines.push(
			`${v} [${[...claimers]
				.map((g) => g.charAt(0))
				.sort()
				.join('')}]`
		);
		for (const [cm, f] of [...(d.slots.get(v) ?? [])].sort(([a], [b]) => a.localeCompare(b))) {
			const tag = [...f.grammars]
				.map((g) => g.charAt(0))
				.sort()
				.join('');
			const mark = [...f.grammars].sort().join() === [...claimers].sort().join() ? '' : '*';
			lines.push(`  ${cm}(${tag})${mark}: ${[...f.kinds].sort().join(' | ')}`);
		}
	}
	return lines.join('\n');
}

export async function run(opts: BindingsInventoryOptions): Promise<number> {
	const grammars = opts.grammars?.map(assertGrammar) ?? bindingGrammars();
	const portableOf = async (): Promise<readonly GrammarName[]> => (await portableGrammars()).filter((grammar) => grammars.includes(grammar));
	let code = 0;
	if (opts.write) {
		for (const grammar of grammars) {
			if (!claimsRoot(await readBindings(readFileSync(bindingsPath(grammar), 'utf8')))) {
				process.stdout.write(`${grammar}: bindings.scm claims no root, so it only says what its kinds mean and has no grammar bindings to write\n`);
				continue;
			}
			const module = await bindingsModule(grammar);
			writeFileSync(bindingsModulePath(grammar), module.text);
			process.stdout.write(`${grammarBindingsSummary(grammar, module)}\n`);
			await invoke('grammarDiagnostics', 'assertGatePasses', await generatedLayerFixpoint(grammar), undefined);
		}
	}
	if (opts.check) {
		for (const report of await compileBindings(grammars)) {
			if (report.error !== null) {
				code = 1;
				process.stdout.write(`${report.grammar}: bindings.scm does not compile:\n  ${report.error}\n`);
			} else process.stdout.write(`${report.grammar}: bindings.scm compiles, ${report.patterns} patterns\n`);
		}
		const fixpoints = await generatedLayerReport(await portableOf());
		if (fixpoints.failed) code = 1;
		process.stdout.write(`${fixpoints.text}\n`);
	}
	const portable = await portableOf();
	const d = await deriveVocabulary(portable);
	process.stdout.write(`${summarize(d)}\n`);
	if (opts.slots) process.stdout.write(`${slotsTable(d)}\n`);
	if (opts.check) {
		const vocabulary = await readVocabulary(VOCABULARY_DIR);
		const disagreements = vocabularyDisagreements(d, vocabulary);
		if (disagreements.length > 0) code = 1;
		process.stdout.write(
			`bindings and vocabulary: ${disagreements.length === 0 ? 'agree' : `${disagreements.length} disagreements\n  ${disagreements.join('\n  ')}`}\n`
		);
		process.stdout.write(`kind-set rules and aliases:\n${(await loadInputs(portable)).flatMap(kindSetRows).map(kindSetLine).join('\n')}\n`);
	}
	if (d.cycles.length > 0 || d.untargeted.length > 0 || d.uncaptured.length > 0 || d.unknownPredicates.length > 0 || d.wildcardContainers.length > 0 || d.unenteredForms.length > 0 || d.unreadClaims.length > 0 || d.uncapturedKinds.length > 0)
		code = 1;
	return code;
}
