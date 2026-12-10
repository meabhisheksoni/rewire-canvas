import React from 'react';
import { View } from 'react-native';
import { useApp } from '../../src/state/AppProvider.tsx';
import { SyncVaultScreen } from '../../src/modules/sync/SyncVaultScreen.tsx';
import { getThemePalette } from '../../src/theme/tokens.ts';

export default function VaultTabScreen() {
  const {
    state,
    connectGoogleDrive,
    backupNow,
    restoreNow,
    exportJson,
    wipeAllData,
  } = useApp();
  const palette = getThemePalette(state.themeMode);

  return (
    <View style={{ flex: 1, backgroundColor: palette.paper, paddingTop: 40 }}>
      <SyncVaultScreen
        themeMode={state.themeMode}
        localStats={state.localStats}
        driveStatus={state.driveStatus}
        onConnectDrive={connectGoogleDrive}
        onBackupNow={backupNow}
        onRestoreNow={restoreNow}
        onExportJson={exportJson}
        onWipeAllData={wipeAllData}
      />
    </View>
  );
}
