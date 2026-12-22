import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { deserialize, serialize } from 'node:v8';
import { generate } from '../../../../generate.ts';
import { SHARED_GENERATED_ENV, SHARED_HOOK_MS } from './shared-generated.ts';
import type { PortableTypedOutput } from '../typed.ts';

export interface GeneratedFacts {
	readonly factoriesHoldFactoryMap: boolean;
	readonly fromHoldsFromMap: boolean;
	readonly nodeCount: number;
}

export type SharedTyped = Omit<PortableTypedOutput, 'reads'> & { readonly generated: GeneratedFacts };

const WAIT_MS = SHARED_HOOK_MS - 10_000;
const POLL_MS = 200;
const CHILD = fileURLToPath(new URL('./shared-typed-child.mts', import.meta.url));

export const generateTyped = async (grammar: string, root: string = tmpdir()): Promise<SharedTyped> => {
	const generated = await generate({ grammar, outputDir: join(root, `typed-${grammar}`, 'src') });
	if (generated.portableTyped === undefined) throw new Error(`${grammar} emitted no typed module`);
	const { reads: _reads, ...typed } = generated.portableTyped;
	const generatedFacts: GeneratedFacts = {
		factoriesHoldFactoryMap: generated.factories.includes('_factoryMap'),
		fromHoldsFromMap: generated.from.includes('_fromMap'),
		nodeCount: generated.nodeMap.nodes.size
	};
	return { ...typed, generated: generatedFacts };
};

export const publishTyped = (file: string, typed: SharedTyped): void => {
	writeFileSync(`${file}.tmp`, serialize(typed));
	renameSync(`${file}.tmp`, file);
};

const readTyped = (file: string): SharedTyped => deserialize(readFileSync(file)) as SharedTyped;

const awaitShared = async (file: string, grammar: string): Promise<SharedTyped> => {
	const deadline = Date.now() + WAIT_MS;
	while (Date.now() < deadline) {
		if (existsSync(file)) return readTyped(file);
		if (existsSync(`${file}.failed`)) throw new Error(`${grammar}: the worker generating it failed: ${readFileSync(`${file}.failed`, 'utf8')}`);
		await sleep(POLL_MS);
	}
	throw new Error(`${grammar}: no worker published its generation within ${WAIT_MS}ms`);
};

const generateInChild = async (grammar: string, file: string, root: string): Promise<void> => {
	const env = { ...process.env };
	delete env.NODE_V8_COVERAGE;
	try {
		await promisify(execFile)(process.execPath, ['--import', 'tsx', CHILD, grammar, file, root], { env, timeout: SHARED_HOOK_MS, maxBuffer: 1 << 28 });
	} catch (error) {
		const { stderr } = error as { stderr?: string };
		throw new Error(`${grammar}: its generating child failed: ${String(error)}\n${(stderr ?? '').slice(-2000)}`, { cause: error });
	}
};

const timed = async <T>(grammar: string, how: string, run: () => Promise<T>): Promise<T> => {
	const started = Date.now();
	const out = await run();
	console.log(`[shared-typed] ${grammar} generated ${how} in ${Date.now() - started}ms`);
	return out;
};

const sharedTypedOf = async (grammar: string): Promise<SharedTyped> => {
	const root = process.env[SHARED_GENERATED_ENV];
	if (root === undefined) return timed(grammar, 'in the worker', () => generateTyped(grammar));
	const file = join(root, `${grammar}.v8`);
	try {
		mkdirSync(`${file}.lock`);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
		return awaitShared(file, grammar);
	}
	try {
		await timed(grammar, 'in a child', () => generateInChild(grammar, file, root));
		return readTyped(file);
	} catch (error) {
		writeFileSync(`${file}.failed`, String(error));
		throw error;
	}
};

const memo = new Map<string, Promise<SharedTyped>>();

export const portableTypedOf = (grammar: string): Promise<SharedTyped> => {
	const held = memo.get(grammar);
	if (held !== undefined) return held;
	const made = sharedTypedOf(grammar);
	memo.set(grammar, made);
	return made;
};
