import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
	compareResolver,
	compareServer,
	projectCase,
	projectCases,
	serverSpans,
	UNRESOLVED_REASONS,
	type LabeledSite,
	type PositionEncoding,
	type ProjectCase,
	type ResolvedSite,
	type ServedSite,
	type Site
} from '../scripts/project-oracle.ts';

const CASES = projectCases(fileURLToPath(new URL('../../tests/__fixtures__/project', import.meta.url)));

const caseNamed = (name: string): ProjectCase => {
	const found = CASES.find((project) => project.name === name);
	if (found === undefined) throw new Error(`no case ${name}`);
	return found;
};

const siteLabeled = ({ sites }: ProjectCase, label: string): LabeledSite => {
	const found = sites.find((site) => site.label === label);
	if (found === undefined) throw new Error(`no site ${label}`);
	return found;
};

const madeUp = (source: string, sites: readonly object[]): ProjectCase => {
	const roots = JSON.stringify([{ label: 'main', file: 'main.ts', sites }]);
	return projectCase('made/up', JSON.parse(roots), () => source);
};

const placeOf = ({ root, span }: Site): Site => ({ root, span });
const placesOf = (project: ProjectCase, ...labels: string[]): Site[] =>
	labels.map((label) => placeOf(siteLabeled(project, label)));
const declared = (project: ProjectCase, binding: string): Site[] =>
	project.sites.filter((site) => 'declares' in site && site.declares === binding).map(placeOf);
const used = (project: ProjectCase, binding: string): Site[] =>
	project.sites.filter((site) => 'uses' in site && site.uses === binding).map(placeOf);

const resolved = (project: ProjectCase): ResolvedSite[] =>
	project.sites.map((site) => {
		if ('unresolved' in site) return { ...placeOf(site), unresolved: site.unresolved };
		const binding = 'declares' in site ? site.declares : site.uses;
		return { ...placeOf(site), declarations: declared(project, binding), uses: used(project, binding) };
	});

const served = (project: ProjectCase): ServedSite[] =>
	project.sites.map((site) => ({
		...placeOf(site),
		definitions: 'unresolved' in site ? [] : declared(project, 'declares' in site ? site.declares : site.uses)
	}));

const changing = <A extends Site>(answers: readonly A[], at: Site, change: (answer: A) => A): A[] =>
	answers.map((answer) => (answer.root === at.root && answer.span.start === at.span.start ? change(answer) : answer));

const rust = caseNamed('rust/shadowing');
const python = caseNamed('python/closure');
const typescript = caseNamed('typescript/overload');

describe('project cases', () => {
	it('are the three lexical ones, each with every site bound or refused', () => {
		expect(CASES.map(({ name, sites }) => [name, sites.length])).toEqual([
			['python/closure', 10],
			['rust/shadowing', 12],
			['typescript/overload', 9]
		]);
	});

	it('give an overload one binding with its three declarations and both calls', () => {
		const starts = (sites: readonly Site[]): number[] => sites.map(({ span }) => span.start);
		expect([starts(declared(typescript, 'format')), starts(used(typescript, 'format'))]).toEqual([
			[9, 49, 89],
			[155, 168]
		]);
	});
});

