const DICE_REGEX = /(?<![a-zA-Z0-9_\/.#-])(\d*d(?:4|6|8|10|12|20|66|100)(?:\s*[+\-]\s*(?:\d*d(?:4|6|8|10|12|20|66|100)|\d+))*)(?![a-zA-Z0-9_])/gi;
const SKIP_TAGS = new Set(['CODE', 'PRE', 'A', 'BUTTON', 'SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'TH']);

const state = {
  history: [],
  trayCollapsed: true,
};

let escapeListenerBound = false;
let statusRafId = null;

const tableMetaMap = new WeakMap();

function rollFormula(formula) {
  const clean = formula.toLowerCase().replace(/\s+/g, '');
  const tokens = clean.match(/([+-]?[^+-]+)/g);
  if (!tokens) return null;

  let total = 0;
  const details = [];

  for (const token of tokens) {
    const sign = token.startsWith('-') ? -1 : 1;
    const body = token.replace(/^[+-]/, '');

    const diceMatch = body.match(/^(\d*)d(\d+)$/);
    if (diceMatch) {
      const count = diceMatch[1] ? parseInt(diceMatch[1], 10) : 1;
      const sides = parseInt(diceMatch[2], 10);
      if (sides === 66) {
        const tens = Math.floor(Math.random() * 6) + 1;
        const ones = Math.floor(Math.random() * 6) + 1;
        const val = tens * 10 + ones;
        total += sign * val;
        details.push(`${sign < 0 ? '-' : ''}[${tens}, ${ones}]`);
      } else {
        const rolls = [];
        let subSum = 0;
        for (let i = 0; i < Math.min(count, 50); i++) {
          const r = Math.floor(Math.random() * sides) + 1;
          rolls.push(r);
          subSum += r;
        }
        total += sign * subSum;
        details.push(`${sign < 0 ? '-' : ''}[${rolls.join(', ')}]`);
      }
    } else if (/^\d+$/.test(body)) {
      const num = parseInt(body, 10);
      total += sign * num;
      details.push(`${sign < 0 ? '-' : '+'}${num}`);
    } else {
      return null;
    }
  }

  return { total, detail: details.join(' ') };
}

function closeDicePanel(restoreFocus = false) {
  state.trayCollapsed = true;
  const panel = document.getElementById('cairn-dice-panel');
  const toggleBtn = document.getElementById('cairn-dice-toggle');
  if (panel) panel.hidden = true;
  if (toggleBtn) {
    toggleBtn.setAttribute('aria-expanded', 'false');
    if (restoreFocus) toggleBtn.focus();
  }
}

function ensureDiceTray() {
  let tray = document.getElementById('cairn-dice-tray');
  if (tray) return tray;

  state.trayCollapsed = true;

  tray = document.createElement('div');
  tray.id = 'cairn-dice-tray';
  tray.className = 'cairn-dice-tray';

  const status = document.createElement('div');
  status.id = 'cairn-dice-status';
  status.className = 'cairn-sr-only';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');

  const panel = document.createElement('div');
  panel.id = 'cairn-dice-panel';
  panel.className = 'cairn-dice-panel';
  panel.hidden = true;

  const header = document.createElement('div');
  header.className = 'cairn-dice-header';
  header.innerHTML = `
    <strong class="cairn-dice-title"><span aria-hidden="true">🎲</span> 投骰记录</strong>
    <div class="cairn-dice-actions">
      <button id="cairn-dice-clear" type="button" class="cairn-dice-action-btn">清空</button>
      <button id="cairn-dice-close" type="button" class="cairn-dice-action-btn cairn-dice-close-btn" aria-label="收起投骰记录"><span aria-hidden="true">✕</span></button>
    </div>
  `;

  const list = document.createElement('div');
  list.id = 'cairn-dice-list';
  list.className = 'cairn-dice-list';

  panel.appendChild(header);
  panel.appendChild(list);

  const toggleBtn = document.createElement('button');
  toggleBtn.id = 'cairn-dice-toggle';
  toggleBtn.className = 'cairn-dice-toggle';
  toggleBtn.type = 'button';
  toggleBtn.title = '打开或收起投骰记录面板';
  toggleBtn.setAttribute('aria-controls', 'cairn-dice-panel');
  toggleBtn.setAttribute('aria-expanded', 'false');
  toggleBtn.innerHTML =
    '<span aria-hidden="true">🎲</span> <span id="cairn-dice-last-badge">投骰</span><span class="sr-only"> 打开或收起投骰记录面板</span>';

  toggleBtn.addEventListener('click', () => {
    state.trayCollapsed = !state.trayCollapsed;
    panel.hidden = state.trayCollapsed;
    toggleBtn.setAttribute('aria-expanded', String(!state.trayCollapsed));
  });

  header.querySelector('#cairn-dice-close').addEventListener('click', () => {
    closeDicePanel(true);
  });

  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !state.trayCollapsed && !panel.hidden) {
      e.preventDefault();
      e.stopPropagation();
      closeDicePanel(true);
    }
  });

  if (!escapeListenerBound) {
    escapeListenerBound = true;
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || state.trayCollapsed) return;
      const currentPanel = document.getElementById('cairn-dice-panel');
      if (!currentPanel || currentPanel.hidden) return;
      e.preventDefault();
      closeDicePanel(true);
    });
  }

  header.querySelector('#cairn-dice-clear').addEventListener('click', () => {
    state.history = [];
    renderDiceList();
    const badge = document.getElementById('cairn-dice-last-badge');
    if (badge) badge.textContent = '投骰';
  });

  tray.appendChild(status);
  tray.appendChild(panel);
  tray.appendChild(toggleBtn);
  document.body.appendChild(tray);
  renderDiceList();

  return tray;
}

