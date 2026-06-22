const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const distDir = path.join(projectRoot, 'dist');
const electronDistDir = path.join(projectRoot, 'node_modules', 'electron', 'dist');
const releaseRoot = path.join(projectRoot, 'release');
const appName = 'ETIGES Notes Manager';
const releaseId = buildReleaseId(new Date());
const outputDir = path.join(releaseRoot, `ETIGES-Notes-Manager-portable-${releaseId}`);
const runtimePackageNames = ['bcryptjs', 'better-sqlite3', 'xlsx'];
const localeAllowList = new Set(['ar', 'en-US', 'fr']);

function buildReleaseId(date) {
  const segments = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
    '-',
    String(date.getHours()).padStart(2, '0'),
    String(date.getMinutes()).padStart(2, '0'),
    String(date.getSeconds()).padStart(2, '0')
  ];

  return segments.join('');
}

function ensureExists(targetPath, message) {
  if (!fs.existsSync(targetPath)) {
    throw new Error(message);
  }
}

function removePath(targetPath) {
  if (fs.existsSync(targetPath)) {
    fs.rmSync(targetPath, { recursive: true, force: true });
  }
}

function ensureDir(targetPath) {
  fs.mkdirSync(targetPath, { recursive: true });
}

function copyFile(sourcePath, destinationPath) {
  ensureDir(path.dirname(destinationPath));
  fs.copyFileSync(sourcePath, destinationPath);
}

function copyDirectory(sourceDir, destinationDir) {
  ensureDir(destinationDir);

  for (const entry of fs.readdirSync(sourceDir, { withFileTypes: true })) {
    const sourcePath = path.join(sourceDir, entry.name);
    const destinationPath = path.join(destinationDir, entry.name);

    if (entry.isDirectory()) {
      copyDirectory(sourcePath, destinationPath);
      continue;
    }

    if (entry.isFile()) {
      copyFile(sourcePath, destinationPath);
    }
  }
}

function copyElectronRuntime() {
  ensureExists(
    electronDistDir,
    'Electron runtime is missing. Install dependencies before building the release.'
  );

  ensureDir(outputDir);

  for (const entry of fs.readdirSync(electronDistDir, { withFileTypes: true })) {
    const sourcePath = path.join(electronDistDir, entry.name);
    const destinationPath = path.join(outputDir, entry.name);

    if (entry.isDirectory()) {
      if (entry.name === 'locales') {
        copySelectedLocales(sourcePath, destinationPath);
      } else {
        copyDirectory(sourcePath, destinationPath);
      }

      continue;
    }

    if (entry.name.toLowerCase() === 'debug.log') {
      continue;
    }

    copyFile(sourcePath, destinationPath);
  }

  const electronExePath = path.join(outputDir, 'electron.exe');
  const appExePath = path.join(outputDir, `${appName}.exe`);

  if (fs.existsSync(electronExePath)) {
    fs.renameSync(electronExePath, appExePath);
  }
}

function copySelectedLocales(sourceDir, destinationDir) {
  ensureDir(destinationDir);

  for (const entry of fs.readdirSync(sourceDir, { withFileTypes: true })) {
    if (!entry.isFile()) {
      continue;
    }

    const localeName = path.basename(entry.name, path.extname(entry.name));

    if (!localeAllowList.has(localeName)) {
      continue;
    }

    copyFile(path.join(sourceDir, entry.name), path.join(destinationDir, entry.name));
  }
}

function findPackageRootFromEntry(entryPath, packageName) {
  let currentDir = path.dirname(entryPath);

  while (true) {
    const packageJsonPath = path.join(currentDir, 'package.json');

    if (fs.existsSync(packageJsonPath)) {
      const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));

      if (packageJson.name === packageName) {
        return currentDir;
      }
    }

    const parentDir = path.dirname(currentDir);

    if (parentDir === currentDir) {
      throw new Error(`Could not resolve the root directory for package "${packageName}".`);
    }

    currentDir = parentDir;
  }
}

