import { expect, test } from "bun:test";
import { mkdirSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { plotProject } from "../helpers";

test("commit makes a node on the head, moves the branch on and prints the ID", () => {
  const p = plotProject();
  const a = p.commit("First");
  const out = p.ok(["commit", "-m", "Second"]);
  expect(out.node.parents).toEqual([a]);
  expect(out.branch).toBe("main");
  expect(p.ok(["branch"]).branches[0].tip).toBe(out.node.id);
  const text = p.ok(["commit", "-m", "Third"], { text: true });
  expect(text).toMatch(/^\[main [0-9a-f]{4,}\] Third/);
});

test("a statement alone is a node; documents need no staging", () => {
  const p = plotProject();
  const a = p.ok(["commit", "-m", "Decision only"]);
  expect(a.documents).toEqual([]);
  p.doc("plan.md", "v1\n");
  p.doc("sub/notes.md", "n\n");
  const b = p.ok(["commit", "-m", "Write the plan"]);
  expect(b.documents).toEqual([
    { path: "plan.md", change: "added" },
    { path: "sub/notes.md", change: "added" },
  ]);
  expect(p.ok(["status"]).documents).toEqual([]);
  expect(p.ok(["show", b.node.id]).nodes[0].documents).toEqual(["plan.md", "sub/notes.md"]);
});

test("a commit needs a one-line statement", () => {
  const p = plotProject();
  expect(p.run(["commit"]).json.ok).toBe(false);
  const r = p.run(["commit", "-m", "two\nlines"]);
  expect(r.code).toBe(1);
  expect(r.json.error.hint).toContain("--body");
});

test("body, labels and author are kept on the node", () => {
  const p = plotProject();
  const id = p.commit("With body", "--body", "Because of this.\n\nAnd that.", "--label", "idea", "--author", "claude with Max");
  const n = p.ok(["show", id]).nodes[0];
  expect(n.body).toBe("Because of this.\n\nAnd that.");
  expect(n.labels).toEqual(["idea"]);
  expect(n.author).toBe("claude with Max");
  expect(n.date).toBe("2026-12-05T10:00:00Z");
});

test("author falls back from --author to PLOT_AUTHOR to git's user.name", () => {
  const p = plotProject();
  expect(p.ok(["show", p.commit("env")]).nodes[0].author).toBe("test agent");
  p.git("config", "user.name", "Git Person");
  const id = p.ok(["commit", "-m", "git"], { env: { PLOT_AUTHOR: "" } }).node.id;
  expect(p.ok(["show", id]).nodes[0].author).toBe("Git Person");
});

test("references to files are pinned to the code commit; a dirty file is marked and a copy of what was read is kept", () => {
  const p = plotProject();
  p.write("src/a.ts", "one\n");
  const commit = p.codeCommit();
  const clean = p.ok(["commit", "-m", "Rests on a.ts", "--ref", "src/a.ts", "--ref", "https://example.com/x"]);
  expect(clean.node.refs).toEqual([{ target: "src/a.ts", pin: commit }, { target: "https://example.com/x", url: true }]);
  expect(clean.warnings).toEqual([]);

  p.write("src/a.ts", "one\ntwo\n");
  const dirty = p.ok(["commit", "-m", "Read a dirty file", "--ref", "src/a.ts"]);
  expect(dirty.node.refs[0]).toMatchObject({ target: "src/a.ts", pin: commit, dirty: true });
  // Nothing is left for the agent to do, so no warning is printed.
  expect(dirty.warnings).toEqual([]);
  expect(dirty.node.refs[0].content).toMatch(/^[0-9a-f]{64}$/);
  expect(p.ok(["show", dirty.node.id]).nodes[0].refs[0].content).toBe(dirty.node.refs[0].content);
  expect(clean.node.refs[0].content).toBeUndefined();
  // A folder cannot be copied, so the warning stays for it.
  const text = p.run(["commit", "-m", "again", "--ref", "src"], { text: true });
  expect(text.stderr).toContain("warning: src has uncommitted changes");
});

test("a reference is given relative to the current folder", () => {
  const p = plotProject();
  p.write("src/a.ts", "x\n");
  p.codeCommit();
  const out = p.ok(["commit", "-m", "from inside src", "--ref", "a.ts"], { cwd: join(p.dir, "src") });
  expect(out.node.refs[0].target).toBe("src/a.ts");
  expect(p.run(["commit", "-m", "missing", "--ref", "nope.ts"]).code).toBe(1);
});

test("each node records the code branch and commit", () => {
  const p = plotProject();
  const commit = p.git("rev-parse", "HEAD").trim();
  const id = p.commit("Here");
  expect(p.ok(["show", id]).nodes[0].code).toEqual({ branch: "main", commit });
});

test("superseding is explicit and drops the replaced node from the context", () => {
  const p = plotProject();
  const a = p.commit("Use approach A");
  p.commit("Something else");
  // The wording alone never supersedes anything.
  p.commit("Actually, not approach A");
  expect(p.ok(["context", "--brief"]).nodes.map((n: any) => n.id)).toContain(a);
  p.commit("Use approach B", "--supersedes", a);
  const ctx = p.ok(["context", "--brief"]).nodes.map((n: any) => n.statement);
  expect(ctx).toEqual(["Something else", "Actually, not approach A", "Use approach B"]);
});

test("chores stay out of the context but their document edits apply", () => {
  const p = plotProject();
  p.doc("plan.md", "teh plan\n");
  p.commit("Write the plan");
  p.doc("plan.md", "the plan\n");
  const chore = p.ok(["commit", "--chore", "-m", "fix typo"]);
  expect(chore.node.chore).toBe(true);
  expect(p.ok(["context"]).nodes.map((n: any) => n.statement)).toEqual(["Write the plan"]);
  expect(p.ok(["show", chore.node.id]).nodes[0].documents).toEqual(["plan.md"]);
  // A node without the flag counts as a statement.
  p.commit("tidy up");
  expect(p.ok(["context", "--brief"]).nodes).toHaveLength(2);
});

test("commit is refused when the head is not the tip of a branch", () => {
  const p = plotProject();
  const a = p.commit("one");
  p.commit("two");
  p.ok(["checkout", a]);
  const r = p.run(["commit", "-m", "three"]);
  expect(r.code).toBe(1);
  expect(r.json.error.hint).toBe("plot branch <name>");
  p.ok(["branch", "other"]);
  expect(p.ok(["commit", "-m", "three"]).branch).toBe("other");
});

test("nodes never change and IDs are content hashes printed as short unique prefixes", () => {
  const p = plotProject();
  const id = p.commit("Stable");
  const dir = join(p.dir, ".git/plot/nodes");
  const [file] = readdirSync(dir);
  expect(file!.startsWith(id)).toBe(true);
  expect(id.length).toBeGreaterThanOrEqual(4);
  const text = readFileSync(join(dir, file!), "utf8");
  expect(text).toContain("author test agent\ndate 2026-12-05T10:00:00Z\n\nStable\n");
  const hasher = new Bun.CryptoHasher("sha256");
  hasher.update(text);
  expect(hasher.digest("hex")).toBe(file!);
  // The same prefix works in commands, and the full ID too.
  expect(p.ok(["show", id]).nodes[0].fullId).toBe(file);
  expect(p.ok(["show", file!]).nodes[0].id).toBe(id);
  expect(p.run(["show", id.slice(0, 3)]).json.error.reason).toContain("at least 4");
});

test("a reference to a file git does not track says so, and names no commit as holding it", () => {
  const p = plotProject();
  p.write("proto/a.html", "one\n");
  let out = p.ok(["commit", "-m", "The prototype exists", "--ref", "proto/a.html"]);
  expect(out.node.refs[0]).toMatchObject({ target: "proto/a.html", dirty: true });
  // A file is copied, so its drift can be checked; a folder cannot be.
  expect(out.node.refs[0].content).toBeDefined();
  expect(out.warnings).toEqual([]);
  out = p.ok(["commit", "-m", "The prototype folder exists", "--ref", "proto"]);
  expect(out.node.refs[0].content).toBeUndefined();
  expect(out.warnings[0]).toContain("not tracked by git");
  expect(out.warnings[0]).not.toContain("pinned to");
  expect(out.warnings[0]).not.toContain("uncommitted changes");
});

test("a long statement draws a notice and is still recorded", () => {
  const p = plotProject();
  expect(p.ok(["commit", "-m", "x".repeat(160)]).warnings).toEqual([]);
  const long = p.ok(["commit", "-m", "x".repeat(161)]);
  expect(long.warnings[0]).toContain("161 characters");
  expect(long.warnings[0]).toContain("several facts");
  expect(p.ok(["log"]).nodes).toHaveLength(2);
});

test("a commit lists the live statements resting on the same file, and infers nothing", () => {
  const p = plotProject();
  p.write("config.json", "{}\n");
  p.write("other.txt", "x\n");
  p.codeCommit();
  const first = p.commit("The grid has 12 columns", "--ref", "config.json");
  const gone = p.commit("The gutter is 8", "--ref", "config.json");
  p.commit("The gutter is 16", "--ref", "config.json", "--supersedes", gone);
  p.commit("Unrelated", "--ref", "other.txt");
  p.commit("config.json was reformatted", "--chore", "--ref", "config.json");
  const out = p.ok(["commit", "-m", "The grid goes back to 8 columns", "--ref", "config.json"]);
  expect(out.alsoResting).toHaveLength(1);
  expect(out.alsoResting[0].target).toBe("config.json");
  expect(out.alsoResting[0].nodes.map((n: any) => n.statement)).toEqual(["The grid has 12 columns", "The gutter is 16"]);
  // Both statements are still in the context: nothing was superseded for the agent.
  expect(p.ok(["context"]).nodes.map((n: any) => n.id)).toContain(first);
  // A chore that supersedes the old node is the way to settle it afterwards.
  p.ok(["commit", "--chore", "-m", `${first} is replaced by ${out.node.id}`, "--supersedes", first]);
  expect(p.ok(["context"]).nodes.map((n: any) => n.id)).not.toContain(first);

  const text = p.ok(["commit", "-m", "The grid has a baseline", "--ref", "config.json"], { text: true });
  expect(text).toContain("Also resting on config.json:");
  expect(text).toContain("The grid goes back to 8 columns");
  expect(text).toContain("--supersedes <node>");
  // A file many statements rest on gets the count only: a list would be noise.
  for (let i = 0; i < 3; i++) p.commit(`Fact ${i}`, "--ref", "config.json");
  const many = p.ok(["commit", "-m", "One more", "--ref", "config.json"]);
  expect([many.alsoResting[0].statements, many.alsoResting[0].nodes]).toEqual([6, []]);
  const manyText = p.ok(["commit", "-m", "And another", "--ref", "config.json"], { text: true });
  expect(manyText).toContain("Also resting on config.json: 7 statements (plot refs config.json)");
  expect(manyText).not.toContain("--supersedes");
  // A chore, and a node with no reference in common, list nothing.
  expect(p.ok(["commit", "--chore", "-m", "tidy", "--ref", "config.json"]).alsoResting).toEqual([]);
  expect(p.ok(["commit", "-m", "No references"]).alsoResting).toEqual([]);
});

test("status and commit name the project whose graph they use, from a subfolder too", () => {
  const p = plotProject();
  const other = plotProject();
  const root = realpathSync(p.dir);
  mkdirSync(join(p.dir, "sub"));
  const sub = { cwd: join(p.dir, "sub") };
  expect(p.ok(["status"], sub).project).toBe(root);
  expect(p.ok(["status"], { ...sub, text: true }).split("\n")[0]).toBe(`Project: ${root}`);
  const out = p.ok(["commit", "-m", "Here"], { ...sub, text: true });
  expect(out.trimEnd().split("\n").at(-1)).toBe(`Project: ${root}`);
  // Another repository has its own graph, and says so.
  expect(other.ok(["status"]).project).toBe(realpathSync(other.dir));
  expect(other.ok(["context", "--brief"]).nodes).toEqual([]);
});

test("no label has a meaning to the tool: a labelled statement supersedes any other, and a commit lists no labelled ones", () => {
  const p = plotProject();
  const rule = p.commit("The overview has two columns");
  const out = p.ok(["commit", "-m", "The overview's two columns do not fit a small window", "--label", "open", "--supersedes", rule]);
  expect(out.node.supersedes).toEqual([rule]);
  expect(out.open).toBeUndefined();
  expect(p.ok(["commit", "-m", "Next"], { text: true })).not.toContain("Open:");
  expect(p.run(["commit", "-m", "x", "--reopen", "words"]).code).not.toBe(0);
});

test("--twig saves a node beside the branch: the branch, the head and unsaved document edits stay", () => {
  const p = plotProject();
  const rule = p.commit("The overview has two columns");
  p.doc("notes.md", "a draft\n");
  const out = p.ok(["commit", "--twig", "-m", "The overview might have three columns", "--supersedes", rule]);
  expect([out.twig, out.branch, out.onBranch, out.documents]).toEqual([true, null, false, []]);
  expect(p.ok(["commit", "--twig", "-m", "A second twig"], { text: true })).toContain("[twig ");
  // Nothing moved, and what the twig supersedes still stands on the branch.
  let s = p.ok(["status"]);
  expect([s.branch, s.head.id, s.documents.length]).toEqual(["main", rule, 1]);
  expect(p.ok(["context"]).nodes.map((n: any) => n.id)).toEqual([rule]);
  expect(s.twigs.map((n: any) => n.statement).sort()).toEqual(["A second twig", "The overview might have three columns"]);
  expect(p.ok(["status"], { text: true })).toContain("Twigs: 2 nodes that no branch reaches (plot show ");
  // The edit goes into the next ordinary commit, and the twigs still hang from the path.
  const next = p.ok(["commit", "-m", "The overview has a header"]);
  expect(next.documents).toHaveLength(1);
  expect(p.ok(["status"]).twigs).toHaveLength(2);

  // Taken by a merge: a branch reaches it, and what it supersedes is carried out.
  p.ok(["merge", out.node.id]);
  p.ok(["commit", "-m", "Three columns are taken", "--keep-rest"]);
  s = p.ok(["status"]);
  expect(s.twigs.map((n: any) => n.statement)).toEqual(["A second twig"]);
  expect(p.ok(["context"]).nodes.map((n: any) => n.id)).not.toContain(rule);
  // Dismissed by a chore that supersedes it.
  p.ok(["commit", "--chore", "-m", "The second twig is dismissed", "--supersedes", s.twigs[0].id]);
  expect(p.ok(["status"]).twigs).toEqual([]);
  expect(p.ok(["status"], { text: true })).not.toContain("Twigs:");
});

test("a twig counts once for each end, only where it hangs from the path, and needs a node to hang from", () => {
  const p = plotProject();
  expect(p.run(["commit", "--twig", "-m", "Too early"]).json.error.reason).toContain("hangs from a node");
  p.commit("Start");
  p.ok(["branch", "side"]);
  p.commit("Side one");
  p.commit("Side two");
  p.ok(["commit", "--twig", "-m", "Beside the side branch"]);
  p.ok(["checkout", "main"]);
  // Main does not hold the node the twig hangs from. The side branch is pending.
  let s = p.ok(["status"]);
  expect([s.twigs, s.pending]).toEqual([[], ["side"]]);
  expect(p.ok(["status"], { text: true })).toContain("Pending: 1 branch not merged into main (side)");
  // A branch whose name is deleted leaves its end as a twig, however many nodes lead up to it: here
  // the end is the twig already made from it, so it is still one, and it now hangs from Start.
  p.ok(["branch", "-d", "side"]);
  s = p.ok(["status"]);
  expect([s.twigs.map((n: any) => n.statement), s.pending]).toEqual([["Beside the side branch"], []]);
  // During a merge a twig is refused, and it is no part of the grouping.
  expect(p.run(["commit", "--twig", "-m", "x", "--corpus", "sync"]).json.error.reason).toContain("no corpus");
});

test("an empty name, or the folder of a branch, is refused with a next step and makes no node", () => {
  const p = plotProject();
  const id = p.commit("Two columns");
  p.ok(["branch", "feat/a"]);
  const empty = p.run(["commit", "-m", "Three columns", "--supersedes", ""]);
  expect(empty.code).toBe(1);
  expect(empty.json.error.reason).toBe("the name of a node or branch is empty");
  expect(empty.json.error.hint).toContain("leave out the option");
  for (const args of [["show", ""], ["checkout", ""], ["branch", "-d", ""], ["show", "feat"], ["checkout", "feat"], ["branch", "-d", "feat"], ["commit", "-m", "x", "--supersedes", "feat"]]) {
    const r = p.run(args);
    expect(r.code).toBe(1);
    expect(JSON.stringify(r.json.error)).not.toContain("internal error");
  }
  expect(p.ok(["log"]).nodes.map((n: any) => n.id)).toEqual([id]);
});

test("a commit lists the statements that read alike, without the ones it supersedes, and infers nothing", () => {
  const p = plotProject();
  const old = p.commit("Variable names end with '_m'");
  p.commit("Function names start with 'x_'");
  p.commit("The office is closed on the first Monday of the month");
  const now = p.ok(["commit", "-m", "Variable names end with '_wr'"]);
  expect(now.alike.map((n: any) => n.id)).toEqual([old]);
  expect(p.ok(["context"]).nodes).toHaveLength(4);
  const text = p.ok(["commit", "-m", "The names of variables end with '_x'", "--supersedes", old], { text: true });
  expect(text).toContain("About the same thing, by their words. Most can hold beside the new one, and then stay:\n  " + now.node.id);
  expect(text).not.toContain(`  ${old} `);
  expect(text).toContain("--supersedes <node>");
  expect(p.ok(["commit", "-m", "Tickets are printed on yellow paper"]).alike).toEqual([]);
  expect(p.ok(["commit", "--chore", "-m", "Variable names end with '_wr', typo fixed"]).alike).toEqual([]);
});
