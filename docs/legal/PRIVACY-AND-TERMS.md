# Rewire Canvas — Zero-Server Privacy Policy, Terms of Service & In-App Privacy Charter

> **Document Status:** Launch-Ready Legal & Compliance Specification (Version 1.0)  
> **Applies To:** *Rewire Canvas* (iOS & Android Mobile Application)  
> **Architecture Baseline:** Expo SDK 54/55 · Local SQLCipher (`expo-sqlite`) + `react-native-mmkv` · Optional User-Owned Google Drive `appDataFolder` (`drive.appdata`) · Zero Developer Servers  
> **Counsel Note:** Replace bracketed metadata placeholders (`[Developer Legal Entity]`, `[Contact Email]`, `[Jurisdiction]`, `[Effective Date]`) prior to App Store / Google Play submission.

---

## Document Metadata & Entity Placeholders

| Field | Value to Fill Before Store Submission |
| :--- | :--- |
| **Product Name** | Rewire Canvas |
| **Legal Entity / Developer** | `[Developer / Studio Legal Entity Name]` |
| **Privacy & Legal Contact** | `[privacy@rewirecanvas.app]` |
| **Governing Jurisdiction** | `[State / Country of Incorporation]` |
| **Effective Date** | `[YYYY-MM-DD]` |
| **Minimum Age Requirement** | `13+` (or `16+` in EEA/UK without verifiable parental consent) |

---

## Part 1: In-App "Privacy Promise" Screen Copy (Warm, Non-Legalese)

> Designed for **Screen 1 (Onboarding: "Your Private Studio")** and **Screen 7 ("Privacy & Backup Vault")**, voiced alongside **Pip the Brush-Fox**.

### 1.1 Onboarding & Vault "Privacy Promise" (4-Bullet Charter)

**Headline:** *Your mind. Your canvas. Zero servers.*  
**Subheadline:** *Rewire Canvas was built on a simple rule: your habits, urges, and voice notes belong strictly to you—never on our servers.*

- **1. Locked on Your Phone, Not Our Cloud:** Every Tick (`✓`), Cross (`✗`), trigger note, doodle, and voice affirmation stays inside an encrypted database (`SQLCipher`) right on your device. We literally run **zero developer servers**—so there is no central database to leak, hack, or sell.
- **2. Backup Only to Your Own Google Drive:** If you want cloud backup, your phone encrypts your snapshot (`AES-256-GCM`) and saves it inside your personal, hidden Google Drive `appDataFolder`. Rewire Canvas cannot see your other Drive files, and we never see your backup.
- **3. Zero Trackers, Zero Ads, Zero Creepiness:** We never bundle ad networks, third-party behavioral analytics, or cross-app tracking SDKs. We don't even ask for an email or password to start painting your canvas.
- **4. Discreet by Design & Deletable in One Tap:** Turn on Biometric/PIN Lock or switch to a discreet app icon (*"Canvas Notes"*). Want a clean slate? Wipe your local data and purge your Google Drive backup folder with a single tap anytime.

### 1.2 Privacy Vault Live Readout & Consent Micro-Copy

| UI Surface | Exact Copy |
| :--- | :--- |
| **Live Vault Status Card** | `🔒 100% Local-First Storage · Developer Server Data: 0 Bytes · Account / Tracking ID: None` |
| **Google Drive Connect Modal** | **"Back up to your own Drive?"** Rewire Canvas requests the restricted `drive.appdata` permission—a hidden folder only this app can touch. We cannot read your Google Docs, Photos, or My Drive files, and your habit data is encrypted before it leaves your phone. |
| **Zero-Knowledge Passphrase Toggle** | **"Add a Recovery Passphrase (Recommended)"** Encrypts your Drive backup with a key only you know. *Important: Because we never store your passphrase or copies of your data, we cannot recover your backup if you forget this phrase.* |
| **1-Tap Nuke Switch Confirmation** | **"Erase everything permanently?"** This deletes all local habit logs, voice memos, doodles, and (if connected) removes your encrypted backup from your Google Drive `appDataFolder`. Because we keep zero server copies, this cannot be undone. |

---

## Part 2: Store-Ready Privacy Policy (Plain English + Legal Standard)

**Effective Date:** `[YYYY-MM-DD]`  
**Developer:** `[Developer / Studio Legal Entity Name]` ("we," "us," or "our")  
**App:** Rewire Canvas (iOS and Android)  
**Contact:** `[privacy@rewirecanvas.app]`

