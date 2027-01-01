import { join } from 'node:path';
import { grammarMapName, probeDiagnostics } from '@semmetree/codegen';
import { REPO_ROOT, grammarPackageDir } from '@semmetree/codegen/grammars';
import { PORTABLE_MAP_FILE, type GrammarName } from '@semmetree/model/grammars';
import { VOCABULARY_DIR } from '@semmetree/codegen/bindings';

const PROBE = 'misfits.ts';

const UNFIT = /^Type '(.*)' is not assignable to type 'never'\.?$/;

export function misfitsOf(map: string, module: string, tsconfig: string, sources: Readonly<Record<string, string>> = {}): readonly string[] {
	const probe = [
		`import type * as V from '${join(VOCABULARY_DIR, 'index.ts')}';`,
		`import type { ${map} } from '${module}';`,
		`export const misfits: never = null as unknown as Exclude<V.Fits<${map}>, true>['fitsNoDefault'];`,
		''
	].join('\n');
	const diagnostics = probeDiagnostics({ extends: tsconfig, sources: { ...sources, [PROBE]: probe }, compilerOptions: { noErrorTruncation: true } }, REPO_ROOT);
	const unfit = diagnostics.length === 1 && diagnostics[0]!.file?.endsWith(PROBE) === true ? UNFIT.exec(diagnostics[0]!.message) : null;
	if (diagnostics.length > 0 && unfit === null) throw new Error(`portable misfits: the probe of ${map} fails other than by its misfits\n${diagnostics.map((d) => d.head).join('\n')}`);
	return unfit === null ? [] : [...unfit[1]!.matchAll(/"([^"]+)"/g)].map((match) => match[1]!).sort();
}

export const portableMisfits = (grammar: string): readonly string[] => {
	const dir = grammarPackageDir(grammar as GrammarName);
	return misfitsOf(grammarMapName(grammar), join(dir, 'src', PORTABLE_MAP_FILE), join(dir, 'tsconfig.json'));
};