function pulseToggleButton() {
  const toggleBtn = document.getElementById('cairn-dice-toggle');
  if (!toggleBtn || typeof toggleBtn.animate !== 'function') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  toggleBtn.animate(
    [
      { boxShadow: '0 0 0 0 rgba(242, 196, 136, 0.7)', transform: 'scale(1)' },
      { boxShadow: '0 0 0 8px rgba(242, 196, 136, 0)', transform: 'scale(1.05)' },
      { boxShadow: '0 0 0 0 rgba(242, 196, 136, 0)', transform: 'scale(1)' },
    ],
    { duration: 400, easing: 'ease-out' }
  );
}

function addDiceRecord(title, resultStr, detailStr) {
  ensureDiceTray();
  state.history.unshift({
    title,
    result: resultStr,
    detail: detailStr,
  });
  if (state.history.length > 5) state.history.pop();

  const panel = document.getElementById('cairn-dice-panel');
  if (!state.trayCollapsed && panel) {
    panel.hidden = false;
  }

  const summary = `${title}: ${resultStr}`;
  const badge = document.getElementById('cairn-dice-last-badge');
  if (badge) badge.textContent = summary;

  const status = document.getElementById('cairn-dice-status');
  if (status) {
    if (statusRafId !== null) cancelAnimationFrame(statusRafId);
    status.textContent = '';
    statusRafId = requestAnimationFrame(() => {
      status.textContent = summary;
      statusRafId = null;
    });
  }

  pulseToggleButton();
  renderDiceList();
}

function renderDiceList() {
  const list = document.getElementById('cairn-dice-list');
  if (!list) return;

  if (state.history.length === 0) {
    list.innerHTML = '<div class="cairn-dice-empty">暂无投骰记录</div>';
    return;
  }

  list.innerHTML = state.history
    .map(
      (item, idx) => `
      <div class="cairn-dice-item${idx === 0 ? ' is-latest' : ''}">
        <div>
          <div class="cairn-dice-item-title">${item.title}</div>
          <div class="cairn-dice-item-detail">${item.detail}</div>
        </div>
        <div class="cairn-dice-item-result">${item.result}</div>
      </div>`
    )
    .join('');
}