describe('a case that contradicts itself is refused', () => {
	const site = { label: 'a, declared', text: 'a', at: [4, 5], declares: 'a' } as const;

	it.each([
		['a span over other text', [{ ...site, at: [0, 1] }], 'made/up "a, declared": main.ts 0..1 reads "l", not "a"'],
		['a span past the end', [{ ...site, at: [40, 41] }], 'made/up "a, declared": main.ts 40..41 reads "", not "a"'],
		[
			'a span longer than its text',
			[{ ...site, at: [4, 9] }],
			'made/up "a, declared": main.ts 4..9 has byte length 5, and "a" has 1'
		],
		['two sites with one label', [site, { ...site, at: [8, 9] }], 'made/up: two sites are labeled "a, declared"'],
		[
			'two labels at one place',
			[site, { ...site, label: 'a, again' }],
			'made/up: "a, declared" and "a, again" label one place'
		],
		[
			'a use nothing declares',
			[{ label: 'a, read', text: 'a', at: [8, 9], uses: 'a' }],
			'made/up "a, read": nothing declares a'
		],
		[
			'a site with no expectation',
			[{ label: 'a, read', text: 'a', at: [8, 9] }],
			'made/up "a, read": give one of declares, uses and unresolved'
		],
		[
			'a site with two expectations',
			[{ ...site, unresolved: 'undeclared' }],
			'made/up "a, declared": give one of declares, uses and unresolved'
		],
		[
			'a reason that is not one',
			[{ label: 'a, read', text: 'a', at: [8, 9], unresolved: 'lost' }],
			'made/up "a, read": lost is not a reason a name stays unresolved'
		]
	])('%s', (_, sites, message) => {
		expect(() => madeUp('let a = a;', sites)).toThrow(new Error(message));
	});

	it('two roots with one label', () => {
		const root = { label: 'main', file: 'main.ts', sites: [] };
		expect(() => projectCase('made/up', [root, root], () => '')).toThrow(
			new Error('made/up: two roots are labeled "main"')
		);
	});

	it('a span that starts or ends inside a character', () => {
		const at = (start: number, end: number) => (): ProjectCase =>
			madeUp('éé', [{ label: 'é', text: 'é', at: [start, end], declares: 'é' }]);
		expect(at(2, 4)).not.toThrow();
		expect(at(0, 1)).toThrow(new Error('made/up "é": main.ts 0..1 has byte length 1, and "é" has 2'));
		expect(at(1, 3)).toThrow(/main\.ts 1\.\.3 reads/);
	});
});

describe('a resolver', () => {
	const answering = (
		project: ProjectCase,
		label: string,
		change: (answer: ResolvedSite) => ResolvedSite
	): readonly string[] => compareResolver(project, changing(resolved(project), siteLabeled(project, label), change));

	it.each(CASES.map((project) => [project.name, project] as const))(
		'that answers %s right has no disagreements',
		(_, project) => {
			expect(compareResolver(project, resolved(project))).toEqual([]);
		}
	);

	it('that picks another declaration with the same spelling disagrees', () => {
		const wrong = answering(rust, 'x, read by the second let', (answer) => ({
			...placeOf(answer),
			declarations: placesOf(rust, 'x, declared by the second let'),
			uses: used(rust, 'x, second')
		}));
		expect(wrong).toEqual([
			'rust/shadowing "x, read by the second let": expected the declaration "x, declared by the first let", got "x, declared by the second let"'
		]);
	});

	it.each([
		[
			'adds one',
			['format, declared for a string', 'format, declared for a number', 'format, implemented', 'value, implemented']
		],
		['leaves one out', ['format, declared for a string', 'format, implemented']],
		[
			'repeats one',
			['format, declared for a string', 'format, declared for a number', 'format, implemented', 'format, implemented']
		],
		['gives none', []]
	])('that %s of the declarations disagrees', (_, labels) => {
		const wrong = answering(typescript, 'format, called with a string', (answer) => ({
			...placeOf(answer),
			declarations: placesOf(typescript, ...labels),
			uses: used(typescript, 'format')
		}));
		expect(wrong).toHaveLength(1);
		expect(wrong[0]).toContain(
			'typescript/overload "format, called with a string": expected the declarations "format, declared for a string", "format, declared for a number" and "format, implemented", got '
		);
	});

	it.each([
		['leaves one out', ['x, read by the let in the block'], '"x, read by the let in the block"'],
		[
			'adds one',
			['x, read by the let in the block', 'x, passed in the block', 'x, passed after the block'],
			'"x, read by the let in the block", "x, passed in the block" and "x, passed after the block"'
		],
		['gives none', [], 'none']
	])('that %s of the uses disagrees', (_, labels, got) => {
		const wrong = answering(rust, 'x, declared by the second let', (answer) => ({
			...placeOf(answer),
			declarations: declared(rust, 'x, second'),
			uses: placesOf(rust, ...labels)
		}));
		expect(wrong).toEqual([
			`rust/shadowing "x, declared by the second let": expected the uses "x, read by the let in the block" and "x, passed after the block", got ${got}`
		]);
	});

	it.each(UNRESOLVED_REASONS)('that binds a name the case leaves %s disagrees', (reason) => {
		const project = madeUp('let a = b;', [
			{ label: 'a', text: 'a', at: [4, 5], declares: 'a' },
			{ label: 'b', text: 'b', at: [8, 9], unresolved: reason }
		]);
		const wrong = answering(project, 'b', (answer) => ({
			...placeOf(answer),
			declarations: placesOf(project, 'a'),
			uses: placesOf(project, 'b')
		}));
		expect(wrong).toEqual([`made/up "b": expected no binding (${reason}), got "a"`]);
	});

	it('that gives another reason disagrees', () => {
		expect(answering(python, 'report, called', (answer) => ({ ...placeOf(answer), unresolved: 'member' }))).toEqual([
			'python/closure "report, called": expected no binding (undeclared), got no binding (member)'
		]);
	});

	it('that gives a reason for a bound name disagrees', () => {
		expect(
			answering(python, 'total, read before its assignment', (answer) => ({
				...placeOf(answer),
				unresolved: 'undeclared'
			}))
		).toEqual([
			'python/closure "total, read before its assignment": expected the declaration "total, assigned after the closure", got no binding (undeclared)'
		]);
	});

	it('that misses a site and finds one that is not a name disagrees at both', () => {
		const elsewhere: ResolvedSite = { root: 'main', span: { start: 40, end: 43 }, unresolved: 'unclassified' };
		expect(compareResolver(rust, [...resolved(rust).slice(1), elsewhere])).toEqual([
			'rust/shadowing "consume, declared": never answered',
			'rust/shadowing main 40..43: answered, but the case labels no name there'
		]);
	});

	it('that answers a site twice disagrees', () => {
		const answers = resolved(rust);
		expect(compareResolver(rust, [...answers, answers[0]!])).toEqual([
			'rust/shadowing "consume, declared": answered 2 times'
		]);
	});

	it('gives a binding or a reason, never both', () => {
		// @ts-expect-error
		const mixed: ResolvedSite = { ...placeOf(python.sites[0]!), unresolved: 'undeclared', declarations: [], uses: [] };
		// @ts-expect-error
		const half: ResolvedSite = { ...placeOf(python.sites[0]!), declarations: [] };
		expect([mixed, half]).toHaveLength(2);
	});
});

