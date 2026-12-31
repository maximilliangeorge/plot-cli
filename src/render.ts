// The only place output formats live: every command's data as plain text.
import { refuse } from "./errors";
import type * as C from "./commands";
import type * as U from "./update";

type Result =
  | Awaited<ReturnType<typeof C.init>>
  | ReturnType<typeof C.push>
  | ReturnType<typeof C.pull>
  | ReturnType<typeof C.status>
  | ReturnType<typeof C.commit>
  | ReturnType<typeof C.cherryPick>
  | ReturnType<typeof C.branchList>
  | ReturnType<typeof C.branchCreate>
  | ReturnType<typeof C.branchDelete>
  | ReturnType<typeof C.branchRename>
  | ReturnType<typeof C.checkout>
  | ReturnType<typeof C.merge>
  | ReturnType<typeof C.context>
  | ReturnType<typeof C.log>
  | ReturnType<typeof C.show>
  | ReturnType<typeof C.corpus>
  | ReturnType<typeof C.grep>
  | ReturnType<typeof C.diff>
  | ReturnType<typeof C.docDiff>
  | ReturnType<typeof C.refs>
  | ReturnType<typeof C.drift>
  | ReturnType<typeof U.update>
  | { type: "version"; version: string };

export type { Result };

const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

const short = (pin: string) => (pin === "none" ? "none" : pin.slice(0, 7));

const counts = (a: number | null, r: number | null) => (a === null || r === null ? "" : `  (+${a} −${r})`);

export function refLine(r: C.RefView): string {
  if (r.url || r.pin === undefined) return `ref ${r.target}`;
  let s = `ref ${r.target} ${short(r.pin)}`;
  if (r.dirty) s += " dirty";
  if (r.drift) s += ` [drifted → ${short(r.drift.to)}]`;
  return s;
}

// What a digest stands for and how it stands, as in "digest of sync, 22 nodes, stale: 2 joined".
function digestMark(n: C.NodeView): string {
  let s = n.digestOf === null ? "digest of the top" : `digest of ${n.digestOf}`;
  const d = n.digest;
  if (!d) return s;
  s += `, ${plural(d.nodes, "node")}`;
  if (!d.stale) return s;
  const why = [
    ...(d.joined.length ? [`${d.joined.length} joined`] : []),
    ...(d.superseded.length ? [`${d.superseded.length} superseded`] : []),
  ];
  return `${s}, stale: ${why.length ? why.join(", ") : "a digest under it is stale"}`;
}

// A line of the context: a digest carries what it stands for, a node shown
// from a corpus carries the corpus.
function contextLine(n: C.NodeView): string {
  const tag = n.digestOf !== undefined ? `[${digestMark(n)}] ` : n.scopeOf !== undefined ? `[scope of ${n.scopeOf}${n.fold ? ", folded" : ""}] ` : n.corpora?.length ? `[${n.corpora.join(", ")}] ` : "";
  return `${n.id} ${tag}${n.statement}${marks(n, false)}`;
}

function marks(n: C.NodeView, corpora = true): string {
  const m: string[] = [];
  if (n.chore) m.push("chore");
  if (corpora && n.digestOf !== undefined) m.push(n.digestOf === null ? "digest of the top" : `digest of ${n.digestOf}`);
  if (corpora && n.scopeOf !== undefined) m.push(`scope of ${n.scopeOf}`);
  if (corpora && n.corpora?.length) m.push(`in ${n.corpora.join(", ")}`);
  if (n.supersededBy) m.push(`superseded by ${n.supersededBy}`);
  if (n.labels.length) m.push(...n.labels.map((l) => `label: ${l}`));
  return m.length ? `  (${m.join(", ")})` : "";
}

const indent = (text: string, by = "  ") =>
  text
    .split("\n")
    .map((l) => (l ? by + l : l))
    .join("\n");

function nodeBlock(n: C.NodeView): string {
  const lines = [contextLine(n)];
  if (n.body) lines.push(indent(n.body));
  for (const r of n.refs ?? []) lines.push(`  ${refLine(r)}`);
  return lines.join("\n");
}

