// Split a full article into book pages that fit the reader's page size.

export interface Block {
  kind: "title" | "heading" | "para" | "attribution";
  text: string;
  level?: number;
}

const HEADING = /^(={2,6})\s*(.+?)\s*\1\s*$/;

// Sections that are usually empty shells in plain-text extracts.
const DROP_SECTIONS = /^(ကိုးကား|ရည်ညွှန်းချက်များ|ပြင်ပလင့်ခ်များ|ပြင်ပလင့်ခ်များ|References|External links|See also|ဆက်စပ်ဆောင်းပါးများ)$/;

export function parseBlocks(title: string, categoryName: string, text: string, attribution = "မြန်မာ Wikipedia · CC BY-SA 4.0"): Block[] {
  const blocks: Block[] = [{ kind: "title", text: title }];
  if (categoryName) blocks.push({ kind: "heading", text: categoryName, level: 6 });
  let dropping = false;
  for (const rawLine of text.split(/\n+/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const m = line.match(HEADING);
    if (m) {
      dropping = DROP_SECTIONS.test(m[2].trim());
      if (!dropping) blocks.push({ kind: "heading", text: m[2].trim(), level: m[1].length });
      continue;
    }
    if (dropping) continue;
    blocks.push({
      kind: "para",
      text: line.replace(/^\*\s*/, "• ").replace(/\*\*/g, ""),
    });
  }
  blocks.push({ kind: "attribution", text: attribution });
  return blocks;
}

// Effective length: Myanmar combining marks take no horizontal space.
function effLen(s: string): number {
  return s.replace(/[ါ-ှႇ-ႍ]/g, "").length;
}

function splitPara(text: string, maxChars: number): string[] {
  if (effLen(text) <= maxChars) return [text];
  const sentences = text.split(/(?<=။)\s*|(?<=\.)\s+(?=[A-Z0-9"“(])/).filter(Boolean);
  const chunks: string[] = [];
  let cur = "";
  const push = () => {
    if (cur) chunks.push(cur);
    cur = "";
  };
  for (const s of sentences) {
    if (effLen(s) > maxChars) {
      push();
      // Hard-split a very long sentence at spaces where possible.
      let rest = s;
      while (effLen(rest) > maxChars) {
        let cut = Math.floor(maxChars * 1.4);
        const space = rest.lastIndexOf(" ", cut);
        if (space > maxChars * 0.6) cut = space;
        chunks.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
      }
      if (rest) cur = rest;
    } else if (effLen(cur) + effLen(s) + 1 <= maxChars) {
      cur = cur ? cur + " " + s : s;
    } else {
      push();
      cur = s;
    }
  }
  push();
  return chunks;
}

export function paginate(blocks: Block[], charsPerLine: number, linesPerPage: number): Block[][] {
  const pages: Block[][] = [];
  let page: Block[] = [];
  let used = 0;
  const flush = () => {
    if (page.length) pages.push(page);
    page = [];
    used = 0;
  };
  const linesFor = (b: Block) => {
    if (b.kind === "title") return 4;
    if (b.kind === "heading") return 2;
    if (b.kind === "attribution") return 2;
    return Math.max(1, Math.ceil(effLen(b.text) / charsPerLine)) + 1;
  };

  for (const block of blocks) {
    if (block.kind === "para") {
      for (const chunk of splitPara(block.text, charsPerLine * Math.max(4, linesPerPage - 2))) {
        const piece: Block = { kind: "para", text: chunk };
        const need = linesFor(piece);
        if (need > linesPerPage - used && page.length) flush();
        page.push(piece);
        used += need;
      }
    } else {
      const need = linesFor(block);
      // Keep a heading with at least a couple of lines after it.
      const reserve = block.kind === "heading" ? need + 3 : need;
      if (reserve > linesPerPage - used && page.length) flush();
      page.push(block);
      used += need;
    }
  }
  flush();
  return pages.length ? pages : [[blocks[0]]];
}

const MY_DIGITS = ["၀", "၁", "၂", "၃", "၄", "၅", "၆", "၇", "၈", "၉"];
export function myNum(n: number): string {
  return String(n).replace(/\d/g, (d) => MY_DIGITS[Number(d)]);
}
