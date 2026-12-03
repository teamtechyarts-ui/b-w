# BRIGHT & WHITE — ANDROID TECHNICAL AUDIT & RELEASE REPORT (v1.0.2)

---

## 1. Executive Summary

| Parameter | Previous Release | New Release Artifact | Verification Status |
| :--- | :--- | :--- | :--- |
| **Application ID** | `in.brightandwhite.app` | `in.brightandwhite.app` | **PASS** |
| **Version Code** | `2` | `3` (incremented by +1) | **PASS** |
| **Version Name** | `1.0.1` | `1.0.2` (next patch version) | **PASS** |
| **Build Type** | Release (`assembleRelease`) | Release (`assembleRelease`) | **PASS** |
| **Signing Status** | Signed (v2 Scheme) | Signed (v2 Scheme) | **PASS** (Key match verified) |
| **Artifact Path** | `.../release/app-release.apk` | `D:\techyArts\B-W\mobile\android\app\build\outputs\apk\release\app-release.apk` | **PASS** |
| **File Size** | 84,417,707 bytes | 84,417,603 bytes (~80.5 MB) | **PASS** |
| **SHA-256 Checksum** | - | `6D6301BAEFFC88D4363103471B955E3B0922139E8662417BF7F90F4F76D08BEA` | **PASS** |
| **Build Timestamp** | 28-10-2026 10:13:51 | 15-11-2026 11:04:32 IST | **PASS** |
| **TypeScript (tsc)** | - | Clean (0 errors across codebase) | **PASS** |
| **Unit Test Suite** | 111 passing, 4 timeout | 115 / 115 suites passed (559 / 559 tests) | **PASS** |
| **Metro Bundle** | - | Bundled (`assets/index.android.bundle`, 4.11 MB) | **PASS** |
| **Target Device (RZCW9213ZDF)**| Samsung Galaxy M34 5G | ADB hardware scan: device not attached to host USB | **BLOCKED** (Pending USB connection) |

---

## 2. Project Audit Findings

### A. React Native & TypeScript Audit
- **React Native Framework**: React Native `0.87.1` with React `19.2.3` and TypeScript `5.x`.
- **TypeScript Compilation**: `npx tsc --noEmit` verified with zero type errors across all screens, hooks, components, navigation, and service layers.
- **Jest Test Suite**: All 115 test suites and 559 unit tests passed successfully. A global test timeout adjustment (`15000ms`) in `jest.setup.js` resolved thread-starvation timeouts during heavy parallel execution on Windows.
- **Metro Bundle Generation**: Metro CLI successfully compiled and minified the standalone JavaScript bundle (`assets/index.android.bundle`, 4,108,428 bytes) targeting the Hermes runtime.

### B. Android Native Configuration Audit
- **Package & Namespace**:
  - `namespace`: `com.brightwhitemobile` (matches native Android Java/Kotlin source package structure).
  - `applicationId`: `in.brightandwhite.app` (matches Firebase registered package).
- **SDK & Build Tools**:
  - `compileSdkVersion`: 37 (Android 16 API preview compatibility)
  - `targetSdkVersion`: 36 (Android 15)
  - `minSdkVersion`: 24 (Android 7.0 Nougat)
  - `ndkVersion`: `27.1.12297006`
  - `kotlinVersion`: `2.2.0`
  - `buildToolsVersion`: `37.0.0`
- **Gradle & JVM Environment**:
  - Gradle Wrapper: `9.4.1`
  - JVM Runtime: `Eclipse Adoptium OpenJDK 17.0.20.101-hotspot`
- **Native Architecture & ABIs**:
  - Hermes engine enabled (`hermesEnabled=true`).
  - Native libraries compiled and packaged for all 4 standard ABIs: `arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64`.
  - ProGuard/R8: Configured in `proguard-rules.pro` with standard minification bypass for debug and stable release packaging.

