"use client";

import { useState, useEffect, useMemo, Suspense } from "react";
import SectionNav from "../components/SectionNav";
import LessonMode from "../components/LessonMode";
import { useSearchParams } from "next/navigation";
import { Volume2Icon } from "../components/Icons";
import { isTextSelected, isAudioMuted, playMediaAudio } from "../lib/uiUtils";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { useStudyProgress } from "../hooks/useStudyProgress";
import {
  StudyLoading,
  StudyModeStrip,
  StudyHeroHeader,
  StudyControlPanel,
  StudyFilterTabs,
  StudyCardFooter,
  StudyEmptyState,
  StudyFooterTip,
  StudyPagination,
} from "../components/study/StudyLayoutParts";
import jlptGrammarCurriculum from "../../jlpt_grammar_curriculum.json";

const JLPT_LEVELS = ["all", "N5", "N4", "N3", "N2"];
const ITEMS_PER_PAGE = 25;

function JlptGrammarContent() {
  const searchParams = useSearchParams();

  const initialLevel = searchParams.get("level") || "all";
  const initialFilter = searchParams.get("filter") || "all";
  const initialQuery = searchParams.get("q") || "";
  const initialPage = useMemo(() => {
    const p = parseInt(searchParams.get("page") || "1", 10);
    return isNaN(p) || p < 1 ? 1 : p;
  }, [searchParams]);

  const [activeLevel, setActiveLevel] = useState(initialLevel);
  const [filterType, setFilterType] = useState(initialFilter);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [pageInput, setPageInput] = useState(initialPage.toString());

  // Flatten Grammar Cards from jlpt_grammar_curriculum.json
  const allGrammar = useMemo(() => {
    const list = [];
    (jlptGrammarCurriculum.levels || []).forEach((lvl) => {
      const lvlName = lvl.levelName;
      const lvlId = lvl.id;
      (lvl.grammarLessons || []).forEach((gles) => {
        (gles.cards || []).forEach((c, idx) => {
          list.push({
            id: c.id || `${lvlId}-g-${gles.lessonId}-${idx}`,
            title: c.title,
            romaji: c.romaji || "",
            meaning: c.meaning || "",
            partOfSpeech: "Ngữ pháp",
            formula: c.formula || (c.formula_tokens || []).join(" + "),
            formula_tokens: c.formula_tokens || [],
            explanation: c.explanation || "",
            level: lvlName,
            levelId: lvlId,
            lessonId: gles.lessonId,
            lessonTitle: gles.title,
            examples: c.examples || [],
          });
        });
      });
    });
    return list;
  }, []);

  const {
    learnedIds,
    studyCounts,
    studyMode,
    switchStudyMode,
    isLoaded,
    toggleLearned,
    incrementStudyCount,
    resetProgress,
  } = useStudyProgress("jlpt_grammar", {
    resetConfirmMsg: "Bạn có chắc chắn muốn thiết lập lại toàn bộ tiến trình học ngữ pháp JLPT không?",
  });

  const {
    voices,
    selectedVoice,
    setSelectedVoice,
    speechRate,
    setSpeechRate,
    playingId,
    playSpeech,
  } = useSpeechSynthesis({ lang: "ja-JP", defaultRate: 0.85 });

  const [localPlayingId, setLocalPlayingId] = useState(null);
  const activePlayingId = playingId || localPlayingId;
  const setPlayingId = setLocalPlayingId;

  const playAudioOrSpeech = (text, id) => {
    if (isAudioMuted()) return;
    playMediaAudio("", text, id, playSpeech, setPlayingId);
  };

  const updateUrl = (overrides = {}) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);

    const level = overrides.level !== undefined ? overrides.level : activeLevel;
    const filter = overrides.filter !== undefined ? overrides.filter : filterType;
    const q = overrides.q !== undefined ? overrides.q : searchQuery;
    const page = overrides.page !== undefined ? overrides.page : currentPage;

    if (!level || level === "all") url.searchParams.delete("level");
    else url.searchParams.set("level", level);

    if (!filter || filter === "all") url.searchParams.delete("filter");
    else url.searchParams.set("filter", filter);

    if (!q || !q.trim()) url.searchParams.delete("q");
    else url.searchParams.set("q", q.trim());

    if (!page || page <= 1) url.searchParams.delete("page");
    else url.searchParams.set("page", page.toString());

    window.history.replaceState(null, "", url.toString());
  };

  useEffect(() => {
    const lvl = searchParams.get("level") || "all";
    const f = searchParams.get("filter") || "all";
    const q = searchParams.get("q") || "";
    const p = parseInt(searchParams.get("page") || "1", 10);
    const validP = isNaN(p) || p < 1 ? 1 : p;

    setActiveLevel(lvl);
    setFilterType(f);
    setSearchQuery(q);
    setCurrentPage(validP);
    setPageInput(validP.toString());
  }, [searchParams]);

  const handleLevelChange = (level) => {
    setActiveLevel(level);
    setCurrentPage(1);
    setPageInput("1");
    updateUrl({ level, page: 1 });
  };

  const handleFilterChange = (filter) => {
    setFilterType(filter);
    setCurrentPage(1);
    setPageInput("1");
    updateUrl({ filter, page: 1 });
  };

  const handleSearchChange = (q) => {
    setSearchQuery(q);
    setCurrentPage(1);
    setPageInput("1");
    updateUrl({ q, page: 1 });
  };

  const filteredGrammar = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return allGrammar.filter((item) => {
      const matchesLevel = activeLevel === "all" || item.level === activeLevel;
      const isLearned = learnedIds.has(item.id);
      const matchesFilterType =
        filterType === "all" ||
        (filterType === "learned" && isLearned) ||
        (filterType === "unlearned" && !isLearned);

      const matchesSearch =
        query === "" ||
        item.title.toLowerCase().includes(query) ||
        item.romaji.toLowerCase().includes(query) ||
        item.meaning.toLowerCase().includes(query) ||
        item.formula.toLowerCase().includes(query) ||
        item.explanation.toLowerCase().includes(query) ||
        (item.examples &&
          item.examples.some(
            (ex) =>
              ex.ja.toLowerCase().includes(query) ||
              ex.kana.toLowerCase().includes(query) ||
              ex.vi.toLowerCase().includes(query)
          ));

      return matchesLevel && matchesFilterType && matchesSearch;
    });
  }, [allGrammar, activeLevel, filterType, searchQuery, learnedIds]);

  const totalPages = Math.ceil(filteredGrammar.length / ITEMS_PER_PAGE) || 1;

  const changePage = (newPage, maxPages) => {
    const limit = maxPages || totalPages;
    const target = Math.max(1, Math.min(limit, newPage));
    setCurrentPage(target);
    setPageInput(target.toString());
    updateUrl({ page: target });

    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  useEffect(() => {
    if (currentPage > totalPages && totalPages > 0) {
      changePage(1, totalPages);
    }
  }, [totalPages]);

  const paginatedGrammar = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredGrammar.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredGrammar, currentPage]);

  if (!isLoaded) return <StudyLoading message="Đang tải ngữ pháp JLPT N5 - N2..." />;

  const getDifficultyClass = (level) => {
    switch (level) {
      case "N5":
        return "difficulty-beginner";
      case "N4":
        return "difficulty-elementary";
      case "N3":
        return "difficulty-intermediate";
      case "N2":
        return "difficulty-advanced";
      default:
        return "difficulty-intermediate";
    }
  };

  const renderGrammarCard = (item) => {
    const isLearned = learnedIds.has(item.id);
    const isPlaying = activePlayingId === item.id;
    const firstEx = item.examples && item.examples.length > 0 ? item.examples[0] : null;

    return (
      <article
        key={item.id}
        className={`sentence-card ${isLearned ? "learned" : ""} ${isPlaying ? "playing" : ""}`}
      >
        <div className="card-top">
          <span className="card-index">Ngữ pháp</span>
          <span className="card-category card-category--truncate" title={item.lessonTitle}>
            {item.lessonTitle}
          </span>
          <span className={`difficulty-badge ${getDifficultyClass(item.level)}`}>
            {item.level}
          </span>
        </div>

        <div
          className="card-body"
          onClick={() => {
            if (isTextSelected()) return;
            if (firstEx) playAudioOrSpeech(firstEx.ja, item.id);
            else playSpeech(item.title, item.id);
            incrementStudyCount(item.id);
          }}
        >
          <div className="word-card-main-row">
            <div className="word-text-col">
              <div className="english-wrapper">
                <div className="word-title-row">
                  <h2 className="english-text english-text--word" style={{ color: "var(--color-primary)" }}>
                    {item.title}
                  </h2>
                  {item.romaji && (
                    <span className="word-ipa" style={{ fontStyle: "italic" }}>
                      {item.romaji}
                    </span>
                  )}
                </div>
                <button type="button" className="play-button" aria-label="Nghe phát âm">
                  <Volume2Icon size={18} className={isPlaying ? "playing-animation" : ""} />
                </button>
              </div>

              {item.meaning && (
                <p className="vietnamese-text vietnamese-text--word" style={{ fontWeight: 700 }}>
                  {item.meaning}
                </p>
              )}
            </div>
          </div>

          {item.formula && (
            <div
              style={{
                margin: "10px 0 8px",
                padding: "8px 12px",
                backgroundColor: "var(--color-subtle-bg)",
                borderRadius: "8px",
                border: "1px solid var(--color-border)",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                flexWrap: "wrap",
              }}
            >
              <span
                style={{
                  fontSize: "0.72rem",
                  fontWeight: 800,
                  textTransform: "uppercase",
                  color: "var(--color-text-faint)",
                }}
              >
                Cấu trúc:
              </span>
              <span style={{ fontSize: "0.9rem", fontWeight: 800, color: "var(--color-text-main)" }}>
                {item.formula}
              </span>
            </div>
          )}

          {item.explanation && (
            <p
              style={{
                fontSize: "0.88rem",
                color: "var(--color-text-muted)",
                lineHeight: 1.5,
                margin: "6px 0 10px",
              }}
            >
              {item.explanation}
            </p>
          )}

          {firstEx && (
            <div
              className="reply-box reply-box-interactive"
              onClick={(e) => {
                e.stopPropagation();
                if (isTextSelected()) return;
                playAudioOrSpeech(firstEx.ja, `ex-${item.id}`);
                incrementStudyCount(item.id);
              }}
            >
              <span className="reply-label">Ví dụ</span>
              <span className="reply-text">&quot;{firstEx.ja}&quot;</span>
              {firstEx.kana && (
                <span
                  className="example-pinyin-line"
                  style={{ color: "var(--color-primary)", fontSize: "0.82rem", display: "block", marginTop: "2px", fontWeight: 600 }}
                >
                  {firstEx.kana}
                </span>
              )}
              {firstEx.vi && (
                <span className="example-trans-line" style={{ color: "var(--color-text-muted)", fontSize: "0.82rem", display: "block", marginTop: "1px" }}>
                  {firstEx.vi}
                </span>
              )}
            </div>
          )}
        </div>

        <StudyCardFooter
          isLearned={isLearned}
          studyCount={studyCounts[item.id] || 0}
          onToggleLearned={() => toggleLearned(item.id)}
        />
      </article>
    );
  };

  const levelTabs = JLPT_LEVELS.map((lvl) => {
    const count =
      lvl === "all"
        ? allGrammar.length
        : allGrammar.filter((g) => g.level === lvl).length;
    return {
      id: lvl,
      label: lvl === "all" ? "Tất cả các cấp" : lvl,
      count,
    };
  });

  return (
    <div className="app-container">
      <SectionNav />

      <StudyModeStrip
        storageKey="jlpt_grammar"
        studyMode={studyMode}
        onSwitchMode={switchStudyMode}
      />

      {studyMode === "lesson" ? (
        <LessonMode
          items={filteredGrammar}
          storageKey="jlpt_grammar"
          learnedIds={learnedIds}
          renderItem={renderGrammarCard}
          lessonSize={10}
        />
      ) : (
        <>
          <StudyHeroHeader
            title="Ngữ Pháp JLPT N5 - N2 Chuẩn Giáo Trình"
            subtitle="Hệ thống 176 cấu trúc ngữ pháp then chốt chia theo bài học Minna no Nihongo & Soumatome với công thức kết nối, giải thích logic dễ hiểu và ví dụ thực tế"
            learnedCount={learnedIds.size}
            totalCount={allGrammar.length}
            onResetProgress={resetProgress}
          />

          <StudyControlPanel
            tabs={levelTabs}
            activeTab={activeLevel}
            onTabChange={handleLevelChange}
            searchQuery={searchQuery}
            onSearchChange={handleSearchChange}
            voices={voices}
            selectedVoice={selectedVoice}
            onVoiceChange={setSelectedVoice}
            speechRate={speechRate}
            onRateChange={setSpeechRate}
          />

          <StudyFilterTabs
            filterType={filterType}
            onFilterChange={handleFilterChange}
            totalCount={allGrammar.length}
            learnedCount={learnedIds.size}
          />

          <main className="cards-grid">
            {paginatedGrammar.length > 0 ? (
              paginatedGrammar.map(renderGrammarCard)
            ) : (
              <StudyEmptyState message="Không tìm thấy cấu trúc ngữ pháp JLPT nào phù hợp với điều kiện tìm kiếm." />
            )}
          </main>

          <StudyPagination
            currentPage={currentPage}
            totalPages={totalPages}
            pageInput={pageInput}
            onPageInputChange={setPageInput}
            onPageChange={changePage}
          />

          <StudyFooterTip text="💡 Mẹo: Nhấp vào câu ví dụ để nghe phát âm tiếng Nhật chuẩn. Chú ý cấu trúc kết nối và dạng biến đổi của động từ/tính từ trước mẫu câu." />
        </>
      )}
    </div>
  );
}

export default function JlptGrammarPage() {
  return (
    <Suspense fallback={<StudyLoading message="Đang khởi tạo ứng dụng ngữ pháp JLPT..." />}>
      <JlptGrammarContent />
    </Suspense>
  );
}