### 2.1 Our Core Guarantee: Zero Developer Server Architecture

Rewire Canvas is architected from the ground up as a **local-first, zero-server application**. Many habit, sobriety, and recovery apps store your private struggles, relapse logs, and confessions on developer-operated cloud databases—creating severe breach risks (as demonstrated by high-profile industry incidents such as the 2026 QUITTR unsecured Firebase leak that exposed ~600,000 user records, including ~100,000 minors).

We eliminate that risk architecturally:
- **We operate no backend database or user-account servers** for habit, addiction, affirmation, or reflection data.
- **We never require an account, email address, phone number, or username** to use Rewire Canvas.
- **We never receive, transmit, inspect, sell, rent, or share** your habit tracks, Tick (`✓`) / Cross (`✗`) calendar logs, trigger tags, personal affirmations, finger-doodles, voice memos, or urge-surfing sessions.

### 2.2 Data Created by You & Where It Lives

All personal data you create inside Rewire Canvas falls into the following categories and resides **exclusively on your device** (and optionally inside your personal Google Drive backup if you turn backup on):

| Data Category | What It Includes | Where It Is Stored | Encryption & Access Control |
| :--- | :--- | :--- | :--- |
| **Habit & Calendar Logs** | Habit titles (e.g., porn-free, focus/anti-procrastination, smoking, custom), daily `✓` / `✗` status, optional urge intensity (1–5), trigger tags (e.g., boredom, stress, late night), and optional reflection notes | On-device `expo-sqlite` database (`rewire.db`) in WAL mode | Encrypted at rest via **SQLCipher** using a 256-bit key stored in your device's hardware-backed **iOS Keychain / Secure Enclave** or **Android Keystore** (`expo-secure-store`) |
| **Personal Affirmations & Finger-Doodles** | Written "Why I'm Rewiring" cards, SOS pinned cards, and hand-drawn canvas doodles | On-device `expo-sqlite` + app sandbox storage | Encrypted at rest via SQLCipher / OS app sandbox |
| **Voice Affirmation Recordings** | Offline `.m4a` voice memos recorded by you via the microphone for your Affirmations Vault and SOS Urge Shield | On-device sandbox (`FileSystem.documentDirectory/affirmations/`) | Stored strictly locally inside the OS-protected app sandbox; never uploaded to our servers. Microphone permission is requested **only** when you tap Record |
| **Urge-Surfing & Companion State** | Micro-game session outcomes (`surfed` / `paused`), Pip companion state, Pigment Drops, unlocked brush/paper themes, and active soundscape mixer preferences | On-device `expo-sqlite` and `react-native-mmkv` | Stored locally on-device; zero external transmission |

### 2.3 Optional User-Owned Google Drive Backup (`drive.appdata`)

Google Drive backup is **100% optional** and disabled by default. Rewire Canvas works indefinitely offline without ever connecting a Google account.

If you explicitly choose to enable Backup:
1. **Limited Non-Sensitive Scope:** We request only the Google OAuth scope `https://www.googleapis.com/auth/drive.appdata` (`appDataFolder`). This grants access **strictly** to a hidden, app-specific folder inside your own Google Drive quota. Rewire Canvas **cannot** view, list, read, modify, or delete any of your personal Google Drive files, documents, spreadsheets, or photos.
2. **Direct Device-to-Drive Transfer:** Your device communicates directly with Google Drive REST API v3 (`oauth2.googleapis.com` and `googleapis.com/drive/v3`). Your data **never** passes through any server operated by us.
3. **Client-Side Encryption Before Upload:** Before leaving your device, your database snapshot (`rewire_snapshot_v1.enc`) and each voice affirmation file (`memo_<id>.m4a.enc`) are encrypted on-device using **AES-256-GCM** (with a 12-byte random IV and 16-byte authentication tag).
   - **Device-Keyed Mode:** Protected by a hardware-keystore-backed 256-bit backup key.
   - **Zero-Knowledge Passphrase Mode (Recommended):** Key derived via `PBKDF2-SHA256` (100,000+ iterations) from a recovery phrase you choose, ensuring even inspection of the encrypted file in Google Drive reveals zero plaintext habit or audio content.
4. **How to Disconnect or Purge:** At any time in **Privacy Vault**, you can tap **Revoke & Purge Drive Backup** to delete the encrypted files inside your `appDataFolder` and revoke the app's OAuth token (`GoogleSignin.revokeAccess()`). You may also revoke access anytime via your Google Account Permissions settings.

