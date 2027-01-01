import { type BindingPattern, BindingsSyntaxError, bindingPatterns } from '@semmetree/codegen/bindings';
import { grammarPackage } from '@semmetree/codegen/grammars';
import type { Language, Query } from 'web-tree-sitter';
import { evaluateGrammar, load } from '../codegen-surface.ts';
import { languageOf } from '../validate/common.ts';

const sourceLanguages = new Map<string, Promise<Language>>();

async function sourceLanguage(grammar: string): Promise<Language> {
	const cached = sourceLanguages.get(grammar);
	if (cached !== undefined) return cached;
	const pending = loadSourceLanguage(grammar);
	sourceLanguages.set(grammar, pending);
	try {
		return await pending;
	} catch (error) {
		sourceLanguages.delete(grammar);
		throw error;
	}
}

async function loadSourceLanguage(grammar: string): Promise<Language> {
	const { buildSourceParser } = await load('sourceParser');
	return (await languageOf(buildSourceParser(grammarPackage(grammar)))).language;
}

const mints = new Map<string, Promise<ReadonlyMap<string, readonly string[]>>>();

function mintedFrom(grammar: string): Promise<ReadonlyMap<string, readonly string[]>> {
	const cached = mints.get(grammar);
	if (cached !== undefined) return cached;
	const pending = evaluateGrammar(grammar).then((raw) => {
		const origins = new Map<string, string[]>();
		for (const effect of raw.bindingEffects ?? []) {
			if (effect.kind !== 'alias') continue;
			const from = origins.get(effect.to) ?? [];
			if (!from.includes(effect.from)) origins.set(effect.to, [...from, effect.from]);
		}
		return origins;
	});
	mints.set(grammar, pending);
	pending.catch(() => mints.delete(grammar));
	return pending;
}

function compiles(Compiled: typeof Query, lang: Language, source: string): boolean {
	try {
		new Compiled(lang, source).delete();
		return true;
	} catch {
		return false;
	}
}

function authoredSource(Compiled: typeof Query, lang: Language, pattern: BindingPattern, mintedFrom: ReadonlyMap<string, readonly string[]>): string {
	const minted = pattern.references.flatMap((ref) => (ref.kind === 'node' && mintedFrom.has(ref.name) ? [ref] : [])).sort((a, b) => b.at - a.at);
	const written = (nameAt: (ref: (typeof minted)[number]) => string): string =>
		minted.reduce((source, ref) => `${source.slice(0, ref.at)}${nameAt(ref)}${source.slice(ref.at + ref.name.length)}`, pattern.source);
	const chosen = new Map(
		minted.map((ref) => {
			const origins = mintedFrom.get(ref.name) ?? [ref.name];
			const fits = origins.length === 1 ? undefined : origins.find((from) => compiles(Compiled, lang, written((other) => (other === ref ? from : '_'))));
			return [ref, fits ?? origins[0] ?? ref.name] as const;
		})
	);
	return written((ref) => chosen.get(ref) ?? ref.name);
}

export interface BindingIssue {
	readonly line: number;
	readonly message: string;
}

export interface CompiledQuery {
	readonly patterns: number;
	readonly captureNames: readonly string[];
}

export async function compileQuery(grammar: string, text: string): Promise<CompiledQuery> {
	const lang = await sourceLanguage(grammar);
	const minted = await mintedFrom(grammar);
	const { Query } = await import('web-tree-sitter');
	const query = new Query(lang, (await bindingPatterns(text)).map((pattern) => authoredSource(Query, lang, pattern, minted)).join('\n'));
	try {
		return { patterns: query.captureQuantifiers.length, captureNames: [...query.captureNames] };
	} finally {
		query.delete();
	}
}

export async function bindingIssues(grammar: string, text: string): Promise<BindingIssue[]> {
	const lang = await sourceLanguage(grammar);
	const minted = await mintedFrom(grammar);
	const { Query } = await import('web-tree-sitter');
	const issues: BindingIssue[] = [];
	let patterns: BindingPattern[];
	try {
		patterns = await bindingPatterns(text);
	} catch (e) {
		if (e instanceof BindingsSyntaxError) return e.lines.map((line) => ({ line, message: 'does not parse' }));
		throw e;
	}
	for (const pattern of patterns) {
		const unknown = new Set<string>();
		for (const ref of pattern.references) {
			const { kind } = ref;
			const names = ref.kind === 'node' ? (minted.get(ref.name) ?? [ref.name]) : [ref.name];
			const known = names.some((name) => (kind === 'field' ? lang.fieldIdForName(name) !== null : lang.idForNodeType(name, kind === 'node') !== null));
			const [name] = names;
			if (!known) unknown.add(kind === 'token' ? `token "${name}"` : `${kind} ${name}`);
		}
		for (const name of unknown) issues.push({ line: pattern.line, message: `unknown ${name}` });
		if (unknown.size > 0) continue;
		try {
			new Query(lang, authoredSource(Query, lang, pattern, minted)).delete();
		} catch (e) {
			issues.push({ line: pattern.line, message: e instanceof Error ? e.message : String(e) });
		}
	}
	return issues;
}
