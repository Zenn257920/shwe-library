// Add a Programming hall (ပရိုဂရမ်မင်း) to data/books.json.
// Sources: Burmese Wikipedia where it has programming/computer articles,
// plus English Wikipedia for the bulk (Burmese coverage is thin).
// Full text is embedded as public/books/<id>.json like every other book,
// so reading works where Wikipedia is blocked. Resumable: existing book
// files are reused, re-running only fetches what is missing.
// Usage: npm run fetch-programming
import { writeFileSync, mkdirSync, existsSync, readFileSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import https from "node:https";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const MAX_BOOKS = 180;
const MIN_EXTRACT = { en: 3000, my: 1200 }; // skip stubs
const MAX_SUMMARY = 1600;
const UA = {
  "User-Agent": "ShweLibrary/1.0 (educational project; Burmese 3D library)",
  Accept: "application/json",
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const bookId = (lang, title) =>
  createHash("sha1").update(`${lang}:${title}`).digest("hex").slice(0, 12);

// Curated English seeds, roughly in priority order (core first).
const EN_SEEDS = [
  // Languages
  "Python (programming language)", "JavaScript", "TypeScript", "Java (programming language)",
  "C (programming language)", "C++", "C Sharp (programming language)", "Go (programming language)",
  "Rust (programming language)", "PHP", "Kotlin (programming language)", "Swift (programming language)",
  "SQL", "HTML", "CSS", "Ruby (programming language)", "Dart (programming language)",
  "Scala (programming language)", "Haskell", "Lua", "Perl", "R (programming language)",
  "Julia (programming language)", "Erlang (programming language)", "Elixir (programming language)",
  "Clojure", "Lisp (programming language)", "Assembly language", "Bash (Unix shell)",
  "PowerShell", "MATLAB", "Objective-C", "Visual Basic .NET", "F Sharp (programming language)",
  "Groovy (programming language)", "Solidity", "WebAssembly", "Scheme (programming language)",
  // Web & frameworks
  "React (software)", "Next.js", "Node.js", "Angular (web framework)", "Vue.js",
  "Express.js", "Django (web framework)", "Flask (web framework)", "Laravel",
  "Ruby on Rails", "Spring Framework", "ASP.NET Core", "jQuery",
  "Bootstrap (front-end framework)", "Tailwind CSS", "WordPress", "GraphQL",
  "Representational state transfer", "HTTP", "HTTPS", "WebSocket", "JSON", "XML",
  "Ajax (programming)", "Single-page application", "Progressive web application",
  "Web browser", "World Wide Web", "Internet", "URL", "Domain Name System",
  "Deno (software)", "Electron (software framework)", "Flutter (software)", "React Native",
  // Concepts
  "Computer programming", "Programming language", "Algorithm", "Data structure",
  "Object-oriented programming", "Functional programming", "Procedural programming",
  "Recursion (computer science)", "Sorting algorithm", "Binary search",
  "Hash table", "Linked list", "Binary tree", "Stack (abstract data type)",
  "Queue (abstract data type)", "Dynamic programming", "Big O notation",
  "Compiler", "Interpreter (computing)", "Debugger", "Software testing",
  "Unit testing", "Test-driven development", "Code refactoring",
  "Software design pattern", "SOLID", "Model–view–controller", "Microservices",
  "API", "Software development", "Software engineering", "Agile software development",
  "DevOps", "Continuous integration", "Version control", "Git", "GitHub",
  "Open-source software", "Linux", "Unix", "Operating system",
  "Kernel (operating system)", "Docker (software)", "Kubernetes", "Virtual machine",
  "Cloud computing", "Database", "Relational database", "NoSQL", "PostgreSQL",
  "MySQL", "SQLite", "MongoDB", "Redis", "SQL injection", "Computer security",
  "Cryptography", "Encryption", "Blockchain", "Machine learning",
  "Artificial intelligence", "Deep learning", "Artificial neural network",
  "Natural language processing", "Computer vision", "Data science", "Big data",
  "Internet of things", "Mobile app development", "Android (operating system)",
  "iOS", "Visual Studio Code", "Integrated development environment",
  "Regular expression", "Unicode", "UTF-8", "Binary code", "Boolean algebra",
  "Turing machine", "Computer science", "Computer", "Central processing unit",
  "Random-access memory", "Cache (computing)", "Thread (computing)",
  "Process (computing)", "Parallel computing", "Distributed computing",
  "Client–server model", "Internet protocol suite", "Transmission Control Protocol",
  "IP address", "Firewall (computing)", "Malware", "Computer virus",
  "MIT License", "GNU General Public License",
  // People
  "Alan Turing", "Ada Lovelace", "Linus Torvalds", "Tim Berners-Lee",
  "Dennis Ritchie", "Guido van Rossum", "Brendan Eich", "Bjarne Stroustrup",
];

const EN_CATEGORIES = [
  "Category:Programming languages",
  "Category:Web development",
  "Category:Data structures",
  "Category:Algorithms",
  "Category:Software engineering",
];

const MY_SEEDS = [
  "ကွန်ပျူတာ", "အင်တာနက်", "ဆော့ဖ်ဝဲ", "ဝဘ်ဆိုဒ်", "လင်းနပ်စ်",
  "မိုက်ခရိုဆော့ဖ်", "ဂူဂဲလ်", "မြန်မာနိုင်ငံ ကွန်ပျူတာသမိုင်း",
  "ပရိုဂရမ်မင်းဘာသာစကား", "ပရိုဂရမ်", "ဂျာဗား (ပရိုဂရမ်မင်းဘာသာစကား)",
  "ဝတ္တစက္ခုဗေဒ(Object Oriented)", "ရင်းမြစ်ကုဒ်", "ပရိုဂရမ်သဒ္ဒါ",
  "ကွန်ပျူတာ ဗိုင်းရပ်စ်", "Compiler", "ရင်းမြစ်ထိန်းချုပ်မှုစနစ်",
];
// Category/search noise that is not programming/computing reading material.
const EXCLUDE = new Set([
  "MYSTERY ZILLION", "ဂျူးမလား", "ခေတ်ပြိုင်သတင်းဂျာနယ်", ".ngo နှင့် .ong",
  ".xyz", "Smart Grid", "နာဆာ", "ဒိုင်စပရိုဆီယမ်",
  "ဟိုချီမင်းစီးတီး နည်းပညာတက္ကသိုလ်", "ဂျိုးဆက် ဝေဇမ်ဘောင်း",
  "မြန်မာဘလော့ဂါများ", "မြန်မာနိုင်ငံရှိ ဘလော့ရေးသားမှု",
  "တရုတ်ပြည်သူ့ သမ္မတနိုင်ငံတွင် အင်တာနက် ဆင်ဆာလုပ်ခြင်း",
  "အင်တာနက်ရေဒီယို", "အင်တာနက်အနိုင်ကျင့်စော်ကားမှု", "ထူးချွန်ကလေး ပညာရေး", "Big Hero 6 (ရုပ်ရှင်)",
]);
const MY_CATEGORIES = ["ကဏ္ဍ:ကွန်ပျူတာ", "ကဏ္ဍ:အင်တာနက်", "ကဏ္ဍ:ဆော့ဖ်ဝဲ"];
const MY_SEARCHES = ["ပရိုဂရမ်", "ဆော့ဖ်ဝဲ", "ကွန်ပျူတာ"];

function getJson(url) {
  return new Promise((resolve, reject) => {
    https
      .get(url, { headers: UA, timeout: 60000 }, (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (c) => (body += c));
        res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body }));
      })
      .on("timeout", function () {
        this.destroy(new Error("timeout"));
      })
      .on("error", reject);
  });
}

