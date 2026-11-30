export const CODEGEN_SWITCHES = ['SITTIR_SLOT_PRESERVATION', 'SITTIR_UNION_SLOT_ROUTING', 'SITTIR_ASSERT_UNIVERSAL_SHAPE'] as const;

export type CodegenSwitch = (typeof CODEGEN_SWITCHES)[number];

export function codegenSwitch(name: CodegenSwitch): string | undefined {
	return process.env[name];
}

export function setCodegenSwitches(): readonly (readonly [CodegenSwitch, string])[] {
	return CODEGEN_SWITCHES.flatMap((name) => {
		const value = codegenSwitch(name);
		return value === undefined ? [] : [[name, value] as const];
	});
}
