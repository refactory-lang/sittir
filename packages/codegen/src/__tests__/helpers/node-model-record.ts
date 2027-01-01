import type { NodeModelRecord, NodeModelSlot } from '@semmetree/model/node-model';

interface ValueSketch {
	readonly kind: 'node-ref' | 'terminal';
	readonly multiplicity?: string;
	readonly [member: string]: unknown;
}

export interface SlotSketch {
	readonly name: string;
	readonly accessor?: string;
	readonly storage?: string;
	readonly values?: readonly ValueSketch[];
	readonly [member: string]: unknown;
}

interface NodeSketch {
	readonly kind: string;
	readonly modelType?: string;
	readonly slots?: readonly SlotSketch[];
	readonly [member: string]: unknown;
}

export function modelSlot({ name, accessor, storage, values = [], ...rest }: SlotSketch): NodeModelSlot {
	return {
		name,
		propertyName: accessor ?? name,
		required: false,
		multiple: false,
		nonEmpty: false,
		...(storage === undefined ? {} : { storageInfo: storage }),
		...rest,
		values: values.map(({ multiplicity = 'single', ...value }) => ({ multiplicity, ...value }))
	} as unknown as NodeModelSlot;
}

export function modelRecord({ nodes, ...rest }: { readonly nodes: readonly NodeSketch[]; readonly [member: string]: unknown }): NodeModelRecord {
	return {
		name: 'test',
		root: null,
		polymorphVariants: {},
		fieldAliasMap: {},
		displayUnions: {},
		spelledTrivia: null,
		fixedNameLiterals: {},
		reservedWordsets: {},
		relaxedKeywords: {},
		...rest,
		nodes: nodes.map(({ slots, modelType = 'branch', ...node }) => ({
			typeName: node.kind,
			modelType,
			...node,
			...(slots === undefined ? {} : { slots: slots.map(modelSlot) })
		}))
	} as unknown as NodeModelRecord;
}
