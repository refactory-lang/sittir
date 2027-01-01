// node files.mjs <a built checkout> <language> <extension> <most files> <folder> [<folder> …]
// Counts the calls in real files whose callee has a name, and shows one callee of each kind that has none.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ask, engineOf, structures, withSegment } from './ask.mjs';
const [, , root, language, extension, most, ...folders] = process.argv;
const files = [];
const collect = (folder) => {
	for (const entry of readdirSync(folder)) {
		if (/^(node_modules|testdata|dist|\.)/.test(entry)) continue;
		const path = join(folder, entry), stat = statSync(path);
		if (stat.isDirectory()) collect(path);
		else if (path.endsWith(extension) && !/_test\.go$|\.d\.ts$/.test(path) && stat.size < 60_000) files.push(path);
	}
};
folders.forEach(collect);
files.sort();
const step = Math.max(1, Math.floor(files.length / Number(most)));
const taken = files.filter((_, at) => at % step === 0).slice(0, Number(most));
const engine = await engineOf(root, language);
let calls = 0, named = 0, unread = 0;
const without = new Map();
for (const file of taken) {
	let structure;
	try {
		structure = withSegment(JSON.parse(JSON.stringify(engine.parse(readFileSync(file, 'utf8')), (_, value) => (typeof value === 'bigint' ? `${value}` : value))));
	} catch {
		unread++;
		continue;
	}
	for (const one of structures(structure)) {
		if (!/^expression\.call/.test(one.$path ?? '') || !('callee' in one)) continue;
		calls++;
		if (ask(one.callee, 'name') !== undefined) named++;
		else {
			const kind = one.callee.$path ?? typeof one.callee;
			without.set(kind, [(without.get(kind)?.[0] ?? 0) + 1, without.get(kind)?.[1] ?? JSON.stringify(one.callee).slice(0, 110)]);
		}
	}
}
console.log(`${language}: ${taken.length} files, ${unread} of them not read, ${calls} calls, ${named} with a name (${((100 * named) / calls).toFixed(1)}%)`);
for (const [kind, [count, example]] of without) console.log(`   ${count} ${kind}, such as ${example}`);