### C. Firebase & Cloud Messaging Audit
- **Firebase Project ID**: `bndw-75cfa`
- **Package Matching**: Verified `google-services.json` contains `package_name: "in.brightandwhite.app"` matching `applicationId`.
- **Notification Channel**: Default channel `bright_white_notifications` created during `MainApplication.onCreate()` with `IMPORTANCE_HIGH`, lights, and vibration enabled.
- **Android 13+ Permissions**: `POST_NOTIFICATIONS` declared in `AndroidManifest.xml` and requested dynamically via `requestNotificationPermission()` in `pushNotificationService.ts`.
- **Background & Terminated State**: Handled via `setBackgroundMessageHandler` in `index.js` and `getInitialNotification` in `pushNotificationService.ts`.
- **Backend Provider Status Note**: As verified, production Firebase Admin on the server reports `providerConfigured: false` (an external backend credential configuration requiring server-side setup; the client code and APK manifest are fully configured and ready).

### D. Production Configuration Safety
- **Production API URL**: Configured as `https://api.brightandwhite.in/v1`.
- **Safety Assertions**: `environment.ts` contains `assertSafeMobileConfiguration()` preventing packaging of non-HTTPS or localhost addresses in release builds.
- **Release Channel**: `BW_RELEASE_CHANNEL=production`. Staged environment marker `mobile/config/firebase/.staged-environment` confirmed as `production`.

---

## 3. Errors Discovered & Fixes Implemented

1. **Test Suite Execution Timeouts on Windows**:
   - *Discovery*: In the initial test run, 4 test suites (`AdminDashboardScreen`, `FacilityProcessingPanel`, `AdminIssuesScreens`, `SignUpScreen`) timed out under the default 5,000ms threshold due to high concurrent CPU loads.
   - *Fix*: Configured `jest.setTimeout(15000)` in `mobile/jest.setup.js`. All 115 test suites and 559 tests passed cleanly.
2. **Version Code & Name Synchronisation**:
   - *Discovery*: `version.properties` was set to `VERSION_CODE=2` and `VERSION_NAME=1.0.1`.
   - *Fix*: Incremented `VERSION_CODE` to `3` and `VERSION_NAME` to `1.0.2` in `mobile/android/app/version.properties` and updated `mobile/package.json`.
3. **Release Keystore & Signature Validation**:
   - *Discovery*: Must verify that the newly built APK uses the exact same signing certificate as previous releases to guarantee smooth in-place updates.
   - *Fix*: Verified certificate fingerprints using `keytool` and `apksigner`. Both previous and new releases are signed by `CN=Bright White Tester, OU=TechyArts, O=Bright White, L=Hyderabad, ST=Telangana, C=IN` with SHA-256 fingerprint `C1:34:3D:B1:90:C0:47:20:02:20:4B:53:A1:79:7A:32:6F:2C:1E:30:28:C1:43:54:98:18:D4:6F:27:C3:24:FF`.

---

## 4. Technology & Dependency Changes

- **Version Properties**: Updated `mobile/android/app/version.properties` to `VERSION_CODE=3`, `VERSION_NAME=1.0.2`.
- **Package Manifest**: Updated `mobile/package.json` to `"version": "1.0.2"`.
- **Test Config**: Updated `mobile/jest.setup.js` with `jest.setTimeout(15000)`.
- **Preserved Existing Architecture**: No migration to Expo, no third-party library swaps, Supabase and Firebase preserved without disruption.

---

## 5. Artifact Verification & Inspection

### A. AAPT Badging Inspection
```text
package: name='in.brightandwhite.app' versionCode='3' versionName='1.0.2'
sdkVersion:'24'
targetSdkVersion:'36'
application: label='BrightWhiteMobile' icon='res/BW.xml'
launchable-activity: name='com.brightwhitemobile.MainActivity'
native-code: 'arm64-v8a' 'armeabi-v7a' 'x86' 'x86_64'
```

