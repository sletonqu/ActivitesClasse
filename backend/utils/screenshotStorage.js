const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Resolve the data directory (next to the sqlite file or default backend directory)
const dataDir = process.env.DB_PATH ? path.dirname(process.env.DB_PATH) : path.join(__dirname, '..');
const screenshotsDir = path.join(dataDir, 'screenshots');

// Ensure screenshots directory exists
if (!fs.existsSync(screenshotsDir)) {
  fs.mkdirSync(screenshotsDir, { recursive: true });
}

function saveScreenshot(base64Data) {
  if (!base64Data) return null;
  try {
    // Handle SVG data URLs (from fallback capture)
    if (base64Data.startsWith('data:image/svg+xml')) {
      const svgContent = decodeURIComponent(base64Data.split(',').slice(1).join(','));
      const fileName = crypto.randomUUID() + '.svg';
      const filePath = path.join(screenshotsDir, fileName);
      fs.writeFileSync(filePath, svgContent, { encoding: 'utf-8' });
      return 'screenshots/' + fileName;
    }
    // Handle base64-encoded images (PNG, JPEG, etc.)
    const base64Image = base64Data.split(';base64,').pop();
    const fileName = crypto.randomUUID() + '.png';
    const filePath = path.join(screenshotsDir, fileName);
    fs.writeFileSync(filePath, base64Image, { encoding: 'base64' });
    return 'screenshots/' + fileName;
  } catch (error) {
    console.error("Erreur lors de l'enregistrement de la capture d'écran:", error);
    return null;
  }
}

function deleteScreenshotFile(screenshotPath) {
  if (!screenshotPath) return false;
  try {
    const fileName = path.basename(screenshotPath);
    const fullPath = path.join(screenshotsDir, fileName);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
      return true;
    }
  } catch (error) {
    console.error("Erreur lors de la suppression du fichier capture d'écran:", error);
  }
  return false;
}

function deleteScreenshotsForRows(rows) {
  if (!Array.isArray(rows)) return 0;
  let deletedCount = 0;
  for (const row of rows) {
    const p = typeof row === 'string' ? row : row?.screenshot_path;
    if (deleteScreenshotFile(p)) {
      deletedCount += 1;
    }
  }
  return deletedCount;
}

module.exports = {
  screenshotsDir,
  saveScreenshot,
  deleteScreenshotFile,
  deleteScreenshotsForRows,
};
