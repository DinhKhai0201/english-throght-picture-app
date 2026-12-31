"use client";

import { Suspense } from "react";
import SpeakingStudy from "../components/SpeakingStudy";
import { StudyLoading } from "../components/study/StudyLayoutParts";
import handbook from "../../english-speaking-handbook.json";

const { lessons, studyGuide, appendices } = handbook;
const data = {
  topics: lessons.map(lesson => {
    const title = `${lesson.titleEn} • ${lesson.titleVi}`;
    const vocabulary = [...lesson.vocabulary, ...lesson.usefulPhrases].map(entry => ({
      ...entry,
      word: entry.word || entry.phrase,
      partOfSpeech: entry.word ? "Từ" : "Cụm từ",
      exampleSentence: entry.exampleEn || "",
      topicNumber: lesson.number,
      topicTitle: title,
    }));
    return {
      id: lesson.id,
      lesson, title, vocabulary,
      wordCount: vocabulary.length,
      topicNumber: lesson.number,
      questions: lesson.conversationQuestions.map((q, i) => ({
        part: `Câu ${i + 1}`, question: q.textEn,
      })),
    };
  }),
};

function Guide() {
  const { conversationToolkit: toolkit, reviewPlan } = appendices;
  const prep = toolkit.prepMethod;
  return (
    <section className="sentences-list" style={{ lineHeight: 1.7 }}>
      <article className="sentence-card">
        <h2>Cách học mỗi bài</h2>
        {studyGuide.steps.map(s => <p key={s.order}><b>{s.titleVi}</b> — {s.instructionVi}</p>)}
        <p>{studyGuide.principlesVi}</p>
        <details><summary>Prompt luyện nói với AI</summary>{studyGuide.coachPromptEn}</details>
      </article>
      <article className="sentence-card">
        <h2>{toolkit.titleVi}</h2>
        <strong>{prep.questionEn}</strong>
        {prep.steps.map((s, i) => <p key={i}><b>{s.step}</b> — {s.instructionVi} {s.exampleEn}</p>)}
        {toolkit.connectors.map(c => <p key={c.purposeVi}><b>{c.purposeVi}</b> — {c.expressionsEn.join(" • ")}</p>)}
      </article>
      <article className="sentence-card">
        <h2>{reviewPlan.titleVi}</h2>
        {reviewPlan.weeklySchedule.map(w => <p key={w.week}><b>Tuần {w.week}</b> — {w.goalVi}</p>)}
        {reviewPlan.practiceRounds.map(r => <p key={r.round}>Lượt {r.round} — {r.instructionVi}</p>)}
        <strong>Tự đánh giá (1–5)</strong>
        {reviewPlan.selfAssessment.criteria.map(c => <p key={c.id}>{c.titleEn} — {c.questionVi}</p>)}
      </article>
    </section>
  );
}

export default function HandbookPage() {
  return (
    <Suspense fallback={<StudyLoading message="Đang tải Speaking Handbook..." />}>
      <SpeakingStudy data={data} guide={<Guide />} />
    </Suspense>
  );
}
