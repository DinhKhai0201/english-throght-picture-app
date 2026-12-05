"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { isAudioMuted } from "../lib/uiUtils";

function pickPreferredVoice(filteredVoices, langPrefix, preferUk) {
  if (!filteredVoices || filteredVoices.length === 0) return null;

  // On macOS / Brave / Desktop PWA, local system voices (localService === true)
  // are far more reliable than remote "Google ..." voices which can fail silently
  // when blocked by privacy shields or offline PWA mode.
  const localVoices = filteredVoices.filter((v) => v.localService);
  const pool = localVoices.length > 0 ? localVoices : filteredVoices;

  if (langPrefix === "zh") {
    return (
      pool.find(
        (v) =>
          v.name.includes("Ting-Ting") ||
          v.name.includes("Tingting") ||
          v.name.includes("Meijia") ||
          v.name.includes("Sin-ji") ||
          v.lang.toLowerCase().includes("zh-cn") ||
          v.name.includes("Chinese")
      ) ||
      filteredVoices.find((v) => v.name.includes("Google 普通话")) ||
      pool[0]
    );
  }

  if (langPrefix === "ja") {
    return (
      pool.find(
        (v) =>
          v.name.includes("Kyoko") ||
          v.name.includes("Otoya") ||
          v.name.includes("Hattori") ||
          v.name.includes("O-ren") ||
          v.lang.toLowerCase().includes("ja-jp")
      ) ||
      filteredVoices.find((v) => v.name.includes("Google 日本語")) ||
      pool[0]
    );
  }

  if (preferUk) {
    return (
      pool.find(
        (v) =>
          v.name.includes("Daniel") ||
          v.name.includes("Arthur") ||
          v.name.includes("Serena") ||
          v.name.includes("Kate") ||
          v.lang.toLowerCase().includes("en-gb") ||
          v.name.includes("Samantha")
      ) ||
      filteredVoices.find(
        (v) =>
          v.name.includes("Google UK English Male") ||
          v.name.includes("Google UK English")
      ) ||
      pool[0]
    );
  }

  return (
    pool.find(
      (v) =>
        v.name.includes("Samantha") ||
        v.name.includes("Alex") ||
        v.name.includes("Karen") ||
        v.name.includes("Daniel") ||
        v.name.includes("Victoria") ||
        v.lang.toLowerCase().includes("en-us")
    ) ||
    filteredVoices.find((v) => v.name.includes("Google US English")) ||
    pool[0]
  );
}

export function useSpeechSynthesis({ lang = "en-US", defaultRate = 0.9, preferUk = false } = {}) {
  const [voices, setVoices] = useState([]);
  const [selectedVoice, setSelectedVoice] = useState("");
  const [speechRate, setSpeechRate] = useState(defaultRate);
  const [playingId, setPlayingId] = useState(null);

  const speakTimerRef = useRef(null);
  const utteranceRef = useRef(null);

  const langPrefix = lang.slice(0, 2).toLowerCase();

  useEffect(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;

    const updateVoices = () => {
      const available = window.speechSynthesis.getVoices();
      if (!available || available.length === 0) return;

      const filtered = available.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
      setVoices(filtered);
      if (filtered.length > 0) {
        setSelectedVoice((prev) => {
          if (prev && filtered.some((v) => v.name === prev)) return prev;
          const pref = pickPreferredVoice(filtered, langPrefix, preferUk);
          return pref ? pref.name : filtered[0].name;
        });
      }
    };

    updateVoices();
    if (typeof window.speechSynthesis.addEventListener === "function") {
      window.speechSynthesis.addEventListener("voiceschanged", updateVoices);
    } else {
      window.speechSynthesis.onvoiceschanged = updateVoices;
    }

    const handleMuteChange = (e) => {
      if (e.detail?.isMuted) {
        if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
        setPlayingId(null);
        if (window.speechSynthesis) window.speechSynthesis.cancel();
      }
    };
    window.addEventListener("etp-audio-mute-change", handleMuteChange);

    return () => {
      if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
      if (typeof window.speechSynthesis.removeEventListener === "function") {
        window.speechSynthesis.removeEventListener("voiceschanged", updateVoices);
      }
      window.removeEventListener("etp-audio-mute-change", handleMuteChange);
    };
  }, [langPrefix, preferUk]);

  const playSpeech = useCallback(
    (text, id = "active", rateOverride) => {
      if (typeof window === "undefined" || !window.speechSynthesis || !text) return;

      if (speakTimerRef.current) {
        clearTimeout(speakTimerRef.current);
        speakTimerRef.current = null;
      }

      if (isAudioMuted()) {
        try {
          window.speechSynthesis.cancel();
        } catch (e) {}
        setPlayingId(null);
        return;
      }

      const synth = window.speechSynthesis;
      const wasBusy = synth.speaking || synth.pending;

      if (wasBusy) {
        try {
          synth.cancel();
        } catch (e) {}
      }

      const startSpeaking = (useFallbackLocal = false) => {
        try {
          if (synth.paused) {
            synth.resume();
          }
        } catch (e) {}

        const allAvailable = synth.getVoices();
        const currentVoices =
          voices.length > 0
            ? voices
            : allAvailable.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = lang;
        utterance.rate = rateOverride || speechRate;
        utterance.volume = 1;

        let chosenVoice = null;
        if (useFallbackLocal) {
          chosenVoice =
            currentVoices.find((v) => v.localService) ||
            allAvailable.find((v) => v.localService && v.lang.toLowerCase().startsWith(langPrefix)) ||
            null;
        } else if (selectedVoice) {
          chosenVoice = currentVoices.find((v) => v.name === selectedVoice) || null;
        } else if (currentVoices.length > 0) {
          chosenVoice = pickPreferredVoice(currentVoices, langPrefix, preferUk);
        }

        if (chosenVoice) {
          utterance.voice = chosenVoice;
        }

        // Keep strong reference to prevent Chromium GC before onstart/onend fires
        utteranceRef.current = utterance;
        window.__ETP_ACTIVE_UTTERANCE__ = utterance;

        utterance.onstart = () => setPlayingId(id);
        utterance.onend = () => {
          setPlayingId(null);
          if (utteranceRef.current === utterance) utteranceRef.current = null;
        };
        utterance.onerror = (ev) => {
          // If remote voice (e.g. Google TTS in Brave/PWA) failed, retry once with local macOS/system voice
          if (!useFallbackLocal && ev?.error !== "canceled" && ev?.error !== "interrupted") {
            startSpeaking(true);
            return;
          }
          setPlayingId(null);
          if (utteranceRef.current === utterance) utteranceRef.current = null;
        };

        setPlayingId(id);
        synth.speak(utterance);
      };

      // On macOS Chromium / PWA Desktop, calling speak() in the exact same tick
      // after cancel() can silently drop the new utterance.
      if (wasBusy) {
        speakTimerRef.current = setTimeout(() => startSpeaking(false), 60);
      } else {
        startSpeaking(false);
      }
    },
    [lang, langPrefix, preferUk, speechRate, selectedVoice, voices]
  );

  return {
    voices,
    selectedVoice,
    setSelectedVoice,
    speechRate,
    setSpeechRate,
    playingId,
    setPlayingId,
    isPlaying: playingId !== null,
    playSpeech,
  };
}
