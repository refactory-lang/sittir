import type { LayoutKindsRef } from '../../compiler/model/layout-kinds.ts';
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
	const core = t.qualifiedIdentifier({ name: 'sittir_core' });
	const inCore = (module: string, name: string) =>
		t.qualifiedIdentifier({ qualifier: t.qualifiedIdentifier({ qualifier: core, name: module }), name });
	const coreMember = (module: string, type: string, name: string) =>
		t.qualifiedIdentifier({ qualifier: inCore(module, type), name });
	const layoutKinds = (ref: LayoutKindsRef) =>
		'member' in ref
			? coreMember('layout_kinds', 'LayoutKinds', ref.member)
			: t.callExpression({
					function: coreMember('layout_kinds', 'LayoutKinds', 'from_bits'),
					arguments: t.arguments(num(ref.bits))
				});
	return { path, path3, path4, num, str, core, inCore, coreMember, layoutKinds };
};
