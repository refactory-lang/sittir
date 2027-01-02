/*
 * tree-sitter-python 0.25.0 src/scanner.c, MIT licence,
 * Copyright (c) 2016 Max Brunsfeld.
 *
 * Each change states its cause:
 *
 * 1. accepts-invalid-syntax, `x = 1 +\n2` (an assignment), and
 *    rejects-valid-syntax, `if c:\n    x = (a +\nb)` (an if_statement):
 *    upstream takes a line break for white space wherever no newline token is
 *    expected, and ends the block at a line further left unless a closing
 *    bracket could follow. Python goes by the brackets that are open. The
 *    scanner gives all six brackets and counts them: inside them a line break
 *    is white space, outside them it ends the line, and the text is refused
 *    where no line may end. The grammar places `_line_start`, which is never
 *    given, where a statement may start, and `_refused` behind it, so no text
 *    completes that arm. While the parser recovers from an error, a line that
 *    starts no further right than its block leaves the brackets, unless it
 *    starts with a closing one.
 *
 * 2. accepts-invalid-syntax, `x = '\na'` and `x = f"{1:\n}"` (a string):
 *    upstream goes on with a string in single quotes on the next line where the
 *    line ends right behind the opening quote or an interpolation, or in a
 *    format. It ends on its line here. Where the grammar's own lexer would pass
 *    over the line break, the scanner gives `_refused`.
 *
 * 3. The saved state holds only the indents that fit whole in its buffer.
 */
#include "tree_sitter/array.h"
#include "tree_sitter/parser.h"

#include <assert.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

enum TokenType {
    NEWLINE,
    INDENT,
    DEDENT,
    STRING_START,
    STRING_CONTENT,
    ESCAPE_INTERPOLATION,
    STRING_END,
    COMMENT,
    CLOSE_BRACKET,
    CLOSE_PAREN,
    CLOSE_BRACE,
    EXCEPT,
    TIGHT,
    SPACE,
    TAB,
    BLANKLINE,
    DOUBLE_BLANKLINE,
    OPEN_PAREN,
    OPEN_BRACKET,
    OPEN_BRACE,
    LINE_START,
    REFUSED,
};

typedef enum {
    SingleQuote = 1 << 0,
    DoubleQuote = 1 << 1,
    BackQuote = 1 << 2,
    Raw = 1 << 3,
    Format = 1 << 4,
    Triple = 1 << 5,
    Bytes = 1 << 6,
} Flags;

typedef struct {
    char flags;
} Delimiter;

static inline Delimiter new_delimiter() { return (Delimiter){0}; }

static inline bool is_format(Delimiter *delimiter) { return delimiter->flags & Format; }

static inline bool is_raw(Delimiter *delimiter) { return delimiter->flags & Raw; }

static inline bool is_triple(Delimiter *delimiter) { return delimiter->flags & Triple; }

static inline bool is_bytes(Delimiter *delimiter) { return delimiter->flags & Bytes; }

static inline int32_t end_character(Delimiter *delimiter) {
    if (delimiter->flags & SingleQuote) {
        return '\'';
    }
    if (delimiter->flags & DoubleQuote) {
        return '"';
    }
    if (delimiter->flags & BackQuote) {
        return '`';
    }
    return 0;
}

static inline void set_format(Delimiter *delimiter) { delimiter->flags |= Format; }

static inline void set_raw(Delimiter *delimiter) { delimiter->flags |= Raw; }

static inline void set_triple(Delimiter *delimiter) { delimiter->flags |= Triple; }

static inline void set_bytes(Delimiter *delimiter) { delimiter->flags |= Bytes; }

static inline void set_end_character(Delimiter *delimiter, int32_t character) {
    switch (character) {
        case '\'':
            delimiter->flags |= SingleQuote;
            break;
        case '"':
            delimiter->flags |= DoubleQuote;
            break;
        case '`':
            delimiter->flags |= BackQuote;
            break;
        default:
            assert(false);
    }
}

typedef struct {
    Array(uint16_t) indents;
    Array(Delimiter) delimiters;
    bool inside_interpolated_string;
    uint8_t depth;
} Scanner;

