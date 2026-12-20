"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchBookText, wikiUrl, sourceLabel, type Book } from "@/lib/data";
import { parseBlocks, paginate, myNum, type Block } from "@/lib/paginate";

interface Props {
  book: Book;
  categoryName: string;
  onClose: () => void;
}

function pageMetrics() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const spread = w >= 900;
  const pageW = spread ? Math.min(w * 0.44, 470) : Math.min(w * 0.94, 560);
  const pageH = Math.min(h * (spread ? 0.8 : 0.76), spread ? 760 : 720);
  const charsPerLine = Math.max(18, Math.floor((pageW - 56) / 10.2));
  const linesPerPage = Math.max(10, Math.floor((pageH - 96) / 32.5));
  return { spread, charsPerLine, linesPerPage };
}

function PageContent({ blocks, pageNo }: { blocks: Block[]; pageNo: number }) {
  return (
    <div className="book-page-inner">
      <div className="book-page-body">
        {blocks.map((b, i) => {
          if (b.kind === "title") return <h2 key={i}>{b.text}</h2>;
          if (b.kind === "heading")
            return b.level && b.level <= 2 ? (
              <h3 key={i}>{b.text}</h3>
            ) : (
              <h4 key={i}>{b.text}</h4>
            );
          if (b.kind === "attribution")
            return (
              <div key={i} className="attribution">
                {b.text}
              </div>
            );
          return <p key={i}>{b.text}</p>;
        })}
      </div>
      <div className="page-no">{myNum(pageNo)}</div>
    </div>
  );
}

export default function BookReader({ book, categoryName, onClose }: Props) {
  const [text, setText] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState(pageMetrics);
  const [view, setView] = useState(0); // page index (mobile) or spread index (desktop)
  const [flip, setFlip] = useState<{ dir: 1 | -1; from: number; to: number } | null>(null);
  const touchX = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setText(null);
    setView(0);
    setFlip(null);
    fetchBookText(book).then((full) => {
      if (cancelled) return;
      setText(full ?? book.summary);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [book]);

  useEffect(() => {
    const onResize = () => setMetrics(pageMetrics());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const pages = useMemo(() => {
    if (!text) return [];
    return paginate(
      parseBlocks(book.title, categoryName, text, sourceLabel(book)),
      metrics.charsPerLine,
      metrics.linesPerPage
    );
  }, [text, book, categoryName, metrics]);

  const perView = metrics.spread ? 2 : 1;
  const viewCount = Math.max(1, Math.ceil(pages.length / perView));
  const safeView = Math.min(view, viewCount - 1);

  const go = useCallback(
    (dir: 1 | -1) => {
      if (flip || loading) return;
      const to = safeView + dir;
      if (to < 0 || to >= viewCount) return;
      setFlip({ dir, from: safeView, to });
    },
    [flip, loading, safeView, viewCount]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, onClose]);

  const renderView = (v: number) => {
    const left = pages[v * perView];
    const right = metrics.spread ? pages[v * perView + 1] : undefined;
    return (
      <div className={"book-spread" + (metrics.spread ? " two" : "")}>
        <div className="book-page left">
          {left && <PageContent blocks={left} pageNo={v * perView + 1} />}
        </div>
        {metrics.spread && (
          <div className="book-page right">
            {right && <PageContent blocks={right} pageNo={v * perView + 2} />}
          </div>
        )}
      </div>
    );
  };

  // During a flip the base shows the destination (next) or current (prev)
  // spread, and a leaf carrying the turning page rotates over it.
  const baseView = flip ? (flip.dir === 1 ? flip.to : flip.from) : safeView;
  const leafPageIndex = flip
    ? flip.dir === 1
      ? flip.from * perView + (perView - 1)
      : flip.to * perView + (perView - 1)
    : -1;
  const leafBlocks = leafPageIndex >= 0 ? pages[leafPageIndex] : undefined;

  const firstPage = safeView * perView + 1;
  const lastPage = Math.min(pages.length, firstPage + perView - 1);

  return (
    <div className="reader-backdrop" onClick={onClose}>
      <div
        className="book-wrap"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => {
          touchX.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          if (touchX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          if (dx < -45) go(1);
          else if (dx > 45) go(-1);
        }}
      >
        <button className="reader-close" onClick={onClose} aria-label="ပိတ်">
          ✕
        </button>

        <div className="book">
          {loading ? (
            <div className="book-spread">
              <div className="book-page left">
                <div className="book-loading">ဖွင့်နေသည်…</div>
              </div>
            </div>
          ) : (
            <>
              {renderView(baseView)}
              {flip && leafBlocks && (
                <div
                  className={
                    "book-leaf" +
                    (metrics.spread ? " half" : "") +
                    (flip.dir === 1 ? " flip-next" : " flip-prev")
                  }
                  onAnimationEnd={() => {
                    setView(flip.to);
                    setFlip(null);
                  }}
                >
                  <div className="book-page">
                    <PageContent blocks={leafBlocks} pageNo={leafPageIndex + 1} />
                  </div>
                </div>
              )}
              <button
                className="page-edge prev"
                aria-label="အရင်စာမျက်နှာ"
                onClick={() => go(-1)}
                disabled={safeView === 0}
              />
              <button
                className="page-edge next"
                aria-label="နောက်စာမျက်နှာ"
                onClick={() => go(1)}
                disabled={safeView >= viewCount - 1}
              />
            </>
          )}
        </div>

        <div className="book-bar">
          <button onClick={() => go(-1)} disabled={safeView === 0 || loading} aria-label="အရင်">
            ‹
          </button>
          <span className="book-count">
            {loading
              ? book.title
              : perView === 2 && lastPage > firstPage
                ? `${myNum(firstPage)}–${myNum(lastPage)} / ${myNum(pages.length)}`
                : `${myNum(firstPage)} / ${myNum(pages.length)}`}
          </span>
          <button
            onClick={() => go(1)}
            disabled={safeView >= viewCount - 1 || loading}
            aria-label="နောက်"
          >
            ›
          </button>
          <a href={wikiUrl(book)} target="_blank" rel="noreferrer" className="book-src">
            မူရင်း
          </a>
        </div>
      </div>
    </div>
  );
}
