/*
 * A component for tests/architecture/test-loader.test.mjs. Compiled by the React Compiler it
 * makes `style` once for each label; without the compiler it makes one on every render. It is a
 * file of the repository because the build leaves files under node_modules uncompiled.
 */

export function CompilerProbe({ label }: { label: string }) {
  const style = { label };
  return <p data-label={style.label}>{label}</p>;
}
