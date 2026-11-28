"use client";

import { useState, useEffect, useRef, useMemo } from "react";

function extractHanziChars(text) {
  if (!text) return [];
  const chars = [];
  for (const ch of text) {
    if (ch >= "\u4e00" && ch <= "\u9fff" && !chars.includes(ch)) {
      chars.push(ch);
    }
  }
  return chars;
}

async function loadHanziData(char, lang) {
  if (typeof window === "undefined") return null;
  if (!window.__HANZI_DATA_CACHE__) {
    window.__HANZI_DATA_CACHE__ = {};
  }
  const cacheKey = `${lang}:${char}`;
  if (window.__HANZI_DATA_CACHE__[cacheKey]) {
    return window.__HANZI_DATA_CACHE__[cacheKey];
  }

  const urls =
    lang === "ja"
      ? [
          `https://cdn.jsdelivr.net/npm/hanzi-writer-data-jp@0/${encodeURIComponent(char)}.json`,
          `https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/${encodeURIComponent(char)}.json`,
        ]
      : [`https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/${encodeURIComponent(char)}.json`];

  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        window.__HANZI_DATA_CACHE__[cacheKey] = data;
        return data;
      }
    } catch (e) {}
  }
  return null;
}

function SingleCharStrokeCanvas({ char, lang = "zh", size = 132 }) {
  const containerRef = useRef(null);
  const writerRef = useRef(null);
  const [mode, setMode] = useState("loop"); // "loop" | "quiz" | "static"
  const [statusText, setStatusText] = useState("");
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const el = containerRef.current;
    if (!el) return;

    el.innerHTML = "";
    setHasError(false);
    setStatusText("");

    (async () => {
      try {
        const HanziWriterMod = await import("hanzi-writer");
        const HanziWriter = HanziWriterMod.default || HanziWriterMod;
        if (cancelled || !containerRef.current) return;

        const isDark =
          typeof document !== "undefined" &&
          document.documentElement.getAttribute("data-theme") === "dark";

        const writer = HanziWriter.create(containerRef.current, char, {
          width: size,
          height: size,
          padding: 8,
          showOutline: true,
          strokeAnimationSpeed: 1.1,
          delayBetweenStrokes: 240,
          delayBetweenLoops: 1200,
          strokeColor: isDark ? "#f1f5f9" : "#0f172a",
          radicalColor: "#0f766e",
          outlineColor: isDark ? "#334155" : "#cbd5e1",
          highlightColor: "#f59e0b",
          drawingColor: "#0d9488",
          drawingWidth: 16,
          charDataLoader: (c, onComplete, onErr) => {
            loadHanziData(c, lang)
              .then((data) => {
                if (data) onComplete(data);
                else {
                  setHasError(true);
                  if (onErr) onErr(new Error("Not found"));
                }
              })
              .catch((err) => {
                setHasError(true);
                if (onErr) onErr(err);
              });
          },
        });

        writerRef.current = writer;
        if (!cancelled) {
          writer.loopCharacterAnimation();
          setMode("loop");
        }
      } catch (e) {
        if (!cancelled) setHasError(true);
      }
    })();

    return () => {
      cancelled = true;
      writerRef.current = null;
      if (el) el.innerHTML = "";
    };
  }, [char, lang, size]);

  const handleAnimateOnce = () => {
    const w = writerRef.current;
    if (!w) return;
    setStatusText("");
    setMode("static");
    w.cancelQuiz();
    w.animateCharacter({
      onComplete: () => {
        setMode("static");
      },
    });
  };

  const handleToggleLoop = () => {
    const w = writerRef.current;
    if (!w) return;
    setStatusText("");
    w.cancelQuiz();
    if (mode === "loop") {
      w.pauseAnimation();
      w.showCharacter();
      setMode("static");
    } else {
      w.loopCharacterAnimation();
      setMode("loop");
    }
  };

  const handleStartQuiz = () => {
    const w = writerRef.current;
    if (!w) return;
    setMode("quiz");
    setStatusText("Hãy dùng chuột hoặc ngón tay tô theo nét!");
    w.quiz({
      onMistake: () => {
        setStatusText("Chưa đúng nét, thử lại nhé!");
      },
      onCorrectStroke: (strokeData) => {
        setStatusText(`Chuẩn! Nét ${strokeData.strokeNum + 1}`);
      },
      onComplete: (summaryData) => {
        setStatusText(`Tuyệt vời! Hoàn thành (sai ${summaryData.totalMistakes} nét)`);
      },
    });
  };

  return (
    <div className="hanzi-char-card">
      <div
        className="hanzi-grid-box"
        style={{ width: `${size}px`, height: `${size}px` }}
        title={`Thứ tự nét chữ ${char}`}
      >
        <svg className="hanzi-grid-lines" viewBox="0 0 100 100" aria-hidden="true">
          <line x1="50" y1="0" x2="50" y2="100" strokeDasharray="3,3" />
          <line x1="0" y1="50" x2="100" y2="50" strokeDasharray="3,3" />
          <line x1="0" y1="0" x2="100" y2="100" strokeDasharray="3,3" />
          <line x1="100" y1="0" x2="0" y2="100" strokeDasharray="3,3" />
        </svg>
        <div ref={containerRef} className="hanzi-writer-target" />
        {hasError && (
          <div className="hanzi-fallback-char">{char}</div>
        )}
      </div>

      {!hasError && (
        <div className="hanzi-char-controls">
          <button
            type="button"
            className={`hanzi-ctrl-btn ${mode === "static" ? "active" : ""}`}
            onClick={handleAnimateOnce}
            title="Vẽ lại từ đầu"
          >
            ▶ Vẽ lại
          </button>
          <button
            type="button"
            className={`hanzi-ctrl-btn ${mode === "loop" ? "active" : ""}`}
            onClick={handleToggleLoop}
            title="Bật/tắt lặp lại"
          >
            {mode === "loop" ? "⏸ Dừng" : "🔄 Lặp"}
          </button>
          <button
            type="button"
            className={`hanzi-ctrl-btn ${mode === "quiz" ? "active" : ""}`}
            onClick={handleStartQuiz}
            title="Tập tô nét bằng chuột/tay"
          >
            ✏️ Tập tô
          </button>
        </div>
      )}

      {statusText && <div className="hanzi-quiz-status">{statusText}</div>}
    </div>
  );
}

export default function HanziStrokeBox({ word, lang = "zh", size = 132 }) {
  const chars = useMemo(() => extractHanziChars(word), [word]);
  const [isOpen, setIsOpen] = useState(false);

  if (chars.length === 0) return null;

  return (
    <details
      className="hanzi-stroke-details"
      open={isOpen}
      onToggle={(e) => setIsOpen(e.currentTarget.open)}
      onClick={(e) => e.stopPropagation()}
    >
      <summary className="hanzi-stroke-summary">
        <span className="hanzi-stroke-badge">
          ✍️ Thứ tự nét viết ({chars.join(" ")})
        </span>
        <span className="word-story-hint">
          {isOpen ? "Thu gọn ▴" : "Mở xem nét vẽ ▾"}
        </span>
      </summary>

      {isOpen && (
        <div className="hanzi-stroke-grid">
          {chars.map((ch) => (
            <SingleCharStrokeCanvas
              key={`${lang}-${ch}`}
              char={ch}
              lang={lang}
              size={size}
            />
          ))}
        </div>
      )}
    </details>
  );
}