async function api(lang, params) {
  const url =
    `https://${lang}.wikipedia.org/w/api.php?` +
    new URLSearchParams({ format: "json", maxlag: "5", ...params });
  for (let attempt = 0; attempt < 8; attempt++) {
    let res;
    try {
      res = await getJson(url);
    } catch {
      await sleep(3000 * (attempt + 1));
      continue;
    }
    if (res.status === 200) {
      const data = JSON.parse(res.body);
      if (data.error?.code === "maxlag") {
        await sleep(4000 * (attempt + 1));
        continue;
      }
      return data;
    }
    if (res.status === 429 || res.status >= 500) {
      const wait = Math.min(
        Number(res.headers["retry-after"]) * 1000 || 5000 * (attempt + 1),
        90000
      );
      console.log(`  ${lang} API ${res.status}, waiting ${wait}ms`);
      await sleep(wait);
      continue;
    }
    throw new Error(`${lang} API ${res.status}`);
  }
  throw new Error(`${lang} API kept failing`);
}

async function categoryPages(lang, cat) {
  const titles = [];
  let cont;
  do {
    const data = await api(lang, {
      action: "query",
      list: "categorymembers",
      cmtitle: cat,
      cmtype: "page",
      cmlimit: "500",
      ...(cont ? { cmcontinue: cont } : {}),
    });
    for (const m of data.query?.categorymembers ?? []) if (m.ns === 0) titles.push(m.title);
    cont = data.continue?.cmcontinue;
  } while (cont);
  return titles;
}

