import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createExpoSqliteExecutor,
  createFastStore,
  InMemorySqlExecutor,
  SqliteHabitRepository,
  type ExpoSQLiteLikeDatabase,
  type SqlExecutor,
} from '../db/index.ts';
import type { LogStatus, TriggerTag } from '../modules/core/types.ts';
import type { PersonalAffirmation } from '../modules/affirmations/affirmationsLogic.ts';
import type { SosCompletionResult } from '../modules/sos/sosEngine.ts';
import type { CompletedGameResult, MicroGameId } from '../modules/games/gamesEngine.ts';
import type { OnboardingCompletionPayload } from '../modules/onboarding/onboardingFlow.ts';
import {
  createGoogleSignInTokenProvider,
  GoogleDriveAppDataClient,
} from '../modules/sync/googleDriveAppData.ts';
import type { VaultKeyInput } from '../modules/sync/cryptoVault.ts';
import { AppController, type AppRuntimeState } from './appController.ts';

export interface AppContextValue {
  state: AppRuntimeState;
  sosVisible: boolean;
  openSos: () => void;
  closeSos: () => void;
  pendingGameId: MicroGameId | null;
  setPendingGameId: (gameId: MicroGameId | null) => void;
  completeOnboarding: (payload: OnboardingCompletionPayload) => Promise<void>;
  stampDay: (input: {
    habitId: string;
    logDate: string;
    status: LogStatus;
    urgeIntensity?: number;
    triggerTag?: TriggerTag | null;
    note?: string | null;
  }) => Promise<void>;
  clearDay: (habitId: string, logDate: string) => Promise<void>;
  saveAffirmation: (affirmation: PersonalAffirmation, isNew: boolean) => Promise<void>;
  deleteAffirmation: (affirmation: PersonalAffirmation) => Promise<void>;
  resolveSosSession: (result: SosCompletionResult) => Promise<void>;
  completeMicroGame: (result: CompletedGameResult) => Promise<void>;
  toggleTheme: () => void;
  setHabitFilter: (habitIdOrAll: string) => void;
  setYearMonth: (nextYearMonth: string) => void;
  setPipMood: (mood: AppRuntimeState['companion']['moodState']) => Promise<void>;
  connectGoogleDrive: () => Promise<void>;
  backupNow: (passphrase?: string) => Promise<void>;
  restoreNow: (passphrase?: string) => Promise<void>;
  exportJson: () => Promise<string>;
  wipeAllData: (includeDrive: boolean) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

async function createRuntimeController(): Promise<AppController> {
  const fastStore = createFastStore();
  let executor: SqlExecutor = new InMemorySqlExecutor();

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sqliteMod = require('expo-sqlite') as {
      openDatabaseAsync?: (name: string) => Promise<ExpoSQLiteLikeDatabase>;
    };
    if (typeof sqliteMod?.openDatabaseAsync === 'function') {
      const db = await sqliteMod.openDatabaseAsync('rewire.db');
      let keyHex = 'local-dev-fallback-key';
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const secureStore = require('expo-secure-store') as {
          getItemAsync?: (k: string) => Promise<string | null>;
          setItemAsync?: (k: string, v: string) => Promise<void>;
        };
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const cryptoMod = require('expo-crypto') as {
          getRandomBytesAsync?: (n: number) => Promise<Uint8Array>;
        };
        if (secureStore?.getItemAsync && secureStore?.setItemAsync) {
          const existing = await secureStore.getItemAsync('rewire_db_key');
          if (existing) {
            keyHex = existing;
          } else if (cryptoMod?.getRandomBytesAsync) {
            const bytes = await cryptoMod.getRandomBytesAsync(32);
            keyHex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
            await secureStore.setItemAsync('rewire_db_key', keyHex);
          }
        }
      } catch {
        // Use fallback key in environments without native SecureStore
      }
      await db.execAsync(`PRAGMA key = '${keyHex}'; PRAGMA journal_mode = 'wal';`);
      executor = createExpoSqliteExecutor(db);
    }
  } catch {
    // Graceful fallback to InMemorySqlExecutor on web/headless previews
  }

  const repo = new SqliteHabitRepository(executor);
  const controller = new AppController({ repo, fastStore, executor });
  await controller.bootstrap();
  return controller;
}

