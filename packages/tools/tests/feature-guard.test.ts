import { beforeAll, describe, expect, it } from 'vitest';
import { readVocabulary, readVocabularySource, VOCABULARY_DIR, type Vocabulary } from '@semmetree/codegen/bindings';
import { featureGuard, guardRows, heldBy, holdsSlot, UNHELD_SLOTS } from '../src/portable/feature-guard.ts';
import type { GrammarName } from '@semmetree/model/grammars';
import { plan, type Plan } from '../src/vocabulary/plan.ts';

const CEILINGS: Readonly<Record<string, number>> = { go: 0, java: 0, python: 0, rust: 0, typescript: 0 };

describe('feature guard', () => {
	let p: Plan;
	let vocabulary: Vocabulary;
	let python: ReadonlySet<string>;
	let rust: ReadonlySet<string>;

	beforeAll(async () => {
		p = plan(await readVocabularySource(VOCABULARY_DIR));
		vocabulary = await readVocabulary(VOCABULARY_DIR);
		python = vocabulary.featuresOf('PythonFeatures');
		rust = vocabulary.featuresOf('RustFeatures');
	});

	it('gives one row to a slot claimed from a feature the grammar does not compose', () => {
		const rows = guardRows(p, vocabulary, python, { paths: new Set(), slots: new Set(['type.expression.reference.lifetime']) });
		expect(rows.filter((row) => row.side === 'claimed-not-composed')).toEqual([
			{ feature: 'Lifetimes', path: 'type.expression.reference', slot: 'lifetime', side: 'claimed-not-composed' }
		]);
	});

	it('holds a feature with no paths or slots of its own trivially', () => {
		const contentless = [...p.features.keys()].filter(
			(name) => ![...p.kinds.values()].some((kind) => kind.feature?.name === name) && !p.aliases.some((alias) => alias.feature === name) && !p.facts.values.some((value) => value.feature === name) && !p.facts.lines.some((line) => line.feature === name) && ![...p.owned.values()].some((slots) => [...slots.values()].some((o) => o.feature.name === name))
		);
		const rows = guardRows(p, vocabulary, new Set(contentless), { paths: new Set(), slots: new Set() });
		expect(contentless.length).toBeGreaterThan(0);
		expect(rows).toEqual([]);
	});

	it('asks no claim for a slot a path declares never, and still asks one on the paths that take the slot', () => {
		const rows = guardRows(p, vocabulary, rust, { paths: new Set(['type.expression.reference', 'type.expression.reference.raw']), slots: new Set() });
		const pathsMissing = (slot: string) => rows.filter((row) => row.slot === slot && row.path.startsWith('type.expression.reference')).map(({ path }) => path);
		expect(pathsMissing('exclusive')).toEqual(['type.expression.reference']);
		expect(pathsMissing('lifetime')).toEqual(['type.expression.reference']);
	});

	it("asks no claim for a slot on a path the grammar does not compose: python's accessor annotations type a getter, and it has no auto-accessor", () => {
		const rows = guardRows(p, vocabulary, python, { paths: new Set(), slots: new Set() });
		const annotated = rows.filter((row) => row.feature === 'AccessorAnnotations' && row.slot === 'type').map(({ path }) => path);
		expect(annotated).toContain('declaration.member.accessor.getter');
		expect(annotated).not.toContain('declaration.member.property');
	});

	it('asks no claim for a refinement whose parent the grammar does not compose, and gives a claim of one a row for the missing feature', () => {
		const java = vocabulary.featuresOf('JavaFeatures');
		const path = 'declaration.member.property.private';
		expect(p.kinds.get(path)!.gates.map(({ name }) => name)).toEqual(['AutoAccessors', 'ClassVisibility']);
		expect([java.has('AutoAccessors'), java.has('ClassVisibility')]).toEqual([false, true]);
		const rowsAt = (paths: readonly string[]) => guardRows(p, vocabulary, java, { paths: new Set(paths), slots: new Set() }).filter((row) => row.path === path && row.slot === undefined);
		expect(rowsAt([])).toEqual([]);
		expect(rowsAt([path])).toEqual([{ feature: 'AutoAccessors', path, side: 'claimed-not-composed' }]);
	});

	it("asks for no feature of a slot a kind declares itself: java's `yield` has a value without the feature of breaks with one", () => {
		const java = vocabulary.featuresOf('JavaFeatures');
		expect(java.has('ValuedBreaks')).toBe(false);
		const claimed = ['statement.break.yield.expression', 'statement.break.expression'];
		const rows = guardRows(p, vocabulary, java, { paths: new Set(), slots: new Set(claimed) }).filter((row) => row.side === 'claimed-not-composed');
		expect(rows).toEqual([{ feature: 'ValuedBreaks', path: 'statement.break', slot: 'expression', side: 'claimed-not-composed' }]);
	});

	it("holds the split count a path's reads divide a list by, and not where no read counts one", async () => {
		const splits = async (grammar: 'python' | 'rust') => [...(await heldBy(grammar)).slots].filter((key) => key.endsWith('.split')).sort();
		expect(await splits('rust')).toContain('declaration.type.alias.split');
		expect(await splits('python')).toEqual([]);
		const missing = guardRows(p, vocabulary, rust, { paths: new Set(['declaration.type.alias']), slots: new Set(['declaration.type.alias.bounds']) });
		expect(missing.filter(({ path, slot }) => path === 'declaration.type.alias' && slot === 'split')).toHaveLength(1);
	}, 600_000);

	it('asks for a path that each line gave, not for any path with a value of its fact', async () => {
		const held = await heldBy('typescript');
		const composed = vocabulary.featuresOf('TypeScriptFeatures');
		const paths = new Set([...held.paths].filter((path) => !(path.startsWith('declaration.member.method.') && path.endsWith('.private_name'))));
		expect([...paths]).toEqual(expect.arrayContaining(['declaration.member.method.private', 'declaration.member.field.private_name']));
		const lines = (at: ReadonlySet<string>) => guardRows(p, vocabulary, composed, { ...held, paths: at }).filter(({ slot }) => slot === 'accessLevel');
		expect(lines(held.paths)).toEqual([]);
		expect(lines(paths)).toEqual([{ feature: 'Encapsulation', path: 'declaration.member.method', slot: 'accessLevel', side: 'composed-not-claimed' }]);
	}, 600_000);

	it('exempts only owned slots that no grammar holds', async () => {
		const owned = new Set([...p.owned].flatMap(([path, slots]) => [...slots.keys()].map((slot) => `${path}.${slot}`)));
		expect(UNHELD_SLOTS.filter((key) => !owned.has(key))).toEqual([]);
		for (const grammar of Object.keys(CEILINGS)) {
			const held = await heldBy(grammar as GrammarName);
			const split = (key: string): [string, string] => [key.slice(0, key.lastIndexOf('.')), key.slice(key.lastIndexOf('.') + 1)];
			expect(UNHELD_SLOTS.filter((key) => holdsSlot(held, ...split(key))), `${grammar} holds an exempted slot: drop it from UNHELD_SLOTS`).toEqual([]);
		}
	}, 600_000);

	for (const [grammar, ceiling] of Object.entries(CEILINGS))
		it(`${grammar}: ${ceiling} rows where its claims and its composition disagree`, async () => {
			const rows = await featureGuard(grammar as GrammarName);
			const shown = rows.map((row) => `${row.side} ${row.feature} ${row.path}${row.slot === undefined ? '' : `.${row.slot}`}`).join('\n');
			expect(rows.length, rows.length < ceiling ? `fell to ${rows.length}: lower the ceiling\n${shown}` : `rose above the ceiling\n${shown}`).toBe(ceiling);
		}, 600_000);
});