function fullNode(n: C.NodeView): string {
  const lines = [`node ${n.fullId}`];
  for (const p of n.parents) lines.push(`parent ${p}`);
  for (const s of n.supersedes) lines.push(`supersedes ${s}`);
  if (n.supersededBy) lines.push(`superseded by ${n.supersededBy}`);
  if (n.chore) lines.push("chore");
  if (n.from) lines.push(`from ${n.from}`);
  for (const c of n.corpora ?? []) lines.push(`corpus ${c}`);
  if (n.digestOf !== undefined) lines.push(digestMark(n));
  if (n.scopeOf !== undefined) lines.push(`scope of ${n.scopeOf}${n.fold ? ", folded" : ""}`);
  if (n.takes?.length) lines.push(`takes ${n.takes.join(" ")}`);
  if (n.confirms) lines.push(`confirms ${n.confirms}`);
  if (n.code) lines.push(`code ${n.code.branch ?? "(no branch)"} ${short(n.code.commit)}`);
  for (const r of n.refs ?? []) lines.push(refLine(r));
  for (const l of n.labels) lines.push(`label ${l}`);
  if (n.documents?.length) lines.push(`documents ${n.documents.join(", ")}`);
  lines.push(`author ${n.author}`, `date ${n.date}`, "", indent(n.statement, "    "));
  if (n.body) lines.push("", indent(n.body, "    "));
  return lines.join("\n");
}

const scopeText = (c: { scopes: { statement: string }[] }) => c.scopes.map((s) => s.statement).join(" / ");

// What is filed where, printed before the statements of the context. A corpus
// that sits inside another is set in under it.
function scopeBlock(scopes: C.CorpusScope[]): string {
  const known = new Set(scopes.map((c) => c.name));
  const under = (name: string | null, depth: number, above: string[]): string[] =>
    scopes
      .filter((c) => !above.includes(c.name) && (name === null ? !c.inside.some((x) => known.has(x)) : c.inside.includes(name)))
      .flatMap((c) => [`${"  ".repeat(depth)}${c.name} (${c.nodes}${c.folded ? ", folded" : ""}): ${scopeText(c) || "no scope yet"}`, ...under(c.name, depth + 1, [...above, c.name])]);
  return [
    "What each corpus holds. File a new statement in the one it fits best, the innermost one (--corpus <name>):",
    ...under(null, 1, []),
    ...(scopes.some((c) => c.folded) ? ["The statements of a folded corpus are left out below. To read them: plot corpus <name>…. To find the ones your task touches: plot grep --folded \"<what you were asked, word for word>\""] : []),
  ].join("\n");
}

type Filed = { name: string; nodes: number; folded?: boolean; scopes: { statement: string }[]; ask: "write" | "split" | "renew" | null; statements: { id: string; statement: string }[]; others: string[] };

// Of each corpus, plot grep --folded prints this many of the statements that a request touches.
const TOUCHED_SHOWN = 3;

// By corpus, the one with the closest statement first. Printed in one list, a long request filled it with the
// corpora that share its common words, and the one statement of another corpus came last or was cut off.
function foldedLines(nodes: C.NodeView[]): string {
  const groups = new Map<string, C.NodeView[]>();
  for (const n of nodes) {
    const name = n.corpora?.filter(Boolean).join(", ") ?? "";
    groups.set(name, [...(groups.get(name) ?? []), n]);
  }
  return (
    [...groups]
      .flatMap(([name, ns]) => [
        `${name || "in no corpus"}:`,
        ...ns.slice(0, TOUCHED_SHOWN).map((n) => `  ${n.id} ${n.statement}${marks(n, false)}`),
        ...(ns.length > TOUCHED_SHOWN ? [`  and ${ns.length - TOUCHED_SHOWN} more${name ? `: plot corpus ${name.replaceAll(", ", " ")}` : ""}`] : []),
      ])
      .join("\n") || "Nothing the context leaves out shares a word with it."
  );
}

function filedLines(f: Filed): string[] {
  const write = `plot commit --scope-of ${f.name} -m "<what kinds of statements belong in it>"`;
  const list = f.statements.map((n) => `    ${n.id} ${n.statement}`);
  switch (f.ask) {
    case "write":
      return [
        `Filed in ${f.name}, which has no scope yet. Write it now: ${write}`,
        ...(f.others.length ? [`  The other corpora: ${f.others.join(", ")}`] : []),
      ];
    case "split":
      return [
        `Filed in ${f.name}, which now holds ${f.nodes} statements, too many to open for one task. Split it now: give each group that belongs together a corpus of its own inside it, and leave there only what fits no group. For each group:`,
        `  plot commit --scope-of <name> --corpus ${f.name} --take <node> --take <node> -m "<what kinds of statements belong in it>"`,
        "  Its statements:",
        ...list,
      ];
    case "renew":
      return [
        `Filed in ${f.name}. Its scope says: ${scopeText(f)}`,
        `  Filed there since the scope was written:`,
        ...list,
        `  If the scope does not name the kind of any of these, write it again now, covering them all: ${write}`,
        ...(f.folded ? ["  The corpus is folded, and these are shown until its scope is written again. Leave that while one of them is a rule that every session has to see."] : []),
      ];
    default:
      return [`Filed in ${f.name}.`];
  }
}

