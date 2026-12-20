// Fetch real Burmese Wikipedia articles (my.wikipedia.org) and embed them as
// data/books.json so the library works even where Wikipedia is blocked.
// Usage: npm run fetch-books
import { writeFileSync, mkdirSync, existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const API = "https://my.wikipedia.org/w/api.php";
const UA = {
  "User-Agent": "ShweLibrary/1.0 (educational project; Burmese 3D library)",
  Accept: "application/json",
  "Accept-Language": "my,en;q=0.8",
};
const BOOKS_PER_HALL = 54;
const MIN_EXTRACT = 140; // characters of intro text
const MAX_EXTRACT = 1600;

const HALLS = [
  {
    id: "history",
    name: "သမိုင်း",
    categories: ["ကဏ္ဍ:မြန်မာနိုင်ငံ၏ သမိုင်း", "ကဏ္ဍ:သမိုင်း"],
    featured: ["ပုဂံ", "အနော်ရထာ", "ဘုရင့်နောင်", "အလောင်းမင်းတရား", "ကုန်းဘောင်ခေတ်", "ပျူလူမျိုး", "မွန်လူမျိုး", "ရွှေတိဂုံစေတီတော်"],
  },
  {
    id: "geography",
    name: "ပထဝီ",
    categories: ["ကဏ္ဍ:မြန်မာနိုင်ငံရှိ မြို့များ", "ကဏ္ဍ:မြန်မာနိုင်ငံရှိ မြစ်များ", "ကဏ္ဍ:ပထဝီဝင်"],
    featured: ["ရန်ကုန်", "မန္တလေး", "ဧရာဝတီမြစ်", "အင်းလေးကန်", "ကျိုက်ထီးရိုးစေတီတော်", "မြန်မာနိုင်ငံ", "ပုပ္ပါးတောင်", "ငပလီကမ်းခြေ"],
  },
  {
    id: "culture",
    name: "ယဉ်ကျေးမှု",
    categories: ["ကဏ္ဍ:မြန်မာ ယဉ်ကျေးမှု", "ကဏ္ဍ:ယဉ်ကျေးမှု"],
    featured: ["သင်္ကြန်", "သနပ်ခါး", "လက်ဖက်", "မြန်မာ့ရိုးရာဝတ်စုံ", "ဗုဒ္ဓဘာသာ", "မြန်မာဘာသာ"],
  },
  {
    id: "science",
    name: "သိပ္ပံ",
    categories: ["ကဏ္ဍ:သိပ္ပံ"],
    featured: ["နေအဖွဲ့အစည်း", "ကမ္ဘာမြေ", "လ", "နေ", "သိပ္ပံပညာ", "ဆွဲငင်အား"],
  },
  {
    id: "sports",
    name: "အားကစား",
    categories: ["ကဏ္ဍ:အားကစား"],
    featured: ["ဘောလုံး", "လက်ဝှေ့", "ခြင်းလုံး", "အိုလံပစ်အားကစားပွဲတော်"],
  },
  {
    id: "arts",
    name: "အနုပညာ",
    categories: ["ကဏ္ဍ:အနုပညာ"],
    featured: ["ဂီတ", "ရုပ်ရှင်", "ပန်းချီ", "ရုပ်သေး", "ကဗျာ"],
  },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// node:https instead of fetch — undici requests get throttled by Wikimedia
// on some networks.
import https from "node:https";
function getJson(url) {
  return new Promise((resolve, reject) => {
    https
      .get(url, { headers: UA }, (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => (body += chunk));
        res.on("end", () =>
          resolve({ status: res.statusCode, headers: res.headers, body })
        );
      })
      .on("error", reject);
  });
}

async function api(params) {
  const url = API + "?" + new URLSearchParams({ format: "json", maxlag: "5", ...params });
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await getJson(url);
    if (res.status === 200) {
      const data = JSON.parse(res.body);
      if (data.error?.code === "maxlag") {
        await sleep(3000 * (attempt + 1));
        continue;
      }
      return data;
    }
    if (res.status === 429 || res.status >= 500) {
      const wait = Math.min(
        Number(res.headers["retry-after"]) * 1000 || 4000 * (attempt + 1),
        65000
      );
      console.log(`  API ${res.status}, waiting ${wait}ms...`);
      await sleep(wait);
      continue;
    }
    throw new Error(`API ${res.status} for ${url}`);
  }
  throw new Error(`API kept failing for ${url}`);
}

