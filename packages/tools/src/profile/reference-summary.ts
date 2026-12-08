import { appendFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { bootstrapMedianRange, type Range } from './paired-statistics.ts';
import { median } from './storage-common.ts';

const REFERENCE_SEED = 20261106;

const PHASES = [
	['parseMs', 'parse'],
	['renderMs', 'render'],
	['editMs', 'edit'],
	['wholeReadMs', 'whole read']
] as const;
const STORAGES = ['object', 'arena'] as const;
const TOOLS = ['oxfmt', 'oxlint'] as const;

interface ReferenceResult {
	readonly tool: string;
	readonly nodeStorage?: string;
	readonly version?: string;
	readonly buildProfile?: string;
	readonly cpu: string;
	readonly corpus: string;
	readonly commit: string;
	readonly files: number;
	readonly bytes: number;
	readonly node: string;
	readonly signature: Readonly<Record<string, unknown>>;
	readonly samples: readonly Readonly<Record<string, number>>[];
	readonly peakRssMB?: number;
	readonly rendersDifferingFromSource?: number;
	readonly visibleNodes?: number;
}

interface ReferenceReceipt {
	readonly round: number;
	readonly result: string;
}

interface TreeMemory {
	readonly corpus: string;
	readonly treeBytes: number;
	readonly treeAllocations: number;
	readonly visibleNodes: number;
	readonly rowBytes: number;
	readonly largestTreeBytes: number;
	readonly largestParsePeakBytes: number;
}

interface PairedRatio {
	readonly ratio: number;
	readonly range: Range;
	readonly rounds: number;
}

interface ReferenceRow {
	readonly cpu: string;
	readonly corpus: string;
	readonly commit: string;
	readonly files: number;
	readonly bytes: number;
	readonly copies: number;
	readonly ms: Readonly<Record<string, number>>;
	readonly mbps: Readonly<Record<string, number>>;
	readonly ratios: Readonly<Record<string, PairedRatio>>;
	readonly peakRssMB: Readonly<Record<string, number>>;
	readonly oxlintStartupMs: number;
	readonly oxlintReportedMs: number;
	readonly treeSitter?: {
		readonly visibleNodes: number;
		readonly nsPerNode: Readonly<Record<string, number>>;
		readonly [ratio: `${string} / ${string}`]: PairedRatio;
	};
	readonly deepRead?: {
		readonly visibleNodes: number;
		readonly readBytesPerNode: number;
		readonly nsPerNode: Readonly<Record<string, number>>;
		readonly peakRssMB: number;
		readonly [ratio: `${string} / ${string}`]: PairedRatio;
	};
}

export interface ReferenceSummary {
	readonly sittir: readonly string[];
	readonly versions: Readonly<Record<string, string | undefined>>;
	readonly mismatches: readonly string[];
	readonly rows: readonly ReferenceRow[];
	readonly treeSitterMemory: Readonly<Record<string, TreeMemory>>;
}

interface Gathered {
	readonly commit: string;
	readonly files: number;
	readonly bytes: number;
	readonly processes: Map<string, Map<string, ReferenceResult>>;
	readonly copies: Set<number>;
}

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

const toolOf = (result: ReferenceResult): string => result.nodeStorage ?? result.tool;

const medianOf = (result: ReferenceResult, key: string): number => median(result.samples.map((sample) => sample[key]!));

function processMs(result: ReferenceResult, phase?: string): number {
	if (result.tool === 'oxlint') return medianOf(result, 'lintMs') - medianOf(result, 'startupMs');
	return medianOf(result, result.tool === 'oxfmt' ? 'formatMs' : phase!);
}

export function referenceSummary(dirs: readonly string[]): ReferenceSummary {
	const rows = new Map<string, Gathered>();
	const mismatches: string[] = [];
	const signatures = new Map<string, { copy: number; round: number; tool: string; signature: Readonly<Record<string, unknown>> }[]>();
	const versions: Record<string, string | undefined> = {};
	dirs.forEach((dir, copy) => {
		const runs = join(dir, 'runs');
		for (const receipt of readJson<ReferenceReceipt[]>(join(runs, 'receipts.json'))) {
			const result = readJson<ReferenceResult>(join(runs, receipt.result));
			const tool = toolOf(result);
			const key = `${result.cpu}\u0000${result.corpus}`;
			const row = rows.get(key) ?? { commit: result.commit, files: result.files, bytes: result.bytes, processes: new Map(), copies: new Set() };
			rows.set(key, row);
			if (row.files !== result.files || row.bytes !== result.bytes || row.commit !== result.commit) throw new Error(`${result.cpu} ${result.corpus}: corpus differs between copies`);
			row.copies.add(copy);
			const processes = row.processes.get(tool) ?? new Map<string, ReferenceResult>();
			row.processes.set(tool, processes.set(`${copy}:${receipt.round}`, result));
			const family = `${result.corpus}\u0000${(STORAGES as readonly string[]).includes(tool) ? 'sittir' : tool}`;
			signatures.set(family, [...(signatures.get(family) ?? []), { copy, round: receipt.round, tool, signature: result.signature }]);
			versions[tool] = result.version ?? result.buildProfile;
			versions['node'] = result.node;
			if ((STORAGES as readonly string[]).includes(tool) && result.rendersDifferingFromSource)
				mismatches.push(`${result.corpus} ${tool}: ${result.rendersDifferingFromSource} unedited renders differ from their source`);
		}
	});
	for (const [family, runs] of signatures) {
		const corpus = family.slice(0, family.indexOf('\u0000'));
		const first = runs[0]!;
		for (const { copy, round, tool, signature } of runs)
			if (!isDeepStrictEqual(signature, first.signature)) mismatches.push(`${corpus} ${tool} copy ${copy} round ${round}: output differs from copy ${first.copy} round ${first.round}`);
	}
	const summary: ReferenceRow[] = [];
	for (const [key, row] of [...rows].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
		const [cpu, corpus] = key.split('\u0000') as [string, string];
		const of = (tool: string): Map<string, ReferenceResult> => row.processes.get(tool) ?? new Map();
		const column = (tool: string, phase?: string): number => median([...of(tool).values()].map((result) => processMs(result, phase)));
		const paired = (num: string, numPhase: string | undefined, den: string, denPhase?: string): PairedRatio => {
			const ratios = [...of(num)].flatMap(([round, result]) => {
				const against = of(den).get(round);
				return against === undefined ? [] : [processMs(result, numPhase) / processMs(against, denPhase)];
			});
			return { ratio: median(ratios), range: bootstrapMedianRange(ratios, REFERENCE_SEED), rounds: ratios.length };
		};
		const mbps = (ms: number): number => row.bytes / 1e6 / (ms / 1000);
		const ms: Record<string, number> = {};
		const rates: Record<string, number> = {};
		const ratios: Record<string, PairedRatio> = {};
		for (const storage of STORAGES)
			for (const [phase] of PHASES) {
				ms[`${storage} ${phase}`] = column(storage, phase);
				rates[`${storage} ${phase}`] = mbps(ms[`${storage} ${phase}`]!);
				for (const tool of TOOLS) ratios[`${storage} ${phase} / ${tool}`] = paired(storage, phase, tool);
			}
		for (const tool of TOOLS) {
			ms[tool] = column(tool);
			rates[tool] = mbps(ms[tool]);
		}
		for (const storage of STORAGES) ms[`${storage} treeReleaseMs`] = column(storage, 'treeReleaseMs');
		const lint = [...of('oxlint').values()];
		const peakRssMB = Object.fromEntries(
			[...STORAGES, ...TOOLS].map((tool) => [tool, median([...of(tool).values()].map((result) => (tool === 'oxlint' ? medianOf(result, 'peakRssMB') : result.peakRssMB!)))])
		);
		const entry: { -readonly [K in keyof ReferenceRow]: ReferenceRow[K] } = {
			cpu,
			corpus,
			commit: row.commit,
			files: row.files,
			bytes: row.bytes,
			copies: row.copies.size,
			ms,
			mbps: rates,
			ratios,
			peakRssMB,
			oxlintStartupMs: median(lint.map((result) => medianOf(result, 'startupMs'))),
			oxlintReportedMs: median(lint.map((result) => medianOf(result, 'reportedMs')))
		};
		const walks = [...of('ts-walk').values()];
		if (walks.length) {
			const nodes = walks[0]!.visibleNodes!;
			entry.treeSitter = {
				visibleNodes: nodes,
				nsPerNode: Object.fromEntries(['parseMs', 'walkMs', 'dropMs'].map((phase) => [phase, (column('ts-walk', phase) * 1e6) / nodes])),
				'walk / parse': paired('ts-walk', 'walkMs', 'ts-walk', 'parseMs'),
				...Object.fromEntries(
					STORAGES.flatMap((storage) => [
						[`walk / ${storage} whole read`, paired('ts-walk', 'walkMs', storage, 'wholeReadMs')],
						[`parse / ${storage} parse`, paired('ts-walk', 'parseMs', storage, 'parseMs')]
					])
				)
			};
		}
		const reads = [...of('deep-read').values()];
		if (reads.length) {
			const signature = reads[0]!.signature as { readonly visibleNodes: number; readonly readBytes: number };
			const nodes = signature.visibleNodes;
			entry.deepRead = {
				visibleNodes: nodes,
				readBytesPerNode: signature.readBytes / nodes,
				nsPerNode: Object.fromEntries(['wholeReadMs', 'releaseMs'].map((phase) => [phase, (column('deep-read', phase) * 1e6) / nodes])),
				'whole read / arena whole read': paired('deep-read', 'wholeReadMs', 'arena', 'wholeReadMs'),
				peakRssMB: median(reads.map((result) => result.peakRssMB!)),
				...(entry.treeSitter && { 'whole read / ts parse': paired('deep-read', 'wholeReadMs', 'ts-walk', 'parseMs') })
			};
			if (entry.treeSitter && entry.treeSitter.visibleNodes !== nodes) mismatches.push(`${corpus}: deep-read counts ${nodes} visible nodes, ts-walk ${entry.treeSitter.visibleNodes}`);
		}
		summary.push(entry);
	}
	const treeSitterMemory: Record<string, TreeMemory> = {};
	for (const dir of dirs)
		for (const name of readdirSync(join(dir, 'runs'))
			.filter((file) => file.endsWith('-ts-memory.json'))
			.sort()) {
			const measured = readJson<TreeMemory>(join(dir, 'runs', name));
			const kept = (treeSitterMemory[measured.corpus] ??= measured);
			if (kept.treeBytes !== measured.treeBytes || kept.treeAllocations !== measured.treeAllocations || kept.visibleNodes !== measured.visibleNodes)
				mismatches.push(`${measured.corpus} tree-sitter memory differs between copies`);
		}
	const sittir = [...new Set(dirs.filter((dir) => existsSync(join(dir, 'refs.json'))).map((dir) => readJson<{ feature: string }>(join(dir, 'refs.json')).feature))].sort();
	return { sittir, versions, mismatches, rows: summary, treeSitterMemory };
}

const cell = ({ ratio, range }: PairedRatio): string => `${ratio.toFixed(2)} [${range.low.toFixed(2)}, ${range.high.toFixed(2)}]`;

export function referenceMarkdown(summary: ReferenceSummary, copies: number): string {
	const { versions, mismatches } = summary;
	const builds = [...new Set(STORAGES.map((storage) => String(versions[storage])))].sort().join(', ');
	const lines = [
		'## Speed reference: sittir against oxfmt and oxlint',
		'',
		`sittir ${summary.sittir.map((commit) => `\`${commit.slice(0, 12)}\``).join(', ') || '(commit not recorded)'}, ${builds} build; oxfmt ${versions['oxfmt']}, oxlint ${versions['oxlint']}, node ${versions['node']}${'ts-walk' in versions ? `, tree-sitter ${versions['ts-walk']}` : ''}; ${copies} cop${copies === 1 ? 'y' : 'ies'}.`,
		"MB/s is admitted source bytes (10^6) over the median process time. A ratio is sittir's time over the tool's on the same bytes (×N: sittir takes N times as long), the median over rounds with a bootstrap 95% range. oxfmt is format() in process, one awaited call per file; oxlint is its command at --threads=1, net of the median startup of the same command over an empty file. sittir's edit is a same-value edit of each root's settable members; whole read is a parse with depth: Infinity.",
		`Output differences: ${mismatches.length ? mismatches.join('; ') : 'none'}.`,
		''
	];
	for (const cpu of [...new Set(summary.rows.map((row) => row.cpu))].sort()) {
		const entries = summary.rows.filter((row) => row.cpu === cpu);
		lines.push(`### ${cpu}`, '', '| corpus | phase | object MB/s | arena MB/s | object ÷ oxfmt | arena ÷ oxfmt | object ÷ oxlint | arena ÷ oxlint |', '|---|---|---|---|---|---|---|---|');
		for (const e of entries)
			for (const [phase, name] of PHASES)
				lines.push(
					`| ${e.corpus} | ${name} | ${e.mbps[`object ${phase}`]!.toFixed(1)} | ${e.mbps[`arena ${phase}`]!.toFixed(1)} | ${TOOLS.flatMap((tool) => STORAGES.map((storage) => cell(e.ratios[`${storage} ${phase} / ${tool}`]!))).join(' | ')} |`
				);
		lines.push(
			'',
			'| corpus | commit | files | MB | copies | oxfmt MB/s | oxlint MB/s | oxlint startup ms | oxlint own ms | tree release ms: object / arena | peak RSS MB: object / arena / oxfmt / oxlint |',
			'|---|---|---|---|---|---|---|---|---|---|---|'
		);
		for (const e of entries)
			lines.push(
				`| ${e.corpus} | \`${e.commit.slice(0, 12)}\` | ${e.files} | ${(e.bytes / 1e6).toFixed(2)} | ${e.copies} | ${e.mbps['oxfmt']!.toFixed(1)} | ${e.mbps['oxlint']!.toFixed(1)} | ${e.oxlintStartupMs.toFixed(0)} | ${e.oxlintReportedMs.toFixed(0)} | ${STORAGES.map((storage) => e.ms[`${storage} treeReleaseMs`]!.toFixed(1)).join(' / ')} | ${[...STORAGES, ...TOOLS].map((tool) => e.peakRssMB[tool]!.toFixed(0)).join(' / ')} |`
			);
		const walked = entries.filter((e) => e.treeSitter);
		if (walked.length) {
			lines.push(
				'',
				"tree-sitter alone (ts-walk): its parse, one TreeCursor walk copying every visible node into a flat row, and the tree's drop; ratios paired by round with sittir's processes on this runner.",
				'',
				'| corpus | visible nodes | parse ns/node | walk ns/node | drop ns/node | walk ÷ parse | walk ÷ whole read, object | walk ÷ whole read, arena | ts parse ÷ sittir parse, object | ts parse ÷ sittir parse, arena |',
				'|---|---|---|---|---|---|---|---|---|---|'
			);
			for (const e of walked) {
				const ts = e.treeSitter!;
				lines.push(
					`| ${e.corpus} | ${ts.visibleNodes} | ${['parseMs', 'walkMs', 'dropMs'].map((phase) => ts.nsPerNode[phase]!.toFixed(1)).join(' | ')} | ${(['walk / parse', 'walk / object whole read', 'walk / arena whole read', 'parse / object parse', 'parse / arena parse'] as const).map((key) => cell(ts[key]!)).join(' | ')} |`
				);
			}
		}
		const read = entries.filter((e) => e.deepRead);
		if (read.length) {
			lines.push(
				'',
				"The arena whole read's native call alone (deep-read): per file the addon's parseRecords, which parses and reads the tree whole and keeps no tree, and the release of each chunk's engine; read bytes are the bytes the engine's arena holds (arenaMemory), the source's copy among them. Ratios paired by round on this runner.",
				'',
				'| corpus | visible nodes | whole read ns/node | release ns/node | read bytes / node | whole read ÷ ts parse | whole read ÷ arena whole read | peak RSS MB |',
				'|---|---|---|---|---|---|---|---|'
			);
			for (const e of read) {
				const dr = e.deepRead!;
				lines.push(
					`| ${e.corpus} | ${dr.visibleNodes} | ${['wholeReadMs', 'releaseMs'].map((phase) => dr.nsPerNode[phase]!.toFixed(1)).join(' | ')} | ${dr.readBytesPerNode.toFixed(1)} | ${(['whole read / ts parse', 'whole read / arena whole read'] as const).map((key) => (key in dr ? cell(dr[key]!) : '–')).join(' | ')} | ${dr.peakRssMB.toFixed(0)} |`
				);
			}
		}
		lines.push('');
	}
	const memory = Object.values(summary.treeSitterMemory).sort((a, b) => (a.corpus < b.corpus ? -1 : 1));
	if (memory.length) {
		lines.push(
			'### tree-sitter tree memory (any CPU)',
			'',
			"Bytes tree-sitter asked for that a parsed tree holds until its drop (a counting allocator through set_allocator; the parser's own buffers and the allocator's overhead excluded), against one flat row per visible node.",
			'',
			'| corpus | visible nodes | tree MB | bytes / visible node | allocations held | allocations / visible node | flat rows MB | row bytes | tree ÷ flat | largest tree MB | largest parse peak MB |',
			'|---|---|---|---|---|---|---|---|---|---|---|'
		);
		for (const m of memory) {
			const flat = m.visibleNodes * m.rowBytes;
			lines.push(
				`| ${m.corpus} | ${m.visibleNodes} | ${(m.treeBytes / 1e6).toFixed(1)} | ${(m.treeBytes / m.visibleNodes).toFixed(1)} | ${m.treeAllocations} | ${(m.treeAllocations / m.visibleNodes).toFixed(2)} | ${(flat / 1e6).toFixed(1)} | ${m.rowBytes} | ${(m.treeBytes / flat).toFixed(2)} | ${(m.largestTreeBytes / 1e6).toFixed(1)} | ${(m.largestParsePeakBytes / 1e6).toFixed(1)} |`
			);
		}
		lines.push('');
	}
	return lines.join('\n') + '\n';
}

export function summarizeReference(out: string, dirs: readonly string[]): number {
	const summary = referenceSummary(dirs.map((dir) => resolve(dir)));
	const markdown = referenceMarkdown(summary, dirs.length);
	writeFileSync(out, markdown);
	writeFileSync(join(dirname(out), 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
	if (process.env['GITHUB_STEP_SUMMARY']) appendFileSync(process.env['GITHUB_STEP_SUMMARY'], markdown);
	process.stdout.write(markdown);
	return summary.mismatches.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const [out, ...dirs] = process.argv.slice(2);
	process.exitCode = summarizeReference(resolve(out!), dirs);
}
