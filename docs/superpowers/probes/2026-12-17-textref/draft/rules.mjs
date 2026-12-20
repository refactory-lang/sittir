import { readFileSync } from 'node:fs';

// Production codegen can emit the same checks next to the existing factory.
// The standalone probe reads the generated model once per grammar.
const grammars = new Map();

function load(language) {
	if (!['rust', 'typescript', 'python'].includes(language)) throw new TypeError('Unsupported probe grammar');
	const url = new URL('../../../../../packages/' + language + '/.sittir/node-model.json5', import.meta.url);
	const { nodes, reservedWordsets, relaxedKeywords } = JSON.parse(readFileSync(url, 'utf8'));
	const identifier = nodes.find((n) => n.kind === 'identifier');
	const pattern = identifier.leafPattern;
	const last = pattern.lastIndexOf('/');
	const re = new RegExp(pattern.slice(1, last), pattern.slice(last + 1));
	const relaxed = new Set(relaxedKeywords.identifier);
	const reserved = new Set((reservedWordsets.global ?? []).filter((word) => !relaxed.has(word)));
	const parents = new Map();
	const restrictedNames = new Map();
	for (const node of nodes) {
		const name = node.slots?.find((slot) => slot.propertyName === 'name');
		const target = name?.values?.find((value) => value.parseKind === 'identifier');
		if (target?.reservedWordsets?.length) {
			const words = new Set(target.reservedWordsets.flatMap((key) => reservedWordsets[key] ?? []));
			for (const word of target.relaxedKeywords ?? []) words.delete(word);
			if (words.size) restrictedNames.set(node.kindId, words);
		}
		for (const child of node.subtypes ?? []) {
			if (!parents.has(child)) parents.set(child, []);
			parents.get(child).push(node);
		}
	}
	function rule(node) {
		const kinds = new Set();
		const seen = new Set();
		function add(current) {
			if (seen.has(current)) return;
			seen.add(current);
			if (current.kindId !== undefined) kinds.add(current.kindId);
			for (const parent of parents.get(current.kind) ?? []) add(parent);
		}
		add(node);
		return { kind: node.kindId, accepts: (field) => field.kinds?.some((id) => kinds.has(id)) };
	}
	const result = {
		identifier: rule(identifier),
		validate(text, holder) {
			if (typeof text !== 'string' || !text.length || !re.test(text))
				throw new TypeError('Invalid identifier spelling');
			if (reserved.has(text)) throw new TypeError('Reserved identifier: ' + text);
			if (restrictedNames.get(holder)?.has(text)) throw new TypeError('Reserved identifier for name: ' + text);
			return text;
		}
	};
	if (language === 'rust') {
		for (const name of ['parameter', 'letDeclaration']) {
			result[name] = rule(nodes.find((n) => n.builderPath?.length === 1 && n.builderPath[0] === name));
		}
	}
	return result;
}

export function rules(session) {
	const name = session.engine.language.name;
	if (!grammars.has(name)) grammars.set(name, load(name));
	const result = grammars.get(name);
	if (session.engine.kinds[result.identifier.kind] !== 'Identifier') throw new Error('Grammar and engine disagree');
	return result;
}
