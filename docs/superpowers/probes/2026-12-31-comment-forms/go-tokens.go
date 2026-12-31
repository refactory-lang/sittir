// Compares each changed file with its source by Go's own tokens, the semicolons that Go adds itself included.
// go run go-tokens.go <output folder of place.mjs>
package main

import ("encoding/json"; "fmt"; "go/parser"; "go/scanner"; "go/token"; "os"; "strings")

type Row struct { Id int; F string; How string; At int }

func toks(src []byte) string {
	fs := token.NewFileSet(); f := fs.AddFile("a", fs.Base(), len(src)); var s scanner.Scanner; s.Init(f, src, nil, 0); var b strings.Builder
	for { _, t, l := s.Scan(); if t == token.EOF { break }; if t == token.SEMICOLON { l = ";" }; b.WriteString(t.String() + l + " ") }
	return b.String()
}
func main() {
	d := os.Args[1]; var rows []Row; j, _ := os.ReadFile(d + "/rows.json"); json.Unmarshal(j, &rows); ok := 0; shown := 0
	for _, r := range rows { a, _ := os.ReadFile(r.F); b, _ := os.ReadFile(fmt.Sprintf("%s/%d.txt", d, r.Id)); _, e := parser.ParseFile(token.NewFileSet(), "a.go", b, 0)
		if e == nil && toks(a) == toks(b) { ok++ } else if shown < 5 { shown++; fmt.Println(r, e) } }
	fmt.Println("go: same code", ok, "of", len(rows))
}
