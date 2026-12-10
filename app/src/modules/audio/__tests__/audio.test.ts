import assert from 'node:assert/strict';
import test from 'node:test';

import {
  InMemoryAudioBackend,
  SoundStudioEngine,
  calculateFadeFactor,
  computeLayerOutputVolume,
  formatCountdownMMSS,
} from '../audioEngine.ts';
import {
  BUILT_IN_PRESETS,
  BUILT_IN_STEMS,
  SLEEP_TIMER_PRESETS,
  getDefaultPresetForMode,
  getPresetById,
  getPresetsForMode,
  getStemById,
  getStemsForMode,
} from '../soundCatalog.ts';

test('Sound catalog exposes all 3 modes, stems, and fade-out timer presets (15|25|45|60)', () => {
  assert.deepEqual(SLEEP_TIMER_PRESETS, [15, 25, 45, 60]);
  assert.ok(BUILT_IN_STEMS.length >= 6);
  assert.ok(BUILT_IN_PRESETS.length >= 6);

  for (const mode of ['affirmation', 'magical', 'sleep'] as const) {
    const presets = getPresetsForMode(mode);
    assert.ok(presets.length >= 2, `Expected >=2 presets for ${mode}`);
    const stems = getStemsForMode(mode);
    assert.ok(stems.length >= 2, `Expected >=2 stems for ${mode}`);
    const defaultPreset = getDefaultPresetForMode(mode);
    assert.equal(defaultPreset.mode, mode);
    assert.ok(defaultPreset.layers.length >= 2);
  }

  const deepSleep = getPresetById('preset_sleep_deep');
  assert.ok(deepSleep);
  assert.equal(deepSleep.defaultTimerMinutes, 45);
  assert.equal(deepSleep.fadeOutSeconds, 30);

  const rain = getStemById('rain_paper');
  assert.ok(rain);
  assert.equal(rain.assetRelativePath, 'assets/audio/rain_paper.m4a');
});

test('Preset loading configures layers, timer, voice loop, and switches cleanly without leaks', async () => {
  const backend = new InMemoryAudioBackend();
  const engine = new SoundStudioEngine({ backend });

  const initial = engine.getSnapshot();
  assert.equal(initial.mode, 'affirmation');
  assert.equal(initial.voiceLoopEnabled, true);
  assert.equal(initial.timerMinutes, 15);
  assert.equal(initial.remainingSeconds, 900);

  await engine.play();
  assert.equal(backend.audioModeCalls.length, 1);
  assert.equal(backend.audioModeCalls[0]?.shouldPlayInBackground, true);
  assert.equal(backend.audioModeCalls[0]?.playsInSilentMode, true);

  const sleepPreset = getPresetById('preset_sleep_deep')!;
  engine.loadPreset(sleepPreset);
  const afterLoad = engine.getSnapshot();
  assert.equal(afterLoad.mode, 'sleep');
  assert.equal(afterLoad.presetId, 'preset_sleep_deep');
  assert.equal(afterLoad.timerMinutes, 45);
  assert.equal(afterLoad.remainingSeconds, 2700);
  assert.equal(afterLoad.voiceLoopEnabled, false);
  assert.equal(afterLoad.isPlaying, false);

  // Unused affirmation-only stem players should have been released on preset switch
  const releasedPlayers = Array.from(backend.players.values()).filter(
    (p) => p.released
  );
  assert.ok(releasedPlayers.length >= 1);

  engine.dispose();
});

