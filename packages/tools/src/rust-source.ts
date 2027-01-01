import { createEngine } from '@semmetree/common';
import { languageByName } from './languages.ts';

const rustEngine = async () => createEngine(await languageByName('rust'));

export type RustSourceEngine = Awaited<ReturnType<typeof rustEngine>>;

export type RustStatement = ReturnType<ReturnType<RustSourceEngine['parse']>['statements']> extends Iterable<infer S> ? S : never;

export async function readRust<T>(source: string, read: (statements: readonly RustStatement[], kinds: RustSourceEngine['kinds']) => T): Promise<T> {
	using rust = await rustEngine();
	return read([...rust.parse(source).statements()], rust.kinds);
}