describe('a language server', () => {
	const NOTHING = { agreements: 0, unresolved: {}, excluded: 0, unanswered: [], partial: [], disagreements: [] };
	const answering = (project: ProjectCase, label: string, definitions: readonly Site[]) =>
		compareServer(
			project,
			changing(served(project), siteLabeled(project, label), (answer) => ({ ...answer, definitions }))
		);

	it('agrees when it names every declaration, and finds nothing where nothing is declared', () => {
		expect(compareServer(python, served(python))).toEqual({ ...NOTHING, agreements: 9, unresolved: { undeclared: 1 } });
	});

	it('is partial when it names one declaration of an overload', () => {
		const at = serverSpans(typescript.sources.get('main')!, 'utf-16');
		const signature = { root: 'main', span: at({ start: { line: 1, character: 9 }, end: { line: 1, character: 15 } }) };
		expect(answering(typescript, 'format, called with a number', [signature])).toEqual({
			...NOTHING,
			agreements: 8,
			partial: [
				'typescript/overload "format, called with a number": got "format, declared for a number", of 3 declarations'
			]
		});
	});

	it.each([
		['a wrong one beside a right one', ['format, declared for a number', 'value, a number']],
		['one of them twice', ['format, declared for a number', 'format, declared for a number']],
		['a wrong one alone', ['value, a number']]
	])('disagrees, and is not partial, when it names %s', (_, labels) => {
		const { partial, disagreements } = answering(
			typescript,
			'format, called with a number',
			placesOf(typescript, ...labels)
		);
		expect([partial.length, disagreements.length]).toEqual([0, 1]);
	});

	it('is unanswered when it finds nothing for a bound name', () => {
		expect(answering(typescript, 'value, read', [])).toEqual({
			...NOTHING,
			agreements: 8,
			unanswered: ['typescript/overload "value, read"']
		});
	});

	it('disagrees when it binds a name nothing declares', () => {
		expect(answering(python, 'report, called', placesOf(python, 'within, declared')).disagreements).toEqual([
			'python/closure "report, called": expected no binding (undeclared), got "within, declared"'
		]);
	});

	it('leaves out the sites it was not asked about, and counts them', () => {
		const uses = served(rust).filter((_, index) => 'uses' in rust.sites[index]!);
		expect(compareServer(rust, uses)).toEqual({ ...NOTHING, agreements: 6, excluded: 6 });
	});

	it('disagrees at a place the case does not label, and at one it answered twice', () => {
		const [first] = served(rust);
		const elsewhere: ServedSite = { root: 'lost', span: first!.span, definitions: [] };
		expect(compareServer(rust, [first!, first!, elsewhere])).toEqual({
			...NOTHING,
			excluded: 11,
			disagreements: [
				'rust/shadowing "consume, declared": answered 2 times',
				'rust/shadowing lost 3..10: answered, but the case labels no name there'
			]
		});
	});

	describe('that places a name outside the project', () => {
		const project = madeUp('log(a);', [
			{ label: 'log', text: 'log', at: [0, 3], unresolved: 'external' },
			{ label: 'a', text: 'a', at: [4, 5], unresolved: 'undeclared' }
		]);
		const library = { root: 'file:///lib.d.ts', span: { start: 9, end: 12 } };

		it('agrees on an external name', () => {
			expect(answering(project, 'log', [library])).toEqual({
				...NOTHING,
				agreements: 1,
				unresolved: { undeclared: 1 }
			});
		});

		it('disagrees on an external name when a definition is inside it', () => {
			expect(answering(project, 'log', [library, ...placesOf(project, 'a')]).disagreements).toEqual([
				'made/up "log": expected no binding (external), got file:///lib.d.ts 9..12 and "a"'
			]);
		});

		it('disagrees on any other name', () => {
			expect(answering(project, 'a', [library]).disagreements).toEqual([
				'made/up "a": expected no binding (undeclared), got file:///lib.d.ts 9..12'
			]);
			expect(answering(rust, 'x, passed in the block', [library]).disagreements).toEqual([
				'rust/shadowing "x, passed in the block": expected the declaration "x, declared in the block", got file:///lib.d.ts 9..12'
			]);
		});
	});
});

