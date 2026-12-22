import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import sitemap from '@astrojs/sitemap';
import fs from 'node:fs';

const sidebarPath = new URL('./src/sidebar.json', import.meta.url);
const sidebarConfig = fs.existsSync(sidebarPath)
  ? JSON.parse(fs.readFileSync(sidebarPath, 'utf-8'))
  : [
      { label: 'Core Rules', autogenerate: { directory: 'rules' } },
      { label: 'Community & License', autogenerate: { directory: 'community' } },
    ];

// 多语言国际化扩展接口
const enableI18n = true;

const i18nConfig = {
  defaultLocale: 'root',
  locales: {
    root: { label: '简体中文', lang: 'zh-CN' },
  },
};

// 可选轻量分析探针配置 (Zero-Cookie / Privacy-First)
const analyticsHead = [];
if (process.env.PLAUSIBLE_DOMAIN) {
  analyticsHead.push({
    tag: 'script',
    attrs: {
      defer: true,
      'data-domain': process.env.PLAUSIBLE_DOMAIN,
      src: 'https://plausible.io/js/script.js',
    },
  });
}
if (process.env.CF_BEACON) {
  analyticsHead.push({
    tag: 'script',
    attrs: {
      defer: true,
      src: 'https://static.cloudflareinsights.com/beacon.min.js',
      'data-cf-beacon': `{"token": "${process.env.CF_BEACON}"}`,
    },
  });
}

function rehypeLcpFirstImage() {
  return (tree) => {
    let seenFirst = false;
    function walk(node) {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'element' && node.tagName === 'img') {
        node.properties = node.properties || {};
        if (!node.properties.sizes) {
          node.properties.sizes = '(max-width: 720px) 100vw, 720px';
        }
        const line = node.position?.start?.line ?? Infinity;
        if (!seenFirst && line <= 60) {
          seenFirst = true;
          node.properties.loading = 'eager';
          node.properties.decoding = 'sync';
          node.properties.fetchpriority = 'high';
        } else {
          seenFirst = true;
          node.properties.loading = 'lazy';
          node.properties.decoding = 'async';
        }
      }
      if (Array.isArray(node.children)) {
        for (const child of node.children) walk(child);
      }
    }
    walk(tree);
  };
}

function rehypeTableWrapper() {
  return (tree) => {
    function walk(node) {
      if (!node || typeof node !== 'object' || !Array.isArray(node.children)) return;
      const alreadyWrapped =
        node.type === 'element' &&
        Array.isArray(node.properties?.className) &&
        node.properties.className.includes('cairn-table-wrap');
      for (let i = 0; i < node.children.length; i++) {
        const child = node.children[i];
        if (!alreadyWrapped && child?.type === 'element' && child.tagName === 'table') {
          node.children[i] = {
            type: 'element',
            tagName: 'div',
            properties: {
              className: ['cairn-table-wrap'],
              tabIndex: 0,
              role: 'region',
              ariaLabel: '规则表格',
            },
            children: [child],
          };
        } else {
          walk(child);
        }
      }
    }
    walk(tree);
  };
}

const siteUrl = process.env.SITE_URL || 'https://zh.cairnrpg.com';
const siteHostname = (() => {
  try {
    return new URL(siteUrl).hostname;
  } catch {
    return '';
  }
})();