test('Sleep countdown fade-out curve steps linearly from 1.0 to 0.0 and pauses at 00:00', async () => {
  assert.equal(calculateFadeFactor(120, 30), 1);
  assert.equal(calculateFadeFactor(30, 30), 1);
  assert.equal(calculateFadeFactor(15, 30), 0.5);
  assert.equal(calculateFadeFactor(6, 30), 0.2);
  assert.equal(calculateFadeFactor(0, 30), 0);

  assert.equal(
    computeLayerOutputVolume({
      layerVolume: 0.8,
      layerEnabled: true,
      masterVolume: 0.5,
      fadeFactor: 0.5,
      duckFactor: 1,
    }),
    0.2
  );
  assert.equal(formatCountdownMMSS(95), '01:35');

  const backend = new InMemoryAudioBackend();
  const sleepPreset = getPresetById('preset_sleep_deep')!;
  const engine = new SoundStudioEngine({
    backend,
    initialPreset: sleepPreset,
  });

  engine.setTimerMinutes(15); // 900 seconds
  engine.setFadeOutSeconds(30);
  await engine.play();

  // While timer is active and playing, Pip enters sleeping mood
  assert.equal(engine.getSnapshot().pipMood, 'sleeping');

  const rainInitialVol = engine.getActiveLayerOutputVolume('rain_paper');
  assert.equal(rainInitialVol, 0.65);

  // Fast-forward 870s -> 30s remaining (fade-out threshold)
  engine.tick(870);
  const atThreshold = engine.getSnapshot();
  assert.equal(atThreshold.remainingSeconds, 30);
  assert.equal(atThreshold.fadeFactor, 1);
  assert.equal(atThreshold.isFadingOut, false);
  assert.equal(engine.getActiveLayerOutputVolume('rain_paper'), 0.65);

  // Advance 15s -> 15s remaining -> 50% volume fade
  engine.tick(15);
  const midFade = engine.getSnapshot();
  assert.equal(midFade.remainingSeconds, 15);
  assert.equal(midFade.fadeFactor, 0.5);
  assert.equal(midFade.isFadingOut, true);
  assert.ok(
    Math.abs(engine.getActiveLayerOutputVolume('rain_paper') - 0.325) < 1e-6
  );

  // Check underlying player volume actually updated
  const rainPlayer = Array.from(backend.players.values()).find((p) =>
    p.source.includes('rain_paper')
  )!;
  assert.ok(Math.abs(rainPlayer.volume - 0.325) < 1e-6);

  // Advance final 15s -> 0s remaining -> paused cleanly at 0.0 volume, Pip wakes to calm
  engine.tick(15);
  const expired = engine.getSnapshot();
  assert.equal(expired.remainingSeconds, 0);
  assert.equal(expired.fadeFactor, 0);
  assert.equal(expired.isPlaying, false);
  assert.equal(expired.pipMood, 'calm');
  assert.equal(expired.completedNaturallyCount, 1);
  assert.equal(rainPlayer.volume, 0);
  assert.equal(rainPlayer.playing, false);

  engine.dispose();
});

