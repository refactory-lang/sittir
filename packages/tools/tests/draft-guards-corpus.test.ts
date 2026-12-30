// Every guard of every grammar, asked about the parts of a draft of a node of
// the corpora, against its answer for the node each part stands for: the node
// itself, what each of its slots holds, and the items of each list. A few nodes
// of each kind, in both storages. The portable guards read a node by the
// language's rows and refuse a part, so they are left out.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { isNode } from '@sittir/common/utils';
import { allGrammars } from '@sittir/codegen/grammars';
import { FULL_PIPELINE_TIMEOUT } from '@sittir/model/timeouts';
import { languageByName } from '../src/languages.ts';
import { loadCorpusEntries } from '../src/validate/common.ts';

const EXAMPLES = 5;

type Guard = (value: unknown) => boolean;
type View = { readonly $type: number; readonly $with?: object } & Readonly<Record<string, unknown>>;

const guardsIn = (guards: object, path = ''): readonly (readonly [string, Guard])[] =>
	Object.entries(guards).flatMap(([name, guard]: [string, object]) => [...(typeof guard === 'function' ? [[`${path}${name}`, guard as Guard] as const] : []), ...guardsIn(guard, `${path}${name}.`)]);

const itemsOf = (value: unknown): readonly unknown[] => (typeof value === 'object' && value !== null && Symbol.iterator in value ? [...(value as Iterable<unknown>)] : []);

class Answers {
	readonly differ = new Set<string>();
	readonly #guards: readonly (readonly [string, Guard])[];
	held = 0;
	heldByForm = 0;

	constructor(guards: readonly (readonly [string, Guard])[]) {
		this.#guards = guards;
	}

	compare(site: string, part: unknown, node: unknown): void {
		if (!isNode(node)) return;
		for (const [name, guard] of this.#guards) {
			const holds = guard(node);
			if (holds) this.held++;
			if (holds && name.includes('.')) this.heldByForm++;
			if (guard(part) !== holds) this.differ.add(`${name} of ${site}: ${holds} for the node`);
		}
	}
}

describe('a guard answers about a part of a draft as about its node', () => {
	for (const grammar of allGrammars()) {
		it.each(['object', 'arena'] as const)(`on ${grammar}, %s storage`, async (nodeStorage) => {
			using engine = await createEngine(await languageByName(grammar), { nodeStorage });
			const answers = new Answers(guardsIn(engine.is).filter(([name]) => name !== 'kind' && !name.startsWith('portable.')));
			const seen = new Set<object>();
			const examples = new Map<number, number>();
			const pending: unknown[] = loadCorpusEntries(grammar).map(({ source }) => engine.parse(source));
			while (pending.length > 0) {
				const node = pending.pop();
				if (!isNode(node) || seen.has(node)) continue;
				seen.add(node);
				const view = node as unknown as View;
				const slots = Object.keys(view.$with ?? {}).flatMap((name) => {
					const read = view[name];
					return typeof read === 'function' && read.length === 0 ? [[name, (read as () => unknown).call(view)] as const] : [];
				});
				for (const [, value] of slots) pending.push(value, ...itemsOf(value));
				const count = examples.get(view.$type) ?? 0;
				if (count === EXAMPLES) continue;
				examples.set(view.$type, count + 1);
				const kindName = engine.trivia.kindName(view.$type as never);
				(node as any).$update((edited: unknown) => {
					const draft = edited as Readonly<Record<string, unknown>>;
					answers.compare(`${kindName}`, draft, node);
					for (const [name, value] of slots) {
						const part = name === 'items' && Symbol.iterator in view ? draft : draft[name];
						answers.compare(`${kindName}.${name}`, part, value);
						if (!isNode(value)) itemsOf(value).forEach((item, at) => answers.compare(`an item of ${kindName}.${name}`, (part as readonly unknown[])[at], item));
					}
				});
			}
			expect(answers.held).toBeGreaterThan(0);
			expect([...answers.differ].sort()).toEqual([]);
		}, FULL_PIPELINE_TIMEOUT);
	}
});
