import { includesNonEmpty, patternDfa, patternsMeet } from '../compiler/model/pattern-automaton.ts';
import { closingParen, groupForm, pieceAt, pieces } from './pattern-pieces.ts';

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
		if (inner !== undefined && outer !== undefined && !inner.states[0]!.accepting && includesNonEmpty(inner, outer)) kept.splice(i, 1);
	}
	return kept;
}

function runWithSeparator(terms: readonly Term[], loop: '+' | '*'): string | undefined {
	if (terms.length !== 2) return undefined;
	const [first, second] = terms as [Term, Term];
	const trailing = first.quantifier === '+' && second.quantifier === '?';
	const leading = first.quantifier === '?' && second.quantifier === '+';
	if (!trailing && !leading) return undefined;
	const run = trailing ? first : second;
	const separator = trailing ? second : first;
	if (!run.single || !separator.single || !disjoint(run.atom, separator.atom)) return undefined;
	if (leading) return `(?:${separator.atom}?${run.atom})${loop}`;
	const body = `${run.atom}(?:${separator.atom}?${run.atom})*${separator.atom}?`;
	return loop === '+' ? body : `(?:${body})?`;
}

function mergedQuantifier(inner: Quantifier, loop: '+' | '*'): '+' | '*' {
	return inner === '+' && loop === '+' ? '+' : '*';
}

function rewriteArms(arms: readonly string[], loop: '+' | '*'): string | undefined {
	const kept = withoutCovered(arms);
	const terms = kept.map(termsOf);
	if (terms.some((arm) => arm?.length !== 1 || !arm[0]!.single || (arm[0]!.quantifier !== '' && arm[0]!.quantifier !== '+'))) return undefined;
	if (kept.length === arms.length && !terms.some((arm) => arm![0]!.quantifier === '+')) return undefined;
	const atoms = terms.map((arm) => arm![0]!.atom);
	if (atoms.some((atom, i) => atoms.slice(i + 1).some((other) => !disjoint(atom, other)))) return undefined;
	return atoms.length === 1 ? `${atoms[0]}${loop}` : `(?:${atoms.join('|')})${loop}`;
}

function capturesIn(source: string): boolean {
	return [...pieces(source)].some((piece) => piece.kind === 'open' && piece.group !== 'plain');
}

function rewrittenLoop(body: string, loop: '+' | '*'): string | undefined {
	if (/\\[0-9k]/.test(body) || capturesIn(body)) return undefined;
	const core = peeled(body);
	const arms = armsOf(core);
	if (arms.length > 1) return rewriteArms(arms, loop);
	const terms = termsOf(core);
	if (terms === undefined) return undefined;
	if (terms.length === 1 && (terms[0]!.quantifier === '+' || terms[0]!.quantifier === '*')) {
		return `${terms[0]!.atom}${mergedQuantifier(terms[0]!.quantifier, loop)}`;
	}
	return runWithSeparator(terms, loop);
}

function sameLanguage(a: string, b: string): boolean {
	const left = patternDfa(a);
	const right = patternDfa(b);
	return (
		left !== undefined && right !== undefined && left.states[0]!.accepting === right.states[0]!.accepting && includesNonEmpty(left, right) && includesNonEmpty(right, left)
	);
}

export function unboundedLoop(body: string, loop: '+' | '*'): string {
	const written = `(?:${body})${loop}`;
	const rewritten = rewrittenLoop(body, loop);
	return rewritten !== undefined && sameLanguage(written, rewritten) ? rewritten : written;
}