static inline void advance(TSLexer *lexer) { lexer->advance(lexer, false); }

static inline void skip(TSLexer *lexer) { lexer->advance(lexer, true); }

static inline bool is_white_space(int32_t character) {
    return character == ' ' || character == '\t' || character == '\f' || character == '\r' || character == '\n';
}

static enum TokenType bracket_of(int32_t character) {
    switch (character) {
        case '(':
            return OPEN_PAREN;
        case '[':
            return OPEN_BRACKET;
        case '{':
            return OPEN_BRACE;
        case ')':
            return CLOSE_PAREN;
        case ']':
            return CLOSE_BRACKET;
        case '}':
            return CLOSE_BRACE;
        default:
            return REFUSED;
    }
}

// The bracket the lexer stands after. The scanner gives every bracket, to know
// whether a line break lies between two.
static bool give_bracket(Scanner *scanner, TSLexer *lexer, const bool *valid_symbols, enum TokenType bracket) {
    if (bracket == REFUSED || !valid_symbols[bracket]) {
        return false;
    }
    lexer->mark_end(lexer);
    lexer->result_symbol = bracket;
    bool opens = bracket == OPEN_PAREN || bracket == OPEN_BRACKET || bracket == OPEN_BRACE;
    if (opens && scanner->depth < UINT8_MAX) {
        scanner->depth++;
    } else if (!opens && scanner->depth > 0) {
        scanner->depth--;
    }
    return true;
}

