import raw from "@/data/books.json";

export interface Book {
  id: string;
  title: string;
  summary: string;
  length: number;
  lang?: "my" | "en"; // source Wikipedia; absent = Burmese
}

export interface Category {
  id: string;
  name: string;
  books: Book[];
}

// One open library room; each category is a shelf section in it.
// (data/books.json still uses the "halls" key written by the fetch scripts.)
export const CATEGORIES: Category[] = raw.halls as Category[];
export const TOTAL_BOOKS = CATEGORIES.reduce((n, c) => n + c.books.length, 0);

export function wikiUrl(book: Book): string {
  const host = book.lang === "en" ? "en.wikipedia.org" : "my.wikipedia.org";
  return `https://${host}/wiki/` + encodeURIComponent(book.title.replace(/ /g, "_"));
}

export function sourceLabel(book: Book): string {
  return book.lang === "en"
    ? "English Wikipedia · CC BY-SA 4.0"
    : "မြန်မာ Wikipedia · CC BY-SA 4.0";
}

// Full article text ships with the site as a static file per book
// (public/books/<id>.json), loaded on demand when the book opens —
// Wikipedia itself is blocked in Myanmar. Null => fall back to summary.
export async function fetchBookText(book: Book): Promise<string | null> {
  try {
    const res = await fetch(`/books/${book.id}.json`);
    if (!res.ok) return null;
    const data = await res.json();
    const text = (data?.text ?? "").trim();
    return text.length > 0 ? text : null;
  } catch {
    return null;
  }
}
