import {
  api, esc, ic, fmtDate, daysBetween, levelBadge, catPill, favButton,
  actionList, syncActionCheckboxes, store, toast, FAV_SCHEMA, FAV_TYPES,
} from './core.js';
import { t, pick, siteLabel } from './lang.js';
import { breakoutTop3Html } from './breakout.js';

const catLabel = (meta, key) => meta.categories.find((c) => c.key === key)?.label || key;
const sourceLevelLabel = (meta, norm) => meta.source_levels.find((s) => s.norm === norm) || { norm, reliability: 0, weight: 0 };
const siteTags = (d) => (d?.sites || []).map((s) => `<span class="site-tag">${esc(siteLabel(s))}</span>`).join('');

function pageHead(eyebrow, title, lede, extra = '') {
  return `<header class="page-head"><div><p class="eyebrow">${eyebrow}</p><h1>${title}</h1><p class="lede">${lede}</p></div>${extra}</header>`;
}

function emptyState(iconName, title, text, actions = '') {
  return `<div class="empty-state panel">${ic(iconName)}<h3>${title}</h3><p>${text}</p>${actions ? `<div class="empty-actions">${actions}</div>` : ''}</div>`;
}

function feedCard(item, meta) {
  const label = catLabel(meta, item.category_key);
  return `<article class="feed-card" data-cat="${esc(item.category_key)}">
    <div class="feed-main">
      <div class="feed-kicker">${catPill(item.category_key, label)}<span class="feed-type">${esc(item.item_type)}</span><time datetime="${esc(item.added_at)}">${fmtDate(item.added_at)}</time></div>
      <h3 class="feed-title"><a href="/item/${esc(item.slug)}" title="${esc(item.title)}">${esc(item.title)}</a></h3>
      <p class="feed-summary">${esc(item.summary)}</p>
      <p class="feed-summary"><b>${esc(t('feed.why'))}</b>${esc(item.why)}</p>
      <div class="feed-meta">${levelBadge(item.source_level_norm)}<span class="meta-item">${ic('clock')}${esc(t('common.minutes', { n: item.read_minutes }))}</span><span class="meta-item">${ic('spark')}${esc(t('feed.heat'))} ${item.heat_score}</span></div>
    </div>
    <div class="feed-side"><div class="score-box"><span>${esc(t('feed.score'))}</span><b class="num">${item.decision_score}</b></div>${favButton('item', item.id, false)}</div>
  </article>`;
}

function hotRow(item, rank, maxHeat, meta) {
  const change = item.heat_change === null || item.heat_change === undefined ? '—' : (item.heat_change > 0 ? `+${item.heat_change}` : String(item.heat_change));
  const changeCls = item.heat_change > 0 ? 'up' : item.heat_change < 0 ? 'down' : '';
  const width = maxHeat > 0 ? Math.max(4, Math.round((item.heat_score / maxHeat) * 100)) : 0;
  return `<a class="hot-row" href="/item/${esc(item.slug)}">
    <span class="hot-rank ${rank <= 3 ? 'is-top' : ''}">${String(rank).padStart(2, '0')}</span>
    <span class="hot-main"><span class="hot-kicker">${catPill(item.category_key, catLabel(meta, item.category_key))}${levelBadge(item.source_level_norm)}</span>
      <strong class="hot-title" title="${esc(item.title)}">${esc(item.title)}</strong>
      <span class="feed-summary">${esc(item.summary)}</span>
      <span class="hot-meta">决策分 ${item.decision_score} · 来源日期 ${fmtDate(item.published_at)}</span></span>
    <span class="hot-side"><span class="hot-heat"><b class="num">${item.heat_score}</b><small>热度</small></span>
      <span class="heat-bar" aria-hidden="true"><i style="width:${width}%"></i></span>
      <span class="hot-change ${changeCls}">${change}</span></span>
  </a>`;
}

function relatedItems(items, current, n = 3) {
  return items.filter((i) => i.category_key === current.category_key && i.id !== current.id)
    .sort((a, b) => b.decision_score - a.decision_score || a.id.localeCompare(b.id)).slice(0, n);
}

/* ============================== 首页 ============================== */
export async function renderHome(root) {
  const [meta, itemsData, dailyData, breakoutsData] = await Promise.all([
    api('/api/v1/meta.json'), api('/api/v1/items.json'), api('/api/v1/daily.json'), api('/api/v1/breakouts.json'),
  ]);
  const items = itemsData.items;
  const issues = dailyData.issues;
  const latest = issues[0];
  const hot = [...items].sort((a, b) => b.heat_score - a.heat_score || b.decision_score - a.decision_score).slice(0, 5);
  const maxHeat = hot.length ? hot[0].heat_score : 1;

  const hero = latest ? `<section class="hero" aria-labelledby="hero-title">
      <div class="hero-glow" aria-hidden="true"></div>
      <div class="hero-top"><span class="hero-pill">${esc(t('home.hero.pill'))}</span><span class="hero-date">${esc(t('side.updated', { date: meta.build_date }))} · ${esc(t('home.latest_issue'))} ${esc(latest.date)}</span></div>
      <h1 id="hero-title">${esc(latest.title)}</h1>
      <p class="hero-lead">${esc(latest.lead)}</p>
      <ul class="hero-points">${(latest.summary_30s || []).slice(0, 3).map((p, i) => { const t = latest.items[i]; return `<li><span>${String(i + 1).padStart(2, '0')}</span><p>${t ? `<a href="/item/${esc(t.slug)}">${esc(p)}</a>` : esc(p)}</p></li>`; }).join('')}</ul>
      <div class="hero-stats">
        <div><strong class="num">${new Set(latest.items.map((i) => i.id)).size}</strong><span>${esc(t('home.stats.intel'))}</span></div>
        <div><strong class="num">${latest.actions.length}</strong><span>${esc(t('home.stats.actions'))}</span></div>
        <div><strong class="num">${latest.risks.length}</strong><span>${esc(t('home.stats.risks'))}</span></div>
      </div>
      <div class="hero-actions"><a class="btn btn-gold" href="/daily/${esc(latest.date)}">${esc(t('home.hero.read_daily'))} ${ic('arrow-right')}</a><a class="btn btn-ghost-dark" href="/breakout">${esc(t('home.hero.open_breakout'))}</a></div>
    </section>` : `<section class="hero hero-empty"><div class="hero-top"><span class="hero-pill">${esc(t('home.hero.pill'))}</span><span class="hero-date">${esc(t('side.updated', { date: meta.build_date }))}</span></div><h1 id="hero-title">${esc(t('home.no_daily'))}</h1><p class="hero-lead">${esc(t('home.no_daily_text'))}</p></section>`;

  const actionPanel = latest
    ? `<section class="panel side-panel"><div class="side-head"><div><span class="eyebrow">Today's actions</span><h2>${esc(t('home.actions.title'))}</h2></div><a class="text-link" href="/daily/${esc(latest.date)}">${esc(t('home.actions.view'))}</a></div>${actionList(`daily:${latest.date}`, latest.actions)}<p class="panel-note">${esc(t('home.actions.note'))}</p></section>`
    : `<section class="panel side-panel"><div class="side-head"><h2>今日动作清单</h2></div><p class="muted">暂无日报，也就没有今日动作。</p></section>`;

  const review = [
    latest?.editor_note || '这周哪一个动作，是你亲自检查过，而不是假设它已完成？',
    '本周哪一个数字（点击、转化、退货、库存天数）你真正用来做过决定？',
    '如果只能保留一个工具或一个渠道，你会保留哪个，为什么？',
  ];

  root.innerHTML = `<div class="page home-page">
    <div class="home-grid">
      <div class="home-main">
        ${hero}
        ${breakoutTop3Html(breakoutsData)}
        <section class="panel hot-panel" aria-labelledby="home-hot-title">
          <div class="panel-head"><div><span class="eyebrow">Trending now</span><h2 id="home-hot-title">${esc(t('home.hot.title'))} <small>Top 5</small></h2></div><a class="text-link" href="/hot">${esc(t('home.hot.view'))} ${ic('arrow-right')}</a></div>
          <div class="hot-list">${hot.map((it, i) => hotRow(it, i + 1, maxHeat, meta)).join('')}</div>
          <p class="panel-note">热度是站内相对值：决策分×10 + 来源权重×120 + 编辑加权（0/20/40），不是 Amazon 搜索指数或真实流量。</p>
        </section>
        <section class="home-feed" aria-labelledby="home-feed-title">
          <div class="section-head"><div><span class="eyebrow">Latest intelligence</span><h2 id="home-feed-title">${esc(t('home.feed.title'))} <small>${esc(t('home.feed.count', { n: items.length }))}</small></h2></div><a class="text-link" href="/all">${esc(t('home.feed.all'))} ${ic('arrow-right')}</a></div>
          <div id="home-feed-list"></div>
          <div class="load-more-wrap"><button type="button" class="btn btn-ghost" id="home-load-more"></button></div>
        </section>
      </div>
      <aside class="home-side" aria-label="今日侧栏">
        ${actionPanel}
        <section class="panel side-panel toolkit-quick"><div class="side-head"><div><span class="eyebrow">Toolkit</span><h2>${esc(t('home.toolkit.title'))}</h2></div><a class="text-link" href="/toolkit/image">${esc(t('home.toolkit.all'))}</a></div>
          <a href="/toolkit/image"><span class="quick-ic">${ic('shield')}</span><span><b>${esc(t('home.toolkit.image'))}</b><small>${esc(t('home.quick.image_sub'))}</small></span>${ic('arrow-right')}</a>
          <a href="/toolkit/packing"><span class="quick-ic">${ic('box')}</span><span><b>${esc(t('home.toolkit.packing'))}</b><small>${esc(t('home.quick.packing_sub'))}</small></span>${ic('arrow-right')}</a>
        </section>
        <section class="panel side-panel review-panel"><div class="side-head"><div><span class="eyebrow">Weekly review</span><h2>${esc(t('home.review.title'))}</h2></div></div>
          <ol class="review-list">${review.map((q) => `<li>${esc(q)}</li>`).join('')}</ol>
          <p class="panel-note">${esc(t('home.review.note'))}</p>
        </section>
        <a class="radar-promo" href="/radar"><span class="eyebrow">Seller pain radar</span><strong>${esc(t('home.radar.title'))}</strong><p>${esc(t('home.radar.text', { n: meta.counts.inspirations.toLocaleString('en-US') }))}</p><span class="promo-link">${esc(t('home.radar.link'))} ${ic('arrow-right')}</span></a>
      </aside>
    </div>
  </div>`;

  const listEl = root.querySelector('#home-feed-list');
  const moreBtn = root.querySelector('#home-load-more');
  let visible = 6;
  const groupCount = new Map();
  items.forEach((it) => groupCount.set(it.added_at, (groupCount.get(it.added_at) || 0) + 1));
  const drawFeed = () => {
    const slice = items.slice(0, visible);
    const groups = [];
    for (const it of slice) {
      let g = groups.find((x) => x.date === it.added_at);
      if (!g) { g = { date: it.added_at, items: [] }; groups.push(g); }
      g.items.push(it);
    }
    listEl.innerHTML = groups.map((g) => `<div class="timeline-group">
      <div class="timeline-date"><span class="timeline-dot" aria-hidden="true"></span><div><b>${fmtDate(g.date)}</b><small>${esc(g.date === meta.build_date ? t('home.today') : t('home.collected'))} · ${esc(t('home.feed.count', { n: groupCount.get(g.date) }))}</small></div></div>
      <div class="feed-stack">${g.items.map((it) => feedCard(it, meta)).join('')}</div></div>`).join('');
    const left = items.length - visible;
    moreBtn.textContent = left > 0 ? t('home.more', { n: left }) : t('home.all_shown');
    moreBtn.disabled = left <= 0;
    moreBtn.hidden = left <= 0;
  };
  moreBtn.addEventListener('click', () => { visible += 6; drawFeed(); });
  drawFeed();
  syncActionCheckboxes();
}

