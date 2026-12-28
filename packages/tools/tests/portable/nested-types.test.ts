import { describe, expect, it } from 'vitest';
import { TSKindId as csharp } from '../../../csharp/src/kinds.ts';
import { queryPaths as csharpPaths } from '../../../csharp/src/portable/query.ts';
import { TSKindId as java } from '../../../java/src/kinds.ts';
import { queryPaths as javaPaths } from '../../../java/src/portable/query.ts';

const languages = [
	['csharp', csharpPaths, csharp.ClassDeclaration],
	['java', javaPaths, java.ClassDeclaration]
] as const;

describe.each(languages)('a type declared in a type, in %s', (_, queryPaths, classDeclaration) => {
	it('is a member, so a query for members takes it', () => {
		expect(queryPaths('declaration.member' as never)?.kinds).toContain(classDeclaration);
		expect(queryPaths('declaration.member.type' as never)?.kinds).toContain(classDeclaration);
	});
});
