/*
 * tree-sitter-typescript 0.23.2 common/scanner.h, MIT licence,
 * Copyright (c) 2017 Max Brunsfeld.
 *
 * One change: scan_automatic_semicolon scans through a comment on the line
 * where the scan starts, as tree-sitter-javascript 0.25.0's scanner does in
 * the same loop (src/scanner.c, scan_automatic_semicolon, the lookahead '/'
 * branch; MIT licence, Copyright (c) 2014 Max Brunsfeld), so the semicolon
 * lands before a same-line comment, not after it. A comment never
 * accepts the semicolon by itself, as javascript's comment_condition branch
 * does: the first character of the next line still decides, so a union that
 * continues with `|` on the next line stays one type.
 *
 * 2. misreads-valid-syntax, `let\nx = 1;` (a lexical_declaration): upstream
 *    reads `let` as an identifier and inserts a semicolon. The grammar places
 *    the never-emitted external `_after_let` after `let`; where it is valid,
 *    no semicolon is inserted before a line that starts a binding.
 *
 * 3. rejects-valid-syntax, `type F = ({a\n}: Foo) => T;` (an object_pattern),
 *    and misreads-valid-syntax, `c ? () => { return } : b` (a
 *    ternary_expression): upstream inserts no automatic semicolon before a `}`
 *    on the same line and a `:` after it, whatever the `}` closes. The
 *    separator an object type takes before its `}` is a token of its own here,
 *    `_type_member_automatic_semicolon`. Only it is withheld before `}` and
 *    `:`, on the same line or the next, so those braces read as an object
 *    pattern; a statement before `}` always gets its semicolon.
 *
 * 4. rejects-valid-syntax, a NUL character in a template's text (a
 *    template_string): upstream ends the text at any character 0. Here only
 *    the end of the file does.
 *
 * 5. rejects-valid-syntax, `type T = {\n<A>(): A\n<B>(): B\n}` (an
 *    object_type), and misreads-valid-syntax, `type T = {\nm\n(): A\n}` (a
 *    method_signature): upstream never inserts a semicolon before a `<` on the
 *    next line, and always does before a `(` in a type. The grammar places the
 *    never-emitted external `_after_member_name` where a member may end after
 *    its name; only there do `<` and `(` continue the member. Elsewhere in a
 *    type both start the next one.
 *
 * 6. rejects-valid-syntax, `interface I<out T> {}` (a type_parameter):
 *    `_out_modifier` is the word `out` with a name after it. Any other `out`
 *    is the type parameter's own name.
 *
 * 7. rejects-valid-syntax, `interface I {\na: string\nin_x: number\n}` (an
 *    object_type): upstream takes `in_x`, `in1` and `instanceof_x` for the
 *    operators `in` and `instanceof`. A word here ends where a name does, and
 *    is an operator only where a binary operator can follow; a member may be
 *    named `in`.
 *
 * 8. rejects-valid-syntax, two statements on one line with a block comment
 *    between them that holds a line break (a program): upstream gives no
 *    semicolon for that line break.
 *
 * 9. accepts-invalid-syntax, `(a)\n=> a` (an arrow_function), and
 *    `throw\nx;` (a throw_statement); misreads-valid-syntax,
 *    `return\n+x;` (a return_statement). A line break before `=>` is a token
 *    of its own, `_line_break_before_arrow`, and the grammar lets only the
 *    never-emitted external `_refused` follow it. After `throw` and `return`
 *    it places the never-emitted `_no_line_break`: where that is valid, any
 *    line break ends the statement, and a `throw` needs its value.
 *
 * 10. rejects-valid-syntax, `x = a?.5:b;` (a ternary_expression): upstream
 *     takes every `?.` for optional chaining, also before a digit.
 *
 * 11. accepts-invalid-syntax, `export type\nT = U;` (a
 *     type_alias_declaration): after `type`, `interface`, `namespace`,
 *     `module`, `asserts`, `async` and the modifiers of a class, a parameter
 *     or a type parameter the grammar places the never-emitted
 *     `_name_on_line`. Where it is valid, a name on the next line gets a
 *     semicolon before it as it does after any statement, and where no
 *     statement can end the text is refused. Anything but a name goes on:
 *     `type\n= 1` assigns to a variable named `type`.
 *
 * 12. accepts-invalid-syntax, `f(a\nas T);` (an as_expression) and
 *     `function f(a: T\n[]) {}` (an array_type): no line break stands before
 *     `++`, `--`, `as`, `satisfies` and the `!` after an expression, nor
 *     before the `[`, `<` and `extends` after a type. Where a statement
 *     can end, the semicolon already ends it there. Elsewhere the same
 *     semicolon refuses the text. The grammar places the never-emitted
 *     `_type_suffix_on_line` after a type; an expression is known by the
 *     binary operator that can follow, and where the parser can't tell the
 *     two apart yet, `[` and `<` go on. The grammar places `_on_any_line`
 *     where another reading of the same place takes the break: after a name
 *     in a heritage clause, the names `infer` and a type parameter declare
 *     (`<T\nextends U>(x: T) => x`) and the type operator `readonly`. The `?`
 *     of an optional tuple member is still taken from the next line: a marker
 *     for it alone would add 4% to the parser.
 */
