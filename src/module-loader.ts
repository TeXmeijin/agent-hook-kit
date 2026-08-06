import { readdir } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolve } from "node:path";

import {
  getHookModuleDefinition,
  type HookModule,
} from "./program.js";

const hookModuleFilename = /\.hook\.(?:[cm]?js|[cm]?ts)$/;

export async function loadHookModules(
  directory: URL | string,
): Promise<readonly HookModule[]> {
  const directoryPath = directory instanceof URL
    ? fileURLToPath(directory)
    : resolve(directory);
  const entries = await readdir(directoryPath, { withFileTypes: true });
  const filenames = entries
    .filter((entry) => entry.isFile() && hookModuleFilename.test(entry.name))
    .map((entry) => entry.name)
    .sort();
  const modules: HookModule[] = [];

  for (const filename of filenames) {
    const imported = await import(
      pathToFileURL(resolve(directoryPath, filename)).href
    ) as { readonly default?: HookModule };

    if (imported.default === undefined) {
      throw new TypeError(`${filename} must default-export a Hook Module`);
    }

    getHookModuleDefinition(imported.default);
    modules.push(imported.default);
  }

  return Object.freeze(modules);
}
