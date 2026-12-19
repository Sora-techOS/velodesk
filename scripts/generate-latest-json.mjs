import fs from 'node:fs';
import path from 'node:path';

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const version = process.argv[2] || pkg.version;
const notesFile = process.argv[3] || '';
const repo = process.argv[4] || 'Sora-techOS/velodesk';

const nsisDir = path.join('src-tauri', 'target', 'release', 'bundle', 'nsis');
const installerName = `VeloDesk_${version}_x64-setup.exe`;
const sigPath = path.join(nsisDir, `${installerName}.sig`);

if (!fs.existsSync(sigPath)) {
  console.error(`Missing updater signature file: ${sigPath}`);
  process.exit(1);
}

const signature = fs.readFileSync(sigPath, 'utf8').trim();
const notes = notesFile && fs.existsSync(notesFile)
  ? fs.readFileSync(notesFile, 'utf8').trim()
  : `VeloDesk v${version}`;

const manifest = {
  version: `v${version}`,
  notes,
  pub_date: new Date().toISOString(),
  platforms: {
    'windows-x86_64': {
      signature,
      url: `https://github.com/${repo}/releases/download/v${version}/${installerName}`,
    },
  },
};

const outPath = path.join(nsisDir, 'latest.json');
fs.writeFileSync(outPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log(`Generated ${outPath}`);
