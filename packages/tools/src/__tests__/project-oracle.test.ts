import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
	compareAnswers,
	projectCase,
	projectCases,
	serverSpans,
	type AnsweredSite,
	type LabeledSite,
	type PositionEncoding,
	type ProjectCase,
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

const placeOf = ({ root, span }: Site): Site => ({ root, span });
const placesOf = (project: ProjectCase, ...labels: string[]): Site[] =>
	labels.map((label) => placeOf(siteLabeled(project, label)));

function rightAnswers(project: ProjectCase): AnsweredSite[] {
	const declared = (binding: string): Site[] =>
		project.sites.filter((site) => 'declares' in site && site.declares === binding).map(placeOf);
	const used = (binding: string): Site[] =>
		project.sites.filter((site) => 'uses' in site && site.uses === binding).map(placeOf);
	return project.sites.map((site) => {
		if ('unresolved' in site) return { ...placeOf(site), answer: { unresolved: site.unresolved } };
		const binding = 'declares' in site ? site.declares : site.uses;
		return { ...placeOf(site), answer: { declarations: declared(binding), uses: used(binding) } };
	});
}

const answering = (project: ProjectCase, label: string, answer: AnsweredSite['answer']): AnsweredSite[] => {
	const at = siteLabeled(project, label);
	return rightAnswers(project).map((given) =>
		given.span.start === at.span.start && given.root === at.root ? { ...placeOf(at), answer } : given
	);
};

const CLEAN = { unresolved: {}, disagreements: [], partial: [], unanswered: [] };

describe('project cases', () => {
	it('are the three lexical ones, each with every site bound or refused', () => {
		expect(CASES.map(({ name, sites }) => [name, sites.length])).toEqual([
			['python/closure', 10],
			['rust/shadowing', 12],
			['typescript/overload', 9]
		]);
	});

	it.each(CASES.map((project) => [project.name, project] as const))(
		'%s agrees with the right answers',
		(_, project) => {
			const refused = project.sites.filter((site) => 'unresolved' in site).length;
			expect(compareAnswers(project, rightAnswers(project))).toEqual({
				...CLEAN,
				agreements: project.sites.length - refused,
				unresolved: refused === 0 ? {} : { undeclared: refused }
			});
		}
	);

	it('gives an overload one binding with its three declarations and both calls', () => {
		const project = caseNamed('typescript/overload');
		const starts = (sites: readonly Site[]): number[] => sites.map(({ span }) => span.start);
		expect(starts(project.sites.filter((site) => 'declares' in site && site.declares === 'format'))).toEqual([
			9, 49, 89
		]);
		expect(starts(project.sites.filter((site) => 'uses' in site && site.uses === 'format'))).toEqual([155, 168]);
	});
});

describe('a case that contradicts itself is refused', () => {
	const site = { label: 'a, declared', text: 'a', at: [4, 5], declares: 'a' } as const;
	const reading = (sites: readonly object[], source = 'let a = a;'): (() => ProjectCase) => {
		const roots = JSON.stringify([{ label: 'main', file: 'main.ts', sites }]);
		return () => projectCase('made/up', JSON.parse(roots), () => source);
	};

	it.each([
		['a span over other text', [{ ...site, at: [0, 3] }], 'made/up "a, declared": main.ts 0..3 reads "let", not "a"'],
		['a span past the end', [{ ...site, at: [40, 41] }], 'made/up "a, declared": main.ts 40..41 reads "", not "a"'],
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
		expect(reading(sites)).toThrow(new Error(message));
	});

	it('two roots with one label', () => {
		const root = { label: 'main', file: 'main.ts', sites: [] };
		expect(() => projectCase('made/up', [root, root], () => '')).toThrow(
			new Error('made/up: two roots are labeled "main"')
		);
	});

	it('counts a span in bytes', () => {
		expect(
			reading([{ label: 'größe, declared', text: 'größe', at: [4, 11], declares: 'größe' }], 'let größe = 1;')
		).not.toThrow();
	});
});

