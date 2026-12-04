/**
 * The @dsw packages aren't on a registry, so apps install them from
 * tarballs built here. This module is the one implementation of that,
 * shared by `pnpm create-app`, `pnpm pack-dsw` and the consumer test
 * (tests/consumer/run.mts), so CI tests exactly what readers run.
 */
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { join, relative, resolve, sep } from "node:path";

export const repo = resolve(import.meta.dirname, "..");

/** Every package an app installs, in dependency order. */
export const PACKAGES = [
  "@dsw/tokens",
  "@dsw/ui",
  "@dsw/eslint-plugin",
  "@dsw/mcp",
] as const;

/** Where apps keep the tarballs, relative to the app root. */
export const VENDOR_DIR = "vendor/dsw";

export function run(
  cmd: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv = {},
): string {
  return execFileSync(cmd, args, {
    cwd,
    env: { ...process.env, ...env },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
  });
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

/** Refuses a folder inside this repo: pnpm would resolve it against the workspace. */
export function assertOutsideRepo(dir: string): void {
  const abs = resolve(dir);
  assert(
    abs !== repo && !abs.startsWith(repo + sep),
    `${abs} is inside the design-system repo. Choose a folder outside it, e.g. ../my-app.`,
  );
}

/**
 * Builds and packs every @dsw package into `dest`, and checks each pack
 * ships built JavaScript rather than workspace source. Returns the file names.
 */
export function buildPacks(dest: string): string[] {
  run(
    "pnpm",
    [
      "--filter",
      "@dsw/tokens",
      "--filter",
      "@dsw/ui",
      "--filter",
      "@dsw/mcp",
      "build",
    ],
    repo,
  );
  mkdirSync(dest, { recursive: true });
  for (const name of PACKAGES) {
    run("pnpm", ["--filter", name, "pack", "--pack-destination", dest], repo);
  }
  const files = PACKAGES.map((name) => packFile(dest, name));
  for (const file of files) {
    const listing = run("tar", ["-tzf", join(dest, file)], dest);
    assert(
      !/package\/src\/.*\.tsx?$/m.test(listing),
      `${file} ships TypeScript source`,
    );
  }
  return files;
}

/** The tarball for one package in `dir`, e.g. dsw-ui-0.1.0.tgz. */
export function packFile(dir: string, name: string): string {
  const prefix = name.replace("@", "").replace("/", "-") + "-";
  const file = readdirSync(dir).find(
    (f) =>
      f.startsWith(prefix) &&
      /^\d/.test(f.slice(prefix.length)) &&
      f.endsWith(".tgz"),
  );
  assert(file, `no pack for ${name} in ${dir}`);
  return file;
}

/** `file:` specs for each package, relative to the app root. */
export function packSpecs(app: string, packs: string): Record<string, string> {
  return Object.fromEntries(
    PACKAGES.map((name) => [
      name,
      `file:./${relative(app, join(packs, packFile(packs, name)))
        .split(sep)
        .join("/")}`,
    ]),
  );
}

/**
 * pnpm settings an app needs to install from the packs. The overrides
 * point nested dependencies (@dsw/ui → @dsw/tokens@0.1.0) at the packs
 * too, since those versions aren't on a registry; esbuild may run its
 * install script.
 */
export function workspaceYaml(specs: Record<string, string>): string {
  return [
    "allowBuilds:",
    "  esbuild: true",
    "overrides:",
    ...Object.entries(specs).map(([dep, spec]) => `  "${dep}": "${spec}"`),
    "",
  ].join("\n");
}

/** Copies templates/starter's tracked (and not ignored) files into `app`. */
export function copyStarter(app: string): void {
  assert(
    !existsSync(app) || readdirSync(app).length === 0,
    `${app} already exists and isn't empty`,
  );
  const files = run(
    "git",
    [
      "ls-files",
      "--cached",
      "--others",
      "--exclude-standard",
      "templates/starter",
    ],
    repo,
  )
    .trim()
    .split("\n");
  for (const file of files) {
    const to = join(app, relative("templates/starter", file));
    mkdirSync(resolve(to, ".."), { recursive: true });
    cpSync(join(repo, file), to);
  }
}

/**
 * Points the app's workspace:* dependencies at the vendored packs and
 * writes its pnpm-workspace.yaml.
 */
export function linkPacks(app: string, packs: string): void {
  const specs = packSpecs(app, packs);
  const pkgPath = join(app, "package.json");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  for (const field of ["dependencies", "devDependencies"]) {
    for (const [dep, spec] of Object.entries<string>(pkg[field] ?? {})) {
      if (!spec.startsWith("workspace:")) continue;
      const pack = specs[dep];
      assert(pack, `${dep} is a workspace dependency with no pack`);
      pkg[field][dep] = pack;
    }
  }
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
  writeFileSync(join(app, "pnpm-workspace.yaml"), workspaceYaml(specs));
}

/** Installs the app and checks @dsw/ui resolved to the built package. */
export function installApp(app: string): void {
  run(
    "pnpm",
    ["install", "--prefer-offline", "--config.confirmModulesPurge=false"],
    app,
  );
  const ui = JSON.parse(
    readFileSync(join(app, "node_modules/@dsw/ui/package.json"), "utf8"),
  );
  assert(
    ui.exports["."].default === "./dist/index.js",
    "installed @dsw/ui doesn't point at dist",
  );
}