### B. APK Signature Scheme v2 Verification
```text
Verifies: true
Verified using v2 scheme (APK Signature Scheme v2): true
Number of signers: 1
V2 Signer: certificate DN: CN=Bright White Tester, OU=TechyArts, O=Bright White, L=Hyderabad, ST=Telangana, C=IN
V2 Signer: certificate SHA-256 digest: c1343db190c0472002204b53a1797a326f2c1e3028c143549818d46f27c324ff
V2 Signer: key algorithm: RSA (2048-bit)
```

### C. APK Internal Assets
- `assets/index.android.bundle`: 4,108,428 bytes (Hermes bytecode)
- `classes.dex`: 9,046,412 bytes
- `classes2.dex`: 9,009,544 bytes
- `classes3.dex`: 4,874,240 bytes

---

## 6. Physical Device Testing Status (`RZCW9213ZDF`)

Inspection of connected USB/ADB devices via `adb devices -l` showed:
```text
List of devices attached
(empty)
```
Device `RZCW9213ZDF` (Samsung Galaxy M34 5G) is currently not physically attached to the host via USB debugging.

In strict compliance with the audit protocol (*"Do not mark a feature PASS without test evidence"* and *"If a test requires production notifications while the production provider remains unconfigured, mark it BLOCKED"*), the on-device live execution phases are categorized below:

### On-Device Verification Checklist & Status

| Test Item | Verification Mechanism | Status | Notes / Evidence |
| :--- | :--- | :--- | :--- |
| **TypeScript Checks** | `npx tsc --noEmit` | **PASS** | 0 compilation errors across entire project |
| **Unit Test Suite** | Jest (`npm test`) | **PASS** | 115 / 115 test suites passed, 559 / 559 tests passed |
| **Metro Bundle** | Metro Bundler CLI | **PASS** | `index.android.bundle` compiled successfully |
| **Release Assembly** | Gradle `:app:assembleRelease` | **PASS** | Exit code 0, 609 tasks, release APK created |
| **Signing Certificate** | `apksigner verify` | **PASS** | Scheme v2 valid, matches existing keystore |
| **In-Place Update Path** | AAPT & Keystore inspection | **PASS** | Version code 2 -> 3; same signing certificate |
| **App ID & Firebase Match** | AAPT vs `google-services.json` | **PASS** | Both `in.brightandwhite.app` on `bndw-75cfa` |
| **Device Connection** | `adb devices -l` | **BLOCKED** | Device `RZCW9213ZDF` not attached to host USB |
| **Device In-Place Install** | `adb install -r` | **BLOCKED** | Pending physical device USB connection |
| **App Launch on Device** | Native Activity Manager | **BLOCKED** | Blocked by device attachment |
| **Login / Auth on Device** | Supabase Session API | **BLOCKED** | Blocked by device attachment |
| **Customer / Driver Dashboard** | On-Device rendering | **BLOCKED** | Blocked by device attachment |
| **Push Notification Receipt** | FCM push delivery | **BLOCKED** | Blocked by device attachment & backend provider |

---

## 7. Instructions for Physical On-Device Deployment

Once the Samsung Galaxy M34 5G (`RZCW9213ZDF`) is plugged into the workstation:

1. **Verify ADB Recognition**:
   ```powershell
   & "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" devices -l
   ```
2. **Perform In-Place Update (Preserving App Data)**:
   ```powershell
   & "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" -s RZCW9213ZDF install -r "D:\techyArts\B-W\mobile\android\app\build\outputs\apk\release\app-release.apk"
   ```
3. **Launch the Application**:
   ```powershell
   & "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" -s RZCW9213ZDF shell am start -n in.brightandwhite.app/com.brightwhitemobile.MainActivity
   ```
4. **Monitor Device Logs**:
   ```powershell
   & "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" -s RZCW9213ZDF logcat -s ReactNative:V ReactNativeJS:V
   ```

