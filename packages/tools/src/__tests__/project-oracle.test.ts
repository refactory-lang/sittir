import { fileURLToPath } from 'node:url';

import { createEngine } from '@semmetree/common';
import { spanOf } from '@semmetree/common/utils';
import { describe, expect, it } from 'vitest';

import { languageByName } from '../languages.ts';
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
	type Site,
	type UsageSite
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

const madeUp = (source: string, sites: readonly object[], supplied: readonly string[] = []): ProjectCase => {
	const written = JSON.stringify({ supplied, roots: [{ label: 'main', file: 'main.ts', sites }] });
	return projectCase('made/up', JSON.parse(written), () => source);
};

const placeOf = ({ root, span }: Site): Site => ({ root, span });
const placesOf = (project: ProjectCase, ...labels: string[]): Site[] =>
	labels.map((label) => placeOf(siteLabeled(project, label)));

const SIDES = ['value', 'type'];
const declared = (project: ProjectCase, target: string, sides: readonly string[] = SIDES): Site[] =>
	project.sites.flatMap((site) =>
		'target' in site &&
		site.target === target &&
		site.declares &&
		(site.namespaces ?? SIDES).some((side) => sides.includes(side))
			? [placeOf(site)]
			: []
	);
const used = (project: ProjectCase, target: string, sides: readonly string[] = SIDES): UsageSite[] =>
	project.sites.flatMap((site) =>
		'target' in site &&
		site.target === target &&
		site.usage !== undefined &&
		(site.namespaces ?? SIDES).some((side) => sides.includes(side))
			? [{ ...placeOf(site), ...site.usage }]
			: []
	);

const resolved = (project: ProjectCase): ResolvedSite[] => {
	const addresses = new Map<string, object>();
	const addressOf = (target: string): object => {
		if (!addresses.has(target)) addresses.set(target, {});
		return addresses.get(target)!;
	};
	return project.sites.map((site) =>
		'unresolved' in site
			? { ...placeOf(site), unresolved: site.unresolved }
			: {
					...placeOf(site),
					reference: addressOf(site.target),
					declarations: declared(project, site.target, site.namespaces),
					usages: used(project, site.target, site.namespaces)
				}
	);
};

const served = (project: ProjectCase): ServedSite[] =>
	project.sites.map((site) => ({
		...placeOf(site),
		definitions: 'unresolved' in site ? [] : declared(project, site.target, site.namespaces)
	}));

const changing = <A extends Site>(answers: readonly A[], at: Site, change: (answer: A) => A): A[] =>
	answers.map((answer) => (answer.root === at.root && answer.span.start === at.span.start ? change(answer) : answer));

const rust = caseNamed('rust/shadowing');
const python = caseNamed('python/closure');
const typescript = caseNamed('typescript/overload');
const shared = caseNamed('typescript/shared-symbol');
const written = caseNamed('python/writes');
const supplied = caseNamed('python/supplied');

describe('project cases', () => {
	const starts = (sites: readonly Site[]): number[] => sites.map(({ span }) => span.start);

	it('are these, each with every name it labels resolved or refused', () => {
		expect(CASES.map(({ name, sites }) => [name, sites.length])).toEqual([
			['python/broken', 1],
			['python/closure', 10],
			['python/imports', 3],
			['python/members', 8],
			['python/star-import', 1],
			['python/supplied', 3],
			['python/writes', 7],
			['rust/macro', 7],
			['rust/private', 5],
			['rust/shadowing', 12],
			['typescript/clash', 6],
			['typescript/class', 5],
			['typescript/members', 6],
			['typescript/merged-interface', 2],
			['typescript/nesting', 4],
			['typescript/overload', 9],
			['typescript/shared-symbol', 7],
			['typescript/two-modules', 2],
			['typescript/two-scripts', 3],
			['typescript/with', 4],
			['typescript/writes', 7]
		]);
	});

	it('leave a name unresolved for every reason but an edit and a gap in the bindings', () => {
		const given = new Set(
			CASES.flatMap(({ sites }) => sites.flatMap((site) => ('unresolved' in site ? [site.unresolved] : [])))
		);
		expect(UNRESOLVED_REASONS.filter((reason) => !given.has(reason))).toEqual(['retired-target', 'unclassified']);
	});

	it('give an overload one target with its three declarations and both calls', () => {
		expect([starts(declared(typescript, 'format')), starts(used(typescript, 'format'))]).toEqual([
			[9, 49, 89],
			[155, 168]
		]);
	});

	it('give each side of a shared symbol its own declaration, and the export both', () => {
		const at = (label: string): number[][] => {
			const answer = resolved(shared).find(({ span }) => span.start === siteLabeled(shared, label).span.start)!;
			return [starts(answer.declarations ?? []), starts(answer.usages ?? [])];
		};
		expect(['Shape, the constant', 'Shape, the type', 'Shape, exported'].map(at)).toEqual([
			[[6], [76, 92]],
			[[22], [51, 92]],
			[
				[6, 22],
				[51, 76, 92]
			]
		]);
	});

	it.each(CASES.map((project) => [project.name, project] as const))(
		'%s has a node at every place it labels',
		async (name, { sources, sites }) => {
			using engine = await createEngine(await languageByName(name.split('/')[0]!), { nodeStorage: 'object' });
			const places = [...sources].flatMap(([root, source]) => {
				const parsed = engine.parse(source);
				expect(parsed.$errors.length === 0).toBe(name !== 'python/broken');
				return [...engine.query(parsed).$descendants].flatMap((node) => {
					const span = spanOf(node);
					return span === undefined ? [] : [`${root} ${span.start}..${span.end}`];
				});
			});
			expect(sites.filter(({ root, span }) => !places.includes(`${root} ${span.start}..${span.end}`))).toEqual([]);
		}
	);
});

