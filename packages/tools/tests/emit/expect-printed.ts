import { printValueExpression, verbatimValue } from '@semmetree/codegen/value-expression';
import { Printed, rebuildValue, type PrintContext } from '../../src/emit/factory-source.ts';

export function expectPrinted(value: Printed | string): Printed {
	if (!(value instanceof Printed)) throw new TypeError(`expected a printed call, got the bare string ${JSON.stringify(value)}`);
	return value;
}

export const printedText = (value: Printed | string): string => printValueExpression(expectPrinted(value).value);

export const rebuiltText = (value: unknown, ctx: PrintContext): string => printValueExpression(rebuildValue(value, ctx));

export const printedAs = (kindId: number, text: string, kind?: string): Printed => new Printed(kindId, verbatimValue(text), kind);

const STRING_OR_LAYOUT = /('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`)|\s+|,(?=\s*[)\]}])/g;

export const withoutLayout = (source: string): string => source.replace(STRING_OR_LAYOUT, (_layout, literal?: string) => literal ?? '');
