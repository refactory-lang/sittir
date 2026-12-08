import { includesNonEmpty, patternDfa, patternsMeet } from '../compiler/model/pattern-automaton.ts';
import { closingParen, groupForm, pieceAt } from './pattern-pieces.ts';

type Quantifier = '' | '+' | '*' | '?';

interface Term {
	readonly atom: string;
	readonly single: boolean;
	readonly quantifier: Quantifier;
}

function peeled(source: string): string {
	let form = groupForm(source);
	while (form.startsWith('(?:') && closingParen(form, 3) === form.length - 1) form = groupForm(form.slice(3, -1));
	return form;
}

function termsOf(source: string): Term[] | undefined {
	const terms: Term[] = [];
	for (let at = 0; at < source.length; ) {
		const piece = pieceAt(source, at);
		let end = at + piece.text.length;
		let atom = piece.text;
		let single = piece.kind !== 'open';
		if (piece.kind === 'char' && '|)*+?{}^$'.includes(piece.text)) return undefined;
		if (piece.kind === 'open') {
			if (piece.group !== 'plain') return undefined;
			end = closingParen(source, end) + 1;
			if (end === 0) return undefined;
			atom = source.slice(at, end);
			const inner = termsOf(atom.slice(3, -1));
			if (inner?.length === 1 && inner[0]!.single && inner[0]!.quantifier === '') {
				atom = inner[0]!.atom;
				single = true;
			}
		}
		const mark = source[end];
		const quantifier: Quantifier = mark === '+' || mark === '*' || mark === '?' ? mark : '';
		if (quantifier !== '') end += 1;
		if (source[end] === '?' || source[end] === '{') return undefined;
		terms.push({ atom, single, quantifier });
		at = end;
	}
	return terms;
}

function armsOf(source: string): string[] {
	const arms: string[] = [];
	let depth = 0;
	let from = 0;
	for (let at = 0; at < source.length; ) {
		const piece = pieceAt(source, at);
		if (piece.kind === 'open') depth += 1;
		else if (piece.kind === 'char' && piece.text === ')') depth -= 1;
		else if (piece.kind === 'char' && piece.text === '|' && depth === 0) {
			arms.push(source.slice(from, at));
			from = at + 1;
		}
		at += piece.text.length;
	}
	arms.push(source.slice(from));
	return arms;
}

function disjoint(a: string, b: string): boolean {
	const left = patternDfa(a);
	const right = patternDfa(b);
	return left !== undefined && right !== undefined && !patternsMeet(left, right);
}

function withoutCovered(arms: readonly string[]): string[] {
	const kept = [...arms];
	for (let i = kept.length - 1; i >= 0 && kept.length > 1; i--) {
		const inner = patternDfa(kept[i]!);
		const outer = patternDfa(`(?:${kept.filter((_, at) => at !== i).join('|')})*`);
		if (inner !== undefined && outer !== undefined && includesNonEmpty(inner, outer)) kept.splice(i, 1);
	}
	return kept;
}

function runWithSeparator(terms: readonly Term[], loop: '+' | '*'): string | undefined {
	const [run, separator] = terms;
	if (terms.length !== 2 || run!.quantifier !== '+' || separator!.quantifier !== '?') return undefined;
	if (!run!.single || !separator!.single || !disjoint(run!.atom, separator!.atom)) return undefined;
	const body = `${run!.atom}(?:${separator!.atom}?${run!.atom})*${separator!.atom}?`;
	return loop === '+' ? body : `(?:${body})?`;
}

function mergedQuantifier(inner: Quantifier, loop: '+' | '*'): '+' | '*' {
	return inner === '+' && loop === '+' ? '+' : '*';
}

function armsWithoutRuns(arms: readonly string[]): string | undefined {
	const terms = arms.map(termsOf);
	if (terms.some((arm) => arm?.length !== 1 || (arm[0]!.quantifier !== '' && arm[0]!.quantifier !== '+'))) return undefined;
	if (!terms.some((arm) => arm![0]!.quantifier === '+')) return undefined;
	return terms.map((arm) => arm![0]!.atom).join('|');
}

export function unboundedLoop(body: string, loop: '+' | '*'): string {
	const core = peeled(body);
	const arms = withoutCovered(armsOf(core));
	if (arms.length === 1 && arms.length !== armsOf(core).length) return unboundedLoop(arms[0]!, loop);
	if (arms.length > 1) {
		const flat = armsWithoutRuns(arms);
		return flat === undefined ? `(?:${body})${loop}` : `(?:${flat})${loop}`;
	}
	const terms = termsOf(core);
	if (terms === undefined) return `(?:${body})${loop}`;
	if (terms.length === 1 && (terms[0]!.quantifier === '+' || terms[0]!.quantifier === '*')) {
		return `${terms[0]!.atom}${mergedQuantifier(terms[0]!.quantifier, loop)}`;
	}
	return runWithSeparator(terms, loop) ?? `(?:${body})${loop}`;
}
