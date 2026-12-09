import { net, BrowserWindow } from "electron";

export type SearchResult = { title: string; url: string; snippet: string };

const UA = "ForgeAgent/0.1 (local desktop app)";
const SEARCH_PARTITION = "persist:forgeagent-search";

async function prepCookies(w: BrowserWindow) {
  const ses = w.webContents.session;
  for (const [domain, name, value] of [
    ["https://www.google.com", "CONSENT", "YES+cb.20210720-07-p0.en+FX+410"],
    ["https://www.google.com", "SOCS", "CAI"],
  ] as const) {
    try { await ses.cookies.set({ url: domain, name, value }); } catch { /* ignore */ }
  }
}

const clean = (s: string) =>
  s.replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/\s+/g, " ").trim();

async function brave(query: string, key: string, max: number): Promise<SearchResult[]> {
  const q = new URLSearchParams({ q: query, count: String(max) });
  const res = await net.fetch(`https://api.search.brave.com/res/v1/web/search?${q}`, {
    headers: { Accept: "application/json", "X-Subscription-Token": key },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`brave HTTP ${res.status}`);
  const data = (await res.json()) as { web?: { results?: { title: string; url: string; description?: string }[] } };
  return (data.web?.results ?? []).slice(0, max).map((r) => ({ title: clean(r.title), url: r.url, snippet: clean(r.description ?? "") }));
}

export type ImageResult = { title: string; url: string; page: string };

export async function braveImages(query: string, key: string, max = 6): Promise<ImageResult[]> {
  const q = new URLSearchParams({ q: query, count: String(max) });
  const res = await net.fetch(`https://api.search.brave.com/res/v1/images/search?${q}`, {
    headers: { Accept: "application/json", "X-Subscription-Token": key },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`brave images HTTP ${res.status}`);
  const data = (await res.json()) as { results?: { title?: string; url?: string; thumbnail?: { src?: string }; properties?: { url?: string } }[] };
  return (data.results ?? []).slice(0, max).map((r) => ({ title: clean(r.title ?? ""), url: r.properties?.url ?? r.thumbnail?.src ?? "", page: r.url ?? "" })).filter((r) => r.url);
}

type WikiPage = { title: string; fullurl: string; extract?: string; index?: number };

async function wiki(lang: string, query: string, max: number): Promise<SearchResult[]> {
  const q = new URLSearchParams({
    action: "query", generator: "search", gsrsearch: query, gsrlimit: String(max),
    prop: "extracts|info", exintro: "1", explaintext: "1", exlimit: "max", inprop: "url",
    format: "json", formatversion: "2",
  });
  const res = await net.fetch(`https://${lang}.wikipedia.org/w/api.php?${q}`, {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`wikipedia ${lang} HTTP ${res.status}`);
  const data = (await res.json()) as { query?: { pages?: WikiPage[] } };
  return (data.query?.pages ?? [])
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .map((p) => ({ title: `${p.title} (${lang}.wikipedia)`, url: p.fullurl, snippet: (p.extract ?? "").slice(0, 600) }));
}

async function waitFor(w: BrowserWindow, sel: string, ms = 9000): Promise<void> {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try {
      const n = await w.webContents.executeJavaScript(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
      if (n > 0) return;
    } catch { /* page mid-navigation */ }
    await new Promise((r) => setTimeout(r, 400));
  }
}

async function google(query: string, max: number): Promise<SearchResult[]> {
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, partition: SEARCH_PARTITION } });
  try {
    await prepCookies(w);
    const url = `https://www.google.com/search?q=${encodeURIComponent(query)}&hl=en&num=${max + 2}`;
    try {
      await Promise.race([w.loadURL(url, { userAgent: UA }), new Promise((_, rej) => setTimeout(() => rej(new Error("google load timeout")), 15000))]);
    } catch (e) {
      if (!String(e).includes("ERR_ABORTED")) throw e;
    }
    if (w.webContents.getURL().includes("consent")) {
      await prepCookies(w);
      await Promise.race([w.loadURL(url, { userAgent: UA }), new Promise((_, rej) => setTimeout(() => rej(new Error("google load timeout")), 15000))]);
    }
    await waitFor(w, "h3");
    const raw = await w.webContents.executeJavaScript(`(() => {
      const out = [], seen = new Set();
      for (const h3 of document.querySelectorAll("h3")) {
        const a = h3.closest("a");
        if (!a || !a.href || seen.has(a.href)) continue;
        seen.add(a.href);
        let sn = "", p = a.parentElement;
        for (let i = 0; i < 4 && p; i++) {
          const t = p.innerText.trim();
          if (t.length > h3.innerText.length + 40) { sn = t.replace(h3.innerText, "").trim(); break; }
          p = p.parentElement;
        }
        out.push({ title: h3.innerText, url: a.href, snippet: sn.slice(0, 400) });
      }
      return out;
    })()`) as { title: string; url: string; snippet: string }[];
    const out: SearchResult[] = [];
    for (const r of raw.slice(0, max)) {
      let url = r.url;
      if (url.includes("google.com/goto") || url.includes("google.com/url")) {
        try {
          const u = (await net.fetch(url, { redirect: "follow", signal: AbortSignal.timeout(6000) })).url;
          if (u.startsWith("http")) url = u;
        } catch { /* keep redirect url */ }
      }
      out.push({ title: clean(r.title), url, snippet: clean(r.snippet) });
    }
    if (!out.length) throw new Error("google returned no results");
    return out;
  } finally {
    w.destroy();
  }
}

