fn main() { let mut x = 0; for i in 0..3 { x = x + i; } println!("assignment: {x}"); let x = 0; for i in 0..3 { let x = x + i; let _ = x; } println!("declaration: {x}"); }
