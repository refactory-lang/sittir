import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { REPO_ROOT } from '../../../grammars.ts';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import { isAscii } from '../../../util/generated-source.ts';
import { regexOf, stringOf } from '../code.ts';

type Builders = Parameters<typeof stringOf>[0];

const TEXT = "café 😀 it's\n\t\\";
const PATTERN = new RegExp('[ é😀]+', 'u');

const printing = {
	stringSingle: (...parts: string[]) => `'${parts.join('')}'`,
	escapeSequence: (body: string) => `\\${body}`,
	regex: ({ pattern, flags }: { readonly pattern: string; readonly flags?: string }) => `/${pattern}/${flags ?? ''}`,
	arguments: (...args: string[]) => args.join(', '),
	newExpression: ({ function: callee, arguments: args }: { readonly function: string; readonly arguments: string }) => `new ${callee}(${args})`,
	parenthesizedExpression: { sequence: (value: string) => `(${value})` }
} as unknown as Builders;

const evaluated = (source: string): unknown => new Function(`return ${source}`)();

describe('the portable build emitter writes text past ASCII as escapes', () => {
	it('writes a string past ASCII as ASCII escapes that read back as the string', () => {
		const out = String(stringOf(printing, TEXT));
		expect(isAscii(out), out).toBe(true);
		expect(evaluated(out)).toBe(TEXT);
	});

	it('writes a control character as an escape, never as the raw byte', () => {
		const text = 'a\u0000b\u001fc\u007fd';
		const out = String(stringOf(printing, text));
		expect(out.split('').some((unit) => unit < ' ')).toBe(false);
		expect(evaluated(out)).toBe(text);
	});

	it('writes a pattern past ASCII as an ASCII RegExp of the same source and flags', () => {
		const out = String(regexOf(printing, PATTERN));
		expect(isAscii(out), out).toBe(true);
		const regex = evaluated(out) as RegExp;
		expect([regex.source, regex.flags]).toEqual([PATTERN.source, PATTERN.flags]);
	});

	it('keeps an ASCII pattern a regex literal', () => {
		expect(String(regexOf(printing, /[a-z_]\w*/u))).toBe('/[a-z_]\\w*/u');
	});
});

const PROBE = `
import { loadPinnedBuild } from ${JSON.stringify(join(REPO_ROOT, 'packages/codegen/src/bootstrap/pinned.ts'))};
import { regexOf, stringOf } from ${JSON.stringify(join(REPO_ROOT, 'packages/codegen/src/emitters/pinned/code.ts'))};
const pinned = await loadPinnedBuild();
const engine = await pinned.common.createEngine(pinned.typescript.default);
const out = [stringOf(engine.build, ${JSON.stringify(TEXT)}), regexOf(engine.build, new RegExp(${JSON.stringify(PATTERN.source)}, 'u'))].map((node) => String(engine.render(node)));
console.log('RENDERED ' + JSON.stringify(out));
engine.dispose();
`;

const dir = mkdtempSync(join(tmpdir(), 'sittir-ascii-text-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe.skipIf(!isBootstrapped(bootstrapDir()))('the pinned builders render those escapes', () => {
	it('renders the string and the pattern as ASCII that reads back as written', () => {
		const probe = join(dir, 'probe.mts');
		writeFileSync(probe, PROBE);
		const { stdout, stderr } = spawnSync('pnpm', ['exec', 'tsx', probe], { cwd: REPO_ROOT, env: { ...process.env, TSX_TSCONFIG_PATH: join(REPO_ROOT, 'packages/codegen/tsconfig.pinned.json') }, encoding: 'utf8', timeout: 120_000 });
		const line = stdout.split('\n').find((at) => at.startsWith('RENDERED '));
		expect(line, stdout + stderr).toBeDefined();
		const [text, pattern] = JSON.parse(line!.slice('RENDERED '.length)) as [string, string];
		expect([isAscii(text), isAscii(pattern)], `${text} ${pattern}`).toEqual([true, true]);
		expect(evaluated(text)).toBe(TEXT);
		expect([(evaluated(pattern) as RegExp).source, (evaluated(pattern) as RegExp).flags]).toEqual([PATTERN.source, PATTERN.flags]);
	}, 150_000);
});
