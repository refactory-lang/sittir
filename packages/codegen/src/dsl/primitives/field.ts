import type { Rule } from '@semmetree/model/rule';
import type { FieldLike } from '../../types/runtime-shapes.ts';
import { wireGetCurrentRuleKind, wireIsApplyingEntries, wireMintKeyword, wireRefuse } from '../wire/wire.ts';
import { VerbRefusal } from '../verbs/copy.ts';
import { isStringType } from '../../types/runtime-shapes.ts';
import { optionalContentOf, withOptionalContent } from '../rule-patterns.ts';
import type { RuntimeRule } from '@semmetree/model/runtime-shapes';

export function maybeKeywordSymbol(fieldName: string, content: unknown): unknown {
	const c = content as { type?: string; value?: string };
	if (!c || typeof c.type !== 'string') return content;

	if (isStringType(c.type)) {
		return synthesizeKwSymbol(fieldName, String(c.value), content as RuntimeRule);
	}

	const optional = optionalContentOf(c as { type: string });
	if (optional !== undefined) {
		const rewritten = maybeKeywordSymbol(fieldName, optional);
		return rewritten === optional ? content : withOptionalContent(c as { type: string }, rewritten as { type: string });
	}

	return content;
}

function synthesizeKwSymbol(fieldName: string, text: string, body: RuntimeRule): unknown {
	const hiddenName = wireMintKeyword(fieldName, text, body);
	if (hiddenName === undefined) {
		throw new Error(
			`field('${fieldName}', <STRING>): no active wire() context — call must occur inside a rule callback wrapped by wire()`
		);
	}
	return {
		type: 'SYMBOL',
		name: hiddenName
	};
}

function keywordSymbolOrRefusal(fieldName: string, content: unknown): unknown {
	try {
		return maybeKeywordSymbol(fieldName, content);
	} catch (error) {
		if (!(error instanceof VerbRefusal) || wireIsApplyingEntries()) throw error;
		const owner = wireGetCurrentRuleKind() ?? '';
		wireRefuse({ code: error.code, ownerKind: owner, message: `field: '${owner}': ${error.reason}`, details: { kind: owner, ...error.details } });
		return content;
	}
}

type Input = string | RegExp | Rule;

export interface FieldPlaceholder<N extends string = string> {
	readonly __semmetreePlaceholder: 'field';
	readonly name: N;
}

export function isFieldPlaceholder(v: unknown): v is FieldPlaceholder {
	return !!v && typeof v === 'object' && (v as { __semmetreePlaceholder?: unknown }).__semmetreePlaceholder === 'field';
}

export function field(name: string, content?: Input): FieldPlaceholder | FieldLike {
	if (content === undefined) {
		return {
			__semmetreePlaceholder: 'field' as const,
			name
		} satisfies FieldPlaceholder;
	}
	const native = (globalThis as { field?: (n: string, c: Input) => unknown }).field;
	if (typeof native !== 'function') {
		throw new Error(
			'field(): no global field() found — must be called inside a runtime that injects field() (semmetree evaluate.ts or tree-sitter CLI)'
		);
	}
	return buildTwoArgFieldResult(native, name, content);
}

function buildTwoArgFieldResult(native: (n: string, c: Input) => unknown, name: string, content: Input): FieldLike {
	const initial = native(name, content) as FieldLike & { content?: unknown };
	const inner = initial.content;
	const symbolized = keywordSymbolOrRefusal(name, inner);
	const annotations = { fieldSource: 'override' as const };
	if (symbolized !== inner) {
		const reconstructed = native(name, symbolized as Input) as FieldLike;
		return {
			...reconstructed,
			annotations
		};
	}
	return { ...initial, annotations };
}