describe('a language server position', () => {
	const spanIn = (source: string, encoding: PositionEncoding, line: number, start: number, end: number): string => {
		const span = serverSpans(source, encoding)({ start: { line, character: start }, end: { line, character: end } });
		return `${span.start}..${span.end} ${Buffer.from(source).subarray(span.start, span.end).toString()}`;
	};

	it.each([
		['utf-8', 8, 15],
		['utf-16', 6, 11],
		['utf-32', 5, 10]
	] as const)('gives the same bytes in %s, after a character of two code units', (encoding, start, end) => {
		expect(spanIn('/*😀*/größe;', encoding, 0, start, end)).toBe('8..15 größe');
	});

	it.each([
		['a line feed', 'a;\nbc;', '3..5 bc'],
		['a carriage return and a line feed', 'a;\r\nbc;', '4..6 bc'],
		['a carriage return alone', 'a;\rbc;', '3..5 bc']
	])('starts its line after %s', (_, source, expected) => {
		expect(spanIn(source, 'utf-16', 1, 0, 2)).toBe(expected);
	});

	it('ends with its line when it is past the line', () => {
		expect(spanIn('ab\r\ncd', 'utf-16', 0, 1, 99)).toBe('1..2 b');
	});

	it('can stand on the empty last line', () => {
		expect(spanIn('ab\n', 'utf-16', 1, 0, 0)).toBe('3..3 ');
	});

	it('is refused past the last line', () => {
		expect(() => spanIn('ab\ncd', 'utf-16', 2, 0, 0)).toThrow(new Error('line 2 is past the last line, 1'));
	});

	it.each([
		['ab', 0],
		['ab\n', 1]
	])('is refused before its line in %j', (source, line) => {
		expect(() => spanIn(source, 'utf-16', line, -1, 0)).toThrow(
			new Error(`character -1 of line ${line} is before the line`)
		);
	});

	it('is refused when its range ends before it starts', () => {
		expect(() => spanIn('abc', 'utf-16', 0, 2, 1)).toThrow(
			new Error('the range ends at byte 1, before its start at 2')
		);
	});

	it.each(['utf-8', 'utf-16'] as const)('is refused inside a character in %s', (encoding) => {
		expect(() => spanIn('😀', encoding, 0, 1, 1)).toThrow(new Error('character 1 of line 0 is inside "😀"'));
	});
});
