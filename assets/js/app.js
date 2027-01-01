import { api, ic, store, syncFavButtons, syncActionCheckboxes, toast } from './core.js';
import { initSearch, closeSearch } from './search.js';
import * as pages from './pages.js?v=1.4.1';
import { renderBreakout, renderBreakoutDetail } from './breakout.js?v=1.4.1';
import { renderImageMark } from './tools/image-mark.js';
import { renderPacking } from './tools/packing.js';
import { initLang, setLang, t, applyI18n } from './lang.js?v=1.4.1';

let meta = null;
let renderSeq = 0;
let currentNav = '';

const routes = [
  { re: /^\/$/, key: 'home', nav: 'home', render: (root) => pages.renderHome(root) },
  { re: /^\/breakout$/, key: 'breakout', nav: 'breakout', render: (root, p) => renderBreakout(root, p) },
  { re: /^\/breakout\/([^/]+)$/, key: 'breakout_detail', nav: 'breakout', render: (root, p, m) => renderBreakoutDetail(root, m[1]) },
  { re: /^\/all$/, key: 'feed', nav: 'feed', render: (root, p) => pages.renderFeed(root, p) },
  { re: /^\/hot$/, key: 'hot', nav: 'hot', render: (root, p) => pages.renderHot(root, p) },
  { re: /^\/daily$/, key: 'daily', nav: 'daily', render: (root) => pages.renderDailyList(root) },
  { re: /^\/daily\/([^/]+)$/, key: 'daily_detail', nav: 'daily', render: (root, p, m) => pages.renderDailyDetail(root, m[1]) },
  { re: /^\/item\/([^/]+)$/, key: 'item', nav: 'feed', render: (root, p, m) => pages.renderItem(root, m[1]) },
  { re: /^\/radar$/, key: 'radar', nav: 'radar', render: (root, p) => pages.renderRadar(root, p) },
  { re: /^\/tools$/, key: 'tools', nav: 'tools', render: (root) => pages.renderTools(root) },
  { re: /^\/toolkit(?:\/(image|packing))?$/, key: 'toolkit', nav: 'toolkit', render: (root, p, m) => (m[1] === 'packing' ? renderPacking(root) : renderImageMark(root)) },
  { re: /^\/library$/, key: 'library', nav: 'library', render: (root, p) => pages.renderLibrary(root, p) },
  { re: /^\/library\/([^/]+)$/, key: 'playbook', nav: 'library', render: (root, p, m) => pages.renderPlaybook(root, m[1]) },
  { re: /^\/prompts$/, key: 'prompts', nav: 'prompts', render: (root, p) => pages.renderPrompts(root, p) },
  { re: /^\/watchlist$/, key: 'watchlist', nav: 'watchlist', render: (root, p) => pages.renderWatchlist(root, p) },
  { re: /^\/nav$/, key: 'nav', nav: 'nav', render: (root) => pages.renderNav(root) },
];

function normalizePath(pathname) {
  let p = pathname || '/';
  try { p = decodeURIComponent(p); } catch { /* keep raw */ }
  p = p.replace(/\/+$/, '');
  return p || '/';
}

function matchRoute(path) {
  for (const r of routes) {
    const m = path.match(r.re);
    if (m) return { route: r, match: m };
  }
  return null;
}

