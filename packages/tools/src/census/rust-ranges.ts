const CONTEXTS = {
	statement: '%;',
	let: 'let x = %;',
	argument: 'g(%);',
	index: 'a[%];',
	parenthesized: '(%);',
	for: 'for i in % {}',
	while: 'while % {}',
	if: 'if % {}',
	match: 'match % { _ => 1 };',
	'if ==': 'if a == % {}',
	'if &&': 'if a && % {}',
	'if let': 'if let p = % {}',
	arm: 'match a { _ => % };',
	return: 'return %;',
	closure: '|| %;',
	'for (…)': 'for i in (%) {}',
	tail: '%'
} as const;

const STARTS = ['', 'a', '1', '(a)'];
const OPERATORS = ['..', '..='];
const ENDS = [
	'',
	'b',
	'*b',
	'-b',
	'&b',
	'!b',
	'&&b',
	'&& b',
	'&&&b',
	'&mut b',
	'||b',
	'|| b',
	'|x| b',
	'move || b',
	'(b)',
	'[b]',
	'{ b }',
	'{}',
	'{ b }.c()',
	'{ b } + c',
	'<T>::n()',
	"'l: { b }",
	'return',
	'break',
	'unsafe { b }',
	'if b {}',
	'match b {}',
	'loop {}',
	'S {}',
	'S { x: b }',
	'b && c',
	'b || c',
	'b == c',
	'b + c',
	'b.c()',
	'b?',
	'b as T',
	' == b',
	'+ b',
	'/ b',
	'as T',
	'?',
	' = b',
	' .c()'
];

export type RangeContext = keyof typeof CONTEXTS;

export const RANGE_CONTEXTS = Object.keys(CONTEXTS) as readonly RangeContext[];

export const RANGE_TEXTS: readonly string[] = OPERATORS.flatMap((operator) =>
	STARTS.flatMap((start) => ENDS.map((end) => `${start}${operator}${end}`))
);

export const rangeStatement = (range: string, context: RangeContext): string =>
	CONTEXTS[context].replace('%', () => range);

export const inFunction = (statement: string): string => `fn f() { ${statement} }`;

export interface RangeReadings {
	readonly rustc: string;
	readonly ranges: { readonly [range: string]: { readonly [reading: string]: readonly RangeContext[] } };
	readonly statements: { readonly [statement: string]: readonly string[] };
}

export const readingKey = (ranges: readonly string[]): string => [...ranges].sort().join('   ');
