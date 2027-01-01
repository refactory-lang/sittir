import { BLANK_KIND_ID } from '@semmetree/model/blank-arm';

export { BLANK_KIND_ID };

export function blankArmStored<T>(value: T | null): T | typeof BLANK_KIND_ID {
	return value === null ? BLANK_KIND_ID : value;
}

export function blankArmRead<T>(value: T): Exclude<T, typeof BLANK_KIND_ID> | null {
	return value === BLANK_KIND_ID ? null : (value as Exclude<T, typeof BLANK_KIND_ID>);
}