/* ============================== 全部情报 ============================== */
export async function renderFeed(root, params) {
  const [meta, itemsData] = await Promise.all([api('/api/v1/meta.json'), api('/api/v1/items.json')]);
  const items = itemsData.items;
  const roles = [...new Set(items.flatMap((i) => i.roles || []))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
  const state = {
    q: params.get('q') || '', cat: params.get('cat') || '', role: params.get('role') || '',
    level: params.get('level') || '', sort: params.get('sort') || 'latest',
  };
  const validCats = new Set(meta.categories.map((c) => c.key));
  if (!validCats.has(state.cat)) state.cat = '';
  if (!roles.includes(state.role)) state.role = '';
  if (!meta.source_levels.some((l) => l.norm === state.level)) state.level = '';
  if (!['latest', 'score', 'heat'].includes(state.sort)) state.sort = 'latest';

  root.innerHTML = `<div class="page feed-page">
    ${pageHead('All intelligence', t('route.feed.title'), t('route.feed.desc'), `<div class="page-head-mark" aria-hidden="true">${ic('feed')}<span>${items.length}<br>${esc(t('feed.editorial'))}</span></div>`)}
    <section class="panel filter-panel" aria-label="筛选条件">
      <label class="search-field"><span class="sr-only">搜索情报</span>${ic('search')}<input type="search" id="feed-q" placeholder="搜索标题、摘要、标签或来源…" value="${esc(state.q)}" autocomplete="off"></label>
      <div class="chips" role="group" aria-label="分类">${[{ key: '', label: '全部', count: items.length }, ...meta.categories].map((c) => `<button type="button" class="chip ${state.cat === c.key ? 'is-active' : ''}" data-feed-cat="${esc(c.key)}" aria-pressed="${state.cat === c.key}">${esc(c.label)} <small>${c.count}</small></button>`).join('')}</div>
      <div class="filter-row">
        <label class="select-field"><span>角色</span><select id="feed-role"><option value="">全部角色</option>${roles.map((r) => `<option value="${esc(r)}" ${r === state.role ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label>
        <label class="select-field"><span>来源级别</span><select id="feed-level"><option value="">全部级别</option>${meta.source_levels.map((l) => `<option value="${esc(l.norm)}" ${l.norm === state.level ? 'selected' : ''}>${esc(l.norm)}</option>`).join('')}</select></label>
        <label class="select-field"><span>排序</span><select id="feed-sort"><option value="latest" ${state.sort === 'latest' ? 'selected' : ''}>最新收录</option><option value="score" ${state.sort === 'score' ? 'selected' : ''}>决策分</option><option value="heat" ${state.sort === 'heat' ? 'selected' : ''}>热度</option></select></label>
        <span class="result-count" id="feed-count" aria-live="polite"></span>
      </div>
    </section>
    <div id="feed-results" class="feed-results"></div>
  </div>`;

  const resultsEl = root.querySelector('#feed-results');
  const countEl = root.querySelector('#feed-count');
  const norm = (s) => String(s || '').normalize('NFKC').toLowerCase();
  const writeURL = () => {
    const p = new URLSearchParams();
    if (state.q.trim()) p.set('q', state.q.trim());
    if (state.cat) p.set('cat', state.cat);
    if (state.role) p.set('role', state.role);
    if (state.level) p.set('level', state.level);
    if (state.sort !== 'latest') p.set('sort', state.sort);
    const qs = p.toString();
    history.replaceState(null, '', `/all${qs ? `?${qs}` : ''}`);
  };
  const draw = () => {
    const tokens = norm(state.q).split(/\s+/).filter(Boolean);
    let list = items.filter((it) => {
      if (state.cat && it.category_key !== state.cat) return false;
      if (state.role && !(it.roles || []).includes(state.role)) return false;
      if (state.level && it.source_level_norm !== state.level) return false;
      if (tokens.length) {
        const hay = norm([it.title, it.summary, it.why, (it.tags || []).join(' '), it.source.name, it.category, it.item_type].join(' '));
        if (!tokens.every((t) => hay.includes(t))) return false;
      }
      return true;
    });
    if (state.sort === 'score') list.sort((a, b) => b.decision_score - a.decision_score || b.added_at.localeCompare(a.added_at) || a.id.localeCompare(b.id));
    else if (state.sort === 'heat') list.sort((a, b) => b.heat_score - a.heat_score || b.decision_score - a.decision_score);
    else list.sort((a, b) => b.added_at.localeCompare(a.added_at) || b.decision_score - a.decision_score || a.id.localeCompare(b.id));
    countEl.textContent = `共 ${list.length} 条`;
    resultsEl.innerHTML = list.length
      ? `<div class="feed-stack">${list.map((it) => feedCard(it, meta)).join('')}</div>`
      : emptyState('search', '没有符合条件的情报', '换一个关键词，或清除部分筛选条件再看看。', `<button type="button" class="btn" id="feed-clear">清除全部筛选</button>`);
  };
  let timer;
  root.querySelector('#feed-q').addEventListener('input', (e) => {
    state.q = e.target.value;
    clearTimeout(timer);
    timer = setTimeout(() => { writeURL(); draw(); }, 150);
  });
  root.querySelectorAll('[data-feed-cat]').forEach((btn) => btn.addEventListener('click', () => {
    state.cat = btn.dataset.feedCat;
    root.querySelectorAll('[data-feed-cat]').forEach((b) => { b.classList.toggle('is-active', b === btn); b.setAttribute('aria-pressed', String(b === btn)); });
    writeURL(); draw();
  }));
  root.querySelector('#feed-role').addEventListener('change', (e) => { state.role = e.target.value; writeURL(); draw(); });
  root.querySelector('#feed-level').addEventListener('change', (e) => { state.level = e.target.value; writeURL(); draw(); });
  root.querySelector('#feed-sort').addEventListener('change', (e) => { state.sort = e.target.value; writeURL(); draw(); });
  resultsEl.addEventListener('click', (e) => {
    if (!e.target.closest('#feed-clear')) return;
    state.q = ''; state.cat = ''; state.role = ''; state.level = ''; state.sort = 'latest';
    root.querySelector('#feed-q').value = '';
    root.querySelector('#feed-role').value = ''; root.querySelector('#feed-level').value = ''; root.querySelector('#feed-sort').value = 'latest';
    root.querySelectorAll('[data-feed-cat]').forEach((b) => { b.classList.toggle('is-active', b.dataset.feedCat === ''); b.setAttribute('aria-pressed', String(b.dataset.feedCat === '')); });
    writeURL(); draw();
  });
  draw();
}

/* ============================== 热点榜 ============================== */
export async function renderHot(root, params) {
  const [meta, itemsData] = await Promise.all([api('/api/v1/meta.json'), api('/api/v1/items.json')]);
  const items = itemsData.items;
  let range = params.get('range') || 'all';
  if (!['all', '30', '7'].includes(range)) range = 'all';
  const ranges = [{ key: 'all', label: '全部' }, { key: '30', label: '近 30 天' }, { key: '7', label: '近 7 天' }];
  const inRange = (it, r) => r === 'all' || (daysBetween(it.published_at, meta.build_date) <= Number(r) && daysBetween(it.published_at, meta.build_date) >= 0);
  const counts = Object.fromEntries(ranges.map((r) => [r.key, items.filter((it) => inRange(it, r.key)).length]));

  root.innerHTML = `<div class="page hot-page">
    ${pageHead('Trending', t('route.hot.title'), t('route.hot.desc'), `<div class="page-head-mark" aria-hidden="true">${ic('flame')}<span>${esc(t('breakout.updated', { date: meta.build_date }))}</span></div>`)}
    <section class="panel formula-brief"><div>${ic('info')}<p><b>热度公式</b> <code>floor(决策分 × 10 + 来源权重 × 120 + 编辑加权 + 0.5)</code>；编辑加权为 0 / 20 / 40。首版没有历史基线，变化统一显示“—”，不参与变化排序。</p></div></section>
    <div class="range-tabs" role="tablist" aria-label="时间范围">${ranges.map((r) => `<button type="button" class="range-tab ${r.key === range ? 'is-active' : ''}" data-hot-range="${r.key}" role="tab" aria-selected="${r.key === range}">${r.label} <small>${counts[r.key]}</small></button>`).join('')}</div>
    <div id="hot-full" class="hot-full"></div>
  </div>`;

  const listEl = root.querySelector('#hot-full');
  const draw = () => {
    let list = items.filter((it) => inRange(it, range)).sort((a, b) => b.heat_score - a.heat_score || b.decision_score - a.decision_score || a.id.localeCompare(b.id)).slice(0, 30);
    const maxHeat = list.length ? list[0].heat_score : 1;
    listEl.innerHTML = list.length
      ? `<div class="hot-full-list panel">${list.map((it, i) => hotRow(it, i + 1, maxHeat, meta)).join('')}</div><p class="panel-note hot-note">显示 ${list.length} 条${counts[range] > 30 ? `（范围内共 ${counts[range]} 条，取前 30）` : ''} · 来源日期为各条原始发布日期，不是收录日。</p>`
      : emptyState('flame', '这个时间范围内没有情报', '切换到“全部”查看完整热点榜。');
  };
  root.querySelectorAll('[data-hot-range]').forEach((btn) => btn.addEventListener('click', () => {
    range = btn.dataset.hotRange;
    root.querySelectorAll('[data-hot-range]').forEach((b) => { b.classList.toggle('is-active', b === btn); b.setAttribute('aria-selected', String(b === btn)); });
    const qs = range === 'all' ? '' : `?range=${range}`;
    history.replaceState(null, '', `/hot${qs}`);
    draw();
  }));
  draw();
}

/* ============================== 日报列表 / 详情 ============================== */
export async function renderDailyList(root) {
  const [meta, dailyData] = await Promise.all([api('/api/v1/meta.json'), api('/api/v1/daily.json')]);
  const issues = dailyData.issues;
  root.innerHTML = `<div class="page daily-list-page">
    ${pageHead('Daily brief', t('route.daily.title'), t('route.daily.desc'), `<div class="page-head-mark" aria-hidden="true">${ic('daily')}<span>${issues.length} · ${esc(t('breakout.updated', { date: meta.build_date }))}</span></div>`)}
    ${issues.length ? `<div class="daily-cards">${issues.map((it, i) => `<a class="daily-card panel ${i === 0 ? 'is-latest' : ''}" href="/daily/${esc(it.date)}">
      <div class="daily-card-date"><span class="eyebrow">${i === 0 ? 'Latest issue' : 'Issue'}</span><b class="num">${esc(it.date)}</b><small>${esc(it.subtitle)}</small></div>
      <div class="daily-card-main"><h2>${esc(it.title)}</h2><p>${esc(it.lead)}</p><div class="daily-card-meta"><span>${it.items.length} 条情报</span><span>${it.actions.length} 个动作</span><span>${it.risks.length} 条风险</span></div></div>
      <span class="daily-card-arrow" aria-hidden="true">${ic('arrow-right')}</span></a>`).join('')}</div>` : emptyState('daily', '暂无日报', '当前没有已发布的日报，情报流仍可正常阅读。', '<a class="btn" href="/all">去全部情报</a>')}
  </div>`;
}

export async function renderDailyDetail(root, date) {
  const [meta, dailyData] = await Promise.all([api('/api/v1/meta.json'), api('/api/v1/daily.json')]);
  const issue = dailyData.issues.find((i) => i.date === date);
  if (!issue) return renderNotFound(root, '没有找到这一期日报，可能日期有误，或该期尚未发布。');
  const others = dailyData.issues.filter((i) => i.date !== date);
  const labelCls = (label) => label === '必读' ? 'must' : label === '关注' ? 'watch' : 'more';
  root.innerHTML = `<div class="page daily-detail-page">
    <nav class="breadcrumb" aria-label="面包屑"><a href="/daily">日报</a><span>/</span><span>${esc(issue.date)}</span></nav>
    <header class="daily-hero">
      <div class="hero-glow" aria-hidden="true"></div>
      <div class="hero-top"><span class="hero-pill">${esc(issue.date)}</span><span class="hero-date">${esc(issue.subtitle)}</span></div>
      <h1>${esc(issue.title)}</h1><p class="hero-lead">${esc(issue.lead)}</p>
      <div class="daily-hero-meta"><span>${issue.items.length} 条引用情报</span><span>${issue.actions.length} 个今日动作</span><span>${issue.risks.length} 条风险</span><span>日报日期 = 编辑发布日</span></div>
    </header>
    <div class="daily-layout">
      <div class="daily-main">
        <section class="panel daily-section"><div class="section-head"><div><span class="eyebrow">30-second read</span><h2>30 秒版</h2></div><span class="section-hint">点击每条读详细文章</span></div>
          <ol class="thirty-list">${issue.summary_30s.map((s, i) => { const t = issue.items[i]; return `<li><span class="num">${String(i + 1).padStart(2, '0')}</span><p>${t ? `<a class="thirty-title" href="/item/${esc(t.slug)}">${esc(s)}</a> <a class="text-link" href="/item/${esc(t.slug)}">读详细文章 ${ic('arrow-right')}</a>` : esc(s)}</p></li>`; }).join('')}</ol></section>
        <section class="daily-section"><div class="section-head"><div><span class="eyebrow">Morning briefing</span><h2>晨会版</h2></div><span class="section-hint">每条情报保留自己的来源日期</span></div>
          <div class="brief-stack">${issue.items.map((it) => `<article class="brief-item panel">
            <div class="brief-top"><span class="brief-label ${labelCls(it.label)}">${esc(it.label || '延伸')}</span>${catPill(it.category_key, it.category)}<span class="brief-date">来源日期 ${fmtDate(it.published_at)}</span></div>
            <h3><a href="/item/${esc(it.slug)}">${esc(it.title)}</a></h3><p>${esc(it.summary)}</p>
            <div class="brief-meta">${levelBadge(it.source_level_norm)}<span>决策分 ${it.decision_score}</span><a class="text-link" href="/item/${esc(it.slug)}">读全文 ${ic('arrow-right')}</a></div></article>`).join('')}</div></section>
      </div>
      <aside class="daily-side">
        <section class="panel side-panel"><div class="side-head"><div><span class="eyebrow">Do today</span><h2>今天先做这几件事</h2></div></div>${actionList(`daily:${issue.date}`, issue.actions)}<p class="panel-note">只属于日报：从今天多条情报里挑出的优先动作。</p></section>
        <section class="panel side-panel risk-panel"><div class="side-head"><div><span class="eyebrow">Risk radar</span><h2>风险雷达</h2></div></div><ul class="risk-list">${issue.risks.map((r) => `<li>${ic('alert')}<span>${esc(r)}</span></li>`).join('')}</ul></section>
        <section class="panel side-panel editor-note"><div class="side-head"><div><span class="eyebrow">Editor's note</span><h2>编辑手记</h2></div></div><blockquote>${esc(issue.editor_note)}</blockquote></section>
        <section class="panel side-panel"><div class="side-head"><div><span class="eyebrow">More issues</span><h2>往期日报</h2></div></div><div class="issue-links">${others.map((i) => `<a href="/daily/${esc(i.date)}"><b class="num">${esc(i.date)}</b><span>${esc(i.title)}</span>${ic('arrow-right')}</a>`).join('')}</div></section>
      </aside>
    </div>
  </div>`;
  syncActionCheckboxes();
}

/* ============================== 情报详情 ============================== */
export async function renderItem(root, slug) {
  const [meta, itemsData] = await Promise.all([api('/api/v1/meta.json'), api('/api/v1/items.json')]);
  const items = itemsData.items;
  const item = items.find((i) => i.slug === slug);
  if (!item) return renderNotFound(root, '没有找到这条情报，它可能已改名或链接有误。');
  const src = item.source;
  const level = sourceLevelLabel(meta, item.source_level_norm);
  const actionPts = { action: 30, direction: 20, info: 10 }[item.actionability] ?? 0;
  const impactPts = { all: 20, role: 14, single: 8 }[item.impact] ?? 0;
  const recencyPts = item.decision_score - level.reliability - actionPts - impactPts;
  const actionLabel = { action: '可直接行动', direction: '方向参考', info: '信息了解' }[item.actionability] || item.actionability;
  const impactLabel = { all: '所有卖家', role: '特定角色', single: '单点场景' }[item.impact] || item.impact;
  const related = relatedItems(items, item, 3);
  const change = item.heat_change === null || item.heat_change === undefined ? '—' : (item.heat_change > 0 ? `+${item.heat_change}` : String(item.heat_change));

  root.innerHTML = `<div class="page detail-page">
    <nav class="breadcrumb" aria-label="面包屑"><a href="/all">全部情报</a><span>/</span><a href="/all?cat=${esc(item.category_key)}">${esc(item.category)}</a><span>/</span><span>${esc(item.id)}</span></nav>
    <div class="detail-layout">
      <article class="detail-main">
        <header class="detail-head">
          <div class="detail-kicker">${catPill(item.category_key, item.category)}<span class="item-type">${esc(item.item_type)}</span><time datetime="${esc(item.published_at)}">来源日期 ${fmtDate(item.published_at)}</time></div>
          <h1>${esc(item.title)}</h1>
          <div class="detail-meta">${levelBadge(item.source_level_norm)}<span>决策分 <b class="num">${item.decision_score}</b></span><span>热度 <b class="num">${item.heat_score}</b> <small>(${change})</small></span><span>${item.read_minutes} 分钟</span><span class="detail-fav">${favButton('item', item.id, true)}</span></div>
        </header>
        <p class="lede">${esc(item.summary)}</p>
        <section class="detail-block"><span class="eyebrow">The details</span><h2>详细解读</h2><div class="article-body">${(item.detail || []).map((p) => `<p>${esc(p)}</p>`).join('')}</div></section>
        <section class="detail-block why-block"><span class="eyebrow">Why it matters</span><h2>为什么值得关注</h2><p>${esc(item.why)}</p></section>
        <section class="detail-block action-block"><div class="section-head"><div><span class="eyebrow">Optional next steps</span><h2>可参考的做法</h2></div><span class="section-hint">${item.actionability === 'info' ? '信息了解，无需立刻行动' : '可选参考，不是待办'}</span></div><p class="section-desc">这条内容本身是信息，不需要每条都立刻行动。如果你正好负责相关业务，可以把下面的建议当成检查思路。</p><ul class="risk-list">${item.actions.map((a, i) => `<li><span class="num">${String(i + 1).padStart(2, '0')}</span><span>${esc(a)}</span></li>`).join('')}</ul></section>
        <div class="tag-row"><span class="tag-label">标签</span>${(item.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}<span class="tag-label">适合</span>${(item.roles || []).map((r) => `<span class="tag role">${esc(r)}</span>`).join('')}</div>
      </article>
      <aside class="detail-side">
        <section class="panel side-panel score-breakdown"><div class="side-head"><div><span class="eyebrow">Score</span><h2>决策分构成</h2></div><b class="num side-total">${item.decision_score}</b></div>
          <dl class="breakdown">
            <div><dt>来源可靠性 <small>${esc(item.source_level_norm)}</small></dt><dd>+${level.reliability}</dd></div>
            <div><dt>可执行性 <small>${actionLabel}</small></dt><dd>+${actionPts}</dd></div>
            <div><dt>影响范围 <small>${impactLabel}</small></dt><dd>+${impactPts}</dd></div>
            <div><dt>时效性 <small>相对构建日 ${esc(meta.build_date)}</small></dt><dd>+${recencyPts}</dd></div>
          </dl>
          <p class="panel-note">编辑加权 +${item.editor_boost} 只进入热度，不影响决策分。</p>
        </section>
        <section class="panel side-panel source-card"><div class="side-head"><div><span class="eyebrow">Source</span><h2>来源</h2></div>${levelBadge(item.source_level_norm)}</div>
          <a class="source-link" href="${esc(src.url)}" target="_blank" rel="noopener">${esc(src.name)} ${ic('external')}</a>
          <dl class="source-facts"><div><dt>来源日期</dt><dd>${fmtDate(src.published_at)}</dd></div><div><dt>核对日期</dt><dd>${fmtDate(src.accessed_at)}</dd></div><div><dt>收录日期</dt><dd>${fmtDate(item.added_at)}</dd></div></dl>
          ${src.note ? `<p class="source-note">${esc(src.note)}</p>` : ''}
          ${item.source_insp_id ? `<a class="text-link insp-link" href="/radar?q=${encodeURIComponent(item.source_insp_id)}">查看对应灵感 ${esc(item.source_insp_id)} ${ic('arrow-right')}</a>` : ''}
        </section>
        ${related.length ? `<section class="panel side-panel"><div class="side-head"><div><span class="eyebrow">Related</span><h2>相关情报</h2></div></div><div class="related-list">${related.map((r) => `<a href="/item/${esc(r.slug)}"><b>${esc(r.title)}</b><small>${esc(r.category)} · 决策分 ${r.decision_score}</small></a>`).join('')}</div></section>` : ''}
      </aside>
    </div>
  </div>`;
}

export async function renderNotFound(root, message = '') {
  root.innerHTML = `<div class="page notfound-page"><div class="notfound panel"><span class="notfound-code num">404</span><h1>${esc(t('notfound.heading'))}</h1><p>${esc(message || t('notfound.text'))}</p><div class="notfound-actions"><a class="btn btn-gold" href="/">${esc(t('notfound.home'))}</a><a class="btn" href="/all">${esc(t('notfound.all'))}</a><button type="button" class="btn btn-ghost" data-search-open>${ic('search')}${esc(t('notfound.search'))}</button></div></div></div>`;
}

// __PART2__
/* ============================== 卖家痛点雷达 ============================== */
export async function renderRadar(root, params) {
  const [meta, inspData] = await Promise.all([api('/api/v1/meta.json'), api('/api/v1/inspirations.json')]);
  const records = inspData.records;
  const layerCounts = inspData.layer_counts || {};
  const aRecords = records.filter((r) => r.layer === 'A');
  const aVoice = aRecords.filter((r) => r.source_level_norm === '用户原声');
  const aMedia = aRecords.filter((r) => r.source_level_norm === '媒体转述');
  const voiceBySource = {};
  aVoice.forEach((r) => { voiceBySource[r.source_name] = (voiceBySource[r.source_name] || 0) + 1; });
  const voiceBreak = Object.entries(voiceBySource).sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n} ${c}`).join('、');
  const moduleCounts = new Map();
  records.forEach((r) => (r.modules?.length ? r.modules : [r.module]).forEach((m) => moduleCounts.set(m, (moduleCounts.get(m) || 0) + 1)));
  const moduleSum = [...moduleCounts.values()].reduce((a, b) => a + b, 0);
  const modules = [...moduleCounts.keys()].sort();
  const priorities = ['P0', 'P1', 'P2'];
  const levels = meta.source_levels.map((l) => l.norm).filter((n) => records.some((r) => r.source_level_norm === n));
  const layerNames = { A: '社区需求与经验', B: '开源项目', C: '本轮新增信号' };
  const kept = records.length - (layerCounts.C || 0);
  const state = { q: params.get('q') || '', layer: '', module: '', priority: '', level: '', page: 1 };
  const norm = (s) => String(s || '').normalize('NFKC').toLowerCase();

  root.innerHTML = `<div class="page radar-page">
    ${pageHead('Seller pain radar', '卖家痛点雷达', `把 ${records.length.toLocaleString('en-US')} 条卖家需求、社区原声、开源项目与新增信号放在一个可筛选的雷达里。先看痛点，再决定读什么、做什么。`, `<div class="page-head-mark" aria-hidden="true">${ic('radar')}<span>${records.length.toLocaleString('en-US')} 条<br>可追溯来源</span></div>`)}
    <div class="radar-stats">
      <div class="radar-stat panel"><span class="layer-badge layer-A">A</span><strong class="num">${(layerCounts.A || 0).toLocaleString('en-US')}</strong><span>社区需求与经验</span></div>
      <div class="radar-stat panel"><span class="layer-badge layer-B">B</span><strong class="num">${(layerCounts.B || 0).toLocaleString('en-US')}</strong><span>开源项目 README 快照</span></div>
      <div class="radar-stat panel"><span class="layer-badge layer-C">C</span><strong class="num">${(layerCounts.C || 0).toLocaleString('en-US')}</strong><span>本轮新增多源信号</span></div>
      <div class="radar-stat panel"><span class="layer-badge layer-mod">M</span><strong class="num">${moduleSum.toLocaleString('en-US')}</strong><span>模块计数（多值拆分）</span></div>
    </div>
    <section class="panel radar-disclosure">
      <div class="disclosure-head">${ic('info')}<h2>口径披露</h2></div>
      <p><b>${records.length.toLocaleString('en-US')} 条中 ${kept.toLocaleString('en-US')} 条沿用 2026-12-27 / 2026-12-30 既有资产，${(layerCounts.C || 0)} 条为本轮（${esc(meta.build_date)}）新增。</b></p>
      <ul>
        <li><b>A 层 ${(layerCounts.A || 0).toLocaleString('en-US')}：</b>${aVoice.length} 条用户原声（${esc(voiceBreak)}）+ ${aMedia.length} 条知乎专栏文章（媒体转述）。采集日 2026-12-27。A 层 <code>title</code> 是站内需求归纳（非原帖标题），<code>source_title</code> 保留原帖标题，原帖通过来源链接打开。</li>
        <li><b>B 层 ${(layerCounts.B || 0)}：</b>GitHub / ModelScope / n8n 的 README 快照（2026-12-30），不是实测报告。</li>
        <li><b>C 层 ${(layerCounts.C || 0)}：</b>${esc(meta.build_date)} 新增多源信号，含官方更新、服务商自述、社区原声与媒体转述；来源等级按归一档展示。</li>
        <li><b>模块：</b>一条可属多模块，按 <code>modules</code> 多值拆分后合计 ${moduleSum.toLocaleString('en-US')}，大于 ${records.length.toLocaleString('en-US')} 条记录数。</li>
      </ul>
      <details class="module-details"><summary>查看 16 个模块的分布（合计 ${moduleSum.toLocaleString('en-US')}）</summary><div class="module-grid">${modules.map((m) => `<span class="module-chip"><b>${esc(m)}</b>${moduleCounts.get(m)}</span>`).join('')}</div></details>
    </section>
    <section class="panel filter-panel radar-filter" aria-label="雷达筛选">
      <label class="search-field"><span class="sr-only">搜索痛点</span>${ic('search')}<input type="search" id="radar-q" placeholder="搜索标题、洞察、来源、编号…" value="${esc(state.q)}" autocomplete="off"></label>
      <div class="filter-row radar-selects">
        <label class="select-field"><span>分层</span><select id="radar-layer"><option value="">全部分层</option>${['A', 'B', 'C'].map((l) => `<option value="${l}">${l} · ${layerNames[l]}（${layerCounts[l] || 0}）</option>`).join('')}</select></label>
        <label class="select-field"><span>模块</span><select id="radar-module"><option value="">全部模块</option>${modules.map((m) => `<option value="${esc(m)}">${esc(m)}（${moduleCounts.get(m)}）</option>`).join('')}</select></label>
        <label class="select-field"><span>优先级</span><select id="radar-priority"><option value="">全部优先级</option>${priorities.map((p) => `<option value="${p}">${p}</option>`).join('')}</select></label>
        <label class="select-field"><span>来源级别</span><select id="radar-level"><option value="">全部级别</option>${levels.map((l) => `<option value="${esc(l)}">${esc(l)}</option>`).join('')}</select></label>
        <div class="radar-filter-actions"><button type="button" class="btn btn-sm btn-ghost" id="radar-reset">重置筛选</button><a class="btn btn-sm" href="/api/v1/inspirations.csv" download>${ic('download')}下载 CSV</a></div>
      </div>
      <p class="result-count radar-count" id="radar-count" aria-live="polite"></p>
    </section>
    <div id="radar-results" class="radar-results"></div>
    <nav id="radar-pagination" class="pagination" aria-label="痛点雷达分页"></nav>
  </div>`;

  const resultsEl = root.querySelector('#radar-results');
  const countEl = root.querySelector('#radar-count');
  const pageEl = root.querySelector('#radar-pagination');
  const writeURL = () => {
    const q = state.q.trim();
    history.replaceState(null, '', `/radar${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  };
  const filtered = () => {
    const tokens = norm(state.q).split(/\s+/).filter(Boolean);
    const list = records.filter((r) => {
      if (state.layer && r.layer !== state.layer) return false;
      if (state.module && !(r.modules?.length ? r.modules : [r.module]).includes(state.module)) return false;
      if (state.priority && r.priority !== state.priority) return false;
      if (state.level && r.source_level_norm !== state.level) return false;
      if (tokens.length) {
        const hay = norm([r.insp_id, r.title, r.source_title, r.insight, r.source_name, r.module, r.role, r.priority, (r.tags || []).join(' '), r.category].join(' '));
        if (!tokens.every((t) => hay.includes(t))) return false;
      }
      return true;
    });
    const prio = { P0: 0, P1: 1, P2: 2 };
    return list.sort((a, b) => (prio[a.priority] ?? 9) - (prio[b.priority] ?? 9) || a.layer.localeCompare(b.layer) || a.insp_id.localeCompare(b.insp_id));
  };
  const card = (r) => {
    const mods = r.modules?.length ? r.modules : (r.module ? [r.module] : []);
    const date = r.source_date
      ? `${r.source_date}${r.source_date_note ? ` <span class="date-flag" title="${esc(r.source_date_note)}">推算</span>` : ''}`
      : (r.source_date_raw || '—');
    return `<article class="radar-card panel" id="insp-${esc(r.insp_id)}">
      <div class="radar-top"><span class="layer-badge layer-${esc(r.layer)}">${esc(r.layer)} · ${esc(r.layer_name || layerNames[r.layer] || '')}</span><span class="prio prio-${esc(r.priority)}">${esc(r.priority)}</span><span class="radar-id num">${esc(r.insp_id)}</span></div>
      <h3>${esc(r.title)}</h3>
      <p class="title-note">${ic('info')}${esc(r.title_note || '站内归纳标题，非原帖标题')}</p>
      ${r.source_title ? `<p class="source-title"><span>原帖标题</span>${esc(r.source_title)}</p>` : ''}
      <p class="insight">${esc(r.insight)}</p>
      <div class="radar-tags">${mods.map((m) => `<span class="tag">${esc(m)}</span>`).join('')}<span class="tag role">${esc(r.role || '通用')}</span>${levelBadge(r.source_level_norm)}</div>
      <div class="radar-meta"><span>可信度 ${esc(r.confidence || '—')}</span><span>采集 ${fmtDate(r.fetched_at)}</span><span>来源日期 ${date}</span></div>
      <div class="radar-foot"><a href="${esc(r.source_url)}" target="_blank" rel="noopener">${esc(r.source_name || '来源')} ${ic('external')}</a><span class="signal">${esc(r.signal_type || '')}</span></div>
    </article>`;
  };
  const draw = () => {
    const list = filtered();
    const totalPages = Math.max(1, Math.ceil(list.length / 24));
    if (state.page > totalPages) state.page = totalPages;
    const start = (state.page - 1) * 24;
    const slice = list.slice(start, start + 24);
    countEl.textContent = list.length ? `显示第 ${start + 1}–${Math.min(start + 24, list.length)} 条，共 ${list.length} 条 · 每页 24 条` : '共 0 条 · 请调整筛选条件';
    resultsEl.innerHTML = slice.length ? `<div class="radar-grid">${slice.map(card).join('')}</div>` : emptyState('radar', '没有符合条件的痛点', '换一个关键词，或重置部分筛选条件。', '<button type="button" class="btn" id="radar-empty-reset">重置筛选</button>');
    if (slice.length) {
      pageEl.innerHTML = `<button type="button" class="page-btn" data-radar-page="1" ${state.page === 1 ? 'disabled' : ''} aria-label="第一页">«</button><button type="button" class="page-btn" data-radar-page="${state.page - 1}" ${state.page === 1 ? 'disabled' : ''}>‹ 上一页</button><span class="page-info">第 <b>${state.page}</b> / ${totalPages} 页</span><button type="button" class="page-btn" data-radar-page="${state.page + 1}" ${state.page === totalPages ? 'disabled' : ''}>下一页 ›</button><button type="button" class="page-btn" data-radar-page="${totalPages}" ${state.page === totalPages ? 'disabled' : ''} aria-label="最后一页">»</button>`;
    } else pageEl.innerHTML = '';
  };
  let timer;
  root.querySelector('#radar-q').addEventListener('input', (e) => {
    state.q = e.target.value; state.page = 1;
    clearTimeout(timer);
    timer = setTimeout(() => { writeURL(); draw(); }, 170);
  });
  [['radar-layer', 'layer'], ['radar-module', 'module'], ['radar-priority', 'priority'], ['radar-level', 'level']].forEach(([id, key]) => {
    root.querySelector(`#${id}`).addEventListener('change', (e) => { state[key] = e.target.value; state.page = 1; draw(); });
  });
  const reset = () => {
    Object.assign(state, { q: '', layer: '', module: '', priority: '', level: '', page: 1 });
    root.querySelector('#radar-q').value = '';
    ['radar-layer', 'radar-module', 'radar-priority', 'radar-level'].forEach((id) => { root.querySelector(`#${id}`).value = ''; });
    writeURL(); draw();
  };
  root.querySelector('#radar-reset').addEventListener('click', reset);
  resultsEl.addEventListener('click', (e) => { if (e.target.closest('#radar-empty-reset')) reset(); });
  pageEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-radar-page]');
    if (!btn || btn.disabled) return;
    state.page = Number(btn.dataset.radarPage);
    draw();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    resultsEl.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  });
  draw();
}