#include "tree_sitter/parser.h"

#include <string.h>
#include <wctype.h>

enum TokenType {
    AUTOMATIC_SEMICOLON,
    TEMPLATE_CHARS,
    TERNARY_QMARK,
    HTML_COMMENT,
    LOGICAL_OR,
    ESCAPE_SEQUENCE,
    REGEX_PATTERN,
    JSX_TEXT,
    FUNCTION_SIGNATURE_AUTOMATIC_SEMICOLON,
    ERROR_RECOVERY,
    // The enum mirrors the grammar's externals list, where semmetree's layout
    // kinds, never scanned, precede the markers this copy reads.
    TIGHT,
    SPACE,
    TAB,
    NEWLINE,
    BLANKLINE,
    DOUBLE_BLANKLINE,
    INDENT,
    DEDENT,
    // Never emitted: valid only where the parser has just read `let`.
    AFTER_LET,
    // The separator after an object type's last member, before its `}`.
    TYPE_MEMBER_AUTOMATIC_SEMICOLON,
    // Never emitted: valid only where the parser has just read a member's name.
    AFTER_MEMBER_NAME,
    // `out` before a type parameter's name.
    OUT_MODIFIER,
    // Never emitted: no parse goes on where only this may follow.
    REFUSED,
    // Never emitted: valid only where a line break ends the statement.
    NO_LINE_BREAK,
    // The line break before an arrow function's `=>`, which no parse goes on
    // after.
    LINE_BREAK_BEFORE_ARROW,
    // Never emitted: valid only where a name after a line break belongs to the
    // next statement.
    NAME_ON_LINE,
    // Never emitted: valid only after a type that `[`, `<` or `extends` can go
    // on with.
    TYPE_SUFFIX_ON_LINE,
    // Never emitted: valid only where the next token may stand on any line,
    // although another reading of the same place forbids it.
    ON_ANY_LINE,
};

static void advance(TSLexer *lexer) { lexer->advance(lexer, false); }

static void skip(TSLexer *lexer) { lexer->advance(lexer, true); }

static bool scan_template_chars(TSLexer *lexer) {
    lexer->result_symbol = TEMPLATE_CHARS;
    for (bool has_content = false;; has_content = true) {
        lexer->mark_end(lexer);
        switch (lexer->lookahead) {
            case '`':
                return has_content;
            case '\0':
                if (lexer->eof(lexer)) {
                    return false;
                }
                advance(lexer);
                break;
            case '$':
                advance(lexer);
                if (lexer->lookahead == '{') {
                    return has_content;
                }
                break;
            case '\\':
                return has_content;
            default:
                advance(lexer);
        }
    }
}

// The line terminators of ECMAScript.
static inline bool ends_line(int32_t c) { return c == '\n' || c == '\r' || c == 0x2028 || c == 0x2029; }

static inline bool is_white_space(int32_t c) { return iswspace(c) || ends_line(c); }

