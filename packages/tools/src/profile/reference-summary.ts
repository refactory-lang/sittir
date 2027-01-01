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
const TIMED_PHASES = [
	['queryMs', 'query'],
	['textReadMs', 'text read'],
	['textRereadMs', 'text reread']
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

interface Fidelity {
	readonly fetched: number;
	readonly admitted: number;
	readonly refused: number;
	readonly fetchedBytes: number;
	readonly admittedBytes: number;
	readonly rendersDiffering: number;
}

interface ReferenceCorpus {
	readonly corpus: string;
	readonly grammar: string;
	readonly commit: string;
	readonly fidelity: Fidelity;
}

interface ReferenceRow {
	readonly cpu: string;
	readonly corpus: string;
	readonly grammar: string;
	readonly fidelity: Fidelity;
	readonly commit: string;
	readonly files: number;
	readonly bytes: number;
	readonly copies: number;
	readonly ms: Readonly<Record<string, number>>;
	readonly mbps: Readonly<Record<string, number>>;
	readonly ratios: Readonly<Record<string, PairedRatio>>;
	readonly peakRssMB: Readonly<Record<string, number>>;
	readonly oxlintStartupMs?: number;
	readonly oxlintReportedMs?: number;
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
	readonly semmetree: readonly string[];
	readonly versions: Readonly<Record<string, string | undefined>>;
	readonly copies: number;
	readonly mismatches: readonly string[];
	readonly corpora: readonly ReferenceCorpus[];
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

interface AdmittedManifest {
	readonly name: string;
	readonly grammar: string;
	readonly commit: string;
	readonly files: readonly { readonly bytes: number }[];
	readonly refused: readonly { readonly bytes: number }[];
}

const bytesOf = (files: readonly { readonly bytes: number }[]): number => files.reduce((total, file) => total + file.bytes, 0);

function admittedCorpora(dirs: readonly string[]): Map<string, ReferenceCorpus> {
	const corpora = new Map<string, ReferenceCorpus>();
	for (const dir of dirs)
		for (const name of readdirSync(join(dir, 'runs')).filter((file) => file.endsWith('.admitted.json'))) {
			const manifest = readJson<AdmittedManifest>(join(dir, 'runs', name));
			const admittedBytes = bytesOf(manifest.files);
			const corpus: ReferenceCorpus = {
				corpus: manifest.name,
				grammar: manifest.grammar,
				commit: manifest.commit,
				fidelity: {
					fetched: manifest.files.length + manifest.refused.length,
					admitted: manifest.files.length,
					refused: manifest.refused.length,
					fetchedBytes: admittedBytes + bytesOf(manifest.refused),
					admittedBytes,
					rendersDiffering: 0
				}
			};
			const kept = corpora.get(manifest.name);
			if (kept && !isDeepStrictEqual(kept, corpus)) throw new Error(`${manifest.name}: admission differs between copies`);
			corpora.set(manifest.name, corpus);
		}
	return corpora;
}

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
	const corpora = admittedCorpora(dirs);
	const differing = new Map<string, number>();
	const copiesByCorpus = new Map<string, Set<number>>();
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
			copiesByCorpus.set(result.corpus, (copiesByCorpus.get(result.corpus) ?? new Set()).add(copy));
			const processes = row.processes.get(tool) ?? new Map<string, ReferenceResult>();
			row.processes.set(tool, processes.set(`${copy}:${receipt.round}`, result));
			const family = `${result.corpus}\u0000${(STORAGES as readonly string[]).includes(tool) ? 'semmetree' : tool}`;
			signatures.set(family, [...(signatures.get(family) ?? []), { copy, round: receipt.round, tool, signature: result.signature }]);
			versions[tool] = result.version ?? result.buildProfile;
			versions['node'] = result.node;
			if (result.rendersDifferingFromSource) differing.set(result.corpus, Math.max(differing.get(result.corpus) ?? 0, result.rendersDifferingFromSource));
		}
	});
	for (const [family, runs] of signatures) {
		const corpus = family.slice(0, family.indexOf('\u0000'));
		const first = runs[0]!;
		for (const { copy, round, tool, signature } of runs)
			if (!isDeepStrictEqual(signature, first.signature)) mismatches.push(`${corpus} ${tool} copy ${copy} round ${round}: output differs from copy ${first.copy} round ${first.round}`);
	}
	for (const [name, rendersDiffering] of differing) {
		const corpus = corpora.get(name)!;
		corpora.set(name, { ...corpus, fidelity: { ...corpus.fidelity, rendersDiffering } });
	}
	const summary: ReferenceRow[] = [];
	for (const [key, row] of [...rows].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
		const [cpu, corpus] = key.split('\u0000') as [string, string];
		const admitted = corpora.get(corpus);
		if (!admitted) throw new Error(`${corpus}: no admitted manifest in any copy`);
		const of = (tool: string): Map<string, ReferenceResult> => row.processes.get(tool) ?? new Map();
		const tools = TOOLS.filter((tool) => row.processes.has(tool));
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
		for (const storage of STORAGES) {
			for (const [phase] of PHASES) {
				ms[`${storage} ${phase}`] = column(storage, phase);
				rates[`${storage} ${phase}`] = mbps(ms[`${storage} ${phase}`]!);
				for (const tool of tools) ratios[`${storage} ${phase} / ${tool}`] = paired(storage, phase, tool);
			}
			for (const [phase] of TIMED_PHASES) ms[`${storage} ${phase}`] = column(storage, phase);
			ms[`${storage} treeReleaseMs`] = column(storage, 'treeReleaseMs');
		}
		for (const tool of tools) {
			ms[tool] = column(tool);
			rates[tool] = mbps(ms[tool]);
		}
		const lint = [...of('oxlint').values()];
		const peakRssMB = Object.fromEntries(
			[...STORAGES, ...tools].map((tool) => [tool, median([...of(tool).values()].map((result) => (tool === 'oxlint' ? medianOf(result, 'peakRssMB') : result.peakRssMB!)))])
		);
		const entry: { -readonly [K in keyof ReferenceRow]: ReferenceRow[K] } = {
			cpu,
			corpus,
			grammar: admitted.grammar,
			fidelity: admitted.fidelity,
			commit: row.commit,
			files: row.files,
			bytes: row.bytes,
			copies: row.copies.size,
			ms,
			mbps: rates,
			ratios,
			peakRssMB,
			...(lint.length && {
				oxlintStartupMs: median(lint.map((result) => medianOf(result, 'startupMs'))),
				oxlintReportedMs: median(lint.map((result) => medianOf(result, 'reportedMs')))
			})
		};
		const walks = [...of('walk').values()];
		if (walks.length) {
			const nodes = walks[0]!.visibleNodes!;
			entry.treeSitter = {
				visibleNodes: nodes,
				nsPerNode: Object.fromEntries(['parseMs', 'walkMs', 'dropMs'].map((phase) => [phase, (column('walk', phase) * 1e6) / nodes])),
				'walk / parse': paired('walk', 'walkMs', 'walk', 'parseMs'),
				...Object.fromEntries(
					STORAGES.flatMap((storage) => [
						[`walk / ${storage} whole read`, paired('walk', 'walkMs', storage, 'wholeReadMs')],
						[`parse / ${storage} parse`, paired('walk', 'parseMs', storage, 'parseMs')]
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
				...(entry.treeSitter && { 'whole read / walk parse': paired('deep-read', 'wholeReadMs', 'walk', 'parseMs') })
			};
			if (entry.treeSitter && entry.treeSitter.visibleNodes !== nodes) mismatches.push(`${corpus}: deep-read counts ${nodes} visible nodes, walk ${entry.treeSitter.visibleNodes}`);
		}
		summary.push(entry);
	}
	const treeSitterMemory: Record<string, TreeMemory> = {};
	for (const dir of dirs)
		for (const name of readdirSync(join(dir, 'runs'))
			.filter((file) => file.endsWith('-walk-memory.json'))
			.sort()) {
			const measured = readJson<TreeMemory>(join(dir, 'runs', name));
			const kept = (treeSitterMemory[measured.corpus] ??= measured);
			if (kept.treeBytes !== measured.treeBytes || kept.treeAllocations !== measured.treeAllocations || kept.visibleNodes !== measured.visibleNodes)
				mismatches.push(`${measured.corpus} tree-sitter memory differs between copies`);
		}
	const semmetree = [...new Set(dirs.filter((dir) => existsSync(join(dir, 'refs.json'))).map((dir) => readJson<{ feature: string }>(join(dir, 'refs.json')).feature))].sort();
	const copies = Math.max(0, ...[...copiesByCorpus.values()].map((seen) => seen.size));
	return { semmetree, versions, copies, mismatches, corpora: [...corpora.values()].sort((a, b) => (a.grammar < b.grammar ? -1 : 1)), rows: summary, treeSitterMemory };
}

const cell = ({ ratio, range }: PairedRatio): string => `${ratio.toFixed(2)} [${range.low.toFixed(2)}, ${range.high.toFixed(2)}]`;

const table = (headers: readonly string[], rows: readonly (readonly string[])[]): string[] => [
	`| ${headers.join(' | ')} |`,
	`|${headers.map(() => '---').join('|')}|`,
	...rows.map((row) => `| ${row.join(' | ')} |`)
];

const share = (part: number, whole: number): string => `${whole ? Math.round((part / whole) * 100) : 0}%`;

function fidelityLine({ corpus, commit, fidelity }: ReferenceCorpus): string {
	const { fetched, admitted, fetchedBytes, admittedBytes, rendersDiffering } = fidelity;
	return `- ${corpus} \`${commit.slice(0, 12)}\`: ${admitted} of ${fetched} files admitted (${share(admitted, fetched)}), ${(admittedBytes / 1e6).toFixed(2)} of ${(fetchedBytes / 1e6).toFixed(2)} MB (${share(admittedBytes, fetchedBytes)}); ${rendersDiffering} admitted files render differently from their source.`;
}

function timeTables(entries: readonly ReferenceRow[]): string[] {
	const tools = TOOLS.filter((tool) => entries.some((e) => tool in e.mbps));
	const present = [...STORAGES, ...tools];
	const lines = table(
		['corpus', 'phase', 'object MB/s', 'arena MB/s', ...tools.flatMap((tool) => STORAGES.map((storage) => `${storage} ÷ ${tool}`))],
		entries.flatMap((e) =>
			PHASES.map(([phase, name]) => [
				e.corpus,
				name,
				...STORAGES.map((storage) => e.mbps[`${storage} ${phase}`]!.toFixed(1)),
				...tools.flatMap((tool) => STORAGES.map((storage) => cell(e.ratios[`${storage} ${phase} / ${tool}`]!)))
			])
		)
	);
	lines.push(
		'',
		...table(
			['corpus', 'phase', 'object ms', 'arena ms'],
			entries.flatMap((e) => TIMED_PHASES.map(([phase, name]) => [e.corpus, name, ...STORAGES.map((storage) => e.ms[`${storage} ${phase}`]!.toFixed(1))]))
		),
		'',
		...table(
			[
				'corpus',
				'commit',
				'files',
				'MB',
				'copies',
				...tools.map((tool) => `${tool} MB/s`),
				...(tools.includes('oxlint') ? ['oxlint startup ms', 'oxlint own ms'] : []),
				'tree release ms: object / arena',
				`peak RSS MB: ${present.join(' / ')}`
			],
			entries.map((e) => [
				e.corpus,
				`\`${e.commit.slice(0, 12)}\``,
				String(e.files),
				(e.bytes / 1e6).toFixed(2),
				String(e.copies),
				...tools.map((tool) => e.mbps[tool]!.toFixed(1)),
				...(tools.includes('oxlint') ? [e.oxlintStartupMs!.toFixed(0), e.oxlintReportedMs!.toFixed(0)] : []),
				STORAGES.map((storage) => e.ms[`${storage} treeReleaseMs`]!.toFixed(1)).join(' / '),
				present.map((tool) => e.peakRssMB[tool]!.toFixed(0)).join(' / ')
			])
		)
	);
	return lines;
}

function walkTable(entries: readonly ReferenceRow[]): string[] {
	const walked = entries.filter((e) => e.treeSitter);
	if (!walked.length) return [];
	const ratios = ['walk / parse', 'walk / object whole read', 'walk / arena whole read', 'parse / object parse', 'parse / arena parse'] as const;
	return [
		'',
		"tree-sitter alone (walk): its parse, one TreeCursor walk copying every visible node into a flat row, and the tree's drop; ratios paired by round with semmetree's processes on this runner.",
		'',
		...table(
			['corpus', 'visible nodes', 'parse ns/node', 'walk ns/node', 'drop ns/node', 'walk ÷ parse', 'walk ÷ whole read, object', 'walk ÷ whole read, arena', 'walk parse ÷ semmetree parse, object', 'walk parse ÷ semmetree parse, arena'],
			walked.map((e) => {
				const walk = e.treeSitter!;
				return [e.corpus, String(walk.visibleNodes), ...['parseMs', 'walkMs', 'dropMs'].map((phase) => walk.nsPerNode[phase]!.toFixed(1)), ...ratios.map((key) => cell(walk[key]!))];
			})
		)
	];
}

function deepReadTable(entries: readonly ReferenceRow[]): string[] {
	const read = entries.filter((e) => e.deepRead);
	if (!read.length) return [];
	return [
		'',
		"The arena whole read's native call alone (deep-read): per file the addon's parseRecords, which parses and reads the tree whole and keeps no tree, and the release of each chunk's engine; read bytes are the bytes the engine's arena holds (arenaMemory), the source's copy among them. Ratios paired by round on this runner.",
		'',
		...table(
			['corpus', 'visible nodes', 'whole read ns/node', 'release ns/node', 'read bytes / node', 'whole read ÷ walk parse', 'whole read ÷ arena whole read', 'peak RSS MB'],
			read.map((e) => {
				const dr = e.deepRead!;
				return [
					e.corpus,
					String(dr.visibleNodes),
					...['wholeReadMs', 'releaseMs'].map((phase) => dr.nsPerNode[phase]!.toFixed(1)),
					dr.readBytesPerNode.toFixed(1),
					...(['whole read / walk parse', 'whole read / arena whole read'] as const).map((key) => (key in dr ? cell(dr[key]!) : '–')),
					dr.peakRssMB.toFixed(0)
				];
			})
		)
	];
}

function memoryTable(memory: readonly TreeMemory[]): string[] {
	if (!memory.length) return [];
	return [
		'',
		"tree-sitter tree memory (any CPU): bytes tree-sitter asked for that a parsed tree holds until its drop (a counting allocator through set_allocator; the parser's own buffers and the allocator's overhead excluded), against one flat row per visible node.",
		'',
		...table(
			['corpus', 'visible nodes', 'tree MB', 'bytes / visible node', 'allocations held', 'allocations / visible node', 'flat rows MB', 'row bytes', 'tree ÷ flat', 'largest tree MB', 'largest parse peak MB'],
			memory.map((m) => {
				const flat = m.visibleNodes * m.rowBytes;
				return [
					m.corpus,
					String(m.visibleNodes),
					(m.treeBytes / 1e6).toFixed(1),
					(m.treeBytes / m.visibleNodes).toFixed(1),
					String(m.treeAllocations),
					(m.treeAllocations / m.visibleNodes).toFixed(2),
					(flat / 1e6).toFixed(1),
					String(m.rowBytes),
					(m.treeBytes / flat).toFixed(2),
					(m.largestTreeBytes / 1e6).toFixed(1),
					(m.largestParsePeakBytes / 1e6).toFixed(1)
				];
			})
		)
	];
}

export function referenceMarkdown(summary: ReferenceSummary): string {
	const { versions, copies, mismatches } = summary;
	const builds = [...new Set(STORAGES.flatMap((storage) => versions[storage] ?? []))].sort().join(', ');
	const tools = [
		...(builds ? [`${builds} build`] : []),
		...TOOLS.flatMap((tool) => (tool in versions ? [`${tool} ${versions[tool]}`] : [])),
		...('node' in versions ? [`node ${versions['node']}`] : []),
		...('walk' in versions ? [`tree-sitter ${versions['walk']}`] : [])
	];
	const lines = [
		'# Corpus reference: semmetree on one project corpus a grammar',
		'',
		`${[
			`semmetree ${summary.semmetree.map((commit) => `\`${commit.slice(0, 12)}\``).join(', ') || '(commit not recorded)'}`,
			...(tools.length ? [tools.join(', ')] : []),
			...(copies ? [`${copies} cop${copies === 1 ? 'y' : 'ies'}`] : [])
		].join('; ')}.`,
		"MB/s is admitted source bytes (10^6) over the median process time. A ratio is semmetree's time over the tool's on the same bytes (×N: semmetree takes N times as long), the median over rounds with a bootstrap 95% range. semmetree's edit is a same-value edit of each root's settable members; whole read is a parse with depth: Infinity; text reread is ten reads after the first.",
		...('oxfmt' in versions ? ['oxfmt is format() in process, one awaited call per file; oxlint is its command at --threads=1, net of the median startup of the same command over an empty file.'] : []),
		`Output differences: ${mismatches.length ? mismatches.join('; ') : 'none'}.`,
		''
	];
	for (const grammar of new Set(summary.corpora.map((corpus) => corpus.grammar))) {
		const corpora = summary.corpora.filter((corpus) => corpus.grammar === grammar);
		const rows = summary.rows.filter((row) => row.grammar === grammar);
		lines.push(`## ${grammar}`, '', ...corpora.map(fidelityLine));
		for (const cpu of [...new Set(rows.map((row) => row.cpu))].sort()) {
			const entries = rows.filter((row) => row.cpu === cpu);
			lines.push('', `### ${cpu}`, '', ...timeTables(entries), ...walkTable(entries), ...deepReadTable(entries));
		}
		lines.push(...memoryTable(corpora.flatMap(({ corpus }) => summary.treeSitterMemory[corpus] ?? [])), '');
	}
	return lines.join('\n') + '\n';
}

export function summarizeReference(out: string, dirs: readonly string[]): number {
	const summary = referenceSummary(dirs.map((dir) => resolve(dir)));
	const markdown = referenceMarkdown(summary);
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
