# C#'s base list: which entry is the class

**Question.** `class A : X, Y { }` doesn't say whether `X` is a class or an interface. Can the grammar put it into `extends` or `implements`?

**Answer.** Every entry but the first is an interface, and an entry with arguments is the base class: the compiler enforces both. Only a first entry without arguments is open. Its name tells it by convention, and that is wrong for 7 of 9,742 classes. The rule is in the [bindings spec](../../specs/2026-09-13-bindings-and-vocabulary-design.md#1-two-apis-and-the-map-between-them), and the [kind names plan](../../plans/2027-01-01-kind-names.md) builds it.

## What the compiler enforces

Roslyn 5.12.0 (`csc` of the .NET SDK 11.0.101) on one file each, all warnings on:

| source | Roslyn |
| --- | --- |
| `interface Foo { } class A : Foo { }` | accepted, no warning |
| `class IBar { } class A : IBar { }` | accepted, no warning |
| `class B { } class A : System.IDisposable, B { … }` | CS1722, the base class must come before any interfaces |
| `class B { } class C { } class A : B, C { }` | CS1721, no two base classes |
| `interface I { } class A(int x) : I(x) { }` | CS8861, unexpected argument list |
| `interface I { } class B { } class A(int x) : B, I(x) { }` | CS1003, a syntax error at the `(` |
| `class B { } struct S : B { }` | CS0527, not an interface |

The analyzer's rule for the prefix, [CA1715](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1715), is off by default.

## How often the name is wrong

`python3 -I first-base.py <folder> runtime jellyfin efcore`, over dotnet/runtime at a3b5de2de (the reference sources, `src/libraries/*/ref`), jellyfin/jellyfin at 208076efc and dotnet/efcore at 3ee9c3f6a:

| | classes |
| --- | --- |
| with a base list | 11,915 |
| arguments on the first entry, so a class for certain | 1,953 |
| first entry without arguments, declared in these sources as a class or an interface | 9,742 (7,489 classes, 2,253 interfaces) |
| `I` and a capital means an interface: wrong | 10 (`IOException` 8 times, `IPAddressInformation` twice) |
| a name that starts with exactly two capitals, the first an `I`, means an interface: wrong | 7 (`IXPathNavigable`, `ITVSeriesManager`, five `ICSharp…`) |
| the first entry is always the class: wrong | 2,253 |

The other 220 first entries are declared as both or as neither, and aren't counted. The script reads text and no syntax tree. Three code bases with one house style each aren't all of C#: code that doesn't follow the convention is wrong more often.

The second pattern is the one taken (the user, 2027-01-01: "I would say interfaces have exactly two capitals"). All it gets wrong are interfaces whose name goes on with a capital. No class was taken for an interface.

## The rule in a grammar

`grammar.js` is a small grammar with the rule, the test on the name standing on `extends` alone. tree-sitter 0.27.1 generates it without a conflict (89 states, as many as with the test on `implements`). `lines.txt` reads as it should:

| line | `extends` | `implements` |
| --- | --- | --- |
| `class A : B, I, IFoo { }` | `B` | `I`, `IFoo` |
| `class A : IFoo { }` | | `IFoo` |
| `class A : IOException, IFoo { }` | `IOException` | `IFoo` |
| `class A : IList<int>, IFoo { }` | | `IList<int>`, `IFoo` |
| `class A : System.IDisposable { }` | | `System.IDisposable` |
| `class A : System.IO.Stream, IFoo { … }` | `System.IO.Stream` | `IFoo` |
| `class A(int x) : B(x), IFoo ;` | `B` | `IFoo` |
| `class A(int x) : IFoo(x), IOThing ;` | `IFoo` | `IOThing` |
| `class A : Base<IFoo> { }` | `Base<IFoo>` | |
| `class A : I { }`, `class A : Item { }` | `I`, `Item` | |

**Not checked:** the rule in the whole C# grammar, where keywords are taken out of the word token.