const DICE_REGEX = /(?<![a-zA-Z0-9_\/.#-])(\d*d(?:4|6|8|10|12|20|66|100)(?:\s*[+\-]\s*(?:\d*d(?:4|6|8|10|12|20|66|100)|\d+))*)(?![a-zA-Z0-9_])/gi;
const DICE_SKIP_TAGS = new Set(['code', 'pre', 'a', 'button', 'script', 'style', 'textarea', 'input', 'th']);

function hasClass(node, className) {
  const cls = node?.properties?.className;
  if (Array.isArray(cls)) return cls.includes(className);
  if (typeof cls === 'string') return cls.split(/\s+/).includes(className);
  return false;
}

function getHastTextContent(node) {
  if (!node || typeof node !== 'object') return '';
  if (node.type === 'text') return node.value || '';
  if (!Array.isArray(node.children)) return '';
  return node.children.map(getHastTextContent).join('');
}

function rehypeDiceButtons() {
  return (tree) => {
    function walk(node, skip) {
      if (!node || typeof node !== 'object' || !Array.isArray(node.children)) return;
      const shouldSkip =
        skip ||
        (node.type === 'element' &&
          (DICE_SKIP_TAGS.has(String(node.tagName || '').toLowerCase()) || hasClass(node, 'dice-roll')));
      if (shouldSkip) return;

      const nextChildren = [];
      let changed = false;

      for (const child of node.children) {
        if (child?.type === 'text' && typeof child.value === 'string' && child.value.length > 0) {
          const text = child.value;
          const matches = Array.from(text.matchAll(DICE_REGEX));
          if (matches.length === 0) {
            nextChildren.push(child);
            continue;
          }

          changed = true;
          let lastIdx = 0;
          for (const match of matches) {
            const start = match.index ?? 0;
            const formula = match[1];
            if (start > lastIdx) {
              nextChildren.push({ type: 'text', value: text.slice(lastIdx, start) });
            }
            nextChildren.push({
              type: 'element',
              tagName: 'button',
              properties: {
                type: 'button',
                className: ['dice-roll'],
                dataFormula: formula,
                title: `点击投掷 ${formula}`,
              },
              children: [{ type: 'text', value: formula }],
            });
            lastIdx = start + match[0].length;
          }
          if (lastIdx < text.length) {
            nextChildren.push({ type: 'text', value: text.slice(lastIdx) });
          }
        } else {
          walk(child, false);
          nextChildren.push(child);
        }
      }

      if (changed) {
        node.children = nextChildren;
      }
    }
    walk(tree, false);
  };
}

function rehypeTableRollers() {
  return (tree) => {
    function walk(node) {
      if (!node || typeof node !== 'object' || !Array.isArray(node.children)) return;

      if (node.type === 'element' && node.tagName === 'table') {
        const thead = node.children.find((c) => c?.type === 'element' && c.tagName === 'thead');
        const tbody = node.children.find((c) => c?.type === 'element' && c.tagName === 'tbody');
        const theadRow = thead?.children?.find((c) => c?.type === 'element' && c.tagName === 'tr');
        const firstHeadCell = theadRow?.children?.find((c) => c?.type === 'element');
        const thFirst = firstHeadCell?.tagName === 'th' ? firstHeadCell : null;
        const rows = tbody?.children?.filter((c) => c?.type === 'element' && c.tagName === 'tr') || [];

        if (thFirst && rows.length >= 2) {
          let maxVal = 0;
          const rowRanges = [];

          rows.forEach((row, idx) => {
            const firstCell = row.children?.find((c) => c?.type === 'element');
            const td = firstCell?.tagName === 'td' ? firstCell : null;
            if (!td) return;

            const txt = getHastTextContent(td).trim();
            const rangeMatch = txt.match(/^(\d+)(?:\s*[-–—~至]\s*(\d+))?$/);
            if (rangeMatch) {
              const start = parseInt(rangeMatch[1], 10);
              const end = rangeMatch[2] ? parseInt(rangeMatch[2], 10) : start;
              maxVal = Math.max(maxVal, end);
              rowRanges.push({ row, start, end, idx });
            } else {
              rowRanges.push({ row, start: idx + 1, end: idx + 1, idx });
            }
          });

          if (rowRanges.length >= 2) {
            if (maxVal === 0) maxVal = rows.length;

            const thText = getHastTextContent(thFirst).toLowerCase();
            let diceFormula = `1d${maxVal}`;
            if (thText.includes('2d6')) diceFormula = '2d6';
            else if (thText.includes('d20') || maxVal === 20) diceFormula = '1d20';
            else if (thText.includes('d12') || maxVal === 12) diceFormula = '1d12';
            else if (thText.includes('d10') || maxVal === 10) diceFormula = '1d10';
            else if (thText.includes('d8') || maxVal === 8) diceFormula = '1d8';
            else if (thText.includes('d6') || maxVal === 6) diceFormula = '1d6';
            else if (thText.includes('d66') || maxVal === 66) diceFormula = '1d66';
            else if (thText.includes('d100') || maxVal === 100) diceFormula = '1d100';

            for (const { row, start, end } of rowRanges) {
              row.properties = row.properties || {};
              row.properties.dataRollStart = String(start);
              row.properties.dataRollEnd = String(end);
            }

            thFirst.children = thFirst.children || [];
            thFirst.children.push({
              type: 'element',
              tagName: 'button',
              properties: {
                type: 'button',
                className: ['cairn-table-roll-btn'],
                dataFormula: diceFormula,
                title: `随机投掷此表 (${diceFormula})`,
              },
              children: [
                {
                  type: 'element',
                  tagName: 'span',
                  properties: { ariaHidden: 'true' },
                  children: [{ type: 'text', value: '🎲' }],
                },
                { type: 'text', value: ' 投点' },
              ],
            });
          }
        }
      }

      for (const child of node.children) walk(child);
    }
    walk(tree);
  };
}

function isExternalHref(href) {
  const trimmed = typeof href === 'string' ? href.trim() : '';
  if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('mailto:') || trimmed.startsWith('javascript:')) {
    return false;
  }
  try {
    const url = new URL(trimmed, siteUrl);
    return Boolean(url.hostname && url.hostname !== siteHostname);
  } catch {
    return false;
  }
}

function hardenRawHtmlAnchorTags(html) {
  return html.replace(/<a\b([^>]*)>/gi, (fullMatch, attrs) => {
    const hrefMatch = attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const href = hrefMatch ? (hrefMatch[1] ?? hrefMatch[2] ?? '') : '';
    if (!isExternalHref(href)) return fullMatch;

    let updated = attrs;
    if (/\btarget\s*=/i.test(updated)) {
      updated = updated.replace(/\btarget\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, 'target="_blank"');
    } else {
      updated += ' target="_blank"';
    }
    if (/\brel\s*=/i.test(updated)) {
      updated = updated.replace(/\brel\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, 'rel="noopener noreferrer"');
    } else {
      updated += ' rel="noopener noreferrer"';
    }
    if (/\bdata-external\s*=/i.test(updated)) {
      updated = updated.replace(/\bdata-external\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, 'data-external="true"');
    } else {
      updated += ' data-external="true"';
    }
    return `<a${updated}>`;
  });
}

function rehypeExternalLinks() {
  return (tree) => {
    function walk(node) {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'element' && node.tagName === 'a') {
        const href = node.properties?.href;
        if (isExternalHref(href)) {
          node.properties.target = '_blank';
          node.properties.rel = 'noopener noreferrer';
          node.properties.dataExternal = 'true';
        }
      } else if (node.type === 'raw' && typeof node.value === 'string' && /<a\b/i.test(node.value)) {
        node.value = hardenRawHtmlAnchorTags(node.value);
      }
      if (Array.isArray(node.children)) {
        for (const child of node.children) walk(child);
      }
    }
    walk(tree);
  };
}