bool tree_sitter_python_external_scanner_scan(void *payload, TSLexer *lexer, const bool *valid_symbols) {
    Scanner *scanner = (Scanner *)payload;

    bool error_recovery_mode = valid_symbols[REFUSED];

    bool advanced_once = false;
    if (valid_symbols[ESCAPE_INTERPOLATION] && scanner->delimiters.size > 0 &&
        (lexer->lookahead == '{' || lexer->lookahead == '}') && !error_recovery_mode) {
        Delimiter *delimiter = array_back(&scanner->delimiters);
        if (is_format(delimiter)) {
            lexer->mark_end(lexer);
            bool is_left_brace = lexer->lookahead == '{';
            enum TokenType brace = bracket_of(lexer->lookahead);
            advance(lexer);
            advanced_once = true;
            if ((lexer->lookahead == '{' && is_left_brace) || (lexer->lookahead == '}' && !is_left_brace)) {
                advance(lexer);
                lexer->mark_end(lexer);
                lexer->result_symbol = ESCAPE_INTERPOLATION;
                return true;
            }
            return give_bracket(scanner, lexer, valid_symbols, brace);
        }
    }

    if (valid_symbols[STRING_CONTENT] && scanner->delimiters.size > 0 && !error_recovery_mode) {
        Delimiter *delimiter = array_back(&scanner->delimiters);
        int32_t end_char = end_character(delimiter);
        bool has_content = advanced_once;
        bool is_blank = !advanced_once;
        lexer->mark_end(lexer);
        while (lexer->lookahead) {
            if ((advanced_once || lexer->lookahead == '{' || lexer->lookahead == '}') && is_format(delimiter)) {
                lexer->mark_end(lexer);
                lexer->result_symbol = STRING_CONTENT;
                return has_content;
            }
            if (lexer->lookahead == '\\') {
                is_blank = false;
                if (is_raw(delimiter)) {
                    // Step over the backslash.
                    advance(lexer);
                    // Step over any escaped quotes.
                    if (lexer->lookahead == end_character(delimiter) || lexer->lookahead == '\\') {
                        advance(lexer);
                    }
                    // Step over newlines
                    if (lexer->lookahead == '\r') {
                        advance(lexer);
                        if (lexer->lookahead == '\n') {
                            advance(lexer);
                        }
                    } else if (lexer->lookahead == '\n') {
                        advance(lexer);
                    }
                    continue;
                }
                if (is_bytes(delimiter)) {
                    lexer->mark_end(lexer);
                    advance(lexer);
                    if (lexer->lookahead == 'N' || lexer->lookahead == 'u' || lexer->lookahead == 'U') {
                        // In bytes string, \N{...}, \uXXXX and \UXXXXXXXX are
                        // not escape sequences
                        // https://docs.python.org/3/reference/lexical_analysis.html#string-and-bytes-literals
                        advance(lexer);
                    } else {
                        lexer->result_symbol = STRING_CONTENT;
                        return has_content;
                    }
                } else {
                    lexer->mark_end(lexer);
                    lexer->result_symbol = STRING_CONTENT;
                    return has_content;
                }
            } else if (lexer->lookahead == end_char) {
                if (is_triple(delimiter)) {
                    lexer->mark_end(lexer);
                    advance(lexer);
                    if (lexer->lookahead == end_char) {
                        advance(lexer);
                        if (lexer->lookahead == end_char) {
                            if (has_content) {
                                lexer->result_symbol = STRING_CONTENT;
                            } else {
                                advance(lexer);
                                lexer->mark_end(lexer);
                                array_pop(&scanner->delimiters);
                                lexer->result_symbol = STRING_END;
                                scanner->inside_interpolated_string = false;
                            }
                            return true;
                        }
                        lexer->mark_end(lexer);
                        lexer->result_symbol = STRING_CONTENT;
                        return true;
                    }
                    lexer->mark_end(lexer);
                    lexer->result_symbol = STRING_CONTENT;
                    return true;
                }
                if (has_content) {
                    lexer->result_symbol = STRING_CONTENT;
                } else {
                    advance(lexer);
                    array_pop(&scanner->delimiters);
                    lexer->result_symbol = STRING_END;
                    scanner->inside_interpolated_string = false;
                }
                lexer->mark_end(lexer);
                return true;

            } else if (lexer->lookahead == '\n' && !is_triple(delimiter)) {
                while (is_blank && is_white_space(lexer->lookahead)) {
                    advance(lexer);
                }
                // The grammar's own lexer would pass over the line break to these.
                lexer->result_symbol = REFUSED;
                return is_blank && (lexer->lookahead == '#' || lexer->lookahead == '{' || lexer->lookahead == '\\');
            }
            is_blank = is_blank && is_white_space(lexer->lookahead);
            advance(lexer);
            has_content = true;
        }
    }

    lexer->mark_end(lexer);

    // In a format (`{x: >5}`) a space is text, and only a brace may follow it.
    if (valid_symbols[OPEN_BRACE] && valid_symbols[CLOSE_BRACE] && !valid_symbols[OPEN_PAREN] &&
        lexer->lookahead != '{' && lexer->lookahead != '}') {
        if (scanner->delimiters.size == 0 || is_triple(array_back(&scanner->delimiters))) {
            return false;
        }
        while (!lexer->eof(lexer) && lexer->lookahead != '{' && lexer->lookahead != '}' && lexer->lookahead != '\n') {
            bool escapes = lexer->lookahead == '\\';
            advance(lexer);
            if (escapes && lexer->lookahead == '\\') {
                advance(lexer);
            } else if (escapes) {
                if (lexer->lookahead == '\r') {
                    advance(lexer);
                }
                if (lexer->lookahead == '\n') {
                    advance(lexer);
                }
            }
        }
        lexer->result_symbol = REFUSED;
        return lexer->lookahead == '\n';
    }

    bool found_end_of_line = false;
    uint16_t indent_length = 0;
    int32_t first_comment_indent_length = -1;
    bool passed_extra = false;
    for (;;) {
        if (lexer->lookahead == '\n') {
            found_end_of_line = true;
            indent_length = 0;
            skip(lexer);
        } else if (lexer->lookahead == ' ') {
            indent_length++;
            skip(lexer);
        } else if (lexer->lookahead == '\r' || lexer->lookahead == '\f') {
            indent_length = 0;
            skip(lexer);
        } else if (lexer->lookahead == '\t') {
            indent_length += 8;
            skip(lexer);
        } else if (lexer->lookahead == '#' && (valid_symbols[INDENT] || valid_symbols[DEDENT] ||
                                               valid_symbols[NEWLINE] || valid_symbols[EXCEPT])) {
            // If we haven't found an EOL yet,
            // then this is a comment after an expression:
            //   foo = bar # comment
            // Just return, since we don't want to generate an indent/dedent
            // token.
            if (!found_end_of_line) {
                return false;
            }
            passed_extra = true;
            if (first_comment_indent_length == -1) {
                first_comment_indent_length = (int32_t)indent_length;
            }
            while (lexer->lookahead && lexer->lookahead != '\n') {
                skip(lexer);
            }
            skip(lexer);
            indent_length = 0;
        } else if (lexer->lookahead == '\\') {
            passed_extra = true;
            skip(lexer);
            if (lexer->lookahead == '\r') {
                skip(lexer);
            }
            if (lexer->lookahead == '\n' || lexer->eof(lexer)) {
                skip(lexer);
            } else {
                return false;
            }
        } else if (lexer->eof(lexer)) {
            indent_length = 0;
            found_end_of_line = true;
            break;
        } else {
            break;
        }
    }

    uint16_t current_indent_length = *array_back(&scanner->indents);
    // Where a line or a block may start or end, the parser stands in no bracket:
    // recovery has gone back to before the one that was left open. While it
    // recovers, the first line that starts no further right than the block
    // leaves the brackets, unless it closes one.
    bool line_starts = valid_symbols[LINE_START] || valid_symbols[INDENT] || valid_symbols[DEDENT];
    enum TokenType next = bracket_of(lexer->lookahead);
    bool closes = next == CLOSE_PAREN || next == CLOSE_BRACKET || next == CLOSE_BRACE;
    bool leaves_brackets = error_recovery_mode ? indent_length <= current_indent_length && !closes
                                               : line_starts || valid_symbols[NEWLINE];

    // Inside brackets a line break is white space.
    if (found_end_of_line && (scanner->depth == 0 || leaves_brackets)) {
        bool was_in_brackets = scanner->depth > 0;
        scanner->depth = 0;

        if (valid_symbols[INDENT] && indent_length > current_indent_length) {
            array_push(&scanner->indents, indent_length);
            lexer->result_symbol = INDENT;
            return true;
        }

        // Where neither a line nor a block can end, the end of the block tells
        // the parser that the statement broke off.
        bool ends_block = valid_symbols[DEDENT] || !valid_symbols[NEWLINE];
        if (ends_block && indent_length < current_indent_length && !scanner->inside_interpolated_string &&
            // Wait to create a dedent token until we've consumed any comments
            // whose indentation matches the current block.
            first_comment_indent_length < (int32_t)current_indent_length) {
            array_pop(&scanner->indents);
            lexer->result_symbol = DEDENT;
            return true;
        }

        if (!error_recovery_mode) {
            if (valid_symbols[NEWLINE] || (!line_starts && !lexer->eof(lexer))) {
                lexer->result_symbol = NEWLINE;
                return true;
            }
        } else if (was_in_brackets && leaves_brackets && !lexer->eof(lexer)) {
            lexer->result_symbol = NEWLINE;
            return true;
        }
    }

    // A comment or a joined line before the bracket is a token of its own.
    enum TokenType bracket = passed_extra ? REFUSED : bracket_of(lexer->lookahead);
    if (bracket != REFUSED && valid_symbols[bracket]) {
        advance(lexer);
        return give_bracket(scanner, lexer, valid_symbols, bracket);
    }

    if (first_comment_indent_length == -1 && valid_symbols[STRING_START]) {
        Delimiter delimiter = new_delimiter();

        bool has_flags = false;
        while (lexer->lookahead) {
            if (lexer->lookahead == 'f' || lexer->lookahead == 'F' || lexer->lookahead == 't' ||
                lexer->lookahead == 'T') {
                set_format(&delimiter);
            } else if (lexer->lookahead == 'r' || lexer->lookahead == 'R') {
                set_raw(&delimiter);
            } else if (lexer->lookahead == 'b' || lexer->lookahead == 'B') {
                set_bytes(&delimiter);
            } else if (lexer->lookahead != 'u' && lexer->lookahead != 'U') {
                break;
            }
            has_flags = true;
            advance(lexer);
        }

        if (lexer->lookahead == '`') {
            set_end_character(&delimiter, '`');
            advance(lexer);
            lexer->mark_end(lexer);
        } else if (lexer->lookahead == '\'') {
            set_end_character(&delimiter, '\'');
            advance(lexer);
            lexer->mark_end(lexer);
            if (lexer->lookahead == '\'') {
                advance(lexer);
                if (lexer->lookahead == '\'') {
                    advance(lexer);
                    lexer->mark_end(lexer);
                    set_triple(&delimiter);
                }
            }
        } else if (lexer->lookahead == '"') {
            set_end_character(&delimiter, '"');
            advance(lexer);
            lexer->mark_end(lexer);
            if (lexer->lookahead == '"') {
                advance(lexer);
                if (lexer->lookahead == '"') {
                    advance(lexer);
                    lexer->mark_end(lexer);
                    set_triple(&delimiter);
                }
            }
        }

        if (end_character(&delimiter)) {
            array_push(&scanner->delimiters, delimiter);
            lexer->result_symbol = STRING_START;
            scanner->inside_interpolated_string = is_format(&delimiter);
            return true;
        }
        if (has_flags) {
            return false;
        }
    }

    return false;
}