### 2.4 Zero Third-Party Analytics, Ads & Cross-App Tracking

To keep our **"Data Not Collected"** pledge strictly truthful and auditable:
- **Zero Behavioral Analytics SDKs:** Rewire Canvas does **not** bundle Google/Firebase Analytics, Mixpanel, Amplitude, PostHog, Segment, AppsFlyer, or Sentry auto-breadcrumbs. We do not log events such as what habit you track, when you relapse, or how often you open the SOS Urge Shield.
- **Zero Advertising & Cross-App Tracking:** We display no third-party ads and do not collect Apple IDFA, Google AAID, device fingerprints, precise location, contacts, or cross-app usage identifiers.

### 2.5 Optional Store Purchases & Static Asset Downloads

- **Optional Studio Supporter Pass (In-App Purchases):** Core tracking, SOS Urge Shield, Affirmations Vault, Soundscapes, Micro-Games, and Local/Google Drive backup are **Free Forever**. If you voluntarily purchase an optional **Studio Supporter Pass** (cosmetic canvas themes, brush packs, Pip outfits, bonus sleep audio, or "Sponsor a Recovery Buddy"), payment processing and receipt validation are handled directly by **Apple App Store (StoreKit)** or **Google Play Billing** (and, if used for cross-platform entitlement sync, anonymous store receipt verification without attaching any habit names, calendar logs, or user PII). We never receive your credit card or billing address.
- **Optional On-Demand Theme/Audio Packs:** If you choose to download optional bonus art brushes or sleep soundscape packs, your device performs a standard read-only HTTPS GET request for the static asset bundle without sending habit logs, account identifiers, or behavioral payloads.
- **Optional Crash Diagnostics:** Rewire Canvas relies on **OS-level opt-in crash reporting** (Apple App Store Connect / Google Play Console), which users control at the operating system level and which contains zero habit database contents.

### 2.6 Privacy-Safe Art Card Sharing

If you choose to tap **Share Monthly Painted Canvas Art Card**, the app renders a PNG image locally on your device containing your painted artwork, Pip companion pose, and a neutral default caption (e.g., *"27 Days of Focus & Clarity"*). Sensitive habit titles (such as porn recovery or smoking) are **hidden by default** so you never accidentally leak private context on social media. Nothing is uploaded until and unless you share the exported image via your phone's native share sheet.

### 2.7 Minor Safety, COPPA & Age-Appropriate Protections

Rewire Canvas is intended for users aged **13 and older** (or **16 and older** in the European Economic Area and United Kingdom, unless permitted by applicable local law).
- We do not knowingly collect, solicit, or store personal data from children under 13 (or 16 in the EEA/UK) on any server—because we operate **no user-data servers**.
- Because we run no behavioral profiling, no social feed of minors, and no cloud database of recovery logs, minors who use the app locally cannot have personal recovery confessions exposed in a server breach.
- We encourage minors dealing with severe compulsive behaviors to involve a trusted parent, guardian, school counselor, or healthcare professional.

### 2.8 Your Rights Under GDPR, CCPA/CPRA & Global Privacy Laws

Even though we do not hold your personal data on our servers, Rewire Canvas gives you full technical control aligned with **GDPR** (Articles 5, 15, 17, 20, 25) and **CCPA/CPRA**:
- **Right of Access & Portability:** View all stored data directly in-app and export a complete machine-readable **JSON backup** or printable **PDF/PNG Art Journal** anytime via **Privacy Vault**.
- **Right to Erasure ("Right to be Forgotten"):** Tap **Wipe All Local & Drive Data** in Privacy Vault to permanently erase the local SQLCipher database, MMKV store, `.m4a` voice memos, and connected Google Drive `appDataFolder` snapshots.
- **No Sale or Sharing (CCPA/CPRA):** We do **not** sell or share personal information for cross-context behavioral advertising, nor do we process sensitive personal information on developer servers.
- **Privacy by Design & Default (GDPR Art. 25):** Local encrypted storage and zero telemetry are enabled by default before you ever tap a button.

### 2.9 Changes to This Policy & Contact

If we ever update this Privacy Policy (for example, to reflect new OS store requirements), we will update the Effective Date above and surface a plain-English summary inside the app's Privacy Vault. We will **never** introduce hidden server telemetry or break our Zero-Server habit-data guarantee without explicit, opt-in consent in a major version notice.

