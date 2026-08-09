/**
 * Loads a built-in module in both worlds this code runs in.
 *
 * The Extension Host evaluates the bundle as CommonJS through vm/eval, where
 * `import()` fails with ERR_VM_DYNAMIC_IMPORT_CALLBACK_MISSING and `require` is
 * what exists.
 *
 * Called at the point of use rather than at module scope, so a module the host
 * refuses to load cannot take the whole extension down before it registers
 * anything.
 */
import { createRequire } from "node:module";

export function loadModule<T>(id: string): T {
  const load =
    typeof require === "function" ? require : createRequire(`${process.cwd()}/`);
  return load(id) as T;
}
