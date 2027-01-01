import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { grammarPackageDir, semmetreeDirOf } from '@semmetree/codegen/grammars';

type Json = { readonly type: string; readonly name?: string; readonly value?: unknown; readonly content?: Json; readonly members?: readonly Json[]; readonly named?: boolean };
type Precedence = number | string | undefined;
type Associativity = 'left' | 'right' | undefined;

interface GrammarJson {
	readonly rules: Readonly<Record<string, Json>>;
	readonly precedences?: readonly (readonly Json[])[];
}

interface Step {
	readonly symbols?: readonly string[];
	readonly text?: string;
	readonly immediate?: boolean;
	precedence: Precedence;
	associativity: Associativity;
}

export interface Operator {
	readonly kind: string;
	readonly label: string;
	readonly middle: readonly string[];
	readonly left: ReadonlySet<string> | undefined;
	readonly right: ReadonlySet<string> | undefined;
	readonly shift: Precedence;
	readonly reduce: Precedence;
	readonly associativity: Associativity;
}

export interface Operators {
	readonly all: readonly Operator[];
	readonly compare: (left: Operator, right: Operator) => number | undefined;
}

export type Prediction = { readonly spans: readonly string[]; readonly unordered: readonly (readonly [Operator, Operator])[] } | { readonly undecided: readonly [Operator, Operator] } | { readonly refused: true };

export interface Frame {
	readonly expression: string;
	readonly before: string;
	readonly after: string;
}

export const FRAMES: Readonly<Record<string, Frame>> = {
	csharp: { expression: 'expression', before: 'class C { async void M() { var q = ', after: '; } }' },
	go: { expression: '_expression', before: 'package p\nvar q = ', after: '\n' },
	java: { expression: 'expression', before: 'class C { Object q = ', after: '; }' },
	python: { expression: 'expression', before: 'q = ', after: '\n' },
	rust: { expression: '_expression', before: 'fn f() { let q = ', after: '; }' },
	typescript: { expression: 'expression', before: 'async function* f() { const q = ', after: '; }' }
};

export const ATOM = 'identifier';
export const NAMES: ReadonlySet<string> = new Set([ATOM, 'type_identifier', '_identifier']);

const MAX_PRODUCTIONS = 4096;

function withOneOperand(arms: readonly Step[][], isOperand: (symbol: string) => boolean): Step[][] {
	const others: Step[][] = [];
	const operands: Step[] = [];
	for (const arm of arms) {
		const [step] = arm;
		if (arm.length !== 1 || !step!.symbols?.every(isOperand)) {
			others.push(arm);
			continue;
		}
		const same = operands.findIndex(({ precedence, associativity }) => precedence === step!.precedence && associativity === step!.associativity);
		if (same === -1) operands.push(step!);
		else operands[same] = { ...step!, symbols: [...operands[same]!.symbols!, ...step!.symbols!] };
	}
	return [...operands.map((step) => [step]), ...others];
}

function productionsOf(rule: Json, isInlined: (name: string) => Json | undefined, isOperand: (symbol: string) => boolean): Step[][] {
	const expand = (node: Json, precedence: Precedence, associativity: Associativity, atEnd: boolean): Step[][] | undefined => {
		switch (node.type) {
			case 'BLANK':
				return [[]];
			case 'STRING':
				return [[{ text: node.value as string, precedence, associativity }]];
			case 'IMMEDIATE_TOKEN':
			case 'TOKEN': {
				const inner = node.content!;
				return inner.type === 'STRING' ? [[{ text: inner.value as string, immediate: node.type === 'IMMEDIATE_TOKEN', precedence, associativity }]] : undefined;
			}
			case 'SYMBOL': {
				const body = isInlined(node.name!);
				return body === undefined ? [[{ symbols: [node.name!], precedence, associativity }]] : expand(body, precedence, associativity, atEnd);
			}
			case 'FIELD':
			case 'ALIAS':
			case 'RESERVED':
			case 'PREC_DYNAMIC':
				return expand(node.content!, precedence, associativity, atEnd);
			case 'PREC':
			case 'PREC_LEFT':
			case 'PREC_RIGHT': {
				const own = node.type === 'PREC' ? associativity : node.type === 'PREC_LEFT' ? 'left' : 'right';
				const inner = expand(node.content!, node.value as Precedence, own, atEnd);
				if (inner === undefined || atEnd) return inner;
				for (const steps of inner) {
					const last = steps.at(-1);
					if (last !== undefined) Object.assign(last, { precedence, associativity });
				}
				return inner;
			}
			case 'CHOICE': {
				const arms = node.members!.flatMap((member) => expand(member, precedence, associativity, atEnd) ?? []);
				return arms.length === 0 ? undefined : withOneOperand(arms, isOperand);
			}
			case 'SEQ': {
				let rows: Step[][] = [[]];
				for (const [index, member] of node.members!.entries()) {
					const next: Step[][] = [];
					for (const row of rows) {
						const tails = expand(member, precedence, associativity, atEnd && index === node.members!.length - 1);
						if (tails === undefined) return undefined;
						for (const tail of tails) next.push([...row, ...tail].map((step) => ({ ...step })));
					}
					if (next.length > MAX_PRODUCTIONS) return undefined;
					rows = next;
				}
				return rows;
			}
			default:
				return undefined;
		}
	};
	return expand(rule, undefined, undefined, true) ?? [];
}

