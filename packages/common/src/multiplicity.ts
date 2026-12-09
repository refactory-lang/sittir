export type Multiplicity = 'optional' | 'single' | 'array' | 'nonEmptyArray';

export function isRepeatedMultiplicity(multiplicity: unknown): multiplicity is 'array' | 'nonEmptyArray' {
	return multiplicity === 'array' || multiplicity === 'nonEmptyArray';
}

export function guaranteesOne(multiplicity: Multiplicity | undefined): boolean {
	return multiplicity === undefined || multiplicity === 'single' || multiplicity === 'nonEmptyArray';
}

export function isSingle(multiplicity: Multiplicity | undefined): multiplicity is 'single' | undefined {
	return multiplicity === undefined || multiplicity === 'single';
}
