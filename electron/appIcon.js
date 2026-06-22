const fs = require('fs');
const path = require('path');
const { nativeImage } = require('electron');

function findHashedAsset(directory, prefixes) {
  if (!fs.existsSync(directory)) {
    return null;
  }

  const assetName = fs.readdirSync(directory).find((entry) => {
    const lowerEntry = entry.toLowerCase();

    return (
      prefixes.some((prefix) => lowerEntry.startsWith(prefix))
      && /\.(png|ico)$/i.test(entry)
    );
  });

  return assetName ? path.join(directory, assetName) : null;
}

function resolveAppIconPath() {
  const candidates = [
    path.join(__dirname, 'assets', 'app-icon.png'),
    path.join(__dirname, 'assets', 'app-icon.ico'),
    path.join(__dirname, '..', 'dist', 'assets', 'icon.png'),
    path.join(__dirname, '..', 'dist', 'assets', 'icoon.png'),
    path.join(__dirname, '..', 'dist', 'assets', 'etiges-logo.png'),
    path.join(__dirname, '..', 'src', 'assets', 'app-icon.png'),
    path.join(__dirname, '..', 'src', 'assets', 'app-icon.ico'),
    path.join(__dirname, '..', 'src', 'assets', 'icoon.png'),
    path.join(__dirname, '..', 'src', 'assets', 'icon.png'),
    path.join(__dirname, '..', 'src', 'assets', 'etiges-logo.png'),
    path.join(__dirname, '..', 'assets', 'icoon.png'),
    path.join(__dirname, '..', 'assets', 'icon.png'),
    path.join(__dirname, '..', 'build', 'icon.png')
  ];

  const directMatch = candidates.find((candidate) => fs.existsSync(candidate));

  if (directMatch) {
    return directMatch;
  }

  return findHashedAsset(path.join(__dirname, '..', 'dist', 'assets'), [
    'app-icon',
    'icon',
    'icoon',
    'etiges-logo'
  ]);
}

function resolveWindowIconOptions() {
  const iconPath = resolveAppIconPath();
  const icon = iconPath ? nativeImage.createFromPath(iconPath) : undefined;

  if (!icon || icon.isEmpty()) {
    return {};
  }

  return {
    icon
  };
}

module.exports = {
  resolveAppIconPath,
  resolveWindowIconOptions
};
