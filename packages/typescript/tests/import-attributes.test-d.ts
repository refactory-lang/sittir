import { ir } from '../src/ir.ts';

const value = ir.string.double('"json"');

export const byName = ir.importAttributeElements(ir.pair({ key: ir.identifier('type'), value }));
export const withDefault = ir.importAttribute(ir.importAttributeElements(ir.pair({ key: ir.identifier('type'), value })));
export const empty = [ir.importAttribute(), ir.importAttribute.with(), ir.importAttribute.assert()];
export const several = [ir.importAttribute([ir.pair({ key: ir.identifier('a'), value }), ir.pair({ key: ir.identifier('b'), value })]), ir.importAttribute.with([ir.pair({ key: ir.identifier('a'), value }), ir.pair({ key: ir.identifier('b'), value })])];
// @ts-expect-error several attributes stand in a list, since the second argument is the options
export const spread = ir.importAttribute.with(ir.pair({ key: ir.identifier('a'), value }), ir.pair({ key: ir.identifier('b'), value }));

export const byString = ir.importAttributeElements(ir.pair({ key: value, value }));

// @ts-expect-error an import attribute's name is an identifier or a string: tsc refuses a number (TS1478)
export const byNumber = ir.importAttributeElements(ir.pair({ key: ir.number('1'), value }));
// @ts-expect-error tsc refuses a computed name there too
export const byComputedName = ir.importAttributeElements(ir.pair({ key: ir.computedPropertyName(ir.identifier('k')), value }));
// @ts-expect-error its value is a string: tsc refuses another expression (TS2858)
export const ofNumber = ir.importAttributeElements(ir.pair({ key: ir.identifier('type'), value: ir.number('1') }));