test('Affirmation interval scheduling interleaves voice memos, ducks ambient layers, and restores', async () => {
  const backend = new InMemoryAudioBackend();
  const morning = getPresetById('preset_affirmation_morning')!;
  const engine = new SoundStudioEngine({
    backend,
    initialPreset: morning,
    affirmationAudioBaseUri: 'file:///docs/affirmations/',
    affirmations: [
      {
        id: 'aff_1',
        textContent: 'I choose clarity over temporary fog.',
        audioFileName: 'aff_1.m4a',
        audioDurationMs: 5000,
      },
      {
        id: 'aff_2',
        textContent: 'One calm breath breaks the autopilot loop.',
        audioFileName: 'aff_2.m4a',
        audioDurationMs: 4000,
      },
    ],
  });

  engine.setTimerMinutes(0); // continuous playback
  engine.setAffirmationIntervalSec(30);
  await engine.play();

  const pianoPlayer = Array.from(backend.players.values()).find((p) =>
    p.source.includes('soft_piano_pad')
  )!;
  assert.equal(pianoPlayer.volume, 0.55);

  // Tick 29s: still waiting for first 30s interval
  engine.tick(29);
  assert.equal(engine.getSnapshot().isAffirmationPlaying, false);
  assert.equal(engine.getSnapshot().nextAffirmationInSec, 1);
  assert.equal(pianoPlayer.volume, 0.55);

  // Tick 1s -> 30s reached: first affirmation triggers & ambient ducks to 0.35x
  engine.tick(1);
  const duringFirst = engine.getSnapshot();
  assert.equal(duringFirst.isAffirmationPlaying, true);
  assert.equal(duringFirst.activeAffirmation?.id, 'aff_1');
  assert.equal(duringFirst.duckFactor, 0.35);
  assert.ok(Math.abs(pianoPlayer.volume - 0.55 * 0.35) < 1e-6);

  const voicePlayer1 = Array.from(backend.players.values()).find((p) =>
    p.source.includes('aff_1.m4a')
  )!;
  assert.ok(voicePlayer1);
  assert.equal(voicePlayer1.playing, true);
  assert.equal(voicePlayer1.loop, false);

  // Tick 5s (audioDurationMs = 5000 -> 5s cue): affirmation completes, ambient restores
  engine.tick(5);
  const afterFirst = engine.getSnapshot();
  assert.equal(afterFirst.isAffirmationPlaying, false);
  assert.equal(afterFirst.activeAffirmation, null);
  assert.equal(afterFirst.duckFactor, 1);
  assert.equal(afterFirst.nextAffirmationInSec, 30);
  assert.equal(pianoPlayer.volume, 0.55);

  // Tick another 30s -> second affirmation triggers in round-robin
  engine.tick(30);
  const duringSecond = engine.getSnapshot();
  assert.equal(duringSecond.isAffirmationPlaying, true);
  assert.equal(duringSecond.activeAffirmation?.id, 'aff_2');

  engine.dispose();
});

test('Layer mute/unmute and real-time volume adjustments do not restart sibling stems', async () => {
  const backend = new InMemoryAudioBackend();
  const focus = getPresetById('preset_magical_focus')!;
  const engine = new SoundStudioEngine({
    backend,
    initialPreset: focus,
  });

  await engine.play();

  const chimesPlayer = Array.from(backend.players.values()).find((p) =>
    p.source.includes('magical_chimes')
  )!;
  const rainPlayer = Array.from(backend.players.values()).find((p) =>
    p.source.includes('rain_paper')
  )!;

  assert.equal(chimesPlayer.playCount, 1);
  assert.equal(rainPlayer.playCount, 1);

  // Adjusting rain volume updates volume in-place without restarting chimes or rain
  engine.setLayerVolume('rain_paper', 0.8);
  assert.equal(rainPlayer.volume, 0.8);
  assert.equal(rainPlayer.playCount, 1);
  assert.equal(chimesPlayer.playCount, 1);

  // Muting rain pauses only rain and zeroes its volume; chimes keeps playing uninterrupted
  const enabledAfterMute = engine.toggleLayerMute('rain_paper');
  assert.equal(enabledAfterMute, false);
  assert.equal(rainPlayer.playing, false);
  assert.equal(rainPlayer.volume, 0);
  assert.equal(chimesPlayer.playing, true);
  assert.equal(chimesPlayer.playCount, 1);

  // Unmuting rain resumes rain at its saved 0.8 volume
  const enabledAfterUnmute = engine.toggleLayerMute('rain_paper');
  assert.equal(enabledAfterUnmute, true);
  assert.equal(rainPlayer.playing, true);
  assert.equal(rainPlayer.volume, 0.8);
  assert.equal(chimesPlayer.playCount, 1);

  // Stop resets timer back to preset default and pauses all players; dispose releases all
  engine.tick(60);
  engine.stop();
  assert.equal(engine.getSnapshot().remainingSeconds, 25 * 60);
  assert.equal(chimesPlayer.playing, false);

  engine.dispose();
  for (const player of backend.players.values()) {
    assert.equal(player.released, true);
  }
});
