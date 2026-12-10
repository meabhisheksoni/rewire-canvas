import type { MonthlyStats } from '../modules/core/types.ts';
import type { ThemeMode } from '../theme/tokens.ts';

export interface KeyValueBackend {
  getString(key: string): string | undefined;
  getBoolean(key: string): boolean | undefined;
  getNumber(key: string): number | undefined;
  set(key: string, value: string | number | boolean): void;
  remove(key: string): boolean;
  clearAll(): void;
}

export class InMemoryKeyValueBackend implements KeyValueBackend {
  private readonly store = new Map<string, string | number | boolean>();

  getString(key: string): string | undefined {
    const val = this.store.get(key);
    return typeof val === 'string' ? val : undefined;
  }

  getBoolean(key: string): boolean | undefined {
    const val = this.store.get(key);
    return typeof val === 'boolean' ? val : undefined;
  }

  getNumber(key: string): number | undefined {
    const val = this.store.get(key);
    return typeof val === 'number' ? val : undefined;
  }

  set(key: string, value: string | number | boolean): void {
    this.store.set(key, value);
  }

  remove(key: string): boolean {
    return this.store.delete(key);
  }

  clearAll(): void {
    this.store.clear();
  }
}

const KEYS = {
  THEME_MODE: 'ui.theme_mode',
  ACTIVE_HABIT_FILTER: 'ui.active_habit_filter',
  CACHED_HERO_STATS: 'cache.hero_stats',
  ONBOARDING_COMPLETE: 'ui.onboarding_complete',
} as const;

export interface FastStore {
  getThemeMode(): ThemeMode;
  setThemeMode(mode: ThemeMode): void;
  getActiveHabitFilter(): string;
  setActiveHabitFilter(habitIdOrAll: string): void;
  getCachedHeroStats(): MonthlyStats | null;
  setCachedHeroStats(stats: MonthlyStats): void;
  clearCachedHeroStats(): void;
  isOnboardingComplete(): boolean;
  setOnboardingComplete(done: boolean): void;
  clearAll(): void;
}

function tryCreateMmkvBackend(id: string): KeyValueBackend {
  try {
    // Dynamic require prevents Metro/Node static load errors when Nitro C++ runtime is absent
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mmkvModule = require('react-native-mmkv') as {
      createMMKV?: (config?: { id: string }) => KeyValueBackend;
    };
    if (typeof mmkvModule?.createMMKV === 'function') {
      return mmkvModule.createMMKV({ id });
    }
  } catch {
    // Fallback to in-memory store in Node tests or unsupported environments
  }
  return new InMemoryKeyValueBackend();
}

export function createFastStore(
  backend: KeyValueBackend = tryCreateMmkvBackend('rewire-canvas-fast')
): FastStore {
  return {
    getThemeMode(): ThemeMode {
      const value = backend.getString(KEYS.THEME_MODE);
      return value === 'twilight' ? 'twilight' : 'daylight';
    },

    setThemeMode(mode: ThemeMode): void {
      backend.set(KEYS.THEME_MODE, mode);
    },

    getActiveHabitFilter(): string {
      return backend.getString(KEYS.ACTIVE_HABIT_FILTER) ?? 'all';
    },

    setActiveHabitFilter(habitIdOrAll: string): void {
      backend.set(KEYS.ACTIVE_HABIT_FILTER, habitIdOrAll);
    },

    getCachedHeroStats(): MonthlyStats | null {
      const raw = backend.getString(KEYS.CACHED_HERO_STATS);
      if (!raw) return null;
      try {
        return JSON.parse(raw) as MonthlyStats;
      } catch {
        return null;
      }
    },

    setCachedHeroStats(stats: MonthlyStats): void {
      backend.set(KEYS.CACHED_HERO_STATS, JSON.stringify(stats));
    },

    clearCachedHeroStats(): void {
      backend.remove(KEYS.CACHED_HERO_STATS);
    },

    isOnboardingComplete(): boolean {
      return backend.getBoolean(KEYS.ONBOARDING_COMPLETE) ?? false;
    },

    setOnboardingComplete(done: boolean): void {
      backend.set(KEYS.ONBOARDING_COMPLETE, done);
    },

    clearAll(): void {
      backend.clearAll();
    },
  };
}
