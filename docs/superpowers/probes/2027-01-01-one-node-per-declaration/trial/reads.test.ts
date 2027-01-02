import { appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn } from '@semmetree/common/testing';
const wt = process.env.WT!;
const log = (s: string) => appendFileSync(process.env.OUT!, s + '\n');
const cases: [string, string, string, string | undefined][] = [
	['rust', '#[test]\nfn f() {}', 'declaration.function', undefined],
	['rust', 'mod m { #[test] fn f() {} }', 'declaration.function', undefined],
	['rust', '#[derive(A)] struct S;', 'declaration.type.struct', undefined],
	['rust', 'fn g() { #[allow(x)] let a = 1; }', 'declaration.variable', undefined],
	['java', '@A class B {}', 'declaration.type.class', undefined],
	['csharp', '[A] class B {}', 'declaration.type.class', undefined]
];
const at = (o: any, p: string) => p.split('.').reduce((x, s) => x?.[s], o);
it('wrappers', async () => {
	const engines = new Map<string, any>();
	for (const [lang, source, path, mod] of cases) {
		if (!engines.has(lang)) engines.set(lang, await portableOn(await createEngine((await import(`${wt}/packages/${lang}/src/index.ts`)).default, { api: 'strict', nodeStorage: 'object' }) as any));
		const on = engines.get(lang), engine = on.engine;
		const names = Object.entries(engine.kinds).filter(([, v]) => typeof v === 'number').map(([k, v]) => [v, k]);
		const nameOf = new Map(names as any);
		const parsed = engine.parse(source);
		log(`\n${lang}: ${source.replaceAll('\n', '⏎')}   (${path}${mod ? ' + ' + mod : ''})`);
		const guard = at(engine.language.is?.portable ?? engine.is.portable ?? {}, path) ?? at(engine.is, path);
		for (const n of parsed.$query().$descendants as any) {
			let r: any; try { r = on.read(n); } catch { continue; }
			if (r === null || typeof r !== 'object' || typeof r.$path !== 'string') continue;
			if (!r.$path.startsWith(path)) continue;
			const g = (() => { try { return guard?.(n); } catch (e) { return (e as Error).message.slice(0, 60); } })();
			log(`   ${String(nameOf.get(n.$type)).padEnd(28)} reads ${r.$path}${r.$modifiers ? ' ' + JSON.stringify(r.$modifiers) : ''}${r.attributes?.length ? ' attributes:' + r.attributes.length : ''} | guard ${g}`);
		}
		try {
			const k = at(engine.kinds.portable, path);
			const found = [...(parsed.$query().$descendants as any).ofType(k)];
			log(`   query finds ${found.length}: ${found.map((n: any) => nameOf.get(n.$type)).join(', ')}${mod ? ' | with ' + mod + ': ' + (() => { try { return [...(parsed.$query().$descendants as any).ofType(k).where((m: any) => m.is(mod))].length; } catch (e) { return (e as Error).message.slice(0, 120); } })() : ''}`);
		} catch (e) { log('   query ' + (e as Error).message.slice(0, 140)); }
	}
}, 120000);
