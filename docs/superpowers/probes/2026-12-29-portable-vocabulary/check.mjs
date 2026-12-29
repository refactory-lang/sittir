import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../..');
const types = 'packages/types';
const requireTypes = createRequire(join(root, types, 'package.json'));
const tsc = requireTypes.resolve('typescript/bin/tsc');
const ts = requireTypes('typescript');
const work = mkdtempSync(join(tmpdir(), 'sittir-vocabulary-'));
const copy = (source, dest) => {
	const target = join(work, dest);
	mkdirSync(dirname(target), { recursive: true });
	cpSync(source, target, { recursive: true });
};

function inheritedKeys(file) {
	const src = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
	const paths = Object.create(null);
	function visit(node) {
		if (
			ts.isPropertySignature(node) &&
			node.type &&
			ts.isTypeReferenceNode(node.type) &&
			node.type.typeName.getText(src) === 'BoundTo' &&
			node.type.typeArguments?.length >= 2
		) {
			const [key, parent] = node.type.typeArguments;
			const path = parent.typeArguments?.[1]?.literal?.text;
			const oldKey = key.literal?.text;
			const canonical = node.name.text;
			if (!path || !oldKey || !canonical)
				throw Error('Expected a literal parent path and slot in ' + node.getText(src));
			if (oldKey !== canonical) {
				const keys = (paths[path] ??= Object.create(null));
				if (oldKey in keys || canonical in keys || Object.values(keys).includes(oldKey))
					throw Error('Conflicting inherited slots on ' + path);
				keys[oldKey] = canonical;
			}
		}
		ts.forEachChild(node, visit);
	}
	visit(src);
	for (const direction of ['left', 'right', 'right_unsigned']) {
		const links = paths['expression.binary.shift.' + direction];
		assert.deepEqual({ ...links }, { left: 'operand', right: 'count' });
		checkForwarding(links);
	}
	return "import '../map.ts';\ndeclare module '../map.ts' { interface InheritedSlots " + JSON.stringify(paths) + ' }\n';
}

function checkForwarding(links) {
	const issued = new WeakMap();
	function project(input) {
		const read = { ...input };
		const getters = new Map();
		for (const [alias, key] of Object.entries(links)) {
			const get = () => read[key];
			Object.defineProperty(read, alias, { get });
			getters.set(alias, get);
		}
		issued.set(read, getters);
		return read;
	}
	function data(read) {
		for (const key of Object.keys(links)) {
			const d = Object.getOwnPropertyDescriptor(read, key);
			if (d && (d.enumerable || d.set || !d.get || d.get !== issued.get(read)?.get(key))) {
				throw new Error('Unexpected input ' + key);
			}
		}
		return { ...read };
	}
	const input = { operand: { text: 'x' }, count: 'n' };
	const shift = project(input);
	assert.deepEqual(Object.keys(shift), ['operand', 'count']);
	assert.equal(shift.left, input.operand);
	assert.equal(shift.right, input.count);
	assert.equal(project({}).left, undefined);
	assert.deepEqual(data(shift), input);
	for (const copy of [{ ...shift }, JSON.parse(JSON.stringify(shift))]) {
		assert.equal(Object.hasOwn(copy, 'left'), false);
		assert.deepEqual(data(copy), input);
		assert.equal(project(copy).left, copy.operand);
	}
	assert.throws(() => data({ left: input.operand }), /Unexpected input left/);
	assert.throws(() => data({ ...input, left: input.operand }), /Unexpected input left/);
	assert.throws(() => data(Object.defineProperty({}, 'left', { value: 'x' })), /Unexpected input left/);
	const copied = Object.defineProperty({}, 'left', Object.getOwnPropertyDescriptor(shift, 'left'));
	assert.throws(() => data(copied), /Unexpected input left/);
	const custom = Object.defineProperty({}, 'left', {
		get() {
			throw Error('Do not invoke');
		}
	});
	assert.throws(() => data(custom), /Unexpected input left/);
	shift.operand = { text: 'y' };
	assert.equal(shift.left, shift.operand);
}

