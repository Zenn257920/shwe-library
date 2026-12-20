import raw from "@/data/books.json";

export interface Book {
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

// Try to fetch a fuller intro from the live API; null when unreachable
// (Wikipedia is blocked in Myanmar — embedded summary is the fallback).
export async function fetchLiveExtract(title: string): Promise<string | null> {
  try {
    const params = new URLSearchParams({
      action: "query",
      format: "json",
      prop: "extracts",
      exintro: "1",
      explaintext: "1",
      redirects: "1",
      origin: "*",
      titles: title,
    });
    const res = await fetch(`https://my.wikipedia.org/w/api.php?${params}`, {
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const page = Object.values<any>(data.query?.pages ?? {})[0];
    const text = (page?.extract ?? "").trim();
    return text.length > 0 ? text : null;
  } catch {
    return null;
  }
}
