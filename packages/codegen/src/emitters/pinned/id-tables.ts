import { Delimiter } from '@sittir/model/delimiter';
import { parserTablesNotice } from '../../util/generated-source.ts';
import { rustStringLiteral } from '../../util/string-literal.ts';
import type { FieldIdsEmitInput, KindIdsEmitInput } from '../inputs/id-tables.ts';
import { pinnedGapsOf } from './code.ts';
import type { PinnedRustBuilders, PinnedRustKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';

export function emitFieldIds(builders: PinnedRustBuilders, input: FieldIdsEmitInput, pin: string): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const crate = t.qualifiedIdentifier({ name: 'sittir_core' });
	const imported = t.useDeclaration({ argument: t.qualifiedIdentifier({ qualifier: t.qualifiedIdentifier({ qualifier: crate, name: 'types' }), name: 'FieldId' }) });
	const constants = input.fields.map(({ name, id }) => t.constItem({ visibilityModifier: 'pub', name, type: 'FieldId', value: t.callExpression({ function: 'FieldId', arguments: t.arguments(t.integerLiteral(String(id))) }) }));
	const [first, ...rest] = constants;
	const separated = first === undefined ? [] : [first.$trivia.leading('\n\n'), ...rest];
	const root = t.sourceFile({ statements: [imported.$trivia.leading(t.lineComment(` ${parserTablesNotice(input.grammar)}`), '\n\n'), ...separated] });
	return { root, diagnostics: [] };
}