static bool pass_whitespace_and_comments(TSLexer *lexer, void (*pass)(TSLexer *), bool *scanned_comment,
                                         bool *line_break) {
    for (;;) {
        while (is_white_space(lexer->lookahead)) {
            *line_break |= ends_line(lexer->lookahead);
            pass(lexer);
        }

        if (lexer->lookahead == '/') {
            pass(lexer);

            if (lexer->lookahead == '/') {
                pass(lexer);
                while (lexer->lookahead != 0 && !ends_line(lexer->lookahead)) {
                    pass(lexer);
                }
                *scanned_comment = true;
            } else if (lexer->lookahead == '*') {
                pass(lexer);
                *scanned_comment = true;
                while (lexer->lookahead != 0) {
                    *line_break |= ends_line(lexer->lookahead);
                    if (lexer->lookahead == '*') {
                        pass(lexer);
                        if (lexer->lookahead == '/') {
                            pass(lexer);
                            break;
                        }
                    } else {
                        pass(lexer);
                    }
                }
            } else {
                return false;
            }
        } else {
            return true;
        }
    }
}

static bool scan_whitespace_and_comments(TSLexer *lexer, bool *scanned_comment, bool *line_break) {
    return pass_whitespace_and_comments(lexer, skip, scanned_comment, line_break);
}

// The words ECMAScript reserves, which no binding can be named.
static const char *const RESERVED_WORDS[] = {
    "break",    "case",   "catch",    "class",   "const",      "continue", "debugger", "default", "delete",
    "do",       "else",   "enum",     "export",  "extends",    "false",    "finally",  "for",     "function",
    "if",       "import", "in",       "instanceof", "new",     "null",     "return",   "super",   "switch",
    "this",     "throw",  "true",     "try",     "typeof",     "var",      "void",     "while",   "with",
};

// A character past ASCII that is not a space can only start or continue a name
// here, whatever `iswalnum` says of it.
static bool is_identifier_part(int32_t c) { return iswalnum(c) || c == '_' || c == '$' || c == '\\' || (c > 127 && !iswspace(c)); }

enum AfterLet {
    BINDING,          // a pattern, or a name a binding can take
    RESERVED_OPERATOR, // `in` or `instanceof`, which continue the expression
    RESERVED_OTHER,   // any other reserved word
    NOT_A_WORD,       // nothing was read
};

// What follows `let`. Reads past a word, which the caller's marked end leaves
// unconsumed.
static enum AfterLet read_after_let(TSLexer *lexer) {
    if (lexer->lookahead == '{' || lexer->lookahead == '[') {
        return BINDING;
    }
    if (iswdigit(lexer->lookahead) || !is_identifier_part(lexer->lookahead)) {
        return NOT_A_WORD;
    }
    char word[11]; // the longest reserved word, "instanceof", and its end
    unsigned length = 0;
    while (is_identifier_part(lexer->lookahead)) {
        if (length + 1 >= sizeof(word) || lexer->lookahead > 127) {
            return BINDING;
        }
        word[length++] = (char)lexer->lookahead;
        skip(lexer);
    }
    word[length] = '\0';
    if (strcmp(word, "in") == 0 || strcmp(word, "instanceof") == 0) {
        return RESERVED_OPERATOR;
    }
    for (unsigned i = 0; i < sizeof(RESERVED_WORDS) / sizeof(RESERVED_WORDS[0]); i++) {
        if (strcmp(word, RESERVED_WORDS[i]) == 0) {
            return RESERVED_OTHER;
        }
    }
    return BINDING;
}

// Automatic semicolon insertion breaks detection of object patterns in a typed
// context:
//   type F = ({a}: {a: number}) => number;
// Therefore, an object type's last member takes no automatic semicolon before a
// `}` followed by typing.
static bool scan_semicolon_before_brace(TSLexer *lexer, const bool *valid_symbols) {
    if (!valid_symbols[TYPE_MEMBER_AUTOMATIC_SEMICOLON] || valid_symbols[ERROR_RECOVERY]) {
        return true;
    }
    lexer->result_symbol = TYPE_MEMBER_AUTOMATIC_SEMICOLON;
    do {
        skip(lexer);
    } while (iswspace(lexer->lookahead));
    if (lexer->lookahead == ':') {
        return valid_symbols[LOGICAL_OR]; // Don't return false if we're in a ternary by checking if || is valid
    }
    return true;
}

