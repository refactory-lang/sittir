import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { grammarPackageDir, hasGrammarBindings, type GrammarPackage } from '../grammars.ts';
import { BINDINGS_MODULE, GRAMMAR_ENTRY, type GrammarName } from '@semmetree/model/grammars';
import { bindingGrammars, bindingsPathIn, claimsRoot } from './facts.ts';
import { assertBindingsFresh, StaleBindingsError } from './hash.ts';
import { REGENERATE_BINDINGS_COMMAND } from '@semmetree/model/hash';
import type { AbsentField, Split, SplitStep } from '../dsl/bind.ts';
import type { GrammarBindings, GrammarBindingsEdit, GrammarBindingsPatch } from './grammar-bindings.ts';
import { readBindings, runPinned } from './read.ts';
import { emitFormatted } from '../emit-generated.ts';
import type { BindingsEditInput, BindingsEditSetInput, BindingsRuleEditsInput, BindingsRuleInput, GrammarBindingsEmitInput } from '../emitters/inputs/grammar-bindings.ts';

export const bindingsModulePath = (grammar: GrammarName): string => join(grammarPackageDir(grammar), BINDINGS_MODULE);

export async function loadBindingsHash(dir: string): Promise<string | undefined> {
	const path = join(dir, BINDINGS_MODULE);
	if (!existsSync(path)) return undefined;
	return (await runPinned('exportedStrings', readFileSync(path, 'utf8'))).hash;
}

export async function assertPackageBindingsFresh(pkg: GrammarPackage): Promise<void> {
	const scmPath = bindingsPathIn(pkg.dir);
	if (existsSync(scmPath) && !(await hasPortableApi(pkg))) {
		if (hasGrammarBindings(pkg)) throw new StaleBindingsError(`${pkg.name}: ${BINDINGS_MODULE} is left over: bindings.scm doesn't claim the root as @file, so the grammar has no generated layer; claim the root or delete the file`);
		return;
	}
	assertBindingsFresh(pkg.name, await loadBindingsHash(pkg.dir), scmPath);
}

export async function hasPortableApi(pkg: Pick<GrammarPackage, 'dir'>): Promise<boolean> {
	const scmPath = bindingsPathIn(pkg.dir);
	return existsSync(scmPath) && claimsRoot(await readBindings(readFileSync(scmPath, 'utf8')));
}

export async function portableAmong(grammars: readonly GrammarName[]): Promise<readonly GrammarName[]> {
	const portable = await Promise.all(grammars.map((grammar) => hasPortableApi({ dir: grammarPackageDir(grammar) })));
	return grammars.filter((_, at) => portable[at]);
}

export const portableGrammars = (): Promise<readonly GrammarName[]> => portableAmong(bindingGrammars());

const fieldOf = ({ field: name }: GrammarBindingsEdit): BindingsEditInput => ({ form: 'field', name });

const textOf = (value: string): BindingsRuleInput => ({ form: 'text', text: value });

const aliasOf = (content: BindingsRuleInput, name: string): BindingsRuleInput => ({ form: 'alias', content, name });

const patchSet = (patches: readonly GrammarBindingsPatch[]): BindingsEditSetInput => patches.map(({ path, edit }) => [path, fieldOf(edit)]);

const stepsPath = (steps: readonly SplitStep[]): string => steps.map((step) => `${step.field === null ? '' : `${step.field}:/`}(${step.kind}${step.as === null ? '' : ` as ${step.as}`})`).join('/');

const splitPath = (split: Split): string => stepsPath(split.path);

const MEMBER: BindingsRuleInput = { form: 'member' };

const replacing = (body: BindingsRuleInput): BindingsEditInput => ({ form: 'function', member: true, body });

function narrowedCopy(source: string, edits: BindingsRuleEditsInput, absent: readonly AbsentField[]): BindingsRuleInput {
	const blanked = absent.filter((a) => a.through.length === 0).map((a) => [`${a.field}:`, { form: 'blank' }] as const);
	const hidden = [...new Set(absent.flatMap((a) => a.through.slice(0, 1)))].map(
		(kind) =>
			[
				`(${kind})`,
				narrowedCopy(
					kind,
					[],
					absent.filter((a) => a.through[0] === kind).map((a) => ({ field: a.field, through: a.through.slice(1) }))
				)
			] as const
	);
	return { form: 'copy', kind: source, edits: [...edits, ...blanked, ...hidden] };
}