function setActiveNav(nav) {
  currentNav = nav || '';
  document.querySelectorAll('[data-nav]').forEach((a) => {
    const on = a.dataset.nav === currentNav;
    a.classList.toggle('is-active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  document.querySelectorAll('[data-mnav]').forEach((a) => {
    const on = a.dataset.mnav === currentNav || (currentNav === 'feed' && a.dataset.mnav === 'feed');
    a.classList.toggle('is-active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

function setMeta(route, path) {
  const base = t('site.base');
  document.title = route ? `${t(`route.${route.key}.title`)} · ${base}` : `${t('notfound.title')} · ${base}`;
  const desc = document.querySelector('meta[name="description"]');
  if (desc) desc.setAttribute('content', route ? t(`route.${route.key}.desc`) : t('notfound.desc'));
  const canonical = document.getElementById('canonical');
  if (canonical && meta) canonical.setAttribute('href', `${meta.site_origin}${path === '/' ? '/' : path}`);
  const ogTitle = document.querySelector('meta[property="og:title"]');
  if (ogTitle) ogTitle.setAttribute('content', document.title);
  const ogUrl = document.querySelector('meta[property="og:url"]');
  if (ogUrl && meta) ogUrl.setAttribute('content', `${meta.site_origin}${path === '/' ? '/' : path}`);
}

function applyStaticText() {
  applyI18n(document);
  document.querySelectorAll('[data-build-date]').forEach((el) => {
    el.textContent = meta ? t('side.updated', { date: meta.build_date }) : t('boot.loading');
  });
}

function loadingHtml() {
  return `<div class="page-loading" role="status"><span class="loading-mark">${ic('spark')}</span><p>${t('boot.loading')}</p></div>`;
}

function errorHtml(message) {
  return `<div class="page"><div class="empty-state panel error-panel" role="alert">${ic('alert')}<h3>${t('error.title')}</h3><p>${String(message || t('error.net'))}</p><div class="empty-actions"><button type="button" class="btn" data-retry>${t('error.retry')}</button><a class="btn btn-ghost" href="/">${t('error.home')}</a></div></div></div>`;
}

async function renderRoute() {
  const seq = ++renderSeq;
  const url = new URL(location.href);
  const path = normalizePath(url.pathname);
  const found = matchRoute(path);
  const oldView = document.getElementById('view');
  closeMobileNav();
  setActiveNav(found?.route.nav || '');
  setMeta(found?.route || null, path);
  oldView.innerHTML = loadingHtml();
  oldView.removeAttribute('aria-busy');
  try {
    // Render into a detached <main>, then swap it in as #view only if this is still
    // the latest navigation. Page closures keep pointing at a connected root.
    const staging = document.createElement('main');
    staging.id = 'view';
    staging.tabIndex = -1;
    if (found) await found.route.render(staging, url.searchParams, found.match);
    else await pages.renderNotFound(staging);
    applyI18n(staging);
    if (seq !== renderSeq) return;
    oldView.replaceWith(staging);
    syncFavButtons();
    syncActionCheckboxes();
    if (url.hash) {
      const id = url.hash.slice(1);
      setTimeout(() => {
        const target = document.getElementById(id);
        if (target) { target.scrollIntoView({ block: 'start' }); target.classList.add('is-target'); }
      }, 60);
    } else {
      window.scrollTo(0, 0);
    }
  } catch (e) {
    if (seq !== renderSeq) return;
    oldView.innerHTML = errorHtml(e.message || t('error.unknown'));
  }
}

function navigate(href, { replace = false } = {}) {
  const url = new URL(href, location.href);
  if (url.origin !== location.origin) { location.href = url.href; return; }
  const next = url.pathname + url.search + url.hash;
  if (replace) history.replaceState(null, '', next); else history.pushState(null, '', next);
  renderRoute();
}

function closeMobileNav() {
  document.body.classList.remove('nav-open');
  document.getElementById('menu-btn')?.setAttribute('aria-expanded', 'false');
  const scrim = document.getElementById('scrim');
  if (scrim) scrim.hidden = true;
}

function openMobileNav() {
  document.body.classList.add('nav-open');
  document.getElementById('menu-btn')?.setAttribute('aria-expanded', 'true');
  const scrim = document.getElementById('scrim');
  if (scrim) scrim.hidden = false;
  document.querySelector('#sidebar a')?.focus();
}

async function copyFromTarget(btn) {
  const el = document.getElementById(btn.dataset.copyTarget);
  if (!el) return;
  const label = btn.dataset.copyLabel || '内容';
  const text = el.textContent || '';
  try {
    if (!navigator.clipboard || !window.isSecureContext) throw new Error('clipboard unavailable');
    await navigator.clipboard.writeText(text);
    toast(`已复制${label}`);
    const old = btn.innerHTML;
    btn.classList.add('is-copied');
    btn.innerHTML = `${ic('check')}已复制`;
    setTimeout(() => { btn.classList.remove('is-copied'); btn.innerHTML = old; }, 1600);
  } catch {
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    el.focus();
    toast(`无法访问剪贴板：已选中${label}，请按 Ctrl+C`, 'warn');
  }
}

function bindGlobal() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (a && !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey
      && !a.target && !a.hasAttribute('download')) {
      const href = a.getAttribute('href');
      if (href && !href.startsWith('#') && !href.startsWith('http:') && !href.startsWith('https:') && !href.startsWith('mailto:')) {
        const url = new URL(href, location.href);
        if (url.origin === location.origin && !url.pathname.startsWith('/api/') && !url.pathname.startsWith('/assets/')) {
          e.preventDefault();
          navigate(url.pathname + url.search + url.hash);
          return;
        }
      }
    }
    const fav = e.target.closest('[data-fav-type]');
    if (fav) {
      const on = store.toggleFav(fav.dataset.favType, fav.dataset.favId);
      toast(on ? '已加入收藏' : '已取消收藏');
      return;
    }
    const copyBtn = e.target.closest('[data-copy-target]');
    if (copyBtn) { copyFromTarget(copyBtn); return; }
    const retry = e.target.closest('[data-retry]');
    if (retry) { if (meta) renderRoute(); else boot(); }
  });

  document.addEventListener('change', (e) => {
    const box = e.target.closest('input[data-action-key]');
    if (box) store.setAction(box.dataset.actionKey, box.checked);
  });

  document.getElementById('lang-select')?.addEventListener('change', (e) => {
    setLang(e.target.value);
    applyStaticText();
    if (meta) renderRoute();
  });

  document.getElementById('menu-btn')?.addEventListener('click', () => {
    if (document.body.classList.contains('nav-open')) closeMobileNav(); else openMobileNav();
  });
  document.getElementById('scrim')?.addEventListener('click', closeMobileNav);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMobileNav(); });
  window.addEventListener('popstate', () => { if (meta) renderRoute(); });
  window.addEventListener('store:change', (e) => {
    syncFavButtons();
    syncActionCheckboxes();
    if (e.detail?.kind === 'favorites' && currentNav === 'watchlist' && !e.detail.external) renderRoute();
  });
}

async function boot() {
  initLang();
  store.init();
  initSearch();
  bindGlobal();
  applyStaticText();
  try {
    meta = await api('/api/v1/meta.json');
  } catch (e) {
    document.getElementById('view').innerHTML = errorHtml(e.message);
    return;
  }
  applyStaticText();
  const v = document.querySelector('[data-site-version]');
  if (v) v.textContent = `v${meta.site_version}`;
  await renderRoute();
}

boot();
