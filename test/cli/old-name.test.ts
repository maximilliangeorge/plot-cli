// A project from before the tool was renamed from gaggle keeps its context
// history under the old name. plot takes it over the first time it runs there.
import { expect, test } from "bun:test";
import { renameSync } from "node:fs";
import { join } from "node:path";
import { plotProject, Project, sh, tempDir } from "../helpers";

// Puts a project back the way the old tool left it.
function asBefore(p: Project) {
  renameSync(join(p.dir, ".git", "plot"), join(p.dir, ".git", "gaggle"));
  renameSync(join(p.dir, ".plot"), join(p.dir, ".gaggle"));
}

test("a project from before the rename is taken over on the first command, with its statements and documents", () => {
  const p = plotProject();
  p.doc("plan.md", "plan\n");
  const id = p.commit("Decided before the rename");
  asBefore(p);
  const log = p.ok(["log"]);
  expect(log.nodes.map((n: any) => n.id)).toContain(id);
  expect(p.exists(".gaggle")).toBe(false);
  expect(p.exists(".git/gaggle")).toBe(false);
  expect(p.doc("plan.md")).toBe("plan\n");
  // git still does not see the folder.
  expect(p.git("status", "--porcelain")).toBe("");
});

test("a second worktree from before the rename is taken over when plot first runs in it", () => {
  const p = plotProject();
  p.commit("Shared");
  const other = join(tempDir(), "other");
  p.git("worktree", "add", "-q", "-b", "side", other);
  const w = new Project(other);
  w.ok(["status"]);
  renameSync(join(other, ".plot"), join(other, ".gaggle"));
  asBefore(p);
  p.ok(["status"]);
  expect(w.exists(".gaggle")).toBe(true);
  expect(w.ok(["status"]).head.statement).toBe("Shared");
  expect(w.exists(".gaggle")).toBe(false);
  expect(w.exists(".plot/HEAD")).toBe(true);
});

test("a folder named .gaggle in a project that never had a context history is left alone", () => {
  const p = plotProject();
  p.write(".gaggle/notes.txt", "mine\n");
  p.ok(["status"]);
  expect(p.read(".gaggle/notes.txt")).toBe("mine\n");
});

test("pull reads a remote last pushed to before the rename, and the next push writes the plot branch", () => {
  const p = plotProject();
  const bare = join(tempDir(), "origin.git");
  sh(p.dir, ["git", "init", "-q", "--bare", bare]);
  p.git("remote", "add", "origin", bare);
  p.git("push", "-q", "origin", "main");
  const id = p.commit("Pushed before the rename");
  p.ok(["push"]);
  // The remote as the old tool left it: the context history on a gaggle branch.
  sh(p.dir, ["git", "--git-dir", bare, "branch", "-m", "plot", "gaggle"]);

  const dir = join(tempDir(), "clone");
  sh(tempDir(), ["git", "clone", "-q", bare, dir]);
  const c = new Project(dir);
  c.ok(["init"]);
  expect(c.ok(["log"]).nodes.map((n: any) => n.id)).toContain(id);
  c.commit("Made after the rename");
  c.ok(["push"]);
  const branches = sh(p.dir, ["git", "--git-dir", bare, "branch", "--format=%(refname:short)"]).split("\n");
  expect(branches).toContain("plot");
  expect(branches).toContain("gaggle");
});

test("what was pushed before the rename still counts as pushed", () => {
  const p = plotProject();
  const bare = join(tempDir(), "origin.git");
  sh(p.dir, ["git", "init", "-q", "--bare", bare]);
  p.git("remote", "add", "origin", bare);
  p.git("push", "-q", "origin", "main");
  p.commit("Pushed");
  p.ok(["push"]);
  // The local copy of the last push, and the remote's, under the old name.
  p.git("branch", "-m", "plot", "gaggle");
  p.git("update-ref", "-d", "refs/remotes/origin/plot");
  asBefore(p);
  expect(p.ok(["status"]).unpushed).toBe(0);
});
