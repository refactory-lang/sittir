import ast
import collections
import os
import sys
import sysconfig
import warnings

NAME_BOUND = ('__new__', '__init_subclass__', '__class_getitem__')
COMPOUND = (ast.If, ast.Try, ast.TryStar, ast.With, ast.AsyncWith, ast.For, ast.AsyncFor, ast.While, ast.Match)


def decorator_name(node):
    target = node.func if isinstance(node, ast.Call) else node
    return ast.unparse(target)


def first_parameter(function):
    arguments = function.args
    positional = arguments.posonlyargs + arguments.args
    if not positional:
        return None
    return positional[0]


def is_plain(parameter, name):
    return parameter is not None and parameter.arg == name and parameter.annotation is None


def category(function, nested):
    if nested:
        return 'R5 def under a compound statement in a class body'
    if function.name in NAME_BOUND:
        return 'R4 __new__, __init_subclass__ or __class_getitem__'
    decorators = [decorator_name(d) for d in function.decorator_list]
    first = first_parameter(function)
    if 'staticmethod' in decorators:
        return 'R3 @staticmethod'
    if 'classmethod' in decorators:
        if is_plain(first, 'cls'):
            return 'R3 @classmethod with an untyped cls'
        return 'R2 @classmethod whose first parameter is not an untyped cls'
    if is_plain(first, 'self'):
        if function.args.posonlyargs:
            return 'R1 untyped self, then a positional-only marker'
        return 'R1 untyped self'
    if first is None:
        return 'R2 no positional parameter (none, or only *args or keyword-only)'
    return 'R2 first parameter not an untyped self'


def class_methods(node):
    def walk(statements, nested):
        for statement in statements:
            if isinstance(statement, (ast.FunctionDef, ast.AsyncFunctionDef)):
                yield statement, nested
            elif isinstance(statement, COMPOUND):
                for field in ('body', 'orelse', 'finalbody'):
                    yield from walk(getattr(statement, field, None) or [], True)
                for handler in getattr(statement, 'handlers', None) or []:
                    yield from walk(handler.body, True)
                for case in getattr(statement, 'cases', None) or []:
                    yield from walk(case.body, True)

    yield from walk(node.body, False)


def main():
    warnings.simplefilter('ignore')
    root = sys.argv[1] if len(sys.argv) > 1 else sysconfig.get_paths()['stdlib']
    counts = collections.Counter()
    files = 0
    for directory, subdirectories, names in os.walk(root):
        subdirectories[:] = [d for d in subdirectories if d not in ('site-packages', 'test', 'tests')]
        for name in names:
            if not name.endswith('.py'):
                continue
            with open(os.path.join(directory, name), encoding='utf-8', errors='replace') as source:
                tree = ast.parse(source.read())
            files += 1
            for node in ast.walk(tree):
                if isinstance(node, ast.ClassDef):
                    for function, nested in class_methods(node):
                        counts[category(function, nested)] += 1
    total = sum(counts.values())
    print(f'python {sys.version.split()[0]}, {root}, {files} files (site-packages and test directories excluded)')
    for name, count in sorted(counts.items()):
        print(f'{count:7d}  {name}')
    print(f'{total:7d}  total, every method in exactly one row')


main()
