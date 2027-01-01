import { api, ic, store, syncFavButtons, syncActionCheckboxes, toast } from './core.js';
import { initSearch, closeSearch } from './search.js';
import * as pages from './pages.js';
import { renderProfit, renderInventory, renderListing } from './tools/toolkit.js';

let meta = null;
let renderSeq = 0;
let currentNav = '';

const routes = [
  { re: /^\/$/, nav: 'home', title: '精选首页', desc: '今日经营简报、热点榜与最新亚马逊卖家情报。', render: (root) => pages.renderHome(root) },
  { re: /^\/feed$/, nav: 'feed', title: '全部情报', desc: '全部亚马逊卖家情报，按分类、角色与来源级别筛选。', render: (root, p) => pages.renderFeed(root, p) },
  { re: /^\/hot$/, nav: 'hot', title: '热点榜', desc: '站内热度 Top 30，按来源日期查看近 7 天 / 近 30 天。', render: (root, p) => pages.renderHot(root, p) },
  { re: /^\/daily$/, nav: 'daily', title: '日报', desc: '亚马逊经营日报：30 秒版、晨会版、今日动作与风险雷达。', render: (root) => pages.renderDailyList(root) },
  { re: /^\/daily\/([^/]+)$/, nav: 'daily', title: '日报详情', desc: '日报的 30 秒版、晨会版、今日动作与风险雷达。', render: (root, p, m) => pages.renderDailyDetail(root, m[1]) },
  { re: /^\/item\/([^/]+)$/, nav: 'feed', title: '情报详情', desc: '这条情报的核心事实、详细解读、为什么值得关注与可参考做法，以及来源和决策分构成。', render: (root, p, m) => pages.renderItem(root, m[1]) },
  { re: /^\/radar$/, nav: 'radar', title: '卖家痛点雷达', desc: '1,200 条亚马逊卖家痛点、社区原声与开源项目。', render: (root, p) => pages.renderRadar(root, p) },
  { re: /^\/tools$/, nav: 'tools', title: '工具与开源', desc: '99 个亚马逊卖家工具：官方、商业与开源项目。', render: (root) => pages.renderTools(root) },
  { re: /^\/toolkit\/(profit|inventory|listing)$/, nav: 'toolkit', title: '卖家工具箱', desc: '利润与保本 ACOS、库存补货、Listing 合规体检。', render: (root, p, m) => (m[1] === 'profit' ? renderProfit(root, meta) : m[1] === 'inventory' ? renderInventory(root, meta) : renderListing(root, meta)) },
  { re: /^\/library$/, nav: 'library', title: '实战手册', desc: '12 篇亚马逊实战手册，附清单、常见误区与来源。', render: (root, p) => pages.renderLibrary(root, p) },
  { re: /^\/library\/([^/]+)$/, nav: 'library', title: '实战手册', desc: '可执行的亚马逊运营手册：步骤、清单、常见误区与来源。', render: (root, p, m) => pages.renderPlaybook(root, m[1]) },
  { re: /^\/prompts$/, nav: 'prompts', title: 'Prompt 合集', desc: '10 个中英双语亚马逊运营 Prompt。', render: (root, p) => pages.renderPrompts(root, p) },
  { re: /^\/watchlist$/, nav: 'watchlist', title: '我的关注', desc: '本地保存的收藏与主题订阅，可导出 JSON。', render: (root) => pages.renderWatchlist(root) },
  { re: /^\/about$/, nav: 'about', title: '关于 / 方法 / API', desc: '关于本站、方法、来源等级、评分口径与公开 API。', render: (root) => pages.renderAbout(root) },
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
  const base = '盐焗鸡炒饭 · 亚马逊经营情报站';
  document.title = route ? `${route.title} · ${base}` : `页面不存在 · ${base}`;
  const desc = document.querySelector('meta[name="description"]');
  if (desc) desc.setAttribute('content', route ? route.desc : '这条路径不在情报站里。');
  const canonical = document.getElementById('canonical');
  if (canonical && meta) canonical.setAttribute('href', `${meta.site_origin}${path === '/' ? '/' : path}`);
  const ogTitle = document.querySelector('meta[property="og:title"]');
  if (ogTitle) ogTitle.setAttribute('content', document.title);
  const ogUrl = document.querySelector('meta[property="og:url"]');
  if (ogUrl && meta) ogUrl.setAttribute('content', `${meta.site_origin}${path === '/' ? '/' : path}`);
}

function loadingHtml() {
  return `<div class="page-loading" role="status"><span class="loading-mark">${ic('spark')}</span><p>正在载入…</p></div>`;
}

function errorHtml(message) {
  return `<div class="page"><div class="empty-state panel error-panel" role="alert">${ic('alert')}<h3>内容加载失败</h3><p>${String(message || '网络或数据文件暂时不可用。')}</p><div class="empty-actions"><button type="button" class="btn" data-retry>重试</button><a class="btn btn-ghost" href="/">回首页</a></div></div></div>`;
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
    oldView.innerHTML = errorHtml(e.message || '未知错误');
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
  store.init();
  initSearch();
  bindGlobal();
  try {
    meta = await api('/api/v1/meta.json');
  } catch (e) {
    document.getElementById('view').innerHTML = errorHtml(e.message);
    return;
  }
  document.querySelectorAll('[data-build-date]').forEach((el) => { el.textContent = `数据截至 ${meta.build_date}`; });
  const v = document.querySelector('[data-site-version]');
  if (v) v.textContent = `v${meta.site_version}`;
  await renderRoute();
}

boot();
