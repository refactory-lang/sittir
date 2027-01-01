import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allGrammars, grammarPackageDir } from '@semmetree/codegen/grammars';
import type { KindMembership } from '@semmetree/types';

const ERROR_KIND = 0xffff;

describe.each(allGrammars())('the kind guards of %s', (grammar) => {
	const file = join(grammarPackageDir(grammar), 'src/is.ts');

	it('search no set and no map', () => {
		expect(readFileSync(file, 'utf8').match(/new (?:Set|Map)\b.*/g)).toBeNull();
	});

	it('hold for exactly the kinds they list', async () => {
		const { isMember, membersOf } = (await import(file)) as KindMembership;
		const { TSKindId } = (await import(join(grammarPackageDir(grammar), 'src/kinds.ts'))) as { TSKindId: Readonly<Record<string, string | number>> };
		const ids = Array.from({ length: Math.max(...Object.values(TSKindId).filter((id): id is number => typeof id === 'number' && id !== ERROR_KIND)) + 50 }, (_, id) => id);
		const lists = ids.map((kind) => [kind, membersOf(kind)] as const);

		expect(lists.filter(([, members]) => members.length > 1)).not.toEqual([]);
		expect(lists.flatMap(([kind, members]) => ids.filter((type) => isMember(kind, type) !== members.includes(type)).map((type) => [kind, type]))).toEqual([]);
		expect(lists.flatMap(([kind]) => ids.filter((id) => isMember(kind, id + 0.5)).map((id) => [kind, id + 0.5]))).toEqual([]);
	});

	it('refuse a number that is no kind id', async () => {
		const { is } = (await import(file)) as { is: Readonly<Record<string, (value: unknown) => boolean>> };
		const fractions = Array.from({ length: 900 }, (_, id) => id + 0.5);

		expect(Object.keys(is).filter((name) => name !== 'kind' && fractions.some((type) => is[name]!(type) || is[name]!({ $type: type })))).toEqual([]);
	});
});
