/**
 * Resolver hook that lets Node load the app's TypeScript modules directly.
 *
 * The app is written for a bundler, so internal imports are extensionless
 * (`from "./sse"`). Node's ESM resolver needs the extension, so this retries a
 * failed relative specifier as `.ts`. Only used by the tests in this folder.
 */
export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (err) {
    if (err?.code === "ERR_MODULE_NOT_FOUND" && specifier.startsWith(".")) {
      return nextResolve(`${specifier}.ts`, context);
    }
    throw err;
  }
}
