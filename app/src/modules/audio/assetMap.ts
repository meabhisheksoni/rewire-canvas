/**
 * Static Metro asset map for offline Sound Studio `.m4a` soundscape stems.
 *
 * Kept intentionally separate from `soundCatalog.ts` and `audioEngine.ts` so
 * Node-based unit tests (`node --test`) never attempt to `require()` binary
 * `.m4a` assets at module evaluation time.
 */
export const BUNDLED_AUDIO_ASSETS: Record<string, number> = {
  'assets/audio/rain_paper.m4a': require('../../../assets/audio/rain_paper.m4a') as number,
  'assets/audio/hearth_fire.m4a': require('../../../assets/audio/hearth_fire.m4a') as number,
  'assets/audio/night_crickets.m4a': require('../../../assets/audio/night_crickets.m4a') as number,
  'assets/audio/magical_chimes.m4a': require('../../../assets/audio/magical_chimes.m4a') as number,
  'assets/audio/tibetan_drone.m4a': require('../../../assets/audio/tibetan_drone.m4a') as number,
  'assets/audio/brown_noise.m4a': require('../../../assets/audio/brown_noise.m4a') as number,
  'assets/audio/soft_piano_pad.m4a': require('../../../assets/audio/soft_piano_pad.m4a') as number,
};

/**
 * Resolves a stem's relative asset path (`assets/audio/<name>.m4a`) to its
 * bundled Metro resource ID, or passes through `file://` / remote URIs as-is.
 */
export function resolveBundledAudioAsset(assetPathOrUri: string): string | number {
  return Object.prototype.hasOwnProperty.call(
    BUNDLED_AUDIO_ASSETS,
    assetPathOrUri
  )
    ? BUNDLED_AUDIO_ASSETS[assetPathOrUri]!
    : assetPathOrUri;
}
