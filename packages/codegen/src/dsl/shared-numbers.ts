import { field } from './dsl-authoring.ts';

export const decimalExponent = (digits: RegExp) =>
	seq(field('marker', choice('e', 'E')), field('exponent_sign', optional(choice('-', '+'))), field('exponent', digits));
