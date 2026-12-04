/**
 * Builds the @dsw packages as tarballs for an existing app, and prints
 * how to install them (they aren't on a registry).
 *
 *   pnpm pack-dsw ../your-app/vendor/dsw
 */
import { dirname, resolve } from "node:path";
import {
  assertOutsideRepo,
  buildPacks,
  packSpecs,
  workspaceYaml,
} from "./packs.mts";

const target = process.argv[2];
if (!target || target.startsWith("-")) {
  console.error("Usage: pnpm pack-dsw <your-app>/vendor/dsw");
  process.exit(1);
}
const dest = resolve(target);

try {
  assertOutsideRepo(dest);
  buildPacks(dest);
} catch (error) {
  const e = error as { message: string; stderr?: string };
  console.error(`Failed: ${e.message}${e.stderr ? `\n${e.stderr}` : ""}`);
  process.exit(1);
}

// Assume the app root is two levels up (<app>/vendor/dsw); specs are
// relative to it.
const app = dirname(dirname(dest));
const specs = packSpecs(app, dest);
const dep = (name: string) => `${name}@${specs[name]}`;

console.log(`Packed into ${dest}.

1. Add this to ${app}/pnpm-workspace.yaml (create it if needed), so
   @dsw/ui finds @dsw/tokens in the packs rather than on a registry:

${workspaceYaml(specs).replace(/^/gm, "   ").trimEnd()}

2. In ${app}:

   pnpm add ${dep("@dsw/ui")} ${dep("@dsw/tokens")} @stylexjs/stylex
   pnpm add -D ${dep("@dsw/eslint-plugin")} ${dep("@dsw/mcp")} @stylexjs/unplugin
`);
