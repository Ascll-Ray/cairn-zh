import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const DIST_DIR = path.join(ROOT, 'dist');
const MAIN_JS = path.join(ROOT, 'src', 'scripts', 'main.js');
const SITE_UX_JS = path.join(ROOT, 'src', 'scripts', 'site-ux.js');

const EXPECTED = {
  minDiceButtons: 200,
  minTableRollButtons: 50,
  minExternalLinks: 50,
  minRollRows: 1000,
  maxHeadRawBytes: 4500,
  maxHeadGzipBytes: 2000,
};

const errors = [];

function assert(condition, message) {
  if (!condition) {
    errors.push(message);
  }
}

// 1. Static source checks
const mainSource = fs.readFileSync(MAIN_JS, 'utf-8');
assert(
  !/^\s*import\s+[^;]*['"]\.\/dice-roller\.js['"]/m.test(mainSource),
  'src/scripts/main.js must not statically import ./dice-roller.js'
);
assert(
  /import\(\s*['"]\.\/dice-roller\.js['"]\s*\)/.test(mainSource),
  'src/scripts/main.js must dynamically import ./dice-roller.js on click'
);

const siteUxSource = fs.readFileSync(SITE_UX_JS, 'utf-8');
assert(
  !siteUxSource.includes('hardenExternalLinks'),
  'src/scripts/site-ux.js must not contain hardenExternalLinks'
);

// 2. Built bundle size checks
const astroAssetsDir = path.join(DIST_DIR, '_astro');
assert(fs.existsSync(astroAssetsDir), `Missing build output directory: ${astroAssetsDir}`);

let headRawBytes = 0;
let headGzipBytes = 0;
let headFile = '';

if (fs.existsSync(astroAssetsDir)) {
  const assetFiles = fs.readdirSync(astroAssetsDir);
  const headFiles = assetFiles.filter((f) => f.startsWith('Head.') && f.endsWith('.js'));
  assert(headFiles.length === 1, `Expected 1 Head.*.js bundle, found ${headFiles.length}`);

  if (headFiles.length > 0) {
    headFile = headFiles[0];
    const headBuf = fs.readFileSync(path.join(astroAssetsDir, headFile));
    headRawBytes = headBuf.length;
    headGzipBytes = zlib.gzipSync(headBuf).length;

    assert(
      headRawBytes < EXPECTED.maxHeadRawBytes,
      `${headFile} raw size ${headRawBytes} bytes exceeds ${EXPECTED.maxHeadRawBytes} bytes`
    );
    assert(
      headGzipBytes < EXPECTED.maxHeadGzipBytes,
      `${headFile} gzip size ${headGzipBytes} bytes exceeds ${EXPECTED.maxHeadGzipBytes} bytes`
    );

    const headText = headBuf.toString('utf-8');
    assert(
      !headText.includes('cairn-dice-tray'),
      `${headFile} should not bundle dice-roller tray code`
    );
  }

  const diceChunks = assetFiles.filter((f) => f.startsWith('dice-roller.') && f.endsWith('.js'));
  assert(diceChunks.length === 1, `Expected 1 lazy dice-roller.*.js chunk, found ${diceChunks.length}`);
}

// 3. Built HTML parity checks
function collectHtmlFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectHtmlFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.html')) {
      results.push(fullPath);
    }
  }
  return results;
}

const htmlFiles = fs.existsSync(DIST_DIR) ? collectHtmlFiles(DIST_DIR) : [];
let totalDiceButtons = 0;
let totalTableRollButtons = 0;
let totalExternalLinks = 0;
let totalRollRows = 0;

for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf-8');
  const relFile = path.relative(DIST_DIR, file);

  // Match button.dice-roll elements
  const diceBtnMatches = html.match(/<button\b[^>]*\bclass="[^"]*\bdice-roll\b[^"]*"[^>]*>/g) || [];
  for (const tag of diceBtnMatches) {
    assert(
      /\btype="button"/.test(tag) && /\bdata-formula="[^"]+"/.test(tag) && /\btitle="[^"]+"/.test(tag),
      `${relFile}: button.dice-roll missing required attributes: ${tag}`
    );
  }
  totalDiceButtons += diceBtnMatches.length;

  // Match button.cairn-table-roll-btn elements
  const tableBtnMatches = html.match(/<button\b[^>]*\bclass="[^"]*\bcairn-table-roll-btn\b[^"]*"[^>]*>/g) || [];
  for (const tag of tableBtnMatches) {
    assert(
      /\btype="button"/.test(tag) && /\bdata-formula="[^"]+"/.test(tag) && /\btitle="[^"]+"/.test(tag),
      `${relFile}: button.cairn-table-roll-btn missing required attributes: ${tag}`
    );
  }
  totalTableRollButtons += tableBtnMatches.length;

  // Match tr elements with data-roll-start and data-roll-end
  const rollRowMatches = html.match(/<tr\b[^>]*\bdata-roll-start="\d+"[^>]*\bdata-roll-end="\d+"[^>]*>/g) || [];
  totalRollRows += rollRowMatches.length;

  // Match external links with data-external="true"
  const externalLinkMatches = html.match(/<a\b[^>]*\bdata-external="true"[^>]*>/g) || [];
  for (const tag of externalLinkMatches) {
    assert(
      /\btarget="_blank"/.test(tag) && /\brel="noopener noreferrer"/.test(tag),
      `${relFile}: external link missing target/rel attributes: ${tag}`
    );
  }
  totalExternalLinks += externalLinkMatches.length;
}

assert(
  totalDiceButtons >= EXPECTED.minDiceButtons,
  `Expected at least ${EXPECTED.minDiceButtons} static button.dice-roll elements, found ${totalDiceButtons}`
);
assert(
  totalTableRollButtons >= EXPECTED.minTableRollButtons,
  `Expected at least ${EXPECTED.minTableRollButtons} static button.cairn-table-roll-btn elements, found ${totalTableRollButtons}`
);
assert(
  totalExternalLinks >= EXPECTED.minExternalLinks,
  `Expected at least ${EXPECTED.minExternalLinks} external links with data-external="true", found ${totalExternalLinks}`
);
assert(
  totalRollRows >= EXPECTED.minRollRows,
  `Expected at least ${EXPECTED.minRollRows} table rows with data-roll-start and data-roll-end attributes, found ${totalRollRows}`
);

console.log('Prerender verification summary:');
console.log(`  HTML files scanned:         ${htmlFiles.length}`);
console.log(`  Head bundle:                ${headFile} (${headRawBytes} bytes raw / ${headGzipBytes} bytes gzip)`);
console.log(`  button.dice-roll:           ${totalDiceButtons} (min ${EXPECTED.minDiceButtons})`);
console.log(`  button.cairn-table-roll-btn:${totalTableRollButtons} (min ${EXPECTED.minTableRollButtons})`);
console.log(`  tr[data-roll-start/end]:    ${totalRollRows} (min ${EXPECTED.minRollRows})`);
console.log(`  a[data-external="true"]:    ${totalExternalLinks} (min ${EXPECTED.minExternalLinks})`);

if (errors.length > 0) {
  console.error('\nVerification FAILED:');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log('\nVerification PASSED.');
