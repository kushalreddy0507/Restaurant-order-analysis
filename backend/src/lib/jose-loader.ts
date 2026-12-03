import { pathToFileURL } from "node:url";

type JoseModule = typeof import("jose");

// `jose` is ESM-only, while this API is compiled as CommonJS. Keep the ESM
// import native at runtime instead of letting TypeScript turn it into require().
const importEsm = new Function("modulePath", "return import(modulePath)") as (
  modulePath: string,
) => Promise<JoseModule>;

let joseModule: Promise<JoseModule> | undefined;

export function loadJose(): Promise<JoseModule> {
  joseModule ??= importEsm(pathToFileURL(require.resolve("jose")).href);
  return joseModule;
}
