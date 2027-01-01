// node examples.mjs <a built checkout>
// Parses each source of examples.txt and compares the field with what is expected there.
import { readFileSync } from 'node:fs';
import { ask, engineOf, structures, withSegment } from './ask.mjs';
const engines = {};
let wrong = 0, count = 0;
for (const line of readFileSync(new URL('./examples.txt', import.meta.url), 'utf8').split('\n').slice(1)) {
	if (line === '') continue;
	const [language, source, form, field, expected] = line.split(/ \| ?/);
	const [path, into] = form.split('>');
	count++;
	let found;
	try {
		engines[language] ??= await engineOf(process.argv[2], language);
		const node = [...structures(withSegment(engines[language].parse(source.replaceAll('⏎', '\n'))))].find((one) => one.$path?.startsWith(path));
		found = node === undefined ? 'NO SUCH FORM' : ask(into === undefined ? node : node[into], field);
	} catch (error) {
		found = `ERROR ${error.message}`;
	}
	const right = (found ?? '') === expected;
	if (!right) wrong++;
	console.log(right ? 'ok   ' : 'WRONG', language.padEnd(11), source.padEnd(52), field.padEnd(14), found ?? '(none)', right ? '' : `expected ${expected || '(none)'}`);
}
console.log(`${count} examples, ${wrong} wrong`);
