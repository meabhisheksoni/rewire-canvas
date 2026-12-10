/**
 * Screen 7: Privacy & Backup Vault (M8 UI)
 *
 * Displays the 4-bullet Privacy Charter, live 0-Byte developer server proof &
 * local SQLite record counts, 1-tap Google Drive `appDataFolder` Sign-In &
 * AES-256-GCM Backup/Restore controls, Export JSON / Wipe Local Data controls,
 * and a full Privacy Policy & Terms of Service reader modal.
 */

import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { PRIVACY_CHARTER_BULLETS } from '../onboarding/onboardingFlow.ts';
import {
  type ThemeMode,
  TYPOGRAPHY_TOKENS,
  getThemePalette,
} from '../../theme/tokens.ts';

export interface LocalVaultStats {
  habitsCount: number;
  dailyLogsCount: number;
  affirmationsCount: number;
  voiceMemosCount: number;
  urgeSessionsCount: number;
}

export interface DriveConnectionStatus {
  connected: boolean;
  accountEmail?: string | null;
  lastSyncEpoch?: number | null;
}

export interface SyncVaultScreenProps {
  themeMode?: ThemeMode;
  localStats: LocalVaultStats;
  driveStatus: DriveConnectionStatus;
  onConnectDrive: () => Promise<void> | void;
  onDisconnectDrive?: () => Promise<void> | void;
  onBackupNow: (passphrase?: string) => Promise<void> | void;
  onRestoreNow: (passphrase?: string) => Promise<void> | void;
  onExportJson: () => Promise<string | void> | string | void;
  onWipeAllData: (includeDrive: boolean) => Promise<void> | void;
}

const PRIVACY_POLICY_SECTIONS = [
  {
    heading: '1. Zero Developer Server Architecture',
    body: 'Rewire Canvas operates zero backend databases and zero user-account servers for habit, addiction, affirmation, or reflection data. We never require an email address, phone number, or username, and we never transmit or inspect your logs.',
  },
  {
    heading: '2. Local Encrypted Storage (SQLCipher + Sandbox)',
    body: 'Habit tracks, daily Tick/Cross calendar logs, trigger notes, affirmations, finger-doodles, voice memos, and Pip companion state live strictly on your device inside an encrypted SQLCipher database (256-bit key in hardware Keystore/Secure Enclave) and OS-protected app sandbox.',
  },
  {
    heading: '3. Optional Google Drive Backup (drive.appdata)',
    body: 'Google Drive backup is 100% optional and disabled by default. When enabled, Rewire Canvas requests strictly the non-sensitive `drive.appdata` scope—a hidden app-only folder. It cannot see your personal Google Docs, Photos, or My Drive files. Snapshots are encrypted client-side with AES-256-GCM before upload.',
  },
  {
    heading: '4. Zero Analytics, Ads & Cross-App Tracking',
    body: 'Rewire Canvas bundles zero behavioral analytics SDKs (no Firebase Analytics, Mixpanel, Amplitude, PostHog, or Sentry auto-breadcrumbs), zero ad networks, and zero IDFA/AAID collection.',
  },
  {
    heading: '5. Your GDPR / CCPA Controls',
    body: 'Export a complete JSON backup anytime or tap Wipe All Local & Drive Data to erase your local database, voice memos, and connected appDataFolder snapshots immediately.',
  },
] as const;

const TERMS_OF_SERVICE_SECTIONS = [
  {
    heading: '1. Wellness & Self-Help Disclaimer (Not Medical Care)',
    body: 'Rewire Canvas is a self-reflection, habit-tracking, and mindfulness studio. It is not a medical device, psychotherapy service, or clinical addiction treatment program. In severe distress or crisis, contact local emergency services or a crisis hotline (e.g., 988 in US/Canada, 111/999 in UK).',
  },
  {
    heading: '2. Data Ownership & Zero-Recovery Reality',
    body: 'You own 100% of your content. Because Rewire Canvas operates with zero developer servers and zero key escrow, we cannot decrypt or recover your backup if you lose your device without a backup or forget your Zero-Knowledge recovery passphrase.',
  },
  {
    heading: '3. Free-Forever Core Guarantee',
    body: 'Core daily Tick/Cross tracking, the SOS Urge Shield, Personal Affirmations Vault, core Soundscapes, Micro-Games, and Local/Google Drive backup remain free forever without paywalls.',
  },
] as const;

