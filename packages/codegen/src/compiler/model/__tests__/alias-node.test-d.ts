import { AssembledBranch } from '../node-map.ts';
import type { AssembledAlias, AssembledNode, StorageNode } from '../node-map.ts';

declare const node: AssembledNode;
declare const alias: AssembledAlias<AssembledBranch>;
declare function takesStorage(node: StorageNode): void;

// @ts-expect-error an alias is not a storage node
takesStorage(alias);
// @ts-expect-error an alias holds no shape
void alias.slots;
// @ts-expect-error a class test on a node that may be an alias must ask its storage node
void (node instanceof AssembledBranch);
declare const storage: StorageNode;
declare const value: unknown;
if (storage instanceof AssembledBranch) void storage.slots;
if (value instanceof AssembledBranch) void value.slots;
if (node.modelType === 'alias') {
	const storage: StorageNode = node.storageNode;
	void storage;
}
const branchStorage: AssembledBranch = alias.storageNode;
void branchStorage;
