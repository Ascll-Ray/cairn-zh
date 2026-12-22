import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const mainScriptPath = path.join(rootDir, 'src', 'scripts', 'main.js');
const expectedSizes = '(max-width: 720px) 100vw, 720px';

function walkHtmlFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkHtmlFiles(fullPath));
    } else if (entry.name.endsWith('.html')) {
      results.push(fullPath);
    }
  }
  return results;
}

function getAttr(tag, attrName) {
  const match = tag.match(new RegExp(`\\b${attrName}="([^"]*)"`, 'i'));
  return match ? match[1] : null;
}

function auditDistImages() {
  const errors = [];

  if (!fs.existsSync(distDir)) {
    errors.push('dist/ directory not found. Run `npm run build` first.');
    return { errors, checkedImages: 0 };
  }

  const htmlFiles = walkHtmlFiles(distDir);
  if (htmlFiles.length === 0) {
    errors.push('No HTML files found in dist/.');
    return { errors, checkedImages: 0 };
  }

  let checkedImages = 0;

  for (const htmlFile of htmlFiles) {
    const relPage = path.relative(distDir, htmlFile);
    const html = fs.readFileSync(htmlFile, 'utf-8');
    const imgTags = html.match(/<img\b[^>]*>/gi) || [];

    for (const tag of imgTags) {
      const src = getAttr(tag, 'src') || '';
      if (!src.startsWith('/_astro/')) continue;

      checkedImages += 1;
      const srcset = getAttr(tag, 'srcset');
      const sizes = getAttr(tag, 'sizes');
      const width = getAttr(tag, 'width');
      const height = getAttr(tag, 'height');

      if (!srcset || !srcset.trim()) {
        errors.push(`${relPage}: <img> (${src}) is missing a non-empty srcset attribute.`);
      } else {
        const candidates = srcset
          .split(',')
          .map((part) => part.trim())
          .filter(Boolean);
        if (candidates.length === 0) {
          errors.push(`${relPage}: <img> (${src}) has an empty srcset candidate list.`);
        }
        for (const candidate of candidates) {
          const [candidateUrl, descriptor] = candidate.split(/\s+/);
          if (!descriptor || !/^\d+w$/.test(descriptor)) {
            errors.push(`${relPage}: <img> (${src}) has invalid srcset descriptor "${candidate}".`);
          }
          if (candidateUrl && candidateUrl.startsWith('/')) {
            const candidatePath = path.join(distDir, candidateUrl);
            if (!fs.existsSync(candidatePath)) {
              errors.push(`${relPage}: srcset asset missing from dist/: ${candidateUrl}`);
            }
          }
        }
      }

      if (sizes !== expectedSizes) {
        errors.push(
          `${relPage}: <img> (${src}) has sizes="${sizes ?? ''}", expected "${expectedSizes}".`
        );
      }

      if (!width || !/^\d+$/.test(width) || !height || !/^\d+$/.test(height)) {
        errors.push(
          `${relPage}: <img> (${src}) is missing numeric width/height attributes (width="${width ?? ''}", height="${height ?? ''}").`
        );
      }

      const fullSrcPath = path.join(distDir, src);
      if (!fs.existsSync(fullSrcPath)) {
        errors.push(`${relPage}: full-res src asset missing from dist/: ${src}`);
      }
    }
  }

  if (checkedImages === 0) {
    errors.push('No built /_astro/ content <img> tags were found in dist/.');
  }

  return { errors, checkedImages };
}

function auditLightboxFallback() {
  const errors = [];

  if (!fs.existsSync(mainScriptPath)) {
    errors.push('src/scripts/main.js not found.');
    return errors;
  }

  const source = fs.readFileSync(mainScriptPath, 'utf-8');
  const callMatch = source.match(/openLightbox\(([^)]+)\)/);
  if (!callMatch) {
    errors.push('src/scripts/main.js does not contain an openLightbox(...) call.');
    return errors;
  }

  const firstArg = callMatch[1].split(',')[0];
  const srcMatch = firstArg.match(/\b[A-Za-z_$][\w$]*\.src\b/);
  const currentSrcMatch = firstArg.match(/\b[A-Za-z_$][\w$]*\.currentSrc\b/);

  if (!srcMatch) {
    errors.push(`openLightbox() in src/scripts/main.js must reference .src (found: ${firstArg.trim()}).`);
  } else if (currentSrcMatch && currentSrcMatch.index < srcMatch.index) {
    errors.push(
      `openLightbox() in src/scripts/main.js passes .currentSrc ahead of .src (found: ${firstArg.trim()}).`
    );
  }

  return errors;
}

const { errors: imageErrors, checkedImages } = auditDistImages();
const lightboxErrors = auditLightboxFallback();
const allErrors = [...imageErrors, ...lightboxErrors];

if (allErrors.length > 0) {
  console.error('Responsive image audit failed:');
  for (const err of allErrors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(
  `Responsive image audit passed: ${checkedImages} content <img> tags verified with srcset, sizes="${expectedSizes}", width/height, and full-res lightbox fallback.`
);
