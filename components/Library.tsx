"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIES, TOTAL_BOOKS, type Book } from "@/lib/data";
import BookReader from "@/components/BookReader";
import { createLibrary, type LibraryHandle } from "@/lib/scene";

interface OpenBook {
  book: Book;
  categoryName: string;
}

const MM_DIGITS = ["၀", "၁", "၂", "၃", "၄", "၅", "၆", "၇", "၈", "၉"];
const mmNum = (n: number) => String(n).replace(/\d/g, (d) => MM_DIGITS[Number(d)]);

export default function Library() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const libRef = useRef<LibraryHandle | null>(null);
  const [entered, setEntered] = useState(false);
  // Spawn faces the programming island, so that section starts active.
  const [categoryId, setCategoryId] = useState("programming");
  const [hover, setHover] = useState<string | null>(null);
  const [open, setOpen] = useState<OpenBook | null>(null);
  const [catalogue, setCatalogue] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let disposed = false;
    let lib: LibraryHandle | null = null;
    if (!canvasRef.current) return;
    createLibrary(canvasRef.current, CATEGORIES, {
      onHover: setHover,
      onPick: (book, categoryName) => setOpen({ book, categoryName }),
    }).then((handle) => {
      if (disposed) {
        handle.dispose();
        return;
      }
      lib = handle;
      libRef.current = handle;
    });
    return () => {
      disposed = true;
      lib?.dispose();
      libRef.current = null;
    };
  }, []);

  // Selecting a category glides the camera to that shelf section.
  const selectCategory = (id: string) => {
    setCategoryId(id);
    libRef.current?.focusCategory(id);
  };


  const results = useMemo(() => {
    const q = query.trim();
    const all = CATEGORIES.flatMap((c) => c.books.map((book) => ({ book, category: c })));
    if (!q) return all;
    return all.filter(({ book }) => book.title.includes(q));
  }, [query]);

  const jumpTo = (book: Book, categoryIdTarget: string, categoryName: string) => {
    setCatalogue(false);
    setCategoryId(categoryIdTarget);
    libRef.current?.focusBook(book.title);
    setOpen({ book, categoryName });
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
            စင် {mmNum(CATEGORIES.length)} စင် · စာအုပ် {mmNum(TOTAL_BOOKS)} အုပ်
          </div>
        </div>
      )}

      {entered && (
        <>
          <div className="topbar">
            <div className="brand">ရွှေစာကြည့်တိုက်</div>
            <div className="categories">
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  className={c.id === categoryId ? "active" : ""}
                  onClick={() => selectCategory(c.id)}
                >
                  {c.name}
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
        <BookReader book={open.book} categoryName={open.categoryName} onClose={() => setOpen(null)} />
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
            {results.map(({ book, category }) => (
              <button
                key={category.id + book.title}
                className="item"
                onClick={() => jumpTo(book, category.id, category.name)}
              >
                <div className="t">{book.title}</div>
                <div className="h">{category.name}</div>
              </button>
            ))}
            {results.length === 0 && <div className="empty">မတွေ့ပါ</div>}
          </div>
        </div>
      )}
    </>
  );
}
