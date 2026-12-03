"use client";

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { ClockIcon } from "./Icons";

const IDLE_TIMEOUT_MS = 25_000; // Pause counting after 25s without interaction

const ROUTE_TIMER_MAP = {
  "/": { key: "all", label: "Tất cả", isHome: true },
  "/listen-drill": { key: "listen_drill", label: "Listen & Find" },
  "/ielts-listening": { key: "ielts_listening", label: "IELTS Nghe" },
  "/ielts-reading": { key: "ielts_reading", label: "IELTS Đọc" },
  "/ielts-speaking": { key: "ielts_speaking", label: "Speaking" },
  "/ielts-total-speaking": { key: "ielts_total_speaking", label: "Total Speak" },
  "/ielts-words": { key: "ielts_words", label: "IELTS Từ" },
  "/grammar": { key: "en_grammar", label: "EN Ngữ pháp" },
  "/english-300": { key: "english_300", label: "300 Câu EN" },
  "/chunks": { key: "en_chunks", label: "EN Chunks" },
  "/interview-qa": { key: "interview_qa", label: "Q&A Dev" },
  "/hsk-words": { key: "hsk_words", label: "HSK Từ" },
  "/hsk-grammar": { key: "hsk_grammar", label: "HSK NP" },
  "/chinese": { key: "zh_chunks", label: "ZH Chunks" },
  "/jlpt-words": { key: "jlpt_words", label: "JLPT Từ" },
  "/jlpt-grammar": { key: "jlpt_grammar", label: "JLPT NP" },
  "/japanese": { key: "ja_chunks", label: "JA Chunks" },
};

