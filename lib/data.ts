import raw from "@/data/books.json";

export interface Book {
  id: string;
  title: string;
  summary: string;
  length: number;
}

export interface Hall {
  id: string;
  name: string;
  books: Book[];
}

export const HALLS: Hall[] = raw.halls as Hall[];
export const TOTAL_BOOKS = HALLS.reduce((n, h) => n + h.books.length, 0);

export function wikiUrl(title: string): string {
  return "https://my.wikipedia.org/wiki/" + encodeURIComponent(title.replace(/ /g, "_"));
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
