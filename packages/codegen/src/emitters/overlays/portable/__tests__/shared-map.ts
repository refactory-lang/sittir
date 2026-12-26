import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { deserialize, serialize } from 'node:v8';
import { FULL_PIPELINE_TIMEOUT } from '@sittir/model/timeouts';
import { generate } from '../../../../generate.ts';
import { SHARED_GENERATED_ENV, SHARED_WAIT_MS } from './shared-generated.ts';
import type { PortableMapOutput } from '../portable-map.ts';

export interface GeneratedFacts {
	readonly factoriesHoldFactoryMap: boolean;
	readonly fromHoldsCoercers: boolean;
	readonly nodeCount: number;
}

export type SharedMap = Omit<PortableMapOutput, 'reads'> & { readonly generated: GeneratedFacts };

const POLL_MS = 200;
const CHILD = fileURLToPath(new URL('./shared-map-child.mts', import.meta.url));

export const generateMap = async (grammar: string, root: string = tmpdir()): Promise<SharedMap> => {
	const generated = await generate({ grammar, outputDir: join(root, `map-${grammar}`, 'src') });
	if (generated.portableMap === undefined) throw new Error(`${grammar} has no portable map`);
	const { reads: _reads, ...map } = generated.portableMap;
	const generatedFacts: GeneratedFacts = {
		factoriesHoldFactoryMap: generated.factories.includes('_factoryMap'),
		fromHoldsCoercers: generated.from.includes('export function coerceTo'),
		nodeCount: generated.nodeMap.nodes.size
	};
	return { ...map, generated: generatedFacts };
};

export const publishMap = (file: string, map: SharedMap): void => {
	writeFileSync(`${file}.tmp`, serialize(map));
	renameSync(`${file}.tmp`, file);
};

const readShared = (file: string): SharedMap => deserialize(readFileSync(file)) as SharedMap;

const awaitShared = async (file: string, grammar: string): Promise<SharedMap> => {
	const deadline = Date.now() + SHARED_WAIT_MS;
	while (Date.now() < deadline) {
		if (existsSync(file)) return readShared(file);
		if (existsSync(`${file}.failed`)) throw new Error(`${grammar}: the worker generating it failed: ${readFileSync(`${file}.failed`, 'utf8')}`);
		await sleep(POLL_MS);
	}
	throw new Error(`${grammar}: no worker published its generation within ${SHARED_WAIT_MS}ms`);
};

const generateInChild = async (grammar: string, file: string, root: string): Promise<void> => {
	const env = { ...process.env };
	delete env.NODE_V8_COVERAGE;
	try {
		await promisify(execFile)(process.execPath, ['--import', 'tsx', CHILD, grammar, file, root], { env, timeout: FULL_PIPELINE_TIMEOUT, maxBuffer: 1 << 28 });
	} catch (error) {
		const { stderr } = error as { stderr?: string };
		throw new Error(`${grammar}: its generating child failed: ${String(error)}\n${(stderr ?? '').slice(-2000)}`, { cause: error });
	}
};

const timed = async <T>(grammar: string, how: string, run: () => Promise<T>): Promise<T> => {
	const started = Date.now();
	const out = await run();
	console.log(`[shared-map] ${grammar} generated ${how} in ${Date.now() - started}ms`);
	return out;
};

const sharedMapOf = async (grammar: string): Promise<SharedMap> => {
	const root = process.env[SHARED_GENERATED_ENV];
	if (root === undefined) return timed(grammar, 'in the worker', () => generateMap(grammar));
	const file = join(root, `${grammar}.v8`);
	try {
		mkdirSync(`${file}.lock`);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
		return awaitShared(file, grammar);
	}
	try {
		await timed(grammar, 'in a child', () => generateInChild(grammar, file, root));
		return readShared(file);
	} catch (error) {
		writeFileSync(`${file}.failed`, String(error));
		throw error;
	}
};

const memo = new Map<string, Promise<SharedMap>>();

export const portableMapOf = (grammar: string): Promise<SharedMap> => {
	const held = memo.get(grammar);
	if (held !== undefined) return held;
	const made = sharedMapOf(grammar);
	memo.set(grammar, made);
	return made;
};
