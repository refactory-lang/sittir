import { createEngine } from '@semmetree/common';
import { portableOn } from '@semmetree/common/testing';
import type { PortableBuildTable, PortableSpelling } from '@semmetree/model/portable-table';
import { describe, expect, it } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { resolveRoutes } from '../../../codegen/src/bindings/routes.ts';
import type { Body } from '@semmetree/model/render-body';
import { portableSpellingOf } from '../../../codegen/src/emitters/overlays/portable/spelled-facts.ts';
import { loadInputs } from '../../src/inventory/index.ts';
import { languageByName } from '../../src/languages.ts';
import { loadRenderBodies } from '../../src/validate/render-bodies.ts';
import { readPortableTable } from '@semmetree/codegen/grammars';

const pythonTable = readPortableTable('python')!;
const rustTable = readPortableTable('rust')!;
const typescriptTable = readPortableTable('typescript')!;

interface Spelled {
	readonly path: string;
	readonly fact: string;
	readonly spelling: PortableSpelling;
}

const spellingsOf = (table: PortableBuildTable): readonly Spelled[] =>
	Object.entries(table.paths).flatMap(([path, row]) => row.arms.flatMap((arm) => (arm.facts ?? []).flatMap((fact) => fact.spellings.map((spelling) => ({ path, fact: fact.name, spelling })))));

describe("a spelled fact's stamped text", () => {
	it('is the spelling the reader records at the fact, split where its holes sit, for every python spelling', async () => {
		using engine = await createEngine(await languageByName('python'), { api: 'strict' });
		const runtime = await portableOn(engine);
		const readAt = (path: string, fact: string, text: string): unknown => {
			const def = path.includes('getter') ? 'def x(self) -> int:' : `def f(${path.includes('.class') ? 'cls' : 'self'}):`;
			const decorators = (path.includes('.class') && fact !== 'class' ? ['classmethod', text] : [text]).map((decorator) => `    @${decorator}\n`).join('');
			const read = runtime.read(engine.parse(`class A:\n${decorators}    ${def}\n        pass\n`)) as { readonly statements: readonly { readonly members: readonly { readonly $at?: Readonly<Record<string, { readonly spelling?: string }>> }[] }[] };
			return read.statements[0]!.members[0]!.$at?.[fact]?.spelling;
		};
		const spelled = spellingsOf(pythonTable);
		expect(spelled.filter(({ spelling }) => spelling.text.length !== 1 + Object.keys(spelling.holes ?? {}).length).map(({ path, fact }) => `${path} ${fact}`)).toEqual([]);
		expect(spelled.filter(({ spelling }) => spelling.holes !== undefined).map(({ path, fact, spelling }) => [path, fact, spelling.text])).toEqual([['declaration.member.accessor.setter', 'setter', ['', '.setter']]]);
		const texts = spelled.flatMap(({ path, fact, spelling }) => (spelling.holes === undefined ? [[path, fact, spelling.text[0]!] as const] : []));
		expect(texts.map(([path, fact, text]) => [path, fact, text, readAt(path, fact, text)]).filter(([, , text, read]) => read !== text)).toEqual([]);
		const both = (path: string): string[] => ['override', 'typing.override'].map((text) => `${path} override ${text}`);
		expect(texts.map((stamped) => stamped.join(' '))).toEqual([
			'declaration.member.accessor.getter getter property',
			...both('declaration.member.accessor.getter'),
			...both('declaration.member.accessor.setter'),
			...both('declaration.member.method'),
			'declaration.member.method.class class classmethod',
			...both('declaration.member.method.class'),
			'declaration.member.method.class.private_name class classmethod',
			...both('declaration.member.method.class.private_name'),
			...both('declaration.member.method.private_name'),
			...both('declaration.member.method.special'),
			...both('declaration.member.method.special'),
			'declaration.member.method.static static staticmethod',
			...both('declaration.member.method.static'),
			'declaration.member.method.static.private_name static staticmethod',
			...both('declaration.member.method.static.private_name')
		]);
	});

	it(
		'is refused where its render body would run two words together or leave a slot its item states unplaced',
		async () => {
			const [input] = await loadInputs(['python']);
			const routes = resolveRoutes(input!);
			const entry = routes.readEntries
				.get('method_declaration')!
				.find((candidate) => candidate.claim.predicates.some((predicate) => predicate.arguments.some((argument) => 'text' in argument && argument.text === 'typing')))!;
			const bodies = loadRenderBodies('python');
			const dotted = bodies.get('dotted_name')!;
			const without = (body: Body, left: (part: Body[number]) => boolean): Body =>
				body.filter((part) => !left(part)).map((part) => (part.kind === 'if' ? { ...part, arms: part.arms.map((arm) => ({ ...arm, body: without(arm.body, left) })) } : part));
			const spell = (body: Body) => portableSpellingOf(entry, input!.model, routes, (kind) => (kind === 'dotted_name' ? body : bodies.get(kind)));
			expect(spell(dotted).text).toEqual(['typing.override']);
			expect(() => spell(without(dotted, (part) => part.kind === 'text'))).toThrow('decorator_plain spells "typing" and "override" with no gap between them');
			expect(() => spell(without(dotted, (part) => part.kind === 'slot' && part.name === 'name'))).toThrow("dotted_name's render body places no name");
		},
		FULL_PIPELINE_TIMEOUT
	);

	it.each([
		['rust', rustTable],
		['typescript', typescriptTable]
	] as const)('%s spells no fact, so it stamps no text', (_, table) => {
		expect(spellingsOf(table)).toEqual([]);
	});
});
