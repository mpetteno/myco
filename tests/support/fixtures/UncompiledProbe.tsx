/*
 * A component the React Compiler cannot compile, because of its `try` with `finally`. For
 * tests/architecture/test-loader.test.mjs: a build that meets such a function must stop, so
 * no component ships uncompiled without a line that says so.
 */

export function UncompiledProbe({ read }: { read: () => string }) {
  let text = '';
  try {
    text = read();
  } catch {
    text = '?';
  } finally {
    text = text.trim();
  }
  return <p>{text}</p>;
}
