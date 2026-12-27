// install.sh, run the way the one-line install runs it, against a snapshot of
// this checkout and a stand-in `claude` that records what it was asked.
import { expect, test } from "bun:test";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { GIT_ENV, sh, tempDir } from "../helpers";

const ROOT = resolve(import.meta.dir, "../..");

// A git repository holding this checkout's current files, as origin.
function snapshot(): string {
  const dir = join(tempDir(), "plot");
  mkdirSync(dir);
  const files = sh(ROOT, ["git", "ls-files", "-co", "--exclude-standard"]).split("\n").filter(Boolean);
  for (const f of files) {
    if (!existsSync(join(ROOT, f))) continue;
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    copyFileSync(join(ROOT, f), join(dir, f));
  }
  sh(dir, ["git", "init", "-q", "-b", "main"]);
  sh(dir, ["git", "add", "-A"]);
  sh(dir, ["git", "commit", "-q", "-m", "snapshot"]);
  return dir;
}

function fakeClaude(): { bin: string; calls: () => string[] } {
  const bin = join(tempDir(), "bin");
  mkdirSync(bin);
  const log = join(bin, "calls");
  writeFileSync(
    join(bin, "claude"),
    `#!/bin/sh
echo "$*" >> "${log}"
if [ "$1 $2 $3" = "plugin marketplace list" ] && [ -f "${bin}/added" ]; then echo "plot"; fi
if [ "$1 $2 $3" = "plugin marketplace add" ]; then touch "${bin}/added"; fi
exit 0
`,
  );
  chmodSync(join(bin, "claude"), 0o755);
  return { bin, calls: () => (existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : []) };
}

function install(env: Record<string, string>) {
  const r = Bun.spawnSync(["sh", "-c", `sh < ${JSON.stringify(join(ROOT, "install.sh"))}`], {
    cwd: tempDir(),
    env: { ...process.env, ...GIT_ENV, ...env },
  });
  return { code: r.exitCode, out: r.stdout.toString(), err: r.stderr.toString() };
}

test(
  "install.sh clones, builds a stamped binary, installs the plugin, and updates on a second run",
  () => {
    const origin = snapshot();
    const data = tempDir();
    const binDir = join(tempDir(), "bin");
    const claude = fakeClaude();
    const env = { PLOT_REPO: origin, XDG_DATA_HOME: data, PLOT_BIN_DIR: binDir, PATH: `${claude.bin}:${process.env.PATH}` };
    const src = join(data, "plot", "src");

    const first = install(env);
    expect(first.code).toBe(0);
    const commit = sh(origin, ["git", "rev-parse", "HEAD"]).trim();
    const v = Bun.spawnSync([join(binDir, "plot"), "--version"]).stdout.toString().trim();
    expect(v).toBe(`plot ${commit}`);
    expect(first.out).toContain(`${binDir} is not on your PATH`);
    expect(claude.calls()).toEqual(["plugin marketplace list", `plugin marketplace add ${src}`, "plugin install plot@plot"]);

    const second = install({ ...env, PATH: `${binDir}:${env.PATH}` });
    expect(second.code).toBe(0);
    expect(second.out).not.toContain("not on your PATH");
    expect(claude.calls().slice(3)).toEqual(["plugin marketplace list", "plugin marketplace update plot", "plugin update plot@plot"]);
  },
  120_000,
);

test("install.sh stops with a pointer when Bun is missing", () => {
  const bin = join(tempDir(), "bin");
  mkdirSync(bin);
  for (const tool of ["sh", "git", "dirname", "mkdir", "cat", "printf"]) {
    const found = Bun.which(tool);
    if (found) Bun.spawnSync(["ln", "-s", found, join(bin, tool)]);
  }
  const r = Bun.spawnSync(["/bin/sh", join(ROOT, "install.sh")], { env: { HOME: tempDir(), PATH: bin } });
  expect(r.exitCode).toBe(1);
  expect(r.stderr.toString()).toContain("Bun is required: https://bun.sh");
});

test("install.sh without Claude Code installs the binary and prints the plugin commands", () => {
  const origin = snapshot();
  const data = tempDir();
  const bin = join(tempDir(), "bin");
  mkdirSync(bin);
  // Everything on PATH except claude.
  const path = (process.env.PATH ?? "")
    .split(":")
    .filter((d) => !existsSync(join(d, "claude")))
    .join(":");
  const r = install({ PLOT_REPO: origin, XDG_DATA_HOME: data, PLOT_BIN_DIR: bin, PATH: path });
  expect(r.code).toBe(0);
  expect(existsSync(join(bin, "plot"))).toBe(true);
  expect(r.out).toContain("claude plugin install plot@plot");
}, 120_000);

test(
  "install.sh takes over an install made under the old name: the source clone, the command and the plugin",
  () => {
    const origin = snapshot();
    const data = tempDir();
    const binDir = join(tempDir(), "bin");
    mkdirSync(binDir);
    // What the old installer left: a clone, a command and a plugin, all named gaggle.
    const old = join(data, "gaggle", "src");
    mkdirSync(dirname(old), { recursive: true });
    sh(tempDir(), ["git", "clone", "-q", origin, old]);
    writeFileSync(join(binDir, "gaggle"), "old");
    const bin = join(tempDir(), "bin");
    mkdirSync(bin);
    const log = join(bin, "calls");
    writeFileSync(
      join(bin, "claude"),
      `#!/bin/sh
echo "$*" >> "${log}"
if [ "$1 $2 $3" = "plugin marketplace list" ]; then echo "gaggle"; fi
exit 0
`,
    );
    chmodSync(join(bin, "claude"), 0o755);

    const r = install({ PLOT_REPO: origin, XDG_DATA_HOME: data, PLOT_BIN_DIR: binDir, PATH: `${bin}:${process.env.PATH}` });
    expect(r.code).toBe(0);
    const src = join(data, "plot", "src");
    expect(existsSync(join(src, ".git"))).toBe(true);
    expect(existsSync(join(data, "gaggle"))).toBe(false);
    expect(sh(src, ["git", "remote", "get-url", "origin"]).trim()).toBe(origin);
    expect(existsSync(join(binDir, "plot"))).toBe(true);
    expect(existsSync(join(binDir, "gaggle"))).toBe(false);
    expect(readFileSync(log, "utf8").trim().split("\n")).toEqual([
      "plugin marketplace list",
      "plugin uninstall gaggle@gaggle",
      "plugin marketplace remove gaggle",
      `plugin marketplace add ${src}`,
      "plugin install plot@plot",
    ]);
  },
  120_000,
);