function docChanges(changes: { path: string; change: string }[]): string[] {
  return changes.map((c) => `  ${c.change.padEnd(8)} ${c.path}`);
}

// Agent harnesses put a longer printout in a file and show only its beginning:
// Claude Code does so past 30,000 characters. Sessions then searched the file,
// and many never saw the whole list. The room left is for the conventions,
// about 10,000 characters, which sessions often print in the same command.
const PAGE = 18_000;

/** One page of a long list. No block is split, so one longer than a page has a page to itself. */
function onePage(blocks: string[], sep: string, page: number): string {
  const pages: string[][] = [[]];
  let size = 0;
  for (const b of blocks) {
    if (size && size + sep.length + b.length > PAGE) {
      pages.push([]);
      size = 0;
    }
    size += (size ? sep.length : 0) + b.length;
    pages.at(-1)!.push(b);
  }
  const all = pages.length;
  if (page > all) refuse(all === 1 ? "the list has only one page" : `the list has only ${all} pages`, `the same command with --page ${all}`);
  const next = page < all ? `; go on with the same command and --page ${page + 1}` : page > 1 ? ", the last" : ", all of it";
  return `Page ${page} of ${all}${next}\n\n${pages[page - 1]!.join(sep)}`;
}

export function renderText(r: Result): string {
  switch (r.type) {
    case "init": {
      if ("already" in r && r.already) {
        return r.worktreeCreated
          ? `This project already has a context history; this worktree is set up on ${r.branch ?? "a detached head"}.`
          : `This project already has a context history (${r.store}).`;
      }
      if ("pulled" in r && r.pulled) {
        const lines = [`Pulled ${r.pulled.remote}'s context history: ${r.pulled.nodes} nodes, ${r.pulled.branches} branches. On branch ${r.branch}.`];
        if (r.hint) lines.push(r.hint.replace(/^./, (c) => c.toUpperCase()) + ".");
        return lines.join("\n");
      }
      return `Made an empty context history in ${r.store} with branch ${r.branch}. The first commit becomes the root.`;
    }
    case "push": {
      const lines = [`Pushed the context history (${r.nodes} nodes, ${r.branches} branches) to ${r.remote}'s plot branch.`];
      if (r.keptHere.length) {
        const n = r.keptHere.length;
        const names = r.keptHere.slice(0, 5).join(", ") + (n > 5 ? ` and ${n - 5} more` : "");
        lines.push(
          `Not sent: what was read of ${n} file${n === 1 ? "" : "s"} that git does not hold in that version (${names}). The copies stay on this machine; the nodes and the file names are sent.`,
        );
      }
      return lines.join("\n");
    }
    case "pull": {
      const lines = [`Pulled from ${r.remote}: ${r.newNodes} new node${r.newNodes === 1 ? "" : "s"}.`];
      if (r.created.length) lines.push(`New branches: ${r.created.join(", ")}`);
      if (r.fastForwarded.length) lines.push(`Moved on: ${r.fastForwarded.join(", ")}`);
      for (const d of r.diverged) {
        lines.push(`${d.name} moved on both sides: kept local ${d.local}; ${r.remote} has ${d.remote} (plot merge ${d.remote} to bring it in)`);
      }
      if (r.notRecreated.length) lines.push(`Not recreated (deleted here): ${r.notRecreated.join(", ")}`);
      if (r.headMoved) lines.push("The head followed its branch; working documents were updated.");
      return lines.join("\n");
    }
    case "version":
      return `plot ${r.version}`;
    case "update":
      if (r.upToDate) return `plot is up to date (${short(r.to)}).`;
      return [
        `Updated plot ${short(r.from)} → ${short(r.to)}${r.commits === undefined ? "" : ` (${r.commits} commit${r.commits === 1 ? "" : "s"})`}.`,
        "Plugin refreshed; restart Claude Code sessions to load the new skills.",
        ...(r.conventionsChanged
          ? ["Plot's default conventions changed. A project with its own conventions.md keeps it as it is; ask your agent there what is new in the defaults."]
          : []),
      ].join("\n");
    case "status": {
      const lines: string[] = [`Project: ${r.project}`];
      const at = r.head ? `at ${r.head.id}: ${r.head.statement}` : "with no nodes yet";
      lines.push(r.branch ? `On branch ${r.branch} ${at}` : `Head detached ${at}`);
      if (r.branchTip) {
        lines.push(`${r.branch} has moved on to ${r.branchTip} since this worktree's head; plot checkout ${r.branch} to follow it (commit document edits first)`);
      }
      if (r.merge) lines.push(`Merging ${r.merge.theirs}: ${r.merge.toSettle.length} statements to keep or supersede (${r.merge.toSettle.join(" ")})`);
      if (r.documents.length) lines.push("Changed working documents:", ...docChanges(r.documents));
      else lines.push("Working documents: no changes");
      let code = r.code ? `Code: ${r.code.branch ?? "(no branch)"} ${short(r.code.commit)}` : "Code: no commits yet";
      if (r.codeSince) {
        code += `; ${plural(r.codeSince.commits, "commit")} since the head node was made (git log ${short(r.codeSince.commit)}..HEAD)`;
      }
      lines.push(code);
      if (r.pairedBranch) {
        lines.push(
          `The code is on ${r.pairedBranch}, which has a Plot branch of the same name, but this worktree is on the Plot branch ${r.branch}; plot checkout ${r.pairedBranch} if the work belongs there`,
        );
      }
      lines.push(
        r.drifted
          ? `Drift: ${plural(r.drifted, "drifted reference")} in ${plural(r.driftedFiles, "file")} (plot drift)`
          : "Drift: 0 drifted references",
      );
      lines.push(`Context: ${plural(r.statements, "statement")}`);
      // A report is a copy for readers; it is named only where one exists.
      for (const b of r.reports) {
        lines.push(
          b.since === null
            ? `Report: ${b.path} names node ${b.at}, which is not in this context history`
            : `Report: ${b.path} is ${b.since ? `${plural(b.since, "statement")} behind` : "up to date"} (written at ${b.at})`,
        );
      }
      if (r.corpora) {
        const c = r.corpora;
        const growth = c.sinceTidy === null ? ", not tidied yet" : c.sinceTidy ? `, ${c.sinceTidy} since the last tidy pass` : "";
        const unscoped = c.unscoped.length ? `; ${plural(c.unscoped.length, "corpus", "corpora")} without a scope (${c.unscoped.join(", ")})` : "";
        const stale = c.stale.length ? `, ${c.stale.length} stale (${c.stale.join(", ")})` : "";
        lines.push(`Corpora: ${plural(c.digests, "digest")}${stale}${c.folded ? `, ${c.folded.length} folded under a scope (${c.folded.join(", ")})` : ""}; ${plural(c.naked, "naked node")}${growth}${unscoped}`);
      }
      const labels = Object.entries(r.labels);
      if (labels.length) lines.push(`Labels: ${labels.map(([l, n]) => `${l} ${n}`).join(", ")}`);
      if (r.twigs.length) {
        const shown = r.twigs.slice(0, 8).map((n) => n.id);
        lines.push(`Twigs: ${plural(r.twigs.length, "node")} that no branch reaches (plot show ${shown.join(" ")}${r.twigs.length > shown.length ? " …" : ""})`);
      }
      if (r.pending.length) {
        const shown = r.pending.slice(0, 8);
        lines.push(`Pending: ${plural(r.pending.length, "branch", "branches")} not merged into main (${shown.join(", ")}${r.pending.length > shown.length ? ", …" : ""})`);
      }
      lines.push(
        r.everPushed
          ? `Push: ${r.unpushed} node${r.unpushed === 1 ? "" : "s"} not pushed`
          : `Push: never pushed (${r.unpushed} node${r.unpushed === 1 ? "" : "s"})`,
      );
      return lines.join("\n");
    }
    case "commit":
    case "cherry-pick": {
      const where = r.type === "commit" && r.twig ? "twig" : (r.branch ?? "off-branch");
      const lines = [`[${where} ${r.node.id}] ${r.node.statement}`];
      if (r.type === "commit") {
        if (r.merged) lines.push(`Merged ${r.merged}.`);
        lines.push(...docChanges(r.documents));
        for (const f of r.filed) lines.push(...filedLines(f));
        for (const f of r.alsoResting) {
          if (f.nodes.length) lines.push(`Also resting on ${f.target}:`, ...f.nodes.map((n) => `  ${n.id} ${n.statement}`));
          else lines.push(`Also resting on ${f.target}: ${f.statements} statements (plot refs ${f.target})`);
        }
        if (r.alike.length) lines.push("About the same thing, by their words. Most can hold beside the new one, and then stay:", ...r.alike.map((n) => `  ${n.id} ${n.statement}`));
        if (r.alike.length || r.alsoResting.some((f) => f.nodes.length)) {
          lines.push(
            `If one of these can no longer hold beside ${r.node.id}, supersede it: plot commit --chore -m "<node> is replaced by ${r.node.id}" --supersedes <node>`,
          );
        }
      } else lines.push(`  from ${r.from}`);
      lines.push(`Project: ${r.project}`);
      return lines.join("\n");
    }
    case "branch-list":
      return r.branches
        .map((b) => `${b.current ? "*" : " "} ${b.name}  ${b.tip ? `${b.tip} ${b.statement}` : "(no nodes)"}`)
        .join("\n");
    case "branch-create":
      return `Made branch ${r.name} at ${r.at ?? "the start"}${r.switched ? "; this worktree is now on it" : ` (plot checkout ${r.name} to work on it)`}.`;
    case "branch-delete":
      return `Deleted branch ${r.name}${r.tip ? ` (was ${r.tip}; its nodes stay reachable by ID)` : ""}.`;
    case "branch-rename":
      return `Renamed branch ${r.from} to ${r.to}.`;
    case "checkout": {
      const at = r.head ? `${r.head.id}: ${r.head.statement}` : "the start (no nodes yet)";
      const lines = [r.branch ? `On branch ${r.branch} at ${at}` : `Head at ${at}, not on a branch. To make nodes from here, run plot branch <name>.`];
      if (r.documents.length) lines.push(`Working documents swapped: ${r.documents.join(", ")}`);
      return lines.join("\n");
    }
    case "merge-abort":
      return `Aborted the merge of ${r.theirs}; working documents are back as they were.`;
    case "merge-noop":
      return `${r.theirs} is already part of this path; nothing to merge.`;
    case "merge-ff":
      return [
        `${r.ours} had nothing of its own since ${r.theirs} split off, so it moved on to ${r.head.id} with no merge node (plot merge --no-ff for the manual pass).`,
        `${plural(r.statements.length, "statement")} taken:`,
        ...r.statements.map((n) => `  ${n.id} ${n.statement}`),
        ...r.documents.map((d) => `  swapped ${d}`),
      ].join("\n");
    case "merge": {
      const lines = [`Merging ${r.theirs} into ${r.ours}${r.base ? ` (they split after ${r.base})` : " (no shared node)"}.`, ""];
      lines.push("Statements to keep or supersede:");
      lines.push(`  on ${r.ours}:`, ...(r.oursStatements.length ? r.oursStatements.map((n) => `    ${n.id} ${n.statement}`) : ["    (none)"]));
      lines.push(`  on ${r.theirs}:`, ...(r.theirsStatements.length ? r.theirsStatements.map((n) => `    ${n.id} ${n.statement}`) : ["    (none)"]));
      lines.push("", `Working documents are ${r.ours}'s. Read-only copies beside them:`);
      lines.push(`  ${r.theirsDir}/  ${r.theirs}'s versions`, `  ${r.baseDir}/  versions from before the split`);
      for (const d of r.documents) lines.push(`  ${d.path}: ${d.state}`);
      lines.push("", `Finish with plot commit -m "<statement>" --keep <node> / --supersedes <node> (or --keep-rest), or back out with plot merge --abort.`);
      return lines.join("\n");
    }
    case "context": {
      const blocks = r.nodes.map((n) => (r.brief ? contextLine(n) : nodeBlock(n)));
      const sep = r.brief ? "\n" : "\n\n";
      const extra = r.with.map((n) => (r.brief ? `${n.id} ${n.statement}` : nodeBlock(n)));
      if (extra.length) extra[0] = `${r.brief ? "\n" : ""}Named from elsewhere:\n${extra[0]}`;
      if (!blocks.length) blocks.push(`(no statements on ${r.scope})`);
      if (r.scopes.length) blocks.unshift(scopeBlock(r.scopes) + (r.brief ? "\n" : ""));
      blocks.push(...extra);
      return r.page === undefined ? blocks.join(sep) : onePage(blocks, sep, r.page);
    }
    case "log":
      return r.nodes.map((n) => `${n.id} ${n.statement}${marks(n)}`).join("\n");
    case "show":
      return r.nodes.map(fullNode).join("\n\n");
    case "corpus-list": {
      const digests = (ds: { id: string; stale: boolean }[]) =>
        ds.length ? `digest ${ds.map((d) => `${d.id}${d.stale ? " (stale)" : ""}`).join(", ")}` : "no digest";
      const lines = r.corpora.flatMap((c) => [
        `${c.name}  ${plural(c.nodes, "node")}  ${c.folded ? "folded under its scope" : digests(c.digests)}${c.under.length ? `  under ${c.under.join(", ")}` : ""}`,
        ...c.scopes.map((s) => `  scope ${s.id}: ${s.statement}`),
      ]);
      lines.push(`(the top)  ${plural(r.top.naked, "naked node")}  ${digests(r.top.digests)}`);
      return lines.join("\n");
    }
    case "corpora":
      return r.corpora.map((c) => `${c.name}:\n${indent(renderText(c))}`).join("\n\n");
    case "corpus":
      return [
        ...(r.renamedFrom ? [`${r.renamedFrom} is now ${r.name}`] : []),
        ...r.scopes.map(contextLine),
        ...r.holds.map((c) => `Inside it: ${c.name} (${c.nodes}): ${scopeText(c) || "no scope yet"} (plot corpus ${c.name})`),
        ...r.digests.map(contextLine),
        ...r.nodes.map((n) => (n.digestOf !== undefined ? contextLine(n) : `${n.id} ${n.statement}${marks(n, false)}`)),
      ].join("\n");
    case "grep":
      if (r.folded) return foldedLines(r.nodes);
      return r.nodes
        .map((n) => [`${n.id} ${n.statement}${marks(n)}`, ...n.matchingLines.map((l) => `    ${l.trim()}`)].join("\n"))
        .join("\n");
    case "diff": {
      const side = (s: { name: string; nodes: C.NodeView[] }, other: string) =>
        [`On ${s.name}, not on ${other}:`, ...(s.nodes.length ? s.nodes.map((n) => `  ${n.id} ${n.statement}`) : ["  (none)"])].join("\n");
      return `${side(r.a, r.b.name)}\n\n${side(r.b, r.a.name)}`;
    }
    case "docdiff":
      return [`--- ${r.doc} at ${r.a}`, `+++ ${r.doc} at ${r.b}${r.gone ? " (deleted)" : ""}`, ...(r.lines.length ? r.lines.map((l) => `${l.op}${l.text}`) : ["(no change)"])].join("\n");
    case "refs":
      return r.nodes.map((n) => `${n.id} ${n.statement}${marks(n)}\n${(n.refs ?? []).map((x) => `  ${refLine(x)}`).join("\n")}`).join("\n");
    case "drift": {
      // One block per file: the nodes resting on it, then the commands that show the change.
      const files = new Map<string, C.DriftEntry[]>();
      for (const d of r.drifted) files.set(d.target, [...(files.get(d.target) ?? []), d]);
      return [...files.entries()]
        .map(([target, entries]) => {
          const lines = [entries.every((d) => d.deleted) ? `${target} (deleted)` : target];
          const diffs = new Map<string, string[]>();
          for (const d of entries) {
            const from = d.content ? "as read" : short(d.from);
            lines.push(`  ${d.node}  "${d.statement}"  ${from} → ${short(d.to)}${counts(d.added, d.removed)}`);
            if (d.diff) diffs.set(d.diff, [...(diffs.get(d.diff) ?? []), d.node]);
          }
          for (const [cmd, nodes] of diffs) lines.push(`  ${cmd}${diffs.size > 1 ? `  (${nodes.join(" ")})` : ""}`);
          return lines.join("\n");
        })
        .join("\n\n");
    }
  }
}
