"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Lightbulb, Sparkles, Volume2 } from "lucide-react";

import { cn } from "@/lib/utils";

const HEADLIGHTS_ON_EVENT = "instacar:login-input-focus";

/**
 * Triggers the garage stage headlights when a login input receives focus.
 * Uses a lightweight window event so Server Component Suspense boundaries stay intact.
 */
export function triggerGarageHeadlights() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(HEADLIGHTS_ON_EVENT));
}

export type FleetModelId = "wigo" | "vios" | "xpander" | "urvan";

interface FleetModel {
  id: FleetModelId;
  name: string;
  category: string;
  seats: string;
  transmission: string;
  badge: string;
}

const FLEET_MODELS: FleetModel[] = [
  {
    id: "wigo",
    name: "Toyota Wigo",
    category: "City Hatch",
    seats: "5 Seats",
    transmission: "AT",
    badge: "City Agile",
  },
  {
    id: "vios",
    name: "Toyota Vios",
    category: "Executive Sedan",
    seats: "5 Seats",
    transmission: "AT",
    badge: "Most Booked",
  },
  {
    id: "xpander",
    name: "Mitsubishi Xpander",
    category: "7-Seater MPV",
    seats: "7 Seats",
    transmission: "AT",
    badge: "Family Pick",
  },
  {
    id: "urvan",
    name: "Nissan Urvan",
    category: "Group Van",
    seats: "15 Seats",
    transmission: "MT",
    badge: "Tour Ready",
  },
];

