import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PORTABLE_PATHS_FILE } from '@semmetree/model/grammars';
import { grammarPackages } from '../../../grammars.ts';

const CONSTANT_HOLD = /const (held\d+) = (true|false);/g;
const PATH_FUNCTION = /^export const (pathOf\d+) = \(node: any\): any => \{$([\s\S]*?)^\};$/gm;
const GUARD = /\bif \(((?:\s|!|&&|held\d+)+)\)\s*return [^;]+;/g;
const TERM = /(!?)held(\d+)/g;

type Literal = readonly [hold: number, value: boolean];
type Clause = readonly Literal[];

function satisfiable(clauses: readonly Clause[], assigned: ReadonlyMap<number, boolean> = new Map()): boolean {
	const values = new Map(assigned);
	const holds = (clause: Clause) => clause.some(([hold, value]) => values.get(hold) === value);
	for (let changed = true; changed; ) {
		changed = false;
		for (const clause of clauses) {
			if (holds(clause)) continue;
			const open = clause.filter(([hold]) => !values.has(hold));
			if (open.length === 0) return false;
			if (open.length === 1) {
				values.set(open[0]![0], open[0]![1]);
				changed = true;
			}
		}
	}
	const unsettled = clauses.find((clause) => !holds(clause));
	if (unsettled === undefined) return true;
	const [hold] = unsettled.find(([candidate]) => !values.has(candidate))!;
	return [true, false].some((value) => satisfiable(clauses, new Map(values).set(hold, value)));
}

function settledGuardTerms(source: string): string[] {
	const found: string[] = [];
	for (const [, name, body] of source.matchAll(PATH_FUNCTION)) {
		const ended = body!.search(/^\treturn /m);
		const known: Clause[] = [];
		for (const guard of body!.matchAll(GUARD)) {
			const text = guard[1]!.replace(/\s+/g, ' ').trim();
			if (ended >= 0 && guard.index! > ended) found.push(`${name}: ${text} follows the function's last return`);
			const terms = [...guard[1]!.matchAll(TERM)].map(([, bang, hold]): Literal => [Number(hold), bang === '']);
			if (!satisfiable([...known, ...terms.map((term) => [term])])) {
				found.push(`${name}: ${text} is never reached`);
				continue;
			}
			for (const [hold, value] of terms) {
				const others = terms.filter((term) => term[0] !== hold).map((term): Clause => [term]);
				if (!satisfiable([...known, ...others, [[hold, !value]]])) found.push(`${name}: ${value ? '' : '!'}held${hold} in ${text}`);
			}
			known.push(terms.map(([hold, value]): Literal => [hold, !value]));
		}
	}
	return found;
}

describe('a path module binds only the holds it has to test', () => {
	for (const pkg of grammarPackages()) {
		const path = join(pkg.dir, 'src', PORTABLE_PATHS_FILE);
		it.skipIf(!existsSync(path))(`${pkg.name}: no path function binds a hold the emitter knows to be constant`, () => {
			const source = readFileSync(path, 'utf8');
			expect([...source.matchAll(CONSTANT_HOLD)].map((match) => match[0])).toEqual([]);
		});
		it.skipIf(!existsSync(path))(`${pkg.name}: no guard tests a hold the guards above it already settle`, () => {
			expect(settledGuardTerms(readFileSync(path, 'utf8'))).toEqual([]);
		});
	}
});
