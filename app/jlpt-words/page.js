"use client";

import { useState, useEffect, useMemo, Suspense } from "react";
import SectionNav from "../components/SectionNav";
import LessonMode from "../components/LessonMode";
import LessonReviewModal from "../components/LessonReviewModal";
import HanziStrokeBox from "../components/HanziStrokeBox";
import { useSearchParams } from "next/navigation";
import { Volume2Icon, ZapIcon } from "../components/Icons";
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
import jlptCurriculum from "../../jlpt_vocabulary_curriculum.json";

const JLPT_LEVELS = ["all", "N5", "N4", "N3", "N2"];
const ITEMS_PER_PAGE = 30;

function JlptWordsContent() {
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
  const [isBrowseQuizOpen, setIsBrowseQuizOpen] = useState(false);

  // Flatten Vocab from jlpt_vocabulary_curriculum.json
  const allWords = useMemo(() => {
    const list = [];
    (jlptCurriculum.levels || []).forEach((lvl) => {
      const lvlName = lvl.levelName;
      (lvl.lessons || []).forEach((les) => {
        (les.words || []).forEach((w) => {
          list.push({
            id: w.id,
            word: w.word,
            furigana: w.furigana,
            romaji: w.romaji,
            sinoVietnamese: w.sinoVietnamese || "",
            meaning: w.meaning,
            partOfSpeech: w.partOfSpeech || "Từ vựng",
            level: lvlName,
            lessonId: les.id,
            lessonTitle: les.title,
            exampleSentence: w.exampleSentence || "",
            exampleKana: w.exampleKana || "",
            exampleTranslation: w.exampleTranslation || "",
            memoryTip: w.memoryTip || "",
            wordStory: w.wordStory || "",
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
  } = useStudyProgress("jlpt_words", {
    resetConfirmMsg: "Bạn có chắc chắn muốn thiết lập lại toàn bộ tiến trình học từ vựng JLPT không?",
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

  const playWordAudio = (url, text, id) => {
    if (isAudioMuted()) return;
    playMediaAudio(url, text, id, playSpeech, setPlayingId);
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

  const filteredWords = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return allWords.filter((item) => {
      const matchesLevel = activeLevel === "all" || item.level === activeLevel;
      const isLearned = learnedIds.has(item.id);
      const matchesFilterType =
        filterType === "all" ||
        (filterType === "learned" && isLearned) ||
        (filterType === "unlearned" && !isLearned);

      const matchesSearch =
        query === "" ||
        item.word.toLowerCase().includes(query) ||
        item.furigana.toLowerCase().includes(query) ||
        item.romaji.toLowerCase().includes(query) ||
        (item.sinoVietnamese && item.sinoVietnamese.toLowerCase().includes(query)) ||
        item.meaning.toLowerCase().includes(query) ||
        item.exampleSentence.toLowerCase().includes(query) ||
        (item.memoryTip && item.memoryTip.toLowerCase().includes(query));

      return matchesLevel && matchesFilterType && matchesSearch;
    });
  }, [allWords, activeLevel, filterType, searchQuery, learnedIds]);

  const totalPages = Math.ceil(filteredWords.length / ITEMS_PER_PAGE) || 1;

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

  const paginatedWords = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredWords.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredWords, currentPage]);

  if (!isLoaded) return <StudyLoading message="Đang tải từ vựng JLPT N5 - N2..." />;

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

  const renderWordCard = (item) => {
    const isLearned = learnedIds.has(item.id);
    const isPlaying = activePlayingId === item.id;

    return (
      <article
        key={item.id}
        className={`sentence-card ${isLearned ? "learned" : ""} ${isPlaying ? "playing" : ""}`}
      >
        <div className="card-top">
          <span className="card-index">{item.partOfSpeech || "Từ vựng"}</span>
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
            playWordAudio("", item.word, item.id);
            incrementStudyCount(item.id);
          }}
        >
          <div className="word-card-main-row">
            <div className="word-text-col">
              <div className="english-wrapper">
                <div className="word-title-row">
                  <h2 className="english-text english-text--word">{item.word}</h2>
                  {item.furigana && <span className="word-ipa">{item.furigana}</span>}
                  {item.sinoVietnamese && (
                    <span className="word-sino-badge" title="Âm Hán Việt">
                      🏷️ {item.sinoVietnamese}
                    </span>
                  )}
                </div>
                <button type="button" className="play-button" aria-label="Nghe phát âm">
                  <Volume2Icon size={18} className={isPlaying ? "playing-animation" : ""} />
                </button>
              </div>

              {item.romaji && (
                <div className="word-romaji-line" style={{ fontSize: "0.8rem", color: "var(--color-text-muted)", marginTop: "2px", fontStyle: "italic" }}>
                  {item.romaji}
                </div>
              )}

              <p className="vietnamese-text vietnamese-text--word">{item.meaning}</p>
            </div>
          </div>

          {item.exampleSentence && (
            <div
              className="reply-box reply-box-interactive"
              onClick={(e) => {
                e.stopPropagation();
                if (isTextSelected()) return;
                playWordAudio("", item.exampleSentence, `ex-${item.id}`);
                incrementStudyCount(item.id);
              }}
            >
              <span className="reply-label">Ví dụ</span>
              <span className="reply-text">&quot;{item.exampleSentence}&quot;</span>
              {item.exampleKana && (
                <span className="example-pinyin-line" style={{ color: "var(--color-primary)" }}>
                  {item.exampleKana}
                </span>
              )}
              {item.exampleTranslation && (
                <span className="example-trans-line">
                  {item.exampleTranslation}
                </span>
              )}
            </div>
          )}

          {(item.wordStory || item.memoryTip) && (
            <details
              className="word-story-details"
              onClick={(e) => e.stopPropagation()}
            >
              <summary className="word-story-summary">
                <span className="word-story-badge">💡 Mẹo nhớ &amp; Chiết tự Kanji</span>
                <span className="word-story-hint">Xem chi tiết ▾</span>
              </summary>
              <div className="word-story-content">
                {(item.wordStory || item.memoryTip).split("\n").map((line, idx) => {
                  const colonIdx = line.indexOf(":");
                  if (colonIdx !== -1) {
                    const label = line.slice(0, colonIdx);
                    const rest = line.slice(colonIdx + 1);
                    return (
                      <p key={idx} className="word-story-line">
                        <span className="word-story-label">{label}:</span>
                        <span className="word-story-text">{rest}</span>
                      </p>
                    );
                  }
                  return (
                    <p key={idx} className="word-story-line">
                      <span className="word-story-text">{line}</span>
                    </p>
                  );
                })}
              </div>
            </details>
          )}

          <HanziStrokeBox word={item.word} lang="ja" size={136} />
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
        ? allWords.length
        : allWords.filter((w) => w.level === lvl).length;
    return {
      id: lvl,
      label: lvl === "all" ? "Tất cả các cấp" : lvl,
      count,
    };
  });

  return (
    <main className="container">
      <SectionNav />

      <StudyHeroHeader
        eyebrow="JLPT N5 → N2 • Giáo Trình Chuẩn"
        title="Từ Vựng JLPT N5 - N2 Chuẩn Giáo Trình"
        subtitle="Kho từ vựng 1.420 từ chia theo bài học Minna no Nihongo (N5-N4) và Soumatome (N3-N2) với Kanji, Âm Hán Việt, Kana, Ví dụ thực tế & Chiết tự Kanji"
        statLabel="Tiến trình học từ vựng JLPT"
        learnedCount={learnedIds.size}
        totalCount={allWords.length}
        unitLabel="từ"
        onReset={resetProgress}
      />

      <StudyModeStrip
        mode={studyMode}
        onChange={switchStudyMode}
        lessonLabel="Học theo bài (15 từ/bài)"
        ariaLabel="Chế độ học từ vựng JLPT"
      />

      {studyMode === "lesson" ? (
        <LessonMode
          items={filteredWords}
          storageKey="jlpt_words"
          learnedIds={learnedIds}
          renderItem={renderWordCard}
          lessonSize={15}
          enableReviewQuiz
          quizLang="ja-JP"
          onToggleLearned={toggleLearned}
        />
      ) : (
        <>
          <StudyControlPanel
            searchQuery={searchQuery}
            onSearchChange={handleSearchChange}
            searchPlaceholder="Tìm Kanji, Kana, Romaji, Hán Việt hoặc nghĩa..."
            voices={voices}
            selectedVoice={selectedVoice}
            onVoiceChange={setSelectedVoice}
            speechRate={speechRate}
            onRateChange={setSpeechRate}
          />

          <section className="category-tabs" aria-label="Cấp độ JLPT">
            {levelTabs.map((t) => (
              <button
                type="button"
                key={t.id}
                onClick={() => handleLevelChange(t.id)}
                className={`category-pill ${activeLevel === t.id ? "active" : ""}`}
              >
                {t.label} ({t.count})
              </button>
            ))}
          </section>

          <div className="filter-difficulty-row">
            <StudyFilterTabs
              filterType={filterType}
              onFilterChange={handleFilterChange}
              allCount={filteredWords.length}
              unlearnedCount={allWords.filter((w) => !learnedIds.has(w.id)).length}
              learnedCount={learnedIds.size}
              inline
            />
          </div>

          <section className="sentences-list">
            {paginatedWords.length > 0 ? (
              paginatedWords.map(renderWordCard)
            ) : (
              <StudyEmptyState message="Không tìm thấy từ vựng JLPT nào phù hợp với điều kiện tìm kiếm." />
            )}
          </section>

          {paginatedWords.length > 0 && (
            <div className="lesson-review-cta-bar">
              <button
                type="button"
                className="lesson-review-btn"
                onClick={() => setIsBrowseQuizOpen(true)}
              >
                <ZapIcon size={18} />
                <span>Ôn bài này (Trắc nghiệm {paginatedWords.length} từ)</span>
              </button>
            </div>
          )}

          <StudyPagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredWords.length}
            unitLabel="từ"
            pageInput={pageInput}
            setPageInput={setPageInput}
            onChangePage={changePage}
          />

          <LessonReviewModal
            isOpen={isBrowseQuizOpen}
            onClose={() => setIsBrowseQuizOpen(false)}
            lessonNumber={currentPage}
            lessonItems={paginatedWords}
            allItems={allWords}
            lang="ja-JP"
            learnedIds={learnedIds}
            onToggleLearned={toggleLearned}
          />
        </>
      )}

      <StudyFooterTip text="💡 Mẹo: Nhấp vào thẻ từ hoặc câu ví dụ để nghe phát âm tiếng Nhật chuẩn. Chú ý học theo Âm Hán Việt và Mẹo nhớ Kanji để ghi nhớ sâu bền vững." />
    </main>
  );
}

export default function JlptWordsPage() {
  return (
    <Suspense fallback={<StudyLoading message="Đang khởi tạo ứng dụng..." />}>
      <JlptWordsContent />
    </Suspense>
  );
}