async function searchPages(lang, q) {
  const data = await api(lang, {
    action: "query",
    list: "search",
    srsearch: q,
    srnamespace: "0",
    srlimit: "50",
  });
  return (data.query?.search ?? []).map((r) => r.title);
}

// Batch-check existence / disambiguation / page length before fetching text.
async function pageInfo(lang, titles) {
  const out = new Map();
  const alias = new Map(); // requested title -> final title
  const BATCH = lang === "my" ? 15 : 40; // Burmese titles blow the URL limit
  for (let i = 0; i < titles.length; i += BATCH) {
    const batch = titles.slice(i, i + BATCH);
    const data = await api(lang, {
      action: "query",
      prop: "info|pageprops",
      ppprop: "disambiguation",
      redirects: "1",
      titles: batch.join("|"),
    });
    for (const n of data.query?.normalized ?? []) alias.set(n.from, n.to);
    for (const r of data.query?.redirects ?? []) alias.set(r.from, r.to);
    for (const page of Object.values(data.query?.pages ?? {})) {
      if (page.missing !== undefined || page.pageprops?.disambiguation !== undefined) continue;
      out.set(page.title, page.length ?? 0);
      if (!alias.has(page.title)) alias.set(page.title, page.title);
    }
    await sleep(300);
  }
  return { pages: out, alias };
}

// Drop reference/link shell sections (reader drops them anyway) to save size.
const DROP = /^(References|External links|See also|Notes|Bibliography|ကိုးကား|ရည်ညွှန်းချက်များ|ပြင်ပလင့်ခ်များ|ပြင်ပလင့်ခ်များ|ဆက်စပ်ဆောင်းပါးများ)$/;
function stripShellSections(text) {
  const lines = text.split("\n");
  const kept = [];
  let dropping = false;
  for (const line of lines) {
    const m = line.trim().match(/^(={2,6})\s*(.+?)\s*\1$/);
    if (m && m[1].length === 2) dropping = DROP.test(m[2].trim());
    if (!dropping) kept.push(line);
  }
  return kept.join("\n").trim();
}

async function fetchFullText(lang, title) {
  const data = await api(lang, {
    action: "query",
    prop: "extracts",
    explaintext: "1",
    redirects: "1",
    titles: title,
  });
  const page = Object.values(data.query?.pages ?? {})[0];
  if (!page || page.missing !== undefined) return null;
  const text = stripShellSections((page.extract ?? "").trim());
  return text ? { title: page.title, text } : null;
}

const summaryOf = (text) => text.split(/\n==/)[0].trim().slice(0, MAX_SUMMARY);

// ---- collect candidates -------------------------------------------------
const dataPath = join(root, "data", "books.json");
const data = JSON.parse(readFileSync(dataPath, "utf8"));
const existingTitles = new Set();
for (const hall of data.halls)
  if (hall.id !== "programming")
    for (const b of hall.books) existingTitles.add(b.title);

const candidates = []; // {lang, title} in priority order
const seen = new Set();
const add = (lang, title) => {
  const key = `${lang}:${title}`;
  if (seen.has(key) || existingTitles.has(title) || EXCLUDE.has(title)) return;
  if (/^(List of|Comparison of|Timeline of|Outline of|Glossary of|Index of)/i.test(title)) return;
  seen.add(key);
  candidates.push({ lang, title });
};

for (const t of MY_SEEDS) add("my", t);
for (const cat of MY_CATEGORIES) {
  try {
    const got = await categoryPages("my", cat);
    console.log(`${cat}: ${got.length} titles`);
    got.forEach((t) => add("my", t));
  } catch (e) {
    console.log(`${cat}: failed (${e.message})`);
  }
}
for (const q of MY_SEARCHES) {
  try {
    (await searchPages("my", q)).forEach((t) => add("my", t));
  } catch (e) {
    console.log(`my search ${q}: failed (${e.message})`);
  }
}
for (const t of EN_SEEDS) add("en", t);
for (const cat of EN_CATEGORIES) {
  try {
    const got = await categoryPages("en", cat);
    console.log(`${cat}: ${got.length} titles`);
    got.forEach((t) => add("en", t));
  } catch (e) {
    console.log(`${cat}: failed (${e.message})`);
  }
}
console.log(`candidates: ${candidates.length}`);

