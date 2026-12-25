import { rustStringLiteral } from '../../util/string-literal.ts';
import type { PinnedRustBuilders } from './engine.ts';

export const rustKit = (t: PinnedRustBuilders) => {
	const path = (qualifier: string, name: string) => t.qualifiedIdentifier({ qualifier, name });
	const path3 = (first: string, second: string, name: string) =>
		t.qualifiedIdentifier({ qualifier: path(first, second), name });
	const path4 = (first: string, second: string, third: string, name: string) =>
		t.qualifiedIdentifier({ qualifier: path3(first, second, third), name });
	const num = (value: number) => t.integerLiteral(String(value));
	const str = (text: string) =>
		t.stringLiteral({
			stringOpen: '"',
			elements: [
				...rustStringLiteral(text)
					.slice(1, -1)
					.matchAll(/\\u\{([0-9a-f]+)\}|\\(.)|([^\\]+)/g)
			].map(([, code, escaped, run]) =>
				code !== undefined
					? t.escapeSequence.unicodeBraced(`u{${code}}`)
					: escaped !== undefined
						? t.escapeSequence(escaped)
						: t.stringContent(run!)
			)
		});
	return { path, path3, path4, num, str };
};