async function bing(query: string, max: number): Promise<SearchResult[]> {
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, partition: SEARCH_PARTITION } });
  try {
    await Promise.race([w.loadURL(`https://www.bing.com/search?q=${encodeURIComponent(query)}&count=${max + 2}&setlang=en`, { userAgent: UA }), new Promise((_, rej) => setTimeout(() => rej(new Error("bing load timeout")), 15000))]);
    await waitFor(w, "li.b_algo");
    const raw = await w.webContents.executeJavaScript(`(() => {
      const out = [];
      for (const li of document.querySelectorAll("li.b_algo")) {
        const a = li.querySelector("h2 a[href]");
        const sn = li.querySelector(".b_caption p, p");
        if (a) out.push({ title: a.innerText, url: a.href, snippet: sn ? sn.innerText : "" });
      }
      return out;
    })()`) as { title: string; url: string; snippet: string }[];
    const out: SearchResult[] = raw.slice(0, max).map((r) => {
      let url = r.url;
      const m = url.match(/[?&]u=a1([A-Za-z0-9_-]+)/);
      if (m) { try { url = Buffer.from(m[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"); } catch { /* keep url */ } }
      return { title: clean(r.title), url, snippet: clean(r.snippet) };
    });
    if (!out.length) throw new Error("bing returned no results");
    return out;
  } finally {
    w.destroy();
  }
}


async function ddg(query: string, max: number): Promise<SearchResult[]> {
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, partition: SEARCH_PARTITION } });
  try {
    await Promise.race([w.loadURL(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" }), new Promise((_, rej) => setTimeout(() => rej(new Error("ddg load timeout")), 15000))]);
    await waitFor(w, ".result__a");
    const raw = await w.webContents.executeJavaScript(`(() => {
      const out = [];
      for (const r of document.querySelectorAll(".result")) {
        const a = r.querySelector(".result__a");
        const sn = r.querySelector(".result__snippet");
        if (a) out.push({ title: a.innerText, url: a.getAttribute("href") || "", snippet: sn ? sn.innerText : "" });
      }
      return out;
    })()`) as { title: string; url: string; snippet: string }[];
    const out: SearchResult[] = raw.slice(0, max).map((r) => {
      let url = r.url;
      const m = url.match(/uddg=([^&]+)/);
      if (m) { try { url = decodeURIComponent(m[1]); } catch { /* keep url */ } }
      return { title: clean(r.title), url, snippet: clean(r.snippet) };
    });
    if (!out.length) throw new Error("ddg returned no results");
    return out;
  } finally {
    w.destroy();
  }
}

async function wikiSearch(query: string, max: number): Promise<SearchResult[]> {
  const parts = await Promise.allSettled([wiki("en", query, 4), wiki("it", query, 3)]);
  if (parts.every((p) => p.status === "rejected")) throw new Error("Wikipedia unreachable");
  const out = parts.flatMap((p) => (p.status === "fulfilled" ? p.value : [])).slice(0, max);
  if (!out.length) throw new Error("wiki returned no results");
  return out;
}

export async function webSearch(query: string, opts: { engine: string; braveKey: string | null }, max = 6): Promise<SearchResult[]> {
  const order = [opts.engine, "bing", "ddg", "google", "brave", "wiki"].filter((e, i, a) => a.indexOf(e) === i);
  let lastErr: unknown = null;
  for (const e of order) {
    try {
      if (e === "google") return await google(query, max);
      if (e === "bing") return await bing(query, max);
      if (e === "ddg") return await ddg(query, max);
      if (e === "brave" && opts.braveKey) return await brave(query, opts.braveKey, max);
      if (e === "wiki") return await wikiSearch(query, max);
    } catch (err) { lastErr = err; }
  }
  throw lastErr instanceof Error ? lastErr : new Error("all search engines failed");
}

export const formatResults = (rs: SearchResult[]) =>
  rs.length
    ? rs.map((r, i) => `[${i + 1}] ${r.title}\n${r.url}\n${r.snippet}`).join("\n\n")
    : "no results";

export async function webFetch(url: string): Promise<string> {
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, partition: SEARCH_PARTITION } });
  try {
    await prepCookies(w);
    await Promise.race([
      w.loadURL(url, { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" }),
      new Promise((_, rej) => setTimeout(() => rej(new Error("fetch load timeout")), 20000)),
    ]);
    await waitFor(w, "body", 9000);
    const r = await w.webContents.executeJavaScript(`(() => {
      for (const s of document.querySelectorAll("script,style,noscript,svg,nav,footer,form,iframe,[role=navigation],[role=banner],[role=contentinfo]")) s.remove();
      const text = (document.body ? document.body.innerText : "").replace(/\\n{3,}/g, "\\n\\n").trim();
      return { title: document.title || "", text: text.slice(0, 12000) };
    })()`) as { title: string; text: string };
    if (!r.text) throw new Error("empty page");
    return `# ${r.title}\n${url}\n\n${r.text}`;
  } finally {
    w.destroy();
  }
}
