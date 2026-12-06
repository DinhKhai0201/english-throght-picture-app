"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { isAudioMuted } from "../lib/uiUtils";

function isMacDesktopEnv() {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isMac = /Macintosh|Mac OS X/i.test(ua) && !/iPhone|iPad|iPod/i.test(ua);
  return isMac;
}

function pickPreferredVoice(filteredVoices, langPrefix, preferUk) {
  if (!filteredVoices || filteredVoices.length === 0) return null;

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
    if (typeof window === "undefined") return;

    const updateVoices = () => {
      if (!window.speechSynthesis) return;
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

    if (window.speechSynthesis) {
      updateVoices();
      if (typeof window.speechSynthesis.addEventListener === "function") {
        window.speechSynthesis.addEventListener("voiceschanged", updateVoices);
      } else {
        window.speechSynthesis.onvoiceschanged = updateVoices;
      }
    }

    const handleMuteChange = (e) => {
      if (e.detail?.isMuted) {
        if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
        setPlayingId(null);
        if (window.speechSynthesis) window.speechSynthesis.cancel();
        if (window.__ETP_CURRENT_AUDIO__) {
          try {
            window.__ETP_CURRENT_AUDIO__.pause();
            window.__ETP_CURRENT_AUDIO__.currentTime = 0;
          } catch (err) {}
          window.__ETP_CURRENT_AUDIO__ = null;
        }
      }
    };
    window.addEventListener("etp-audio-mute-change", handleMuteChange);

    return () => {
      if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
      if (window.speechSynthesis && typeof window.speechSynthesis.removeEventListener === "function") {
        window.speechSynthesis.removeEventListener("voiceschanged", updateVoices);
      }
      window.removeEventListener("etp-audio-mute-change", handleMuteChange);
    };
  }, [langPrefix, preferUk]);

  const stopAnyAudio = useCallback(() => {
    if (typeof window === "undefined") return;
    if (window.__ETP_CURRENT_AUDIO__) {
      try {
        window.__ETP_CURRENT_AUDIO__.pause();
        window.__ETP_CURRENT_AUDIO__.currentTime = 0;
      } catch (e) {}
      window.__ETP_CURRENT_AUDIO__ = null;
    }
    if (window.speechSynthesis && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) {
      try {
        window.speechSynthesis.cancel();
      } catch (e) {}
    }
  }, []);

  const playNativeSpeech = useCallback(
    (text, id, rate, onFailFallback) => {
      if (typeof window === "undefined" || !window.speechSynthesis) {
        if (onFailFallback) onFailFallback();
        return;
      }

      const synth = window.speechSynthesis;
      const startNative = () => {
        try {
          if (synth.paused) synth.resume();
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
        if (selectedVoice) {
          chosenVoice = currentVoices.find((v) => v.name === selectedVoice) || null;
        } else if (currentVoices.length > 0) {
          chosenVoice = pickPreferredVoice(currentVoices, langPrefix, preferUk);
        }
        if (chosenVoice) {
          utterance.voice = chosenVoice;
        }

        utteranceRef.current = utterance;
        window.__ETP_ACTIVE_UTTERANCE__ = utterance;

        let started = false;
        const watchdog = setTimeout(() => {
          if (!started && onFailFallback) {
            try {
              synth.cancel();
            } catch (e) {}
            onFailFallback();
          }
        }, 450);

        utterance.onstart = () => {
          started = true;
          clearTimeout(watchdog);
          setPlayingId(id);
        };
        utterance.onend = () => {
          clearTimeout(watchdog);
          setPlayingId(null);
          if (utteranceRef.current === utterance) utteranceRef.current = null;
        };
        utterance.onerror = (ev) => {
          clearTimeout(watchdog);
          if (ev?.error !== "canceled" && ev?.error !== "interrupted" && onFailFallback) {
            onFailFallback();
            return;
          }
          setPlayingId(null);
          if (utteranceRef.current === utterance) utteranceRef.current = null;
        };

        setPlayingId(id);
        synth.speak(utterance);
      };

      if (synth.speaking || synth.pending) {
        try {
          synth.cancel();
        } catch (e) {}
        speakTimerRef.current = setTimeout(startNative, 60);
      } else {
        startNative();
      }
    },
    [lang, langPrefix, preferUk, selectedVoice, voices]
  );

  const playApiMp3 = useCallback(
    (text, id, rate, allowNativeFallback = true) => {
      if (typeof window === "undefined") return;
      const apiLang = preferUk && langPrefix === "en" ? "en-GB" : lang;
      const url = `/api/tts?lang=${encodeURIComponent(apiLang)}&text=${encodeURIComponent(text)}`;
      const audio = new Audio(url);
      audio.playbackRate = Math.min(2, Math.max(0.5, rate || 1));
      window.__ETP_CURRENT_AUDIO__ = audio;
      setPlayingId(id);

      audio.onended = () => {
        setPlayingId(null);
        if (window.__ETP_CURRENT_AUDIO__ === audio) {
          window.__ETP_CURRENT_AUDIO__ = null;
        }
      };

      audio.onerror = () => {
        if (window.__ETP_CURRENT_AUDIO__ === audio) {
          window.__ETP_CURRENT_AUDIO__ = null;
        }
        if (allowNativeFallback) {
          playNativeSpeech(text, id, rate, null);
        } else {
          setPlayingId(null);
        }
      };

      audio.play().catch(() => {
        if (window.__ETP_CURRENT_AUDIO__ === audio) {
          window.__ETP_CURRENT_AUDIO__ = null;
        }
        if (allowNativeFallback) {
          playNativeSpeech(text, id, rate, null);
        } else {
          setPlayingId(null);
        }
      });
    },
    [lang, langPrefix, preferUk, playNativeSpeech]
  );

  const playSpeech = useCallback(
    (text, id = "active", rateOverride) => {
      if (typeof window === "undefined" || !text) return;

      if (speakTimerRef.current) {
        clearTimeout(speakTimerRef.current);
        speakTimerRef.current = null;
      }

      stopAnyAudio();

      if (isAudioMuted()) {
        setPlayingId(null);
        return;
      }

      const rate = rateOverride || speechRate;

      // On macOS Desktop / PWA Desktop, native speechSynthesis is frequently silent
      // in Chromium/Brave sandboxes; use real HTML5 MP3 audio via /api/tts directly
      // (with native speechSynthesis fallback if offline).
      if (isMacDesktopEnv() && text.length <= 300) {
        playApiMp3(text, id, rate, true);
        return;
      }

      // On Mobile or long passages, use native speechSynthesis with /api/tts fallback
      playNativeSpeech(text, id, rate, () => {
        if (text.length <= 300) {
          playApiMp3(text, id, rate, false);
        } else {
          setPlayingId(null);
        }
      });
    },
    [speechRate, stopAnyAudio, playApiMp3, playNativeSpeech]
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