unsigned tree_sitter_python_external_scanner_serialize(void *payload, char *buffer) {
    Scanner *scanner = (Scanner *)payload;

    size_t size = 0;

    buffer[size++] = (char)scanner->inside_interpolated_string;
    buffer[size++] = (char)scanner->depth;

    size_t delimiter_count = scanner->delimiters.size;
    if (delimiter_count > UINT8_MAX) {
        delimiter_count = UINT8_MAX;
    }
    buffer[size++] = (char)delimiter_count;

    if (delimiter_count > 0) {
        memcpy(&buffer[size], scanner->delimiters.contents, delimiter_count);
    }
    size += delimiter_count;

    uint32_t iter = 1;
    for (; iter < scanner->indents.size && size + 1 < TREE_SITTER_SERIALIZATION_BUFFER_SIZE; ++iter) {
        uint16_t indent_value = *array_get(&scanner->indents, iter);
        buffer[size++] = (char)(indent_value & 0xFF);
        buffer[size++] = (char)((indent_value >> 8) & 0xFF);
    }

    return size;
}

void tree_sitter_python_external_scanner_deserialize(void *payload, const char *buffer, unsigned length) {
    Scanner *scanner = (Scanner *)payload;

    array_delete(&scanner->delimiters);
    array_delete(&scanner->indents);
    array_push(&scanner->indents, 0);
    scanner->depth = 0;

    if (length > 0) {
        size_t size = 0;

        scanner->inside_interpolated_string = (bool)buffer[size++];
        scanner->depth = (uint8_t)buffer[size++];

        size_t delimiter_count = (uint8_t)buffer[size++];
        if (delimiter_count > 0) {
            array_reserve(&scanner->delimiters, delimiter_count);
            scanner->delimiters.size = delimiter_count;
            memcpy(scanner->delimiters.contents, &buffer[size], delimiter_count);
            size += delimiter_count;
        }

        for (; size + 1 < length; size += 2) {
            uint16_t indent_value = (unsigned char)buffer[size] | ((unsigned char)buffer[size + 1] << 8);
            array_push(&scanner->indents, indent_value);
        }
    }
}

void *tree_sitter_python_external_scanner_create() {
#if defined(__STDC_VERSION__) && (__STDC_VERSION__ >= 201112L)
    _Static_assert(sizeof(Delimiter) == sizeof(char), "");
#else
    assert(sizeof(Delimiter) == sizeof(char));
#endif
    Scanner *scanner = calloc(1, sizeof(Scanner));
    array_init(&scanner->indents);
    array_init(&scanner->delimiters);
    tree_sitter_python_external_scanner_deserialize(scanner, NULL, 0);
    return scanner;
}

void tree_sitter_python_external_scanner_destroy(void *payload) {
    Scanner *scanner = (Scanner *)payload;
    array_delete(&scanner->indents);
    array_delete(&scanner->delimiters);
    free(scanner);
}