function checkMethodKeyExamples() {
	const cases = [
		['f', 'f'],
		['"f"', 'f'],
		['"\\u0066"', 'f'],
		['["f"]', 'f'],
		['0', 0],
		['"0"', '0'],
		['[0]', 0],
		['0x10', 16],
		['[f]', undefined],
		['[Symbol.iterator]', undefined],
		['["f" + ""]', undefined]
	];
	const names = cases.map(([key, expected]) => {
		const src = ts.createSourceFile('key.ts', 'class C { ' + key + '() {} }', ts.ScriptTarget.Latest, true);
		assert.equal(src.parseDiagnostics.length, 0);
		const method = src.statements[0].members[0];
		assert.ok(ts.isMethodDeclaration(method));
		const keyNode = method.name;
		const terminal = ts.isComputedPropertyName(keyNode) ? keyNode.expression : keyNode;
		let value;
		if (ts.isIdentifier(keyNode)) value = keyNode.text;
		else if (ts.isStringLiteral(terminal)) value = terminal.text;
		else if (ts.isNumericLiteral(terminal)) value = Number(terminal.text);
		assert.equal(value, expected, key);
		return value;
	});
	const text = names.filter((x) => x !== undefined).map(String);
	assert.deepEqual(text, ['f', 'f', 'f', 'f', '0', '0', '0', '16']);
}

try {
	checkMethodKeyExamples();
	for (const path of [
		'docs/glossary/packages-types-src.md',
		'packages/types/package.json',
		'packages/types/src',
		'packages/types/tests/vocabulary-consumers.test-d.ts',
		'packages/typescript/bindings.scm',
		'packages/typescript/tests/build-input.portable.test-d.ts',
		'packages/typescript/tests/portable-compiler-names.test.ts'
	]) {
		copy(join(root, path), path);
	}
	for (const path of ['node_modules', 'packages/types/node_modules']) {
		if (existsSync(join(root, path))) symlinkSync(join(root, path), join(work, path), 'junction');
	}
	execFileSync('git', ['apply', '--whitespace=error-all', join(here, 'owners.patch')], { cwd: work, stdio: 'inherit' });
	copy(join(here, 'read'), 'packages/types/src/vocabulary/read');
	const lookup = 'packages/types/src/vocabulary/read/inherited.ts';
	writeFileSync(join(work, lookup), inheritedKeys(join(here, 'read/index.ts')));
	copy(join(here, 'vocabulary-read-fields.test-d.ts'), 'packages/types/tests/vocabulary-read-fields.test-d.ts');
	const cfg = {
		compilerOptions: {
			module: 'nodenext',
			noEmit: true,
			strict: true,
			noUncheckedIndexedAccess: true,
			allowImportingTsExtensions: true,
			verbatimModuleSyntax: true,
			isolatedModules: true,
			skipLibCheck: true,
			types: []
		},
		include: ['packages/types/src/vocabulary/**/*.ts', 'packages/types/tests/*.test-d.ts']
	};
	writeFileSync(join(work, 'tsconfig.json'), JSON.stringify(cfg));
	execFileSync(process.execPath, [tsc, '-p', 'tsconfig.json'], { cwd: work, stdio: 'inherit' });
	cfg.compilerOptions.exactOptionalPropertyTypes = true;
	cfg.include = [lookup, 'packages/types/tests/vocabulary-read-fields.test-d.ts'];
	writeFileSync(join(work, 'tsconfig.json'), JSON.stringify(cfg));
	execFileSync(process.execPath, [tsc, '-p', 'tsconfig.json'], { cwd: work, stdio: 'inherit' });
	console.log('The vocabulary patch applies and the proposed fields pass the consumer and declaration checks.');
} finally {
	rmSync(work, { recursive: true, force: true });
}
