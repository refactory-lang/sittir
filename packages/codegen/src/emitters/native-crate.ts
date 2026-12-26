import { asciiJson } from '../util/generated-source.ts';
import { grammarDisplayName } from '../grammars.ts';
import { BUN_ENGINES, NATIVE_NAPI_CONFIG, NATIVE_TARGETS, NODE_ENGINES, nativeBinaryName, nativePlatformPackage, type GrammarName } from '@sittir/model/grammars';
import { NATIVE_PROFILE_FLAGS, type NativeProfile } from '@sittir/model/native-binary-freshness';
import type { NativeCrateEmitInput } from './inputs/native-modules.ts';
import { TRIVIA_NODE } from './render-module.ts';

export const NATIVE_RENDER_NODE_ABI = 28;

export interface NativeCrateFile {
	readonly path: string;
	readonly contents: string;
}

const json = (value: unknown): string => `${asciiJson(value, '\t')}\n`;

const buildNative = (grammar: GrammarName, profile: NativeProfile): string =>
	['tsx ../../../scripts/build-native.mts', grammar, ...NATIVE_PROFILE_FLAGS[profile]].join(' ');

export const nativeCrateInput = (name: GrammarName, parserName: string): NativeCrateEmitInput => ({
	name,
	parserName,
	displayName: grammarDisplayName(name),
	renderNodeAbi: NATIVE_RENDER_NODE_ABI,
	triviaType: TRIVIA_NODE
});

export function nativeCrateFiles(name: GrammarName, parserName: string = name): NativeCrateFile[] {
	const v = { name, parserName, Name: grammarDisplayName(name) };
	return [
		{
			path: 'Cargo.toml',
			contents: `[package]
name = "sittir-${v.name}"
version.workspace = true
edition.workspace = true
rust-version.workspace = true
license.workspace = true
repository.workspace = true
description = "napi-rs binding for the sittir Rust engine, ${v.Name} grammar."

[lib]
crate-type = ["cdylib", "rlib"]

[features]
default = ["napi-bindings"]
napi-bindings = ["dep:napi", "dep:napi-derive", "sittir-core/napi-bindings"]
arena = ["sittir-core/arena"]

[dependencies]
sittir-core = { path = "../sittir-core" }
sittir-engine = { workspace = true }
napi = { workspace = true, features = ["serde-json"], optional = true }
napi-derive = { workspace = true, optional = true }
serde = { workspace = true }
serde_json = { workspace = true }
tree-sitter-language = { workspace = true }

[build-dependencies]
napi-build = { workspace = true }
cc = { workspace = true }

[lints]
workspace = true
`
		},
		{
			path: 'package.json',
			contents: json({
				name: `sittir-${v.name}`,
				private: true,
				description: `Grammar-local Rust / napi-rs engine for @sittir/${v.name}.`,
				keywords: ['n-api', 'napi', 'native', v.name, 'sittir', 'tree-sitter'].sort(),
				homepage: 'https://github.com/refactory-lang/sittir#readme',
				license: 'MIT',
				author: 'Pradeep Mouli',
				repository: {
					type: 'git',
					url: 'https://github.com/refactory-lang/sittir.git',
					directory: `rust/crates/sittir-${v.name}`
				},
				scripts: {
					build: buildNative(v.name, 'release'),
					'build:debug': buildNative(v.name, 'dev'),
					'build:gate': buildNative(v.name, 'gate')
				},
				devDependencies: { '@napi-rs/cli': 'catalog:' },
				engines: { bun: BUN_ENGINES, node: NODE_ENGINES }
			})
		},
		{
			path: NATIVE_NAPI_CONFIG,
			contents: json({
				binaryName: nativeBinaryName(v.name),
				packageName: nativePlatformPackage(v.name),
				targets: [...NATIVE_TARGETS]
			})
		},
	];
}
