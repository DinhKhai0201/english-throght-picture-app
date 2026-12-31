"use client";

import { Suspense } from "react";
import SpeakingStudy from "../components/SpeakingStudy";
import { StudyLoading } from "../components/study/StudyLayoutParts";
import data from "../../ielts_total_speaking.json";

export default function IeltsTotalSpeakingPage() {
  return (
    <Suspense fallback={<StudyLoading message="Đang tải IELTS Total Speaking..." />}>
      <SpeakingStudy data={data} />
    </Suspense>
  );
}
