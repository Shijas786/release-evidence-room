import { lookup } from "node:dns/promises";
import { randomUUID } from "node:crypto";
import { load } from "cheerio";
import ipaddr from "ipaddr.js";
import { Agent, fetch } from "undici";
import type { Evidence, Source } from "./model";

const MAX_BYTES = 2_000_000;
const MAX_QUOTES = 5;
const compact = (text: string) => text.replace(/\s+/g, " ").trim();

async function publicTarget(input: string) {
  let url: URL;
  try { url = new URL(input); } catch { throw new Error("Enter a valid public docs URL."); }
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port) {
    throw new Error("Use a public HTTP or HTTPS URL without credentials or a custom port.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!host.includes(".") && !ipaddr.isValid(host)) throw new Error("Only public docs URLs are allowed.");
  let addresses;
  try { addresses = await lookup(host, { all: true }); } catch { throw new Error("Could not resolve the docs hostname."); }
  if (!addresses.length || addresses.some(({ address }) => ipaddr.process(address).range() !== "unicast")) {
    throw new Error("Only public docs URLs are allowed.");
  }
  return { url, addresses };
}

export function extractHtml(html: string, url: URL): { title: string; evidence: Evidence[] } {
  const $ = load(html);
  $("script,style,noscript,nav,header,footer,aside,template,[hidden]").remove();
  const title = compact($("main h1, article h1, h1").first().text() || $("title").first().text()) || url.hostname;
  const main = $("main, article, [role='main']").first();
  const content = main.length ? main : $("body");
  let heading = title;
  let href = url.href;
  const evidence: Evidence[] = [];
  const used = new Set<string>();
  content.find("h1,h2,h3,p,li").each((_, el) => {
    if (evidence.length >= MAX_QUOTES) return false;
    const element = $(el);
    const value = compact(element.text());
    if (/^h[123]$/.test(el.tagName)) {
      heading = value || title;
      const id = element.attr("id") || element.parent("section").attr("id");
      const target = new URL(url);
      if (id) target.hash = id;
      href = target.href;
    } else if (value.length >= 55 && value.length <= 1000 && !used.has(value) && !element.find("p,li").length) {
      used.add(value);
      evidence.push({ id: randomUUID(), title: heading, url: href, quote: value, source: "LIVE HTTP SCRAPE" });
    }
  });
  return { title, evidence };
}

export function extractMarkdown(markdown: string, url: URL, pageTitle?: string) {
  const title = compact(pageTitle || markdown.match(/^# (.+)$/m)?.[1] || url.hostname);
  let heading = title;
  const evidence: Evidence[] = [];
  const used = new Set<string>();
  for (const block of markdown.replace(/```[\s\S]*?```/g, "").split(/\r?\n\s*\r?\n/)) {
    if (evidence.length >= MAX_QUOTES) break;
    if (/^#{1,6} /.test(block)) {
      heading = compact(block.split("\n")[0].replace(/^#+ /, ""));
      continue;
    }
    const quote = compact(block.replace(/!?\[([^\]]*)\]\([^)]+\)/g, "$1").replace(/\*\*|__|`/g, ""));
    if (quote.length < 55 || quote.length > 1000 || used.has(quote)) continue;
    used.add(quote);
    evidence.push({ id: randomUUID(), title: heading, url: url.href, quote, source: "LIVE FIRECRAWL" });
  }
  return { title, evidence };
}

async function httpScrape(input: string, signal: AbortSignal) {
  for (let redirect = 0; redirect < 4; redirect++) {
    const { url, addresses } = await publicTarget(input);
    const dispatcher = new Agent({ connect: {
      lookup(_hostname, options, callback) {
        if (options.all) {
          callback(null, addresses);
        } else {
          const entry = addresses.find(address => !options.family || address.family === options.family) ?? addresses[0];
          callback(null, entry.address, entry.family);
        }
      },
    } });
    try {
      const response = await fetch(url, {
        redirect: "manual", dispatcher, signal,
        headers: { Accept: "text/html, application/xhtml+xml", "User-Agent": "ReleaseEvidenceRoom/1.0" },
      });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get("location");
        await response.body?.cancel();
        if (!location) throw new Error("The docs site returned an incomplete redirect.");
        input = new URL(location, url).href;
        continue;
      }
      if (!response.ok || !response.headers.get("content-type")?.match(/text\/html|application\/xhtml\+xml/i) || !response.body) {
        throw new Error(`The docs URL did not return a readable HTML page (HTTP ${response.status}).`);
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let html = "";
      let bytes = 0;
      for (;;) {
        const part = await reader.read();
        if (part.done) break;
        bytes += part.value.byteLength;
        if (bytes > MAX_BYTES) {
          await reader.cancel();
          throw new Error("The docs page exceeds the 2 MB scan limit.");
        }
        html += decoder.decode(part.value, { stream: true });
      }
      return extractHtml(html + decoder.decode(), url);
    } finally {
      await dispatcher.destroy();
    }
  }
  throw new Error("The docs site returned too many redirects.");
}

export async function scrapeDocs(input: string): Promise<{ title: string; evidence: Evidence[]; source: Source }> {
  const key = process.env.FIRECRAWL_API_KEY;
  const signal = AbortSignal.timeout(12000);
  let result;
  if (key) {
    const { url } = await publicTarget(input);
    const response = await fetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST", signal, headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ url: url.href, formats: ["markdown"], onlyMainContent: true }),
    });
    if (!response.ok) throw new Error(`Firecrawl could not scan the docs (HTTP ${response.status}).`);
    const payload = await response.json() as { data?: { markdown?: string; metadata?: { title?: string; sourceURL?: string } } };
    const final = payload.data?.metadata?.sourceURL ? (await publicTarget(payload.data.metadata.sourceURL)).url : url;
    result = extractMarkdown(payload.data?.markdown ?? "", final, payload.data?.metadata?.title);
  } else {
    result = await httpScrape(input, signal);
  }
  if (!result.evidence.length) throw new Error("No quotable passages were found. Try a public docs article with more text.");
  return { ...result, source: key ? "LIVE FIRECRAWL" : "LIVE HTTP SCRAPE" };
}
