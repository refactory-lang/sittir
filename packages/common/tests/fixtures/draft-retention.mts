// Run with `node --expose-gc --import tsx`: prints one JSON line reporting, per
// storage and per thing a draft callback can keep, how many of the engines
// stay alive while it is held, once the callback has ended and nothing else
// holds the engine. Holding nothing keeps none and holding an ordinary builder
// keeps every one, which shows that the count tells the two apart. A child
// process, because a collection can only be forced under `--expose-gc`.
import rust, { type RustAPI } from '../../../rust/src/index.ts';
import type { Engine } from '@sittir/types';
import { Delimiter } from '../../src/delimiter.ts';
import { withDraft } from '../../src/with-draft.ts';

if (typeof globalThis.gc !== 'function') throw new Error('run with --expose-gc');
const collect = globalThis.gc;

/* eslint-disable @typescript-eslint/no-explicit-any */
type Keep = (draft: any, build: any, engine: any) => unknown;

const ENGINES = 4;
const ROUNDS = 12;

const memberOf = (build: any, made: any, name: string): unknown => {
	let member: unknown;
	build.parameter({
		get name() {
			member = made[name];
			return 'y';
		},
		type: build.identifier('Y')
	});
	return member;
};

const KEEPS: Readonly<Record<string, Keep>> = {
	nothing: () => undefined,
	'an ordinary builder': (_draft, _build, engine) => engine.build.identifier,
	'a builder': (_draft, build) => build.identifier,
	'a builder in a namespace': (_draft, build) => build.expressionStatement.terminated,
	'the builders': (_draft, build) => build,
	'a construction': (_draft, build) => build.identifier('x'),
	"a construction's slot": (_draft, build, engine) => memberOf(build, build.parameter({ name: engine.build.identifier('x'), type: build.identifier('X') }), 'name'),
	"a construction's option": (_draft, build, engine) => memberOf(build, build.enumVariantListElements({ delimiter: Delimiter.Trailing }, engine.build.enumVariantListElements([engine.build.enumVariant({ name: 'A' })])), 'delimiter'),
	"an ordinary node's member": (_draft, build, engine) => memberOf(build, build.enumVariantListElements({ delimiter: Delimiter.Trailing }, engine.build.enumVariantListElements([engine.build.enumVariant({ name: 'A' })])), 'items'),
	'the draft': (draft) => draft,
	'an item': (draft) => draft.parameters[0],
	'a removed item': (draft) => draft.parameters.pop(),
	'the comments of an item': (draft) => draft.parameters[0].$trivia,
	'a list': (draft) => draft.parameters,
	"a list's method": (draft) => draft.parameters.push,
	"a list's iterator": (draft) => draft.parameters[Symbol.iterator]()
};

const tick = (): Promise<unknown> => new Promise((resolve) => setTimeout(resolve, 5));

async function edited(nodeStorage: 'object' | 'arena', keep: Keep, kept: unknown[]): Promise<WeakRef<object>> {
	const engine: Engine<RustAPI> = await rust.createEngine({ nodeStorage });
	const node = engine.parse('fn f(a: A) {}').statements()[0];
	withDraft(node as never, (draft, build) => void kept.push(keep(draft, build, engine)));
	return new WeakRef(engine);
}

async function enginesKept(nodeStorage: 'object' | 'arena', keep: Keep): Promise<number> {
	const kept: unknown[] = [];
	const engines: WeakRef<object>[] = [];
	for (let made = 0; made < ENGINES; made++) engines.push(await edited(nodeStorage, keep, kept));
	let alive = ENGINES;
	for (let round = 0; round < ROUNDS && alive > 0; round++) {
		await tick();
		collect();
		await tick();
		alive = engines.filter((engine) => engine.deref() !== undefined).length;
	}
	if (kept.length !== ENGINES) throw new Error(`the callbacks kept ${kept.length} things`);
	return alive;
}

const counted: Record<string, Record<string, number>> = {};
for (const nodeStorage of ['object', 'arena'] as const) {
	counted[nodeStorage] = {};
	for (const [name, keep] of Object.entries(KEEPS)) counted[nodeStorage][name] = await enginesKept(nodeStorage, keep);
}
console.log(JSON.stringify({ engines: ENGINES, counted }));
