// Fetch FULL plain-text extracts for every book in data/books.json and store
// one static file per book in public/books/<id>.json, so the reader can show
// the whole article even where Wikipedia is blocked. Resumable: existing
// files are kept, so re-running only fetches what is missing.
// Usage: npm run fetch-fulltext
import { writeFileSync, mkdirSync, existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import https from "node:https";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const apiFor = (lang) => `https://${lang === "en" ? "en" : "my"}.wikipedia.org/w/api.php`;
const UA = {
  "User-Agent": "ShweLibrary/1.0 (educational project; Burmese 3D library)",
  Accept: "application/json",
  "Accept-Language": "my,en;q=0.8",
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const bookId = (title) =>
  createHash("sha1").update(title).digest("hex").slice(0, 12);

function getJson(url) {
  return new Promise((resolve, reject) => {
    https
      .get(url, { headers: UA, timeout: 30000 }, (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (c) => (body += c));
        res.on("end", () =>
          resolve({ status: res.statusCode, headers: res.headers, body })
        );
      })
      .on("timeout", function () {
        this.destroy(new Error("timeout"));
      })
      .on("error", reject);
  });
}

async function fetchFullText(title, lang) {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    prop: "extracts",
    explaintext: "1",
    redirects: "1",
    maxlag: "5",
    titles: title,
  });
  for (let attempt = 0; attempt < 8; attempt++) {
    let res;
    try {
      res = await getJson(`${apiFor(lang)}?${params}`);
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
      const page = Object.values(data.query?.pages ?? {})[0];
      if (!page || page.missing !== undefined) return null;
      const text = (page.extract ?? "").trim();
      return text ? { title: page.title, text } : null;
    }
    if (res.status === 429 || res.status >= 500) {
      const wait = Math.min(
        Number(res.headers["retry-after"]) * 1000 || 5000 * (attempt + 1),
        90000
      );
      console.log(`  ${title}: API ${res.status}, waiting ${wait}ms`);
      await sleep(wait);
      continue;
    }
    return null;
  }
  return null;
}

const dataPath = join(root, "data", "books.json");
const data = JSON.parse(readFileSync(dataPath, "utf8"));
const outDir = join(root, "public", "books");
mkdirSync(outDir, { recursive: true });

// Stamp a stable id on every book (hash of title) so the reader knows
// which static file to load.
let stamped = false;
const books = [];
for (const hall of data.halls)
  for (const book of hall.books) {
    if (!book.id) {
      book.id = bookId(book.title);
      stamped = true;
    }
    books.push(book);
  }
if (stamped) writeFileSync(dataPath, JSON.stringify(data, null, 1));

const missing = books.filter((b) => {
  const f = join(outDir, b.id + ".json");
  if (!existsSync(f)) return true;
  try {
    return !(JSON.parse(readFileSync(f, "utf8")).text?.length > 0);
  } catch {
    return true;
  }
});
console.log(`${books.length} books, ${books.length - missing.length} cached, ${missing.length} to fetch`);

let done = 0;
const failed = [];
const queue = [...missing];
async function worker() {
  while (queue.length) {
    const book = queue.shift();
    const got = await fetchFullText(book.title, book.lang);
    if (got) {
      writeFileSync(
        join(outDir, book.id + ".json"),
        JSON.stringify({ title: got.title, text: got.text })
      );
    } else {
      failed.push(book.title);
    }
    done++;
    if (done % 25 === 0 || done === missing.length)
      console.log(`  ${done}/${missing.length}`);
    await sleep(250);
  }
}
await Promise.all([worker(), worker(), worker()]);

console.log(`Done. Failed: ${failed.length}${failed.length ? " — " + failed.join(", ") : ""}`);