static bool scan_automatic_semicolon(TSLexer *lexer, const bool *valid_symbols, bool *scanned_comment) {
    lexer->result_symbol = AUTOMATIC_SEMICOLON;
    lexer->mark_end(lexer);

    bool line_break = false;
    while (!line_break) {
        if (lexer->lookahead == 0) {
            return true;
        }
        if (lexer->lookahead == '}') {
            return scan_semicolon_before_brace(lexer, valid_symbols);
        }
        if (lexer->lookahead == '/') {
            skip(lexer);
            if (lexer->lookahead == '/') {
                while (lexer->lookahead != 0 && !ends_line(lexer->lookahead)) {
                    skip(lexer);
                }
            } else if (lexer->lookahead == '*') {
                skip(lexer);
                for (;;) {
                    if (lexer->lookahead == 0) {
                        return false;
                    }
                    line_break |= ends_line(lexer->lookahead);
                    if (lexer->lookahead == '*') {
                        skip(lexer);
                        if (lexer->lookahead == '/') {
                            skip(lexer);
                            break;
                        }
                    } else {
                        skip(lexer);
                    }
                }
            } else {
                return false;
            }
            *scanned_comment = true;
            continue;
        }
        if (!is_white_space(lexer->lookahead)) {
            return false;
        }
        line_break = ends_line(lexer->lookahead);
        skip(lexer);
    }

    bool at_token = scan_whitespace_and_comments(lexer, scanned_comment, &line_break);
    if (valid_symbols[NO_LINE_BREAK] && !valid_symbols[ERROR_RECOVERY]) {
        return true;
    }
    if (!at_token) {
        return false;
    }

    // `let` followed by a binding on the next line is a declaration, so the
    // identifier reading gets no semicolon there.
    if (valid_symbols[AFTER_LET] && !valid_symbols[ERROR_RECOVERY]) {
        switch (read_after_let(lexer)) {
            case BINDING:
            case RESERVED_OPERATOR:
                return false;
            case RESERVED_OTHER:
                return true;
            case NOT_A_WORD:
                break;
        }
    }

    switch (lexer->lookahead) {
        case '}':
            return scan_semicolon_before_brace(lexer, valid_symbols);

        case '`':
        case ',':
        case '.':
        case ';':
        case '*':
        case '%':
        case '>':
        case '?':
        case '^':
        case '|':
        case '&':
        case '/':
        case ':':
            return false;

        case '{':
            if (valid_symbols[FUNCTION_SIGNATURE_AUTOMATIC_SEMICOLON]) {
                return false;
            }
            break;

            // Don't insert a semicolon before a '[', '(' or '<', unless we're parsing
            // a type. Detect whether we're parsing a type or an expression using
            // the validity of a binary operator token. After a member's name, '('
            // and '<' start the signature of a method of that name.
        case '(':
        case '<':
            if (valid_symbols[AFTER_MEMBER_NAME]) {
                return false;
            }
            // fall through
        case '[':
            if (valid_symbols[LOGICAL_OR]) {
                return false;
            }
            break;

            // No line break may come before `=>`.
        case '=':
            skip(lexer);
            return lexer->lookahead == '>';

            // Insert a semicolon before `--` and `++`, but not before binary `+` or `-`.
        case '+':
            skip(lexer);
            return lexer->lookahead == '+';
        case '-':
            skip(lexer);
            return lexer->lookahead == '-';

            // Don't insert a semicolon before `!=`, but do insert one before a unary `!`.
        case '!':
            skip(lexer);
            return lexer->lookahead != '=';

            // Don't insert a semicolon before the operators `in` and `instanceof`,
            // but do insert one before a longer word, and before a name where no
            // operator can follow.
        case 'i':
            if (!valid_symbols[LOGICAL_OR]) {
                break;
            }
            skip(lexer);

            if (lexer->lookahead != 'n') {
                return true;
            }
            skip(lexer);

            if (!is_identifier_part(lexer->lookahead)) {
                return false;
            }

            for (unsigned i = 0; i < 8; i++) {
                if (lexer->lookahead != "stanceof"[i]) {
                    return true;
                }
                skip(lexer);
            }

            return is_identifier_part(lexer->lookahead);
    }

    return true;
}

static bool scan_word(TSLexer *lexer, const char *word) {
    for (; *word != '\0'; word++) {
        if (lexer->lookahead != *word) {
            return false;
        }
        skip(lexer);
    }
    return !is_identifier_part(lexer->lookahead);
}