function getRouteMeta(pathname) {
  if (!pathname) return ROUTE_TIMER_MAP["/"];
  if (ROUTE_TIMER_MAP[pathname]) return ROUTE_TIMER_MAP[pathname];
  const matched = Object.keys(ROUTE_TIMER_MAP).find(
    (r) => r !== "/" && pathname.startsWith(r)
  );
  if (matched) return ROUTE_TIMER_MAP[matched];
  const slug = pathname.replace(/^\//, "").replace(/[^a-zA-Z0-9]+/g, "_") || "other";
  return { key: slug, label: slug };
}

function getTodayKey() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function readTimerKeys(prefix, todayKey) {
  const dateKey = `${prefix}_date`;
  const todayStorageKey = `${prefix}_today`;
  const totalStorageKey = `${prefix}_total`;

  const savedDate = localStorage.getItem(dateKey);
  let todayVal = parseInt(localStorage.getItem(todayStorageKey) || "0", 10);
  let totalVal = parseInt(localStorage.getItem(totalStorageKey) || "0", 10);

  if (isNaN(todayVal)) todayVal = 0;
  if (isNaN(totalVal)) totalVal = 0;

  if (savedDate !== todayKey) {
    todayVal = 0;
    localStorage.setItem(dateKey, todayKey);
    localStorage.setItem(todayStorageKey, "0");
  }

  return { todayVal, totalVal, dateKey, todayStorageKey, totalStorageKey };
}

function incrementTimerKeys(prefix, todayKey) {
  const { todayVal, totalVal, dateKey, todayStorageKey, totalStorageKey } = readTimerKeys(
    prefix,
    todayKey
  );
  const nextToday = todayVal + 1;
  const nextTotal = totalVal + 1;
  localStorage.setItem(dateKey, todayKey);
  localStorage.setItem(todayStorageKey, String(nextToday));
  localStorage.setItem(totalStorageKey, String(nextTotal));
  return { nextToday, nextTotal };
}

export function formatStudyTime(totalSec, showSeconds = true) {
  const sec = Math.max(0, Math.floor(totalSec || 0));
  const hours = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const remSec = sec % 60;

  if (hours > 0) {
    return `${hours}h ${String(mins).padStart(2, "0")}p`;
  }
  if (!showSeconds) {
    return `${mins}p`;
  }
  return `${mins}p ${String(remSec).padStart(2, "0")}s`;
}

export default function StudyTimer() {
  const pathname = usePathname();
  const routeMeta = getRouteMeta(pathname);

  const [todaySeconds, setTodaySeconds] = useState(0);
  const [totalSeconds, setTotalSeconds] = useState(0);
  const [isActive, setIsActive] = useState(!routeMeta.isHome);
  const [showTotal, setShowTotal] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (typeof window === "undefined") return;

    const meta = getRouteMeta(pathname);
    const sectionPrefix = `etp_timer_${meta.key}`;

    // Initialize last active timestamp
    if (!window.__ETP_LAST_ACTIVE__) {
      window.__ETP_LAST_ACTIVE__ = Date.now();
    }

    const loadStored = () => {
      try {
        const todayKey = getTodayKey();
        if (meta.isHome) {
          const savedDate = localStorage.getItem("etp_study_date");
          let todayVal = parseInt(localStorage.getItem("etp_study_seconds_today") || "0", 10);
          const totalVal = parseInt(localStorage.getItem("etp_study_seconds_total") || "0", 10);
          if (savedDate !== todayKey) {
            todayVal = 0;
            localStorage.setItem("etp_study_date", todayKey);
            localStorage.setItem("etp_study_seconds_today", "0");
          }
          setTodaySeconds(isNaN(todayVal) ? 0 : todayVal);
          setTotalSeconds(isNaN(totalVal) ? 0 : totalVal);
          setIsActive(false);
        } else {
          const { todayVal, totalVal } = readTimerKeys(sectionPrefix, todayKey);
          setTodaySeconds(todayVal);
          setTotalSeconds(totalVal);
        }
      } catch (e) {}
    };

    loadStored();

    if (meta.isHome) {
      return;
    }

    const markActive = () => {
      window.__ETP_LAST_ACTIVE__ = Date.now();
      if (document.visibilityState === "visible") {
        setIsActive(true);
      }
    };

    const events = ["pointerdown", "keydown", "touchstart", "scroll", "wheel", "click"];
    events.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));

    const handleVisibility = () => {
      if (document.visibilityState !== "visible") {
        setIsActive(false);
      } else {
        markActive();
      }
    };
    const handleBlur = () => setIsActive(false);

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleBlur);
    window.addEventListener("focus", markActive);

    const interval = setInterval(() => {
      const isTabVisible = document.visibilityState === "visible" && document.hasFocus();
      const isSpeaking = Boolean(window.speechSynthesis && window.speechSynthesis.speaking);
      if (isSpeaking) {
        window.__ETP_LAST_ACTIVE__ = Date.now();
      }

      const elapsedIdle = Date.now() - (window.__ETP_LAST_ACTIVE__ || 0);
      const currentlyStudying = isTabVisible && (elapsedIdle < IDLE_TIMEOUT_MS || isSpeaking);

      setIsActive(currentlyStudying);

      if (currentlyStudying) {
        try {
          const todayKey = getTodayKey();

          // 1. Update section-specific timer
          const { nextToday, nextTotal } = incrementTimerKeys(sectionPrefix, todayKey);
          setTodaySeconds(nextToday);
          setTotalSeconds(nextTotal);

          // 2. Also update global aggregate timer for homepage overview
          const savedGlobalDate = localStorage.getItem("etp_study_date");
          let globalToday = parseInt(localStorage.getItem("etp_study_seconds_today") || "0", 10);
          let globalTotal = parseInt(localStorage.getItem("etp_study_seconds_total") || "0", 10);
          if (savedGlobalDate !== todayKey) {
            globalToday = 0;
            localStorage.setItem("etp_study_date", todayKey);
          }
          globalToday = (isNaN(globalToday) ? 0 : globalToday) + 1;
          globalTotal = (isNaN(globalTotal) ? 0 : globalTotal) + 1;
          localStorage.setItem("etp_study_seconds_today", String(globalToday));
          localStorage.setItem("etp_study_seconds_total", String(globalTotal));
        } catch (e) {}
      }
    }, 1000);

    return () => {
      clearInterval(interval);
      events.forEach((ev) => window.removeEventListener(ev, markActive));
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("focus", markActive);
    };
  }, [pathname]);

  if (!mounted) {
    return (
      <div className="study-timer-pill" aria-label="Thời gian học">
        <span className="study-timer-dot" />
        <ClockIcon size={14} />
        <span className="study-timer-value">0p 00s</span>
      </div>
    );
  }

  const displayedSeconds = showTotal ? totalSeconds : todaySeconds;
  const labelPrefix = routeMeta.isHome
    ? showTotal
      ? "Tổng:"
      : "Hôm nay:"
    : showTotal
      ? `Tổng ${routeMeta.label}:`
      : `${routeMeta.label}:`;

  const tooltipText = routeMeta.isHome
    ? "Tổng thời gian học toàn bộ các bài. Vào từng bài học để tính giờ riêng. Bấm để đổi Hôm nay / Tổng."
    : isActive
      ? `Đang tính giờ riêng cho [${routeMeta.label}] (Tự tạm dừng khi để yên 25s hoặc rời tab). Bấm để đổi Hôm nay / Tổng.`
      : `Đang tạm dừng [${routeMeta.label}] vì không có thao tác. Chạm, cuộn hoặc bấm nghe để tính tiếp.`;

  return (
    <button
      type="button"
      onClick={() => setShowTotal(!showTotal)}
      className={`study-timer-pill ${isActive ? "is-active" : "is-idle"}`}
      title={tooltipText}
      aria-label={`Thời gian học ${routeMeta.label}`}
    >
      <span className={`study-timer-dot ${isActive ? "dot-active" : "dot-idle"}`} />
      <ClockIcon size={14} />
      <span className="study-timer-label">{labelPrefix}</span>
      <span className="study-timer-value">{formatStudyTime(displayedSeconds, true)}</span>
    </button>
  );
}
