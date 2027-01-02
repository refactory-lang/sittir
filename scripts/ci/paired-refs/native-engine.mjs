/**
 * A new engine of the addon `native`: its handle, its build profile and its
 * disposal. A tree measured beside this one may carry an addon whose engine
 * is an instance of its `SemmetreeEngine` class, which answers the same three.
 */
export function nativeEngine(native) {
  if (native.createEngine === undefined) return new native.SemmetreeEngine();
  const handle = native.createEngine();
  return { handle, buildProfile: native.buildProfile(), dispose: () => native.dispose(handle) };
}