function subscribeReducedMotion(callback: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getReducedMotionSnapshot() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

function StageWheel({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g transform={`translate(${cx}, ${cy})`}>
      <circle cx="0" cy="0" r="12.5" fill="#0f1116" stroke="#272c36" strokeWidth="1.8" />
      <circle cx="0" cy="0" r="8.8" fill="#181c24" />
      <path d="M -5 -5 A 7 7 0 0 1 -1.5 -7" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" />
      <g className="animate-car-wheel motion-reduce:animate-none [animation-duration:1.35s]">
        <circle cx="0" cy="0" r="8.2" fill="#14171f" stroke="#475569" strokeWidth="0.9" />
        <g stroke="#e2e8f0" strokeWidth="1.2" strokeLinecap="round">
          <line x1="0" y1="0" x2="0" y2="-6.8" />
          <line x1="0" y1="0" x2="6.5" y2="-2.1" />
          <line x1="0" y1="0" x2="4" y2="5.5" />
          <line x1="0" y1="0" x2="-4" y2="5.5" />
          <line x1="0" y1="0" x2="-6.5" y2="-2.1" />
        </g>
        <circle cx="0" cy="0" r="2.3" fill="#0f172a" stroke="#cbd5e1" strokeWidth="0.8" />
        <circle cx="0" cy="0" r="1" fill="#FACC15" />
      </g>
    </g>
  );
}

function HazardLamp({
  cx,
  cy,
  lit,
}: {
  cx: number;
  cy: number;
  lit: boolean;
}) {
  return (
    <g>
      {lit ? (
        <circle cx={cx} cy={cy} r="7.5" fill="#FACC15" opacity="0.38" />
      ) : null}
      <circle
        cx={cx}
        cy={cy}
        r="2.6"
        fill={lit ? "#FACC15" : "#78350f"}
        stroke={lit ? "#FEF08A" : "#451a03"}
        strokeWidth="0.7"
      />
    </g>
  );
}

function FleetCarSvg({
  modelId,
  headlightsOn,
  hazardLit,
}: {
  modelId: FleetModelId;
  headlightsOn: boolean;
  hazardLit: boolean;
}) {
  return (
    <svg
      viewBox="0 0 240 82"
      className="w-full max-w-[260px] sm:max-w-[300px] md:max-w-[330px] h-auto drop-shadow-[0_14px_22px_rgba(0,0,0,0.75)]"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="garage-body-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#3f4656" />
          <stop offset="45%" stopColor="#252a35" />
          <stop offset="100%" stopColor="#14171e" />
        </linearGradient>
        <linearGradient id="garage-glass-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#273244" />
          <stop offset="100%" stopColor="#0c1018" />
        </linearGradient>
        <linearGradient id="garage-roof-gleam" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="transparent" />
          <stop offset="45%" stopColor="rgba(248,250,252,0.5)" />
          <stop offset="75%" stopColor="rgba(250,204,21,0.5)" />
          <stop offset="100%" stopColor="transparent" />
        </linearGradient>
        <linearGradient id="garage-headlight-cone" x1="0%" y1="50%" x2="100%" y2="50%">
          <stop offset="0%" stopColor="rgba(254, 249, 195, 0.72)" />
          <stop offset="38%" stopColor="rgba(250, 204, 21, 0.32)" />
          <stop offset="100%" stopColor="rgba(250, 204, 21, 0)" />
        </linearGradient>
      </defs>

      {/* Ground contact shadow */}
      <ellipse cx="116" cy="73" rx="74" ry="3.2" fill="#000000" opacity="0.72" />

      {modelId === "wigo" && (
        <g>
          {headlightsOn ? (
            <polygon
              points="184,45 239,28 239,66 184,51"
              fill="url(#garage-headlight-cone)"
            />
          ) : null}
          {/* Compact Hatchback Body */}
          <path
            d="M 40 60 L 38 45 C 38 36, 44 24, 54 22 L 116 21 C 128 21, 142 30, 152 38 L 180 42 C 186 43, 189 48, 188 54 L 184 60 L 166 60 C 166 45, 136 45, 136 60 L 82 60 C 82 45, 52 45, 52 60 Z"
            fill="url(#garage-body-grad)"
            stroke="#525b6e"
            strokeWidth="1.1"
          />
          <path
            d="M 54 22 L 116 21 C 128 21, 142 30, 152 38"
            stroke="url(#garage-roof-gleam)"
            strokeWidth="1.4"
          />
          <path
            d="M 52 36 C 54 28, 59 25, 66 25 L 114 25 C 123 25, 135 31, 143 37 Z"
            fill="url(#garage-glass-grad)"
            stroke="#334155"
            strokeWidth="0.9"
          />
          <line x1="94" y1="25" x2="94" y2="37" stroke="#181c24" strokeWidth="2.5" />
          <line x1="94" y1="37" x2="94" y2="58" stroke="#181c24" strokeWidth="1" />
          {/* Headlight & Taillight */}
          <path
            d="M 176 44 L 187 46 C 186 50, 182 52, 176 50 Z"
            fill={headlightsOn ? "#FEF9C3" : "#cbd5e1"}
          />
          <path d="M 173 43 L 187 46" stroke="#FACC15" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M 38 42 L 47 42" stroke="#ef4444" strokeWidth="2.4" strokeLinecap="round" />
          <HazardLamp cx={175} cy={52} lit={hazardLit} />
          <HazardLamp cx={43} cy={46} lit={hazardLit} />
          <StageWheel cx={67} cy={60} />
          <StageWheel cx={151} cy={60} />
        </g>
      )}

      {modelId === "vios" && (
        <g>
          {headlightsOn ? (
            <polygon
              points="194,45 240,28 240,66 194,51"
              fill="url(#garage-headlight-cone)"
            />
          ) : null}
          {/* Executive Sedan Body */}
          <path
            d="M 26 60 L 26 46 C 26 41, 31 38, 39 38 L 54 38 C 66 37, 78 23, 92 20 L 134 20 C 145 20, 157 30, 164 37 L 191 42 C 197 44, 200 48, 199 53 L 194 58 L 176 60 C 176 45, 146 45, 146 60 L 76 60 C 76 45, 46 45, 46 60 Z"
            fill="url(#garage-body-grad)"
            stroke="#525b6e"
            strokeWidth="1.1"
          />
          <path
            d="M 54 38 C 66 37, 78 23, 92 20 L 134 20 C 145 20, 157 30, 164 37"
            stroke="url(#garage-roof-gleam)"
            strokeWidth="1.4"
          />
          <path
            d="M 60 36 C 68 35, 80 24, 91 22 L 132 22 C 141 22, 151 30, 158 36 Z"
            fill="url(#garage-glass-grad)"
            stroke="#334155"
            strokeWidth="0.9"
          />
          <line x1="110" y1="22" x2="110" y2="36" stroke="#181c24" strokeWidth="2.6" />
          <line x1="110" y1="36" x2="110" y2="58" stroke="#181c24" strokeWidth="1" />
          {/* Headlight & Taillight */}
          <path
            d="M 186 43 L 198 46 C 197 50, 193 52, 186 49 Z"
            fill={headlightsOn ? "#FEF9C3" : "#cbd5e1"}
          />
          <path d="M 183 43 L 198 46" stroke="#FACC15" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M 27 42 L 38 42" stroke="#ef4444" strokeWidth="2.4" strokeLinecap="round" />
          <HazardLamp cx={185} cy={51} lit={hazardLit} />
          <HazardLamp cx={32} cy={46} lit={hazardLit} />
          <StageWheel cx={61} cy={60} />
          <StageWheel cx={161} cy={60} />
        </g>
      )}

      {modelId === "xpander" && (
        <g>
          {headlightsOn ? (
            <polygon
              points="195,40 240,24 240,65 195,49"
              fill="url(#garage-headlight-cone)"
            />
          ) : null}
          {/* Roof Rails */}
          <line x1="48" y1="12" x2="142" y2="12" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />
          <line x1="56" y1="12" x2="56" y2="16" stroke="#64748b" strokeWidth="1.5" />
          <line x1="98" y1="12" x2="98" y2="16" stroke="#64748b" strokeWidth="1.5" />
          <line x1="136" y1="12" x2="136" y2="16" stroke="#64748b" strokeWidth="1.5" />
          {/* 7-Seater MPV Muscular Body */}
          <path
            d="M 28 58 L 28 34 C 28 24, 34 16, 46 16 L 138 16 C 149 16, 160 27, 168 35 L 193 39 C 198 40, 200 44, 199 52 L 195 58 L 176 58 C 176 43, 146 43, 146 58 L 76 58 C 76 43, 46 43, 46 58 Z"
            fill="url(#garage-body-grad)"
            stroke="#525b6e"
            strokeWidth="1.1"
          />
          <path
            d="M 46 16 L 138 16 C 149 16, 160 27, 168 35"
            stroke="url(#garage-roof-gleam)"
            strokeWidth="1.4"
          />
          {/* 3-Row MPV Glasshouse */}
          <path
            d="M 42 33 L 45 20 L 136 20 L 160 33 Z"
            fill="url(#garage-glass-grad)"
            stroke="#334155"
            strokeWidth="0.9"
          />
          <line x1="78" y1="20" x2="78" y2="33" stroke="#181c24" strokeWidth="2.2" />
          <line x1="114" y1="20" x2="114" y2="33" stroke="#181c24" strokeWidth="2.6" />
          <line x1="114" y1="33" x2="114" y2="56" stroke="#181c24" strokeWidth="1" />
          {/* Dynamic Shield Headlight & Taillight */}
          <path
            d="M 186 40 L 198 42 C 197 46, 193 48, 186 46 Z"
            fill={headlightsOn ? "#FEF9C3" : "#cbd5e1"}
          />
          <path d="M 183 39 L 198 42" stroke="#FACC15" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M 29 35 L 36 42" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" />
          <HazardLamp cx={185} cy={49} lit={hazardLit} />
          <HazardLamp cx={32} cy={44} lit={hazardLit} />
          <StageWheel cx={61} cy={60} />
          <StageWheel cx={161} cy={60} />
        </g>
      )}

      {modelId === "urvan" && (
        <g>
          {headlightsOn ? (
            <polygon
              points="201,42 240,26 240,66 201,51"
              fill="url(#garage-headlight-cone)"
            />
          ) : null}
          {/* High-Roof Group Van Body */}
          <path
            d="M 24 59 L 24 22 C 24 14, 30 11, 40 11 L 166 11 C 176 11, 184 18, 190 29 L 201 38 C 204 41, 205 46, 204 54 L 200 59 L 178 59 C 178 44, 148 44, 148 59 L 72 59 C 72 44, 42 44, 42 59 Z"
            fill="url(#garage-body-grad)"
            stroke="#525b6e"
            strokeWidth="1.1"
          />
          <path
            d="M 40 11 L 166 11 C 176 11, 184 18, 190 29"
            stroke="url(#garage-roof-gleam)"
            strokeWidth="1.4"
          />
          {/* Long Multi-Window Row */}
          <path
            d="M 34 31 L 34 16 L 164 16 L 185 31 Z"
            fill="url(#garage-glass-grad)"
            stroke="#334155"
            strokeWidth="0.9"
          />
          <line x1="72" y1="16" x2="72" y2="31" stroke="#181c24" strokeWidth="2.4" />
          <line x1="112" y1="16" x2="112" y2="31" stroke="#181c24" strokeWidth="2.4" />
          <line x1="148" y1="16" x2="148" y2="31" stroke="#181c24" strokeWidth="2.6" />
          <line x1="148" y1="31" x2="148" y2="57" stroke="#181c24" strokeWidth="1" />
          <line x1="76" y1="39" x2="142" y2="39" stroke="#475569" strokeWidth="0.9" />
          {/* Headlight & Taillight */}
          <path
            d="M 193 41 L 203 43 C 203 47, 199 49, 193 47 Z"
            fill={headlightsOn ? "#FEF9C3" : "#cbd5e1"}
          />
          <path d="M 190 40 L 203 43" stroke="#FACC15" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M 25 35 L 25 48" stroke="#ef4444" strokeWidth="2.6" strokeLinecap="round" />
          <HazardLamp cx={193} cy={50} lit={hazardLit} />
          <HazardLamp cx={28} cy={50} lit={hazardLit} />
          <StageWheel cx={57} cy={60} />
          <StageWheel cx={163} cy={60} />
        </g>
      )}
    </svg>
  );
}

export function LoginGarageStage() {
  const [selectedId, setSelectedId] = useState<FleetModelId>("vios");
  const [headlightsOn, setHeadlightsOn] = useState(false);
  const [hazardActive, setHazardActive] = useState(false);
  const [hazardLit, setHazardLit] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );

  const audioCtxRef = useRef<AudioContext | null>(null);
  const hazardTimersRef = useRef<number[]>([]);

  const clearHazardTimers = useCallback(() => {
    for (const id of hazardTimersRef.current) {
      window.clearTimeout(id);
    }
    hazardTimersRef.current = [];
  }, []);

  useEffect(() => {
    const handleInputFocus = () => {
      setHeadlightsOn(true);
    };

    window.addEventListener(HEADLIGHTS_ON_EVENT, handleInputFocus);
    return () => {
      window.removeEventListener(HEADLIGHTS_ON_EVENT, handleInputFocus);
    };
  }, []);

  useEffect(() => {
    return () => {
      clearHazardTimers();
      try {
        if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
          void audioCtxRef.current.close();
        }
      } catch {
        // Ignore audio cleanup errors
      }
    };
  }, [clearHazardTimers]);

  const playGentleHorn = useCallback(() => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") {
        void ctx.resume();
      }

      const now = ctx.currentTime;
      const playTone = (startTime: number, duration: number) => {
        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(0.0001, startTime);
        masterGain.gain.exponentialRampToValueAtTime(0.045, startTime + 0.015);
        masterGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
        masterGain.connect(ctx.destination);

        const oscA = ctx.createOscillator();
        const oscB = ctx.createOscillator();
        oscA.type = "triangle";
        oscB.type = "sine";
        oscA.frequency.setValueAtTime(392, startTime);
        oscB.frequency.setValueAtTime(493.88, startTime);
        oscA.connect(masterGain);
        oscB.connect(masterGain);
        oscA.start(startTime);
        oscB.start(startTime);
        oscA.stop(startTime + duration + 0.01);
        oscB.stop(startTime + duration + 0.01);
      };

      playTone(now, 0.11);
      playTone(now + 0.15, 0.17);
    } catch {
      // Gracefully ignore browsers blocking Web Audio
    }
  }, []);

  const handleHornAndHazards = () => {
    playGentleHorn();
    clearHazardTimers();
    setHazardActive(true);
    setHazardLit(true);

    const pattern: Array<[number, boolean]> = [
      [250, false],
      [500, true],
      [750, false],
      [1000, true],
      [1250, false],
      [1500, false],
    ];

    for (const [delay, lit] of pattern) {
      const timerId = window.setTimeout(() => {
        setHazardLit(lit);
        if (delay >= 1500) {
          setHazardActive(false);
        }
      }, delay);
      hazardTimersRef.current.push(timerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || e.pointerType === "touch") return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const normX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const normY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    setTilt({
      rx: Number((-normY * 4.5).toFixed(2)),
      ry: Number((normX * 5.5).toFixed(2)),
    });
  };

  const handlePointerLeave = () => {
    if (tilt.rx !== 0 || tilt.ry !== 0) {
      setTilt({ rx: 0, ry: 0 });
    }
  };

  const activeModel = FLEET_MODELS.find((m) => m.id === selectedId) ?? FLEET_MODELS[1];

  return (
    <section
      aria-label="InstaCar Interactive Fleet Garage"
      className="w-full"
    >
      <div className="[perspective:1000px]">
        <div
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          onPointerCancel={handlePointerLeave}
          style={
            prefersReducedMotion
              ? undefined
              : {
                  transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                }
          }
          className={cn(
            "relative overflow-hidden rounded-2xl border bg-[#111318]/95 shadow-[0_20px_50px_rgba(0,0,0,0.65)] transition-transform duration-200 ease-out will-change-transform",
            headlightsOn ? "border-[#FACC15]/45" : "border-white/12",
          )}
        >
          {/* Top Garage Telemetry Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0c0e13]/90 px-3.5 py-2 sm:px-4 sm:py-2.5">
            <div className="inline-flex items-center gap-2">
              <span
                aria-hidden="true"
                className={cn(
                  "size-2 rounded-full transition-colors",
                  headlightsOn
                    ? "bg-[#FACC15] shadow-[0_0_8px_#FACC15]"
                    : "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.7)]",
                )}
              />
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#FACC15]">
                Fleet Garage
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-white/5 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                <Sparkles className="size-3 text-[#FACC15]" aria-hidden="true" />
                {activeModel.badge}
              </span>
            </div>

            <div className="text-[11px] font-semibold text-slate-200">
              <span>{activeModel.name}</span>
              <span className="text-slate-400">
                {" "}
                • {activeModel.seats} • {activeModel.transmission}
              </span>
            </div>
          </div>

          {/* Dark-Asphalt Garage Stage & Mini-Road */}
          <div className="relative flex flex-col justify-end overflow-hidden bg-gradient-to-b from-[#0b0d12] via-[#131722] to-[#090b0f] pt-3 sm:pt-4 md:pt-6">
            {/* Overhead Garage Bay Glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-[radial-gradient(ellipse_at_50%_0%,rgba(250,204,21,0.16),transparent_70%)]"
            />

            {/* Subtle Asphalt Floor Headlight Pool */}
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute right-0 bottom-5 h-16 w-40 sm:w-52 bg-[radial-gradient(ellipse_at_25%_55%,rgba(254,240,138,0.28),rgba(250,204,21,0.1)_45%,transparent_75%)] transition-opacity duration-300",
                headlightsOn ? "opacity-100" : "opacity-0",
              )}
            />

            {/* Vehicle Stage */}
            <div className="relative z-10 flex items-center justify-center px-3 pb-1 sm:px-6">
              <div className="animate-car-chassis motion-reduce:animate-none [animation-duration:0.42s]">
                <FleetCarSvg
                  modelId={selectedId}
                  headlightsOn={headlightsOn}
                  hazardLit={hazardLit}
                />
              </div>
            </div>

            {/* Animated Asphalt Mini-Road */}
            <div
              aria-hidden="true"
              className="relative z-10 w-full overflow-hidden border-t border-white/10 bg-[#080a0e] py-1.5 sm:py-2"
            >
              <div className="w-[200%] flex items-center gap-4 animate-car-road motion-reduce:animate-none [animation-duration:2.2s]">
                {Array.from({ length: 24 }).map((_, idx) => (
                  <span
                    key={idx}
                    className="h-1 w-6 shrink-0 rounded-full bg-gradient-to-r from-[#FACC15]/85 to-amber-300/60"
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Interactive Car Controls & Fleet Switcher */}
          <div className="space-y-2.5 border-t border-white/10 bg-[#0d1016] p-3 sm:p-4">
            {/* Car Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  aria-pressed={headlightsOn}
                  aria-label="Toggle headlights"
                  onClick={() => setHeadlightsOn((prev) => !prev)}
                  className={cn(
                    "inline-flex flex-1 sm:flex-initial min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]",
                    headlightsOn
                      ? "border-[#FACC15] bg-[#FACC15] text-[#0F172A] shadow-[0_0_18px_rgba(250,204,21,0.3)]"
                      : "border-white/15 bg-[#171b24] text-[#F8FAFC] hover:border-[#FACC15]/50 hover:bg-[#1e2430]",
                  )}
                >
                  <Lightbulb className="size-4 shrink-0" aria-hidden="true" />
                  <span>{headlightsOn ? "Lights On" : "Headlights"}</span>
                </button>

                <button
                  type="button"
                  aria-label="Honk horn and flash hazard lights"
                  onClick={handleHornAndHazards}
                  className={cn(
                    "inline-flex flex-1 sm:flex-initial min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]",
                    hazardActive
                      ? "border-amber-400 bg-amber-400/20 text-[#FACC15]"
                      : "border-white/15 bg-[#171b24] text-[#F8FAFC] hover:border-[#FACC15]/50 hover:bg-[#1e2430]",
                  )}
                >
                  <Volume2 className="size-4 shrink-0 text-[#FACC15]" aria-hidden="true" />
                  <span>{hazardActive ? "Hazards On" : "Horn & Hazards"}</span>
                </button>
              </div>

              <span className="hidden lg:inline text-[11px] text-slate-300">
                Focus email or password to beam lights
              </span>
            </div>

            {/* 4-Model Fleet Switcher */}
            <div
              role="group"
              aria-label="Choose a fleet model to preview"
              className="grid grid-cols-2 sm:grid-cols-4 gap-1.5"
            >
              {FLEET_MODELS.map((model) => {
                const selected = model.id === selectedId;
                return (
                  <button
                    key={model.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSelectedId(model.id)}
                    className={cn(
                      "min-h-11 min-w-11 rounded-xl border px-2.5 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]",
                      selected
                        ? "border-[#FACC15] bg-[#FACC15] text-[#0F172A] shadow-sm"
                        : "border-white/12 bg-[#161a22] text-[#F8FAFC] hover:border-[#FACC15]/50 hover:bg-[#1d232e]",
                    )}
                  >
                    <span className="block truncate text-[11px] sm:text-xs font-bold leading-tight">
                      {model.name}
                    </span>
                    <span
                      className={cn(
                        "block truncate text-[10px] leading-tight mt-0.5",
                        selected ? "text-[#0F172A]/80 font-semibold" : "text-slate-300",
                      )}
                    >
                      {model.category}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
