import { asciiJson } from '../util/generated-source.ts';
import type { KindEnumEntry } from '../compiler/model/kind-discriminant.ts';

export interface KindSource {
	readonly kind: string;
}

export interface KindFunction<Source extends KindSource> {
	readonly name: string;
	readonly params: readonly (readonly [name: string, type: string])[];
	readonly returns: string;
	readonly answer: (source: Source) => string | undefined;
	readonly otherwise?: string;
}

export const KIND = ['kind', 'number'] as const;

export const kindIdLiteral = ({ id, member, nameless }: KindEnumEntry): string => (nameless === true ? String(id) : `${id} /* ${member} */`);

export const answering = (value: string | undefined): string | undefined => (value === undefined ? undefined : `return ${value};`);

export const isOneOf = (parameter: string, names: readonly (string | number)[]): string => [...new Set(names)].map((name) => `${parameter} === ${asciiJson(name)}`).join(' || ');

export function answerByName(parameter: string, entries: readonly (readonly [name: string | number, value: string])[], otherwise: string): string | undefined {
	const byValue = Map.groupBy(entries, ([, value]) => value);
	const arms = [...byValue].map(([value, held]) => `${isOneOf(parameter, held.map(([name]) => name))} ? ${value} : `);
	return arms.length === 0 ? undefined : `return ${arms.join('')}${otherwise};`;
}

export function kindFunctionLines<Source extends KindSource>({ name, params, returns, answer, otherwise }: KindFunction<Source>, kinds: Iterable<Source>): string[] {
	const answers = Map.groupBy([...kinds].flatMap((source) => {
		const text = answer(source);
		return text === undefined ? [] : [{ kind: source.kind, text }];
	}), ({ text }) => text);
	const texts = [...answers.keys(), otherwise].join('\n');
	const read = (parameter: string): boolean => (parameter === KIND[0] ? answers.size > 0 : new RegExp(`\\b${parameter}\\b`).test(texts));
	const signature = params.map(([parameter, type]) => `${read(parameter) ? '' : '_'}${parameter}: ${type}`).join(', ');
	const cases = [...answers].flatMap(([text, sources]) => [...sources.map(({ kind }) => `    case ${kind}:`), `      ${text}`]);
	return [
		`export function ${name}(${signature}): ${returns} {`,
		...(cases.length === 0 ? [] : ['  switch (kind) {', ...cases, '  }']),
		...(otherwise === undefined ? [] : [`  return ${otherwise};`]),
		'}',
		''
	];
}
