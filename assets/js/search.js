import { api, esc, ic } from './core.js';

export function normalizeSearch(value) {
  return String(value ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}

const TYPE_LABEL = { item: '情报', playbook: '手册', prompt: 'Prompt', tool: '工具' };
const TYPE_ORDER = { item: 0, playbook: 1, prompt: 2, tool: 3 };
const SUGGESTIONS = ['ACOS', 'FBA', 'Listing', '退货', '选品', 'AI'];
const MAX_RESULTS = 8;

const state = { docs: null, synonymMap: new Map(), loading: false, error: null, query: '', results: [], active: -1, timer: null };

let els = {};

function buildSynonymMap(synonyms) {
  const map = new Map();
  for (const group of synonyms?.groups || []) {
    const terms = [...new Set([group.label, ...(group.terms || [])].map(normalizeSearch).filter(Boolean))];
    for (const term of terms) {
      const merged = new Set([...(map.get(term) || []), ...terms]);
      map.set(term, [...merged]);
    }
  }
  return map;
}

async function loadIndex(force = false) {
  if (state.loading) return;
  if (state.docs && !force) return;
  state.loading = true;
  state.error = null;
  renderStatus();
  try {
    const data = await api('/api/v1/search-index.json');
    state.synonymMap = buildSynonymMap(data.synonyms);
    state.docs = (data.docs || []).map((d) => ({
      ...d,
      _title: normalizeSearch(d.title),
      _tags: normalizeSearch((d.tags || []).join(' ')),
      _text: normalizeSearch(d.text),
    }));
  } catch (e) {
    state.error = e.message || '搜索索引加载失败';
    state.docs = null;
  } finally {
    state.loading = false;
    runSearch();
  }
}

function variantsFor(token) {
  return [token, ...(state.synonymMap.get(token) || [])];
}

function scoreDoc(doc, tokens) {
  let score = 0;
  for (const token of tokens) {
    const variants = variantsFor(token);
    const inTitle = variants.some((v) => doc._title.includes(v));
    const inTags = variants.some((v) => doc._tags.includes(v));
    const inText = variants.some((v) => doc._text.includes(v));
    if (!inTitle && !inTags && !inText) return null;
    score += inTitle ? 10 : inTags ? 5 : 3;
  }
  return score;
}

function snippet(doc, tokens) {
  let idx = -1;
  for (const token of tokens) {
    for (const v of variantsFor(token)) {
      const i = doc._text.indexOf(v);
      if (i >= 0 && (idx < 0 || i < idx)) idx = i;
    }
  }
  const start = Math.max(0, idx - 18);
  const piece = doc.text.slice(start, start + 96).replace(/\s+/g, ' ').trim();
  return `${start > 0 ? '…' : ''}${piece}${start + 96 < doc.text.length ? '…' : ''}`;
}

function runSearch() {
  const input = els.input;
  if (!input) return;
  state.query = input.value.trim();
  const normQuery = normalizeSearch(state.query);
  const tokens = normQuery ? normQuery.split(' ').filter(Boolean) : [];
  state.active = -1;
  if (!state.docs) {
    state.results = [];
    render();
    return;
  }
  if (!tokens.length) {
    state.results = [];
    render();
    return;
  }
  const scored = [];
  for (const doc of state.docs) {
    const score = scoreDoc(doc, tokens);
    if (score !== null) scored.push({ doc, score });
  }
  scored.sort((a, b) => b.score - a.score || (b.doc.rank || 0) - (a.doc.rank || 0)
    || (TYPE_ORDER[a.doc.type] ?? 9) - (TYPE_ORDER[b.doc.type] ?? 9)
    || a.doc.title.localeCompare(b.doc.title, 'zh-CN'));
  state.results = scored;
  render();
}

function renderStatus() {
  if (!els.status) return;
  if (state.loading) { els.status.textContent = '正在加载搜索索引…'; return; }
  if (state.error) { els.status.textContent = '搜索索引加载失败'; return; }
  if (!state.docs) { els.status.textContent = ''; return; }
  if (!state.query) { els.status.textContent = '输入关键词开始搜索'; return; }
  els.status.textContent = state.results.length ? `找到 ${state.results.length} 条结果` : '没有找到结果';
}

function render() {
  if (!els.results) return;
  renderStatus();
  if (state.loading) {
    els.results.innerHTML = `<div class="search-state">${ic('search')}正在加载搜索索引…</div>`;
    els.foot.innerHTML = '';
    return;
  }
  if (state.error) {
    els.results.innerHTML = `<div class="search-state search-error" role="alert">${ic('alert')}<div><b>搜索索引加载失败</b><p>${esc(state.error)}</p><button type="button" class="btn btn-sm" id="search-retry">重试</button></div></div>`;
    els.foot.innerHTML = '';
    els.results.querySelector('#search-retry')?.addEventListener('click', () => loadIndex(true));
    return;
  }
  const q = normalizeSearch(state.query);
  if (!q) {
    els.results.innerHTML = `<div class="search-empty"><p>搜情报、实战手册、Prompt 或工具。支持同义词，例如 <b>ACOS</b> 也会找“广告销售成本比”。</p><div class="search-suggests">${SUGGESTIONS.map((s) => `<button type="button" class="chip" data-search-suggest="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>`;
    els.foot.innerHTML = '<span>多词用空格分隔，全部命中才显示</span>';
    return;
  }
  if (!state.results.length) {
    els.results.innerHTML = `<div class="search-empty"><p>没有找到「${esc(state.query)}」相关的内容。换个说法，或试试这些词：</p><div class="search-suggests">${SUGGESTIONS.map((s) => `<button type="button" class="chip" data-search-suggest="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>`;
    els.foot.innerHTML = '';
    return;
  }
  const tokens = q.split(' ');
  const top = state.results.slice(0, MAX_RESULTS);
  els.results.innerHTML = top.map(({ doc }, i) => `<a class="search-result" id="search-hit-${i}" href="${esc(doc.url)}" data-search-hit>
    <span class="search-type type-${esc(doc.type)}">${TYPE_LABEL[doc.type] || '内容'}</span>
    <span class="search-main"><strong>${esc(doc.title)}</strong><small>${esc(snippet(doc, tokens))}</small></span>
    <span class="search-go" aria-hidden="true">${ic('arrow-right')}</span></a>`).join('');
  els.foot.innerHTML = `<span>显示前 ${top.length} 条，共 ${state.results.length} 条</span><a href="/feed?q=${encodeURIComponent(state.query)}" data-search-all>在全部情报中查看全部 ${ic('arrow-right')}</a>`;
}

function setActive(index) {
  const links = [...els.results.querySelectorAll('[data-search-hit]')];
  if (!links.length) return;
  state.active = (index + links.length) % links.length;
  links.forEach((a, i) => a.classList.toggle('is-active', i === state.active));
  links[state.active].scrollIntoView({ block: 'nearest' });
  els.input.setAttribute('aria-activedescendant', links[state.active].id);
}

export function openSearch(initialQuery = '') {
  if (!els.dialog) return;
  if (initialQuery) els.input.value = initialQuery;
  if (!els.dialog.open) {
    if (typeof els.dialog.showModal === 'function') els.dialog.showModal();
    else els.dialog.setAttribute('open', '');
    document.documentElement.classList.add('search-open');
  }
  setTimeout(() => { els.input.focus(); els.input.select(); }, 20);
  if (!state.docs && !state.loading) loadIndex();
  else runSearch();
}

export function closeSearch() {
  if (!els.dialog || !els.dialog.open) return;
  if (typeof els.dialog.close === 'function') els.dialog.close();
  else els.dialog.removeAttribute('open');
  document.documentElement.classList.remove('search-open');
}

export function initSearch() {
  els = {
    dialog: document.getElementById('search-dialog'),
    input: document.getElementById('search-input'),
    status: document.getElementById('search-status'),
    results: document.getElementById('search-results'),
    foot: document.getElementById('search-foot'),
  };
  if (!els.dialog) return;
  document.addEventListener('click', (e) => {
    const opener = e.target.closest('[data-search-open]');
    if (opener) { e.preventDefault(); openSearch(); }
    const sug = e.target.closest('[data-search-suggest]');
    if (sug) { els.input.value = sug.dataset.searchSuggest; els.input.focus(); runSearch(); }
    if (e.target.closest('[data-search-hit], [data-search-all]')) closeSearch();
  });
  document.getElementById('search-close')?.addEventListener('click', closeSearch);
  els.dialog.addEventListener('click', (e) => { if (e.target === els.dialog) closeSearch(); });
  els.dialog.addEventListener('close', () => {
    document.documentElement.classList.remove('search-open');
    els.input.setAttribute('aria-expanded', 'false');
  });
  els.dialog.addEventListener('cancel', () => document.documentElement.classList.remove('search-open'));
  els.input.addEventListener('input', () => {
    clearTimeout(state.timer);
    state.timer = setTimeout(runSearch, 110);
  });
  els.input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(state.active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(state.active - 1); }
    else if (e.key === 'Enter') {
      const links = [...els.results.querySelectorAll('[data-search-hit]')];
      if (links.length) { e.preventDefault(); (links[state.active] || links[0]).click(); }
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !els.dialog.open) {
      const t = e.target;
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); openSearch(); }
    }
  });
}
