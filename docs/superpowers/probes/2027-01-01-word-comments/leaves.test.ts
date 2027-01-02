import { appendFileSync, readFileSync } from 'node:fs';
import { it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn } from '@semmetree/common/testing';
const wt = process.env.WT!;
const log = (s: string) => appendFileSync(process.env.OUT!, s + '\n');
const engineOf = async (lang: string) => portableOn(await createEngine((await import(`${wt}/packages/${lang}/src/index.ts`)).default, { api: 'strict', nodeStorage: 'object' }) as any) as any;
it('leaves', async () => {
	const ts = await engineOf('typescript'), rust = await engineOf('rust'), python = await engineOf('python');
	const file = (statements: unknown[]) => ({ $path: 'file', statements });
	const param = (type: unknown) => file([{ $path: 'declaration.function', name: 'f', parameters: [{ $path: 'declaration.parameter', name: 'a', type }], statements: [] }]);
	const show = (what: string, run: () => string) => { let r: string; try { r = run(); } catch (e) { r = 'threw ' + (e as Error).message; } log(`${what.padEnd(52)} ${r.replaceAll('\n', '⏎').slice(0, 170)}`); };
	show("rust, type: 'number'", () => rust.rebuilt(param('number')));
	show("rust, type: 'string'", () => rust.rebuilt(param('string')));
	show("rust, type: { $path: 'type.primitive.string' }", () => rust.rebuilt(param({ $path: 'type.primitive.string' })));
	show("rust, f('this')", () => rust.rebuilt(file([{ $path: 'expression.call', callee: 'f', arguments: ['this'] }])));
	show("rust, f({ $path: 'literal.boolean.true' })", () => rust.rebuilt(file([{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'literal.boolean.true' }] }])));
	show("python, type: 'string'", () => python.rebuilt(param('string')));
	show("python, type: 'number'", () => python.rebuilt(param('number')));
	show("typescript, type: 'u8'", () => ts.rebuilt(param('u8')));
	for (const [on, path] of [[ts, 'packages/common/src/with-draft.ts'], [python, '/opt/homebrew/opt/python@3.15/Frameworks/Python.framework/Versions/3.15/lib/python3.15/argparse.py']] as const) {
		const s = on.read(on.engine.parse(readFileSync(path.startsWith('/') ? path : `${wt}/${path}`, 'utf8')));
		const words = new Set(['this', 'super', 'string', 'number', 'boolean', 'void', 'any', 'unknown', 'never', 'object', 'symbol', 'bigint', 'pass', 'break', 'continue', '_', 'str', 'int', 'bool', 'float']);
		let names = 0, unit = 0, structures = 0, nodes = 0, size = 0; const keys = new Map<string, number>(); let extra = 0, extraUnit = 0;
		const walk = (v: any, key: string): void => {
			if (typeof v === 'string') { if (key.startsWith('$')) return; if (words.has(v)) { unit++; extraUnit += 24; } else { names++; keys.set(key, (keys.get(key) ?? 0) + 1); extra += '{"$path":"identifier.simple","$value":}'.length; } return; }
			if (Array.isArray(v)) { for (const x of v) walk(x, key); return; }
			if (v && typeof v === 'object') { if (typeof v.$path !== 'string') { nodes++; return; } structures++; size += JSON.stringify({ ...v, ...Object.fromEntries(Object.entries(v).filter(([k, x]) => !k.startsWith('$') && typeof x === 'object').map(([k]) => [k, 0])) }).length; for (const k of Object.keys(v)) if (k !== '$modifiers' && k !== '$at') walk(v[k], k); }
		};
		walk(s, '');
		log(`${path.split('/').pop()}: JSON ${Math.round(size / 1000)} kB, ${structures} structures, ${names} names as text, ${unit} words as text; all names as structures: +${Math.round((100 * extra) / size)} % JSON, +${Math.round((100 * names) / structures)} % objects; words only: +${(100 * extraUnit / size).toFixed(1)} %`);
		log('   ' + [...keys].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => `${k} ${n}`).join(', '));
	}
}, 200000);
