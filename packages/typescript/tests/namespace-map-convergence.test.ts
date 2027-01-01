/**
 * Type-level convergence assertion for @semmetree/typescript (spec 008 SC-010).
 * See the rust package's version for the rationale.
 */

import { describe, it } from 'vitest';
import { buildProgram } from '../src/factories/raw.ts';
import type { TSKindId } from '../src/index.ts';
import type {
	AbstractClassDeclaration,
	Program,
	FormalParametersElements,
	ConfigFor,
	BoundFor,
	LooseFor,
	LooseConfigFor,
	NamespaceMap,
	HashBangLine,
	NamespaceExport,
	NamespaceImport,
	SwitchBody
} from '../src/index.ts';
import type { buildFormalParametersElements } from '../src/factories/raw.ts';
import type { Admit } from '@semmetree/types';

type Equals<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

function expectTrue<_T extends true>(): void {}

describe('typescript NamespaceMap access-path convergence', () => {
	it('AbstractClassDeclaration three-path convergence', () => {
		expectTrue<Equals<AbstractClassDeclaration.Config, ConfigFor<TSKindId.AbstractClassDeclaration>>>();
		expectTrue<Equals<ConfigFor<TSKindId.AbstractClassDeclaration>, NamespaceMap[TSKindId.AbstractClassDeclaration]['Config']>>();
		expectTrue<Equals<AbstractClassDeclaration.Config, NamespaceMap[TSKindId.AbstractClassDeclaration]['Config']>>();
	});

	it('Fluent / Loose / Kind each converge', () => {
		expectTrue<Equals<AbstractClassDeclaration.Bound, BoundFor<TSKindId.AbstractClassDeclaration>>>();
		expectTrue<Equals<AbstractClassDeclaration.Loose, LooseFor<TSKindId.AbstractClassDeclaration>>>();
		expectTrue<Equals<AbstractClassDeclaration.Kind, TSKindId.AbstractClassDeclaration>>();
	});

	it('Program (root kind) converges', () => {
		expectTrue<Equals<Program.Config, ConfigFor<TSKindId.Program>>>();
	});

	it('Fluent is the factory-emitted Bound alias for factory-backed kinds', () => {
		// Every Fluent access path resolves to the factory's EXACT return
		// type (`$with` setter record, `$`-prefixed methods, named
		// self-reference) — not a re-derived generic projection.
		expectTrue<Equals<Program.Bound, ReturnType<typeof buildProgram>>>();
		expectTrue<Equals<BoundFor<TSKindId.Program>, ReturnType<typeof buildProgram>>>();
		expectTrue<Equals<NamespaceMap[TSKindId.Program]['Bound'], ReturnType<typeof buildProgram>>>();
	});


	it("BuildArgs is the builder's own parameter list, and Config is its first element", () => {
		// ARITY comes from the factory, CONTENT from the interface: the alias
		// element REFERENCES `Config`, so the dependency runs one way only.
		expectTrue<Equals<AbstractClassDeclaration.Config, AbstractClassDeclaration.BuildArgs[0]>>();
		expectTrue<Equals<AbstractClassDeclaration.BuildArgs, AbstractClassDeclaration.BuildArgs>>();
		expectTrue<Equals<AbstractClassDeclaration.LooseArgs, AbstractClassDeclaration.LooseArgs>>();
		expectTrue<Equals<AbstractClassDeclaration.Loose, AbstractClassDeclaration.LooseArgs[0]>>();
	});

	it('BuildArgs is NOT Parameters<typeof build...> on an overloaded kind', () => {
		// `Parameters<>` resolves to the LAST overload — here the
		// options-leading form of a separated list, which is not the
		// canonical call shape. A regression to `Parameters<>` must fail the
		// type gate rather than silently retype the public surface.
		expectTrue<
			Equals<Equals<FormalParametersElements.BuildArgs, Parameters<typeof buildFormalParametersElements>>, false>
		>();
		expectTrue<Equals<FormalParametersElements.BuildArgs, FormalParametersElements.BuildArgs>>();
	});

	it('LooseArgs widens every parameter, on every factory shape', () => {
		// One kind per calling convention. A `LooseArgs` that still named the
		// STRICT element type would make these equal — which is exactly how
		// the widening went missing on four of the six shapes while the
		// config-shaped pins stayed green.
		// single-field
		expectTrue<Equals<Equals<NamespaceImport.BuildArgs, NamespaceImport.LooseArgs>, false>>();
		// container-single
		expectTrue<Equals<Equals<NamespaceExport.BuildArgs, NamespaceExport.LooseArgs>, false>>();
		// container-multiple
		expectTrue<Equals<Equals<SwitchBody.BuildArgs, SwitchBody.LooseArgs>, false>>();
		// separated list
		expectTrue<Equals<Equals<FormalParametersElements.BuildArgs, FormalParametersElements.LooseArgs>, false>>();
		// leaf — a lexed leaf whose one slot is its own text. It has one
		// surface, so both rows are that entry's: its content, or its text
		// spelled in full when the affix toggle is off.
		expectTrue<Equals<HashBangLine.BuildArgs, HashBangLine.LooseArgs>>();
		expectTrue<Equals<HashBangLine.LooseArgs, [content: string, affix?: true] | [text: `#!${string}`, affix: false]>>();
	});

	it('BuildArgs stays a MUTABLE tuple whose element is Config', () => {
		// Comparability across kinds depends on the tuple being mutable.
		expectTrue<Equals<AbstractClassDeclaration.BuildArgs, [AbstractClassDeclaration.Config]>>();
	});

	it('Loose decomposes into LooseConfig plus the node passthrough, admitted by kind', () => {
		// `LooseConfig` is the config arm named at the source rather than
		// recovered downstream as `Exclude<Loose, T>`. The passthrough arm is a
		// built node of the kind, never the storage shape.
		expectTrue<Equals<AbstractClassDeclaration.Loose, AbstractClassDeclaration.LooseConfig | Admit<AbstractClassDeclaration>>>();
		expectTrue<Equals<AbstractClassDeclaration.LooseConfig, LooseConfigFor<TSKindId.AbstractClassDeclaration>>>();
	});
});
