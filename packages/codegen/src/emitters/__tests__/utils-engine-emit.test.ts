import { describe, expect, it } from 'vitest';
import { utilsEmitInput } from '../client-utils.ts';
import { grammarTypeMapName } from '../engine.ts';
import { emitFactories } from '../../__tests__/helpers/emit-factories.ts';
import { emitWrap } from '../../__tests__/helpers/emit-wrap.ts';
import { makeMinimalNodeMap, withGeneratedIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import { entriesOf } from './support/kind-entries.ts';

describe('utils runtime binding emission', () => {
	it('names the grammar type map the runtime is bound to', () => {
		const { nodeMap } = withGeneratedIdTables(makeMinimalNodeMap);
		expect(utilsEmitInput({ grammar: 'synth', nodeMap, kindEntries: entriesOf(nodeMap) }).typeMap).toBe(grammarTypeMapName('synth'));
	});

	it('emits factory and wrap call sites that take no engine argument', () => {
		const { nodeMap, generatedIdTables } = withGeneratedIdTables((kindEntries) => makeMinimalNodeMap(kindEntries));
		const factoriesSrc = emitFactories({ generatedIdTables, grammar: 'synth', nodeMap });
		const wrapSrc = emitWrap({ generatedIdTables, grammar: 'synth', nodeMap });

		expect(factoriesSrc).not.toContain('withMethods');
		expect(factoriesSrc).toMatch(/import \{ currentHandle[^}]*\} from '@semmetree\/common\/utils';/);
		expect(factoriesSrc).not.toContain('methodsEngine');
		expect(wrapSrc).not.toContain('withMethods');
		expect(wrapSrc).toContain('currentHandle');
		expect(wrapSrc).not.toContain('_treeEngine');
		expect(wrapSrc).toContain('inTreeEngine(tree, ');
	});
});