export function SyncVaultScreen({
  themeMode = 'daylight',
  localStats,
  driveStatus,
  onConnectDrive,
  onDisconnectDrive,
  onBackupNow,
  onRestoreNow,
  onExportJson,
  onWipeAllData,
}: SyncVaultScreenProps) {
  const palette = getThemePalette(themeMode);
  const [passphrase, setPassphrase] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'privacy' | 'terms'>('privacy');
  const [wipeConfirmArmed, setWipeConfirmArmed] = useState(false);

  const runAction = async (label: string, fn: () => Promise<void> | void) => {
    setIsBusy(true);
    setStatusMessage(null);
    try {
      await fn();
      setStatusMessage(label);
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Vault action failed.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const cleanPassphrase =
    passphrase.trim().length > 0 ? passphrase.trim() : undefined;

  const formattedLastSync = driveStatus.lastSyncEpoch
    ? new Date(driveStatus.lastSyncEpoch).toLocaleString()
    : 'Never synced';

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: palette.paper }]}
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.title, { color: palette.inkPrimary }]}>
        Privacy & Backup Vault
      </Text>
      <Text style={[styles.subtitle, { color: palette.inkSecondary }]}>
        100% local-first ownership. Zero developer servers.
      </Text>

      {/* Live Zero-Server Proof + Local DB Stats */}
      <View
        style={[
          styles.card,
          { backgroundColor: palette.card, borderColor: palette.emerald },
        ]}
      >
        <Text style={[styles.badgeLabel, { color: palette.emerald }]}>
          🔒 100% LOCAL-FIRST STORAGE
        </Text>
        <Text style={[styles.proofLine, { color: palette.inkPrimary }]}>
          Developer Server Data: 0 Bytes · Account / Tracking ID: None
        </Text>
        <View
          style={[
            styles.statsGrid,
            { backgroundColor: palette.parchment },
          ]}
        >
          <Text style={[styles.statItem, { color: palette.inkPrimary }]}>
            Habits: {localStats.habitsCount}
          </Text>
          <Text style={[styles.statItem, { color: palette.inkPrimary }]}>
            Check-ins: {localStats.dailyLogsCount}
          </Text>
          <Text style={[styles.statItem, { color: palette.inkPrimary }]}>
            Affirmations: {localStats.affirmationsCount}
          </Text>
          <Text style={[styles.statItem, { color: palette.inkPrimary }]}>
            Voice Memos: {localStats.voiceMemosCount}
          </Text>
          <Text style={[styles.statItem, { color: palette.inkPrimary }]}>
            Urge Wins: {localStats.urgeSessionsCount}
          </Text>
        </View>
      </View>

      {/* 4-Bullet Privacy Charter */}
      <View
        style={[
          styles.card,
          { backgroundColor: palette.card, borderColor: palette.parchment },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: palette.inkPrimary }]}>
          Our 4-Bullet Privacy Charter
        </Text>
        {PRIVACY_CHARTER_BULLETS.map((item, index) => (
          <View key={item.id} style={styles.charterRow}>
            <Text style={[styles.charterNum, { color: palette.emerald }]}>
              {index + 1}.
            </Text>
            <View style={styles.charterCopy}>
              <Text
                style={[styles.charterHeading, { color: palette.inkPrimary }]}
              >
                {item.title}
              </Text>
              <Text
                style={[styles.charterBody, { color: palette.inkSecondary }]}
              >
                {item.body}
              </Text>
            </View>
          </View>
        ))}
      </View>

      {/* Google Drive appDataFolder Encrypted Backup */}
      <View
        style={[
          styles.card,
          { backgroundColor: palette.card, borderColor: palette.parchment },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: palette.inkPrimary }]}>
          Google Drive Personal Backup (`appDataFolder`)
        </Text>
        <Text style={[styles.helperText, { color: palette.inkSecondary }]}>
          Status:{' '}
          {driveStatus.connected
            ? `Connected (${driveStatus.accountEmail ?? 'Google Account'})`
            : 'Offline Only (Not Connected)'}
        </Text>
        <Text style={[styles.helperText, { color: palette.inkSecondary }]}>
          Scope: Hidden `appDataFolder` only — Rewire Canvas cannot see your
          Drive Docs, Photos, or My Drive files.
        </Text>
        <Text style={[styles.helperText, { color: palette.inkSecondary }]}>
          Last Sync: {formattedLastSync}
        </Text>

        <TextInput
          value={passphrase}
          onChangeText={setPassphrase}
          placeholder="Optional Zero-Knowledge Passphrase (PBKDF2-SHA256)"
          placeholderTextColor={palette.inkSecondary}
          secureTextEntry
          style={[
            styles.input,
            {
              backgroundColor: palette.paper,
              borderColor: palette.parchment,
              color: palette.inkPrimary,
            },
          ]}
        />

        <View style={styles.buttonRow}>
          {!driveStatus.connected ? (
            <Pressable
              disabled={isBusy}
              onPress={() =>
                runAction(
                  'Connected to your private Google Drive appDataFolder.',
                  onConnectDrive
                )
              }
              style={[
                styles.primaryButton,
                { backgroundColor: palette.shieldIndigo },
              ]}
            >
              <Text style={styles.primaryBtnText}>
                Connect Google Drive (App Data Only)
              </Text>
            </Pressable>
          ) : (
            <>
              <Pressable
                disabled={isBusy}
                onPress={() =>
                  runAction('Encrypted snapshot backed up to Drive.', () =>
                    onBackupNow(cleanPassphrase)
                  )
                }
                style={[
                  styles.primaryButton,
                  { backgroundColor: palette.emerald, flex: 1 },
                ]}
              >
                <Text style={styles.primaryBtnText}>Backup Now</Text>
              </Pressable>
              <Pressable
                disabled={isBusy}
                onPress={() =>
                  runAction('Snapshot decrypted & merged cleanly.', () =>
                    onRestoreNow(cleanPassphrase)
                  )
                }
                style={[
                  styles.secondaryButton,
                  { borderColor: palette.emerald, flex: 1 },
                ]}
              >
                <Text
                  style={[styles.secondaryBtnText, { color: palette.emerald }]}
                >
                  Restore & Merge
                </Text>
              </Pressable>
            </>
          )}
        </View>

        {driveStatus.connected && onDisconnectDrive && (
          <Pressable
            disabled={isBusy}
            onPress={() =>
              runAction('Disconnected Google Drive.', onDisconnectDrive)
            }
            style={styles.linkBtn}
          >
            <Text style={[styles.linkText, { color: palette.inkSecondary }]}>
              Disconnect Google Drive
            </Text>
          </Pressable>
        )}
      </View>

      {/* Export, Legal Reader & One-Tap Wipe */}
      <View
        style={[
          styles.card,
          { backgroundColor: palette.card, borderColor: palette.parchment },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: palette.inkPrimary }]}>
          Portability, Legal & Clean Slate
        </Text>

        <View style={styles.stackActions}>
          <Pressable
            disabled={isBusy}
            onPress={() =>
              runAction('JSON backup prepared locally.', async () => {
                await onExportJson();
              })
            }
            style={[
              styles.secondaryButton,
              { borderColor: palette.inkSecondary },
            ]}
          >
            <Text
              style={[styles.secondaryBtnText, { color: palette.inkPrimary }]}
            >
              Export JSON Backup
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setPolicyModalOpen(true)}
            style={[
              styles.secondaryButton,
              { borderColor: palette.inkSecondary },
            ]}
          >
            <Text
              style={[styles.secondaryBtnText, { color: palette.inkPrimary }]}
            >
              Read Privacy Policy & Terms of Service
            </Text>
          </Pressable>

          {!wipeConfirmArmed ? (
            <Pressable
              disabled={isBusy}
              onPress={() => setWipeConfirmArmed(true)}
              style={[
                styles.dangerButton,
                { borderColor: palette.terracotta },
              ]}
            >
              <Text
                style={[styles.dangerBtnText, { color: palette.terracotta }]}
              >
                Wipe All Local & Drive Data
              </Text>
            </Pressable>
          ) : (
            <View
              style={[
                styles.confirmBox,
                {
                  backgroundColor: palette.parchment,
                  borderColor: palette.terracotta,
                },
              ]}
            >
              <Text
                style={[styles.confirmTitle, { color: palette.terracotta }]}
              >
                Erase everything permanently?
              </Text>
              <Text
                style={[styles.helperText, { color: palette.inkSecondary }]}
              >
                Deletes all local SQLCipher records, voice memos, and Drive
                appDataFolder backups. Because we keep zero server copies, this
                cannot be undone.
              </Text>
              <View style={styles.buttonRow}>
                <Pressable
                  onPress={() => setWipeConfirmArmed(false)}
                  style={[
                    styles.secondaryButton,
                    { borderColor: palette.inkSecondary, flex: 1 },
                  ]}
                >
                  <Text
                    style={[
                      styles.secondaryBtnText,
                      { color: palette.inkPrimary },
                    ]}
                  >
                    Cancel
                  </Text>
                </Pressable>
                <Pressable
                  disabled={isBusy}
                  onPress={() => {
                    setWipeConfirmArmed(false);
                    void runAction('All local & Drive data erased.', () =>
                      onWipeAllData(driveStatus.connected)
                    );
                  }}
                  style={[
                    styles.primaryButton,
                    { backgroundColor: palette.terracotta, flex: 1 },
                  ]}
                >
                  <Text style={styles.primaryBtnText}>Confirm Erase</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </View>

      {statusMessage && (
        <Text style={[styles.statusBanner, { color: palette.inkPrimary }]}>
          {statusMessage}
        </Text>
      )}

      {/* Full Privacy Policy & Terms Reader Modal */}
      <Modal
        visible={policyModalOpen}
        animationType="slide"
        onRequestClose={() => setPolicyModalOpen(false)}
      >
        <View style={[styles.modalContainer, { backgroundColor: palette.paper }]}>
          <View
            style={[
              styles.modalHeader,
              { borderBottomColor: palette.parchment },
            ]}
          >
            <Text style={[styles.modalTitle, { color: palette.inkPrimary }]}>
              Legal & Privacy Reader
            </Text>
            <Pressable onPress={() => setPolicyModalOpen(false)}>
              <Text style={[styles.closeLink, { color: palette.emerald }]}>
                Done
              </Text>
            </Pressable>
          </View>

          <View style={styles.tabBar}>
            <Pressable
              onPress={() => setModalTab('privacy')}
              style={[
                styles.tabBtn,
                {
                  backgroundColor:
                    modalTab === 'privacy'
                      ? palette.emerald
                      : palette.parchment,
                },
              ]}
            >
              <Text
                style={{
                  color:
                    modalTab === 'privacy' ? '#FFFDF8' : palette.inkPrimary,
                  fontWeight: '700',
                }}
              >
                Privacy Policy
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setModalTab('terms')}
              style={[
                styles.tabBtn,
                {
                  backgroundColor:
                    modalTab === 'terms' ? palette.emerald : palette.parchment,
                },
              ]}
            >
              <Text
                style={{
                  color: modalTab === 'terms' ? '#FFFDF8' : palette.inkPrimary,
                  fontWeight: '700',
                }}
              >
                Terms of Service
              </Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalBody}>
            {(modalTab === 'privacy'
              ? PRIVACY_POLICY_SECTIONS
              : TERMS_OF_SERVICE_SECTIONS
            ).map((sec) => (
              <View
                key={sec.heading}
                style={[
                  styles.legalCard,
                  {
                    backgroundColor: palette.card,
                    borderColor: palette.parchment,
                  },
                ]}
              >
                <Text
                  style={[styles.legalHeading, { color: palette.inkPrimary }]}
                >
                  {sec.heading}
                </Text>
                <Text
                  style={[styles.legalBody, { color: palette.inkSecondary }]}
                >
                  {sec.body}
                </Text>
              </View>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
    gap: 14,
  },
  title: {
    fontFamily: TYPOGRAPHY_TOKENS.displayFallback,
    fontSize: 26,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 14,
    marginBottom: 4,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  badgeLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  proofLine: {
    fontSize: 14,
    fontWeight: '600',
  },
  statsGrid: {
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  statItem: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  charterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  charterNum: {
    fontSize: 14,
    fontWeight: '700',
  },
  charterCopy: {
    flex: 1,
  },
  charterHeading: {
    fontSize: 14,
    fontWeight: '700',
  },
  charterBody: {
    fontSize: 13,
    lineHeight: 18,
  },
  helperText: {
    fontSize: 13,
    lineHeight: 18,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryButton: {
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#FFFDF8',
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryButton: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    alignItems: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  dangerButton: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    alignItems: 'center',
  },
  dangerBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  stackActions: {
    gap: 10,
  },
  linkBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  linkText: {
    fontSize: 13,
    textDecorationLine: 'underline',
  },
  confirmBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  confirmTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  statusBanner: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  closeLink: {
    fontSize: 15,
    fontWeight: '700',
  },
  tabBar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  modalBody: {
    padding: 20,
    gap: 12,
  },
  legalCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 6,
  },
  legalHeading: {
    fontSize: 15,
    fontWeight: '700',
  },
  legalBody: {
    fontSize: 13,
    lineHeight: 19,
  },
});