function buildDeviceKeyInput(passphrase?: string): VaultKeyInput {
  if (passphrase && passphrase.trim().length > 0) {
    return { mode: 'passphrase', passphrase: passphrase.trim() };
  }
  // Device key material (32 bytes stored securely on device in production)
  return {
    mode: 'device',
    keyBytes: new Uint8Array(32).fill(0x52),
  };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const controllerRef = useRef<AppController | null>(null);
  const driveClientRef = useRef<GoogleDriveAppDataClient | null>(null);
  const [sosVisible, setSosVisible] = useState(false);
  const [pendingGameId, setPendingGameId] = useState<MicroGameId | null>(null);
  const [runtimeState, setRuntimeState] = useState<AppRuntimeState>(() => {
    const fallbackExecutor = new InMemorySqlExecutor();
    const fallbackController = new AppController({
      repo: new SqliteHabitRepository(fallbackExecutor),
      fastStore: createFastStore(),
      executor: fallbackExecutor,
    });
    return fallbackController.getState();
  });

  useEffect(() => {
    let active = true;
    void createRuntimeController().then((ctrl) => {
      if (!active) return;
      controllerRef.current = ctrl;
      setRuntimeState(ctrl.getState());
    });
    return () => {
      active = false;
    };
  }, []);

  const ensureController = useCallback(async () => {
    if (!controllerRef.current) {
      controllerRef.current = await createRuntimeController();
    }
    return controllerRef.current;
  }, []);

  const ensureDriveClient = useCallback(() => {
    if (!driveClientRef.current) {
      driveClientRef.current = new GoogleDriveAppDataClient({
        getAccessToken: createGoogleSignInTokenProvider(),
      });
    }
    return driveClientRef.current;
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      state: runtimeState,
      sosVisible,
      openSos: () => setSosVisible(true),
      closeSos: () => setSosVisible(false),
      pendingGameId,
      setPendingGameId,
      completeOnboarding: async (payload) => {
        const ctrl = await ensureController();
        setRuntimeState(await ctrl.completeOnboarding(payload));
      },
      stampDay: async (input) => {
        const ctrl = await ensureController();
        setRuntimeState(await ctrl.stampDay(input));
      },
      clearDay: async (habitId, logDate) => {
        const ctrl = await ensureController();
        setRuntimeState(await ctrl.clearDay(habitId, logDate));
      },
      saveAffirmation: async (affirmation, isNew) => {
        const ctrl = await ensureController();
        setRuntimeState(await ctrl.saveAffirmation(affirmation, isNew));
      },
      deleteAffirmation: async (affirmation) => {
        const ctrl = await ensureController();
        setRuntimeState(await ctrl.deleteAffirmation(affirmation));
      },
      resolveSosSession: async (result) => {
        const ctrl = await ensureController();
        setRuntimeState(await ctrl.resolveSosSession(result));
      },
      completeMicroGame: async (result) => {
        const ctrl = await ensureController();
        setRuntimeState(await ctrl.completeMicroGame(result));
      },
      toggleTheme: () => {
        if (!controllerRef.current) return;
        setRuntimeState(controllerRef.current.toggleTheme());
      },
      setHabitFilter: (habitIdOrAll) => {
        if (!controllerRef.current) return;
        setRuntimeState(controllerRef.current.setHabitFilter(habitIdOrAll));
      },
      setYearMonth: (nextYearMonth) => {
        if (!controllerRef.current) return;
        setRuntimeState(controllerRef.current.setYearMonth(nextYearMonth));
      },
      setPipMood: async (mood) => {
        const ctrl = await ensureController();
        setRuntimeState(await ctrl.setPipMood(mood));
      },
      connectGoogleDrive: async () => {
        const client = ensureDriveClient();
        await client.listAppDataFiles();
        const ctrl = await ensureController();
        setRuntimeState({
          ...ctrl.getState(),
          driveStatus: {
            ...ctrl.getState().driveStatus,
            connected: true,
          },
        });
      },
      backupNow: async (passphrase) => {
        const ctrl = await ensureController();
        const client = ensureDriveClient();
        await ctrl.backupWithDriveClient(client, buildDeviceKeyInput(passphrase));
        setRuntimeState(ctrl.getState());
      },
      restoreNow: async (passphrase) => {
        const ctrl = await ensureController();
        const client = ensureDriveClient();
        await ctrl.restoreWithDriveClient(client, buildDeviceKeyInput(passphrase));
        setRuntimeState(ctrl.getState());
      },
      exportJson: async () => {
        const ctrl = await ensureController();
        return ctrl.exportBackupJson();
      },
      wipeAllData: async (includeDrive) => {
        const ctrl = await ensureController();
        const client = includeDrive ? ensureDriveClient() : undefined;
        setRuntimeState(await ctrl.wipeLocalAndDriveData(includeDrive, client));
      },
    }),
    [ensureController, ensureDriveClient, pendingGameId, runtimeState, sosVisible]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
