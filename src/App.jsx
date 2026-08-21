import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import "./index.css";
import { X } from "lucide-react";
import { useToast } from "./components/ui/useToast";
import { useHotkey } from "./hooks/useHotkey";
import { formatHotkeyListLabel } from "./utils/hotkeys";
import { useWindowDrag } from "./hooks/useWindowDrag";
import { useAudioRecording } from "./hooks/useAudioRecording";
import { useSettingsStore } from "./stores/settingsStore";

// Dash-row waveform: flat white dashes at rest that stretch into bars with voice.
// Bar heights are driven imperatively via barsRef (scrolling amplitude buffer),
// so level updates never re-render React.
const DotWaveform = ({ barsRef, dotCount = 10 }) => {
  return (
    <div className="flex items-center justify-center gap-[2px]" style={{ height: 14 }}>
      {[...Array(dotCount)].map((_, i) => (
        <div
          key={i}
          ref={barsRef ? (el) => (barsRef.current[i] = el) : undefined}
          className="bg-white rounded-full"
          style={{
            width: 2,
            height: 1.5,
            transition: "height 90ms ease-out",
          }}
        />
      ))}
    </div>
  );
};

// Segmented ring spinner shown while a transcription is being processed
const ProcessingSpinner = ({ size = 15, spinning = true }) => {
  return (
    <div
      className="relative"
      style={{
        width: size,
        height: size,
        animation: "bw-spin 0.9s steps(8) infinite",
        animationPlayState: spinning ? "running" : "paused",
      }}
    >
      {[...Array(8)].map((_, i) => (
        <div
          key={i}
          className="absolute left-1/2 top-1/2 rounded-full bg-white"
          style={{
            width: 1.8,
            height: 4.2,
            opacity: 0.25 + (i / 8) * 0.75,
            transform: `translate(-50%, -50%) rotate(${i * 45}deg) translateY(${-size / 2 + 2}px)`,
          }}
        />
      ))}
    </div>
  );
};

// The pill keeps one shape in every state — the listening shape. Nothing
// resizes when dictation starts; only the contents cross-fade in place.
// Sizes and colours are sampled from the reference capture, converted from its
// 2x pixels: 102x30 shell, 18px circles inset 5, 8px to a 38px dash row.
const PILL_WIDTH = 102;
const PILL_HEIGHT = 30;
const PILL_BORDER = 1;
const PILL_BUTTON = 18; // cancel/confirm circles
const PILL_INSET = 5; // shell edge to circle
const PILL_GAP = 8; // circle to waveform
const WAVE_WIDTH = PILL_WIDTH - 2 * (PILL_BORDER + PILL_INSET + PILL_BUTTON + PILL_GAP);
const WAVE_BARS = 10;
const PILL_BG = "#000000";
const PILL_STROKE = "#302f2f";
const CANCEL_BG = "#4c4a43";
const CONFIRM_FG = "#1a1a1a";

const PILL_EASE = "cubic-bezier(0.32, 0.72, 0, 1)";

// One stacked content layer of the pill. Layers share the same centre line, so
// the resting dots stay put while the cancel/confirm controls fade in around them.
const PillLayer = ({ active, children }) => (
  <div
    className="absolute left-1/2 top-1/2 flex items-center justify-center"
    style={{
      width: "max-content",
      opacity: active ? 1 : 0,
      transform: `translate(-50%, -50%) scale(${active ? 1 : 0.94})`,
      pointerEvents: active ? "auto" : "none",
      transition: `opacity 140ms ease-out, transform 220ms ${PILL_EASE}`,
      transitionDelay: active ? "60ms" : "0ms",
    }}
  >
    {children}
  </div>
);

// Tooltip Component
const Tooltip = ({ children, content, emoji, align = "center" }) => {
  const [isVisible, setIsVisible] = useState(false);

  const alignClass =
    align === "right" ? "right-0" : align === "left" ? "left-0" : "left-1/2 -translate-x-1/2";

  const arrowClass =
    align === "right" ? "right-3" : align === "left" ? "left-3" : "left-1/2 -translate-x-1/2";

  return (
    <div className="relative inline-block">
      <div onMouseEnter={() => setIsVisible(true)} onMouseLeave={() => setIsVisible(false)}>
        {children}
      </div>
      {isVisible && (
        <div
          className={`absolute bottom-full ${alignClass} mb-2 px-1.5 py-1 text-[10px] text-popover-foreground bg-popover border border-border rounded-md z-10 shadow-lg transition-opacity duration-150 whitespace-nowrap`}
        >
          {emoji && <span className="mr-1">{emoji}</span>}
          {content}
          <div
            className={`absolute top-full ${arrowClass} w-0 h-0 border-l-2 border-r-2 border-t-2 border-transparent border-t-popover`}
          ></div>
        </div>
      )}
    </div>
  );
};

