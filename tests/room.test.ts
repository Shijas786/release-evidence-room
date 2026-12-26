import assert from "node:assert/strict";
import { test } from "node:test";
import { extractHtml, extractMarkdown, scrapeDocs } from "../src/lib/firecrawl";
import { transition } from "../src/lib/model";
import { seeds } from "../src/lib/seeds";

const at = "2026-12-26T13:00:00.000Z";
const checkout = seeds[0];

test("retry preserves passing checks and verification resolves but retains the incident", () => {
  const retried = transition(checkout, { kind: "retry" }, at, "retry");
  assert.equal(retried.step, "retried");
  assert.equal(retried.checks.filter(check => check.status === "verified").length, 3);
  assert.equal(retried.incident?.status, "unresolved");
  const verified = transition(retried, { kind: "verify" }, at, "verify");
  assert.equal(verified.step, "verified");
  assert.equal(verified.incident?.eventId, checkout.incident?.eventId);
  assert.equal(verified.incident?.status, "resolved");
  assert.deepEqual(verified.events.slice(-2).map(event => event.step), ["retried", "verified"]);
  const assigned = transition(verified, { kind: "assign", reviewer: "  Casey  " }, at, "assign");
  const signed = transition(assigned, { kind: "decide", status: "approve", note: " Evidence reviewed. " }, at, "sign");
  assert.equal(signed.reviewer, "Casey");
  assert.deepEqual(signed.decision, { status: "approve", note: "Evidence reviewed.", at });
  assert.equal(checkout.incident?.status, "unresolved");
});

test("pending room starts checks and can record a held release", () => {
  const pending = seeds[2];
  const running = transition(pending, { kind: "run" }, at, "run");
  assert.equal(running.step, "running");
  assert.equal(running.checks.filter(check => check.status === "running").length, 4);
  const failed = transition(running, { kind: "trigger", incident: checkout.incident! }, at, "trigger");
  assert.equal(failed.step, "failed");
  assert.equal(failed.checks.filter(check => check.status === "verified").length, 3);
  const held = transition(failed, { kind: "decide", status: "hold", note: "Wait for a retry." }, at, "hold");
  assert.equal(held.decision?.status, "hold");
});

test("invalid or empty reviewer actions do not advance the release", () => {
  assert.throws(() => transition(checkout, { kind: "verify" }, at, "1"), /Retry/);
  assert.throws(() => transition(checkout, { kind: "decide", status: "approve", note: "Ship" }, at, "2"), /Verify/);
  assert.throws(() => transition(checkout, { kind: "assign", reviewer: "  " }, at, "3"), /reviewer/);
  assert.throws(() => transition(checkout, { kind: "decide", status: "hold", note: "" }, at, "4"), /decision note/);
});

test("HTML quotes are anchored to headings, with chrome removed and blank pages handled", () => {
  const url = new URL("https://docs.example.com/guide");
  const passage = "You can retry this operation without accidentally performing the same operation twice.";
  const html = `<nav><p>${passage}</p></nav><main><h1>Checkout</h1><h2 id="retry">Retries</h2><p>${passage}</p></main>`;
  const result = extractHtml(html, url);
  assert.equal(result.title, "Checkout");
  assert.equal(result.evidence.length, 1);
  assert.deepEqual(({ title: result.evidence[0].title, url: result.evidence[0].url, quote: result.evidence[0].quote, source: result.evidence[0].source }),
    { title: "Retries", url: url.href + "#retry", quote: passage, source: "LIVE HTTP SCRAPE" });
  assert.deepEqual(extractHtml("<main><h1>Empty guide</h1></main>", url).evidence, []);
});

test("Firecrawl markdown quotes preserve passage text and source labeling", () => {
  const url = new URL("https://docs.example.com/guide");
  const result = extractMarkdown("# Checkout\n\n## Retries\n\nUse an **idempotency key** to retry without performing the same operation twice.", url);
  assert.equal(result.evidence[0].title, "Retries");
  assert.equal(result.evidence[0].quote, "Use an idempotency key to retry without performing the same operation twice.");
  assert.equal(result.evidence[0].source, "LIVE FIRECRAWL");
  assert.deepEqual(extractMarkdown("", url).evidence, []);
});

test("scanning rejects non-public and invalid URLs", async () => {
  await assert.rejects(scrapeDocs("http://127.0.0.1/"), /Only public/);
  await assert.rejects(scrapeDocs("not a URL"), /valid public docs URL/);
});