function resolvePackageRoot(packageName, baseDir) {
  try {
    const packageJsonPath = require.resolve(`${packageName}/package.json`, { paths: [baseDir] });
    return path.dirname(packageJsonPath);
  } catch (packageJsonError) {
    const entryPath = require.resolve(packageName, { paths: [baseDir] });

    if (!path.isAbsolute(entryPath)) {
      throw new Error(`Could not resolve an installed package directory for "${packageName}".`);
    }

    return findPackageRootFromEntry(entryPath, packageName);
  }
}

function collectRuntimePackages(packageNames) {
  const packageRoots = new Set();
  const visitedNamesByBase = new Set();

  function visit(packageName, baseDir) {
    const visitKey = `${baseDir}::${packageName}`;

    if (visitedNamesByBase.has(visitKey)) {
      return;
    }

    visitedNamesByBase.add(visitKey);

    const packageRoot = resolvePackageRoot(packageName, baseDir);

    if (packageRoots.has(packageRoot)) {
      return;
    }

    packageRoots.add(packageRoot);

    const packageJsonPath = path.join(packageRoot, 'package.json');
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
    const childDependencies = [
      ...Object.keys(packageJson.dependencies || {}),
      ...Object.keys(packageJson.optionalDependencies || {})
    ];

    for (const dependencyName of childDependencies) {
      visit(dependencyName, packageRoot);
    }
  }

  for (const packageName of packageNames) {
    visit(packageName, projectRoot);
  }

  return [...packageRoots];
}

function copyRuntimePackages() {
  const packageRoots = collectRuntimePackages(runtimePackageNames);
  const destinationNodeModulesDir = path.join(outputDir, 'resources', 'app', 'node_modules');

  for (const packageRoot of packageRoots) {
    const relativePath = path.relative(path.join(projectRoot, 'node_modules'), packageRoot);
    const destinationPath = path.join(destinationNodeModulesDir, relativePath);
    copyDirectory(packageRoot, destinationPath);
  }
}

function writeAppPackageJson() {
  const sourcePackageJson = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
  const destinationPackageJson = {
    name: sourcePackageJson.name,
    version: sourcePackageJson.version,
    private: true,
    description: sourcePackageJson.description,
    main: sourcePackageJson.main
  };

  const destinationPath = path.join(outputDir, 'resources', 'app', 'package.json');
  ensureDir(path.dirname(destinationPath));
  fs.writeFileSync(destinationPath, JSON.stringify(destinationPackageJson, null, 2));
}

function copyAppFiles() {
  ensureExists(
    path.join(distDir, 'index.html'),
    'Renderer build is missing. Run "npm run build" before creating the release.'
  );

  copyDirectory(distDir, path.join(outputDir, 'resources', 'app', 'dist'));
  copyDirectory(path.join(projectRoot, 'electron'), path.join(outputDir, 'resources', 'app', 'electron'));

  const databasePath = path.join(projectRoot, 'etiges-notes.db');

  if (fs.existsSync(databasePath)) {
    copyFile(databasePath, path.join(outputDir, 'resources', 'app', 'etiges-notes.db'));
  }
}

function getDirectorySize(targetPath) {
  let totalSize = 0;

  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    const entryPath = path.join(targetPath, entry.name);

    if (entry.isDirectory()) {
      totalSize += getDirectorySize(entryPath);
      continue;
    }

    if (entry.isFile()) {
      totalSize += fs.statSync(entryPath).size;
    }
  }

  return totalSize;
}

function formatSizeInMb(sizeInBytes) {
  return `${(sizeInBytes / (1024 * 1024)).toFixed(2)} MB`;
}

function main() {
  removePath(outputDir);
  copyElectronRuntime();
  copyAppFiles();
  writeAppPackageJson();
  copyRuntimePackages();

  const releaseSize = getDirectorySize(outputDir);

  console.log(`Release ready: ${outputDir}`);
  console.log(`Size: ${formatSizeInMb(releaseSize)}`);
}

main();
