// Worker placement and dynamic linking are independent experimental axes.
export const layouts = {
  static:    { workers: 2, split: false },
  colocated: { workers: 1, split: false },
  private:   { workers: 2, split: true },
  shared:    { workers: 1, split: true }
};
export const variants = placement => Object.keys(layouts).filter(k => !placement || !layouts[k].split);
