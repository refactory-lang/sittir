import { describe, expect, it } from 'vitest';
import type { PortableBuildArm } from '@semmetree/model/portable-table';
import type { QueryPlan, QuerySubject } from '@semmetree/types/query-plan';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import { emitThroughPin, projectThroughPin, readArm } from './support.ts';

const [FILE, POINT, IMAGINARY] = [9, 8, 7];
const PATH = 'literal.number.float';

const projected = (plan: QueryPlan<QuerySubject> | undefined, readable: readonly string[]) => {
	const base = readArm(POINT, []);
	const { text, diagnostics } = projectThroughPin({
		root: FILE,
		arms: [readArm(FILE, []), { ...base, path: PATH, arm: { ...base.arm, builder: 'point', scalar: 'float' }, readable, modifiers: plan === undefined ? {} : { imaginary: plan } }],
		querySlots: { [POINT]: [['single', 0, undefined, '_single']] }
	});
	expect(diagnostics.map((found) => JSON.stringify(found))).toEqual([]);
	return text!;
};

describe.skipIf(!isBootstrapped(bootstrapDir()))('the flags of a number, in the generated portable read', () => {
	it('stands beside the number a build writes it with', () => {
		expect(projected({ op: 'and', of: [] }, ['imaginary'])).toMatch(/const flags = \['imaginary'\];[\s\S]*\$modifiers: flags[\s\S]*\$value: scalar/);
		expect(projected({ op: 'present', slots: { [POINT]: 0 } }, ['imaginary'])).toMatch(/const flags = [\s\S]*\['imaginary'\][\s\S]*\$modifiers: flags[\s\S]*\$value: scalar/);
	});

	it('keeps the node where no build writes the flag, so the number is never read without it', () => {
		const text = projected({ op: 'present', slots: { [POINT]: 0 } }, []);
		expect(text).toMatch(/if \(unreadable\.length > 0\) return kept\(node, \{ reason: 'modifiers', modifiers: unreadable \}/);
		expect(text).not.toMatch(/if \(scalar === undefined\) return [^;]*;\s*return \{ \$path: 'literal\.number\.float', \$value: scalar \};/);
	});

	it('leaves a number without flags as its path and value', () => {
		expect(projected(undefined, [])).toMatch(/if \(scalar === undefined\) return [^;]*;\s*return \{ \$path: 'literal\.number\.float', \$value: scalar \};/);
	});
});

const SPELLED = { numeric: { integer: 'integer', fraction: 'fraction', exponent: 'exponent' }, modifiers: { imaginary: { presets: [{ steps: [{ key: 'imaginary', optional: true as const }], text: 'j' }] } } };

type Written = Pick<PortableBuildArm, 'numeric' | 'modifiers'>;

const emitted = (flagged: boolean, written?: Written) => {
	const number = (kind: number, builder: string, set: boolean) => ({ kind, builder, scalar: 'float' as const, when: flagged ? [{ modifier: 'imaginary', set }] : [], slots: [], presets: [], modifiers: {}, ...written });
	return emitThroughPin('src/portable/build.ts', {
		grammar: 'python',
		node: 'PythonNode',
		map: 'PythonMap',
		imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
		table: {
			builders: { holder: 'config', point: written === undefined ? 'text' : 'config', imaginary: 'text' },
			paths: {
				'statement.return': {
					root: true,
					arms: [{ kind: FILE, builder: 'holder', when: [], slots: [{ name: 'expression', steps: [{ key: 'expression' }], multiple: false, seats: [{ at: [FILE, 'expression'], kinds: [POINT, IMAGINARY] }], takers: { float: PATH } }], presets: [], modifiers: {} }]
				},
				[PATH]: { root: true, builds: { float: POINT }, ...(written === undefined ? {} : { modifiers: ['imaginary'] }), arms: [...(flagged ? [number(IMAGINARY, 'imaginary', true)] : []), number(POINT, 'point', false)] }
			}
		},
		slots: { 'statement.return': { expression: { paths: [], texts: [], unmapped: [], string: false, scalars: ['number'], optional: false, narrowed: [] } } },
		viewed: ['statement.return'],
		textPaths: [],
		words: {},
		wordTexts: {},
		textInputs: [],
		textValues: [],
		textKinds: [],
		modifiers: {},
		facts: {},
		holes: [],
		decided: {},
		narrowings: {}
	});
};

const built = (flagged: boolean, written?: Written) => {
	const { text, diagnostics } = emitted(flagged, written);
	expect(diagnostics.map((found) => JSON.stringify(found))).toEqual([]);
	return text!;
};

describe.skipIf(!isBootstrapped(bootstrapDir()))('the flags of a number, in the generated portable build', () => {
	it('are told apart from a number given alone where a slot takes numbers', () => {
		expect(built(true)).toMatch(/readonly \$path: 'literal\.number\.float';\s*readonly \$value: number;\s*readonly \$modifiers\?: undefined;?\s*\}/);
		expect(built(false)).toMatch(/readonly \$path: 'literal\.number\.float';\s*readonly \$value: number;?\s*\}/);
	});

	it('are written beside the parts that spell the number', () => {
		const calls = built(false, SPELLED).match(/b\.point\(\{[\s\S]*?\}\)/g) ?? [];
		expect(calls).not.toEqual([]);
		for (const call of calls) expect(call).toMatch(/imaginary: [^,]*'imaginary'[^,]*'j'/);
	});

	it('are refused where the flag is written between the items of a list, which is no slot of the number', () => {
		const { diagnostics } = emitted(false, { ...SPELLED, modifiers: { imaginary: { presets: [], delimiter: 12 } } });
		expect(JSON.stringify(diagnostics)).toContain("literal.number.float's number arm writes its flag imaginary in no slot");
	});
});