function hydrateDiceNodes(main) {
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue || !DICE_REGEX.test(node.nodeValue)) return NodeFilter.FILTER_REJECT;
      let parent = node.parentElement;
      while (parent && parent !== main) {
        if (SKIP_TAGS.has(parent.tagName) || parent.classList.contains('dice-roll')) {
          return NodeFilter.FILTER_REJECT;
        }
        parent = parent.parentElement;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);

  nodes.forEach((textNode) => {
    const frag = document.createDocumentFragment();
    let lastIdx = 0;
    const text = textNode.nodeValue;
    DICE_REGEX.lastIndex = 0;
    let match;

    while ((match = DICE_REGEX.exec(text)) !== null) {
      if (match.index > lastIdx) {
        frag.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dice-roll';
      btn.textContent = match[1];
      btn.dataset.formula = match[1];
      btn.title = `点击投掷 ${match[1]}`;
      frag.appendChild(btn);
      lastIdx = DICE_REGEX.lastIndex;
    }

    if (lastIdx < text.length) {
      frag.appendChild(document.createTextNode(text.slice(lastIdx)));
    }
    textNode.parentNode.replaceChild(frag, textNode);
  });
}

function hydrateTableRollers(main) {
  const tables = main.querySelectorAll('table');
  tables.forEach((table) => {
    if (table.dataset.cairnRollerBound) return;
    table.dataset.cairnRollerBound = 'true';

    const thFirst = table.querySelector('thead th:first-child');
    const rows = Array.from(table.querySelectorAll('tbody tr'));
    if (!thFirst || rows.length < 2) return;

    let maxVal = 0;
    const rowRanges = [];

    rows.forEach((row, idx) => {
      const td = row.querySelector('td:first-child');
      if (!td) return;
      const txt = td.textContent.trim();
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

    if (rowRanges.length < 2) return;
    if (maxVal === 0) maxVal = rows.length;

    const thText = thFirst.textContent.toLowerCase();
    let diceFormula = `1d${maxVal}`;
    if (thText.includes('2d6')) diceFormula = '2d6';
    else if (thText.includes('d20') || maxVal === 20) diceFormula = '1d20';
    else if (thText.includes('d12') || maxVal === 12) diceFormula = '1d12';
    else if (thText.includes('d10') || maxVal === 10) diceFormula = '1d10';
    else if (thText.includes('d8') || maxVal === 8) diceFormula = '1d8';
    else if (thText.includes('d6') || maxVal === 6) diceFormula = '1d6';
    else if (thText.includes('d66') || maxVal === 66) diceFormula = '1d66';
    else if (thText.includes('d100') || maxVal === 100) diceFormula = '1d100';

    tableMetaMap.set(table, { diceFormula, rowRanges });

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cairn-table-roll-btn';
    btn.innerHTML = '<span aria-hidden="true">🎲</span> 投点';
    btn.title = `随机投掷此表 (${diceFormula})`;
    thFirst.appendChild(btn);
  });
}

function bindDelegatedClick(main) {
  if (main.dataset.diceDelegated) return;
  main.dataset.diceDelegated = 'true';

  main.addEventListener('click', (e) => {
    const diceBtn = e.target.closest('button.dice-roll');
    if (diceBtn) {
      e.stopPropagation();
      const res = rollFormula(diceBtn.dataset.formula);
      if (res) {
        addDiceRecord(diceBtn.dataset.formula.toUpperCase(), res.total, res.detail);
      }
      return;
    }

    const tableBtn = e.target.closest('button.cairn-table-roll-btn');
    if (tableBtn) {
      e.stopPropagation();
      const table = tableBtn.closest('table');
      const meta = table ? tableMetaMap.get(table) : null;
      if (!meta) return;

      const res = rollFormula(meta.diceFormula);
      if (!res) return;

      let hit = meta.rowRanges.find((r) => res.total >= r.start && res.total <= r.end);
      if (!hit) hit = meta.rowRanges[Math.min(res.total - 1, meta.rowRanges.length - 1)];

      if (hit && hit.row) {
        table.querySelectorAll('.cairn-row-highlight').forEach((el) => el.classList.remove('cairn-row-highlight'));
        hit.row.classList.add('cairn-row-highlight');
        const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        hit.row.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'nearest' });
        setTimeout(() => hit.row.classList.remove('cairn-row-highlight'), 2000);
      }

      addDiceRecord(`查表 (${meta.diceFormula})`, res.total, res.detail);
    }
  });
}

export function initDiceRoller() {
  const main = document.querySelector('.sl-markdown-content');
  if (!main) return;
  ensureDiceTray();
  bindDelegatedClick(main);
  hydrateDiceNodes(main);
  hydrateTableRollers(main);
}
