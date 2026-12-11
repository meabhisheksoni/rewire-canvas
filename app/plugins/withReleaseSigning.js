const { createRunOncePlugin, withAppBuildGradle } = require('expo/config-plugins');

const SIGNING_MARKER = '// [rewire-release-signing]';

/**
 * Finds the opening and closing brace indices for a Gradle DSL block such as
 * `android { ... }`, `signingConfigs { ... }`, or `release { ... }`, skipping
 * comments and string literals so nested braces cannot confuse matching.
 */
function findBlockBounds(source, headerRegex, searchStart = 0, searchEnd = source.length) {
  const slice = source.slice(searchStart, searchEnd);
  const match = slice.match(headerRegex);
  if (!match || match.index === undefined) {
    throw new Error(`withReleaseSigning: could not locate block matching ${headerRegex}`);
  }

  const headerStart = searchStart + match.index;
  const openBraceIndex = source.indexOf('{', headerStart);
  if (openBraceIndex === -1 || openBraceIndex >= searchEnd) {
    throw new Error(`withReleaseSigning: missing opening brace for ${headerRegex}`);
  }

  let depth = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = openBraceIndex; i < searchEnd; i += 1) {
    const ch = source[i];
    const next = source[i + 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }
    if (inSingleQuote) {
      if (ch === '\\') {
        i += 1;
      } else if (ch === "'") {
        inSingleQuote = false;
      }
      continue;
    }
    if (inDoubleQuote) {
      if (ch === '\\') {
        i += 1;
      } else if (ch === '"') {
        inDoubleQuote = false;
      }
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i += 1;
      continue;
    }
    if (ch === "'") {
      inSingleQuote = true;
      continue;
    }
    if (ch === '"') {
      inDoubleQuote = true;
      continue;
    }
    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return { headerStart, openBraceIndex, closeBraceIndex: i };
      }
    }
  }

  throw new Error(`withReleaseSigning: unbalanced braces for block matching ${headerRegex}`);
}

const SIGNING_CONFIG_RESOLVER = `${SIGNING_MARKER}
def rewireResolveTrimmed = { String name ->
    def envVal = System.getenv(name)?.trim()
    if (envVal) return envVal
    def propVal = findProperty(name)?.toString()?.trim()
    return propVal ?: null
}
def rewireResolveSecret = { String name ->
    def envVal = System.getenv(name)
    if (envVal != null && !envVal.isEmpty()) return envVal
    def propVal = findProperty(name)?.toString()
    return (propVal != null && !propVal.isEmpty()) ? propVal : null
}
def rewireUploadStoreFile = rewireResolveTrimmed('REWIRE_UPLOAD_STORE_FILE')
def rewireUploadStorePassword = rewireResolveSecret('REWIRE_UPLOAD_STORE_PASSWORD')
def rewireUploadKeyAlias = rewireResolveTrimmed('REWIRE_UPLOAD_KEY_ALIAS')
def rewireUploadKeyPassword = rewireResolveSecret('REWIRE_UPLOAD_KEY_PASSWORD')
def rewireAllowDebugSigning = (rewireResolveTrimmed('REWIRE_BUILD_ALLOW_DEBUG_SIGNING') ?: 'false').equalsIgnoreCase('true')
def rewireHasReleaseKeystore = rewireUploadStoreFile != null
def rewireResolvedStoreFile = rewireHasReleaseKeystore ? file(rewireUploadStoreFile) : null
def rewireIsBundleReleaseRequested = gradle.startParameter.taskNames.any {
    def task = it.toLowerCase()
    task == 'bundlerelease' || task.endsWith(':bundlerelease') || task == 'bundle' || task.endsWith(':bundle')
}
`;

const RELEASE_SIGNING_CONFIG_BLOCK = `        release {
            if (rewireHasReleaseKeystore) {
                storeFile rewireResolvedStoreFile
                storePassword rewireUploadStorePassword
                keyAlias rewireUploadKeyAlias
                keyPassword rewireUploadKeyPassword
            }
        }
`;

const TASK_GRAPH_GUARD = `
// [rewire-release-signing-guard]
gradle.taskGraph.whenReady { taskGraph ->
    def rewireTaskNames = taskGraph.allTasks.collect { it.name.toLowerCase() }
    def rewireIsBundleRelease = rewireTaskNames.any {
        it == 'bundlerelease' || it == 'packagereleasebundle' || it == 'signreleasebundle'
    }
    def rewireIsApkRelease = rewireTaskNames.any {
        it == 'assemblerelease' || it == 'packagerelease' || it == 'validatesigningrelease'
    }

    if (rewireIsBundleRelease && !rewireHasReleaseKeystore) {
        throw new GradleException(
            'Play Store bundleRelease requires a production upload keystore and never allows debug.keystore. ' +
            'Set REWIRE_UPLOAD_STORE_FILE, REWIRE_UPLOAD_STORE_PASSWORD, REWIRE_UPLOAD_KEY_ALIAS, and ' +
            'REWIRE_UPLOAD_KEY_PASSWORD (environment variables or Gradle properties). See docs/legal/PLAY-STORE-RELEASE.md.'
        )
    }

    if (rewireIsApkRelease && !rewireHasReleaseKeystore && !rewireAllowDebugSigning) {
        throw new GradleException(
            'Release APK builds require a production upload keystore (REWIRE_UPLOAD_STORE_FILE, ' +
            'REWIRE_UPLOAD_STORE_PASSWORD, REWIRE_UPLOAD_KEY_ALIAS, REWIRE_UPLOAD_KEY_PASSWORD). ' +
            'For local/CI direct-install debug-signed preview APKs only, set REWIRE_BUILD_ALLOW_DEBUG_SIGNING=true.'
        )
    }

    if ((rewireIsBundleRelease || rewireIsApkRelease) && rewireHasReleaseKeystore) {
        if (rewireResolvedStoreFile == null || !rewireResolvedStoreFile.exists()) {
            throw new GradleException(
                "REWIRE_UPLOAD_STORE_FILE does not exist at path: \${rewireUploadStoreFile}"
            )
        }
        if (!rewireUploadStorePassword || !rewireUploadKeyAlias || !rewireUploadKeyPassword) {
            throw new GradleException(
                'REWIRE_UPLOAD_STORE_FILE is configured, so REWIRE_UPLOAD_STORE_PASSWORD, ' +
                'REWIRE_UPLOAD_KEY_ALIAS, and REWIRE_UPLOAD_KEY_PASSWORD must all be provided.'
            )
        }
    }
}
`;

