import { appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn } from '@semmetree/common/testing';
const wt = process.env.WT!;
const log = (s: string) => appendFileSync(process.env.OUT!, s + '\n');
const cases: [string, string][] = [
	['typescript', 'f(node, /*isFlags*/ false, /*other*/ undefined);'], ['typescript', 'f(null, this, true);'], ['typescript', 'f(a, /* c */ true, this);'], ['typescript', 'f(a, /* c */ b);'], ['typescript', 'let x: string;'], ['typescript', 'let x: /* c */ string;'], ['typescript', 'let x: /* c */ T;'],
	['typescript', 'class A { m(): this { return this; } }'], ['typescript', 'class A { is(): this is B { return true; } }'],
	['rust', 'fn f() { g(/* c */ true); }'], ['rust', 'fn f(a: /* c */ u8) {}'], ['rust', 'fn f() -> /* c */ () {}'],
	['java', 'class A { /* c */ int b; }'], ['java', 'class A { private /* c */ static int b; }'], ['java', 'class A { Object b = /* c */ null; }'],
	['csharp', 'class A { void M() { F(a, /* c */ null); } }'], ['go', 'package p\nvar x = []any{a, /* c */ true}\n'],
	['python', 'x = [a, # c\n     None]\n'], ['python', 'def f():\n    pass # c\n']
];
it('words', async () => {
	const engines = new Map<string, any>();
	for (const [lang, source] of cases) {
		if (!engines.has(lang)) engines.set(lang, await portableOn(await createEngine((await import(`${wt}/packages/${lang}/src/index.ts`)).default, { api: 'strict', nodeStorage: 'object' }) as any));
		const on = engines.get(lang), engine = on.engine;
		log(`\n${lang}: ${source.replaceAll('\n', '⏎')}`);
		let s: any;
		try { s = on.read(engine.parse(source)); log('   reads  ' + JSON.stringify(s.statements)); } catch (e) { log('   read threw ' + (e as Error).message.slice(0, 200)); continue; }
		try { log('   builds ' + on.rebuilt(s).replaceAll('\n', '⏎')); } catch (e) { log('   build threw ' + (e as Error).message.slice(0, 200)); }
	}
}, 120000);