Questions or privacy inquiries? Contact us at **`[privacy@rewirecanvas.app]`**.

---

## Part 3: App Store & Google Play Compliance Mapping (Pre-Launch Audit)

### 3.1 Apple App Store Privacy Nutrition Label

| Apple Privacy Declaration | Value | Engineering Verification Rationale |
| :--- | :--- | :--- |
| **Primary Label** | **`Data Not Collected`** | All habit logs, affirmations, voice memos, and companion state remain strictly on-device (`expo-sqlite` + `mmkv`). |
| **Why `drive.appdata` Qualifies** | Exempt / User-Controlled Storage | User-initiated encrypted backups travel directly from the user's device to the user's own personal Google Drive `appDataFolder` via Google OAuth—never touching developer servers or third-party analytics endpoints. |
| **Purchases (`Studio Supporter Pass`)** | StoreKit Local / Non-Linked | Do **not** link transaction receipts to user emails, custom user IDs, or habit metadata. If RevenueCat is used, configure anonymous app user IDs without custom attributes and verify App Store Connect disclosure (`Purchases` only if receipt IDs are stored off-device by a processor; otherwise keep strict on-device StoreKit 2 validation to preserve pure **`Data Not Collected`**). |
| **Pre-Submission Dependency Check** | Mandatory Binary Audit | Before submitting, audit `package.json` and native pods/Gradle dependencies to confirm zero transitive analytics SDKs (e.g., disable any default Expo/React Native telemetry flags). |

### 3.2 Google Play Data Safety Form Mapping

| Google Play Data Safety Question | Exact Selection / Answer | Notes for Reviewer / Store Listing |
| :--- | :--- | :--- |
| **Does your app collect or share any of the required user data types?** | **No** (if StoreKit/Play Billing-only & static local/Drive storage) — or disclose *App info / Purchase history* **only** if a third-party IAP processor stores Play tokens off-device. | Habit logs, audio recordings, and personal affirmations are **not collected** by the developer. |
| **Data Shared with Third Parties** | **None** | Zero ad SDKs, zero analytics SDKs, zero data brokers. |
| **Optional Google Drive Cloud Backup Disclosure** | Explain clearly in store privacy link & app description | Data sent to `drive.appdata` goes exclusively from the user's device to the user's own Google Drive account, encrypted client-side with AES-256-GCM. |
| **Is all user data encrypted in transit?** | **Yes** | All optional Google OAuth / Drive API v3 and Play Billing calls use HTTPS/TLS, plus client-side AES-256-GCM payload encryption. |
| **Do you provide a way for users to request that their data is deleted?** | **Yes (In-App Instant Wipe)** | Users can wipe all local data and purge `appDataFolder` backups directly inside **Privacy Vault** with zero support ticket required. |
| **Google OAuth Verification Track** | **Brand Verification Only** (`drive.appdata` is **Non-Sensitive**) | Avoids annual CASA Tier 2/3 security audit while removing the "Unverified App" screen. |

---

## Part 4: Terms of Service

**Effective Date:** `[YYYY-MM-DD]`  
**Developer:** `[Developer / Studio Legal Entity Name]`  
**Contact:** `[privacy@rewirecanvas.app]`

### 4.1 Acceptance of Terms
By downloading or using **Rewire Canvas**, you agree to these Terms of Service and our Privacy Policy above. If you do not agree, do not use the app. You must be at least **13 years old** (or **16** where required by local law, such as the EEA/UK) to use Rewire Canvas.

### 4.2 Wellness & Self-Help Disclaimer (Not Medical or Psychiatric Advice)
**Rewire Canvas is a personal self-reflection, habit-tracking, mindfulness, and creative journaling tool.**
- It is **not** a medical device, healthcare provider, psychotherapy service, or clinical addiction treatment program.
- Nothing in the app—including habit presets, Tick (`✓`) / Cross (`✗`) calendars, companion dialogue from Pip, breathing timers, audio soundscapes, or urge-surfing micro-games—constitutes medical, psychological, or psychiatric diagnosis, advice, or treatment.
- **Crisis & Emergency Notice:** If you are experiencing severe mental health distress, suicidal thoughts, clinical substance withdrawal, or an acute medical emergency, stop using the app and immediately contact your local emergency services or a qualified crisis hotline (e.g., **988** in the US/Canada, **111/999** in the UK, or your local emergency number).

