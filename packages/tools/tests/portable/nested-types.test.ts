import { expect, it } from 'vitest';
import { TSKindId } from '../../../csharp/src/kinds.ts';
import { queryPaths } from '../../../csharp/src/portable/query.ts';

it('a type declared in a C# type is a member, so a query for members takes it', () => {
	expect(queryPaths('declaration.member' as never)?.kinds).toContain(TSKindId.ClassDeclaration);
	expect(queryPaths('declaration.member.type' as never)?.kinds).toContain(TSKindId.ClassDeclaration);
});
