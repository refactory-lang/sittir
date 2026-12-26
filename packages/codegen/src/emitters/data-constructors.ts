import type { Backend } from './factories.ts';

export interface DataParam {
	readonly name: string;
	readonly type: string;
}

export interface DataConstruction {
	readonly builder: string;
	readonly node: string;
	readonly params: readonly DataParam[];
	readonly head: readonly string[];
	readonly fields: readonly string[];
}

const STRING_LITERAL = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g;
const CHILD_BUILDER = /(?<![.\w$])(_?build\w+)\b(?![$])/g;

export function childBuildersIn(code: string): string[] {
	return [...new Set([...code.replace(STRING_LITERAL, "''").matchAll(CHILD_BUILDER)].map((match) => match[1]!))];
}

function reads(code: string, name: string): boolean {
	return new RegExp(`(?<![.\\w$])${name}\\b`).test(code);
}

function slotLinesOf({ head, fields }: DataConstruction): ReadonlyMap<string, string> {
	const slots = new Map<string, string>();
	let slot = '';
	for (const line of head) {
		slot = fields.find((field) => line.startsWith(`  const ${field} = `)) ?? slot;
		slots.set(slot, `${slots.get(slot) ?? ''}${line}\n`);
	}
	return slots;
}

function differenceOf(one: DataConstruction, other: DataConstruction): string {
	const [ones, others] = [slotLinesOf(one), slotLinesOf(other)];
	const slot = [...new Set([...one.fields, ...other.fields])].find((field) => ones.get(field) !== others.get(field));
	return slot === undefined ? 'take their arguments differently' : `fill ${slot} differently`;
}

interface Declared {
	readonly backend: Backend['name'];
	readonly text: string;
	readonly data?: DataConstruction;
}

export class DataConstructors {
	readonly #functions = new Map<string, Declared>();
	readonly #builtTypes: ReadonlyMap<string, string>;

	constructor(builtTypes: ReadonlyMap<string, string>) {
		this.#builtTypes = builtTypes;
	}

	construct(backend: Backend['name'], data: DataConstruction): string[] {
		const { builder, node, params, head, fields } = data;
		if (fields.length === 0) return [...head];
		const name = `${builder}$data`;
		const code = head.join('\n').replace(STRING_LITERAL, "''");
		const children = childBuildersIn(code);
		const taken = params.filter((param) => reads(code, param.name));
		const signature = [...taken.map((param) => `${param.name}: ${param.type}`), ...children.map((child) => `${child}: (...args: any[]) => Admit<T.${this.#builtTypeOf(child)}>`)];
		const args = [...taken.map((param) => param.name), ...children];
		const stored = `Pick<T.${node}, ${fields.map((field) => `'${field}'`).join(' | ')}>`;
		const text = [`export function ${name}(${signature.join(', ')}): ${stored} {`, ...head, `  return { ${fields.join(', ')} } as unknown as ${stored};`, '}'].join('\n');
		this.#declare(name, builder, { backend, text, data }, (known) => (known.data === undefined ? 'take their arguments differently' : differenceOf(known.data, data)));
		return [`  const { ${fields.join(', ')} } = D.${name}(${args.join(', ')});`];
	}

	text(backend: Backend['name'], builder: string, type: string, guard: string): string {
		const name = `${builder}$text`;
		this.#declare(name, builder, { backend, text: [`export function ${name}(text: ${type}): string {`, `  ${guard}`, '  return text;', '}'].join('\n') }, () => 'check its text differently');
		return `D.${name}(text)`;
	}

	lines(): string[] {
		return [...this.#functions.values()].flatMap(({ text }) => [text, '']);
	}

	#builtTypeOf(builder: string): string {
		const type = this.#builtTypes.get(builder);
		if (type === undefined) throw new Error(`data constructors: ${builder} builds no kind`);
		return type;
	}

	#declare(name: string, builder: string, declared: Declared, difference: (known: Declared) => string): void {
		const known = this.#functions.get(name);
		if (known === undefined) this.#functions.set(name, declared);
		else if (known.text !== declared.text) throw new Error(`data constructors: the ${known.backend} builder and the ${declared.backend} builder of ${builder} ${difference(known)}`);
	}
}