/* ============================== 工具与开源 ============================== */
const TOOL_TYPE_LABEL = { skill: '自研 Skill', official: '官方', commercial: '商业', opensource: '开源' };

export async function renderTools(root) {
  const data = await api('/api/v1/tools.json');
  const tools = data.tools;
  root.innerHTML = `<div class="page tools-page">
    ${pageHead('Self-developed skills', t('tools.title'), t('tools.lede'), `<div class="page-head-mark" aria-hidden="true">${ic('tools')}<span>3<br>${esc(t('tools.mark'))}</span></div>`)}
    <section class="panel formula-brief tool-disclaimer"><div>${ic('info')}<p>${esc(t('tools.note'))}</p></div></section>
    <div class="tools-grid">${tools.map((tool, i) => `<article class="tool-card panel tool-row" id="tool-${esc(tool.id)}">
      <div class="tool-ident">
        <div class="tool-ident-top"><span class="tool-index num">${String(i + 1).padStart(2, '0')}</span><span class="tool-type type-${esc(tool.tool_type)}">${TOOL_TYPE_LABEL[tool.tool_type] || tool.tool_type}</span><span class="tier tier-${esc(tool.tier)}">${esc(tool.tier)}</span><span class="tool-id num">${esc(tool.id)}</span></div>
        <h3>${esc(tool.name)}</h3><p class="tool-provider">${esc(tool.provider)} · ${esc(tool.category)}</p>
        <div class="tool-tags">${(tool.tags || []).map((tag) => `<span class="tag">${esc(tag)}</span>`).join('')}</div>
      </div>
      <div class="tool-body">
        <p class="tool-best"><b>${esc(t('tools.best'))}</b>${esc(tool.best_for)}</p>
        <p class="tool-not"><b>${esc(t('tools.not'))}</b>${esc(tool.not_for)}</p>
        <details class="tool-more" open><summary>${esc(t('tools.more'))}</summary><p>${esc(tool.description)}</p></details>
      </div>
      <div class="tool-side">
        <dl class="tool-facts"><div><dt>${esc(t('tools.access'))}</dt><dd>${esc(tool.access)}</dd></div><div><dt>${esc(t('tools.version'))}</dt><dd>${esc(tool.license)}</dd></div><div><dt>${esc(t('tools.snapshot'))}</dt><dd>${fmtDate(tool.snapshot_date)}</dd></div></dl>
        <div class="tool-foot"><span class="tool-level">${esc(tool.source_level)}</span><span class="tool-level">${tool.url ? `<a class="text-link" href="${esc(tool.url)}" target="_blank" rel="noopener">${esc(t('common.source'))} ${ic('external')}</a>` : esc(t('tools.unpublished'))}</span></div>
      </div>
    </article>`).join('')}</div>
  </div>`;
}