// The semicolon before a token that no line break may precede, in a place
// where no statement can end. False with `read_on` set where another scan
// can't start from the token reached.
static bool scan_refused_line_break(TSLexer *lexer, const bool *valid_symbols, bool *read_on) {
    bool line_break = false;
    lexer->mark_end(lexer);
    if (!scan_whitespace_and_comments(lexer, read_on, &line_break)) {
        *read_on = true;
        return false;
    }
    if (!line_break) {
        return false;
    }
    lexer->result_symbol = AUTOMATIC_SEMICOLON;
    bool on_any_line = valid_symbols[ON_ANY_LINE];
    if (valid_symbols[NAME_ON_LINE] && !on_any_line && (is_identifier_part(lexer->lookahead) || lexer->lookahead == '"' || lexer->lookahead == '\'')) {
        return true;
    }
    bool after_expression = valid_symbols[LOGICAL_OR];
    bool after_type = valid_symbols[TYPE_SUFFIX_ON_LINE] && !after_expression;

    switch (lexer->lookahead) {
        case '[':
            return after_type;
        case '<':
            return after_type && !on_any_line;
        case '=':
            if (!valid_symbols[LINE_BREAK_BEFORE_ARROW]) {
                return false;
            }
            *read_on = true;
            skip(lexer);
            lexer->result_symbol = LINE_BREAK_BEFORE_ARROW;
            return lexer->lookahead == '>';
        case '+':
        case '-': {
            if (!after_expression) {
                return false;
            }
            int32_t sign = lexer->lookahead;
            *read_on = true;
            skip(lexer);
            return lexer->lookahead == sign;
        }
        case '!':
            if (!after_expression) {
                return false;
            }
            *read_on = true;
            skip(lexer);
            return lexer->lookahead != '=';
        case 'a':
            *read_on = after_expression;
            return after_expression && scan_word(lexer, "as");
        case 's':
            *read_on = after_expression;
            return after_expression && scan_word(lexer, "satisfies");
        case 'e':
            if (!after_type || on_any_line) {
                return false;
            }
            *read_on = true;
            return scan_word(lexer, "extends");
        default:
            return false;
    }
}

// `out` is a variance modifier only where a name follows it: `<out T>`, and
// not `<out>`, `<out, U>` or `<out = T>`, where it is the name. No parameter
// is named `extends`, so `<out extends A ? B : C>x` keeps its type `out`.
static bool scan_out_modifier(TSLexer *lexer) {
    while (iswspace(lexer->lookahead)) {
        skip(lexer);
    }
    for (unsigned i = 0; i < 3; i++) {
        if (lexer->lookahead != "out"[i]) {
            return false;
        }
        advance(lexer);
    }
    if (is_identifier_part(lexer->lookahead)) {
        return false;
    }
    lexer->mark_end(lexer);
    lexer->result_symbol = OUT_MODIFIER;
    bool scanned_comment = false;
    bool line_break = false;
    // `skip` would move the token's start behind the word.
    if (!pass_whitespace_and_comments(lexer, advance, &scanned_comment, &line_break) ||
        !is_identifier_part(lexer->lookahead)) {
        return false;
    }
    for (unsigned i = 0; i < 7; i++) {
        if (lexer->lookahead != "extends"[i]) {
            return true;
        }
        advance(lexer);
    }
    return is_identifier_part(lexer->lookahead);
}

static bool scan_ternary_qmark(TSLexer *lexer) {
    for (;;) {
        if (!iswspace(lexer->lookahead)) {
            break;
        }
        skip(lexer);
    }

    if (lexer->lookahead == '?') {
        advance(lexer);

        if (lexer->lookahead == '?') {
            return false;
        }

        lexer->mark_end(lexer);
        lexer->result_symbol = TERNARY_QMARK;

        /* Optional chaining, unless a number starts with the point. */
        if (lexer->lookahead == '.') {
            advance(lexer);
            return iswdigit(lexer->lookahead);
        }

        /* TypeScript optional arguments contain the ?: sequence, possibly
           with whitespace. */
        for (;;) {
            if (!iswspace(lexer->lookahead)) {
                break;
            }
            advance(lexer);
        }

        if (lexer->lookahead == ':' || lexer->lookahead == ')' || lexer->lookahead == ',') {
            return false;
        }

        if (lexer->lookahead == '.') {
            advance(lexer);
            if (iswdigit(lexer->lookahead)) {
                return true;
            }
            return false;
        }
        return true;
    }
    return false;
}

