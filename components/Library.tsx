"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { HALLS, TOTAL_BOOKS, wikiUrl, fetchLiveExtract, type Book } from "@/lib/data";
import { createLibrary, type LibraryHandle } from "@/lib/scene";

interface OpenBook {
  book: Book;
  hallName: string;
}

export default function Library() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const libRef = useRef<LibraryHandle | null>(null);
  const [entered, setEntered] = useState(false);
  const [hallId, setHallId] = useState(HALLS[0].id);
  const [hover, setHover] = useState<string | null>(null);
  const [open, setOpen] = useState<OpenBook | null>(null);
  const [liveText, setLiveText] = useState<string | null>(null);
  const [catalogue, setCatalogue] = useState(false);
  const [query, setQuery] = useState("");
  const hallIdRef = useRef(hallId);
  hallIdRef.current = hallId;

  useEffect(() => {
    let disposed = false;
    let lib: LibraryHandle | null = null;
    if (!canvasRef.current) return;
    createLibrary(canvasRef.current, {
      onHover: setHover,
      onPick: (book) => {
        const hall = HALLS.find((h) => h.id === hallIdRef.current);
        setOpen({ book, hallName: hall?.name ?? "" });
      },
    }).then((handle) => {
      if (disposed) {
        handle.dispose();
        return;
      }
      lib = handle;
      libRef.current = handle;
      const hall = HALLS.find((h) => h.id === hallIdRef.current) ?? HALLS[0];
      handle.setHall(hall.books);
    });
    return () => {
      disposed = true;
      lib?.dispose();
      libRef.current = null;
    };
  }, []);

  const switchHall = (id: string) => {
    setHallId(id);
    const hall = HALLS.find((h) => h.id === id);
    if (hall) libRef.current?.setHall(hall.books);
  };

  // Enhance reader with live extract when Wikipedia is reachable.
  useEffect(() => {
    setLiveText(null);
    if (!open) return;
    let cancelled = false;
    fetchLiveExtract(open.book.title).then((text) => {
      if (!cancelled && text && text.length > open.book.summary.length) setLiveText(text);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim();
    const all = HALLS.flatMap((h) => h.books.map((book) => ({ book, hall: h })));
    if (!q) return all;
    return all.filter(({ book }) => book.title.includes(q));
  }, [query]);

  const jumpTo = (book: Book, hallIdTarget: string, hallName: string) => {
    setCatalogue(false);
    if (hallIdTarget !== hallId) switchHall(hallIdTarget);
    // Let the hall rebuild, then walk the camera to the book.
    requestAnimationFrame(() => libRef.current?.focusBook(book.title));
    setOpen({ book, hallName });
  };

  // Joystick
  const joyRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const joyPointer = useRef<number | null>(null);
  const joyMove = (e: React.PointerEvent) => {
    if (joyPointer.current !== e.pointerId || !joyRef.current) return;
    const rect = joyRef.current.getBoundingClientRect();
    let dx = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    let dy = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    if (libRef.current) {
      libRef.current.joystick.x = dx;
      libRef.current.joystick.y = dy;
    }
    if (knobRef.current)
      knobRef.current.style.transform = `translate(calc(-50% + ${dx * 34}px), calc(-50% + ${dy * 34}px))`;
  };
  const joyEnd = (e: React.PointerEvent) => {
    if (joyPointer.current !== e.pointerId) return;
    joyPointer.current = null;
    if (libRef.current) {
      libRef.current.joystick.x = 0;
      libRef.current.joystick.y = 0;
    }
    if (knobRef.current) knobRef.current.style.transform = "translate(-50%, -50%)";
  };

  return (
    <>
      <canvas ref={canvasRef} className="library-canvas" />

      {!entered && (
        <div className="enter">
          <div className="mark">❦</div>
          <h1>ရွှေစာကြည့်တိုက်</h1>
          <div className="sub">မြန်မာ Wikipedia စာအုပ်များ</div>
          <button onClick={() => setEntered(true)}>ဝင်မည်</button>
          <div className="count">
            hall {HALLS.length} ခု · စာအုပ် {TOTAL_BOOKS} အုပ်
          </div>
        </div>
      )}

      {entered && (
        <>
          <div className="topbar">
            <div className="brand">ရွှေစာကြည့်တိုက်</div>
            <div className="halls">
              {HALLS.map((h) => (
                <button
                  key={h.id}
                  className={h.id === hallId ? "active" : ""}
                  onClick={() => switchHall(h.id)}
                >
                  {h.name}
                </button>
              ))}
            </div>
            <button className="catalogue-btn" onClick={() => setCatalogue(true)}>
              စာရင်း
            </button>
          </div>

          {hover && !open && <div className="hover-label">{hover}</div>}

          <div
            ref={joyRef}
            className="joystick"
            onPointerDown={(e) => {
              joyPointer.current = e.pointerId;
              (e.target as HTMLElement).setPointerCapture(e.pointerId);
              joyMove(e);
            }}
            onPointerMove={joyMove}
            onPointerUp={joyEnd}
            onPointerCancel={joyEnd}
          >
            <div ref={knobRef} className="knob" />
          </div>
        </>
      )}

      {open && (
        <div className="reader-backdrop" onClick={() => setOpen(null)}>
          <article className="reader" onClick={(e) => e.stopPropagation()}>
            <button className="reader-close" onClick={() => setOpen(null)} aria-label="ပိတ်">
              ✕
            </button>
            <span className="hall-tag">{open.hallName}</span>
            <h2>{open.book.title}</h2>
            {(liveText ?? open.book.summary)
              .split(/\n+/)
              .filter(Boolean)
              .map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            <div className="attribution">
              <span>မြန်မာ Wikipedia · CC BY-SA 4.0</span>
              <a href={wikiUrl(open.book.title)} target="_blank" rel="noreferrer">
                မူရင်း ဆောင်းပါး
              </a>
            </div>
          </article>
        </div>
      )}

      {catalogue && (
        <div className="catalogue">
          <div className="head">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="စာအုပ်အမည် ရှာရန်"
            />
            <button className="close" onClick={() => setCatalogue(false)} aria-label="ပိတ်">
              ✕
            </button>
          </div>
          <div className="list">
            {results.map(({ book, hall }) => (
              <button
                key={hall.id + book.title}
                className="item"
                onClick={() => jumpTo(book, hall.id, hall.name)}
              >
                <div className="t">{book.title}</div>
                <div className="h">{hall.name}</div>
              </button>
            ))}
            {results.length === 0 && <div className="empty">မတွေ့ပါ</div>}
          </div>
        </div>
      )}
    </>
  );
}