/* ============================== 实战手册 ============================== */
export async function renderLibrary(root, params) {
  const data = await api('/api/v1/playbooks.json');
  const playbooks = data.playbooks;
  const cats = [...new Set(playbooks.map((p) => p.category))];
  let cat = params.get('cat') || '';
  if (!cats.includes(cat)) cat = '';
  root.innerHTML = `<div class="page library-page">
    ${pageHead('Beginner playbooks', t('library.title'), t('library.lede'), `<div class="page-head-mark" aria-hidden="true">${ic('book')}<span>12<br>${esc(t('library.mark'))}</span></div>`)}
    <div class="chips lib-chips" role="group" aria-label="手册分类"><button type="button" class="chip ${cat === '' ? 'is-active' : ''}" data-lib-cat="" aria-pressed="${cat === ''}">全部 <small>${playbooks.length}</small></button>${cats.map((c) => `<button type="button" class="chip ${cat === c ? 'is-active' : ''}" data-lib-cat="${esc(c)}" aria-pressed="${cat === c}">${esc(c)} <small>${playbooks.filter((p) => p.category === c).length}</small></button>`).join('')}</div>
    <div id="library-grid" class="library-grid"></div>
  </div>`;
  const grid = root.querySelector('#library-grid');
  const draw = () => {
    const list = playbooks.filter((p) => !cat || p.category === cat);
    grid.innerHTML = list.length ? list.map((p) => `<article class="library-card panel">
      <div class="lib-top"><span class="cat-pill cat-generic"><i aria-hidden="true"></i>${esc(p.category)}</span><span class="lib-id num">${esc(p.id)}</span></div>
      <h2><a href="/library/${esc(p.slug)}" title="${esc(p.title)}">${esc(p.title)}</a></h2><p class="lib-sub">${esc(p.subtitle)}</p><p class="lib-summary">${esc(p.summary)}</p>
      <div class="lib-meta"><span>${ic('user')}${esc(p.role)}</span><span>${ic('clock')}${p.read_minutes} 分钟</span><span>${ic('list')}${p.sections.length} 节 · ${p.checklist.length} 项清单</span></div>
      <div class="lib-foot"><a class="text-link" href="/library/${esc(p.slug)}">阅读手册 ${ic('arrow-right')}</a>${favButton('playbook', p.id, true)}</div>
    </article>`).join('') : emptyState('book', '这个分类还没有手册', '切回“全部”查看 12 篇新手教程。');
  };
  root.querySelectorAll('[data-lib-cat]').forEach((btn) => btn.addEventListener('click', () => {
    cat = btn.dataset.libCat;
    root.querySelectorAll('[data-lib-cat]').forEach((b) => { b.classList.toggle('is-active', b === btn); b.setAttribute('aria-pressed', String(b === btn)); });
    history.replaceState(null, '', `/library${cat ? `?cat=${encodeURIComponent(cat)}` : ''}`);
    draw();
  }));
  draw();
}

