export const FAV_KEY = 'yanjuji.amz-intel.favorites.v1';
export const ACTION_KEY = 'yanjuji.amz-intel.actions.v1';
export const FAV_SCHEMA = 'yanjuji.amz-intel.favorites';
export const ACTION_SCHEMA = 'yanjuji.amz-intel.actions';
export const FAV_TYPES = ['item', 'playbook', 'prompt', 'tool'];

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const ic = (name, cls = '') => `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

const fetchCache = new Map();
export function api(path) {
  if (!fetchCache.has(path)) {
    const p = fetch(path, { headers: { Accept: 'application/json, text/csv, */*' } }).then((r) => {
      if (!r.ok) throw new Error(`请求失败（HTTP ${r.status}）`);
      return r.json();
    });
    fetchCache.set(path, p);
    p.catch(() => fetchCache.delete(path));
  }
  return fetchCache.get(path);
}

export function fmtDate(iso) {
  return iso ? String(iso).slice(0, 10) : '—';
}

export function daysBetween(fromISO, toISO) {
  const a = Date.parse(`${fmtDate(fromISO)}T00:00:00Z`);
  const b = Date.parse(`${fmtDate(toISO)}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

const LEVEL_CLASS = {
  官方直连: 'official', 官方索引摘要: 'official-index', 服务商自述: 'vendor', 项目仓库快照: 'repo',
  用户原声: 'voice', 站内观察: 'observed', 媒体转述: 'media', 待核实线索: 'unverified',
};
export function levelBadge(norm) {
  return `<span class="level-badge lv-${LEVEL_CLASS[norm] || 'default'}" title="来源等级：${esc(norm)}">${esc(norm)}</span>`;
}

export function catPill(key, label) {
  return `<span class="cat-pill cat-${esc(key)}"><i aria-hidden="true"></i>${esc(label)}</span>`;
}

export function favButton(type, id, withLabel = true) {
  const on = store.hasFav(type, id);
  return `<button type="button" class="fav-btn ${on ? 'is-on' : ''}" data-fav-type="${esc(type)}" data-fav-id="${esc(id)}" aria-pressed="${on}" aria-label="${on ? '取消收藏' : '加入收藏'}" title="${on ? '取消收藏' : '加入收藏'}">${ic('bookmark')}${withLabel ? `<span class="fav-label">${on ? '已收藏' : '收藏'}</span>` : ''}</button>`;
}

export function actionCheck(key, label, meta = '') {
  const on = store.isAction(key);
  return `<label class="check-row ${on ? 'is-done' : ''}"><input type="checkbox" data-action-key="${esc(key)}" ${on ? 'checked' : ''}><span class="check-box" aria-hidden="true">${ic('check')}</span><span class="check-text">${esc(label)}${meta ? `<small>${esc(meta)}</small>` : ''}</span></label>`;
}

export function actionList(keyPrefix, labels, metas = []) {
  const items = labels.map((label, i) => actionCheck(`${keyPrefix}:${i}`, label, metas[i] || '')).join('');
  return `<div class="action-list" data-action-list>${items}<p class="action-progress" aria-live="polite"></p></div>`;
}

export function updateActionListProgress(list) {
  const boxes = [...list.querySelectorAll('input[data-action-key]')];
  const done = boxes.filter((b) => b.checked).length;
  const el = list.querySelector('.action-progress');
  if (el) el.textContent = `已完成 ${done} / ${boxes.length}`;
  boxes.forEach((b) => b.closest('.check-row')?.classList.toggle('is-done', b.checked));
}

export function syncActionCheckboxes() {
  document.querySelectorAll('input[data-action-key]').forEach((input) => {
    input.checked = store.isAction(input.dataset.actionKey);
    input.closest('.check-row')?.classList.toggle('is-done', input.checked);
  });
  document.querySelectorAll('[data-action-list]').forEach(updateActionListProgress);
}

export function syncFavButtons() {
  document.querySelectorAll('[data-fav-type]').forEach((btn) => {
    const on = store.hasFav(btn.dataset.favType, btn.dataset.favId);
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on ? '取消收藏' : '加入收藏');
    btn.title = on ? '取消收藏' : '加入收藏';
    const label = btn.querySelector('.fav-label');
    if (label) label.textContent = on ? '已收藏' : '收藏';
  });
  const count = document.getElementById('fav-count');
  if (count) count.textContent = String(store.favorites.items.length);
}

