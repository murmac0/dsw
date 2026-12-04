/**
 * Creates a new app from templates/starter, with the @dsw packages built
 * from this checkout and vendored into the app (they aren't on a registry).
 *
 *   pnpm create-app ../my-app
 *
 * The consumer test (tests/consumer/run.mts) runs the same steps in CI.
 */
import { join, resolve } from "node:path";
import {
  VENDOR_DIR,
  assertOutsideRepo,
  buildPacks,
  copyStarter,
  installApp,
  linkPacks,
} from "./packs.mts";

const target = process.argv[2];
if (!target || target.startsWith("-")) {
  console.error("Usage: pnpm create-app <folder outside this repo>");
  process.exit(1);
}
const app = resolve(target);

try {
  assertOutsideRepo(app);
  console.log(`• Copying templates/starter to ${app}`);
  copyStarter(app);
  console.log(`• Building and packing the @dsw packages into ${VENDOR_DIR}`);
  buildPacks(join(app, VENDOR_DIR));
  linkPacks(app, join(app, VENDOR_DIR));
  console.log("• Installing (pnpm)");
  installApp(app);
} catch (error) {
  const e = error as { message: string; stderr?: string };
  console.error(`\nFailed: ${e.message}${e.stderr ? `\n${e.stderr}` : ""}`);
  process.exit(1);
}

console.log(`
Done. Next:

  cd ${target}
  pnpm dev

The @dsw packages are in ${VENDOR_DIR}: commit them with the app.
To update them, run \`pnpm pack-dsw ${join(target, VENDOR_DIR)}\` here again.
`);
