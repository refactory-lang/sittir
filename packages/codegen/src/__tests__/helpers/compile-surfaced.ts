import { compileGrammar, type CompileGrammarConfig, type Compilation } from '../../compiler/compile.ts';
import { deriveSurface } from '../../emitters/surface/surface.ts';

export async function compileSurfaced(cfg: CompileGrammarConfig): Promise<Compilation> {
	const compilation = await compileGrammar(cfg);
	deriveSurface(compilation);
	return compilation;
}
