"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { isAudioMuted } from "../lib/uiUtils";

function pickPreferredVoice(filteredVoices, langPrefix, preferUk) {
  if (!filteredVoices || filteredVoices.length === 0) return null;

  if (langPrefix === "zh") {
    return (
      filteredVoices.find(
        (v) =>
          v.name.includes("Google 普通话") ||
          v.name.includes("Tingting") ||
          v.name.includes("Ting-Ting") ||
          v.lang.toLowerCase().includes("zh-cn") ||
          v.name.includes("Chinese")
      ) || filteredVoices[0]
    );
  }

  if (langPrefix === "ja") {
    return (
      filteredVoices.find(
        (v) =>
          v.name.includes("Google 日本語") ||
          v.name.includes("Kyoko") ||
          v.name.includes("O-ren") ||
          v.lang.toLowerCase().includes("ja-jp")
      ) || filteredVoices[0]
    );
  }

  if (preferUk) {
    return (
      filteredVoices.find(
        (v) =>
          v.name.includes("Google UK English Female") ||
          v.name.includes("Google UK English Male") ||
          v.name.includes("Google UK English") ||
          v.name.includes("Google US English") ||
          v.name.includes("Serena") ||
          v.name.includes("Kate") ||
          v.name.includes("Samantha")
      ) || filteredVoices[0]
    );
  }

  return (
    filteredVoices.find(
      (v) =>
        v.name.includes("Google US English") ||
        v.name.includes("Google UK English Female") ||
        v.name.includes("Google UK English Male") ||
        v.name.includes("Samantha") ||
        v.name.includes("Karen")
    ) || filteredVoices[0]
  );
}

export function useSpeechSynthesis({ lang = "en-US", defaultRate = 0.9, preferUk = false } = {}) {
  const [voices, setVoices] = useState([]);
  const [selectedVoice, setSelectedVoice] = useState("");
  const [speechRate, setSpeechRate] = useState(defaultRate);
  const [playingId, setPlayingId] = useState(null);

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
        setPlayingId(null);
        if (window.speechSynthesis) window.speechSynthesis.cancel();
      }
    };
    window.addEventListener("etp-audio-mute-change", handleMuteChange);

    return () => {
      if (typeof window.speechSynthesis.removeEventListener === "function") {
        window.speechSynthesis.removeEventListener("voiceschanged", updateVoices);
      }
      window.removeEventListener("etp-audio-mute-change", handleMuteChange);
    };
  }, [langPrefix, preferUk]);

  const playNativeSpeech = useCallback(
    (text, id, rate, useLocalFallback = false) => {
      if (typeof window === "undefined" || !window.speechSynthesis || !text) return;

      const synth = window.speechSynthesis;
      try {
        if (synth.speaking || synth.pending) {
          synth.cancel();
        }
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
      utterance.rate = rate;
      utterance.volume = 1;

      let chosenVoice = null;
      if (useLocalFallback) {
        chosenVoice =
          currentVoices.find(
            (v) => v.localService && !v.name.includes("Albert") && !v.name.includes("Fred")
          ) ||
          currentVoices.find((v) => v.localService) ||
          null;
      } else if (selectedVoice) {
        chosenVoice = currentVoices.find((v) => v.name === selectedVoice) || null;
      } else if (currentVoices.length > 0) {
        chosenVoice = pickPreferredVoice(currentVoices, langPrefix, preferUk);
      }

      if (chosenVoice) {
        utterance.voice = chosenVoice;
      }

      utteranceRef.current = utterance;
      window.__ETP_ACTIVE_UTTERANCE__ = utterance;

      utterance.onstart = () => setPlayingId(id);
      utterance.onend = () => {
        setPlayingId(null);
        if (utteranceRef.current === utterance) utteranceRef.current = null;
      };
      utterance.onerror = (ev) => {
        if (!useLocalFallback && ev?.error !== "canceled" && ev?.error !== "interrupted") {
          playNativeSpeech(text, id, rate, true);
          return;
        }
        setPlayingId(null);
        if (utteranceRef.current === utterance) utteranceRef.current = null;
      };

      synth.speak(utterance);
    },
    [lang, langPrefix, preferUk, selectedVoice, voices]
  );

  const playSpeech = useCallback(
    (text, id = "active", rateOverride) => {
      if (typeof window === "undefined" || !window.speechSynthesis || !text) return;

      if (isAudioMuted()) {
        try {
          window.speechSynthesis.cancel();
        } catch (e) {}
        setPlayingId(null);
        return;
      }

      const rate = rateOverride || speechRate;
      playNativeSpeech(text, id, rate, false);
    },
    [speechRate, playNativeSpeech]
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