function grammarJsonOf(grammar: string): GrammarJson {
	return JSON.parse(readFileSync(join(semmetreeDirOf({ dir: grammarPackageDir(grammar) }), 'src', 'grammar.json'), 'utf8')) as GrammarJson;
}

export function rulesOf(grammar: string): ReadonlySet<string> {
	return new Set(Object.keys(grammarJsonOf(grammar).rules));
}

export function overriddenPrecedences(grammar: string): readonly string[] {
	const found: string[] = [];
	const visit = (rule: string, node: Json): void => {
		const inner = node.content;
		if (inner !== undefined && node.type.startsWith('PREC') && inner.type.startsWith('PREC') && (node.type === 'PREC_DYNAMIC') === (inner.type === 'PREC_DYNAMIC') && node.value !== inner.value) found.push(`${rule}: ${String(inner.value)} inside ${String(node.value)}`);
		if (inner !== undefined) visit(rule, inner);
		node.members?.forEach((member) => visit(rule, member));
	};
	for (const [rule, body] of Object.entries(grammarJsonOf(grammar).rules)) visit(rule, body);
	return found;
}

export function operatorsOf(grammar: string, expression: string, name: ReadonlySet<string>): Operators {
	const { rules, precedences = [] } = grammarJsonOf(grammar);

	const closures = new Map<string, ReadonlySet<string>>();
	const closureOf = (symbol: string): ReadonlySet<string> => {
		const known = closures.get(symbol);
		if (known !== undefined) return known;
		const found = new Set<string>([symbol]);
		closures.set(symbol, found);
		const visit = (node: Json | undefined): void => {
			if (node === undefined) return;
			if (node.type === 'SYMBOL') for (const each of closureOf(node.name!)) found.add(each);
			else if (node.type === 'CHOICE') node.members!.forEach(visit);
			else if (node.type === 'FIELD' || node.type === 'ALIAS' || node.type === 'RESERVED' || node.type.startsWith('PREC')) visit(node.content);
		};
		visit(rules[symbol]);
		return found;
	};

	const expressions = closureOf(expression);
	const isExpression = (symbol: string): boolean => [...closureOf(symbol)].some((each) => expressions.has(each));
	const inlined = (symbol: string): Json | undefined => {
		const body = rules[symbol];
		if (body === undefined || !symbol.startsWith('_') || expressions.has(symbol)) return undefined;
		const literalOnly = (node: Json): boolean =>
			node.type === 'STRING' || (node.type === 'CHOICE' && node.members!.every(literalOnly)) || ((node.type === 'FIELD' || node.type.startsWith('PREC')) && literalOnly(node.content!));
		return literalOnly(body) ? body : undefined;
	};

	const closureOfAny = (symbols: readonly string[]): ReadonlySet<string> => new Set(symbols.flatMap((symbol) => [...closureOf(symbol)]));
	const acceptsName = (symbol: string): boolean => [...closureOf(symbol)].some((each) => name.has(each));
	const wrapperOf = (symbols: readonly string[], open: ReadonlySet<string> = new Set()): Pick<Step, 'precedence' | 'associativity'> | undefined => {
		for (const symbol of symbols) {
			const body = rules[symbol];
			if (body === undefined || expressions.has(symbol) || open.has(symbol)) continue;
			const units = productionsOf(body, () => undefined, isExpression).filter((steps) => steps.length === 1 && steps[0]!.symbols !== undefined);
			const wrapping = units.find(([step]) => step!.symbols!.includes(expression) && step!.precedence !== undefined);
			if (wrapping !== undefined) return wrapping[0]!;
			for (const [step] of units) {
				const inner = wrapperOf(step!.symbols!, new Set([...open, symbol]));
				if (inner !== undefined) return inner;
			}
		}
		return undefined;
	};
	const shortestText = (node: Json, open: ReadonlySet<string> = new Set()): readonly string[] | undefined => {
		switch (node.type) {
			case 'BLANK':
			case 'REPEAT':
				return [];
			case 'STRING':
				return [node.value as string];
			case 'IMMEDIATE_TOKEN':
				return node.content!.type === 'STRING' ? [`\u0000${node.content!.value as string}`] : undefined;
			case 'SYMBOL': {
				const symbol = node.name!;
				if (acceptsName(symbol)) return ['T'];
				const body = rules[symbol];
				return body === undefined || open.has(symbol) ? undefined : shortestText(body, new Set([...open, symbol]));
			}
			case 'CHOICE': {
				const arms = node.members!.map((member) => shortestText(member, open)).filter((arm) => arm !== undefined);
				return arms.sort((x, y) => x.length - y.length)[0];
			}
			case 'SEQ': {
				const parts = node.members!.map((member) => shortestText(member, open));
				return parts.some((part) => part === undefined) ? undefined : (parts as (readonly string[])[]).flat();
			}
			default:
				return node.content === undefined ? undefined : shortestText(node.content, open);
		}
	};

	const productions = new Map<string, readonly Step[][]>();
	for (const kind of expressions) {
		const rule = rules[kind];
		if (rule === undefined || rule.type === 'SYMBOL' || rule.type === 'TOKEN') continue;
		productions.set(
			kind,
			productionsOf(rule, inlined, isExpression).filter((steps) => steps.length > 1)
		);
	}
	const reaches = (step: Step, kind: string): boolean => step.symbols !== undefined && closureOfAny(step.symbols).has(kind);
	const operatorKinds = [...productions].flatMap(([kind, rows]) => (rows.some((steps) => reaches(steps[0]!, kind) || reaches(steps.at(-1)!, kind)) ? [kind] : []));
	const operandAt = (step: Step): ReadonlySet<string> | undefined => (operatorKinds.some((kind) => reaches(step, kind)) ? closureOfAny(step.symbols!) : undefined);

	const all: Operator[] = [];
	const seen = new Set<string>();
	for (const [kind, rows] of productions) {
		for (const steps of rows) {
			const left = operandAt(steps[0]!);
			const right = operandAt(steps.at(-1)!);
			if (left === undefined && right === undefined) continue;
			const narrower = (step: Step, operand: ReadonlySet<string> | undefined): boolean => operand === undefined && step.symbols !== undefined && step.symbols.some((symbol) => expressions.has(symbol)) && !step.symbols.some(acceptsName);
			if (narrower(steps[0]!, left) || narrower(steps.at(-1)!, right)) continue;
			const between = steps.slice(left === undefined ? 0 : 1, right === undefined ? undefined : -1);
			const middle = between.map((step) => (step.text !== undefined ? [step.immediate ? `\u0000${step.text}` : step.text] : shortestText({ type: 'CHOICE', members: step.symbols!.map((symbol) => ({ type: 'SYMBOL', name: symbol })) })));
			if (middle.some((each) => each === undefined)) continue;
			const pieces = (middle as (readonly string[])[]).flat();
			if (pieces.every((piece) => piece === 'T')) continue;
			const label = `${left === undefined ? '' : '_ '}${pieces.join(' ').replaceAll('\u0000', '')}${right === undefined ? '' : ' _'}`;
			const key = `${kind} ${label}`;
			if (seen.has(key)) continue;
			seen.add(key);
			const last = steps.at(-1)!;
			const decided = (right === undefined ? undefined : wrapperOf(last.symbols!)) ?? last;
			all.push({ kind, label, middle: pieces, left, right, shift: steps[0]!.precedence, reduce: decided.precedence, associativity: decided.associativity });
		}
	}

	const compare = (left: Operator, right: Operator): number | undefined => {
		const [a, b] = [left.reduce, right.shift];
		if (a === b && a) return 0;
		if (typeof a !== 'string' && typeof b !== 'string' && (a || b)) return Math.sign((a ?? 0) - (b ?? 0));
		for (const list of precedences) {
			const at = (precedence: Precedence, kind: string): number => list.findIndex((entry) => (entry.type === 'STRING' ? entry.value === precedence : entry.name === kind));
			const [first, second] = [at(a, left.kind), at(b, right.kind)];
			if (first !== -1 && second !== -1 && first !== second) return second - first;
		}
		return undefined;
	};
	return { all, compare };
}

