import { parserTablesNotice } from '../../util/generated-source.ts';
import type { FieldIdsEmitInput } from '../inputs/id-tables.ts';
import { pinnedGapsOf } from './code.ts';
import type { PinnedRustBuilders } from './engine.ts';
import type { EmitBuilt } from './index.ts';

export function emitFieldIds(builders: PinnedRustBuilders, input: FieldIdsEmitInput, pin: string): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const crate = t.qualifiedIdentifier({ name: 'sittir_core' });
	const imported = t.useDeclaration({ argument: t.qualifiedIdentifier({ qualifier: t.qualifiedIdentifier({ qualifier: crate, name: 'types' }), name: 'FieldId' }) });
	const constants = input.fields.map(({ name, id }) => t.constItem({ visibilityModifier: 'pub', name, type: 'FieldId', value: t.callExpression({ function: 'FieldId', arguments: t.arguments(t.integerLiteral(String(id))) }) }));
	const [first, ...rest] = constants;
	const separated = first === undefined ? [] : [first.$trivia.leading('\n\n'), ...rest];
	const root = t.sourceFile({ statements: [imported.$trivia.leading(t.lineComment(` ${parserTablesNotice(input.grammar)}`), '\n\n'), ...separated] });
	return { root, diagnostics: [] };
}