describe('a wrong answer is found, and names its case and site', () => {
	const rust = caseNamed('rust/shadowing');
	const python = caseNamed('python/closure');
	const typescript = caseNamed('typescript/overload');

	it('another declaration with the same spelling', () => {
		const answers = answering(rust, 'x, read by the second let', {
			declarations: placesOf(rust, 'x, declared by the second let'),
			uses: undefined
		});
		expect(compareAnswers(rust, answers)).toEqual({
			...CLEAN,
			agreements: 11,
			disagreements: [
				'rust/shadowing "x, read by the second let": expected the declaration "x, declared by the first let", got "x, declared by the second let"'
			]
		});
	});

	it('an extra declaration beside the right one', () => {
		const answers = answering(rust, 'x, passed after the block', {
			declarations: placesOf(rust, 'x, declared by the second let', 'x, declared in the block'),
			uses: undefined
		});
		expect(compareAnswers(rust, answers).disagreements).toEqual([
			'rust/shadowing "x, passed after the block": expected the declaration "x, declared by the second let", got "x, declared by the second let" and "x, declared in the block"'
		]);
	});

	it('one declaration given twice', () => {
		const answers = answering(typescript, 'format, called with a number', {
			declarations: placesOf(typescript, 'format, declared for a number', 'format, declared for a number'),
			uses: undefined
		});
		expect(compareAnswers(typescript, answers).disagreements).toEqual([
			'typescript/overload "format, called with a number": expected the declarations "format, declared for a string", "format, declared for a number" and "format, implemented", got "format, declared for a number" and "format, declared for a number"'
		]);
	});

	it('no declaration at all', () => {
		expect(
			compareAnswers(python, answering(python, 'value, read', { declarations: [], uses: undefined })).disagreements
		).toEqual(['python/closure "value, read": expected the declaration "value, declared", got none']);
	});

	it('a use of a name that has none', () => {
		const answers = answering(rust, 'value, declared', {
			declarations: placesOf(rust, 'value, declared'),
			uses: placesOf(rust, 'x, passed in the block')
		});
		expect(compareAnswers(rust, answers).disagreements).toEqual([
			'rust/shadowing "value, declared": expected no uses, got "x, passed in the block"'
		]);
	});

	it('one use left out of a binding', () => {
		const answers = answering(rust, 'x, declared by the second let', {
			declarations: placesOf(rust, 'x, declared by the second let'),
			uses: placesOf(rust, 'x, read by the let in the block')
		});
		expect(compareAnswers(rust, answers).disagreements).toEqual([
			'rust/shadowing "x, declared by the second let": expected the uses "x, read by the let in the block" and "x, passed after the block", got "x, read by the let in the block"'
		]);
	});

	it('a binding for a name nothing declares', () => {
		const answers = answering(python, 'report, called', {
			declarations: placesOf(python, 'within, declared'),
			uses: undefined
		});
		expect(compareAnswers(python, answers)).toEqual({
			...CLEAN,
			agreements: 9,
			disagreements: ['python/closure "report, called": expected no binding (undeclared), got "within, declared"']
		});
	});

	it('the wrong reason', () => {
		expect(compareAnswers(python, answering(python, 'report, called', { unresolved: 'member' })).disagreements).toEqual(
			['python/closure "report, called": expected no binding (undeclared), got no binding (member)']
		);
	});

	it('a reason for a name that is bound', () => {
		expect(
			compareAnswers(python, answering(python, 'total, read before its assignment', { unresolved: 'undeclared' }))
				.disagreements
		).toEqual([
			'python/closure "total, read before its assignment": expected the declaration "total, assigned after the closure", got no binding (undeclared)'
		]);
	});

	it('a site that was never asked, and one the case does not label', () => {
		const asked = rightAnswers(rust).slice(1);
		const elsewhere: AnsweredSite = {
			root: 'main',
			span: { start: 40, end: 43 },
			answer: { unresolved: 'unclassified' }
		};
		expect(compareAnswers(rust, [...asked, elsewhere])).toEqual({
			...CLEAN,
			agreements: 11,
			disagreements: [
				'rust/shadowing "consume, declared": never answered',
				'rust/shadowing main 40..43: answered, but the case labels no name there'
			]
		});
	});

	it('one site answered twice', () => {
		const answers = rightAnswers(rust);
		expect(compareAnswers(rust, [...answers, answers[0]!]).disagreements).toEqual([
			'rust/shadowing "consume, declared": answered 2 times'
		]);
	});

	it('part of a complete answer', () => {
		const answers = answering(typescript, 'format, called with a string', {
			declarations: placesOf(typescript, 'format, declared for a string'),
			uses: placesOf(typescript, 'format, called with a string', 'format, called with a number')
		});
		expect(compareAnswers(typescript, answers).disagreements).toEqual([
			'typescript/overload "format, called with a string": expected the declarations "format, declared for a string", "format, declared for a number" and "format, implemented", got "format, declared for a string"'
		]);
	});
});

describe('a language server that says less is counted apart', () => {
	const project = caseNamed('typescript/overload');
	const at = serverSpans(project.sources.get('main')!, 'utf-16');

	it('as partial, when it names one declaration of an overload', () => {
		const answers = answering(project, 'format, called with a number', {
			declarations: [{ root: 'main', span: at({ start: { line: 1, character: 9 }, end: { line: 1, character: 15 } }) }],
			uses: undefined
		});
		expect(compareAnswers(project, answers)).toEqual({
			...CLEAN,
			agreements: 8,
			partial: [
				'typescript/overload "format, called with a number": got "format, declared for a number", of 3 declarations'
			]
		});
	});

	it('as unanswered, when it says nothing about a bound name', () => {
		expect(compareAnswers(project, answering(project, 'value, read', undefined))).toEqual({
			...CLEAN,
			agreements: 8,
			unanswered: ['typescript/overload "value, read"']
		});
	});

	it('as unresolved, when it says nothing about a name the case leaves unresolved', () => {
		const python = caseNamed('python/closure');
		expect(compareAnswers(python, answering(python, 'report, called', undefined))).toEqual({
			...CLEAN,
			agreements: 9,
			unresolved: { undeclared: 1 }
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
		['utf-8', 1],
		['utf-16', 1]
	] as const)('is refused inside a character in %s', (encoding, character) => {
		expect(() => spanIn('😀', encoding, 0, character, character)).toThrow(
			new Error('character 1 of line 0 is inside "😀"')
		);
	});
});
