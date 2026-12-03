const { spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const rootDir = path.resolve(__dirname, '..');
const androidDir = path.join(rootDir, 'android');
const versionPropsPath = path.join(androidDir, 'app', 'version.properties');
const stagedEnvPath = path.join(rootDir, 'config', 'firebase', '.staged-environment');

// 1. Version Management
let versionCode = 1;
let versionName = '1.0.0';

if (fs.existsSync(versionPropsPath)) {
  const content = fs.readFileSync(versionPropsPath, 'utf8');
  const codeMatch = content.match(/VERSION_CODE\s*=\s*(\d+)/);
  const nameMatch = content.match(/VERSION_NAME\s*=\s*([^\r\n]+)/);
  if (codeMatch) versionCode = parseInt(codeMatch[1], 10);
  if (nameMatch) versionName = nameMatch[1].trim();
}

const shouldBump = !process.argv.includes('--no-bump');

if (shouldBump) {
  versionCode += 1;
  const parts = versionName.split('.');
  if (parts.length >= 3 && !isNaN(parseInt(parts[2], 10))) {
    parts[2] = String(parseInt(parts[2], 10) + 1);
    versionName = parts.join('.');
  } else {
    versionName = `1.0.${versionCode}`;
  }

  fs.writeFileSync(
    versionPropsPath,
    `VERSION_CODE=${versionCode}\nVERSION_NAME=${versionName}\n`
  );
  console.log(`🚀 Auto-incremented AAB version to:`);
  console.log(`   versionCode: ${versionCode}`);
  console.log(`   versionName: ${versionName}`);
} else {
  console.log(`ℹ️ Building with current version:`);
  console.log(`   versionCode: ${versionCode}`);
  console.log(`   versionName: ${versionName}`);
}

// 2. Ensure Firebase staged-environment is set to 'production'
if (!fs.existsSync(path.dirname(stagedEnvPath))) {
  fs.mkdirSync(path.dirname(stagedEnvPath), { recursive: true });
}
fs.writeFileSync(stagedEnvPath, 'production\n');

// 3. Set up environment paths
const candidateJavaHomes = [
  process.env.JAVA_HOME,
  'C:\\Program Files\\Eclipse Adoptium\\jdk-17.0.20.101-hotspot',
  'C:\\Program Files\\Android\\Android Studio\\jbr',
  'C:\\Program Files\\Java\\jdk-17',
  'C:\\Program Files\\Microsoft\\jdk-17'
].filter(Boolean);

const foundJavaHome = candidateJavaHomes.find(dir => fs.existsSync(dir));
if (foundJavaHome) {
  process.env.JAVA_HOME = foundJavaHome;
}

const candidateAndroidHomes = [
  process.env.ANDROID_HOME,
  path.join(process.env.USERPROFILE || 'C:\\Users\\pavan', 'AppData', 'Local', 'Android', 'Sdk')
].filter(Boolean);

const foundAndroidHome = candidateAndroidHomes.find(dir => fs.existsSync(dir));
if (foundAndroidHome) {
  process.env.ANDROID_HOME = foundAndroidHome;
}

const extraPaths = [];
if (process.env.JAVA_HOME) extraPaths.push(path.join(process.env.JAVA_HOME, 'bin'));
if (process.env.ANDROID_HOME) {
  extraPaths.push(path.join(process.env.ANDROID_HOME, 'platform-tools'));
}
if (extraPaths.length > 0) {
  process.env.PATH = extraPaths.join(path.delimiter) + path.delimiter + (process.env.PATH || '');
}

console.log(`\n📦 Building Release Android App Bundle (:app:bundleRelease)...`);
const gradlewCmd = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';

const result = spawnSync(gradlewCmd, [':app:bundleRelease', '--console=plain'], {
  cwd: androidDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: process.env
});

if (result.status !== 0) {
  console.error(`\n❌ Build failed with exit code ${result.status}`);
  process.exit(result.status || 1);
}

const aabPath = path.join(androidDir, 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab');
if (fs.existsSync(aabPath)) {
  const rootDirParent = path.resolve(rootDir, '..');
  const packageAabPath = path.join(rootDirParent, 'in.brightandwhite.app-release.aab');
  const genericAabPath = path.join(rootDirParent, 'app-release.aab');
  try {
    fs.copyFileSync(aabPath, packageAabPath);
    fs.copyFileSync(aabPath, genericAabPath);
  } catch (err) {
    // ignore copy error if root not writable
  }
  const stats = fs.statSync(aabPath);
  const sizeMB = (stats.size / (1024 * 1024)).toFixed(2);
  console.log(`\n======================================================`);
  console.log(`🎉 AAB Build SUCCESS!`);
  console.log(`   Package AAB File: ${packageAabPath}`);
  console.log(`   Package ID:       in.brightandwhite.app`);
  console.log(`   versionCode:      ${versionCode}`);
  console.log(`   versionName:      ${versionName}`);
  console.log(`   Size:             ${sizeMB} MB (${stats.size} bytes)`);
  console.log(`======================================================\n`);
} else {
  console.warn(`⚠️ Warning: Bundle completed but file not found at ${aabPath}`);
}

