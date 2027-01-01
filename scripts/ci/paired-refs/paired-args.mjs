// Usage: ARENA=<true|false> ARENA_ONLY=<true|false> IDENTITY=<tree> ROWS='<row> ...' KINDS='<kind> ...' BUILT_PROFILE='<grammar> ...' TRAJECTORY='<grammar> ...' CALLS='<grammar> ...' node paired-args.mjs <refs.json> <trees-dir>
//        ROWS='<row> ...' KINDS='<kind> ...' node paired-args.mjs library
// The second form prints true when the run measures the library kind, which
// loads every grammar's addon into one process and so needs every addon of a
// tree built in that tree's own job (measuresLibrary).
// Prints the arguments of `semmetree tool paired-refs` for a paired-refs run, one
// per line: every tree refs.json names (resolve-refs.sh: the merge base unless
// its code equals master's, master, feature and the candidates) as a version
// of <trees-dir>/<tree>, in object storage and, with ARENA, as <tree>-arena in
// arena storage too (with ARENA_ONLY, in arena storage alone); the comparisons
// the paired-refs summary reports (--versus), those of arena storage first, so
// that a run cut off has them; the versions held to the arena
// memory ceilings, feature and the candidates (--ceilings); the identity tree, base meaning
// master when master stands for the merge base, read in object storage when
// that is measured; the cargo profile; the rows, or with none the named
// kinds (--kinds) or else every kind a run takes unnamed, and the
// forced-collection work (--gc); the grammars profiled (--cpu-profile);
// the grammars whose trajectories are read (--trajectory); and the grammars
// whose native calls are counted (--calls).
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { fixedRowKindOf } from '../../../packages/tools/src/profile/paired-kinds.ts';

export const measuresLibrary = ({ kinds, rows }) => kinds.includes('library') || rows.some((row) => fixedRowKindOf(row) === 'library');

export function pairedArgs({ refs, trees, arena, arenaOnly, identity, rows, kinds, profiled, traced, called }) {
	if (arenaOnly && !arena) throw new Error('arena-only measures arena storage alone, so it needs arena');
	if (rows.length && kinds.length) throw new Error('a run names rows or kinds, not both');
	const base = refs.baseCodeEqualsMaster ? 'master' : 'base';
	const candidates = Object.keys(refs.candidates);
	const refTrees = [...(refs.baseCodeEqualsMaster ? [] : ['base']), 'master', 'feature'];
	const object = (tree) => (arenaOnly ? [] : [`${tree}=${trees}/${tree}`]);
	const arenaOf = (tree) => (arena ? [`${tree}-arena=${trees}/${tree}@arena`] : []);
	const versions = [...refTrees.flatMap(object), ...refTrees.flatMap(arenaOf), ...candidates.flatMap((tree) => [...object(tree), ...arenaOf(tree)])];
	const measured = new Set(versions.map((version) => version.slice(0, version.indexOf('='))));
	const likeForLike = [
		['feature', base],
		['feature-arena', `${base}-arena`],
		['master', 'base'],
		['master-arena', 'base-arena'],
		['feature', 'master'],
		...candidates.flatMap((tree) => [
			[tree, base],
			[`${tree}-arena`, `${base}-arena`],
			[tree, 'feature'],
			[`${tree}-arena`, 'feature-arena']
		])
	];
	const crossStorage = [['feature-arena', 'feature'], ...candidates.map((tree) => [`${tree}-arena`, tree])];
	const inArena = (comparison) => comparison.every((version) => version.endsWith('-arena'));
	const arenaFirst = [...likeForLike.filter(inArena), ...likeForLike.filter((comparison) => !inArena(comparison))];
	const versus = [...new Set([...arenaFirst, ...crossStorage].filter(([other, against]) => measured.has(other) && measured.has(against)).map(([other, against]) => `${other}/${against}`))];
	const named = identity === 'base' ? base : identity;
	if (![...refTrees, ...candidates].includes(named)) throw new Error(`identity ${identity} is none of ${[...refTrees, ...candidates].join(', ')}`);
	return [
		...versions,
		'--versus',
		...versus,
		'--identity',
		measured.has(named) ? named : `${named}-arena`,
		...(arena ? ['--ceilings', ...['feature', ...candidates].map((tree) => `${tree}-arena`)] : []),
		'--profile',
		refs.profile,
		...(rows.length ? ['--rows', ...rows] : [...(kinds.length ? ['--kinds', ...kinds] : []), '--gc']),
		...(profiled.length ? ['--cpu-profile', ...profiled] : []),
		...(traced.length ? ['--trajectory', ...traced] : []),
		...(called.length ? ['--calls', ...called] : [])
	];
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
	const [refsPath, trees] = process.argv.slice(2);
	const words = (name) => (process.env[name] ?? '').split(/\s+/).filter(Boolean);
	if (refsPath === 'library') {
		process.stdout.write(`${measuresLibrary({ kinds: words('KINDS'), rows: words('ROWS') })}\n`);
		process.exit(0);
	}
	const args = pairedArgs({
		refs: JSON.parse(readFileSync(refsPath, 'utf8')),
		trees,
		arena: process.env.ARENA === 'true',
		arenaOnly: process.env.ARENA_ONLY === 'true',
		identity: process.env.IDENTITY || 'base',
		rows: words('ROWS'),
		kinds: words('KINDS'),
		profiled: words('BUILT_PROFILE'),
		traced: words('TRAJECTORY'),
		called: words('CALLS')
	});
	process.stdout.write(args.join('\n') + '\n');
}