export function emitKindIds(builders: PinnedRustBuilders, input: KindIdsEmitInput, pin: string, kinds: PinnedRustKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const num = (value: number) => t.integerLiteral(String(value));
	const str = (text: string) =>
		t.stringLiteral({
			stringOpen: '"',
			elements: [...rustStringLiteral(text).slice(1, -1).matchAll(/\\u\{([0-9a-f]+)\}|\\(.)|([^\\]+)/g)].map(([, code, escaped, run]) =>
				code !== undefined ? t.escapeSequence.unicodeBraced(`u{${code}}`) : escaped !== undefined ? t.escapeSequence(escaped) : t.stringContent(run!)
			)
		});
	const kindId = (id: number) => t.callExpression({ function: 'KindId', arguments: t.arguments(num(id)) });
	const kindIdsOf = (ids: readonly number[]) => {
		const [first, ...rest] = ids.map(kindId);
		return t.referenceExpression.bare({ argument: first === undefined ? t.arrayExpression.list() : t.arrayExpression.list(first, ...rest) });
	};
	const corePath = (module: string, name: string) =>
		t.qualifiedIdentifier({ qualifier: t.qualifiedIdentifier({ qualifier: t.qualifiedIdentifier({ name: 'sittir_core' }), name: module }), name });
	const constant = (name: string, type: string, value: ReturnType<typeof kindId>) => t.constItem({ visibilityModifier: 'pub', name, type, value });
	const doc = (text: string) => t.lineComment.docOuter(` ${text}`);
	const [firstKind, ...otherKinds] = input.kinds.map(({ name, id }) => constant(name, 'KindId', kindId(id)));
	const surfaceType = corePath('trivia_table', 'SurfaceKinds');
	const field = (name: string, value: ReturnType<typeof kindIdsOf> | ReturnType<typeof kindId> | boolean) =>
		t.fieldInitializer({ name, value: typeof value === 'boolean' ? (value ? kinds.TrueKeyword : kinds.FalseKeyword) : value });
	const { surface } = input;
	const surfaceKinds = t.constItem({
		visibilityModifier: 'pub',
		name: 'SURFACE_KINDS',
		type: surfaceType,
		value: t.structExpression({
			type: surfaceType,
			body: t.fieldInitializerList(
				{ delimiter: Delimiter.Trailing },
				field('lists', kindIdsOf(surface.lists)),
				field('wrappers', kindIdsOf(surface.wrappers)),
				field('units', kindIdsOf(surface.units)),
				field('layout', kindIdsOf(surface.layout)),
				field('indent', kindId(surface.indent)),
				field('dedent', kindId(surface.dedent)),
				field('inner', kindIdsOf(surface.inner)),
				field('named_extras', surface.namedExtras)
			)
		})
	});
	const roots = t.constItem({ visibilityModifier: 'pub', name: 'ROOT_KINDS', type: t.referenceType({ type: t.sliceType('KindId') }), value: kindIdsOf(input.roots) });
	const mustUse = t.attributeItem(t.attribute({ path: 'must_use' }));
	const idRuns = (ids: readonly number[]) => {
		const runs: [number, number][] = [];
		for (const id of ids) {
			const run = runs.at(-1);
			if (run !== undefined && id === run[1] + 1) run[1] = id;
			else runs.push([id, id]);
		}
		return runs.flatMap<ReturnType<typeof num> | ReturnType<typeof t.rangePattern.bounded>>(([from, to]) => (to - from > 1 ? [t.rangePattern.bounded({ start: num(from), operator: kinds.DotDotEq, end: num(to) })] : from === to ? [num(from)] : [num(from), num(to)]));
	};
	const idPattern = (ids: readonly number[]) => {
		const [first, second, ...rest] = idRuns(ids);
		return second === undefined ? first! : t.orPattern.list({ elements: t.orPatternElements(first!, second, ...rest) });
	};
	const arm = (pattern: string | ReturnType<typeof idPattern> | ReturnType<typeof t.tuplePattern>, body: string | ReturnType<typeof str>) => t.matchArm.withComma({ match: t.matchPattern({ pattern }), body });
	const lastArm = (body: string | ReturnType<typeof str>) => t.lastMatchArm({ match: t.matchPattern({ pattern: '_' }), body, trailingComma: kinds.Comma });
	const match = (subject: ReturnType<typeof t.tupleExpression> | ReturnType<typeof t.fieldExpression>, leading: readonly ReturnType<typeof arm>[], last: ReturnType<typeof lastArm>) =>
		t.matchExpression({ subject, body: t.matchBlock(...leading, last) });
	const fn = (name: string, parameters: readonly (readonly [string, string])[], returnType: string | ReturnType<typeof t.referenceType>, body: ReturnType<typeof match> | string) =>
		t.functionItem({
			visibilityModifier: 'pub',
			name,
			parameters: t.parameters(t.parametersElements(t.parameter({ name: parameters[0]![0], type: parameters[0]![1] }), ...parameters.slice(1).map(([parameter, type]) => t.parameter({ name: parameter, type })))),
			returnType,
			body: t.block({ trailingExpression: body })
		});
	const decides = input.claimed.length > 0 || input.folded.length > 0;
	const decidedArms = [
		...(input.claimed.length > 0 ? [arm(t.tuplePattern('_', idPattern(input.claimed)), 'display')] : []),
		...input.folded.map(({ display, grammarIds }) => arm(t.tuplePattern(idPattern(grammarIds), num(display)), 'display')),
	];
	const part = (name: string) => t.fieldExpression({ object: name, property: t.integerLiteral('0') });
	const decidedKind = fn(
		'decided_kind',
		[
			['grammar', 'KindId'],
			[decides ? 'display' : '_display', 'KindId']
		],
		'KindId',
		decides ? match(t.tupleExpression(part('grammar'), part('display')), decidedArms, lastArm('grammar')) : 'grammar'
	);
	const nameArms = input.names.map(({ id, shown, kind }) => arm(num(id), str(shown)).$trivia.trailing(t.lineComment(` ${rustStringLiteral(kind)}`)));
	const nameOf = fn('kind_name_from_id', [['id', 'KindId']], t.referenceType({ lifetime: t.lifetime('static'), type: kinds.StrKeyword }), match(part('id'), nameArms, lastArm(str('<unknown>'))));
	const imported = t.useDeclaration({ argument: corePath('types', 'KindId') });
	const [headed, ...header] = [
		parserTablesNotice(input.grammar),
		'Per-kind numeric ID constants matching the TS-side `TSKindId` enum.',
		'',
		'IDs come from `enum ts_symbol_identifiers` in parser.c (KindID',
		'runtime migration design, 2026-04-30). Use these constants when',
		'matching on `KindId` values; the inner u16 is the parser.c-derived',
		'symbol id.'
	].map((line) => t.lineComment(line === '' ? '' : ` ${line}`));
	const assertion = t.constItem({
		name: '_',
		type: t.unitType,
		value: t.macroInvocation({
			callee: 'assert',
			arguments: t.delimTokenTree.paren(
				t.nonSpecialToken(input.errorConstant),
				t.nonSpecialToken(kinds.Dot),
				t.nonSpecialToken('get'),
				t.delimTokenTree.paren(),
				t.nonSpecialToken(kinds.EqEq),
				t.nonSpecialToken('KindId'),
				t.nonSpecialToken(kinds.ColonColon),
				t.nonSpecialToken('ERROR'),
				t.nonSpecialToken(kinds.Dot),
				t.nonSpecialToken('get'),
				t.delimTokenTree.paren()
			)
		})
	});
	const documented = <N extends { readonly $trivia: { leading(...trivia: (string | ReturnType<typeof doc>)[]): N } }>(node: N, ...lines: readonly string[]): N => node.$trivia.leading('\n\n', ...lines.flatMap((line) => [doc(line), '\n']));
	const separated = <N extends { readonly $trivia: { leading(...trivia: string[]): N } }>(node: N): N => node.$trivia.leading('\n\n');
	const root = t.sourceFile({
		statements: [
			imported.$trivia.leading(headed!, ...header.flatMap((line) => ['\n', line]), '\n\n'),
			...(firstKind === undefined ? [] : [separated(firstKind), ...otherKinds]),
			separated(assertion),
			documented(
				surfaceKinds,
				'The surface kinds: list kinds, whose items the surface exposes in their place, the wrappers a list seats around each element, which expose the element in their place, unit kinds, which it exposes as a kind id, the extras that are layout members, which it assigns as layout, the depth members a layout run\'s excess indentation reads as, the kinds a row holds that have an inner side, their own template\'s or that of the kind they show as, and whether the grammar has trivia that isn\'t whitespace.'
			),
			documented(roots, "The grammar's root kinds: a render whose root is one of them is a document."),
			documented(
				mustUse,
				'The kind a node with this grammar id and display id stamps: the display id where the grammar claims the node by it, or where the node is a token the display id folds (a keyword relaxed into its word rule among them), the grammar id everywhere else (`ReadCtx::decided_kind`).'
			),
			decidedKind,
			documented(t.attributeItem(t.attribute({ path: 'must_use' })), 'Map a `KindId` back to its grammar kind string for diagnostics.', 'Returns `"<unknown>"` for ids not in this grammar\'s symbol table.'),
			nameOf
		]
	});
	return { root, diagnostics: [] };
}