function literalArm(split: Split & { readonly literal: NonNullable<Split['literal']> }): BindingsRuleInput {
	const { field, leaf, texts, absent, relax } = split.literal;
	const words: BindingsRuleInput = texts.length === 1 ? textOf(texts[0]!) : { form: 'choice', members: texts.map(textOf) };
	const source = split.path[split.path.length - 1]!.kind;
	const arm = aliasOf(narrowedCopy(source, [[`${field}:`, aliasOf(words, leaf)]], absent), split.as);
	return relax.length === 0 ? arm : { form: 'dynamic', precedence: 1, content: arm };
}

function siteEdit(splits: readonly Split[]): BindingsEditInput {
	const shown = splits.find((s) => s.literal === undefined);
	const arms = splits.filter((s): s is Split & { readonly literal: NonNullable<Split['literal']> } => s.literal !== undefined).map(literalArm);
	const copied = shown?.copies === undefined ? undefined : aliasOf({ form: 'copy', kind: shown.copies }, shown.as);
	if (arms.length === 0) return copied === undefined ? { form: 'alias', name: shown!.as } : { form: 'function', member: false, body: copied };
	return replacing({ form: 'choice', members: [copied ?? (shown === undefined ? MEMBER : aliasOf(MEMBER, shown.as)), ...arms] });
}

function splitSet(splits: readonly Split[]): BindingsEditSetInput {
	const sites = new Map<string, Split[]>();
	for (const split of [...splits.filter((s) => s.literal === undefined), ...splits.filter((s) => s.literal !== undefined)]) sites.set(splitPath(split), [...(sites.get(splitPath(split)) ?? []), split]);
	const written = new Map<string, BindingsEditInput>();
	const edited = new Set<string>();
	for (const [path, at] of sites) {
		const edit = siteEdit(at);
		const steps = at[0]!.path;
		const inCopies = steps.flatMap((step, i) => (step.as === null ? [] : [{ i, key: JSON.stringify([stepsPath([{ ...step, field: null }, ...steps.slice(i + 1)]), edit]) }]));
		const reached = inCopies.find(({ key }) => edited.has(key));
		if (reached === undefined) {
			written.set(path, edit);
			for (const { key } of inCopies) edited.add(key);
			continue;
		}
		const through = stepsPath(steps.slice(0, reached.i + 1));
		if (!written.has(through)) written.set(through, replacing(MEMBER));
	}
	return [...written];
}

function relaxSets(splits: readonly Split[]): Map<string, BindingsEditSetInput> {
	const added = new Map<string, Map<string, BindingsRuleInput[]>>();
	for (const split of splits) {
		for (const site of split.literal?.relax ?? []) {
			const paths = added.get(site.kind) ?? new Map<string, BindingsRuleInput[]>();
			paths.set(site.path, [...(paths.get(site.path) ?? []), ...split.literal!.texts.map((word) => aliasOf(textOf(word), site.display))]);
			added.set(site.kind, paths);
		}
	}
	return new Map([...added].map(([kind, paths]) => [kind, [...paths].map(([path, by]) => [path, replacing({ form: 'widened', by })] as const)]));
}

function editSets(bindings: GrammarBindings): GrammarBindingsEmitInput['edits'] {
	const sets = new Map<string, readonly BindingsEditSetInput[]>([...bindings.patches].map(([kind, patches]) => [kind, patches.map(patchSet)]));
	const append = (kind: string, set: BindingsEditSetInput) => sets.set(kind, [...(sets.get(kind) ?? []), set]);
	for (const entry of bindings.merges) append(entry.kinds[0]!, [['.', { form: 'merge', ...entry }]]);
	for (const { list, item, field, admits } of bindings.leads) append(list, [['.', { form: 'lead', item, field, admits }]]);
	for (const owner of new Set(bindings.splits.map((s) => s.owner))) append(owner, splitSet(bindings.splits.filter((s) => s.owner === owner)));
	for (const [kind, set] of relaxSets(bindings.splits)) sets.set(kind, [set, ...(sets.get(kind) ?? [])]);
	return [...sets];
}

export function grammarBindingsEmitInput(bindings: GrammarBindings, hash: string): GrammarBindingsEmitInput {
	return { command: REGENERATE_BINDINGS_COMMAND, base: `./${GRAMMAR_ENTRY}`, hash, renames: bindings.renames, edits: editSets(bindings) };
}

export const printBindingsModule = (grammar: string, bindings: GrammarBindings, hash: string): Promise<string> =>
	emitFormatted(grammar, BINDINGS_MODULE, { module: BINDINGS_MODULE, input: grammarBindingsEmitInput(bindings, hash) });
