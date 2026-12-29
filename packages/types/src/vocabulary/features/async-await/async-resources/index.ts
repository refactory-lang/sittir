export type * from './statement.ts';

import type { AsyncAwait } from '../index.ts';
import type { ResourceStatements } from '../../resource-management/resource-statements/index.ts';

/** Asynchronous resources: a resource statement that awaits as it opens and closes what it holds. */
export interface AsyncResources extends AsyncAwait, ResourceStatements {
	readonly 'async-resources': true;
}