// Verify existence/length in batches; keep priority order.
const info = { en: new Map(), my: new Map() };
for (const lang of ["my", "en"]) {
  const titles = candidates.filter((c) => c.lang === lang).map((c) => c.title);
  info[lang] = await pageInfo(lang, titles);
  console.log(`${lang}: ${info[lang].pages.size}/${titles.length} exist`);
}
const pool = [];
for (const c of candidates) {
  let final = c.title;
  for (let hop = 0; hop < 5 && info[c.lang].alias.has(final); hop++)
    final = info[c.lang].alias.get(final);
  const len = info[c.lang].pages.get(final);
  if (len === undefined || len < 5000) continue; // missing, disambig, or tiny
  if (existingTitles.has(final)) continue;
  pool.push({ lang: c.lang, title: final });
}
const poolSeen = new Set();
for (let i = 0; i < pool.length; i++) {
  const k = pool[i].lang + ":" + pool[i].title;
  if (poolSeen.has(k)) pool.splice(i--, 1);
  else poolSeen.add(k);
}
const myPool = pool.filter((c) => c.lang === "my");
const enPool = pool.filter((c) => c.lang === "en");
pool.length = 0;
pool.push(...myPool.slice(0, 70), ...enPool, ...myPool.slice(70));
pool.splice(300); // enough to fill the hall after stub filtering
console.log(`pool after length filter: ${pool.length}`);

// ---- fetch full text (resumable) ----------------------------------------
const outDir = join(root, "public", "books");
mkdirSync(outDir, { recursive: true });
const results = new Map(); // key -> book
const failures = [];
const createdFiles = [];
let cursor = 0;
async function worker() {
  while (cursor < pool.length && results.size < MAX_BOOKS + 40) {
    const idx = cursor++;
    const c = pool[idx];
    const id = bookId(c.lang, c.title);
    const file = join(outDir, id + ".json");
    let got = null;
    if (existsSync(file)) {
      try {
        const cached = JSON.parse(readFileSync(file, "utf8"));
        if (cached.text?.length > 0) got = cached;
      } catch {}
    }
    if (!got) {
      try {
        got = await fetchFullText(c.lang, c.title);
      } catch (e) {
        failures.push(`${c.lang}:${c.title} (${e.message})`);
        continue;
      }
      if (!got) {
        failures.push(`${c.lang}:${c.title} (missing/empty)`);
        continue;
      }
      // Redirect may land on a title already in another hall / duplicate.
      if (existingTitles.has(got.title)) continue;
      writeFileSync(file, JSON.stringify({ title: got.title, text: got.text }));
      createdFiles.push(file);
      await sleep(400);
    }
    if (got.text.length < MIN_EXTRACT[c.lang]) continue; // stub, skip
    const key = `${c.lang}:${got.title}`;
    if (results.has(key)) continue;
    results.set(key, {
      order: idx,
      book: {
        title: got.title,
        summary: summaryOf(got.text),
        length: got.text.length,
        id,
        lang: c.lang,
      },
    });
  }
}
await Promise.all([worker(), worker()]);

const sorted = [...results.values()].sort((a, b) => a.order - b.order);
const enTitles = new Set(sorted.filter((r) => r.book.lang === "en").map((r) => r.book.title));
const books = [];
const keptTitles = new Set();
let myCount = 0;
for (const r of sorted) {
  if (books.length >= MAX_BOOKS) break;
  if (keptTitles.has(r.book.title)) continue;
  if (r.book.lang === "my" && enTitles.has(r.book.title)) continue; // EN edition is fuller
  if (r.book.lang === "my" && myCount >= 45) continue; // keep hall mostly programming-deep EN
  if (r.book.lang === "my") myCount++;
  keptTitles.add(r.book.title);
  books.push(r.book);
}

// Clean up files fetched this run that didn't make the final hall.
const keptIds = new Set(books.map((b) => b.id + ".json"));
for (const f of createdFiles)
  if (!keptIds.has(f.split("/").pop())) unlinkSync(f);

const byLang = books.reduce((m, b) => ((m[b.lang] = (m[b.lang] ?? 0) + 1), m), {});
console.log(`programming books: ${books.length} (${JSON.stringify(byLang)})`);
console.log(`failures: ${failures.length}${failures.length ? " — " + failures.join("; ") : ""}`);

data.halls = data.halls.filter((h) => h.id !== "programming");
data.halls.push({ id: "programming", name: "ပရိုဂရမ်မင်း", books });
data.source = "my.wikipedia.org + en.wikipedia.org";
writeFileSync(dataPath, JSON.stringify(data, null, 1));
const total = data.halls.reduce((n, h) => n + h.books.length, 0);
console.log(`Wrote books.json: ${data.halls.length} halls, ${total} books`);