export function showStorageNotice() {
  const el = document.getElementById('storage-notice');
  if (!el) return;
  el.hidden = false;
  el.innerHTML = `${ic('alert')}<span>浏览器禁用了本地存储：本次关闭页面后，收藏与勾选会丢失。</span>`;
}

export function toast(message, type = 'info') {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.dataset.type = type;
  el.classList.add('is-show');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => el.classList.remove('is-show'), 2800);
}

const emptyFavorites = () => ({ schema: FAV_SCHEMA, version: 1, items: [], topics: [] });
const emptyActions = () => ({ schema: ACTION_SCHEMA, version: 1, checked: {} });

function readJSON(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch { return null; }
}

export const store = {
  available: true,
  favorites: emptyFavorites(),
  actions: emptyActions(),

  init() {
    try {
      localStorage.setItem('__amz_probe__', '1');
      localStorage.removeItem('__amz_probe__');
    } catch { this.available = false; }
    this.reload();
    if (!this.available) showStorageNotice();
    window.addEventListener('storage', (e) => {
      if (e.key === FAV_KEY || e.key === ACTION_KEY) {
        this.reload();
        window.dispatchEvent(new CustomEvent('store:change', { detail: { kind: e.key === FAV_KEY ? 'favorites' : 'actions', external: true } }));
      }
    });
  },

  reload() {
    if (!this.available) return;
    const fav = readJSON(FAV_KEY);
    const favOut = emptyFavorites();
    if (fav && fav.schema === FAV_SCHEMA && fav.version === 1) {
      const seen = new Set();
      for (const it of Array.isArray(fav.items) ? fav.items : []) {
        if (it && FAV_TYPES.includes(it.type) && typeof it.id === 'string') {
          const k = `${it.type}:${it.id}`;
          if (!seen.has(k)) { seen.add(k); favOut.items.push({ type: it.type, id: it.id }); }
        }
      }
      favOut.topics = [...new Set((Array.isArray(fav.topics) ? fav.topics : []).filter((t) => typeof t === 'string'))];
    }
    this.favorites = favOut;
    const act = readJSON(ACTION_KEY);
    const actOut = emptyActions();
    if (act && act.schema === ACTION_SCHEMA && act.version === 1 && act.checked && typeof act.checked === 'object') {
      for (const [k, v] of Object.entries(act.checked)) if (v === true) actOut.checked[k] = true;
    }
    this.actions = actOut;
  },

  persistFavorites() {
    if (!this.available) return;
    try { localStorage.setItem(FAV_KEY, JSON.stringify(this.favorites)); }
    catch { this.available = false; showStorageNotice(); }
  },

  persistActions() {
    if (!this.available) return;
    try { localStorage.setItem(ACTION_KEY, JSON.stringify(this.actions)); }
    catch { this.available = false; showStorageNotice(); }
  },

  emit(kind) { window.dispatchEvent(new CustomEvent('store:change', { detail: { kind } })); },

  hasFav(type, id) { return this.favorites.items.some((i) => i.type === type && i.id === id); },

  toggleFav(type, id) {
    if (!FAV_TYPES.includes(type) || !id) return false;
    const idx = this.favorites.items.findIndex((i) => i.type === type && i.id === id);
    let on;
    if (idx >= 0) { this.favorites.items.splice(idx, 1); on = false; }
    else { this.favorites.items.push({ type, id }); on = true; }
    this.persistFavorites();
    this.emit('favorites');
    return on;
  },

  toggleTopic(topic) {
    const idx = this.favorites.topics.indexOf(topic);
    if (idx >= 0) this.favorites.topics.splice(idx, 1);
    else this.favorites.topics.push(topic);
    this.persistFavorites();
    this.emit('favorites');
  },

  setFavorites(items, topics) {
    this.favorites = { schema: FAV_SCHEMA, version: 1, items, topics };
    this.persistFavorites();
    this.emit('favorites');
  },

  clearFavorites() { this.setFavorites([], []); },

  isAction(key) { return this.actions.checked[key] === true; },

  setAction(key, on) {
    if (on) this.actions.checked[key] = true; else delete this.actions.checked[key];
    this.persistActions();
    this.emit('actions');
  },
};