export async function renderPlaybook(root, slug) {
  const [data, srcData] = await Promise.all([api('/api/v1/playbooks.json'), api('/api/v1/sources.json')]);
  const pb = data.playbooks.find((p) => p.slug === slug);
  if (!pb) return renderNotFound(root, '没有找到这篇手册，可能链接有误。');
  const srcMap = new Map(srcData.sources.map((s) => [s.id, s]));
  const sources = (pb.source_ids || []).map((id) => srcMap.get(id)).filter(Boolean);
  const related = data.playbooks.filter((p) => p.category === pb.category && p.id !== pb.id).slice(0, 3);
  root.innerHTML = `<div class="page playbook-page">
    <nav class="breadcrumb" aria-label="面包屑"><a href="/library">实战手册</a><span>/</span><span>${esc(pb.category)}</span><span>/</span><span>${esc(pb.id)}</span></nav>
    <header class="playbook-head">
      <div class="detail-kicker"><span class="cat-pill cat-generic"><i aria-hidden="true"></i>${esc(pb.category)}</span><span class="item-type">${esc(pb.id)}</span><span>${fmtDate(pb.published_at)}</span></div>
      <h1>${esc(pb.title)}</h1><p class="playbook-sub">${esc(pb.subtitle)}</p>
      <div class="detail-meta"><span>${ic('user')}${esc(pb.role)}</span><span>${ic('clock')}${pb.read_minutes} 分钟</span><span>${ic('list')}${pb.sections.length} 节</span><span class="detail-fav">${favButton('playbook', pb.id, true)}</span></div>
    </header>
    <div class="detail-layout">
      <article class="detail-main playbook-body">
        <section class="detail-block summary-block"><span class="eyebrow">Summary</span><h2>这篇解决什么</h2><p>${esc(pb.summary)}</p></section>
        ${pb.sections.map((s, i) => `<section class="article-section"><span class="section-no num">${String(i + 1).padStart(2, '0')}</span><h2>${esc(s.heading)}</h2><p>${esc(s.body)}</p></section>`).join('')}
        <section class="checklist-block"><div class="section-head"><div><span class="eyebrow">Checklist</span><h2>今天就能做的清单</h2></div><span class="section-hint">${pb.checklist.length} 项</span></div><ul class="checklist">${pb.checklist.map((c) => `<li>${ic('check-square')}<span>${esc(c)}</span></li>`).join('')}</ul></section>
        <div class="tag-row"><span class="tag-label">标签</span>${(pb.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
      </article>
      <aside class="detail-side">
        <section class="panel side-panel"><div class="side-head"><div><span class="eyebrow">Sources</span><h2>来源</h2></div></div><div class="pb-sources">${sources.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener"><b>${esc(s.name)}</b><small>${esc(s.level_norm)} · ${fmtDate(s.published_at)}</small></a>`).join('')}</div><p class="panel-note">正文为编辑整理；原文版权归原作者，链接回原文。</p></section>
        ${related.length ? `<section class="panel side-panel"><div class="side-head"><div><span class="eyebrow">Related</span><h2>同类手册</h2></div></div><div class="related-list">${related.map((r) => `<a href="/library/${esc(r.slug)}"><b>${esc(r.title)}</b><small>${esc(r.category)} · ${r.read_minutes} 分钟</small></a>`).join('')}</div></section>` : ''}
        <section class="panel side-panel"><div class="side-head"><div><span class="eyebrow">Next</span><h2>配套工具</h2></div></div><div class="related-list"><a href="/toolkit/image"><b>AI 人像图片标识</b><small>写入 XMP contains-synthetic-performer</small></a><a href="/toolkit/packing"><b>装箱单生成</b><small>箱号 × SKU 数量矩阵</small></a></div></section>
      </aside>
    </div>
  </div>`;
}

// __PART3__
/* ============================== Prompt 合集 ============================== */
export async function renderPrompts(root, params) {
  const [data, meta] = await Promise.all([api('/api/v1/prompts.json'), api('/api/v1/meta.json')]);
  const prompts = data.prompts;
  const pending = meta.prompt_review_count || 3;
  if (!prompts.length) {
    root.innerHTML = `<div class="page prompts-page">
      ${pageHead('Prompt library', t('route.prompts.title'), t('route.prompts.desc'), `<div class="page-head-mark" aria-hidden="true">${ic('prompt')}<span>${pending} · ${esc(t('prompts.pending_mark'))}</span></div>`)}
      <section class="panel empty-state prompt-pending">${ic('prompt')}<h3>${esc(t('prompts.pending_title', { n: pending }))}</h3><p>${esc(t('prompts.pending_text'))}</p><p class="panel-note">${esc(t('prompts.pending_note'))}</p></section>
    </div>`;
    return;
  }
  const cats = [...new Set(prompts.map((p) => p.category))];
  let cat = params.get('cat') || '';
  if (!cats.includes(cat)) cat = '';
  root.innerHTML = `<div class="page prompts-page">
    ${pageHead('Prompt library', 'Prompt 合集', '3 个经站主审核的中英双语 Prompt，覆盖 Listing、客户体验与广告。每个都写清适用场景、英文原文、中文翻译与使用注意；复制后把方括号里的内容换成你的数据。', `<div class="page-head-mark" aria-hidden="true">${ic('prompt')}<span>${prompts.length} 个<br>中英双语</span></div>`)}
    <div class="chips lib-chips" role="group" aria-label="Prompt 分类"><button type="button" class="chip ${cat === '' ? 'is-active' : ''}" data-prompt-cat="" aria-pressed="${cat === ''}">全部 <small>${prompts.length}</small></button>${cats.map((c) => `<button type="button" class="chip ${cat === c ? 'is-active' : ''}" data-prompt-cat="${esc(c)}" aria-pressed="${cat === c}">${esc(c)} <small>${prompts.filter((p) => p.category === c).length}</small></button>`).join('')}</div>
    <div id="prompt-list" class="prompt-list"></div>
  </div>`;
  const listEl = root.querySelector('#prompt-list');
  const draw = () => {
    const list = prompts.filter((p) => !cat || p.category === cat);
    listEl.innerHTML = list.map((p) => `<article class="prompt-card panel" id="prompt-${esc(p.id)}">
      <div class="prompt-head"><div><span class="eyebrow">${esc(p.id)} · ${esc(p.category)} · ${esc(p.role)}</span><h2>${esc(p.title)}</h2><p class="prompt-when"><b>适用场景</b>${esc(p.when_to_use)}</p></div><div class="prompt-actions">${favButton('prompt', p.id, true)}</div></div>
      <div class="prompt-cols">
        <div class="prompt-col"><div class="prompt-col-head"><span>English Prompt</span><button type="button" class="btn btn-sm" data-copy-target="prompt-en-${esc(p.id)}" data-copy-label="英文 Prompt">${ic('copy')}复制英文</button></div><pre id="prompt-en-${esc(p.id)}" tabindex="0">${esc(p.prompt_en)}</pre></div>
        <div class="prompt-col"><div class="prompt-col-head"><span>中文翻译</span><button type="button" class="btn btn-sm" data-copy-target="prompt-zh-${esc(p.id)}" data-copy-label="中文 Prompt">${ic('copy')}复制中文</button></div><pre id="prompt-zh-${esc(p.id)}" tabindex="0">${esc(p.prompt_zh)}</pre></div>
      </div>
      <div class="prompt-caution">${ic('alert')}<div><b>使用注意</b>${esc(p.cautions)}</div></div>
      <div class="prompt-foot"><span class="tag-label">标签</span>${(p.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
    </article>`).join('');
  };
  root.querySelectorAll('[data-prompt-cat]').forEach((btn) => btn.addEventListener('click', () => {
    cat = btn.dataset.promptCat;
    root.querySelectorAll('[data-prompt-cat]').forEach((b) => { b.classList.toggle('is-active', b === btn); b.setAttribute('aria-pressed', String(b === btn)); });
    history.replaceState(null, '', `/prompts${cat ? `?cat=${encodeURIComponent(cat)}` : ''}`);
    draw();
  }));
  draw();
}

/* ============================== 我的关注 ============================== */
export async function renderWatchlist(root, params = new URLSearchParams()) {
  const [meta, itemsData, pbData, promptData, toolsData] = await Promise.all([
    api('/api/v1/meta.json'), api('/api/v1/items.json'), api('/api/v1/playbooks.json'),
    api('/api/v1/prompts.json'), api('/api/v1/tools.json'),
  ]);
  const maps = {
    item: new Map(itemsData.items.map((i) => [i.id, i])),
    playbook: new Map(pbData.playbooks.map((i) => [i.id, i])),
    prompt: new Map(promptData.prompts.map((i) => [i.id, i])),
    tool: new Map(toolsData.tools.map((i) => [i.id, i])),
  };
  const typeMeta = {
    item: { label: t('wl.type.item'), icon: 'feed', sites: true, href: (d) => `/item/${d.slug}`, title: (d) => d.title, meta: (d) => `${d.category} · ${t('feed.score')} ${d.decision_score} · ${fmtDate(d.added_at)}` },
    playbook: { label: t('wl.type.playbook'), icon: 'book', sites: true, href: (d) => `/library/${d.slug}`, title: (d) => d.title, meta: (d) => `${d.category} · ${t('common.minutes', { n: d.read_minutes })}` },
    prompt: { label: t('wl.type.prompt'), icon: 'prompt', sites: false, href: (d) => `/prompts#prompt-${d.id}`, title: (d) => d.title, meta: (d) => `${d.category} · ${d.role}` },
    tool: { label: t('wl.type.tool'), icon: 'tools', sites: false, href: (d) => `/tools#tool-${d.id}`, title: (d) => d.name, meta: (d) => `${d.provider} · ${d.category}` },
  };
  const allFavs = store.favorites.items.map((f) => ({ ...f, data: maps[f.type]?.get(f.id) })).filter((f) => f.data);
  const topics = store.favorites.topics;
  const siteCounts = new Map();
  allFavs.forEach((f) => (f.data.sites || []).forEach((s) => siteCounts.set(s, (siteCounts.get(s) || 0) + 1)));
  const siteOrder = ['全球', '美国', '欧洲', '日本', '中东', '墨西哥'];
  const siteKeys = [...siteCounts.keys()].sort((a, b) => siteOrder.indexOf(a) - siteOrder.indexOf(b));
  let activeSite = params.get('site') || '';
  if (!siteCounts.has(activeSite)) activeSite = '';
  const favs = activeSite ? allFavs.filter((f) => (f.data.sites || []).includes(activeSite)) : allFavs;
  const groups = FAV_TYPES.map((type) => ({ type, entries: favs.filter((f) => f.type === type) })).filter((g) => g.entries.length);

  const siteFilter = allFavs.length ? `<section class="panel wl-section wl-site-filter"><div class="section-head"><div><span class="eyebrow">Site tags</span><h2>${esc(t('watchlist.site_filter'))} <small>${siteKeys.length}</small></h2></div>${activeSite ? `<button type="button" class="text-link wl-clear-site" data-wl-site="">${esc(t('watchlist.clear_site'))}</button>` : ''}</div><div class="chips wl-site-chips"><button type="button" class="chip ${activeSite === '' ? 'is-active' : ''}" data-wl-site="" aria-pressed="${activeSite === ''}">${esc(t('watchlist.site_all'))} <small>${allFavs.length}</small></button>${siteKeys.map((s) => `<button type="button" class="chip ${activeSite === s ? 'is-active' : ''}" data-wl-site="${esc(s)}" aria-pressed="${activeSite === s}">${esc(siteLabel(s))} <small>${siteCounts.get(s)}</small></button>`).join('')}</div><p class="panel-note">${esc(t('watchlist.site_hint'))}</p></section>` : '';
  const groupHtml = groups.map((g) => `<section class="panel wl-section"><div class="section-head"><div><span class="eyebrow">${esc(typeMeta[g.type].label)}</span><h2>${esc(t('wl.saved'))} ${esc(typeMeta[g.type].label)} <small>${g.entries.length}</small></h2></div></div><div class="wl-list">${g.entries.map((f) => {
    const tm = typeMeta[f.type];
    return `<div class="wl-row"><span class="wl-type">${ic(tm.icon)}${esc(tm.label)}</span><div class="wl-main"><a href="${esc(tm.href(f.data))}"><b>${esc(tm.title(f.data))}</b></a><small>${esc(tm.meta(f.data))}</small>${tm.sites && (f.data.sites || []).length ? `<span class="wl-sites">${siteTags(f.data)}</span>` : ''}</div>${favButton(f.type, f.id, true)}</div>`;
  }).join('')}</div></section>`).join('');
  const favHtml = allFavs.length
    ? siteFilter + (favs.length ? groupHtml : emptyState('bookmark', t('watchlist.no_site'), t('watchlist.no_site_hint'), `<button type="button" class="btn" data-wl-site="">${esc(t('watchlist.clear_site'))}</button>`))
    : emptyState('bookmark', '还没有收藏', '在情报、手册、Prompt 或工具卡片上点“收藏”，它们会出现在这里。收藏只保存在这台设备的浏览器里。', '<a class="btn btn-gold" href="/">去精选</a><a class="btn" href="/all">看全部情报</a>');

  root.innerHTML = `<div class="page watchlist-page">
    ${pageHead('My watchlist', t('watchlist.title'), t('watchlist.lede'), `<div class="page-head-mark" aria-hidden="true">${ic('bookmark')}<span>${esc(t('watchlist.mark'))}</span></div>`)}
    ${store.available ? '' : `<div class="inline-warning" role="status">${ic('alert')}<span>当前浏览器禁用了本地存储：收藏只保存在内存，关闭页面后会丢失。你仍可导出 JSON 备份。</span></div>`}
    <div class="wl-stats"><div class="panel"><span>已收藏</span><strong class="num">${allFavs.length}</strong><small>条内容</small></div><div class="panel"><span>已订阅主题</span><strong class="num">${topics.length}</strong><small>个分类</small></div><div class="panel"><span>本地存储</span><strong class="num">${store.available ? '可用' : '不可用'}</strong><small>${store.available ? '关闭页面后仍保留' : '仅本次会话'}</small></div></div>
    <div class="wl-layout">
      <div class="wl-main-col"><div id="wl-fav-area">${favHtml}</div>
        <section class="panel wl-section topic-section"><div class="section-head"><div><span class="eyebrow">Topics</span><h2>主题订阅 <small>${topics.length} / ${meta.categories.length}</small></h2></div></div><p class="section-desc">选择你关注的分类。订阅只记录在本机，用于回看与导出；本站不提供推送，也不会替你自动追踪更新。</p><div class="chips topic-chips">${meta.categories.map((c) => `<button type="button" class="chip ${topics.includes(c.label) ? 'is-active' : ''}" data-topic="${esc(c.label)}" aria-pressed="${topics.includes(c.label)}">${esc(c.label)} <small>${c.count}</small></button>`).join('')}</div></section>
      </div>
      <aside class="wl-side">
        <section class="panel wl-section export-panel"><div class="section-head"><div><span class="eyebrow">Export / Import</span><h2>导出与导入</h2></div></div>
          <p class="section-desc">导出为 JSON，可备份或迁移到另一台设备。导入默认合并去重；未知 ID 会被忽略并报告数量。</p>
          <div class="export-actions"><button type="button" class="btn btn-gold" id="wl-export">${ic('download')}导出 JSON</button><label class="btn btn-ghost file-btn">${ic('upload')}读取文件<input type="file" id="wl-file" accept="application/json,.json"></label></div>
          <label class="field"><span class="field-label">导入 JSON <small>也可以直接粘贴</small></span><textarea id="wl-import-text" rows="7" placeholder='{"schema":"yanjuji.amz-intel.favorites","version":1,"items":[],"topics":[]}'></textarea></label>
          <label class="check-line"><input type="checkbox" id="wl-overwrite"><span>覆盖现有收藏与主题订阅（默认合并去重）</span></label>
          <div class="export-actions"><button type="button" class="btn" id="wl-import">${ic('upload')}导入</button><button type="button" class="btn btn-ghost danger-text" id="wl-clear">清空收藏与订阅</button></div>
          <p id="wl-status" class="import-status" aria-live="polite"></p>
          <p class="panel-note">导出 schema：<code>yanjuji.amz-intel.favorites</code> · version 1 · items[{type,id}] · topics[]。已勾选的今日动作不在此文件内。</p>
        </section>
      </aside>
    </div>
  </div>`;

  root.querySelectorAll('[data-topic]').forEach((btn) => btn.addEventListener('click', () => store.toggleTopic(btn.dataset.topic)));
  root.querySelector('#wl-fav-area')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-wl-site]');
    if (!btn) return;
    const site = btn.dataset.wlSite || '';
    const q = new URLSearchParams();
    if (site) q.set('site', site);
    history.replaceState(null, '', `/watchlist${site ? `?site=${encodeURIComponent(site)}` : ''}`);
    renderWatchlist(root, q);
  });
  const statusEl = root.querySelector('#wl-status');
  const setStatus = (msg, kind = '') => { statusEl.textContent = msg; statusEl.className = `import-status ${kind}`; };
  const textarea = root.querySelector('#wl-import-text');
  root.querySelector('#wl-export').addEventListener('click', () => {
    const payload = { schema: FAV_SCHEMA, version: 1, exported_at: new Date().toISOString(), items: store.favorites.items, topics: store.favorites.topics };
    const text = JSON.stringify(payload, null, 2);
    textarea.value = text;
    const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `yanjuji-amz-intel-favorites-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus('已生成下载文件，并填入文本框。', 'ok');
    toast('已导出收藏与订阅，同时填入文本框');
  });
  root.querySelector('#wl-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try { textarea.value = await file.text(); setStatus('已读取文件，点击“导入”确认。', ''); }
    catch { setStatus('读取文件失败，请重试或直接粘贴 JSON。', 'error'); }
  });
  const topicLabels = new Set(meta.categories.map((c) => c.label));
  const parseImport = (raw) => {
    let obj;
    try { obj = JSON.parse(raw); } catch { throw new Error('JSON 解析失败：请检查括号、引号与逗号，现有收藏没有被修改。'); }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('格式不正确：顶层必须是一个对象。');
    if (obj.schema !== FAV_SCHEMA) throw new Error('schema 不匹配：需要 yanjuji.amz-intel.favorites。');
    if (obj.version !== 1) throw new Error('version 不匹配：当前只支持 version 1。');
    if (!Array.isArray(obj.items)) throw new Error('items 必须是数组。');
    if (obj.topics !== undefined && !Array.isArray(obj.topics)) throw new Error('topics 必须是字符串数组。');
    const valid = []; const seen = new Set(); let unknown = 0; let unknownTopics = 0;
    obj.items.forEach((it, idx) => {
      if (!it || typeof it !== 'object' || Array.isArray(it) || !FAV_TYPES.includes(it.type) || typeof it.id !== 'string' || !it.id.trim()) {
        throw new Error(`第 ${idx + 1} 条收藏格式不正确：需要 {type, id}，type 只能是 item / playbook / prompt / tool。`);
      }
      const key = `${it.type}:${it.id}`;
      if (!maps[it.type].has(it.id)) { unknown += 1; return; }
      if (!seen.has(key)) { seen.add(key); valid.push({ type: it.type, id: it.id }); }
    });
    const parsedTopics = [];
    for (const t of obj.topics || []) {
      if (typeof t !== 'string') throw new Error('topics 里的每一项都必须是字符串。');
      if (topicLabels.has(t)) { if (!parsedTopics.includes(t)) parsedTopics.push(t); }
      else unknownTopics += 1;
    }
    return { valid, topics: parsedTopics, unknown, unknownTopics };
  };
  root.querySelector('#wl-import').addEventListener('click', () => {
    try {
      const res = parseImport(textarea.value);
      const overwrite = root.querySelector('#wl-overwrite').checked;
      if (overwrite && !window.confirm('将覆盖现有收藏与主题订阅，确定继续？')) return;
      if (overwrite && res.valid.length === 0 && res.topics.length === 0) {
        setStatus('文件里没有可导入的有效收藏或主题，现有数据未被修改。', 'error');
        return;
      }
      let nextItems; let nextTopics;
      if (overwrite) { nextItems = res.valid; nextTopics = res.topics; }
      else {
        const merged = new Map(store.favorites.items.map((i) => [`${i.type}:${i.id}`, i]));
        res.valid.forEach((i) => merged.set(`${i.type}:${i.id}`, i));
        nextItems = [...merged.values()];
        nextTopics = [...new Set([...store.favorites.topics, ...res.topics])];
      }
      store.setFavorites(nextItems, nextTopics);
      const ignored = [];
      if (res.unknown) ignored.push(`${res.unknown} 条未知收藏`);
      if (res.unknownTopics) ignored.push(`${res.unknownTopics} 个未知主题`);
      toast(`已导入 ${res.valid.length} 条收藏、${res.topics.length} 个主题${ignored.length ? `；已忽略 ${ignored.join('、')}` : ''}`, 'success');
    } catch (e) { setStatus(e.message, 'error'); }
  });
  root.querySelector('#wl-clear').addEventListener('click', () => {
    if (!window.confirm('确定清空全部收藏与主题订阅？此操作不可撤销。')) return;
    store.clearFavorites();
    toast('已清空收藏与主题订阅');
  });
}

/* ============================== 卖家导航 ============================== */
const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };

export async function renderNav(root) {
  const nav = await api('/api/v1/nav.json');
  const sections = nav.sections || [];
  const total = (nav.quick || []).length + sections.reduce((n, sec) => n + (sec.links || []).length, 0);
  const iconOf = (l, cls = '') => (l.icon
    ? `<span class="nav-ico ${cls}"><img src="/assets/nav/${esc(l.icon)}" width="36" height="36" alt="" loading="lazy" decoding="async" onerror="this.parentNode.classList.add('is-fallback');this.remove()"></span>`
    : `<span class="nav-ico nav-ico-fallback ${cls}" aria-hidden="true">${esc((l.name || '?').slice(0, 1))}</span>`);
  const linkCard = (l) => `<a class="nav-link-card" href="${esc(l.url)}" target="_blank" rel="noopener">
    ${iconOf(l)}
    <span class="nav-link-body"><span class="nav-link-top"><b>${esc(l.name)}</b>${l.tag ? `<em>${esc(l.tag)}</em>` : ''}</span>
    <small>${esc(l.desc || '')}</small><span class="nav-host">${esc(hostOf(l.url))} ${ic('external')}</span></span>
  </a>`;
  root.innerHTML = `<div class="page nav-page">
    ${pageHead('Seller navigation', t('nav.title'), t('nav.lede'), `<div class="page-head-mark" aria-hidden="true">${ic('compass')}<span>${total}<br>${esc(t('nav.mark'))}</span></div>`)}
    <section class="panel nav-note"><div>${ic('info')}<p>${esc(nav.note)} ${esc(t('nav.updated', { date: fmtDate(nav.updated_at) }))}</p></div></section>
    <section class="nav-quick-section" aria-labelledby="nav-quick-title"><div class="section-head"><div><span class="eyebrow">Quick access</span><h2 id="nav-quick-title">${esc(t('nav.quick'))}</h2></div></div>
      <div class="nav-quick-grid">${(nav.quick || []).map((l) => `<a class="nav-quick-card" href="${esc(l.url)}" target="_blank" rel="noopener">${iconOf(l)}<span class="nav-quick-body"><b>${esc(l.name)}</b><small>${esc(l.desc || '')}</small><span class="nav-host">${esc(hostOf(l.url))} ${ic('external')}</span></span></a>`).join('')}</div>
    </section>
    ${sections.map((sec) => `<section class="panel nav-section" id="nav-${esc(sec.id)}"><div class="section-head"><div><span class="eyebrow">Directory</span><h2>${esc(sec.title)}</h2><p class="section-desc">${esc(sec.desc || '')}</p></div><span class="section-hint">${esc(t('nav.entries', { n: (sec.links || []).length }))}</span></div>
      <div class="nav-grid">${(sec.links || []).map(linkCard).join('')}</div>
    </section>`).join('')}
    <p class="panel-note nav-foot-note">收录标准：官方后台、官方规则、官方榜单、承运商查询、知识产权/合规官方入口、收款服务商官网。发现失效链接可在获取本站的渠道反馈。不接广告、不接付费收录。</p>
  </div>`;
}
