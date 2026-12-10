import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  BlurMask,
  Canvas,
  Circle,
  Group,
  Line,
  Path,
  RadialGradient,
  RoundedRect,
  Skia,
  vec,
} from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import {
  ArrowLeft,
  Brush,
  CheckCircle2,
  Crosshair,
  Droplets,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
  Wind,
} from 'lucide-react-native';

import {
  getThemePalette,
  MOTION_TOKENS,
  TYPOGRAPHY_TOKENS,
  type ThemeMode,
} from '../../theme/tokens.ts';
import {
  BreathCanvasEngine,
  BubblePopEngine,
  DotDashEngine,
  INK_DOODLE_PALETTE,
  InkDoodleEngine,
  MICRO_GAMES_CATALOG,
  completeGameSession,
  type BreathCanvasSnapshot,
  type BubblePopSnapshot,
  type CompletedGameResult,
  type DotDashSnapshot,
  type InkDoodleSnapshot,
  type MicroGameId,
  type MicroGameMeta,
} from './gamesEngine.ts';

export interface MicroGamesHubProps {
  themeMode?: ThemeMode;
  habitId?: string | null;
  initialGameId?: MicroGameId | null;
  onSessionComplete?: (result: CompletedGameResult) => void;
  onExit?: () => void;
}

function getGameIcon(gameId: MicroGameId, color: string) {
  switch (gameId) {
    case 'breath_canvas':
      return <Wind size={22} color={color} />;
    case 'bubble_pop':
      return <Sparkles size={22} color={color} />;
    case 'ink_doodle':
      return <Brush size={22} color={color} />;
    case 'dot_dash':
      return <Crosshair size={22} color={color} />;
  }
}

interface ActiveGameCommonProps {
  palette: ReturnType<typeof getThemePalette>;
  onFinishRound: (elapsedSec: number, completedFullRound: boolean, score: number) => void;
  onBack: () => void;
}

// ============================================================================
// Game 1: Breath Canvas Mandala (4-7-8 Guided Breathing)
// ============================================================================

