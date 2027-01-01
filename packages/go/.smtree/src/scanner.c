/*
 * The external scanner of semmetree's go grammar. tree-sitter-go has none.
 *
 * accepts-invalid-syntax, `f(a\n)` (an argument_list): Go ends a line with a
 * semicolon after a name, a literal, `break`, `continue`, `fallthrough`,
 * `return`, `++`, `--`, `)`, `]` and `}`, also where no statement can end (Go
 * spec, Semicolons). Upstream takes such a line break as white space. This
 * scanner gives the terminator there, and the text is refused. Where a
 * terminator can stand it stays out, and the grammar's own token is read.
 *
 * It sees only which tokens the parser would take next. `==`, `:=` and `*=`
 * follow nothing but the end of an operand, so where one of them is valid the
 * token before ends its line. At the other places the grammar puts
 * `_ends_line`, which is never given.
 */
#include "tree_sitter/parser.h"

enum TokenType {
    // The enum mirrors the grammar's externals list, where semmetree's layout
    // kinds, never scanned, come first.
    TIGHT,
    SPACE,
    TAB,
    NEWLINE,
    BLANKLINE,
    DOUBLE_BLANKLINE,
    INDENT,
    DEDENT,
    // Never given: valid only after a token that the next one may not touch.
    LONGEST_TOKEN,
    // Never given: valid only after a token that ends its line.
    ENDS_LINE,
    // Never given: no parse goes on where only this may follow.
    REFUSED,
    LINE_BREAKS,
    EQUAL,
    DEFINE,
    TIMES_ASSIGN,
};

void *tree_sitter_go_external_scanner_create(void) { return NULL; }

void tree_sitter_go_external_scanner_destroy(void *payload) { (void)payload; }

unsigned tree_sitter_go_external_scanner_serialize(void *payload, char *buffer) {
    (void)payload;
    (void)buffer;
    return 0;
}

void tree_sitter_go_external_scanner_deserialize(void *payload, const char *buffer, unsigned length) {
    (void)payload;
    (void)buffer;
    (void)length;
}

static inline void advance(TSLexer *lexer) { lexer->advance(lexer, false); }

// Whether the line ends before the next token. A comment that holds a line
// break counts as one.
static bool line_ends(TSLexer *lexer) {
    for (;;) {
        while (lexer->lookahead == ' ' || lexer->lookahead == '\t' || lexer->lookahead == '\r') {
            advance(lexer);
        }
        if (lexer->lookahead == '\n') {
            return true;
        }
        if (lexer->lookahead != '/') {
            return false;
        }
        advance(lexer);
        if (lexer->lookahead == '/') {
            return true;
        }
        if (lexer->lookahead != '*') {
            return false;
        }
        advance(lexer);
        for (bool after_star = false; !(after_star && lexer->lookahead == '/'); advance(lexer)) {
            if (lexer->eof(lexer)) {
                return false;
            }
            if (lexer->lookahead == '\n') {
                return true;
            }
            after_star = lexer->lookahead == '*';
        }
        advance(lexer);
    }
}

bool tree_sitter_go_external_scanner_scan(void *payload, TSLexer *lexer, const bool *valid_symbols) {
    (void)payload;
    // `_refused` is valid nowhere but in error recovery, where every token is.
    if (valid_symbols[REFUSED] || valid_symbols[LINE_BREAKS]) {
        return false;
    }
    if (!valid_symbols[ENDS_LINE] && !valid_symbols[EQUAL] && !valid_symbols[DEFINE] && !valid_symbols[TIMES_ASSIGN]) {
        return false;
    }
    lexer->mark_end(lexer);
    lexer->result_symbol = LINE_BREAKS;
    return line_ends(lexer);
}
