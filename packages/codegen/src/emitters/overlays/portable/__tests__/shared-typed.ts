import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { deserialize, serialize } from 'node:v8';
import { generate } from '../../../../generate.ts';
import { SHARED_GENERATED_ENV } from './shared-generated-env.ts';
import type { PortableTypedOutput } from '../typed.ts';

export type SharedTyped = Omit<PortableTypedOutput, 'reads'>;

const WAIT_MS = 110_000;
const POLL_MS = 200;

const generateTyped = async (grammar: string, root: string = tmpdir()): Promise<SharedTyped> => {
	const started = Date.now();
	const generated = await generate({ grammar, outputDir: join(root, `typed-${grammar}`, 'src') });
	console.log(`[shared-typed] ${grammar} generated in ${Date.now() - started}ms`);
	if (generated.portableTyped === undefined) throw new Error(`${grammar} emitted no typed module`);
	const { reads: _reads, ...typed } = generated.portableTyped;
	return typed;
};

const awaitShared = async (file: string, grammar: string): Promise<SharedTyped> => {
	const deadline = Date.now() + WAIT_MS;
	while (Date.now() < deadline) {
		if (existsSync(file)) return deserialize(readFileSync(file)) as SharedTyped;
		if (existsSync(`${file}.failed`)) throw new Error(`${grammar}: the worker generating it failed: ${readFileSync(`${file}.failed`, 'utf8')}`);
		await sleep(POLL_MS);
	}
	throw new Error(`${grammar}: no worker published its generation within ${WAIT_MS}ms`);
};

const sharedTypedOf = async (grammar: string): Promise<SharedTyped> => {
	const root = process.env[SHARED_GENERATED_ENV];
	if (root === undefined) return generateTyped(grammar);
	const file = join(root, `${grammar}.v8`);
	try {
		mkdirSync(`${file}.lock`);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
		return awaitShared(file, grammar);
	}
	try {
		const typed = await generateTyped(grammar, root);
		writeFileSync(`${file}.tmp`, serialize(typed));
		renameSync(`${file}.tmp`, file);
		return typed;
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
