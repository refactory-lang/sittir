; bindings.scm — regex: which regex node is which vocabulary kind.
; It claims no root, so it only says what its kinds mean: a claimed kind's default builder takes the
; value that stands for it, and regex keeps the grammar's names and has no portable API.

(decimal_digits) @literal.number.integer