export default function App() {
  const [isHovered, setIsHovered] = useState(false);
  const [isCommandMenuOpen, setIsCommandMenuOpen] = useState(false);
  const commandMenuRef = useRef(null);
  const buttonRef = useRef(null);
  const { toast, dismiss, toastCount } = useToast();
  const { t } = useTranslation();
  const { hotkey } = useHotkey();
  const { isDragging, handleMouseDown, handleMouseUp } = useWindowDrag();

  const [dragStartPos, setDragStartPos] = useState(null);
  const [hasDragged, setHasDragged] = useState(false);

  // Floating icon auto-hide setting (read from store, synced via IPC)
  const floatingIconAutoHide = useSettingsStore((s) => s.floatingIconAutoHide);
  const panelStartPosition = useSettingsStore((s) => s.panelStartPosition);
  const prevAutoHideRef = useRef(floatingIconAutoHide);

  const setWindowInteractivity = React.useCallback((shouldCapture) => {
    window.electronAPI?.setMainWindowInteractivity?.(shouldCapture);
  }, []);

  useEffect(() => {
    setWindowInteractivity(false);
    return () => setWindowInteractivity(false);
  }, [setWindowInteractivity]);

  useEffect(() => {
    const unsubscribeFallback = window.electronAPI?.onHotkeyFallbackUsed?.((data) => {
      toast({
        title: t("app.toasts.hotkeyChanged.title"),
        description: t("app.toasts.hotkeyChanged.description", {
          original: data.original,
          fallback: data.fallback,
        }),
        duration: 8000,
      });
    });

    const unsubscribeFailed = window.electronAPI?.onHotkeyRegistrationFailed?.((_data) => {
      toast({
        title: t("app.toasts.hotkeyUnavailable.title"),
        description: t("app.toasts.hotkeyUnavailable.description"),
        duration: 10000,
      });
    });

    const showGpuFallbackToast = () => {
      toast({
        title: t("app.toasts.gpuFallback.title"),
        description: t("app.toasts.gpuFallback.description"),
        duration: 10000,
      });
    };
    const unsubscribeCudaFallback =
      window.electronAPI?.onCudaFallbackNotification?.(showGpuFallbackToast);
    const unsubscribeGpuFallback =
      window.electronAPI?.onGpuFallbackNotification?.(showGpuFallbackToast);

    const unsubscribeCorrections = window.electronAPI?.onCorrectionsLearned?.((words) => {
      if (words && words.length > 0) {
        const wordList = words.map((w) => `\u201c${w}\u201d`).join(", ");
        let toastId;
        toastId = toast({
          title: t("app.toasts.addedToDict", { words: wordList }),
          variant: "success",
          duration: 6000,
          action: (
            <button
              onClick={async () => {
                try {
                  const result = await window.electronAPI?.undoLearnedCorrections?.(words);
                  if (result?.success) {
                    dismiss(toastId);
                  }
                } catch {
                  // silently fail — word stays in dictionary
                }
              }}
              className="text-[10px] font-medium px-2.5 py-1 rounded-sm whitespace-nowrap
                text-emerald-100/90 hover:text-white
                bg-emerald-500/15 hover:bg-emerald-500/25
                border border-emerald-400/20 hover:border-emerald-400/35
                transition-all duration-150"
            >
              {t("app.toasts.undo")}
            </button>
          ),
        });
      }
    });

    return () => {
      unsubscribeFallback?.();
      unsubscribeFailed?.();
      unsubscribeCudaFallback?.();
      unsubscribeGpuFallback?.();
      unsubscribeCorrections?.();
    };
  }, [toast, dismiss, t]);

  useEffect(() => {
    if (isCommandMenuOpen || toastCount > 0) {
      setWindowInteractivity(true);
    } else if (!isHovered) {
      setWindowInteractivity(false);
    }
  }, [isCommandMenuOpen, isHovered, toastCount, setWindowInteractivity]);

  useEffect(() => {
    const resizeWindow = () => {
      if (isCommandMenuOpen && toastCount > 0) {
        window.electronAPI?.resizeMainWindow?.("EXPANDED");
      } else if (isCommandMenuOpen) {
        window.electronAPI?.resizeMainWindow?.("WITH_MENU");
      } else if (toastCount > 0) {
        window.electronAPI?.resizeMainWindow?.("WITH_TOAST");
      } else {
        window.electronAPI?.resizeMainWindow?.("BASE");
      }
    };
    resizeWindow();
  }, [isCommandMenuOpen, toastCount]);

  const handleDictationToggle = React.useCallback(() => {
    setIsCommandMenuOpen(false);
    setWindowInteractivity(false);
  }, [setWindowInteractivity]);

  // Scrolling amplitude buffer for the waveform bars (newest sample rightmost).
  const waveBarsRef = useRef([]);
  const waveLevelsRef = useRef(new Array(WAVE_BARS).fill(0));

  const applyWaveHeights = React.useCallback(() => {
    const levels = waveLevelsRef.current;
    for (let i = 0; i < WAVE_BARS; i++) {
      const el = waveBarsRef.current[i];
      if (!el) continue;
      // Noise floor keeps true silence flat; sqrt lifts quiet speech so the
      // bars stay lively at conversational mic levels.
      const effective = Math.max(0, levels[i] - 0.008);
      const h = 1.5 + Math.min(1, Math.sqrt(effective * 9)) * 10.5;
      el.style.height = `${h}px`;
    }
  }, []);

  const handleAudioLevel = React.useCallback(
    (level) => {
      const levels = waveLevelsRef.current;
      levels.shift();
      levels.push(level);
      applyWaveHeights();
    },
    [applyWaveHeights]
  );

  const { isRecording, isProcessing, micCaptureStatus, toggleListening, cancelRecording } =
    useAudioRecording(toast, {
      onToggle: handleDictationToggle,
      onAudioLevel: handleAudioLevel,
    });

  // Flatten the bars whenever a recording ends or begins.
  useEffect(() => {
    waveLevelsRef.current = new Array(WAVE_BARS).fill(0);
    applyWaveHeights();
  }, [isRecording, applyWaveHeights]);

  // Sync auto-hide from main process — setState directly to avoid IPC echo
  useEffect(() => {
    const unsubscribe = window.electronAPI?.onFloatingIconAutoHideChanged?.((enabled) => {
      localStorage.setItem("floatingIconAutoHide", String(enabled));
      useSettingsStore.setState({ floatingIconAutoHide: enabled });
    });
    return () => unsubscribe?.();
  }, []);

  const isRecordingRef = useRef(isRecording);

  useLayoutEffect(() => {
    isRecordingRef.current = isRecording;
  }, [isRecording]);

  useEffect(() => {
    const unsubscribe = window.electronAPI?.onCancelHotkeyPressed?.(() => {
      if (isRecordingRef.current) cancelRecording();
    });
    return () => unsubscribe?.();
  }, [cancelRecording]);

  // Auto-hide the floating icon when idle (setting enabled or dictation cycle completed)
  useEffect(() => {
    let hideTimeout;

    if (floatingIconAutoHide && !isRecording && !isProcessing && toastCount === 0) {
      // Delay briefly so processing can start after recording stops without a flash
      hideTimeout = setTimeout(() => {
        window.electronAPI?.hideWindow?.();
      }, 500);
    } else if (!floatingIconAutoHide && prevAutoHideRef.current) {
      window.electronAPI?.showDictationPanel?.();
    }

    prevAutoHideRef.current = floatingIconAutoHide;
    return () => clearTimeout(hideTimeout);
  }, [isRecording, isProcessing, floatingIconAutoHide, toastCount]);

  // Replay the pop-in whenever the panel becomes visible again (hotkey summon
  // after auto-hide) — remounting the shell restarts the entrance animation.
  const [appearKey, setAppearKey] = useState(0);
  useEffect(() => {
    const handleVisibility = () => {
      if (!document.hidden) setAppearKey((key) => key + 1);
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  const handleClose = () => {
    window.electronAPI.hideWindow();
  };

  useEffect(() => {
    if (!isCommandMenuOpen) {
      return;
    }

    const handleClickOutside = (event) => {
      if (
        commandMenuRef.current &&
        !commandMenuRef.current.contains(event.target) &&
        buttonRef.current &&
        !buttonRef.current.contains(event.target)
      ) {
        setIsCommandMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isCommandMenuOpen]);

  useEffect(() => {
    const handleKeyPress = (e) => {
      if (e.key === "Escape") {
        if (isCommandMenuOpen) {
          setIsCommandMenuOpen(false);
        } else {
          handleClose();
        }
      }
    };

    document.addEventListener("keydown", handleKeyPress);
    return () => document.removeEventListener("keydown", handleKeyPress);
  }, [isCommandMenuOpen]);

  // Determine current mic state
  const getMicState = () => {
    if (isRecording && (micCaptureStatus === "reconnecting" || micCaptureStatus === "unavailable"))
      return "unavailable";
    if (isRecording) return "recording";
    if (isProcessing) return "processing";
    if (isHovered && !isRecording && !isProcessing) return "hover";
    return "idle";
  };

  // Dev-only: force a pill state for browser-based styling (?pillState=recording|processing|unavailable)
  const devForcedState = import.meta.env.DEV
    ? new URLSearchParams(window.location.search).get("pillState")
    : null;
  const micState = devForcedState || getMicState();

  const micTooltip = (() => {
    switch (micState) {
      case "recording":
        return t("app.mic.recording");
      case "unavailable":
        return t("app.mic.waitingForMicrophone");
      case "processing":
        return t("app.mic.processing");
      default:
        return formatHotkeyListLabel(hotkey) || t("app.mic.clickToSpeak");
    }
  })();

  const isExpanded = micState === "recording" || micState === "unavailable";
  const isBusy = micState === "processing";

  // Pop out of whichever edge the pill is anchored to.
  const pillOrigin =
    panelStartPosition === "bottom-left"
      ? "bottom left"
      : panelStartPosition === "center"
        ? "bottom center"
        : "bottom right";

  return (
    <div className="dictation-window">
      {/* Voice button - position determined by panelStartPosition setting */}
      <div
        className={`fixed bottom-1 z-50 ${
          panelStartPosition === "bottom-left"
            ? "left-1"
            : panelStartPosition === "center"
              ? "left-1/2 -translate-x-1/2"
              : "right-1"
        }`}
      >
        <div
          className="relative flex items-center gap-2"
          onMouseEnter={() => {
            setIsHovered(true);
            setWindowInteractivity(true);
          }}
          onMouseLeave={() => {
            setIsHovered(false);
            if (!isCommandMenuOpen) {
              setWindowInteractivity(false);
            }
          }}
        >
          <Tooltip
            content={micTooltip}
            align={
              panelStartPosition === "bottom-left"
                ? "left"
                : panelStartPosition === "center"
                  ? "center"
                  : "right"
            }
          >
            <div
              ref={buttonRef}
              role="button"
              tabIndex={0}
              aria-label={micTooltip}
              onMouseDown={(e) => {
                setIsCommandMenuOpen(false);
                setDragStartPos({ x: e.clientX, y: e.clientY });
                setHasDragged(false);
                handleMouseDown(e);
              }}
              onMouseMove={(e) => {
                if (dragStartPos && !hasDragged) {
                  const distance = Math.sqrt(
                    Math.pow(e.clientX - dragStartPos.x, 2) +
                      Math.pow(e.clientY - dragStartPos.y, 2)
                  );
                  if (distance > 5) {
                    // 5px threshold for drag
                    setHasDragged(true);
                  }
                }
              }}
              onMouseUp={(e) => {
                handleMouseUp(e);
                setDragStartPos(null);
              }}
              onClick={(e) => {
                if (!hasDragged && !isExpanded && !isBusy) {
                  setIsCommandMenuOpen(false);
                  toggleListening();
                }
                e.preventDefault();
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                if (!hasDragged) {
                  setWindowInteractivity(true);
                  setIsCommandMenuOpen((prev) => !prev);
                }
              }}
              onFocus={() => setIsHovered(true)}
              onBlur={() => setIsHovered(false)}
              key={appearKey}
              className="relative overflow-hidden select-none"
              style={{
                backgroundColor: PILL_BG,
                border: `${PILL_BORDER}px solid ${PILL_STROKE}`,
                borderRadius: 999,
                width: PILL_WIDTH,
                height: PILL_HEIGHT,
                transformOrigin: pillOrigin,
                boxShadow: "0 4px 14px rgba(0, 0, 0, 0.35), 0 1px 3px rgba(0, 0, 0, 0.3)",
                cursor: isBusy ? "default" : isDragging ? "grabbing" : "pointer",
                animation: "pill-pop-in 240ms cubic-bezier(0.34, 1.4, 0.64, 1)",
              }}
            >
              <PillLayer active={isExpanded}>
                <div className="flex items-center" style={{ gap: PILL_GAP }}>
                  {/* Cancel — charcoal circle, white X */}
                  <button
                    aria-label={t("app.buttons.cancelRecording")}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      cancelRecording();
                    }}
                    className="flex items-center justify-center rounded-full shrink-0"
                    style={{
                      width: PILL_BUTTON,
                      height: PILL_BUTTON,
                      backgroundColor: CANCEL_BG,
                    }}
                  >
                    <X size={14} strokeWidth={2.4} color="#ffffff" />
                  </button>

                  {/* Live waveform */}
                  <div style={{ width: WAVE_WIDTH }}>
                    {micState === "unavailable" ? (
                      <span className="block text-center text-white text-[12px] font-semibold">
                        !
                      </span>
                    ) : (
                      <DotWaveform barsRef={waveBarsRef} dotCount={WAVE_BARS} />
                    )}
                  </div>

                  {/* Confirm — white circle, dark check */}
                  <button
                    aria-label={t("app.commandMenu.stopListening")}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleListening();
                    }}
                    className="flex items-center justify-center rounded-full shrink-0"
                    style={{
                      width: PILL_BUTTON,
                      height: PILL_BUTTON,
                      backgroundColor: "#ffffff",
                    }}
                  >
                    <svg width="13" height="13" viewBox="0 0 12 12" fill="none">
                      <path
                        d="M2 6.2 L4.8 9 L10 3.4"
                        stroke={CONFIRM_FG}
                        strokeWidth="1.35"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>
              </PillLayer>

              <PillLayer active={isBusy}>
                {/* Spinner hangs off the side so the waveform keeps the same
                    centre it has while listening. */}
                <div className="relative" style={{ width: WAVE_WIDTH }}>
                  <DotWaveform dotCount={WAVE_BARS} />
                  <div
                    className="absolute top-1/2"
                    style={{ right: -23, transform: "translateY(-50%)" }}
                  >
                    <ProcessingSpinner size={12} spinning={isBusy} />
                  </div>
                </div>
              </PillLayer>

              {/* Resting state: the same waveform the listener shows, so starting
                  dictation only fades the cancel/confirm controls in around it. */}
              <PillLayer active={!isExpanded && !isBusy}>
                <div
                  style={{
                    width: WAVE_WIDTH,
                    opacity: micState === "hover" ? 1 : 0.75,
                    transition: "opacity 180ms ease-out",
                  }}
                >
                  <DotWaveform dotCount={WAVE_BARS} />
                </div>
              </PillLayer>
            </div>
          </Tooltip>
          {isCommandMenuOpen && (
            <div
              ref={commandMenuRef}
              className="absolute bottom-full right-0 mb-3 w-48 rounded-lg border border-border bg-popover text-popover-foreground shadow-lg backdrop-blur-sm"
              onMouseEnter={() => {
                setWindowInteractivity(true);
              }}
              onMouseLeave={() => {
                if (!isHovered) {
                  setWindowInteractivity(false);
                }
              }}
            >
              <button
                className="w-full px-3 py-2 text-left text-sm font-medium hover:bg-muted focus:bg-muted focus:outline-none"
                onClick={() => {
                  toggleListening();
                }}
              >
                {isRecording
                  ? t("app.commandMenu.stopListening")
                  : t("app.commandMenu.startListening")}
              </button>
              <div className="h-px bg-border" />
              <button
                className="w-full px-3 py-2 text-left text-sm hover:bg-muted focus:bg-muted focus:outline-none"
                onClick={() => {
                  setIsCommandMenuOpen(false);
                  setWindowInteractivity(false);
                  handleClose();
                }}
              >
                {t("app.commandMenu.hideForNow")}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
