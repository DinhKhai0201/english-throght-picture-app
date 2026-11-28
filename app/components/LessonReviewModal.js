"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { Volume2Icon, CheckIcon, XIcon, ZapIcon, RotateCcwIcon } from "./Icons";
import { isAudioMuted, playMediaAudio, playAudioFeedback } from "../lib/uiUtils";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function escapeRegExp(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function maskWordInSentence(sentence, word) {
  if (!sentence || !word) return "";
  try {
    const regex = new RegExp(escapeRegExp(word), "gi");
    if (regex.test(sentence)) {
      return sentence.replace(regex, " ______ ");
    }
  } catch (e) {}
  return "";
}

const QUIZ_MODES = [
  { id: "meaning_to_word", label: "Nghĩa ➔ Từ" },
  { id: "mixed", label: "Hỗn hợp (Nhớ lâu)" },
  { id: "audio_to_word", label: "Nghe ➔ Từ" },
];

export default function LessonReviewModal({
  isOpen,
  onClose,
  lessonNumber,
  lessonItems = [],
  allItems = [],
  lang = "en-US",
  learnedIds = new Set(),
  onToggleLearned,
}) {
  const [quizMode, setQuizMode] = useState("meaning_to_word");
  const [queue, setQueue] = useState([]);
  const [masteredIds, setMasteredIds] = useState(new Set());
  const [mistakeIds, setMistakeIds] = useState(new Set());
  const [totalAttempts, setTotalAttempts] = useState(0);
  const [firstTryCorrectIds, setFirstTryCorrectIds] = useState(new Set());
  const [attemptedIds, setAttemptedIds] = useState(new Set());

  const [selectedOptionId, setSelectedOptionId] = useState(null);
  const [isCorrect, setIsCorrect] = useState(null);
  const [showHint, setShowHint] = useState(false);

  const { playingId, playSpeech } = useSpeechSynthesis({ lang, defaultRate: 0.9 });
  const [localPlayingId, setLocalPlayingId] = useState(null);
  const activePlayingId = playingId || localPlayingId;

  const speakWord = useCallback(
    (item, idSuffix = "") => {
      if (!item || isAudioMuted()) return;
      playMediaAudio(
        item.audioUrl || "",
        item.word,
        `quiz-${item.id}${idSuffix}`,
        playSpeech,
        setLocalPlayingId
      );
    },
    [playSpeech]
  );

  const speakExample = useCallback(
    (item) => {
      if (!item || !item.exampleSentence || isAudioMuted()) return;
      playMediaAudio(
        item.exampleAudioUrl || "",
        item.exampleSentence,
        `quiz-ex-${item.id}`,
        playSpeech,
        setLocalPlayingId
      );
    },
    [playSpeech]
  );

  const initQuizSession = useCallback(
    (modeOverride) => {
      const activeMode = modeOverride || quizMode;
      const validItems = lessonItems.filter((it) => it && it.word && it.meaning);
      const shuffled = shuffleArray(validItems).map((item, idx) => {
        let qType = "meaning_to_word";
        if (activeMode === "audio_to_word") {
          qType = "audio_to_word";
        } else if (activeMode === "mixed") {
          const masked = maskWordInSentence(item.exampleSentence, item.word);
          const types = masked
            ? ["meaning_to_word", "audio_to_word", "cloze"]
            : ["meaning_to_word", "audio_to_word"];
          qType = types[idx % types.length];
        }
        return { item, qType };
      });

      setQueue(shuffled);
      setMasteredIds(new Set());
      setMistakeIds(new Set());
      setFirstTryCorrectIds(new Set());
      setAttemptedIds(new Set());
      setTotalAttempts(0);
      setSelectedOptionId(null);
      setIsCorrect(null);
      setShowHint(false);
    },
    [lessonItems, quizMode]
  );

  useEffect(() => {
    if (isOpen) {
      initQuizSession();
    }
  }, [isOpen, lessonNumber]);

  // Lock body scroll when modal is open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const currentEntry = queue.length > 0 ? queue[0] : null;
  const currentItem = currentEntry ? currentEntry.item : null;
  const currentQType = currentEntry ? currentEntry.qType : "meaning_to_word";

  // Auto-play audio when question is audio_to_word
  useEffect(() => {
    if (isOpen && currentItem && currentQType === "audio_to_word" && selectedOptionId === null) {
      const timer = setTimeout(() => {
        speakWord(currentItem, "-prompt");
      }, 220);
      return () => clearTimeout(timer);
    }
  }, [isOpen, currentItem, currentQType, selectedOptionId, speakWord]);

  // Build 4 options (1 correct + 3 distractors)
  const options = useMemo(() => {
    if (!currentItem) return [];
    const pool = allItems.length >= 4 ? allItems : lessonItems;
    const distractorCandidates = pool.filter(
      (it) =>
        it &&
        it.id !== currentItem.id &&
        it.word &&
        it.word.toLowerCase() !== currentItem.word.toLowerCase()
    );

    // Prefer distractors from same lesson first, then from general pool
    const sameLessonDistractors = lessonItems.filter(
      (it) =>
        it &&
        it.id !== currentItem.id &&
        it.word &&
        it.word.toLowerCase() !== currentItem.word.toLowerCase()
    );

    const chosen = [];
    const seenWords = new Set([currentItem.word.toLowerCase()]);

    for (const cand of shuffleArray(sameLessonDistractors)) {
      if (chosen.length >= 3) break;
      const key = cand.word.toLowerCase();
      if (!seenWords.has(key)) {
        seenWords.add(key);
        chosen.push(cand);
      }
    }

    if (chosen.length < 3) {
      for (const cand of shuffleArray(distractorCandidates)) {
        if (chosen.length >= 3) break;
        const key = cand.word.toLowerCase();
        if (!seenWords.has(key)) {
          seenWords.add(key);
          chosen.push(cand);
        }
      }
    }

    return shuffleArray([currentItem, ...chosen]);
  }, [currentItem, lessonItems, allItems]);

  const handleSelectOption = useCallback(
    (option) => {
      if (!currentItem || selectedOptionId !== null) return;

      const correct = option.id === currentItem.id;
      setSelectedOptionId(option.id);
      setIsCorrect(correct);
      setTotalAttempts((prev) => prev + 1);

      const isFirstAttempt = !attemptedIds.has(currentItem.id);
      setAttemptedIds((prev) => {
        const next = new Set(prev);
        next.add(currentItem.id);
        return next;
      });

      if (correct) {
        playAudioFeedback("correct");
        setMasteredIds((prev) => {
          const next = new Set(prev);
          next.add(currentItem.id);
          return next;
        });
        if (isFirstAttempt) {
          setFirstTryCorrectIds((prev) => {
            const next = new Set(prev);
            next.add(currentItem.id);
            return next;
          });
        }
      } else {
        playAudioFeedback("wrong");
        setMistakeIds((prev) => {
          const next = new Set(prev);
          next.add(currentItem.id);
          return next;
        });
      }

      // Speak the correct word to reinforce audio-visual memory
      setTimeout(() => {
        speakWord(currentItem, "-reveal");
      }, 240);
    },
    [currentItem, selectedOptionId, attemptedIds, speakWord]
  );

  const handleNext = useCallback(() => {
    if (!currentEntry || selectedOptionId === null) return;

    setQueue((prev) => {
      const rest = prev.slice(1);
      if (isCorrect) {
        return rest;
      }
      // Error Re-queuing: re-insert wrong item 2-3 positions later for active recall mastery
      const insertAt = Math.min(rest.length, 2);
      const nextEntry = {
        item: currentEntry.item,
        qType: "meaning_to_word", // Force meaning->word recall on retry
      };
      return [...rest.slice(0, insertAt), nextEntry, ...rest.slice(insertAt)];
    });

    setSelectedOptionId(null);
    setIsCorrect(null);
    setShowHint(false);
  }, [currentEntry, selectedOptionId, isCorrect]);

  // Keyboard shortcuts: 1-4 to pick option, Enter/Space to advance, Esc to close
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (selectedOptionId === null && options.length > 0) {
        const num = parseInt(e.key, 10);
        if (num >= 1 && num <= options.length) {
          e.preventDefault();
          handleSelectOption(options[num - 1]);
        }
      } else if (selectedOptionId !== null && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, selectedOptionId, options, handleSelectOption, handleNext, onClose]);

  if (!isOpen) return null;

  const totalUniqueWords = lessonItems.filter((it) => it && it.word && it.meaning).length;
  const masteredCount = masteredIds.size;
  const progressPercent =
    totalUniqueWords > 0 ? Math.round((masteredCount / totalUniqueWords) * 100) : 0;
  const isFinished = queue.length === 0 && totalUniqueWords > 0;

  const getReadingSubtext = (it) => {
    if (!it) return "";
    if (it.furigana) return it.furigana + (it.romaji ? ` (${it.romaji})` : "");
    if (it.pinyin) return it.pinyin;
    if (it.ipa) return it.ipa;
    return "";
  };

  const maskedSentence =
    currentItem && currentQType === "cloze"
      ? maskWordInSentence(currentItem.exampleSentence, currentItem.word)
      : "";

  const mistakeWordsList = lessonItems.filter((it) => mistakeIds.has(it.id));

  return (
    <div
      className="quiz-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Ôn tập trắc nghiệm Bài ${lessonNumber}`}
    >
      <div className="quiz-modal-panel" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="quiz-modal-header">
          <div className="quiz-modal-title-group">
            <span className="quiz-modal-badge">
              <ZapIcon size={14} /> Ôn tập Bài {lessonNumber}
            </span>
            <span className="quiz-modal-counter">
              Đã nhớ: <strong>{masteredCount}</strong>/{totalUniqueWords} từ
            </span>
          </div>

          <button
            type="button"
            className="quiz-modal-close"
            onClick={onClose}
            aria-label="Đóng bài ôn tập"
          >
            <XIcon size={18} />
          </button>
        </div>

        {/* Mode Switcher & Progress Bar */}
        {!isFinished && (
          <div className="quiz-modal-subbar">
            <div className="quiz-mode-pills">
              {QUIZ_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`quiz-mode-pill ${quizMode === m.id ? "active" : ""}`}
                  onClick={() => {
                    setQuizMode(m.id);
                    initQuizSession(m.id);
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="quiz-progress-track">
              <div className="quiz-progress-fill" style={{ width: `${progressPercent}%` }} />
            </div>
          </div>
        )}

        {/* Body */}
        <div className="quiz-modal-body">
          {isFinished ? (
            <div className="quiz-summary-view">
              <div className="quiz-summary-icon">
                <CheckIcon size={36} />
              </div>
              <h3 className="quiz-summary-title">Hoàn thành ôn tập Bài {lessonNumber}!</h3>
              <p className="quiz-summary-desc">
                Bạn đã trả lời đúng toàn bộ {totalUniqueWords} từ vựng trong bài (các từ sai đã được lặp lại để khắc sâu trí nhớ).
              </p>

              <div className="quiz-summary-stats">
                <div className="quiz-stat-box">
                  <span className="quiz-stat-num">{totalUniqueWords}</span>
                  <span className="quiz-stat-label">Tổng số từ</span>
                </div>
                <div className="quiz-stat-box quiz-stat-box--success">
                  <span className="quiz-stat-num">{firstTryCorrectIds.size}</span>
                  <span className="quiz-stat-label">Đúng ngay lần đầu</span>
                </div>
                <div className="quiz-stat-box quiz-stat-box--amber">
                  <span className="quiz-stat-num">
                    {totalUniqueWords > 0
                      ? Math.round((firstTryCorrectIds.size / totalUniqueWords) * 100)
                      : 100}
                    %
                  </span>
                  <span className="quiz-stat-label">Độ chính xác</span>
                </div>
              </div>

              {mistakeWordsList.length > 0 && (
                <div className="quiz-mistakes-box">
                  <div className="quiz-mistakes-title">
                    Từ cần chú ý thêm ({mistakeWordsList.length}):
                  </div>
                  <div className="quiz-mistakes-list">
                    {mistakeWordsList.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        className="quiz-mistake-chip"
                        onClick={() => speakWord(w, "-summary")}
                        title="Bấm để nghe lại"
                      >
                        <strong>{w.word}</strong>
                        {getReadingSubtext(w) && <span>({getReadingSubtext(w)})</span>}
                        <span className="quiz-mistake-meaning">— {w.meaning}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="quiz-summary-actions">
                <button
                  type="button"
                  className="quiz-btn-secondary"
                  onClick={() => initQuizSession()}
                >
                  <RotateCcwIcon size={15} />
                  <span>Ôn lại lần nữa</span>
                </button>
                <button type="button" className="quiz-btn-primary" onClick={onClose}>
                  <CheckIcon size={15} />
                  <span>Xong & Quay lại bài học</span>
                </button>
              </div>
            </div>
          ) : currentItem ? (
            <>
              {/* Prompt Area (TOP: Meaning / Audio / Cloze) */}
              <div className="quiz-prompt-card">
                <div className="quiz-prompt-meta">
                  {currentItem.partOfSpeech && (
                    <span className="quiz-pos-tag">{currentItem.partOfSpeech}</span>
                  )}
                  {(currentItem.level || currentItem.difficulty) && (
                    <span className="quiz-level-tag">
                      {currentItem.level || currentItem.difficulty}
                    </span>
                  )}
                  {currentItem.sinoVietnamese && (
                    <button
                      type="button"
                      className="quiz-hint-btn"
                      onClick={() => setShowHint(!showHint)}
                    >
                      {showHint ? `Hán Việt: ${currentItem.sinoVietnamese}` : "💡 Gợi ý Hán Việt"}
                    </button>
                  )}
                </div>

                {currentQType === "audio_to_word" ? (
                  <div className="quiz-audio-prompt">
                    <button
                      type="button"
                      className={`quiz-big-audio-btn ${
                        activePlayingId === `quiz-${currentItem.id}-prompt` ? "playing" : ""
                      }`}
                      onClick={() => speakWord(currentItem, "-prompt")}
                    >
                      <Volume2Icon size={28} />
                      <span>Bấm để nghe phát âm</span>
                    </button>
                    <p className="quiz-audio-sub">Chọn từ vựng đúng với âm thanh bạn vừa nghe</p>
                  </div>
                ) : currentQType === "cloze" && maskedSentence ? (
                  <div className="quiz-cloze-prompt">
                    <div className="quiz-cloze-label">Điền từ còn thiếu vào câu:</div>
                    <p className="quiz-cloze-sentence">{maskedSentence}</p>
                    {currentItem.exampleTranslation && (
                      <p className="quiz-cloze-trans">{currentItem.exampleTranslation}</p>
                    )}
                    <p className="quiz-cloze-meaning">
                      Nghĩa của từ: <strong>{currentItem.meaning}</strong>
                    </p>
                  </div>
                ) : (
                  <div className="quiz-meaning-prompt">
                    <div className="quiz-prompt-label">Chọn từ đúng với nghĩa sau:</div>
                    <h2 className="quiz-meaning-text">{currentItem.meaning}</h2>
                    {currentItem.synonyms && currentItem.synonyms.length > 0 && (
                      <p className="quiz-synonyms-hint">
                        Đồng nghĩa: {currentItem.synonyms.slice(0, 3).join(", ")}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Options Grid (BOTTOM: 4 Options) */}
              <div className="quiz-options-grid">
                {options.map((opt, idx) => {
                  const isSelected = selectedOptionId === opt.id;
                  const isRightOption = opt.id === currentItem.id;
                  let stateClass = "";
                  if (selectedOptionId !== null) {
                    if (isRightOption) stateClass = "correct";
                    else if (isSelected) stateClass = "wrong";
                    else stateClass = "dimmed";
                  }

                  const reading = getReadingSubtext(opt);

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={selectedOptionId !== null}
                      onClick={() => handleSelectOption(opt)}
                      className={`quiz-option-btn ${stateClass}`}
                    >
                      <span className="quiz-option-key">{idx + 1}</span>
                      <span className="quiz-option-content">
                        <span className="quiz-option-word">{opt.word}</span>
                        {selectedOptionId !== null && reading && (
                          <span className="quiz-option-reading">{reading}</span>
                        )}
                      </span>
                      {selectedOptionId !== null && isRightOption && (
                        <span className="quiz-option-status">
                          <CheckIcon size={16} />
                        </span>
                      )}
                      {selectedOptionId !== null && isSelected && !isRightOption && (
                        <span className="quiz-option-status">
                          <XIcon size={16} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Feedback & Deep Memory Reinforcement */}
              {selectedOptionId !== null && (
                <div className={`quiz-feedback-box ${isCorrect ? "correct" : "wrong"}`}>
                  <div className="quiz-feedback-top">
                    <div className="quiz-feedback-status">
                      {isCorrect ? (
                        <>
                          <CheckIcon size={16} />
                          <span>Chính xác!</span>
                        </>
                      ) : (
                        <>
                          <XIcon size={16} />
                          <span>Chưa đúng — từ này sẽ được hỏi lại để bạn nhớ lâu hơn!</span>
                        </>
                      )}
                    </div>

                    <div className="quiz-feedback-actions">
                      <button
                        type="button"
                        className="quiz-mini-audio-btn"
                        onClick={() => speakWord(currentItem, "-reveal")}
                        title="Nghe lại từ"
                      >
                        <Volume2Icon size={15} />
                        <span>Nghe từ</span>
                      </button>
                      {onToggleLearned && !learnedIds.has(currentItem.id) && isCorrect && (
                        <button
                          type="button"
                          className="quiz-mark-learned-btn"
                          onClick={() => onToggleLearned(currentItem.id)}
                        >
                          <CheckIcon size={14} />
                          <span>Đánh dấu đã thuộc</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="quiz-feedback-detail">
                    <div className="quiz-feedback-word-line">
                      <strong>{currentItem.word}</strong>
                      {getReadingSubtext(currentItem) && (
                        <span className="quiz-feedback-reading">
                          {getReadingSubtext(currentItem)}
                        </span>
                      )}
                      {currentItem.sinoVietnamese && (
                        <span className="word-sino-badge">🏷️ {currentItem.sinoVietnamese}</span>
                      )}
                      <span>— {currentItem.meaning}</span>
                    </div>

                    {currentItem.exampleSentence && (
                      <div
                        className="quiz-feedback-example"
                        onClick={() => speakExample(currentItem)}
                        title="Bấm để nghe câu ví dụ"
                      >
                        <Volume2Icon size={13} />
                        <span>
                          {currentItem.exampleSentence}
                          {currentItem.exampleTranslation && ` (${currentItem.exampleTranslation})`}
                        </span>
                      </div>
                    )}
                  </div>

                  <button type="button" className="quiz-next-btn" onClick={handleNext}>
                    <span>{queue.length <= 1 && isCorrect ? "Xem kết quả" : "Câu tiếp theo (Enter)"}</span>
                  </button>
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
