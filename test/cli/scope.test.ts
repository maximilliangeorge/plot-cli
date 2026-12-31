import { expect, test } from "bun:test";
import { plotProject } from "../helpers";

const statements = (out: any) => out.nodes.map((n: any) => n.statement);
const text = { text: true } as const;

function withBilling() {
  const p = plotProject();
  p.commit("Every report opens with a summary");
  const scope = p.commit("How customers are charged: plans, invoices, refunds", "--scope-of", "billing");
  const refunds = p.commit("Refunds go through support", "--corpus", "billing");
  return { p, scope, refunds };
}

test("the scopes stand before the statements, and are no statement themselves", () => {
  const { p, refunds } = withBilling();
  const ctx = p.ok(["context"]);
  expect(statements(ctx)).toEqual(["Every report opens with a summary", "Refunds go through support"]);
  expect(ctx.scopes.map((s: any) => [s.name, s.nodes, s.scopes[0].statement])).toEqual([["billing", 1, "How customers are charged: plans, invoices, refunds"]]);
  const brief = p.ok(["context", "--brief"], text);
  expect(brief).toContain("  billing (1): How customers are charged: plans, invoices, refunds\n\n");
  expect(brief).toContain(`${refunds} [billing] Refunds go through support`);
  expect(p.ok(["context", "--brief", "--page", "1"], text)).toContain("billing (1): How customers");
  const status = p.ok(["status"]);
  expect(status.statements).toBe(2);
  expect(status.corpora).toEqual({ digests: 0, stale: [], unscoped: [], naked: 1, sinceTidy: null });
});

test("a commit into a corpus prints its scope, and asks for one where there is none", () => {
  const { p } = withBilling();
  const out = p.ok(["commit", "-m", "Plans renew each month", "--corpus", "billing"], text);
  expect(out).toContain("Filed in billing, which holds: How customers are charged: plans, invoices, refunds");
  expect(out).toContain("plot commit --scope-of billing");
  const fresh = p.ok(["commit", "-m", "Tours are at noon", "--corpus", "visits"], text);
  expect(fresh).toContain("Filed in visits, which has no scope yet");
  expect(fresh).toContain("The other corpora: billing");
  expect(p.ok(["status"], text)).toContain("1 corpus without a scope (visits)");
  expect(p.ok(["context", "--brief"], text)).toContain("visits (1): no scope yet");
  expect(p.ok(["commit", "-m", "Prices have no decimals"], text)).not.toContain("Filed in");
});

test("a new scope replaces the one before it without being told", () => {
  const { p, scope } = withBilling();
  const second = p.commit("How customers are charged, and what a plan costs", "--scope-of", "billing");
  const list = p.ok(["corpus"]);
  expect(list.corpora[0].scopes).toEqual([{ id: second, statement: "How customers are charged, and what a plan costs" }]);
  expect(p.ok(["show", second]).nodes[0].supersedes).toEqual([scope]);
  expect(p.ok(["corpus"], text)).toContain(`  scope ${second}: How customers are charged, and what a plan costs`);
  expect(p.ok(["corpus", "billing"], text)).toStartWith(`${second} [scope of billing] `);
});

test("a scope takes statements that are in no corpus, and a corpus may start with its scope alone", () => {
  const p = plotProject();
  const a = p.commit("Tours are at noon");
  p.commit("When and how people visit", "--scope-of", "visits", "--take", a);
  expect(p.ok(["show", a]).nodes[0].corpora).toEqual(["visits"]);
  p.commit("When and how people visit, and who guides them", "--scope-of", "visits");
  expect(p.ok(["show", a]).nodes[0].corpora).toEqual(["visits"]);
  p.commit("Who works here", "--scope-of", "staff");
  expect(p.ok(["corpus"]).corpora.map((c: any) => [c.name, c.nodes])).toEqual([["staff", 0], ["visits", 1]]);
});

test("a scope that supersedes a scope of another name renames the corpus", () => {
  const { p, scope, refunds } = withBilling();
  p.commit("How customers are charged", "--scope-of", "payments", "--supersedes", scope);
  expect(p.ok(["show", refunds]).nodes[0].corpora).toEqual(["payments"]);
  expect(p.ok(["corpus"]).corpora.map((c: any) => c.name)).toEqual(["payments"]);
  // The old name still leads to the corpus.
  p.commit("How customers are charged, refunds too", "--scope-of", "billing");
  expect(p.ok(["corpus"]).corpora.map((c: any) => [c.name, c.scopes.length])).toEqual([["payments", 1]]);
});

test("a scope leaves digests as they are, and a digest leaves the scope", () => {
  const { p, scope, refunds } = withBilling();
  p.commit("Everything", "--digest");
  const d = p.commit("Customers are charged monthly", "--digest-of", "billing", "--take", refunds);
  p.commit("Everything, with billing folded", "--digest", "--supersedes", p.ok(["corpus"]).top.digests[0].id);
  p.commit("How customers are charged", "--scope-of", "billing");
  const status = p.ok(["status"]);
  expect(status.corpora.stale).toEqual([]);
  expect(p.ok(["context", "--brief"], text)).toContain("billing (1): How customers are charged");
  const r = p.run(["commit", "-m", "x", "--digest-of", "billing", "--supersedes", d, "--supersedes", scope]);
  expect(r.json.error.reason).toContain("is a scope, which stays beside the digest");
});

test("what a scope cannot go with is refused", () => {
  const { p, scope, refunds } = withBilling();
  const reason = (...a: string[]) => p.run(["commit", "-m", "x", ...a]).json.error.reason;
  expect(reason("--scope-of", "a b")).toContain("not a valid corpus name");
  expect(reason("--scope-of", "billing", "--corpus", "visits")).toContain("describes one corpus");
  expect(reason("--scope-of", "billing", "--chore")).toContain("a scope is no chore");
  expect(reason("--scope-of", "billing", "--twig")).toContain("a twig is in no corpus");
  expect(reason("--scope-of", "billing", "--supersedes", refunds)).toContain("is no scope");
  expect(reason("--digest-of", "visits", "--take", scope)).toContain("is a scope, which is in no corpus");
});

test("two branches that each wrote a scope merge, show both, and the next one replaces both", () => {
  const { p } = withBilling();
  p.ok(["branch", "side"]);
  p.commit("Charging, as the side says", "--scope-of", "billing");
  p.ok(["checkout", "main"]);
  p.commit("Charging, as main says", "--scope-of", "billing");
  p.ok(["merge", "side"]);
  p.ok(["commit", "-m", "Both sides hold", "--keep-rest"]);
  expect(p.ok(["context"]).scopes[0].scopes.length).toBe(2);
  p.commit("Charging", "--scope-of", "billing");
  expect(p.ok(["context"]).scopes[0].scopes.map((s: any) => s.statement)).toEqual(["Charging"]);
});

test("a replacement that leaves the corpus draws a notice", () => {
  const { p, refunds } = withBilling();
  const r = p.run(["commit", "-m", "Refunds go through the shop", "--supersedes", refunds]);
  expect(r.json.warnings.join()).toContain("was filed in billing");
  const q = p.run(["commit", "-m", "Refunds go through a form", "--supersedes", r.json.node.id, "--corpus", "billing"]);
  expect(q.json.warnings).toEqual([]);
});