export function touch(left: Operator, right: Operator): boolean {
	return (left.right !== undefined) !== (right.left !== undefined);
}

export interface Sample {
	readonly text: string;
	readonly operators: readonly Operator[];
	readonly tokens: readonly ({ readonly atom: true; readonly start: number; readonly end: number } | { readonly operator: Operator; readonly start: number; readonly end: number })[];
}

export function sampleOf(operators: readonly Operator[]): Sample {
	const names = ['a', 'b', 'c', 'd'];
	const tokens: Sample['tokens'][number][] = [];
	let text = '';
	const add = (piece: string): readonly [number, number] => {
		const immediate = piece.startsWith('\u0000');
		const shown = immediate ? piece.slice(1) : piece;
		if (text !== '' && !immediate) text += ' ';
		const start = text.length;
		text += shown;
		return [start, text.length];
	};
	const addAtom = (): void => {
		const [start, end] = add(names.shift()!);
		tokens.push({ atom: true, start, end });
	};
	for (const [index, operator] of operators.entries()) {
		if (operator.left !== undefined && index === 0) addAtom();
		const [start] = add(operator.middle[0]!);
		let end = text.length;
		for (const piece of operator.middle.slice(1)) [, end] = add(piece);
		tokens.push({ operator, start, end });
		if (operator.right !== undefined && operators[index + 1]?.left !== undefined) addAtom();
		else if (operator.right !== undefined && index === operators.length - 1) addAtom();
	}
	return { text, operators, tokens };
}

