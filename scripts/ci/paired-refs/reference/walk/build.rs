// Compiles one grammar's parser from the measured tree (SMTREE_SRC, that
// grammar's .smtree/src) the way its semmetree crate's build script does: C11, the
// source directory on the include path, the scanner beside the parser. A
// generated shim gives the binary one entry point, semmetree_walk_language, so the
// binary's code is the same for every grammar. The parser names its language
// function after grammar.json's name, which is not always SMTREE_GRAMMAR, the
// name semmetree knows the grammar by (csharp's is c_sharp).
fn main() {
    let var = |name: &str| std::env::var_os(name).unwrap_or_else(|| panic!("{name} is not set"));
    let src = std::path::PathBuf::from(var("SMTREE_SRC"));
    var("SMTREE_GRAMMAR");
    let grammar_json = src.join("grammar.json");
    let grammar: serde_json::Value = serde_json::from_slice(&std::fs::read(&grammar_json).expect("grammar.json")).expect("grammar.json is JSON");
    let name = grammar["name"].as_str().expect("grammar.json names its grammar");
    let shim = std::path::PathBuf::from(var("OUT_DIR")).join("semmetree_walk_language.c");
    std::fs::write(&shim, format!("const void *tree_sitter_{name}(void);\nconst void *semmetree_walk_language(void) {{ return tree_sitter_{name}(); }}\n")).expect("the shim");
    let mut build = cc::Build::new();
    build.std("c11").include(&src).flag_if_supported("-Wno-unused-value").flag_if_supported("-Wno-unused-parameter").file(src.join("parser.c")).file(&shim);
    let scanner = src.join("scanner.c");
    if scanner.exists() {
        build.file(&scanner);
    }
    build.compile("semmetree-walk-parser");
    println!("cargo:rerun-if-env-changed=SMTREE_SRC");
    println!("cargo:rerun-if-env-changed=SMTREE_GRAMMAR");
    println!("cargo:rerun-if-changed={}", grammar_json.display());
    println!("cargo:rerun-if-changed={}", src.join("parser.c").display());
    println!("cargo:rerun-if-changed={}", scanner.display());
}