describe('a case that contradicts itself is refused', () => {
	const site = { label: 'a, declared', text: 'a', at: [4, 5], declares: 'a' } as const;

	it.each([
		[
			'a span over other text',
			[{ ...site, at: [0, 1] }],
			'made/up "a, declared": "a" is not the text at main.ts 0..1, which reads "l"'
		],
		[
			'a span past the end',
			[{ ...site, at: [40, 41] }],
			'made/up "a, declared": "a" is not the text at main.ts 40..41, which reads ""'
		],
		[
			'a span longer than its text',
			[{ ...site, at: [4, 9] }],
			'made/up "a, declared": "a" is not the text at main.ts 4..9, which reads "a = a"'
		],
		['two sites with one label', [site, { ...site, at: [8, 9] }], 'made/up: two sites are labeled "a, declared"'],
		[
			'two labels at one place',
			[site, { ...site, label: 'a, again' }],
			'made/up: "a, declared" and "a, again" label one place'
		],
		[
			'a usage nothing declares',
			[{ label: 'a, read', text: 'a', at: [8, 9], uses: 'a' }],
			'made/up "a, read": nothing declares a'
		],
		[
			'a usage of a side nothing declares',
			[
				{ ...site, namespaces: ['value'] },
				{ label: 'a, read', text: 'a', at: [8, 9], uses: 'a', namespaces: ['type'] }
			],
			'made/up "a, read": nothing declares a (type)'
		],
		[
			'a site with no expectation',
			[{ label: 'a, read', text: 'a', at: [8, 9] }],
			'made/up "a, read": give the target it declares or uses, or the reason it has none'
		],
		[
			'a site with a target and a reason',
			[{ ...site, unresolved: 'undeclared' }],
			'made/up "a, declared": give the target it declares or uses, or the reason it has none'
		],
		[
			'a site with two targets',
			[{ ...site, uses: 'b' }],
			'made/up "a, declared": give the target it declares or uses, or the reason it has none'
		],
		['a declaration that reads', [{ ...site, reads: true }], 'made/up "a, declared": only a usage reads or writes'],
		[
			'a usage that does neither',
			[site, { label: 'a, read', text: 'a', at: [8, 9], uses: 'a', reads: false }],
			'made/up "a, read": a usage reads, writes or does both'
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
		expect(() => projectCase('made/up', { roots: [root, root] }, () => '')).toThrow(
			new Error('made/up: two roots are labeled "main"')
		);
	});

	it('counts a span in bytes', () => {
		expect(() => madeUp('éé', [{ label: 'é', text: 'é', at: [2, 4], declares: 'é' }])).not.toThrow();
	});

	it.each([
		['ends inside a character', 'éé', 'é', [0, 1]],
		['starts inside a character', 'éé', 'é', [1, 3]],
		['holds part of a character the text replaces', '😀', '\ufffd', [0, 3]],
		['counts back from the end', 'abc', 'b', [-2, -1]],
		['is not whole', 'abc', 'b', [1.25, 2.25]],
		['is empty', 'abc', '', [1, 1]]
	])('a span that %s', (_, source, text, at) => {
		expect(() => madeUp(source, [{ label: 'it', text, at, declares: 'it' }])).toThrow(
			/^made\/up "it": ".*" is not the text at main\.ts/
		);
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
			reference: {},
			declarations: placesOf(rust, 'x, declared by the second let'),
			usages: used(rust, 'x, second')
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
			reference: {},
			declarations: placesOf(typescript, ...labels),
			usages: used(typescript, 'format')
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
	])('that %s of the usages disagrees', (_, labels, got) => {
		const wrong = answering(rust, 'x, declared by the second let', (answer) => ({
			...placeOf(answer),
			reference: {},
			declarations: declared(rust, 'x, second'),
			usages: placesOf(rust, ...labels).map((place) => ({ ...place, reads: true, writes: false }))
		}));
		expect(wrong).toEqual([
			`rust/shadowing "x, declared by the second let": expected the usages "x, read by the let in the block" and "x, passed after the block", got ${got}`
		]);
	});

	it('that takes a write for a read, or drops one side of an update, disagrees', () => {
		const usages =
			'the usages "total, assigned first" (writes), "total, assigned again" (writes), "total, added to" (reads and writes) and "total, passed"';
		const changed = (at: string, access: { readonly reads: boolean; readonly writes: boolean }) =>
			answering(written, 'total, passed', (answer) => ({
				...placeOf(answer),
				reference: {},
				declarations: declared(written, 'total'),
				usages: changing(used(written, 'total'), siteLabeled(written, at), (usage) => ({ ...usage, ...access }))
			}));
		expect(changed('total, assigned again', { reads: true, writes: false })).toEqual([
			`python/writes "total, passed": expected ${usages}, got "total, assigned first" (writes), "total, assigned again", "total, added to" (reads and writes) and "total, passed"`
		]);
		expect(changed('total, added to', { reads: false, writes: true })).toEqual([
			`python/writes "total, passed": expected ${usages}, got "total, assigned first" (writes), "total, assigned again" (writes), "total, added to" (writes) and "total, passed"`
		]);
	});

	it('that answers one side of a shared symbol with both disagrees', () => {
		expect(
			answering(shared, 'Shape, in the annotation', (answer) => ({
				...placeOf(answer),
				reference: {},
				declarations: declared(shared, 'Shape'),
				usages: used(shared, 'Shape')
			}))
		).toEqual([
			'typescript/shared-symbol "Shape, in the annotation": expected the declaration "Shape, the type", got "Shape, the constant" and "Shape, the type"'
		]);
	});

	it('that gives one target two addresses, or two targets one, disagrees', () => {
		const addressed = (label: string, from: string): readonly string[] => {
			const answers = resolved(rust);
			const place = siteLabeled(rust, from).span.start;
			const { reference } = answers.find(({ span }) => span.start === place)!;
			return compareResolver(
				rust,
				changing(answers, siteLabeled(rust, label), (answer) =>
					answer.unresolved === undefined ? { ...answer, reference: reference! } : answer
				)
			);
		};
		expect(addressed('x, passed after the block', 'x, declared by the first let')).toEqual([
			'rust/shadowing "x, passed after the block": expected the address of "x, declared by the second let", got the one of "x, declared by the first let"'
		]);
		expect(addressed('x, declared in the block', 'x, declared by the second let')).toEqual([
			'rust/shadowing "x, declared in the block": expected an address of its own, got the one of "x, declared by the second let"'
		]);
		expect(
			answering(rust, 'x, passed after the block', (answer) =>
				answer.unresolved === undefined ? { ...answer, reference: {} } : answer
			)
		).toEqual([
			'rust/shadowing "x, passed after the block": expected the address of "x, declared by the second let", got one no other site has'
		]);
	});

	it('that finds a declaration for a name the language supplies disagrees', () => {
		expect(
			answering(supplied, 'print, called again', (answer) => ({
				...placeOf(answer),
				reference: {},
				declarations: placesOf(supplied, 'len, called'),
				usages: used(supplied, 'print')
			}))
		).toEqual(['python/supplied "print, called again": expected no declarations, got "len, called"']);
	});

	it.each(UNRESOLVED_REASONS)('that binds a name the case leaves %s disagrees', (reason) => {
		const project = madeUp('let a = b;', [
			{ label: 'a', text: 'a', at: [4, 5], declares: 'a' },
			{ label: 'b', text: 'b', at: [8, 9], unresolved: reason }
		]);
		const wrong = answering(project, 'b', (answer) => ({
			...placeOf(answer),
			reference: {},
			declarations: placesOf(project, 'a'),
			usages: []
		}));
		expect(wrong).toEqual([`made/up "b": expected no target (${reason}), got "a"`]);
	});

	it('that gives another reason disagrees', () => {
		expect(answering(python, 'report, called', (answer) => ({ ...placeOf(answer), unresolved: 'member' }))).toEqual([
			'python/closure "report, called": expected no target (undeclared), got no target (member)'
		]);
	});

	it('that gives a reason for a bound name disagrees', () => {
		expect(
			answering(python, 'total, read before its assignment', (answer) => ({
				...placeOf(answer),
				unresolved: 'undeclared'
			}))
		).toEqual([
			'python/closure "total, read before its assignment": expected the declaration "total, assigned after the closure", got no target (undeclared)'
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

	it('that gives a reason beside a target disagrees, wherever it is', () => {
		const [report, value] = [siteLabeled(python, 'report, called'), siteLabeled(python, 'value, read')];
		// @ts-expect-error
		const refusedAndBound: ResolvedSite = {
			...placeOf(report),
			unresolved: 'undeclared',
			reference: {},
			declarations: declared(python, 'outer'),
			usages: []
		};
		// @ts-expect-error
		const boundAndRefused: ResolvedSite = {
			...placeOf(value),
			unresolved: 'dynamic',
			reference: {},
			declarations: declared(python, 'value'),
			usages: used(python, 'value')
		};
		expect(
			compareResolver(
				python,
				changing(
					changing(resolved(python), report, () => refusedAndBound),
					value,
					() => boundAndRefused
				)
			)
		).toEqual([
			'python/closure "value, read": expected the declaration "value, declared", got "value, declared" beside no target (dynamic)',
			'python/closure "report, called": expected no target (undeclared), got "outer, declared" beside no target (undeclared)'
		]);
	});

	it('cannot leave out its usages or its address', () => {
		// @ts-expect-error
		const noUsages: ResolvedSite = { ...placeOf(python.sites[0]!), reference: {}, declarations: [] };
		// @ts-expect-error
		const noAddress: ResolvedSite = { ...placeOf(python.sites[0]!), declarations: [], usages: [] };
		expect([noUsages.usages, noAddress.reference]).toEqual([undefined, undefined]);
	});
});

describe('a language server', () => {
	const NOTHING = { agreements: 0, unresolved: {}, excluded: 0, unanswered: [], partial: [], disagreements: [] };
	const answering = (project: ProjectCase, label: string, definitions: ServedSite['definitions']) =>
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
			'python/closure "report, called": expected no target (undeclared), got "within, declared"'
		]);
	});

	it('is not judged at a site it was not asked about, which is counted', () => {
		const onUsages = served(rust).map((answer, index) => {
			const site = rust.sites[index]!;
			return 'usage' in site && site.usage !== undefined ? answer : { ...answer, definitions: undefined };
		});
		expect(compareServer(rust, onUsages)).toEqual({ ...NOTHING, agreements: 6, excluded: 6 });
	});

	it('disagrees at a site with no answer at all', () => {
		expect(compareServer(rust, served(rust).slice(1))).toEqual({
			...NOTHING,
			agreements: 11,
			disagreements: ['rust/shadowing "consume, declared": never answered']
		});
	});

	it('disagrees at a place the case does not label, and at one it answered twice', () => {
		const answers = served(rust);
		const elsewhere: ServedSite = { root: 'lost', span: { start: 3, end: 10 }, definitions: [] };
		expect(compareServer(rust, [...answers, answers[0]!, elsewhere])).toEqual({
			...NOTHING,
			agreements: 11,
			disagreements: [
				'rust/shadowing "consume, declared": answered 2 times',
				'rust/shadowing lost 3..10: answered, but the case labels no name there'
			]
		});
	});

	describe('that places a name outside the project', () => {
		const project = madeUp('log(a);', [
			{ label: 'log', text: 'log', at: [0, 3], unresolved: 'missing-context' },
			{ label: 'a', text: 'a', at: [4, 5], unresolved: 'undeclared' }
		]);
		const library = { root: 'file:///lib.d.ts', span: { start: 9, end: 12 } };

		it('agrees on a name whose module or environment the project lacks', () => {
			expect(answering(project, 'log', [library])).toEqual({
				...NOTHING,
				agreements: 1,
				unresolved: { undeclared: 1 }
			});
		});

		it('disagrees on one when a definition is inside the project', () => {
			expect(answering(project, 'log', [library, ...placesOf(project, 'a')]).disagreements).toEqual([
				'made/up "log": expected no target (missing-context), got file:///lib.d.ts 9..12 and "a"'
			]);
		});

		it('agrees on a name the language supplies, and is unanswered when it finds nothing for one', () => {
			const builtin = { root: 'file:///builtins.pyi', span: { start: 40, end: 45 } };
			const others = {
				...NOTHING,
				agreements: 1,
				unanswered: ['python/supplied "len, called"', 'python/supplied "print, called again"']
			};
			expect(answering(supplied, 'print, called first', [builtin])).toEqual(others);
			expect(answering(supplied, 'print, called first', placesOf(supplied, 'len, called')).disagreements).toEqual([
				'python/supplied "print, called first": expected no declarations, got "len, called"'
			]);
		});

		it('disagrees on any other name', () => {
			expect(answering(project, 'a', [library]).disagreements).toEqual([
				'made/up "a": expected no target (undeclared), got file:///lib.d.ts 9..12'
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
		['ab', 0, -1],
		['ab\n', 1, -1],
		['ab', 0, 1.5],
		['ab', 0, Number.POSITIVE_INFINITY]
	])('is refused in %j when its character on line %i is %d', (source, line, character) => {
		expect(() => spanIn(source, 'utf-16', line, 0, character)).toThrow(
			new Error(`character ${character} of line ${line} is not a position`)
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
