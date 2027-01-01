import ts from '../../../../packages/typescript/src/index.ts';

type Quote = "'" | '"';
type Text = { $path: 'literal.string.text', $value: string };
type Escape = { $path: 'literal.string.escape', $value: string };
type Part = string | Text | Escape;
type Request = { elements: readonly Part[] } | { value: string };
type Options = { prefer?: Quote, explicit?: Quote, previous?: { open(): number | undefined } };

export function create(nodeStorage: 'arena' | 'object', prefer: Quote = '"') {
	const style = prefer === '"' ? ts.kinds.Dquote : ts.kinds.Squote;
	return ts.createEngine({ nodeStorage, render: { quotes: { style } } });
}

type Engine = Awaited<ReturnType<typeof create>>;

function encode(value: string, quote: Quote): Part[] {
	const body = JSON.stringify(value).slice(1, -1);
	const parts: Part[] = [];
	for (const [unit] of body.matchAll(/\\u[\da-f]{4}|\\.|'|[^\\']+/gu)) {
		if (unit.startsWith('\\')) {
			if (unit === '\\"' && quote === "'") parts.push('"');
			else parts.push({ $path: 'literal.string.escape', $value: unit.slice(1) });
		} else if (unit === quote) {
			parts.push({ $path: 'literal.string.escape', $value: unit });
		} else parts.push(unit);
	}
	return parts;
}

export function bindString(engine: Engine) {
	const { build, kinds } = engine;
	const fallback = engine.options?.quotes?.style === kinds.Squote ? "'" : '"';

	return function string(input: Request, { prefer, explicit, previous }: Options = {}) {
		const open = previous?.open();
		const original = open === kinds.Squote ? "'" : open === kinds.Dquote ? '"' : undefined;
		let quote = explicit ?? prefer ?? original ?? fallback;
		if (!explicit && 'elements' in input && input.elements.some(part =>
			typeof part === 'string' ? part.includes(quote) :
				part.$path === 'literal.string.text' && part.$value.includes(quote)
		)) quote = quote === '"' ? "'" : '"';

		const single = quote === "'";
		const style = single ? kinds.Squote : kinds.Dquote;
		const text = single ? build.unescapedSingleStringFragment : build.unescapedDoubleStringFragment;
		const parts = 'elements' in input ? input.elements : encode(input.value, quote);
		const elements = parts.map(part => {
			if (typeof part === 'string') return text(part);
			return part.$path === 'literal.string.escape' ? build.escapeSequence(part.$value) : text(part.$value);
		});
		return build.string({ open: style, close: style }, elements);
	};
}
