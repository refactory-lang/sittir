import type { Language, LanguageAPI } from '@semmetree/types';
import type { CsharpAPI } from '@semmetree/csharp';
import type { GoAPI } from '@semmetree/go';
import type { JavaAPI } from '@semmetree/java';
import type { PythonAPI } from '@semmetree/python';
import type { RegexAPI } from '@semmetree/regex';
import type { RustAPI } from '@semmetree/rust';
import type { ScmAPI } from '@semmetree/scm';
import type { TypescriptAPI } from '@semmetree/typescript';

export interface LanguageApis {
	readonly csharp: CsharpAPI;
	readonly go: GoAPI;
	readonly java: JavaAPI;
	readonly python: PythonAPI;
	readonly regex: RegexAPI;
	readonly rust: RustAPI;
	readonly scm: ScmAPI;
	readonly typescript: TypescriptAPI;
}

export function languageByName<G extends keyof LanguageApis>(name: G): Promise<Language<LanguageApis[G]>>;
export function languageByName(name: string): Promise<Language<LanguageAPI>>;
export async function languageByName(name: string): Promise<Language<LanguageAPI>> {
	const mod = (await import(`@semmetree/${name}`)) as { readonly default?: Language<LanguageAPI> };
	if (mod.default === undefined) throw new Error(`@semmetree/${name} exports no language descriptor`);
	return mod.default;
}
