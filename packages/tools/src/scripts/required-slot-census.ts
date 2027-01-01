import { basename, dirname, resolve } from 'node:path';
import ts from 'typescript6';
import { probeDiagnostics } from '@semmetree/codegen';
import { allGrammars } from '@semmetree/codegen/grammars';
import { compileNodeMap, load } from '../codegen-surface.ts';
import { grammarModulePath } from '../grammar-internals.ts';

const root = resolve(import.meta.dirname, '../../../..');

const hasUndefined = (type: ts.Type): boolean =>
	(type.flags & ts.TypeFlags.Undefined) !== 0 ||
	(type.isUnion() && type.types.some((member) => (member.flags & ts.TypeFlags.Undefined) !== 0));

export const admittingSlots = async (
	grammar: string,
	includeLoose: boolean
): Promise<{ strict: string[]; loose: string[] }> => {
	const { AbstractAssembledCompound, AssembledLexedPattern, isRequired, slotFilledWhenOmitted, storageNodeOf } = await load('modelNodeMap');
	const { lexedContentSlot } = await load('modelShared');
	const { defaultFormOf, pinnedPropertiesOf } = await load('modelRefineForms');
	const nodeMap = await compileNodeMap(grammar);
	const configPath = resolve(root, `packages/${grammar}/tsconfig.json`);
	const parsed = ts.parseJsonConfigFileContent(
		ts.readConfigFile(configPath, ts.sys.readFile).config,
		ts.sys,
		dirname(configPath)
	);
	const rawPath = grammarModulePath(grammar, 'factories/objects.ts');
	if (rawPath === undefined) throw new Error(`Missing raw factories for ${grammar}`);
	const options = { ...parsed.options, strict: true, noEmit: true };
	const probeLines = [`import type * as T from '${resolve(root, `packages/${grammar}/src/types-internal.ts`)}';`];
	const probeIds: string[] = [];
	const strict: string[] = [];
	const checkProgram = ts.createProgram([rawPath], options);
	const checker = checkProgram.getTypeChecker();
	const source = checkProgram.getSourceFile(rawPath)!;
	const builders = new Map<string, ts.FunctionDeclaration>();
	for (const statement of source.statements) {
		if (
			ts.isFunctionDeclaration(statement) &&
			statement.name?.text.startsWith('build') &&
			!builders.has(statement.name.text)
		)
			builders.set(statement.name.text, statement);
	}
	for (const node of nodeMap.nodes.values()) {
		const nodeStorage = storageNodeOf(node);
		const builder = node.rawFactoryName === undefined ? undefined : builders.get(node.rawFactoryName);
		const param = builder?.parameters[0];
		if (builder === undefined || param === undefined || !(nodeStorage instanceof AbstractAssembledCompound)) continue;
		const paramType = checker.getTypeAtLocation(param);
		const callerSlots = nodeStorage.configSlots;
		const defaultForm = defaultFormOf(node, nodeMap);
		const defaulted = new Set(defaultForm === undefined ? [] : pinnedPropertiesOf(defaultForm));
		for (const slot of callerSlots) {
			if (!isRequired(slot) || slotFilledWhenOmitted(slot, nodeMap) || defaulted.has(slot.propertyName)) continue;
			const property = checker.getPropertyOfType(checker.getNonNullableType(paramType), slot.propertyName);
			const label = `${node.kind}.${slot.propertyName}`;
			if (property === undefined) {
				const directParameter = callerSlots.length === 1 && param.name.getText(source) !== 'config';
				if (!directParameter || param.questionToken !== undefined || hasUndefined(paramType)) strict.push(label);
				continue;
			}
			if (
				(property.flags & ts.SymbolFlags.Optional) !== 0 ||
				hasUndefined(checker.getTypeOfSymbolAtLocation(property, param))
			)
				strict.push(label);
			const affix = nodeStorage instanceof AssembledLexedPattern && slot !== lexedContentSlot(nodeStorage);
			if (!affix) {
				probeIds.push(label);
				probeLines.push(
					`export const p${probeIds.length}: (undefined extends T.${node.typeName}.LooseConfig['${slot.propertyName}'] ? 'U' : 'ok') & ({} extends Pick<T.${node.typeName}.LooseConfig, '${slot.propertyName}'> ? 'O' : 'ok') = 'ok' as 'ok';`
				);
			}
		}
	}
	if (!includeLoose) return { strict, loose: [] };
	const probe = 'loose-probe.ts';
	const loose = probeDiagnostics({ extends: configPath, sources: { [probe]: probeLines.join('\n') }, compilerOptions: { strict: true } }, root)
		.filter((diagnostic) => diagnostic.code === 'TS2322' && diagnostic.file !== undefined && basename(diagnostic.file) === probe && diagnostic.line !== undefined)
		.map((diagnostic) => probeIds[diagnostic.line! - 2] ?? '?');
	return { strict, loose };
};

if (import.meta.url === `file://${process.argv[1]}`) {
	let failed = false;
	for (const grammar of allGrammars()) {
		const { strict, loose } = await admittingSlots(grammar, true);
		for (const slot of strict) console.error(`${grammar}: strict config admits undefined: ${slot}`);
		for (const slot of loose) console.error(`${grammar}: loose config admits undefined: ${slot}`);
		failed ||= strict.length + loose.length > 0;
	}
	process.exit(failed ? 1 : 0);
}
