import type { ModelSlot } from '@semmetree/model/node-model-portable';
import type { ModelNode } from '../../bindings/index.ts';

export const modelSlot = (name: string, kinds: readonly string[], extra: Partial<ModelSlot> = {}): ModelSlot => ({
	name,
	propertyName: name,
	required: true,
	multiple: false,
	storage: 'verbatim',
	kinds,
	terminals: [],
	...extra
});

export const modelNode = (kind: string, slots: readonly ModelSlot[] = []): ModelNode => ({
	kind,
	modelType: 'branch',
	unit: false,
	layout: false,
	seated: false,
	anon: false,
	hidden: false,
	clone: false,
	slots,
	subtypes: [],
	defaultSubtype: null,
	elementKinds: [],
	enumMembers: [],
	text: null,
	pattern: null,
	variantOf: null,
	splitFrom: null,
	aliasStorage: null,
	interiorPart: null,
	textLeavesThrough: [],
	shownAs: [],
	spells: []
});
