import type { Engine, LanguageAPI, PortableCarried } from '@semmetree/types';
import { afterAll, TestRunner } from 'vitest';
import { scopeBuilders } from './create-engine.ts';

export { liveEngineCount } from './engine-census.ts';

export async function sharedEngine<E extends { [Symbol.dispose](): void }>(create: () => Promise<E>): Promise<E> {
	if (TestRunner.getCurrentTest() !== undefined) {
		throw new Error('sharedEngine was called inside a running test; its teardown would never run. Hold the engine with `using` in the test, or create it at file scope');
	}
	const engine = await create();
	afterAll(() => engine[Symbol.dispose]());
	return engine;
}

type Structure = { readonly $path: string };
type Node = { readonly $type: number };

const isStructured = (value: unknown): value is Structure => typeof value === 'object' && value !== null && typeof (value as { readonly $path?: unknown }).$path === 'string';

const memberAt = (at: unknown, segment: string): unknown =>
	(typeof at === 'object' || typeof at === 'function') && at !== null && Object.hasOwn(at, segment) ? (at as Readonly<Record<string, unknown>>)[segment] : undefined;

export async function portableOn<API extends LanguageAPI>(engine: Engine<API, 'strict'>) {
	const { portableModules } = await engine.language.load();
	if (portableModules === undefined) throw new Error(`language "${engine.language.name}" has no portable modules`);
	const [table, project] = await Promise.all([portableModules.build(), portableModules.project()]);
	const functions = scopeBuilders(engine, table);
	const build = (structure: unknown): unknown => {
		if (!isStructured(structure)) throw new Error('a structure states its $path');
		const builder = structure.$path.split('.').reduce<unknown>(memberAt, functions);
		if (typeof builder !== 'function') throw new Error(`${engine.language.name} builds no ${structure.$path}`);
		return builder(structure);
	};
	return {
		engine,
		build,
		read: (node: Node | number, carried?: PortableCarried): unknown => project(node, carried),
		rebuilt: (structure: unknown): string => {
			try {
				return String(engine.render(build(structure) as never));
			} catch (error) {
				return (error as Error).message;
			}
		}
	};
}

export type PortableOn<API extends LanguageAPI = LanguageAPI> = Awaited<ReturnType<typeof portableOn<API>>>;
