#include <stdlib.h>

#ifdef GRAMMAR
#define SLOT(name, f) \
  __attribute__((import_module("engine"), import_name("engine_" #name))) extern __typeof__(f) engine_##name; \
  __typeof__(f) *ts_current_##name = engine_##name
SLOT(malloc, malloc);
SLOT(calloc, calloc);
SLOT(realloc, realloc);
SLOT(free, free);
__attribute__((export_name("malloc"))) void *host_alloc(size_t n) { return malloc(n); }
__attribute__((export_name("free"))) void host_free(void *p) { free(p); }
#else
extern __typeof__(malloc) *ts_current_malloc;
extern __typeof__(calloc) *ts_current_calloc;
extern __typeof__(realloc) *ts_current_realloc;
extern __typeof__(free) *ts_current_free;
__attribute__((export_name("engine_malloc"))) void *engine_malloc(size_t n) { return ts_current_malloc(n); }
__attribute__((export_name("engine_calloc"))) void *engine_calloc(size_t n, size_t s) { return ts_current_calloc(n, s); }
__attribute__((export_name("engine_realloc"))) void *engine_realloc(void *p, size_t n) { return ts_current_realloc(p, n); }
__attribute__((export_name("engine_free"))) void engine_free(void *p) { ts_current_free(p); }
#endif