export default defineConfig({
  image: {
    layout: 'constrained',
    breakpoints: [390, 480, 720, 1080, 1440],
  },
  markdown: {
    rehypePlugins: [
      rehypeLcpFirstImage,
      rehypeDiceButtons,
      rehypeTableRollers,
      rehypeTableWrapper,
      rehypeExternalLinks,
    ],
  },
  redirects: {
    '/second-edition/players-guide/': '/players-guide/',
    '/second-edition/wardens-guide/': '/wardens-guide/',
    '/second-edition/adventures/cas-1/': '/adventures/first-party/cas-1/',
    '/second-edition/': '/',
  },
  site: siteUrl,
  integrations: [
    starlight({
      title: process.env.SRD_TITLE || 'Cairn 第二版规则参考',
      favicon: '/favicon.svg',
      components: {
        Head: './src/components/Head.astro',
        ThemeProvider: './src/components/ThemeProvider.astro',
        ThemeSelect: './src/components/ThemeSelect.astro',
      },
      customCss: ['./src/styles/cairn-theme.css', './src/styles/ttrpg-patch.css'],
      head: [
        {
          tag: 'meta',
          attrs: { property: 'og:locale', content: 'zh_CN' },
        },
        {
          tag: 'meta',
          attrs: { property: 'og:site_name', content: 'Cairn 第二版规则参考' },
        },
        {
          tag: 'link',
          attrs: { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
        },
        {
          tag: 'link',
          attrs: { rel: 'manifest', href: '/site.webmanifest' },
        },
        {
          tag: 'meta',
          attrs: { property: 'og:image', content: '/og-image.png' },
        },
        {
          tag: 'meta',
          attrs: { name: 'twitter:card', content: 'summary_large_image' },
        },
        {
          tag: 'meta',
          attrs: { name: 'twitter:image', content: '/og-image.png' },
        },
        ...analyticsHead,
      ],
      ...i18nConfig,
      sidebar: sidebarConfig,
    }),
    sitemap(),
  ],
});
