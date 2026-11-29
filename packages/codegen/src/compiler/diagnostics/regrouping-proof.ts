import type { Rule } from '../../types/rule.ts';
import { ALIAS, CHOICE, DEDENT, EOF, FIELD, IMMEDIATE_TOKEN, INDENT, NEWLINE, OPTIONAL, PATTERN, REPEAT, REPEAT1, SEQ, STRING, SUPERTYPE, SYMBOL, TOKEN } from '../../types/rule-types.ts'; // @rule-type-consts
import type { RuleCauseDeclaration } from '../../dsl/primitives/rule-cause.ts';
import { copyBaseOf } from '../../dsl/automatic-variants.ts';
import { isEnrichedField, isHiddenKind } from '../../dsl/rule-patterns.ts';
import { carriesPlacedLabel, editSiteOf } from '../../dsl/rule-metadata.ts';
import { assertNever } from '../../polymorph-variant.ts';
import type { EvaluatedGrammar } from '../types.ts';

type Shape = { readonly choice: readonly Shape[] } | { readonly seq: readonly Shape[] } | { readonly key: string };

const BLANK_SHAPE: Shape = { key: 'blank' };

function shapeKey(shape: Shape): string {
	if ('choice' in shape) return `choice(${shape.choice.map(shapeKey).join('|')})`;
	if ('seq' in shape) return `seq(${shape.seq.map(shapeKey).join(',')})`;
	return shape.key;
}

function choiceShape(arms: readonly Shape[]): Shape {
	const flat = new Map<string, Shape>();
	for (const arm of arms) for (const member of 'choice' in arm ? arm.choice : [arm]) flat.set(shapeKey(member), member);
	const sorted = [...flat].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, member]) => member);
	return sorted.length === 1 ? sorted[0]! : { choice: sorted };
}

function seqShape(items: readonly Shape[]): Shape {
	const flat = items.flatMap((item) => ('seq' in item ? item.seq : shapeKey(item) === 'blank' ? [] : [item]));
	return flat.length === 1 ? flat[0]! : { seq: flat };
}

function wrapped(label: string, content: Shape): Shape {
	return { key: `${label}(${shapeKey(content)})` };
}

function isDerivedLabel(node: Rule<'evaluate'>): boolean {
	return (editSiteOf(node) !== undefined || isEnrichedField(node)) && carriesPlacedLabel(node);
}

interface RegroupingSide {
	readonly bodyOf: (symbol: Extract<Rule<'evaluate'>, { type: typeof SYMBOL }>) => Rule<'evaluate'> | undefined;
	readonly shownAs: (name: string) => string;
}

function regroupingShape(root: string, body: Rule<'evaluate'>, side: RegroupingSide): Shape {
	const expanding = new Set([root]);
	const shape = (node: Rule<'evaluate'>): Shape => {
		switch (node.type) {
			case STRING:
				return { key: `string:${JSON.stringify(node.value)}` };
			case PATTERN:
				return { key: `pattern:${JSON.stringify([node.value, (node as { flags?: unknown }).flags ?? ''])}` };
			case SYMBOL: {
				const found = expanding.has(node.name) ? undefined : side.bodyOf(node);
				if (found === undefined) return { key: `symbol:${side.shownAs(node.name)}` };
				expanding.add(node.name);
				try {
					return shape(found);
				} finally {
					expanding.delete(node.name);
				}
			}
			case SEQ:
				return seqShape(node.members.map(shape));
			case CHOICE:
				return choiceShape(node.members.map(shape));
			case OPTIONAL:
				return choiceShape([shape(node.content), BLANK_SHAPE]);
			case REPEAT:
			case REPEAT1:
				return wrapped(node.type, shape(node.content));
			case FIELD:
				return isDerivedLabel(node) ? shape(node.content) : wrapped(`field:${node.name}`, shape(node.content));
			case ALIAS:
				return isDerivedLabel(node) ? shape(node.content) : wrapped(`alias:${node.named ? 'named' : 'anonymous'}:${node.value}`, shape(node.content));
			case TOKEN:
				return wrapped(node.immediate === true ? IMMEDIATE_TOKEN : TOKEN, shape(node.content));
			case IMMEDIATE_TOKEN:
				return wrapped(IMMEDIATE_TOKEN, shape(node.content));
			case 'PREC':
			case 'PREC_LEFT':
			case 'PREC_RIGHT':
			case 'PREC_DYNAMIC':
				return wrapped(`${node.type}:${JSON.stringify(node.value)}`, shape(node.content));
			case 'RESERVED':
				return wrapped(`RESERVED:${JSON.stringify((node as { context_name?: unknown }).context_name)}`, shape(node.content));
			case 'BLANK':
				return BLANK_SHAPE;
			case EOF:
			case INDENT:
			case DEDENT:
			case NEWLINE:
				return { key: node.type };
			case SUPERTYPE:
				return { key: `${SUPERTYPE}:${node.name}` };
			default:
				return assertNever(node);
		}
	};
	return shape(body);
}

type RegroupingInput = Pick<EvaluatedGrammar, 'ruleCauses'> & Partial<Pick<EvaluatedGrammar, 'rules' | 'stages' | 'splitFrom' | 'inline'>>;

export function isRegroupingDeclaration(declaration: RuleCauseDeclaration): boolean {
	return declaration.kind === 'reauthored' && declaration.causes.length > 0 && declaration.causes.every(({ cause }) => cause === 'alias-shape');
}

export function regroupingVerdicts(raw: RegroupingInput): ReadonlyMap<string, boolean> {
	const regroupings = Object.entries(raw.ruleCauses ?? {}).flatMap(([name, declaration]) => (isRegroupingDeclaration(declaration) ? [name] : []));
	const upstream = raw.stages?.enriched?.grammar.rules;
	if (regroupings.length === 0 || upstream === undefined) return new Map();
	const final = raw.rules ?? {};
	const hidden = (name: string): boolean => isHiddenKind(name, raw.inline);
	const upstreamBody = (name: string): Rule<'evaluate'> | undefined => (hidden(name) && Object.hasOwn(upstream, name) ? upstream[name] : undefined);
	const authored: RegroupingSide = {
		bodyOf: (symbol) => {
			if (isDerivedLabel(symbol)) return final[symbol.name];
			if (!hidden(symbol.name)) return undefined;
			return Object.hasOwn(upstream, symbol.name) ? upstream[symbol.name] : final[symbol.name];
		},
		shownAs: copyBaseOf(raw.splitFrom)
	};
	const upstreamSide: RegroupingSide = { bodyOf: ({ name }) => upstreamBody(name), shownAs: (name) => name };
	return new Map(
		regroupings.flatMap((name) => {
			const authoredBody = final[name];
			const base = upstream[name];
			if (authoredBody === undefined || base === undefined) return [];
			return [[name, shapeKey(regroupingShape(name, authoredBody, authored)) === shapeKey(regroupingShape(name, base, upstreamSide))] as const];
		})
	);
}
