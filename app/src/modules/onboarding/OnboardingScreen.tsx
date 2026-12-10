/**
 * Screen 1: Zero-Account Onboarding ("Your Private Studio")
 *
 * Warm painterly onboarding cards with zero sign-up wall and instant
 * first-day canvas transition upon completion.
 */

import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  CUSTOM_TRACK_PALETTE,
  ONBOARDING_STEPS,
  type OnboardingCompletionPayload,
  type OnboardingState,
  PRIVACY_CHARTER_BULLETS,
  REWIRE_TRACK_PRESETS,
  configureCustomTrack,
  createInitialOnboardingState,
  finalizeOnboarding,
  getStepMeta,
  getSuggestedAffirmations,
  goToNextOnboardingStep,
  goToPreviousOnboardingStep,
  setCompanionName,
  setFirstAffirmationText,
  togglePresetTrack,
  validateOnboardingStep,
} from './onboardingFlow.ts';
import {
  type ThemeMode,
  TYPOGRAPHY_TOKENS,
  getThemePalette,
} from '../../theme/tokens.ts';

export interface OnboardingScreenProps {
  themeMode?: ThemeMode;
  initialState?: OnboardingState;
  onComplete: (payload: OnboardingCompletionPayload) => void | Promise<void>;
}

export function OnboardingScreen({
  themeMode = 'daylight',
  initialState,
  onComplete,
}: OnboardingScreenProps) {
  const palette = getThemePalette(themeMode);
  const [state, setState] = useState<OnboardingState>(
    () => initialState ?? createInitialOnboardingState()
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const stepMeta = getStepMeta(state.currentStep);
  const suggestions = useMemo(() => getSuggestedAffirmations(state), [state]);

  const handleNext = async () => {
    if (state.currentStep < 4) {
      const result = goToNextOnboardingStep(state);
      if (result.error) {
        setErrorMsg(result.error);
        return;
      }
      setErrorMsg(null);
      setState(result.state);
      return;
    }

    const validation = validateOnboardingStep(state, 4);
    if (!validation.valid) {
      setErrorMsg(validation.error);
      return;
    }

    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const payload = finalizeOnboarding(state);
      await onComplete(payload);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not finish studio setup.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBack = () => {
    setErrorMsg(null);
    setState((prev) => goToPreviousOnboardingStep(prev));
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: palette.paper }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* Zero-account trust pill */}
      <View
        style={[
          styles.zeroAccountPill,
          { backgroundColor: palette.parchment, borderColor: palette.emerald },
        ]}
      >
        <Text style={[styles.zeroAccountText, { color: palette.inkPrimary }]}>
          ZERO ACCOUNT WALL · 0 BYTES ON SERVERS
        </Text>
      </View>

      {/* Step progress dots */}
      <View style={styles.stepRow}>
        {ONBOARDING_STEPS.map((item) => {
          const active = item.step === state.currentStep;
          const done = item.step < state.currentStep;
          return (
            <View
              key={item.id}
              style={[
                styles.stepPill,
                {
                  backgroundColor: active
                    ? palette.emerald
                    : done
                    ? palette.sage
                    : palette.parchment,
                },
              ]}
            />
          );
        })}
      </View>

      <Text style={[styles.stepCounter, { color: palette.inkSecondary }]}>
        Step {state.currentStep} of 4
      </Text>
      <Text style={[styles.heading, { color: palette.inkPrimary }]}>
        {stepMeta.title}
      </Text>
      <Text style={[styles.subheading, { color: palette.inkSecondary }]}>
        {stepMeta.subtitle}
      </Text>

      {/* Step 1: Privacy Promise */}
      {state.currentStep === 1 && (
        <View
          style={[
            styles.card,
            { backgroundColor: palette.card, borderColor: palette.parchment },
          ]}
        >
          {PRIVACY_CHARTER_BULLETS.map((bullet, idx) => (
            <View
              key={bullet.id}
              style={[
                styles.bulletRow,
                idx < PRIVACY_CHARTER_BULLETS.length - 1 && {
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: palette.parchment,
                },
              ]}
            >
              <View
                style={[
                  styles.bulletBadge,
                  { backgroundColor: palette.emerald },
                ]}
              >
                <Text style={styles.bulletBadgeText}>{idx + 1}</Text>
              </View>
              <View style={styles.bulletTextWrap}>
                <Text
                  style={[styles.bulletTitle, { color: palette.inkPrimary }]}
                >
                  {bullet.title}
                </Text>
                <Text
                  style={[styles.bulletBody, { color: palette.inkSecondary }]}
                >
                  {bullet.body}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Step 2: Pick Rewire Tracks */}
      {state.currentStep === 2 && (
        <View style={styles.sectionStack}>
          {REWIRE_TRACK_PRESETS.map((preset) => {
            const selected = state.selectedPresets.includes(preset.category);
            return (
              <Pressable
                key={preset.id}
                onPress={() => {
                  setErrorMsg(null);
                  setState((prev) => togglePresetTrack(prev, preset.category));
                }}
                style={[
                  styles.trackCard,
                  {
                    backgroundColor: palette.card,
                    borderColor: selected ? preset.colorHex : palette.parchment,
                    borderWidth: selected ? 2 : 1,
                  },
                ]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected }}
              >
                <View
                  style={[
                    styles.pigmentSwatch,
                    { backgroundColor: preset.colorHex },
                  ]}
                />
                <View style={styles.trackTextWrap}>
                  <Text
                    style={[styles.trackTitle, { color: palette.inkPrimary }]}
                  >
                    {preset.title}
                  </Text>
                  <Text
                    style={[styles.trackDesc, { color: palette.inkSecondary }]}
                  >
                    {preset.description}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.trackCheck,
                    {
                      color: selected ? preset.colorHex : palette.inkSecondary,
                    },
                  ]}
                >
                  {selected ? '✓' : '○'}
                </Text>
              </Pressable>
            );
          })}

          <View
            style={[
              styles.card,
              {
                backgroundColor: palette.card,
                borderColor: state.customTrackEnabled
                  ? state.customTrackColorHex
                  : palette.parchment,
                borderWidth: state.customTrackEnabled ? 2 : 1,
              },
            ]}
          >
            <Pressable
              onPress={() => {
                setErrorMsg(null);
                setState((prev) =>
                  configureCustomTrack(prev, {
                    enabled: !prev.customTrackEnabled,
                  })
                );
              }}
              style={styles.customHeaderRow}
            >
              <Text style={[styles.trackTitle, { color: palette.inkPrimary }]}>
                + Custom Rewire Track
              </Text>
              <Text
                style={[
                  styles.trackCheck,
                  {
                    color: state.customTrackEnabled
                      ? state.customTrackColorHex
                      : palette.inkSecondary,
                  },
                ]}
              >
                {state.customTrackEnabled ? '✓' : '○'}
              </Text>
            </Pressable>

            {state.customTrackEnabled && (
              <View style={styles.customBody}>
                <TextInput
                  value={state.customTrackTitle}
                  onChangeText={(text) => {
                    setErrorMsg(null);
                    setState((prev) =>
                      configureCustomTrack(prev, { title: text })
                    );
                  }}
                  placeholder="e.g., No Late-Night Scrolling"
                  placeholderTextColor={palette.inkSecondary}
                  maxLength={40}
                  style={[
                    styles.input,
                    {
                      backgroundColor: palette.paper,
                      borderColor: palette.parchment,
                      color: palette.inkPrimary,
                    },
                  ]}
                />
                <View style={styles.swatchRow}>
                  {CUSTOM_TRACK_PALETTE.map((hex) => {
                    const active = state.customTrackColorHex === hex;
                    return (
                      <Pressable
                        key={hex}
                        onPress={() =>
                          setState((prev) =>
                            configureCustomTrack(prev, { colorHex: hex })
                          )
                        }
                        style={[
                          styles.swatchDot,
                          {
                            backgroundColor: hex,
                            borderWidth: active ? 3 : 0,
                            borderColor: palette.inkPrimary,
                          },
                        ]}
                      />
                    );
                  })}
                </View>
              </View>
            )}
          </View>
        </View>
      )}

      {/* Step 3: Name Pip Companion */}
      {state.currentStep === 3 && (
        <View
          style={[
            styles.card,
            { backgroundColor: palette.card, borderColor: palette.parchment },
          ]}
        >
          <View
            style={[
              styles.companionPreview,
              { backgroundColor: palette.parchment },
            ]}
          >
            <Text style={[styles.foxBadge, { color: palette.inkPrimary }]}>
              🦊🎨
            </Text>
            <Text style={[styles.companionQuote, { color: palette.inkPrimary }]}>
              {`"Hi! I'm ${state.companionName.trim() || 'Pip'}. Every Tick paints our shared canvas—and on tough days, I sit calmly with warm tea. Zero guilt, ever."`}
            </Text>
          </View>

          <Text style={[styles.fieldLabel, { color: palette.inkSecondary }]}>
            Companion Name
          </Text>
          <TextInput
            value={state.companionName}
            onChangeText={(text) => {
              setErrorMsg(null);
              setState((prev) => setCompanionName(prev, text));
            }}
            placeholder="Pip"
            placeholderTextColor={palette.inkSecondary}
            maxLength={24}
            style={[
              styles.input,
              {
                backgroundColor: palette.paper,
                borderColor: palette.parchment,
                color: palette.inkPrimary,
              },
            ]}
          />
        </View>
      )}

      {/* Step 4: Write First SOS Affirmation */}
      {state.currentStep === 4 && (
        <View
          style={[
            styles.card,
            { backgroundColor: palette.card, borderColor: palette.parchment },
          ]}
        >
          <Text style={[styles.fieldLabel, { color: palette.inkSecondary }]}>
            Your Personal SOS Reminder (Pinned to Shield)
          </Text>
          <TextInput
            value={state.firstAffirmationText}
            onChangeText={(text) => {
              setErrorMsg(null);
              setState((prev) => setFirstAffirmationText(prev, text));
            }}
            placeholder="Write what calm-you wants urge-you to remember..."
            placeholderTextColor={palette.inkSecondary}
            multiline
            numberOfLines={3}
            maxLength={280}
            style={[
              styles.textArea,
              {
                backgroundColor: palette.paper,
                borderColor: palette.parchment,
                color: palette.inkPrimary,
              },
            ]}
          />

          <Text
            style={[
              styles.fieldLabel,
              { color: palette.inkSecondary, marginTop: 12 },
            ]}
          >
            Or tap a starter note to customize:
          </Text>
          <View style={styles.suggestionList}>
            {suggestions.map((text) => (
              <Pressable
                key={text}
                onPress={() => {
                  setErrorMsg(null);
                  setState((prev) => setFirstAffirmationText(prev, text));
                }}
                style={[
                  styles.suggestionChip,
                  {
                    backgroundColor: palette.parchment,
                    borderColor:
                      state.firstAffirmationText === text
                        ? palette.emerald
                        : palette.parchment,
                  },
                ]}
              >
                <Text
                  style={[styles.suggestionText, { color: palette.inkPrimary }]}
                >
                  {text}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {errorMsg && (
        <Text style={[styles.errorBanner, { color: palette.terracotta }]}>
          {errorMsg}
        </Text>
      )}

      {/* Navigation Footer */}
      <View style={styles.footerRow}>
        {state.currentStep > 1 ? (
          <Pressable
            onPress={handleBack}
            disabled={isSubmitting}
            style={[
              styles.secondaryButton,
              { borderColor: palette.inkSecondary },
            ]}
          >
            <Text
              style={[styles.secondaryBtnText, { color: palette.inkPrimary }]}
            >
              Back
            </Text>
          </Pressable>
        ) : (
          <View />
        )}

        <Pressable
          onPress={handleNext}
          disabled={isSubmitting}
          style={[styles.primaryButton, { backgroundColor: palette.emerald }]}
        >
          <Text style={styles.primaryBtnText}>
            {state.currentStep === 4
              ? isSubmitting
                ? 'Opening Canvas...'
                : 'Open My Canvas →'
              : 'Continue →'}
          </Text>
        </Pressable>
      </View>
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
  },
  zeroAccountPill: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 16,
  },
  zeroAccountText: {
    fontFamily: TYPOGRAPHY_TOKENS.uiFallback,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  stepRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  stepPill: {
    flex: 1,
    height: 6,
    borderRadius: 999,
  },
  stepCounter: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  heading: {
    fontFamily: TYPOGRAPHY_TOKENS.displayFallback,
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 4,
  },
  subheading: {
    fontSize: 15,
    marginBottom: 18,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  sectionStack: {
    gap: 12,
  },
  bulletRow: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 12,
  },
  bulletBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  bulletBadgeText: {
    color: '#FFFDF8',
    fontWeight: '700',
    fontSize: 12,
  },
  bulletTextWrap: {
    flex: 1,
  },
  bulletTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 2,
  },
  bulletBody: {
    fontSize: 13,
    lineHeight: 19,
  },
  trackCard: {
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pigmentSwatch: {
    width: 26,
    height: 26,
    borderRadius: 13,
  },
  trackTextWrap: {
    flex: 1,
  },
  trackTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  trackDesc: {
    fontSize: 13,
    marginTop: 2,
  },
  trackCheck: {
    fontSize: 20,
    fontWeight: '700',
  },
  customHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  customBody: {
    marginTop: 12,
    gap: 10,
  },
  swatchRow: {
    flexDirection: 'row',
    gap: 10,
  },
  swatchDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
  },
  companionPreview: {
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
    alignItems: 'center',
    gap: 8,
  },
  foxBadge: {
    fontSize: 32,
  },
  companionQuote: {
    fontFamily: TYPOGRAPHY_TOKENS.editorialFallback,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
  },
  textArea: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    minHeight: 90,
    textAlignVertical: 'top',
  },
  suggestionList: {
    gap: 8,
  },
  suggestionChip: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  suggestionText: {
    fontFamily: TYPOGRAPHY_TOKENS.editorialFallback,
    fontSize: 13,
    lineHeight: 18,
  },
  errorBanner: {
    marginTop: 12,
    fontSize: 13,
    fontWeight: '600',
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 22,
  },
  secondaryButton: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  secondaryBtnText: {
    fontSize: 15,
    fontWeight: '600',
  },
  primaryButton: {
    borderRadius: 12,
    paddingHorizontal: 22,
    paddingVertical: 13,
  },
  primaryBtnText: {
    color: '#FFFDF8',
    fontSize: 15,
    fontWeight: '700',
  },
});
