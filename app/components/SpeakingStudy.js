"use client";

import { useState, useEffect, useMemo } from "react";
import SectionNav from "../components/SectionNav";
import LessonMode from "../components/LessonMode";
import LessonReviewModal from "../components/LessonReviewModal";
import { useSearchParams } from "next/navigation";
import {
  Volume2Icon,
  ListIcon,
  BookOpenIcon,
  AwardIcon,
  ZapIcon,
  MicIcon,
} from "../components/Icons";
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


const ITEMS_PER_PAGE = 30;

export default function SpeakingStudy({ data, guide }) {
  const handbook = Boolean(guide);
  const storageKey = handbook ? "speaking_handbook" : "ielts_total_speaking";
  const name = handbook ? "English Speaking Handbook" : "IELTS Total Speaking";
  const searchParams = useSearchParams();

  const initialTopic = searchParams.get("topic") || "all";
  const initialFilter = searchParams.get("filter") || "all";
  const initialQuery = searchParams.get("q") || "";
  const initialPage = useMemo(() => {
    const p = parseInt(searchParams.get("page") || "1", 10);
    return isNaN(p) || p < 1 ? 1 : p;
  }, [searchParams]);

  const [activeTopic, setActiveTopic] = useState(initialTopic);
  const [filterType, setFilterType] = useState(initialFilter);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [pageInput, setPageInput] = useState(initialPage.toString());
  const [isBrowseQuizOpen, setIsBrowseQuizOpen] = useState(false);

  const topics = data.topics;
  const structures = data.structures || [];

  const allWords = useMemo(() => {
    const list = [];
    topics.forEach((t) => {
      (t.vocabulary || []).forEach((w) => {
        list.push({
          ...w,
          ipa: w.ipa || "",
          meaningVi: w.meaningVi || "",
          meaningEn: w.meaning || "",
          meaning: w.meaningVi || w.meaning || "",
          level: `Topic ${t.topicNumber}: ${t.title}`,
          topicQuestions: t.questions || [],
        });
      });
    });
    return list;
  }, [topics]);

  const {
    learnedIds,
    studyCounts,
    studyMode,
    switchStudyMode,
    isLoaded,
    toggleLearned,
    incrementStudyCount,
    resetProgress,
  } = useStudyProgress(storageKey, {
    validModes: ["browse", "lesson", "questions", "structures"],
    resetConfirmMsg:
      `Bạn có chắc chắn muốn thiết lập lại toàn bộ tiến trình học ${name} không?`,
  });

  const {
    voices,
    selectedVoice,
    setSelectedVoice,
    speechRate,
    setSpeechRate,
    playingId,
    playSpeech,
  } = useSpeechSynthesis({ lang: "en-US", defaultRate: 0.9 });

  const [localPlayingId, setLocalPlayingId] = useState(null);
  const activePlayingId = playingId || localPlayingId;

  const playWordAudio = (text, id) => {
    if (isAudioMuted()) return;
    playMediaAudio("", text, id, playSpeech, setLocalPlayingId);
  };

  const updateUrl = (overrides = {}) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);

    const topic = overrides.topic !== undefined ? overrides.topic : activeTopic;
    const filter = overrides.filter !== undefined ? overrides.filter : filterType;
    const q = overrides.q !== undefined ? overrides.q : searchQuery;
    const page = overrides.page !== undefined ? overrides.page : currentPage;

    if (!topic || topic === "all") url.searchParams.delete("topic");
    else url.searchParams.set("topic", topic);

    if (!filter || filter === "all") url.searchParams.delete("filter");
    else url.searchParams.set("filter", filter);

    if (!q || !q.trim()) url.searchParams.delete("q");
    else url.searchParams.set("q", q.trim());

    if (!page || page <= 1) url.searchParams.delete("page");
    else url.searchParams.set("page", page.toString());

    window.history.replaceState(null, "", url.toString());
  };

  useEffect(() => {
    const t = searchParams.get("topic") || "all";
    const f = searchParams.get("filter") || "all";
    const q = searchParams.get("q") || "";
    const p = parseInt(searchParams.get("page") || "1", 10);
    const validP = isNaN(p) || p < 1 ? 1 : p;

    setActiveTopic(t);
    setFilterType(f);
    setSearchQuery(q);
    setCurrentPage(validP);
    setPageInput(validP.toString());
  }, [searchParams]);

  const handleTopicChange = (topicId) => {
    setActiveTopic(topicId);
    setCurrentPage(1);
    setPageInput("1");
    updateUrl({ topic: topicId, page: 1 });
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
      const matchesTopic =
        activeTopic === "all" || String(item.topicNumber) === String(activeTopic);
      const isLearned = learnedIds.has(item.id);
      const matchesFilterType =
        filterType === "all" ||
        (filterType === "learned" && isLearned) ||
        (filterType === "unlearned" && !isLearned);

      const matchesSearch =
        query === "" ||
        item.word.toLowerCase().includes(query) ||
        (item.ipa && item.ipa.toLowerCase().includes(query)) ||
        item.meaning.toLowerCase().includes(query) ||
        (item.meaningEn && item.meaningEn.toLowerCase().includes(query)) ||
        item.topicTitle.toLowerCase().includes(query) ||
        (item.exampleSentence && item.exampleSentence.toLowerCase().includes(query));

      return matchesTopic && matchesFilterType && matchesSearch;
    });
  }, [allWords, activeTopic, filterType, searchQuery, learnedIds]);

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

  const selectedTopicObj = useMemo(() => {
    if (activeTopic === "all") return null;
    return topics.find((t) => String(t.topicNumber) === String(activeTopic)) || null;
  }, [topics, activeTopic]);

  if (!isLoaded) return <StudyLoading message={`Đang tải ${name}...`} />;

  const renderWordCard = (item) => {
    const isLearned = learnedIds.has(item.id);
    const isPlaying = activePlayingId === item.id;

    return (
      <article
        key={item.id}
        className={`sentence-card ${isLearned ? "learned" : ""} ${isPlaying ? "playing" : ""}`}
      >
        <div className="card-top">
          <span className="card-index">{item.partOfSpeech || "expr"}</span>
          <span className="card-category card-category--truncate">
            Topic {item.topicNumber}: {item.topicTitle}
          </span>
          <span className="difficulty-badge difficulty-intermediate">{handbook ? "A2–B2" : "IELTS"}</span>
        </div>

        <div
          className="card-body"
          onClick={() => {
            if (isTextSelected()) return;
            playWordAudio(item.word, item.id);
            incrementStudyCount(item.id);
          }}
        >
          <div className="english-wrapper">
            <div className="word-title-row">
              <h2 className="english-text english-text--word">{item.word}</h2>
              {item.ipa && <span className="word-ipa">{item.ipa}</span>}
            </div>
            <button type="button" className="play-button" aria-label="Nghe phát âm">
              <Volume2Icon size={18} className={isPlaying ? "playing-animation" : ""} />
            </button>
          </div>

          <p className="vietnamese-text vietnamese-text--word">
            {item.meaningVi || item.meaning}
          </p>
          {item.meaningEn && item.meaningVi && (
            <p
              style={{
                fontSize: "0.84rem",
                color: "var(--color-text-muted)",
                margin: "2px 0 8px",
                lineHeight: 1.45,
              }}
            >
              {item.meaningEn}
            </p>
          )}

          {item.exampleSentence && (
            <div
              className="reply-box reply-box-interactive"
              onClick={(e) => {
                e.stopPropagation();
                if (isTextSelected()) return;
                playWordAudio(item.exampleSentence, `ex-${item.id}`);
                incrementStudyCount(item.id);
              }}
            >
              <span className="reply-text">&quot;{item.exampleSentence}&quot;</span>
              <Volume2Icon size={14} className="reply-audio-icon" />
            </div>
          )}
        </div>

        <StudyCardFooter
          isLearned={isLearned}
          onToggleLearned={() => toggleLearned(item.id)}
          studyCount={studyCounts[item.id] || 0}
        />
      </article>
    );
  };

  const renderTopicQuestionsBox = (topicObj) => {
    if (!topicObj || !topicObj.questions || topicObj.questions.length === 0) return null;
    return (
      <section
        key={`qbox-${topicObj.topicNumber}`}
        className="sentence-card"
        style={{ marginBottom: "14px", padding: "16px 18px" }}
      >
        <div className="card-top" style={{ marginBottom: "10px" }}>
          <span
            className="card-index"
            style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}
          >
            <MicIcon size={13} /> Common Questions
          </span>
          <span className="card-category">
            Topic {topicObj.topicNumber}: {topicObj.title}
          </span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          {topicObj.lesson && (
            <details style={{ lineHeight: 1.7 }}>
              <summary style={{ cursor: "pointer" }}>Ngữ pháp, bài mẫu và hội thoại</summary>
              <p>{topicObj.lesson.grammarFocus.explanation}</p>
              <strong>{topicObj.lesson.sampleAnswer.questionEn}</strong>
              <p>{topicObj.lesson.sampleAnswer.answerEn}</p>
              <button type="button" className="card-index" onClick={() => playWordAudio(topicObj.lesson.sampleAnswer.answerEn, topicObj.lesson.id)}>Nghe bài mẫu</button>
              {topicObj.lesson.dialogue.map(line => (
                <p key={line.id}>
                  <button type="button" aria-label={`Nghe ${line.speaker}`} onClick={() => playWordAudio(line.textEn, line.id)}><Volume2Icon size={15} /></button>
                  <strong> {line.speaker} </strong>{line.textEn}
                </p>
              ))}
              <p>{topicObj.lesson.activePractice.instructionVi}</p>
            </details>
          )}
          {topicObj.questions.map((q, idx) => {
            const qId = `q-${topicObj.topicNumber}-${idx}`;
            const isQPlaying = activePlayingId === qId;
            return (
              <div
                key={idx}
                onClick={() => playWordAudio(q.question, qId)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "10px",
                  padding: "8px 10px",
                  borderRadius: "8px",
                  backgroundColor: isQPlaying ? "var(--color-primary-soft)" : "var(--color-subtle-bg)",
                  cursor: "pointer",
                  fontSize: "0.88rem",
                }}
              >
                <span>
                  <strong style={{ color: "var(--color-primary)", marginRight: "6px" }}>
                    {q.part}:
                  </strong>
                  {q.question}
                </span>
                <Volume2Icon size={15} className={isQPlaying ? "playing-animation" : ""} />
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  const modeTabs = [
    { id: "browse", label: handbook ? "480 từ và cụm từ" : "Duyệt tất cả (800 từ)", icon: <ListIcon size={15} /> },
    { id: "lesson", label: handbook ? "Học theo Topic (30 bài)" : "Học theo Topic (80 bài)", icon: <BookOpenIcon size={15} /> },
    { id: "questions", label: handbook ? "180 câu hỏi" : "Câu hỏi 80 Topics", icon: <MicIcon size={15} /> },
    { id: "structures", label: handbook ? "Hướng dẫn & ôn tập" : "Cấu trúc Part 1–2–3", icon: <AwardIcon size={15} /> },
  ];

  return (
    <main className="container">
      <SectionNav />

      <StudyHeroHeader
        eyebrow={handbook ? "Giao tiếp • A2–B2 • 30 chủ đề" : "IELTS Plus • Britplus Academy • 80 Language Banks"}
        title={handbook ? "English Speaking Handbook" : "IELTS Total Speaking (800 Từ & Cấu Trúc)"}
        subtitle={handbook ? "Luyện nói với 300 từ, 180 cụm từ, hội thoại và câu trả lời mẫu theo từng chủ đề." : "Tổng hợp 80 chủ đề Speaking phổ biến nhất, câu hỏi mẫu Part 1–2–3, cấu trúc trả lời chuẩn band cao và 800 từ vựng/cụm diễn đạt thực chiến."}
        statLabel={handbook ? "Tiến trình học 480 từ và cụm từ" : "Tiến trình học 800 từ"}
        learnedCount={learnedIds.size}
        totalCount={allWords.length}
        unitLabel="từ"
        onReset={resetProgress}
      />

      <StudyModeStrip
        mode={studyMode}
        onChange={switchStudyMode}
        tabs={modeTabs}
        ariaLabel={handbook ? "Chế độ học Handbook" : "Chế độ học IELTS Total Speaking"}
      />

      {studyMode === "structures" ? guide || (
        <section className="sentences-list" style={{ gap: "18px" }}>
          {structures.map((st) => (
            <article key={st.id} className="sentence-card" style={{ padding: "20px" }}>
              <div className="card-top" style={{ marginBottom: "10px" }}>
                <span className="card-index">{st.part}</span>
                <span className="card-category">{st.title}</span>
                <span className="difficulty-badge difficulty-beginner">{st.duration}</span>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div>
                  <h3 style={{ fontSize: "0.92rem", fontWeight: 700, marginBottom: "6px", color: "var(--color-primary)" }}>
                    Định dạng bài thi (Format)
                  </h3>
                  <ul style={{ margin: 0, paddingLeft: "18px", display: "flex", flexDirection: "column", gap: "4px", fontSize: "0.9rem", color: "var(--color-text-main)" }}>
                    {(st.format || []).map((f, idx) => (
                      <li key={idx}>{f}</li>
                    ))}
                  </ul>
                </div>

                {st.structureSteps && st.structureSteps.length > 0 && (
                  <div>
                    <h3 style={{ fontSize: "0.92rem", fontWeight: 700, marginBottom: "8px", color: "var(--color-primary)" }}>
                      Cấu trúc trả lời chuẩn (Structure)
                    </h3>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "10px" }}>
                      {st.structureSteps.map((step, idx) => (
                        <div
                          key={idx}
                          style={{
                            padding: "10px 12px",
                            borderRadius: "10px",
                            backgroundColor: "var(--color-subtle-bg)",
                            border: "1px solid var(--color-border)",
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                            <strong style={{ fontSize: "0.86rem", color: "var(--color-text-main)" }}>
                              {idx + 1}. {step.step}
                            </strong>
                            <span style={{ fontSize: "0.74rem", fontWeight: 700, color: "var(--color-primary)" }}>
                              {step.timing}
                            </span>
                          </div>
                          <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--color-text-muted)", lineHeight: 1.45 }}>
                            {step.phrase}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {st.tips && st.tips.length > 0 && (
                  <div
                    style={{
                      padding: "10px 14px",
                      borderRadius: "10px",
                      backgroundColor: "rgba(245, 158, 11, 0.08)",
                      border: "1px solid rgba(245, 158, 11, 0.28)",
                    }}
                  >
                    <strong style={{ fontSize: "0.84rem", color: "#d97706", display: "block", marginBottom: "4px" }}>
                      💡 Mẹo ghi điểm (Tips &amp; Tricks)
                    </strong>
                    <ul style={{ margin: 0, paddingLeft: "18px", display: "flex", flexDirection: "column", gap: "3px", fontSize: "0.85rem", color: "var(--color-text-main)" }}>
                      {st.tips.map((tip, idx) => (
                        <li key={idx}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </article>
          ))}
        </section>
      ) : studyMode === "questions" ? (
        <>
          <StudyControlPanel
            searchQuery={searchQuery}
            onSearchChange={handleSearchChange}
            searchPlaceholder={handbook ? "Tìm chủ đề hoặc câu hỏi..." : "Tìm chủ đề hoặc câu hỏi Part 1, 2, 3..."}
            voices={voices}
            selectedVoice={selectedVoice}
            onVoiceChange={setSelectedVoice}
            speechRate={speechRate}
            onRateChange={setSpeechRate}
          />
          <section className="sentences-list">
            {topics
              .filter((t) => {
                const q = searchQuery.trim().toLowerCase();
                if (!q) return true;
                return (
                  t.title.toLowerCase().includes(q) ||
                  `topic ${t.topicNumber}`.includes(q) ||
                  (t.questions || []).some((item) => item.question.toLowerCase().includes(q))
                );
              })
              .map((t) => renderTopicQuestionsBox(t))}
          </section>
        </>
      ) : studyMode === "lesson" ? (
        <LessonMode
          items={allWords}
          storageKey={storageKey}
          learnedIds={learnedIds}
          renderItem={renderWordCard}
          renderLessonHeaderExtra={(lessonNum) => {
            const topicObj = topics.find((t) => t.topicNumber === lessonNum);
            return renderTopicQuestionsBox(topicObj);
          }}
          lessonSize={handbook ? 16 : 10}
          enableReviewQuiz
          quizLang="en-US"
          onToggleLearned={toggleLearned}
        />
      ) : (
        <>
          <StudyControlPanel
            searchQuery={searchQuery}
            onSearchChange={handleSearchChange}
            searchPlaceholder="Tìm từ vựng, chủ đề (Animals, AI...), nghĩa hoặc ví dụ..."
            extraControls={
              <div className="control-group">
                <label htmlFor="topic-select">Chủ đề ({topics.length} Topics)</label>
                <select
                  id="topic-select"
                  value={activeTopic}
                  onChange={(e) => handleTopicChange(e.target.value)}
                >
                  <option value="all">Tất cả {topics.length} chủ đề ({allWords.length} từ)</option>
                  {topics.map((t) => (
                    <option key={t.id} value={String(t.topicNumber)}>
                      Topic {t.topicNumber}: {t.title} ({t.wordCount})
                    </option>
                  ))}
                </select>
              </div>
            }
            voices={voices}
            selectedVoice={selectedVoice}
            onVoiceChange={setSelectedVoice}
            speechRate={speechRate}
            onRateChange={setSpeechRate}
          />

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

          {selectedTopicObj && renderTopicQuestionsBox(selectedTopicObj)}

          <section className="sentences-list">
            {paginatedWords.length > 0 ? (
              paginatedWords.map(renderWordCard)
            ) : (
              <StudyEmptyState message="Không tìm thấy từ vựng nào phù hợp." />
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
            lang="en-US"
            learnedIds={learnedIds}
            onToggleLearned={toggleLearned}
          />
        </>
      )}

      <StudyFooterTip text={handbook ? "Mỗi bài gồm 10 từ và 6 cụm từ. Nghe hội thoại rồi tự trả lời câu hỏi trong 60–90 giây." : "💡 Mẹo: Học theo từng Topic (10 từ/bài), luyện nói theo cấu trúc Part 1-2-3 và bấm 'Ôn bài này' để ghi nhớ chủ động."} />
    </main>
  );
}