### 4.3 Your Data Ownership & Backup Responsibility (Zero-Recovery Reality)
- **You Own 100% of Your Content:** Every habit entry, affirmation card, finger-doodle, voice memo, and painted monthly canvas belongs solely to you.
- **No Developer Copies or Key Escrow:** Because Rewire Canvas operates with **zero developer servers** and never stores your SQLCipher device key, Google Drive tokens, or Mode B zero-knowledge recovery passphrase:
  1. You are solely responsible for enabling and maintaining backups (either via your optional Google Drive `appDataFolder` sync or manual JSON exports).
  2. **If you uninstall the app, lose/reset your device without a backup, delete your Google Drive `appDataFolder`, or forget your zero-knowledge recovery passphrase, we cannot decrypt, restore, or recover your data under any circumstances.**

### 4.4 Acceptable Use & Intellectual Property
- **Your License:** We grant you a personal, non-exclusive, non-transferable, revocable license to use Rewire Canvas on devices you own or control for personal, non-commercial wellness use.
- **Our IP:** The Rewire Canvas name, painterly UI shaders, original illustrations, *Pip the Brush-Fox* character art, bundled soundscapes, and micro-game designs remain the intellectual property of `[Developer / Studio Legal Entity Name]`.
- **Your Shared Art Cards:** You are free to save, print, and share your exported *Monthly Painted Canvas Art Cards* and personal journal exports on social media or privately. You may not extract, repackage, or resell the app's bundled audio stems, shaders, or character assets as standalone commercial products.
- **Prohibited Conduct:** You agree not to reverse-engineer, bypass in-app purchase entitlements, distribute modified binaries, or use the app in violation of applicable laws.

### 4.5 Ethical Monetization & Studio Supporter Pass Terms
Rewire Canvas is committed to **non-predatory, anti-paywall pricing**:
- **Free Forever Core Guarantee:** Core daily Tick/Cross habit tracking (unlimited habits), the SOS Urge Shield, Personal Affirmations Vault (text, doodles, and voice memos), core Soundscapes, all 4 Urge-Surfing Micro-Games, Biometric/PIN Lock, Discreet App Icon, and Local + Google Drive backup are provided **free of charge** and will not be locked behind a paywall for existing core functionality.
- **Optional Studio Supporter Pass:** You may optionally support development and unlock cosmetic/sensory extras (seasonal canvas paper themes, additional brush styles, Pip studio outfits, and bonus sleep soundscapes) via:
  - Monthly Supporter Pass (`$2.99/month`, auto-renewing)
  - Annual Supporter Pass (`$19.99/year`, auto-renewing)
  - Lifetime Studio Pass (`$29.99` one-time purchase, valid for the lifetime of the app)
- **Billing, Auto-Renewal & Cancellation:** All payments are processed by the **Apple App Store** or **Google Play Store**. Subscriptions renew automatically unless canceled at least 24 hours before the end of the current billing period in your Apple ID or Google Play account settings. We cannot cancel or refund store subscriptions directly outside Apple/Google's official refund mechanisms, though we support fair user-requested refunds through those store portals.
- **"Sponsor a Recovery Buddy" Pool:** Where offered, supporter-funded or revenue-allocated Buddy Passes are distributed strictly on an anonymous, randomized, or community-voucher basis without collecting personal hardship stories or identifying recipients on developer servers.

### 4.6 Disclaimers, Limitation of Liability & Governing Law
- **As-Is Service:** To the maximum extent permitted by law, Rewire Canvas is provided *"AS IS"* and *"AS AVAILABLE"* without warranties of uninterrupted availability, device compatibility across all OS updates, or specific behavioral/health outcomes.
- **Limitation of Liability:** To the fullest extent permitted by applicable law, `[Developer / Studio Legal Entity Name]` shall not be liable for any indirect, incidental, consequential, or punitive damages, or for loss of local data resulting from device loss, OS corruption, forgotten recovery passphrases, or third-party cloud provider outages (e.g., Google Drive service interruptions). Total aggregate liability for any claim arising from the app shall not exceed the amount you actually paid us for the app in the twelve (12) months preceding the claim (or USD $30, whichever is greater).
- **Governing Law:** These Terms are governed by the laws of `[State / Country of Incorporation]`, without regard to conflict-of-law principles, except where mandatory local consumer protection laws in your country of residence apply.

### 4.7 Updates & Contact
We may update these Terms from time to time as features evolve. Continued use of Rewire Canvas after an updated effective date constitutes acceptance of the revised Terms. Contact: **`[privacy@rewirecanvas.app]`**.
