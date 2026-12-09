import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Parser, Language } from 'web-tree-sitter';
await Parser.init();
const [corpusDir, outFile, expect, keywordSpec, oracleWasm, ...candidateWasms] = process.argv.slice(2);
if (expect !== 'accept' && expect !== 'refuse') throw new Error(`expect is 'accept' or 'refuse', got ${expect}`);
const keywordsOf = (spec: string): string[] => {
	const [path, selector] = spec.split('#');
	const grammar = JSON.parse(readFileSync(path!, 'utf8'));
	const rule = selector!.split('.').reduce((at: any, key) => at?.[key], grammar);
	const members: any[] = Array.isArray(rule) ? rule : rule?.type === 'CHOICE' ? rule.members : [];
	if (members.length === 0 || members.some((m) => m.type !== 'STRING')) throw new Error(`${spec} is not a list of keywords`);
	return members.map((m) => m.value);
};
const KEYWORDS = keywordsOf(keywordSpec!);
const load = async (path: string) => { const p = new Parser(); p.setLanguage(await Language.load(path)); return p; };
const oracle = await load(oracleWasm!);
const candidates = await Promise.all(candidateWasms.map(load));
const names = candidateWasms.map((w) => w.split('/').pop()!.replace('.wasm', ''));
const shape = (node: any): string => (node.isNamed ? `(${node.type}${node.namedChildren.map((c: any) => ' ' + shape(c)).join('')})` : '');
const entries: { file: string; name: string; input: string }[] = [];
for (const file of readdirSync(corpusDir!).filter((f) => f.endsWith('.txt'))) {
	const parts = readFileSync(join(corpusDir!, file), 'utf8').split(/^={3,}\s*$/m);
	for (let i = 1; i + 1 < parts.length; i += 2) {
		const body = parts[i + 1]!;
		const sep = body.search(/^-{3,}\s*$/m);
		entries.push({ file, name: parts[i]!.trim(), input: (sep < 0 ? body : body.slice(0, sep)).replace(/^\n/, '') });
	}
}
const identifiersOf = (node: any, out: any[] = []): any[] => {
	if ((node.type === 'identifier' || node.type === 'implicit_parameter') && node.isNamed) out.push(node);
	for (const c of node.children) identifiersOf(c, out);
	return out;
};
const holderOf = (n: any): string => {
	const p = n.parent;
	if (!p) return '-';
	for (let i = 0; i < p.childCount; i++) if (p.child(i)?.id === n.id) { const f = p.fieldNameForChild(i); return f ? `${p.type}.${f}` : p.type; }
	return p.type;
};
const readAs = (root: any, start: number, end: number): 'identifier' | 'keyword' => {
	for (let n = root.descendantForIndex(start, end); n && n.startIndex === start && n.endIndex === end; n = n.parent) if (n.isNamed && (n.type === 'identifier' || n.type === 'implicit_parameter')) return 'identifier';
	return 'keyword';
};
const lineAt = (source: string, index: number): string => source.slice(source.lastIndexOf('\n', index - 1) + 1, source.indexOf('\n', index) < 0 ? undefined : source.indexOf('\n', index)).trim();
type Rec = { count: number; kinds: Set<string>; example: string; line: string };
const flagged = names.map(() => new Map<string, Rec>());
const witnesses = names.map(() => [] as string[]);
const totals = { keywords: KEYWORDS.length, entries: entries.length, sites: 0, swaps: 0, oracleValid: 0, oracleAsIdentifier: 0 };
const flaggedSwaps = names.map(() => 0);
const passedSwaps = names.map(() => 0);
const asKeywordSwaps = names.map(() => 0);
const corpusErrors: string[][] = names.map(() => []);
const sameShapeEntries = names.map(() => 0);
for (const entry of entries) {
	const base = oracle.parse(entry.input)!;
	const baseShape = shape(base.rootNode);
	const baseline = candidates.map((c) => { const t = c.parse(entry.input)!; const r = { error: t.rootNode.hasError, same: !t.rootNode.hasError && shape(t.rootNode) === baseShape }; t.delete(); return r; });
	baseline.forEach((b, i) => { if (b.error) corpusErrors[i]!.push(`${entry.file} :: ${entry.name}`); if (b.same) sameShapeEntries[i]!++; });
	const sites = identifiersOf(base.rootNode).filter((n) => !n.text.startsWith('@')).map((n) => ({ start: n.startIndex, end: n.endIndex, holder: holderOf(n) }));
	base.delete();
	totals.sites += sites.length;
	for (const site of sites) {
		for (const keyword of KEYWORDS) {
			const source = entry.input.slice(0, site.start) + keyword + entry.input.slice(site.end);
			totals.swaps++;
			const o = oracle.parse(source)!;
			const ok = !o.rootNode.hasError;
			if (ok && readAs(o.rootNode, site.start, site.start + keyword.length) === 'identifier') totals.oracleAsIdentifier++;
			const refShape = ok && expect === 'accept' ? shape(o.rootNode) : null;
			o.delete();
			if (!ok) continue;
			totals.oracleValid++;
			candidates.forEach((c, i) => {
				if (baseline[i]!.error) return;
				const t = c.parse(source)!;
				const error = t.rootNode.hasError;
				const read = expect === 'refuse' && !error ? readAs(t.rootNode, site.start, site.start + keyword.length) : null;
				const bad = expect === 'refuse' ? (read === 'identifier' ? 'identifier' : null) : error ? 'error' : baseline[i]!.same && shape(t.rootNode) !== refShape ? 'shape' : null;
				t.delete();
				if (read === 'keyword') { asKeywordSwaps[i]!++; return; }
				if (!bad) {
					passedSwaps[i]!++;
					if (expect === 'refuse' && witnesses[i]!.length < 5) witnesses[i]!.push(`${site.holder} ${keyword}: ${lineAt(source, site.start)}`);
					return;
				}
				flaggedSwaps[i]!++;
				const key = `${site.holder} ${keyword}`;
				const rec = flagged[i]!.get(key) ?? { count: 0, kinds: new Set<string>(), example: `${entry.file} :: ${entry.name} @${site.start}`, line: lineAt(source, site.start) };
				rec.count++;
				rec.kinds.add(bad);
				flagged[i]!.set(key, rec);
			});
		}
	}
}
const report = {
	expect,
	totals,
	candidates: Object.fromEntries(names.map((n, i) => [n, {
		corpusErrors: corpusErrors[i],
		sameShapeEntries: sameShapeEntries[i],
		[expect === 'refuse' ? 'swapsRefused' : 'swapsPassing']: passedSwaps[i],
		[expect === 'refuse' ? 'swapsReadAsIdentifier' : 'swapsFailing']: flaggedSwaps[i],
		...(expect === 'refuse' ? { swapsReadAsKeyword: asKeywordSwaps[i] } : {}),
		...(expect === 'refuse' ? { refusedWitnesses: witnesses[i] } : {}),
		sites: Object.fromEntries([...flagged[i]!].sort((a, b) => b[1].count - a[1].count).map(([k, v]) => [k, { count: v.count, kinds: [...v.kinds], example: v.example, line: v.line }]))
	}]))
};
writeFileSync(outFile!, JSON.stringify(report, null, 1));
console.log(JSON.stringify(totals));
names.forEach((n, i) => console.log(`${n}: corpus entries with errors ${corpusErrors[i]!.length}; ${expect === 'refuse' ? `swaps refused ${passedSwaps[i]}, read as the keyword ${asKeywordSwaps[i]}, still read as identifier` : 'failing swaps'} ${flaggedSwaps[i]}, holder×keyword ${flagged[i]!.size}`));
