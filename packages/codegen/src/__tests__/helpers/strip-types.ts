import * as nodeModule from 'node:module';

interface BunTranspiler {
	readonly Transpiler: new (options: { readonly loader: 'ts'; readonly deadCodeElimination: false }) => {
		transformSync(source: string): string;
	};
}

export function stripTypes(source: string): string {
	const { Bun } = globalThis as { readonly Bun?: BunTranspiler };
	if (Bun === undefined) return nodeModule.stripTypeScriptTypes(source);
	return new Bun.Transpiler({ loader: 'ts', deadCodeElimination: false }).transformSync(source);
}
