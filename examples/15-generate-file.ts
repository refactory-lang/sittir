import { writeFileSync } from 'node:fs';
import rust from '@semmetree/rust';

const rs = await rust.createEngine();

export function generateCacheModule() {
	const file = rs.build.sourceFile({
		statements: [
			rs.build.statement.struct.unit({
				visibilityModifier: 'pub',
				name: 'Cache',
			}),
			rs.build.statement.function({
				visibilityModifier: 'pub',
				name: 'new_cache',
				parameters: rs.build.parameters(),
				body: rs.build.block(),
			}),
		],
	});

	return file.$render();
}

export function saveCacheModule(path: string) {
	writeFileSync(path, generateCacheModule(), 'utf8');
	return path;
}
