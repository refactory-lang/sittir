import { appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn } from '@semmetree/common/testing';
const wt = process.env.WT!;
const log = (s: string) => appendFileSync(process.env.OUT!, s + '\n');
const c = { leading: [{ $path: 'comment.block', $value: ' c ' }] };
const call = (argument: unknown) => ({ $path: 'expression.call', callee: 'f', arguments: ['a', argument] });
const typed = (type: unknown) => ({ $path: 'declaration.variable.reassignable', declarators: [{ $path: 'declaration.variable', name: 'x', type }] });
const cases: [string, string, unknown][] = [
	['typescript', 'null', call({ $path: 'literal.null' })], ['typescript', 'null + c', call({ $path: 'literal.null', $trivia: c })],
	['typescript', 'true', call({ $path: 'literal.boolean.true' })], ['typescript', 'true + c', call({ $path: 'literal.boolean.true', $trivia: c })],
	['typescript', "'this'", call('this')], ['typescript', 'this', call({ $path: 'identifier.this' })], ['typescript', 'this + c', call({ $path: 'identifier.this', $trivia: c })],
	['typescript', "'string'", typed('string')], ['typescript', 'string', typed({ $path: 'type.primitive.string' })], ['typescript', 'string + c', typed({ $path: 'type.primitive.string', $trivia: c })],
	['typescript', 'name + c', call({ $path: 'identifier.simple', $value: 'b', $trivia: c })],
	['typescript', 'c as text', call('/* c */ this')],
	['rust', 'u8', { $path: 'declaration.type.type_alias', name: 'T', type: { $path: 'type.primitive.integral.uint8' } }], ['rust', 'u8 + c', { $path: 'declaration.type.type_alias', name: 'T', type: { $path: 'type.primitive.integral.uint8', $trivia: c } }], ['rust', "'u8'", { $path: 'declaration.type.type_alias', name: 'T', type: 'u8' }],
	['python', 'None + c', call({ $path: 'literal.null', $trivia: { leading: [{ $path: 'comment.line', $value: ' c' }] } })]
];
it('build', async () => {
	const engines = new Map<string, any>();
	for (const [lang, what, structure] of cases) {
		if (!engines.has(lang)) engines.set(lang, await portableOn(await createEngine((await import(`${wt}/packages/${lang}/src/index.ts`)).default, { api: 'strict', nodeStorage: 'object' }) as any));
		const on = engines.get(lang);
		try { log(`${lang} ${what.padEnd(12)} ${on.rebuilt({ $path: 'file', statements: [structure] }).replaceAll('\n', '⏎')}`); } catch (e) { log(`${lang} ${what.padEnd(12)} threw ${(e as Error).message.slice(0, 220)}`); }
	}
}, 120000);
