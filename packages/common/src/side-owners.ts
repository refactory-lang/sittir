import type { SideOwners } from './built-arena.ts';

export let owners: SideOwners | undefined;

export const readOwned = <T>(sideOwners: SideOwners | undefined, read: () => T): T => {
	const outer = owners;
	owners = sideOwners;
	try {
		return read();
	} finally {
		owners = outer;
	}
};