export function predict({ tokens }: Sample, compare: Operators['compare'], atom: string): Prediction {
	interface Value {
		readonly kind: string;
		readonly start: number;
		readonly end: number;
	}
	const spans: string[] = [];
	const unordered: (readonly [Operator, Operator])[] = [];
	const values: Value[] = [];
	const pending: { readonly operator: Operator; readonly start: number }[] = [];
	const fits = (operand: ReadonlySet<string> | undefined, kind: string): boolean => operand === undefined || operand.has(kind);
	const reduce = (): boolean => {
		const { operator, start } = pending.pop()!;
		const right = values.pop()!;
		const left = operator.left === undefined ? undefined : values.pop()!;
		if (!fits(operator.right, right.kind) || (left !== undefined && !fits(operator.left, left.kind))) return false;
		const value = { kind: operator.kind, start: left?.start ?? start, end: right.end };
		spans.push(`${value.start}-${value.end}`);
		values.push(value);
		return true;
	};
	for (const token of tokens) {
		if ('atom' in token) {
			values.push({ kind: atom, start: token.start, end: token.end });
			continue;
		}
		const { operator, start, end } = token;
		if (operator.left !== undefined) {
			for (let top = pending.at(-1); top !== undefined; top = pending.at(-1)) {
				const canReduce = fits(operator.left, top.operator.kind);
				const canShift = fits(top.operator.right, operator.kind) && fits(operator.left, values.at(-1)!.kind);
				if (!canReduce && !canShift) return { refused: true };
				let reduces = canReduce;
				if (canReduce && canShift) {
					const order = compare(top.operator, operator);
					if (order === undefined) unordered.push([top.operator, operator]);
					if (!order && top.operator.associativity === undefined) return { undecided: [top.operator, operator] };
					reduces = order ? order > 0 : top.operator.associativity === 'left';
				}
				if (!reduces) break;
				if (!reduce()) return { refused: true };
			}
		}
		if (operator.right !== undefined) {
			pending.push({ operator, start });
			continue;
		}
		const operand = values.pop()!;
		if (!fits(operator.left, operand.kind)) return { refused: true };
		spans.push(`${operand.start}-${end}`);
		values.push({ kind: operator.kind, start: operand.start, end });
	}
	while (pending.length > 0) if (!reduce()) return { refused: true };
	return { spans, unordered };
}