function BreathCanvasGame({
  palette,
  onFinishRound,
  onBack,
}: ActiveGameCommonProps) {
  const engine = useMemo(() => new BreathCanvasEngine(60), []);
  const [snap, setSnap] = useState<BreathCanvasSnapshot>(() =>
    engine.getSnapshot()
  );
  const [size, setSize] = useState({ width: 320, height: 340 });
  const finishedRef = useRef(false);

  useEffect(() => {
    let rafId = 0;
    let lastTs = Date.now();
    const loop = () => {
      const now = Date.now();
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      const { snapshot, phaseChanged } = engine.step(dt);
      setSnap(snapshot);
      if (phaseChanged) {
        void Haptics.impactAsync(
          snapshot.phase === 'hold'
            ? Haptics.ImpactFeedbackStyle.Medium
            : Haptics.ImpactFeedbackStyle.Light
        );
      }
      if (snapshot.isCompleted && !finishedRef.current) {
        finishedRef.current = true;
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onFinishRound(snapshot.elapsedSec, true, snapshot.cyclesCompleted * 100);
        return;
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [engine, onFinishRound]);

  const cx = size.width / 2;
  const cy = size.height / 2;
  const maxRadius = Math.min(size.width, size.height) * 0.38;
  const activeRadius = maxRadius * snap.mandalaScale;

  const petals = useMemo(() => {
    const list: { x: number; y: number; r: number; color: string }[] = [];
    const paletteColors = [
      palette.emerald,
      palette.sage,
      palette.gold,
      palette.lavender,
    ];
    for (let i = 0; i < snap.petalCount; i += 1) {
      const angle = (Math.PI * 2 * i) / snap.petalCount;
      const dist = activeRadius * 0.58;
      list.push({
        x: cx + Math.cos(angle) * dist,
        y: cy + Math.sin(angle) * dist,
        r: Math.max(18, activeRadius * 0.42),
        color: paletteColors[i % paletteColors.length],
      });
    }
    return list;
  }, [activeRadius, cx, cy, palette, snap.petalCount]);

  const phaseInstruction =
    snap.phase === 'inhale'
      ? `Inhale gently · ${snap.phaseRemainingSec}s`
      : snap.phase === 'hold'
      ? `Hold & shimmer · ${snap.phaseRemainingSec}s`
      : `Exhale & paint · ${snap.phaseRemainingSec}s`;

  return (
    <View style={styles.gameContainer}>
      <GameHud
        title="Breath Canvas"
        remainingSec={snap.remainingSec}
        statText={`Cycles: ${snap.cyclesCompleted}/3`}
        palette={palette}
        onBack={() => onBack()}
        onEarlyFinish={() => onFinishRound(snap.elapsedSec, false, snap.cyclesCompleted * 50)}
      />

      <View
        style={[
          styles.canvasBox,
          { backgroundColor: palette.card, borderColor: palette.parchment },
        ]}
        onLayout={(e: LayoutChangeEvent) =>
          setSize({
            width: e.nativeEvent.layout.width,
            height: e.nativeEvent.layout.height,
          })
        }
      >
        <Canvas style={styles.skiaFill}>
          {/* Painted exhale rings */}
          {Array.from({ length: snap.paintedRings }).map((_, idx) => {
            const ringR = maxRadius * (0.45 + idx * 0.11);
            return (
              <Circle
                key={`ring_${idx}`}
                cx={cx}
                cy={cy}
                r={ringR}
                style="stroke"
                strokeWidth={2.5}
                color={palette.emerald}
                opacity={0.28}
              />
            );
          })}

          {/* Shimmer halo */}
          <Circle cx={cx} cy={cy} r={activeRadius * 1.15} opacity={0.25 + snap.shimmerIntensity * 0.35}>
            <RadialGradient
              c={vec(cx, cy)}
              r={Math.max(10, activeRadius * 1.15)}
              colors={[palette.gold, `${palette.emerald}00`]}
            />
            <BlurMask blur={14} style="normal" />
          </Circle>

          {/* Watercolor petals */}
          {petals.map((petal, idx) => (
            <Circle
              key={`petal_${idx}`}
              cx={petal.x}
              cy={petal.y}
              r={petal.r}
              color={petal.color}
              opacity={0.38}
            >
              <BlurMask blur={6} style="normal" />
            </Circle>
          ))}

          {/* Mandala core */}
          <Circle
            cx={cx}
            cy={cy}
            r={Math.max(14, activeRadius * 0.28)}
            color={snap.phase === 'hold' ? palette.gold : palette.emerald}
            opacity={0.85}
          />
        </Canvas>

        <View style={styles.breathCueBanner} pointerEvents="none">
          <Text style={[styles.breathCueText, { color: palette.inkPrimary }]}>
            {phaseInstruction}
          </Text>
        </View>
      </View>
    </View>
  );
}

// ============================================================================
// Game 2: Urge Bubble Pop (Buoyant Gouache Bubbles + Splatter Physics)
// ============================================================================

function BubblePopGame({
  palette,
  onFinishRound,
  onBack,
}: ActiveGameCommonProps) {
  const engine = useMemo(
    () => new BubblePopEngine({ width: 340, height: 420, targetBubbleCount: 18 }),
    []
  );
  const [snap, setSnap] = useState<BubblePopSnapshot>(() =>
    engine.getSnapshot()
  );
  const finishedRef = useRef(false);

  useEffect(() => {
    let rafId = 0;
    let lastTs = Date.now();
    const loop = () => {
      const now = Date.now();
      const dt = Math.min(0.06, (now - lastTs) / 1000);
      lastTs = now;
      const next = engine.step(dt);
      setSnap(next);
      if (next.isCompleted && !finishedRef.current) {
        finishedRef.current = true;
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onFinishRound(next.elapsedSec, true, next.score);
        return;
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [engine, onFinishRound]);

  const handlePopAt = useCallback(
    (x: number, y: number) => {
      const popped = engine.popAt(x, y);
      if (popped) {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        setSnap(engine.getSnapshot());
      }
    },
    [engine]
  );

  const tapGesture = useMemo(
    () =>
      Gesture.Tap()
        .runOnJS(true)
        .onEnd((e) => {
          handlePopAt(e.x, e.y);
        }),
    [handlePopAt]
  );

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .onUpdate((e) => {
          handlePopAt(e.x, e.y);
        }),
    [handlePopAt]
  );

  const gesture = useMemo(
    () => Gesture.Race(tapGesture, panGesture),
    [tapGesture, panGesture]
  );

  return (
    <View style={styles.gameContainer}>
      <GameHud
        title="Urge Bubble Pop"
        remainingSec={snap.remainingSec}
        statText={`Score ${snap.score} · ${snap.combo}x`}
        palette={palette}
        onBack={() => onBack()}
        onEarlyFinish={() => onFinishRound(snap.elapsedSec, false, snap.score)}
      />

      <GestureDetector gesture={gesture}>
        <View
          style={[
            styles.canvasBox,
            { backgroundColor: palette.card, borderColor: palette.parchment },
          ]}
          onLayout={(e: LayoutChangeEvent) =>
            engine.setBounds(
              e.nativeEvent.layout.width,
              e.nativeEvent.layout.height
            )
          }
        >
          <Canvas style={styles.skiaFill}>
            {snap.bubbles.map((b) => (
              <Group key={b.id}>
                <Circle cx={b.x} cy={b.y} r={b.radius} opacity={0.55}>
                  <RadialGradient
                    c={vec(b.x - b.radius * 0.25, b.y - b.radius * 0.25)}
                    r={b.radius}
                    colors={['#FFFDF8', b.colorHex]}
                  />
                </Circle>
                <Circle
                  cx={b.x}
                  cy={b.y}
                  r={b.radius}
                  style="stroke"
                  strokeWidth={1.6}
                  color={b.colorHex}
                  opacity={0.75}
                />
              </Group>
            ))}

            {snap.particles.map((p) => (
              <Circle
                key={p.id}
                cx={p.x}
                cy={p.y}
                r={p.radius}
                color={p.colorHex}
                opacity={Math.max(0, p.life)}
              />
            ))}
          </Canvas>
        </View>
      </GestureDetector>
    </View>
  );
}

// ============================================================================
// Game 3: Ink Flow Doodle (60s Zen Brushpad)
// ============================================================================

function InkDoodleGame({
  palette,
  onFinishRound,
  onBack,
}: ActiveGameCommonProps) {
  const engine = useMemo(() => new InkDoodleEngine({ durationSec: 60 }), []);
  const [snap, setSnap] = useState<InkDoodleSnapshot>(() =>
    engine.getSnapshot()
  );
  const finishedRef = useRef(false);

  useEffect(() => {
    let rafId = 0;
    let lastTs = Date.now();
    const loop = () => {
      const now = Date.now();
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      const next = engine.step(dt);
      setSnap(next);
      if (next.isCompleted && !finishedRef.current) {
        finishedRef.current = true;
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onFinishRound(next.elapsedSec, true, next.strokesDrawn * 15);
        return;
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [engine, onFinishRound]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .minDistance(0)
        .onBegin((e) => {
          engine.beginStroke(e.x, e.y);
          setSnap(engine.getSnapshot());
        })
        .onUpdate((e) => {
          if (engine.addPoint(e.x, e.y)) {
            setSnap(engine.getSnapshot());
          }
        })
        .onEnd(() => {
          engine.endStroke();
          setSnap(engine.getSnapshot());
        }),
    [engine]
  );

  const renderedStrokes = useMemo(
    () =>
      snap.strokes
        .map((s) => ({
          id: s.id,
          colorHex: s.colorHex,
          strokeWidth: s.strokeWidth,
          opacity: s.opacity,
          skPath: Skia.Path.MakeFromSVGString(s.svgPath),
        }))
        .filter(
          (item): item is {
            id: number;
            colorHex: string;
            strokeWidth: number;
            opacity: number;
            skPath: NonNullable<ReturnType<typeof Skia.Path.MakeFromSVGString>>;
          } => item.skPath !== null
        ),
    [snap.strokes]
  );

  return (
    <View style={styles.gameContainer}>
      <GameHud
        title="Ink Flow Doodle"
        remainingSec={snap.remainingSec}
        statText={`Strokes: ${snap.strokesDrawn}`}
        palette={palette}
        onBack={() => onBack()}
        onEarlyFinish={() => onFinishRound(snap.elapsedSec, false, snap.strokesDrawn * 10)}
      />

      <View style={styles.doodleToolbar}>
        <View style={styles.swatchRow}>
          {INK_DOODLE_PALETTE.map((hex) => {
            const active = snap.activeColorHex === hex;
            return (
              <Pressable
                key={hex}
                onPress={() => {
                  void Haptics.selectionAsync();
                  engine.selectColor(hex);
                  setSnap(engine.getSnapshot());
                }}
                style={[
                  styles.colorDot,
                  {
                    backgroundColor: hex,
                    borderColor: active ? palette.inkPrimary : 'transparent',
                    transform: [{ scale: active ? 1.18 : 1 }],
                  },
                ]}
              />
            );
          })}
        </View>

        <View style={styles.doodleActions}>
          <Pressable
            onPress={() => {
              engine.undoLastStroke();
              setSnap(engine.getSnapshot());
            }}
            style={[styles.iconPill, { backgroundColor: palette.card }]}
          >
            <Undo2 size={16} color={palette.inkPrimary} />
          </Pressable>
          <Pressable
            onPress={() => {
              engine.clear();
              setSnap(engine.getSnapshot());
            }}
            style={[styles.iconPill, { backgroundColor: palette.card }]}
          >
            <Trash2 size={16} color={palette.terracotta} />
          </Pressable>
        </View>
      </View>

      <GestureDetector gesture={panGesture}>
        <View
          style={[
            styles.canvasBox,
            { backgroundColor: palette.card, borderColor: palette.parchment },
          ]}
        >
          <Canvas style={styles.skiaFill}>
            {renderedStrokes.map((s) => (
              <Group key={s.id} opacity={s.opacity}>
                <Path
                  path={s.skPath}
                  style="stroke"
                  strokeWidth={s.strokeWidth + 5}
                  strokeCap="round"
                  strokeJoin="round"
                  color={s.colorHex}
                  opacity={0.25}
                >
                  <BlurMask blur={4} style="normal" />
                </Path>
                <Path
                  path={s.skPath}
                  style="stroke"
                  strokeWidth={s.strokeWidth}
                  strokeCap="round"
                  strokeJoin="round"
                  color={s.colorHex}
                />
              </Group>
            ))}
          </Canvas>
        </View>
      </GestureDetector>
    </View>
  );
}

// ============================================================================
// Game 4: Focus Dot Dash (Rapid Visuospatial Target Catcher)
// ============================================================================

function DotDashGame({
  palette,
  onFinishRound,
  onBack,
}: ActiveGameCommonProps) {
  const engine = useMemo(
    () => new DotDashEngine({ width: 340, height: 420, durationSec: 60 }),
    []
  );
  const [snap, setSnap] = useState<DotDashSnapshot>(() =>
    engine.getSnapshot()
  );
  const finishedRef = useRef(false);

  useEffect(() => {
    let rafId = 0;
    let lastTs = Date.now();
    const loop = () => {
      const now = Date.now();
      const dt = Math.min(0.06, (now - lastTs) / 1000);
      lastTs = now;
      const next = engine.step(dt);
      setSnap(next);
      if (next.isCompleted && !finishedRef.current) {
        finishedRef.current = true;
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onFinishRound(next.elapsedSec, true, next.score);
        return;
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [engine, onFinishRound]);

  const tapGesture = useMemo(
    () =>
      Gesture.Tap()
        .runOnJS(true)
        .onEnd((e) => {
          const result = engine.tapAt(e.x, e.y);
          if (result.hit) {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          } else {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
          }
          setSnap(engine.getSnapshot());
        }),
    [engine]
  );

  const target = snap.activeTarget;
  const targetLifeRatio = target
    ? Math.max(0, Math.min(1, target.remainingSec / target.ttlSec))
    : 0;

  return (
    <View style={styles.gameContainer}>
      <GameHud
        title="Focus Dot Dash"
        remainingSec={snap.remainingSec}
        statText={`Score ${snap.score} · ${snap.accuracyPct}%`}
        palette={palette}
        onBack={() => onBack()}
        onEarlyFinish={() => onFinishRound(snap.elapsedSec, false, snap.score)}
      />

      <GestureDetector gesture={tapGesture}>
        <View
          style={[
            styles.canvasBox,
            { backgroundColor: palette.card, borderColor: palette.parchment },
          ]}
          onLayout={(e: LayoutChangeEvent) =>
            engine.setBounds(
              e.nativeEvent.layout.width,
              e.nativeEvent.layout.height
            )
          }
        >
          <Canvas style={styles.skiaFill}>
            {/* Constellation trail connecting caught dots */}
            {snap.constellation.map((node, idx) => {
              if (idx === 0) return null;
              const prev = snap.constellation[idx - 1];
              return (
                <Line
                  key={`line_${idx}`}
                  p1={vec(prev.x, prev.y)}
                  p2={vec(node.x, node.y)}
                  color={palette.gold}
                  strokeWidth={2}
                  opacity={0.45}
                />
              );
            })}
            {snap.constellation.map((node, idx) => (
              <Circle
                key={`node_${idx}`}
                cx={node.x}
                cy={node.y}
                r={4.5}
                color={node.colorHex}
                opacity={0.6}
              />
            ))}

            {/* Active shrinking target */}
            {target ? (
              <Group>
                <Circle
                  cx={target.x}
                  cy={target.y}
                  r={target.radius * (1 + (1 - targetLifeRatio) * 0.45)}
                  style="stroke"
                  strokeWidth={2.5}
                  color={target.colorHex}
                  opacity={0.45}
                />
                <Circle
                  cx={target.x}
                  cy={target.y}
                  r={target.radius * Math.max(0.45, targetLifeRatio)}
                  color={target.colorHex}
                  opacity={0.92}
                >
                  <BlurMask blur={3} style="normal" />
                </Circle>
                <Circle
                  cx={target.x}
                  cy={target.y}
                  r={6}
                  color="#FFFDF8"
                />
              </Group>
            ) : null}
          </Canvas>
        </View>
      </GestureDetector>
    </View>
  );
}

// ============================================================================
// Shared HUD + Hub Selector + Anti-Addiction Completion Screen
// ============================================================================

interface GameHudProps {
  title: string;
  remainingSec: number;
  statText: string;
  palette: ReturnType<typeof getThemePalette>;
  onBack: () => void;
  onEarlyFinish: () => void;
}

function GameHud({
  title,
  remainingSec,
  statText,
  palette,
  onBack,
  onEarlyFinish,
}: GameHudProps) {
  return (
    <View style={styles.hudRow}>
      <Pressable
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel="Back to micro-games"
        style={[styles.iconPill, { backgroundColor: palette.card }]}
      >
        <ArrowLeft size={18} color={palette.inkPrimary} />
      </Pressable>

      <View style={styles.hudCenter}>
        <Text style={[styles.hudTitle, { color: palette.inkPrimary }]}>
          {title}
        </Text>
        <Text
          style={[
            styles.hudStats,
            {
              color: palette.inkSecondary,
              fontVariant: [...TYPOGRAPHY_TOKENS.tabularFontVariant],
            },
          ]}
        >
          {statText} · {remainingSec}s
        </Text>
      </View>

      <Pressable
        onPress={onEarlyFinish}
        style={[
          styles.donePill,
          { backgroundColor: `${palette.emerald}22`, borderColor: palette.emerald },
        ]}
      >
        <Text style={[styles.donePillText, { color: palette.emerald }]}>
          Finish
        </Text>
      </Pressable>
    </View>
  );
}

export function MicroGamesHub({
  themeMode = 'daylight',
  habitId = null,
  initialGameId = null,
  onSessionComplete,
  onExit,
}: MicroGamesHubProps) {
  const palette = getThemePalette(themeMode);
  const [activeGame, setActiveGame] = useState<MicroGameId | null>(
    initialGameId
  );
  const [roundKey, setRoundKey] = useState(1);
  const [completedResult, setCompletedResult] =
    useState<CompletedGameResult | null>(null);

  const handleLaunchGame = useCallback((gameId: MicroGameId) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCompletedResult(null);
    setActiveGame(gameId);
    setRoundKey((k) => k + 1);
  }, []);

  const handleFinishRound = useCallback(
    (
      gameId: MicroGameId,
      elapsedSec: number,
      completedFullRound: boolean,
      score: number
    ) => {
      const result = completeGameSession({
        gameId,
        habitId,
        elapsedSec,
        completedFullRound,
        score,
      });
      setCompletedResult(result);
      onSessionComplete?.(result);
    },
    [habitId, onSessionComplete]
  );

  // Completion reflection screen (Anti-Addiction Guardrail)
  if (completedResult && activeGame) {
    return (
      <View style={[styles.container, styles.centerBox, { backgroundColor: palette.paper }]}>
        <View
          style={[
            styles.completeCard,
            { backgroundColor: palette.card, borderColor: palette.parchment },
          ]}
        >
          <CheckCircle2 size={44} color={palette.emerald} />
          <Text style={[styles.completeTitle, { color: palette.inkPrimary }]}>
            Wave surfed!
          </Text>
          <Text style={[styles.completeBody, { color: palette.inkSecondary }]}>
            You stayed steady for {completedResult.session.durationSec}s. How does the urge feel now?
          </Text>

          <View
            style={[
              styles.rewardBadge,
              { backgroundColor: `${palette.gold}24` },
            ]}
          >
            <Droplets size={18} color={palette.gold} />
            <Text style={[styles.rewardText, { color: palette.inkPrimary }]}>
              +{completedResult.pigmentDropsAwarded} Pigment Drops
            </Text>
          </View>

          <View style={styles.completeActions}>
            <Pressable
              onPress={() => {
                setCompletedResult(null);
                setActiveGame(null);
                onExit?.();
              }}
              style={[styles.primaryBtn, { backgroundColor: palette.emerald }]}
            >
              <Text style={styles.primaryBtnText}>Calm Now</Text>
            </Pressable>

            <Pressable
              onPress={() => handleLaunchGame(activeGame)}
              style={[
                styles.secondaryBtn,
                { backgroundColor: palette.parchment },
              ]}
            >
              <RotateCcw size={16} color={palette.inkPrimary} />
              <Text style={[styles.secondaryBtnText, { color: palette.inkPrimary }]}>
                Play Another 60s
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  // Active Micro-Game Canvas
  if (activeGame) {
    const commonProps: ActiveGameCommonProps = {
      palette,
      onBack: () => {
        setCompletedResult(null);
        setActiveGame(null);
      },
      onFinishRound: (elapsed, full, score) =>
        handleFinishRound(activeGame, elapsed, full, score),
    };

    return (
      <View
        key={`${activeGame}_${roundKey}`}
        style={[styles.container, { backgroundColor: palette.paper }]}
      >
        {activeGame === 'breath_canvas' && <BreathCanvasGame {...commonProps} />}
        {activeGame === 'bubble_pop' && <BubblePopGame {...commonProps} />}
        {activeGame === 'ink_doodle' && <InkDoodleGame {...commonProps} />}
        {activeGame === 'dot_dash' && <DotDashGame {...commonProps} />}
      </View>
    );
  }

  // Instant-Launch Micro-Game Selector
  return (
    <ScrollView
      style={[styles.container, { backgroundColor: palette.paper }]}
      contentContainerStyle={styles.selectorContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.selectorHeader}>
        <Text style={[styles.eyebrow, { color: palette.inkSecondary }]}>
          60-SECOND PLASTICITY TOOLKIT
        </Text>
        <Text style={[styles.heading, { color: palette.inkPrimary }]}>
          Urge-Surfing Micro-Games
        </Text>
        <Text style={[styles.subtitle, { color: palette.inkSecondary }]}>
          100% offline, zero loading screens. Pick a tactile reset for 60 seconds.
        </Text>
      </View>

      <View style={styles.cardsGrid}>
        {MICRO_GAMES_CATALOG.map((meta: MicroGameMeta) => (
          <Pressable
            key={meta.id}
            onPress={() => handleLaunchGame(meta.id)}
            accessibilityRole="button"
            accessibilityLabel={`Launch ${meta.title}`}
            style={[
              styles.gameCard,
              {
                backgroundColor: palette.card,
                borderColor: palette.parchment,
              },
            ]}
          >
            <View style={styles.cardTopRow}>
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: `${meta.accentHex}20` },
                ]}
              >
                {getGameIcon(meta.id, meta.accentHex)}
              </View>
              <View
                style={[
                  styles.durationPill,
                  { backgroundColor: palette.parchment },
                ]}
              >
                <Text style={[styles.durationText, { color: palette.inkPrimary }]}>
                  {meta.durationSec}s · +25 Drops
                </Text>
              </View>
            </View>

            <Text style={[styles.cardTitle, { color: palette.inkPrimary }]}>
              {meta.title}
            </Text>
            <Text style={[styles.cardTagline, { color: palette.inkSecondary }]}>
              {meta.tagline}
            </Text>

            <View style={styles.cardFooter}>
              <Text style={[styles.mechanicText, { color: meta.accentHex }]}>
                {meta.mechanicLabel}
              </Text>
              <RoundedRectPreview color={meta.accentHex} />
            </View>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

function RoundedRectPreview({ color }: { color: string }) {
  return (
    <Canvas style={styles.miniPreview}>
      <RoundedRect x={0} y={4} width={34} height={10} r={5} color={color} opacity={0.35} />
      <Circle cx={28} cy={9} r={5} color={color} />
    </Canvas>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  selectorContent: {
    padding: 18,
    paddingBottom: 36,
    gap: 16,
  },
  selectorHeader: {
    gap: 4,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  heading: {
    fontSize: 25,
    fontWeight: '700',
    fontFamily: TYPOGRAPHY_TOKENS.displayFallback,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
  },
  cardsGrid: {
    gap: 12,
  },
  gameCard: {
    borderRadius: MOTION_TOKENS.spacing.cardRadius,
    borderWidth: 1.5,
    padding: 16,
    gap: 8,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  durationPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  durationText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: 2,
  },
  cardTagline: {
    fontSize: 13,
    lineHeight: 18,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  mechanicText: {
    fontSize: 12,
    fontWeight: '700',
  },
  miniPreview: {
    width: 36,
    height: 18,
  },
  gameContainer: {
    flex: 1,
    padding: 16,
    gap: 12,
  },
  hudRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  hudCenter: {
    flex: 1,
    alignItems: 'center',
  },
  hudTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  hudStats: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  iconPill: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donePill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  donePillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  canvasBox: {
    flex: 1,
    minHeight: 340,
    borderRadius: 20,
    borderWidth: 1.5,
    overflow: 'hidden',
    position: 'relative',
  },
  skiaFill: {
    flex: 1,
  },
  breathCueBanner: {
    position: 'absolute',
    bottom: 20,
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  breathCueText: {
    fontSize: 16,
    fontWeight: '700',
  },
  doodleToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  swatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  colorDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
  },
  doodleActions: {
    flexDirection: 'row',
    gap: 8,
  },
  centerBox: {
    justifyContent: 'center',
    padding: 20,
  },
  completeCard: {
    borderRadius: 22,
    borderWidth: 1.5,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  completeTitle: {
    fontSize: 24,
    fontWeight: '700',
    fontFamily: TYPOGRAPHY_TOKENS.displayFallback,
  },
  completeBody: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  rewardBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    marginVertical: 4,
  },
  rewardText: {
    fontSize: 14,
    fontWeight: '800',
  },
  completeActions: {
    width: '100%',
    gap: 10,
    marginTop: 6,
  },
  primaryBtn: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: MOTION_TOKENS.spacing.cardRadius,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#FFFDF8',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryBtn: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: MOTION_TOKENS.spacing.cardRadius,
    alignItems: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
