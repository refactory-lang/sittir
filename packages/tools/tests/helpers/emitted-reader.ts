import type { PortableBuildTable } from '@semmetree/model/portable-table';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from 'vitest';
import { REPO_ROOT, readPortableReadTable, readPortableTable } from '@semmetree/codegen/grammars';
import type { PathsEmitInput, ProjectionEmitInput } from '../../../codegen/src/emitters/inputs/portable-project.ts';
import { emitThroughPin } from '../../../codegen/src/emitters/pinned/__tests__/support.ts';
import { portableModuleInputsOf } from '../../../codegen/src/emitters/projection-input.ts';

export const projectionInputFor = async (grammar: string, change: (table: PortableBuildTable) => PortableBuildTable = (table) => table): Promise<ProjectionEmitInput> => {
	const at = join(REPO_ROOT, 'packages', grammar);
	return (await portableModuleInputsOf(grammar, join(at, 'src'), join(at, '.smtree'), { read: readPortableReadTable(grammar)!, build: change(readPortableTable(grammar)!) }, { natives: join(at, 'src/wrap.ts'), paths: './paths.js', is: './is.js' })).project;
};

export function emittedPaths(dir: string, name: string, { hoisted, querySlots, slots, fixedText, entries, imports: { values } }: PathsEmitInput): string {
	const { text, diagnostics } = emitThroughPin('src/portable/paths.ts', { hoisted, querySlots, slots, fixedText, entries, imports: { values } });
	expect(diagnostics).toEqual([]);
	const file = join(dir, `${name}-paths.ts`);
	writeFileSync(file, text!);
	return file;
}

export function emittedReader(dir: string, name: string, input: ProjectionEmitInput, edit: (text: string) => string = (text) => text): string {
	emittedPaths(dir, name, input);
	const { text, diagnostics } = emitThroughPin('src/portable/project.ts', { ...input, imports: { ...input.imports, paths: `./${name}-paths.ts` } });
	expect(diagnostics).toEqual([]);
	const file = join(dir, `${name}.ts`);
	writeFileSync(file, edit(text!));
	return file;
}
