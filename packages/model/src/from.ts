export interface TextKindCheck {
	readonly kind: string;
	readonly values?: readonly string[];
	readonly pattern?: RegExp;
}

export function textCheckAccepts(check: TextKindCheck, text: string): boolean {
	return check.values !== undefined ? check.values.includes(text) : check.pattern?.test(text) === true;
}
