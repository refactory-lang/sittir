export { generate } from './generate.ts';
export type { GenerateConfig, GeneratedFiles } from './generate.ts';

export {
	runCodegen,
	runFullRegen,
	runStandaloneSteps,
	runCodegenCli,
	runGrammarDiagnosticsPreflight,
	type CodegenOptions
} from './run-codegen.ts';

export { parseTypeCheckDiagnostics, probeDiagnostics, tsrsDiagnostics, typeCheckOutput, type TypeCheckDiagnostic, type TypeCheckProbe } from './typecheck.ts';
export type { PortableMapOutput } from './emitters/overlays/portable/portable-map.ts';
export { exactSetsOf, rawGroupOf, type ExactArms, type ExactSet, type ExactSets, type ExactSlots, type RawArm, type RawReason } from './emitters/overlays/portable/exact.ts';
export { grammarMapName } from './emitters/overlays/portable/grammar-map.ts';
export { assertBunFloor } from './transpile/tree-sitter-cli.ts';
