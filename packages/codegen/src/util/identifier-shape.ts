import { asciiJson } from './generated-source.ts';

const ASCII_IDENTIFIER_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function isAsciiIdentifier(value: string): boolean {
	return ASCII_IDENTIFIER_RE.test(value);
}

const IDENT_RE = /^[A-Za-z_$][\w$]*$/;

export function isValidIdent(s: string): boolean {
	return IDENT_RE.test(s);
}

export function quoteKey(key: string): string {
	return isValidIdent(key) ? key : asciiJson(key);
}
