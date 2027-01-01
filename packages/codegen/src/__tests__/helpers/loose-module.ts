import * as utils from '@semmetree/common/utils';
import { nameRefusedWords } from '@semmetree/model/portable-table';
import { collectKindEntries } from '../../compiler/model/kind-discriminant.ts';
import { builtFromText } from '../../emitters/built-from-text.ts';
import type { CoerceEmitDraft, EmitFromConfig } from '../../emitters/from.ts';
import { coerceDraft, coerceText } from './emit-from.ts';
import { stripTypes } from './strip-types.ts';

/** One call of a strict builder: the builder's name and what the loose builder passed it. */
export interface BuilderCall {
	readonly builder: string;
	readonly args: readonly unknown[];
}

export type LooseBuilders = Readonly<Record<string, (...args: unknown[]) => unknown>>;

export interface LooseScope {
	readonly kinds?: Readonly<Record<string, unknown>>;
	readonly patterns?: Readonly<Record<string, RegExp>>;
	readonly handle?: unknown;
	readonly place?: (value: unknown, name: string) => unknown;
	readonly comments?: LooseBuilders;
}

const IMPORT = /^import\s+(?:\*\s+as\s+(\w+)|\{([^}]*)\})\s+from\s+["']([^"']+)["'];?/gm;
const REEXPORT = /^export\s+\{[^}]*\}\s+from\s+["'][^"']+["'];?/gm;

/** Runs the text of a loose module against builders that record their calls. A placement function gives its value back unless `place` says otherwise. */
export function runLooseText(text: string, refusedWords: Readonly<Record<string, unknown>>, { kinds, patterns, handle, place = (value) => value, comments = {} }: LooseScope = {}): LooseBuilders {
	const source = stripTypes(text);
	const builders = new Proxy({} as Record<string, unknown>, {
		get: (_target, name: string) => patterns?.[name] ?? (name.startsWith('place') ? (value: unknown) => place(value, name) : (...args: unknown[]): BuilderCall => ({ builder: name, args }))
	});
	const modules: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
		'./raw.js': builders,
		'./comments.js': comments,
		'../kinds.js': { TSKindId: kinds ?? new Proxy({}, { get: (_target, member) => String(member) }) },
		'../refused-words.js': refusedWords,
		'@semmetree/common/utils': { ...utils, currentHandle: () => handle }
	};
	const scope: Record<string, unknown> = {};
	for (const [, whole, names, from] of source.matchAll(IMPORT)) {
		if (whole !== undefined) scope[whole] = modules[from!];
		else for (const name of names!.split(',').map((part) => part.trim())) if (name !== '') scope[name] = modules[from!]![name];
	}
	const exported = [...source.matchAll(/^export function (\w+)/gm)].map(([, name]) => name!);
	const body = source.replace(IMPORT, '').replace(REEXPORT, '').replace(/^export (?=function)/gm, '');
	return new Function(...Object.keys(scope), `${body}\nreturn { ${[...new Set(exported)].join(', ')} };`)(...Object.values(scope)) as LooseBuilders;
}

/** The loose builders of a draft: those of its comment module, and those of its own, which imports them. */
export function runLoose(draft: CoerceEmitDraft, scope: LooseScope = {}): LooseBuilders {
	const comments = draft.comments === undefined ? {} : runLoose(draft.comments, scope);
	const { named } = nameRefusedWords(draft.words, []);
	return { ...comments, ...runLooseText(coerceText(draft), Object.fromEntries(named.map(({ name }, i) => [name, (text: string) => new Map(draft.words[i]!).get(text)])), { ...scope, comments }) };
}

export interface LooseModule {
	readonly loose: LooseBuilders;
	readonly kinds: Readonly<Record<string, number>>;
	node(member: string): object;
}

/** The loose module of a node map, with the map's own kind ids and leaf patterns. */
export function looseModule(config: EmitFromConfig, scope: Pick<LooseScope, 'handle' | 'place'> = {}): LooseModule {
	const entries = collectKindEntries(config.nodeMap, config.generatedIdTables!);
	const kinds = Object.fromEntries(entries.map(({ member, id }) => [member, id]));
	const patterns = Object.fromEntries(builtFromText(config.nodeMap, entries).flatMap((entry) => (entry.form === 'stored' ? [[entry.guard.constName, entry.pattern] as const] : [])));
	return {
		loose: runLoose(coerceDraft(config), { kinds, patterns, ...scope }),
		kinds,
		node: (member) => utils.leafLiteral(kinds[member]!, member)
	};
}
