// Reads and builds every source file through one built language package, puts seven odd values into each
// slot once, and writes what came out. Two packages behave the same when their two files are equal.
// node same.mjs <built package> <built @semmetree/common> <folder of sources> <extension> <object|arena> <output file>
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [pkg, common, sources, extension, nodeStorage, output] = process.argv.slice(2);
const { createEngine } = await import(resolve(common, 'dist/index.js'));
const { default: language } = await import(resolve(pkg, 'dist/index.js'));
const engine = await createEngine(language, { api: 'portable', nodeStorage });

const files = readdirSync(sources, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith(extension) && !file.endsWith('.d.ts')).sort();
const attempt = (run) => {
	try {
		return String(run());
	} catch (error) {
		return `ERR ${error.message.slice(0, 400)}`;
	}
};
const flat = (value) =>
	Array.isArray(value)
		? `[${value.map(flat)}]`
		: engine.isNode(value)
			? `node ${value.$type}`
			: value && typeof value === 'object'
				? `{${Object.keys(value).map((key) => `${key}:${flat(value[key])}`)}}`
				: typeof value + String(value);
const structuresIn = (value, seen = []) => {
	if (Array.isArray(value)) for (const item of value) structuresIn(item, seen);
	else if (value && typeof value === 'object' && value.$path) {
		seen.push(value);
		for (const [key, held] of Object.entries(value)) if (!key.startsWith('$')) structuresIn(held, seen);
	}
	return seen;
};
const odd = [{ $path: 'nothing.here' }, 'not a name!', 'class', 7, true, null, [{ $path: 'file' }]];
const tried = new Set();
const lines = [];
let structures = 0;
for (const file of files) {
	let read;
	try {
		read = engine.parse(readFileSync(join(sources, file), 'utf8'));
	} catch (error) {
		lines.push(`${file} parse ${error.message.slice(0, 80)}`);
		continue;
	}
	lines.push(createHash('sha256').update(flat(read)).digest('hex'), `${file}\n${attempt(() => engine.render(engine.build.file(read)))}`);
	for (const structure of structuresIn(read)) {
		structures++;
		const build = structure.$path.split('.').reduce((at, key) => at?.[key], engine.build);
		if (typeof build !== 'function') continue;
		for (const slot of Object.keys(structure)) {
			const at = `${structure.$path}.${slot}`;
			if (slot.startsWith('$') || tried.has(at)) continue;
			tried.add(at);
			for (const value of odd) lines.push(`${at} <- ${JSON.stringify(value)}: ${attempt(() => engine.render(build({ ...structure, [slot]: Array.isArray(structure[slot]) ? [value] : value })))}`);
		}
	}
}
writeFileSync(output, lines.join('\n'));
console.log(pkg, nodeStorage, 'files', files.length, 'structures', structures, 'slots', tried.size, 'refusals', lines.filter((line) => line.includes(': ERR ')).length);
