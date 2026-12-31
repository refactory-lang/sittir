export function can_lower(plain: boolean, ordered: boolean, special: boolean): boolean {
  return plain && ordered && !special;
}
