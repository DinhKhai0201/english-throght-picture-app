"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { isAudioMuted } from "../lib/uiUtils";

function isIosDevice() {
  if (typeof navigator === "undefined") return false;
  return /iPhone|iPad|iPod/i.test(navigator.userAgent || "");
}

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
        v.name.includes("Google UK English") ||
        v.name.includes("Natural") ||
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

  const playApiMp3 = useCallback(
    (text, id, rate) => {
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
        setPlayingId(null);
        if (window.__ETP_CURRENT_AUDIO__ === audio) {
          window.__ETP_CURRENT_AUDIO__ = null;
        }
      };

      audio.play().catch(() => {
        setPlayingId(null);
        if (window.__ETP_CURRENT_AUDIO__ === audio) {
          window.__ETP_CURRENT_AUDIO__ = null;
        }
      });
    },
    [lang, langPrefix, preferUk]
  );

  const playNativeSpeech = useCallback(
    (text, id, rate, useLocalFallback = false) => {
      if (typeof window === "undefined" || !window.speechSynthesis) {
        if (text.length <= 300) playApiMp3(text, id, rate);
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
        if (useLocalFallback) {
          chosenVoice =
            currentVoices.find((v) => v.localService && !v.name.includes("Albert") && !v.name.includes("Fred")) ||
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

        let started = false;
        const watchdogMs = isIosDevice() ? 2000 : 800;
        const watchdog = setTimeout(() => {
          if (!started) {
            try {
              synth.cancel();
            } catch (e) {}
            if (!useLocalFallback) {
              playNativeSpeech(text, id, rate, true);
            } else if (text.length <= 300) {
              playApiMp3(text, id, rate);
            } else {
              setPlayingId(null);
            }
          }
        }, watchdogMs);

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
          if (ev?.error !== "canceled" && ev?.error !== "interrupted") {
            if (!useLocalFallback) {
              playNativeSpeech(text, id, rate, true);
              return;
            }
            if (text.length <= 300) {
              playApiMp3(text, id, rate);
              return;
            }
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
        // On iOS Safari/PWA, speak() must stay synchronous inside the user click gesture.
        // On macOS Chromium, a brief 60ms delay prevents cancel() from dropping the next speak().
        if (isIosDevice()) {
          startNative();
        } else {
          speakTimerRef.current = setTimeout(startNative, 60);
        }
      } else {
        startNative();
      }
    },
    [lang, langPrefix, preferUk, selectedVoice, voices, playApiMp3]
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
      playNativeSpeech(text, id, rate, false);
    },
    [speechRate, stopAnyAudio, playNativeSpeech]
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
