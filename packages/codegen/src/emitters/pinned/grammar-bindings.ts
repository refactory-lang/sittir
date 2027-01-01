import type { LeadMatch } from '@semmetree/model/effects';
import type { BindingsEditInput, BindingsEditSetInput, BindingsRuleInput, GrammarBindingsEmitInput } from '../inputs/grammar-bindings.ts';
import { codeKit, pinnedGapsOf, type B, type Expression } from './code.ts';
import type { PinnedKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';

const DSL = '../codegen/src/dsl';

const HELPERS = ['alias', 'copy', 'edit', 'enrich', 'field', 'merge', 'lead', 'match', 'wire'];

export function emitGrammarBindings(builders: B, input: GrammarBindingsEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { id, dot, call, str, num, obj, objectOf, constant, paren, lambda, values, defaultImport } = codeKit(t, kinds);
	const applied = new Set<string>();
	const apply = (name: string, ...args: Expression[]) => {
		applied.add(name);
		return call(id(name), ...args);
	};
	const matchOf = ({ kind, within, as }: LeadMatch): Expression => {
		const admits = within && t.array(...within.admits.map(matchOf));
		const seat = admits && within.field !== null ? obj([[within.field, admits]]) : admits;
		const placed = seat === undefined && as !== undefined ? t.undefined : seat;
		return apply('match', str(kind), ...(placed === undefined ? [] : [placed]), ...(as === undefined ? [] : [str(as)]));
	};
	const ruleOf = (rule: BindingsRuleInput): Expression => {
		switch (rule.form) {
			case 'field':
				return apply('field', str(rule.name));
			case 'text':
				return str(rule.text);
			case 'member':
				return id('member');
			case 'blank':
				return apply('blank');
			case 'copy': {
				const copy = apply('copy', str(rule.kind));
				return rule.edits === undefined ? copy : apply('edit', copy, obj(rule.edits.map(([path, edit]) => [path, ruleOf(edit)])));
			}
			case 'alias':
				return rule.content === undefined ? apply('alias', str(rule.name)) : apply('alias', ruleOf(rule.content), dot(id('$'), rule.name));
			case 'choice':
				return apply('choice', ...rule.members.map(ruleOf));
			case 'dynamic':
				return call(dot(id('prec'), 'dynamic'), num(rule.precedence), ruleOf(rule.content));
			case 'widened':
				return paren(objectOf([t.spreadElement(id('member')), t.pair({ key: 'members', value: t.array(t.spreadElement(dot(id('member'), 'members')), ...rule.by.map(ruleOf)) })]));
		}
	};
	const editOf = (edit: BindingsEditInput): Expression => {
		switch (edit.form) {
			case 'function':
				return lambda(edit.member ? ['$', 'member'] : ['$'], ruleOf(edit.body));
			case 'merge':
				return apply('merge', str(edit.name), t.array(...edit.kinds.map(str)), ...(edit.places === undefined ? [] : [obj(Object.entries(edit.places).map(([kind, place]) => [kind, str(place)]))]));
			case 'lead':
				return apply('lead', str(edit.item), str(edit.field), ...edit.admits.map(matchOf));
			default:
				return ruleOf(edit);
		}
	};
	const setOf = (set: BindingsEditSetInput) => obj(set.map(([path, edit]) => [path, editOf(edit)]));
	const edits = obj(input.edits.map(([kind, sets]) => [kind, sets.length === 1 ? setOf(sets[0]!) : t.array(...sets.map(setOf))]));
	const layer = apply('grammar', apply('enrich', id('semmetree')), apply('wire', obj([['generated', t.true], ['edits', edits]])));
	const exported = (name: string, value: Expression) => t.exportStatementDefaultDeclaration({ content: constant(name, value) });
	const root = t.program({
		statements: [
			defaultImport(input.base, 'semmetree').$trivia.leading(
				t.comment.line(` Generated from bindings.scm and the vocabulary by \`${input.command}\`. Do not edit.`),
				t.comment.line(`/ <reference path="${DSL}/authoring-globals.d.ts" />`)
			),
			values(`${DSL}/dsl-authoring.ts`, ...HELPERS.filter((name) => applied.has(name))),
			exported('hash', str(input.hash)),
			exported('renames', obj(Object.entries(input.renames).map(([from, to]) => [from, str(to)]))),
			t.exportStatementDefaultDeclaration({ content: layer })
		]
	});
	return { root, diagnostics: [] };
}