// BFS a category tree, collecting article titles. Skips stub/list categories.
async function collectFromCategory(root, maxTitles) {
  const titles = [];
  const seenCats = new Set();
  const queue = [{ cat: root, depth: 0 }];
  while (queue.length && titles.length < maxTitles) {
    const { cat, depth } = queue.shift();
    if (seenCats.has(cat)) continue;
    seenCats.add(cat);
    if (/ဆောင်းပါးတိုများ|စာရင်းများ|မုခ်ဝများ/.test(cat)) continue;
    let cont;
    do {
      const data = await api({
        action: "query",
        list: "categorymembers",
        cmtitle: cat,
        cmtype: "page|subcat",
        cmlimit: "500",
        ...(cont ? { cmcontinue: cont } : {}),
      });
      for (const m of data.query?.categorymembers ?? []) {
        if (m.ns === 0) titles.push(m.title);
        else if (m.ns === 14 && depth < 2) queue.push({ cat: m.title, depth: depth + 1 });
      }
      cont = data.continue?.cmcontinue;
    } while (cont && titles.length < maxTitles);
    await sleep(600);
  }
  return titles;
}

// Fetch intro extracts + length for titles, in batches of 20.
async function fetchExtracts(titles) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 20) {
    const batch = titles.slice(i, i + 20);
    const data = await api({
      action: "query",
      prop: "extracts|info|pageprops",
      exintro: "1",
      explaintext: "1",
      exlimit: "max",
      ppprop: "disambiguation",
      redirects: "1",
      titles: batch.join("|"),
    });
    const norm = new Map();
    for (const n of data.query?.normalized ?? []) norm.set(n.to, n.from);
    for (const r of data.query?.redirects ?? []) norm.set(r.to, norm.get(r.from) ?? r.from);
    for (const page of Object.values(data.query?.pages ?? {})) {
      if (page.missing !== undefined || page.pageprops?.disambiguation !== undefined) continue;
      const extract = (page.extract ?? "").trim();
      out.set(page.title, {
        title: page.title,
        extract,
        length: page.length ?? extract.length,
      });
    }
    await sleep(600);
  }
  return out;
}

const usedGlobally = new Set();
const halls = [];

const cacheDir = join(dirname(fileURLToPath(import.meta.url)), "..", "data", ".cache");
mkdirSync(cacheDir, { recursive: true });

for (const hall of HALLS) {
  console.log(`\n== ${hall.name} ==`);
  const cacheFile = join(cacheDir, hall.id + ".json");
  if (existsSync(cacheFile)) {
    const cached = JSON.parse(readFileSync(cacheFile, "utf8"));
    for (const b of cached.books) usedGlobally.add(b.title);
    halls.push(cached);
    console.log(`  cached: ${cached.books.length} books`);
    continue;
  }
  let candidates = [...hall.featured];
  for (const cat of hall.categories) {
    const got = await collectFromCategory(cat, 190);
    console.log(`  ${cat}: ${got.length} titles`);
    candidates.push(...got);
    if (candidates.length > 200) break;
  }
  candidates = [...new Set(candidates)].filter(
    (t) => !usedGlobally.has(t) && !/^(စာရင်း|List of)/.test(t) && !t.includes("(သံတူကြောင်းကွဲ)")
  );
  // Fetch extracts for a bounded candidate pool (featured first).
  const pool = candidates.slice(0, 150);
  const extracts = await fetchExtracts(pool);
  const featuredSet = new Set(hall.featured);
  const books = [...extracts.values()]
    .filter((b) => b.extract.length >= MIN_EXTRACT && !usedGlobally.has(b.title))
    .sort((a, b) => {
      const fa = featuredSet.has(a.title) ? 1 : 0;
      const fb = featuredSet.has(b.title) ? 1 : 0;
      if (fa !== fb) return fb - fa;
      return b.length - a.length;
    })
    .slice(0, BOOKS_PER_HALL)
    .map((b) => ({
      title: b.title,
      summary: b.extract.slice(0, MAX_EXTRACT),
      length: b.length,
    }));
  for (const b of books) usedGlobally.add(b.title);
  console.log(`  -> ${books.length} books kept`);
  const hallData = { id: hall.id, name: hall.name, books };
  writeFileSync(cacheFile, JSON.stringify(hallData));
  halls.push(hallData);
}

const out = {
  source: "my.wikipedia.org",
  license: "CC BY-SA 4.0",
  fetchedAt: new Date().toISOString(),
  halls,
};
const dest = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "books.json");
mkdirSync(dirname(dest), { recursive: true });
writeFileSync(dest, JSON.stringify(out, null, 1));
const total = halls.reduce((n, h) => n + h.books.length, 0);
console.log(`\nWrote ${dest}: ${halls.length} halls, ${total} books`);