/**
 * Applies production upload-keystore signing configuration and Play Store `.aab`
 * safety checks to `android/app/build.gradle` idempotently.
 */
function applyReleaseSigningGradle(contents) {
  if (contents.includes(SIGNING_MARKER)) {
    return contents;
  }

  let updated = contents;

  // 1. Insert env/property resolver block immediately before `android {`.
  const initialAndroid = findBlockBounds(updated, /^[ \t]*android\s*\{/m);
  const androidLineStart = initialAndroid.headerStart;
  updated =
    updated.slice(0, androidLineStart) +
    SIGNING_CONFIG_RESOLVER +
    '\n' +
    updated.slice(androidLineStart);

  // 2. Add `signingConfigs.release` inside `android { signingConfigs { ... } }`.
  const androidBlock = findBlockBounds(updated, /^[ \t]*android\s*\{/m);
  const signingConfigsBlock = findBlockBounds(
    updated,
    /^[ \t]*signingConfigs\s*\{/m,
    androidBlock.openBraceIndex + 1,
    androidBlock.closeBraceIndex
  );
  const signingConfigsBody = updated.slice(
    signingConfigsBlock.openBraceIndex + 1,
    signingConfigsBlock.closeBraceIndex
  );
  if (!/^[ \t]*release\s*\{/m.test(signingConfigsBody)) {
    const insertAt = updated.lastIndexOf('\n', signingConfigsBlock.closeBraceIndex) + 1;
    updated =
      updated.slice(0, insertAt) +
      RELEASE_SIGNING_CONFIG_BLOCK +
      updated.slice(insertAt);
  }

  // 3. Configure `buildTypes.release.signingConfig` (never debug.keystore unless explicitly allowed for APK previews).
  const refreshedAndroid = findBlockBounds(updated, /^[ \t]*android\s*\{/m);
  const buildTypesBlock = findBlockBounds(
    updated,
    /^[ \t]*buildTypes\s*\{/m,
    refreshedAndroid.openBraceIndex + 1,
    refreshedAndroid.closeBraceIndex
  );
  const releaseTypeBlock = findBlockBounds(
    updated,
    /^[ \t]*release\s*\{/m,
    buildTypesBlock.openBraceIndex + 1,
    buildTypesBlock.closeBraceIndex
  );

  const releaseBody = updated.slice(
    releaseTypeBlock.openBraceIndex + 1,
    releaseTypeBlock.closeBraceIndex
  );
  const releaseSigningLine =
    'signingConfig((rewireHasReleaseKeystore || !rewireAllowDebugSigning || rewireIsBundleReleaseRequested) ? signingConfigs.release : signingConfigs.debug)';
  const existingSigningLineRegex = /^([ \t]*)signingConfig\s+[^\r\n]+$/m;

  let nextReleaseBody;
  if (existingSigningLineRegex.test(releaseBody)) {
    nextReleaseBody = releaseBody.replace(
      existingSigningLineRegex,
      `$1${releaseSigningLine}`
    );
  } else {
    nextReleaseBody = `\n            ${releaseSigningLine}${releaseBody}`;
  }

  updated =
    updated.slice(0, releaseTypeBlock.openBraceIndex + 1) +
    nextReleaseBody +
    updated.slice(releaseTypeBlock.closeBraceIndex);

  // 4. Append Gradle taskGraph validation guard.
  if (!updated.endsWith('\n')) {
    updated += '\n';
  }
  updated += TASK_GRAPH_GUARD;

  return updated;
}

const withReleaseSigning = (config) =>
  withAppBuildGradle(config, (modConfig) => {
    if (modConfig.modResults.language !== 'groovy') {
      throw new Error(
        `withReleaseSigning only supports Groovy android/app/build.gradle (received: ${modConfig.modResults.language}).`
      );
    }

    modConfig.modResults.contents = applyReleaseSigningGradle(modConfig.modResults.contents);
    return modConfig;
  });

const plugin = createRunOncePlugin(withReleaseSigning, 'rewire-release-signing', '1.0.0');
plugin.applyReleaseSigningGradle = applyReleaseSigningGradle;

module.exports = plugin;
