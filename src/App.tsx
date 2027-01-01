import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Share2, Sparkles } from 'lucide-react';
import { WinterAudioEngine } from './audio/winterAudio';
import { PersonalizeModal } from './components/PersonalizeModal';
import { FireworkSystem } from './engine/fireworks';
import { clamp, rotX, rotY } from './engine/math3d';
import { renderAsciiScene } from './engine/renderer';
import {
  generateFloatingWords,
  generateSnow,
  generateTreeCloud,
} from './engine/treeScene';
import {
  isRecipientMode,
  parseCardParams,
} from './utils/cardParams';

export default function App() {
  const initialParams = useMemo(() => {
    if (typeof window === 'undefined') {
      return { to: '', from: '', msg: '', card: false, autostart: false };
    }
    return parseCardParams(window.location.search);
  }, []);

  // When opened via a shared card link (?card=1 or ?to/&msg/&from), hide creator controls completely
  const isRecipientCard = useMemo(
    () => isRecipientMode(initialParams),
    [initialParams]
  );

  const [hasEntered, setHasEntered] = useState(initialParams.autostart);
  const [curtainRemoved, setCurtainRemoved] = useState(initialParams.autostart);
  const [recipient, setRecipient] = useState(initialParams.to);
  const [sender, setSender] = useState(initialParams.from);
  const [wishMessage, setWishMessage] = useState(initialParams.msg);
  const [modalOpen, setModalOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [fireworkCount, setFireworkCount] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<WinterAudioEngine | null>(null);
  const fireworksRef = useRef<FireworkSystem | null>(null);

  // Keep layout & entry state accessible inside requestAnimationFrame without re-mounting the canvas
  const layoutStateRef = useRef({
    isRecipientCard,
    hasWish: Boolean(initialParams.msg),
    hasEntered: initialParams.autostart,
  });
  layoutStateRef.current = {
    isRecipientCard,
    hasWish: Boolean(wishMessage),
    hasEntered,
  };

  // Camera & interaction refs (updated at 60Hz without React re-renders)
  const yawRef = useRef(0.18);
  const pitchRef = useRef(-0.05);
  const velYawRef = useRef(0);
  const velPitchRef = useRef(0);
  const pulseRef = useRef(0);
  const assemblyStartRef = useRef<number | null>(
    initialParams.autostart ? -5000 : null
  );
  const nextAutoFireworkRef = useRef<number>(initialParams.autostart ? 0.6 : 4.0);
  const isDraggingRef = useRef(false);
  const dragMovedRef = useRef(false);
  const pointerDownPosRef = useRef({ x: 0, y: 0 });
  const lastPointerPosRef = useRef({ x: 0, y: 0 });

  const treePoints = useMemo(() => generateTreeCloud(20270101), []);
  const floatingWords = useMemo(() => generateFloatingWords(20270202), []);
  const snow = useMemo(() => generateSnow(20270303, 96), []);

  if (!audioRef.current) {
    audioRef.current = new WinterAudioEngine();
  }
  if (!fireworksRef.current) {
    fireworksRef.current = new FireworkSystem(2027999);
  }

  useEffect(() => {
    return () => {
      audioRef.current?.dispose();
    };
  }, []);

  const getCameraFraming = useCallback((w: number) => {
    const isNarrow = w < 640;
    const { isRecipientCard: pureCard, hasWish } = layoutStateRef.current;
    if (isNarrow) {
      return {
        zoom: pureCard ? 1.02 : 0.98,
        centerYRatio: pureCard ? (hasWish ? 0.56 : 0.53) : (hasWish ? 0.53 : 0.49),
      };
    }
    return {
      zoom: pureCard ? 0.96 : 0.90,
      centerYRatio: pureCard ? 0.51 : 0.47,
    };
  }, []);

  const handleEnterExperience = useCallback(() => {
    if (hasEntered) return;
    setHasEntered(true);
    assemblyStartRef.current = performance.now();
    nextAutoFireworkRef.current = 3.9;
    yawRef.current = 0.14;
    pitchRef.current = -0.05;

    // Unlock Web Audio inside direct click gesture & begin the winter celesta music loop
    const started = audioRef.current?.setEnabled(true) ?? false;
    setSoundEnabled(started);

    window.setTimeout(() => {
      setCurtainRemoved(true);
    }, 750);
  }, [hasEntered]);

  const triggerSalvo = useCallback(() => {
    const fw = fireworksRef.current;
    if (!fw) return;
    const spots = [
      { x: -165, y: -185, z: -45 },
      { x: 170, y: -160, z: -30 },
      { x: 15, y: -255, z: -80 },
    ];
    spots.forEach((spot, idx) => {
      fw.launchRocket(spot, idx);
    });
    pulseRef.current = 0.85;
    setFireworkCount((c) => c + spots.length);
    audioRef.current?.playChime(0.08);
  }, []);

  const triggerBurstAtScreen = useCallback(
    (clientX: number, clientY: number) => {
      const fw = fireworksRef.current;
      const canvas = canvasRef.current;
      if (!fw || !canvas) return;

      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      const minDim = Math.min(w, h);
      const { zoom, centerYRatio } = getCameraFraming(w);
      const scaleFactor = clamp((minDim / 720) * zoom, 0.55, 1.85);
      const focal = 940 * scaleFactor;
      const cx = w * 0.5;
      const cy = h * centerYRatio;

      const screenX = clientX - rect.left;
      const screenY = clientY - rect.top;
      const camSpace = {
        x: ((screenX - cx) / focal) * 900,
        y: ((screenY - cy) / focal) * 900,
        z: -45,
      };
      const worldPos = rotY(rotX(camSpace, -pitchRef.current), -yawRef.current);

      fw.spawnBurst(worldPos, 38);
      pulseRef.current = 0.9;
      setFireworkCount((c) => c + 1);
      audioRef.current?.playFireworkBurst();
    },
    [getCameraFraming]
  );

  const handleToggleSound = useCallback(() => {
    const engine = audioRef.current;
    if (!engine) return;
    const next = engine.setEnabled(!engine.isEnabled());
    setSoundEnabled(next);
  }, []);

  const handleApplyPersonalization = useCallback(
    (nextTo: string, nextFrom: string, nextMsg: string) => {
      setRecipient(nextTo);
      setSender(nextFrom);
      setWishMessage(nextMsg);
      triggerSalvo();
    },
    [triggerSalvo]
  );

  // Main 60FPS render + auto-fireworks animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const fw = fireworksRef.current!;
    let rafId = 0;
    const bootMs = performance.now();
    let prevMs = bootMs;

    if (initialParams.autostart) {
      fw.spawnBurst({ x: -175, y: -180, z: -30 }, 38, 0);
      fw.spawnBurst({ x: 185, y: -150, z: -40 }, 38, 1);
    }

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const frame = (now: number) => {
      const dt = clamp((now - prevMs) / 1000, 0, 0.05);
      prevMs = now;

      const globalTime = Math.max(0, (now - bootMs) / 1000);
      const entered = layoutStateRef.current.hasEntered;
      const startTimestamp = assemblyStartRef.current;
      const sinceAssembly =
        entered && startTimestamp !== null
          ? Math.max(0, (now - startTimestamp) / 1000)
          : 0;
      const buildProgress = entered ? clamp(sinceAssembly / 4.2, 0, 1) : 0;

      if (!isDraggingRef.current) {
        yawRef.current += (0.28 + velYawRef.current) * dt;
        pitchRef.current = clamp(
          pitchRef.current + velPitchRef.current * dt,
          -0.48,
          0.42
        );
        velYawRef.current *= Math.pow(0.06, dt);
        velPitchRef.current *= Math.pow(0.06, dt);
        pitchRef.current += (-0.05 - pitchRef.current) * Math.min(1, dt * 0.45);
      }

      if (entered && sinceAssembly >= nextAutoFireworkRef.current) {
        const angle = globalTime * 1.7 + nextAutoFireworkRef.current;
        const side = Math.sin(angle) >= 0 ? 1 : -1;
        fw.launchRocket({
          x: side * (150 + Math.abs(Math.cos(angle * 1.3)) * 85),
          y: -135 - Math.abs(Math.sin(angle * 0.9)) * 125,
          z: -35 - Math.abs(Math.cos(angle)) * 55,
        });
        nextAutoFireworkRef.current =
          sinceAssembly + 2.2 + (Math.sin(angle) * 0.5 + 0.5);
      }

      const detonations = fw.step(dt);
      if (detonations > 0) {
        pulseRef.current = Math.min(1, pulseRef.current + 0.45);
        audioRef.current?.playFireworkBurst();
      }
      pulseRef.current = Math.max(0, pulseRef.current - dt * 1.6);

      const { zoom, centerYRatio } = getCameraFraming(window.innerWidth);
      renderAsciiScene(ctx, {
        width: window.innerWidth,
        height: window.innerHeight,
        timeSec: globalTime,
        buildProgress,
        yaw: yawRef.current,
        pitch: pitchRef.current,
        zoom,
        centerYRatio,
        pulseBoost: pulseRef.current,
        treePoints,
        floatingWords,
        snow,
        fireworks: fw.particles,
        rockets: fw.rockets,
      });

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [treePoints, floatingWords, snow, initialParams.autostart, getCameraFraming]);

  // Keyboard shortcuts once entered
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!hasEntered) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleEnterExperience();
        }
        return;
      }
      if (modalOpen) return;
      if (e.key === 'f' || e.key === 'F' || e.key === ' ') {
        e.preventDefault();
        triggerSalvo();
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleSound();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    hasEntered,
    modalOpen,
    handleEnterExperience,
    triggerSalvo,
    handleToggleSound,
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!hasEntered) return;
    isDraggingRef.current = true;
    dragMovedRef.current = false;
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
    lastPointerPosRef.current = { x: e.clientX, y: e.clientY };
    velYawRef.current = 0;
    velPitchRef.current = 0;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current) return;
    const dx = e.clientX - lastPointerPosRef.current.x;
    const dy = e.clientY - lastPointerPosRef.current.y;
    lastPointerPosRef.current = { x: e.clientX, y: e.clientY };

    const totalDist = Math.hypot(
      e.clientX - pointerDownPosRef.current.x,
      e.clientY - pointerDownPosRef.current.y
    );
    if (totalDist > 6) {
      dragMovedRef.current = true;
    }

    yawRef.current += dx * 0.0085;
    pitchRef.current = clamp(pitchRef.current - dy * 0.006, -0.48, 0.42);
    velYawRef.current = clamp(dx * 0.16, -2.8, 2.8);
    velPitchRef.current = clamp(-dy * 0.12, -1.6, 1.6);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (!dragMovedRef.current) {
      triggerBurstAtScreen(e.clientX, e.clientY);
    }
  };

  const headline = recipient
    ? `Happy New Year 2027, ${recipient}`
    : 'Happy New Year 2027';

  useEffect(() => {
    if (isRecipientCard) {
      document.title = headline;
    }
  }, [isRecipientCard, headline]);

  return (
    <main
      className="relative h-screen w-screen overflow-hidden bg-black select-none"
      data-firework-count={fireworkCount}
      data-card-mode={isRecipientCard ? 'recipient' : 'creator'}
      data-entered={hasEntered ? 'true' : 'false'}
      data-sound={soundEnabled ? 'on' : 'off'}
    >
      <canvas
        ref={canvasRef}
        data-testid="ascii-tree-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          isDraggingRef.current = false;
        }}
        className="block h-full w-full cursor-grab active:cursor-grabbing"
      />

      {/* Top Greeting Header & Personalized Wish Overlay */}
      <header
        className={`pointer-events-none fixed inset-x-0 top-0 z-10 flex items-start justify-between gap-4 px-5 py-5 transition-opacity duration-700 sm:px-8 sm:py-7 ${
          hasEntered ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="max-w-md">
          <h1
            data-testid="greeting-headline"
            className="font-display text-2xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-3xl"
          >
            {headline}
          </h1>
          {wishMessage && (
            <p
              data-testid="greeting-wish"
              className="mt-2.5 whitespace-pre-line text-xs leading-relaxed text-[#d4d4d4] sm:text-sm"
            >
              {wishMessage}
            </p>
          )}
          {sender && (
            <p
              data-testid="greeting-sender"
              className="mt-2 text-xs text-[#8f8f8f]"
            >
              From {sender}
            </p>
          )}
        </div>

        <p className="hidden text-right text-xs text-[#666666] sm:block">
          Drag to orbit <span aria-hidden="true">·</span> Click for fireworks
        </p>
      </header>

      {/* Bottom Creator Controls — hidden completely when opened as a pure Recipient Card */}
      {!isRecipientCard && (
        <nav
          aria-label="Card controls"
          className={`pointer-events-none fixed inset-x-0 bottom-0 z-10 flex items-center justify-center px-4 pb-5 transition-opacity duration-700 sm:pb-7 ${
            hasEntered ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div className="pointer-events-auto flex items-center gap-1.5 border border-[#222222] bg-[#0a0a0a]/90 p-1.5">
            <button
              type="button"
              onClick={triggerSalvo}
              className="inline-flex min-h-[40px] items-center gap-2 bg-[#ededed] px-3.5 py-2 text-xs font-semibold text-black transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1793d1] whitespace-nowrap shrink-0 sm:px-4"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Fireworks</span>
            </button>

            <button
              type="button"
              onClick={() => {
                audioRef.current?.playClick();
                setModalOpen(true);
              }}
              className="inline-flex min-h-[40px] items-center gap-2 border border-transparent px-3 py-2 text-xs font-medium text-[#d4d4d4] transition-colors hover:border-[#2c2c2c] hover:bg-[#141414] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1793d1] whitespace-nowrap shrink-0 sm:px-3.5"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Personalize</span>
            </button>
          </div>
        </nav>
      )}

      {/* Full-Screen Black Liquid-Glass Entry Curtain (unlocks audio + starts tree assembly on click) */}
      {!curtainRemoved && (
        <div
          data-testid="entry-curtain"
          className={`fixed inset-0 z-40 flex items-center justify-center bg-black/78 px-6 backdrop-blur-2xl transition-all duration-700 ease-out ${
            hasEntered
              ? 'pointer-events-none scale-[1.03] opacity-0'
              : 'opacity-100'
          }`}
        >
          {/* Subtle liquid specular light veil across obsidian surface */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_22%,rgba(255,255,255,0.08),transparent_58%)]"
          />

          <div className="relative w-full max-w-sm rounded-3xl border border-white/[0.13] bg-[linear-gradient(180deg,rgba(26,26,28,0.78)_0%,rgba(8,8,10,0.92)_100%)] p-8 text-center shadow-[0_28px_90px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.18)] sm:p-10">
            <p className="text-xs tracking-[0.18em] text-[#8f949b]">
              {isRecipientCard
                ? recipient
                  ? `For ${recipient}`
                  : 'New Year 2027'
                : '2027'}
            </p>

            <h2 className="mt-3 font-display text-2xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-3xl">
              {isRecipientCard ? 'A New Year Card' : 'New Year 2027'}
            </h2>

            {isRecipientCard && sender && (
              <p className="mt-2 text-xs text-[#9b9fa6]">From {sender}</p>
            )}

            <div className="mt-7">
              <button
                type="button"
                onClick={handleEnterExperience}
                className="inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl border border-white/25 bg-[linear-gradient(180deg,rgba(255,255,255,0.18)_0%,rgba(255,255,255,0.07)_100%)] px-6 py-3 text-sm font-medium tracking-wide text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_10px_30px_rgba(0,0,0,0.45)] transition-all duration-200 hover:border-white/40 hover:bg-[linear-gradient(180deg,rgba(255,255,255,0.25)_0%,rgba(255,255,255,0.11)_100%)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1793d1]"
              >
                {isRecipientCard ? 'Open Card' : 'Enter Site'}
              </button>
            </div>
          </div>
        </div>
      )}

      {!isRecipientCard && (
        <PersonalizeModal
          open={modalOpen}
          initialTo={recipient}
          initialFrom={sender}
          initialMsg={wishMessage}
          onClose={() => setModalOpen(false)}
          onApply={handleApplyPersonalization}
        />
      )}
    </main>
  );
}
