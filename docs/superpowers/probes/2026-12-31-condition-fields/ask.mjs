// What a condition on a field compares, answered from the declarations (fields.json) and the structure a parse returns.
// It stands in for the recorder and the plan, which aren't built.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const FIELDS = JSON.parse(readFileSync(new URL('./fields.json', import.meta.url), 'utf8'));

/** The portable engine of a language, from a built checkout. */
export async function engineOf(root, language) {
	const at = (path) => import(pathToFileURL(join(resolve(root), 'packages', path)).href);
	const { createEngine } = await at('common/dist/index.js');
	return createEngine((await at(`${language}/dist/index.js`)).default, { api: 'portable' });
}

/** A structure with the slot name `segment`, which the packages don't have yet. */
export const withSegment = (value) => {
	if (Array.isArray(value)) return value.map(withSegment);
	if (value === null || typeof value !== 'object') return value;
	return Object.fromEntries(Object.entries(value).map(([key, held]) => [value.$path === 'identifier.qualified' && key === 'name' ? 'segment' : key, withSegment(held)]));
};

/** The code of a value as it is written, for the few kinds the examples need. */
const code = (value) =>
	typeof value === 'string' ? value
	: value.$path === 'identifier.qualified' ? [value.qualifier && code(value.qualifier), code(value.segment)].filter((part) => part !== undefined).join('.')
	: value.$path === 'expression.member' ? `${code(value.object)}.${code(value.property)}`
	: `<${value.$path}>`;

/** What stands in a form's own `name` slot, as a name: a text, a string without an escape, a number, or a computed key around one of these two. */
const nameIn = (value) => {
	if (value === undefined || typeof value === 'string') return value;
	if (value.$path === 'literal.string') return (value.elements ?? []).every((part) => typeof part === 'string') ? (value.elements ?? []).join('') : undefined;
	if (value.$path?.startsWith('literal.number')) return `${value.$value}`;
	if (value.$path === 'identifier.computed') return /^literal\.(string$|number)/.test(value.expression?.$path ?? '') ? nameIn(value.expression) : undefined;
	return value.$path === 'identifier.qualified' ? code(value) : undefined;
};

/** The text a test on `field` of `value` compares, or undefined where it has none. */
export function ask(value, field) {
	if (value === undefined || value === null) return undefined;
	if (typeof value === 'string') return field === 'name' ? value : undefined;
	const bound = FIELDS[value.$path]?.[field];
	if (bound === undefined) return field === 'name' ? nameIn(value.name) : value[field] === undefined ? undefined : code(value[field]);
	if (bound.startsWith('Name.')) return undefined;
	const [slot, next] = bound.split('.');
	return next !== undefined ? ask(value[slot], next) : value[slot] === undefined ? undefined : code(value[slot]);
}

/** Every structure in a structure, each before what it holds. */
export function* structures(value) {
	if (Array.isArray(value)) for (const item of value) yield* structures(item);
	else if (value !== null && typeof value === 'object') {
		yield value;
		for (const held of Object.values(value)) yield* structures(held);
	}
}