static bool scan_closing_comment(TSLexer *lexer) {
    while (iswspace(lexer->lookahead) || lexer->lookahead == 0x2028 || lexer->lookahead == 0x2029) {
        skip(lexer);
    }

    const char *comment_start = "<!--";
    const char *comment_end = "-->";

    if (lexer->lookahead == '<') {
        for (unsigned i = 0; i < 4; i++) {
            if (lexer->lookahead != comment_start[i]) {
                return false;
            }
            advance(lexer);
        }
    } else if (lexer->lookahead == '-') {
        for (unsigned i = 0; i < 3; i++) {
            if (lexer->lookahead != comment_end[i]) {
                return false;
            }
            advance(lexer);
        }
    } else {
        return false;
    }

    while (lexer->lookahead != 0 && lexer->lookahead != '\n' && lexer->lookahead != 0x2028 &&
           lexer->lookahead != 0x2029) {
        advance(lexer);
    }

    lexer->result_symbol = HTML_COMMENT;
    lexer->mark_end(lexer);

    return true;
}

static bool scan_jsx_text(TSLexer *lexer) {
    // saw_text will be true if we see any non-whitespace content, or any whitespace content that is not a newline and
    // does not immediately follow a newline.
    bool saw_text = false;
    // at_newline will be true if we are currently at a newline, or if we are at whitespace that is not a newline but
    // immediately follows a newline.
    bool at_newline = false;

    while (lexer->lookahead != 0 && lexer->lookahead != '<' && lexer->lookahead != '>' && lexer->lookahead != '{' &&
           lexer->lookahead != '}' && lexer->lookahead != '&') {
        bool is_wspace = iswspace(lexer->lookahead);
        if (lexer->lookahead == '\n') {
            at_newline = true;
        } else {
            // If at_newline is already true, and we see some whitespace, then it must stay true.
            // Otherwise, it should be false.
            //
            // See the table below to determine the logic for computing `saw_text`.
            //
            // |------------------------------------|
            // | at_newline | is_wspace | saw_text  |
            // |------------|-----------|-----------|
            // | false (0)  | false (0) | true  (1) |
            // | false (0)  | true  (1) | true  (1) |
            // | true  (1)  | false (0) | true  (1) |
            // | true  (1)  | true  (1) | false (0) |
            // |------------------------------------|

            at_newline &= is_wspace;
            if (!at_newline) {
                saw_text = true;
            }
        }

        advance(lexer);
    }

    lexer->result_symbol = JSX_TEXT;
    return saw_text;
}

static inline bool external_scanner_scan(void *payload, TSLexer *lexer, const bool *valid_symbols) {
    if (valid_symbols[TEMPLATE_CHARS]) {
        if (valid_symbols[AUTOMATIC_SEMICOLON]) {
            return false;
        }
        return scan_template_chars(lexer);
    }

    if (valid_symbols[JSX_TEXT] && scan_jsx_text(lexer)) {
        return true;
    }

    bool ends_statement = valid_symbols[AUTOMATIC_SEMICOLON] || valid_symbols[FUNCTION_SIGNATURE_AUTOMATIC_SEMICOLON] ||
                          valid_symbols[TYPE_MEMBER_AUTOMATIC_SEMICOLON];
    if (!ends_statement && (valid_symbols[NAME_ON_LINE] || valid_symbols[TYPE_SUFFIX_ON_LINE] ||
                            valid_symbols[LINE_BREAK_BEFORE_ARROW] || valid_symbols[LOGICAL_OR])) {
        bool read_on = false;
        if (scan_refused_line_break(lexer, valid_symbols, &read_on)) {
            return true;
        }
        if (read_on) {
            return false;
        }
    }

    if (valid_symbols[OUT_MODIFIER] && !valid_symbols[ERROR_RECOVERY]) {
        return scan_out_modifier(lexer);
    }

    if (ends_statement) {
        bool scanned_comment = false;
        bool ret = scan_automatic_semicolon(lexer, valid_symbols, &scanned_comment);
        if (!ret && !scanned_comment && valid_symbols[TERNARY_QMARK] && lexer->lookahead == '?') {
            return scan_ternary_qmark(lexer);
        }
        return ret;
    }
    if (valid_symbols[TERNARY_QMARK]) {
        return scan_ternary_qmark(lexer);
    }

    if (valid_symbols[HTML_COMMENT] && !valid_symbols[LOGICAL_OR] && !valid_symbols[ESCAPE_SEQUENCE] &&
        !valid_symbols[REGEX_PATTERN]) {
        return scan_closing_comment(lexer);
    }

    return false;
}
