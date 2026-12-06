import { NextResponse } from "next/server";

const ttsCache = new Map();
const MAX_CACHE_SIZE = 300;

function normalizeLang(lang) {
  const low = (lang || "en").toLowerCase();
  if (low.startsWith("zh")) return "zh-CN";
  if (low.startsWith("ja")) return "ja";
  if (low.startsWith("en-gb")) return "en-GB";
  return "en";
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const text = (searchParams.get("text") || "").trim().slice(0, 300);
  const lang = normalizeLang(searchParams.get("lang"));

  if (!text) {
    return NextResponse.json({ error: "Missing text" }, { status: 400 });
  }

  const cacheKey = `${lang}:${text}`;
  if (ttsCache.has(cacheKey)) {
    const cachedBuffer = ttsCache.get(cacheKey);
    return new NextResponse(cachedBuffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400",
      },
    });
  }

  try {
    const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(
      lang
    )}&q=${encodeURIComponent(text)}`;

    const res = await fetch(ttsUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      },
    });

    if (!res.ok) {
      return NextResponse.json({ error: "TTS upstream error" }, { status: 502 });
    }

    const arrayBuffer = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (ttsCache.size >= MAX_CACHE_SIZE) {
      const firstKey = ttsCache.keys().next().value;
      ttsCache.delete(firstKey);
    }
    ttsCache.set(cacheKey, buffer);

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch (err) {
    return NextResponse.json({ error: "TTS fetch failed" }, { status: 500 });
  }
}
