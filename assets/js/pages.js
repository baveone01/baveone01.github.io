import {
  api, esc, ic, fmtDate, daysBetween, levelBadge, catPill, favButton,
  actionList, syncActionCheckboxes, store, toast, FAV_SCHEMA, FAV_TYPES,
} from './core.js';

const catLabel = (meta, key) => meta.categories.find((c) => c.key === key)?.label || key;
const sourceLevelLabel = (meta, norm) => meta.source_levels.find((s) => s.norm === norm) || { norm, reliability: 0, weight: 0 };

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
      <p class="feed-summary"><b>为什么重要：</b>${esc(item.why)}</p>
      <div class="feed-meta">${levelBadge(item.source_level_norm)}<span class="meta-item">${ic('clock')}${item.read_minutes} 分钟</span><span class="meta-item">${ic('spark')}热度 ${item.heat_score}</span></div>
    </div>
    <div class="feed-side"><div class="score-box"><span>决策分</span><b class="num">${item.decision_score}</b></div>${favButton('item', item.id, false)}</div>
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
  const [meta, itemsData, dailyData] = await Promise.all([
    api('/api/v1/meta.json'), api('/api/v1/items.json'), api('/api/v1/daily.json'),
  ]);
  const items = itemsData.items;
  const issues = dailyData.issues;
  const latest = issues[0];
  const hot = [...items].sort((a, b) => b.heat_score - a.heat_score || b.decision_score - a.decision_score).slice(0, 5);
  const maxHeat = hot.length ? hot[0].heat_score : 1;

  const hero = latest ? `<section class="hero" aria-labelledby="hero-title">
      <div class="hero-glow" aria-hidden="true"></div>
      <div class="hero-top"><span class="hero-pill">今日经营简报</span><span class="hero-date">数据截至 ${esc(meta.build_date)} · 最新一期 ${esc(latest.date)}</span></div>
      <h1 id="hero-title">${esc(latest.title)}</h1>
      <p class="hero-lead">${esc(latest.lead)}</p>
      <ul class="hero-points">${(latest.summary_30s || []).slice(0, 3).map((p, i) => { const t = latest.items[i]; return `<li><span>${String(i + 1).padStart(2, '0')}</span><p>${t ? `<a href="/item/${esc(t.slug)}">${esc(p)}</a>` : esc(p)}</p></li>`; }).join('')}</ul>
      <div class="hero-stats">
        <div><strong class="num">${new Set(latest.items.map((i) => i.id)).size}</strong><span>今日情报</span></div>
        <div><strong class="num">${latest.actions.length}</strong><span>今日动作</span></div>
        <div><strong class="num">${latest.risks.length}</strong><span>风险提示</span></div>
      </div>
      <div class="hero-actions"><a class="btn btn-gold" href="/daily/${esc(latest.date)}">读今日日报 ${ic('arrow-right')}</a><a class="btn btn-ghost-dark" href="/toolkit/profit">打开利润计算器</a></div>
    </section>` : `<section class="hero hero-empty"><div class="hero-top"><span class="hero-pill">今日经营简报</span><span class="hero-date">数据截至 ${esc(meta.build_date)}</span></div><h1 id="hero-title">暂无日报</h1><p class="hero-lead">当前没有已发布的日报，情报流与热点榜仍可正常阅读。</p></section>`;

  const actionPanel = latest
    ? `<section class="panel side-panel"><div class="side-head"><div><span class="eyebrow">Today's actions</span><h2>日报今日动作</h2></div><a class="text-link" href="/daily/${esc(latest.date)}">看日报</a></div>${actionList(`daily:${latest.date}`, latest.actions)}<p class="panel-note">来自最新一期日报；单条情报本身不一定要有动作。</p></section>`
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
        <section class="panel hot-panel" aria-labelledby="home-hot-title">
          <div class="panel-head"><div><span class="eyebrow">Trending now</span><h2 id="home-hot-title">热点榜 <small>Top 5</small></h2></div><a class="text-link" href="/hot">查看 Top 30 ${ic('arrow-right')}</a></div>
          <div class="hot-list">${hot.map((it, i) => hotRow(it, i + 1, maxHeat, meta)).join('')}</div>
          <p class="panel-note">热度是站内相对值：决策分×10 + 来源权重×120 + 编辑加权（0/20/40），不是 Amazon 搜索指数或真实流量。</p>
        </section>
        <section class="home-feed" aria-labelledby="home-feed-title">
          <div class="section-head"><div><span class="eyebrow">Latest intelligence</span><h2 id="home-feed-title">最新情报 <small>共 ${items.length} 条</small></h2></div><a class="text-link" href="/feed">全部情报 ${ic('arrow-right')}</a></div>
          <div id="home-feed-list"></div>
          <div class="load-more-wrap"><button type="button" class="btn btn-ghost" id="home-load-more"></button></div>
        </section>
      </div>
      <aside class="home-side" aria-label="今日侧栏">
        ${actionPanel}
        <section class="panel side-panel toolkit-quick"><div class="side-head"><div><span class="eyebrow">Toolkit</span><h2>工具速用</h2></div><a class="text-link" href="/toolkit/profit">全部</a></div>
          <a href="/toolkit/profit"><span class="quick-ic">${ic('calculator')}</span><span><b>利润与保本 ACOS</b><small>售价 → 净利 → 保本广告</small></span>${ic('arrow-right')}</a>
          <a href="/toolkit/inventory"><span class="quick-ic">${ic('box')}</span><span><b>库存补货</b><small>补货点、下单日与断货日</small></span>${ic('arrow-right')}</a>
          <a href="/toolkit/listing"><span class="quick-ic">${ic('check-square')}</span><span><b>Listing 合规体检</b><small>75 / 125 字段级初筛</small></span>${ic('arrow-right')}</a>
        </section>
        <section class="panel side-panel review-panel"><div class="side-head"><div><span class="eyebrow">Weekly review</span><h2>本周复盘问题</h2></div></div>
          <ol class="review-list">${review.map((q) => `<li>${esc(q)}</li>`).join('')}</ol>
          <p class="panel-note">编辑固定题，不自动生成。</p>
        </section>
        <a class="radar-promo" href="/radar"><span class="eyebrow">Seller pain radar</span><strong>卖家痛点雷达</strong><p>${meta.counts.inspirations.toLocaleString('en-US')} 条真实需求、开源项目与新增信号</p><span class="promo-link">去雷达看看 ${ic('arrow-right')}</span></a>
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
      <div class="timeline-date"><span class="timeline-dot" aria-hidden="true"></span><div><b>${fmtDate(g.date)}</b><small>${g.date === meta.build_date ? '今日收录' : '收录'} · ${groupCount.get(g.date)} 条</small></div></div>
      <div class="feed-stack">${g.items.map((it) => feedCard(it, meta)).join('')}</div></div>`).join('');
    const left = items.length - visible;
    moreBtn.textContent = left > 0 ? `加载更多（还有 ${left} 条）` : '已显示全部情报';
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
    ${pageHead('All intelligence', '全部情报', `编辑精选的 ${items.length} 条深度情报：每条都有事实摘要、详细解读、影响判断和原文链接。不是全量自动抓取，也不再用研究信号凑数。`, `<div class="page-head-mark" aria-hidden="true">${ic('feed')}<span>${items.length} 条<br>编辑精选</span></div>`)}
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
    history.replaceState(null, '', `/feed${qs ? `?${qs}` : ''}`);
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
    ${pageHead('Trending', '热点榜', '按站内热度排序的编辑精选 Top 30。热度来自决策分、来源权重与编辑加权，不是全网讨论量；点开先看事实摘要与详细解读，不再把任务清单当正文。', `<div class="page-head-mark" aria-hidden="true">${ic('flame')}<span>数据截至<br>${esc(meta.build_date)}</span></div>`)}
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
    ${pageHead('Daily brief', '日报', '每一期都是编辑发布日：先读 30 秒版，再看晨会版与今日动作。日报日期不等于所有引用情报的发布日期，每条情报保留自己的来源日期。', `<div class="page-head-mark" aria-hidden="true">${ic('daily')}<span>共 ${issues.length} 期<br>手动维护</span></div>`)}
    ${issues.length ? `<div class="daily-cards">${issues.map((it, i) => `<a class="daily-card panel ${i === 0 ? 'is-latest' : ''}" href="/daily/${esc(it.date)}">
      <div class="daily-card-date"><span class="eyebrow">${i === 0 ? 'Latest issue' : 'Issue'}</span><b class="num">${esc(it.date)}</b><small>${esc(it.subtitle)}</small></div>
      <div class="daily-card-main"><h2>${esc(it.title)}</h2><p>${esc(it.lead)}</p><div class="daily-card-meta"><span>${it.items.length} 条情报</span><span>${it.actions.length} 个动作</span><span>${it.risks.length} 条风险</span></div></div>
      <span class="daily-card-arrow" aria-hidden="true">${ic('arrow-right')}</span></a>`).join('')}</div>` : emptyState('daily', '暂无日报', '当前没有已发布的日报，情报流仍可正常阅读。', '<a class="btn" href="/feed">去全部情报</a>')}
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
    <nav class="breadcrumb" aria-label="面包屑"><a href="/feed">全部情报</a><span>/</span><a href="/feed?cat=${esc(item.category_key)}">${esc(item.category)}</a><span>/</span><span>${esc(item.id)}</span></nav>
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
  root.innerHTML = `<div class="page notfound-page"><div class="notfound panel"><span class="notfound-code num">404</span><h1>这条路径不在情报站里</h1><p>${esc(message || '链接可能已失效，或者地址有误。你可以回首页，或搜索站内内容。')}</p><div class="notfound-actions"><a class="btn btn-gold" href="/">回首页</a><a class="btn" href="/feed">去全部情报</a><button type="button" class="btn btn-ghost" data-search-open>${ic('search')}搜索内容</button></div></div></div>`;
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
const TOOL_TYPE_LABEL = { official: '官方', commercial: '商业', opensource: '开源' };
const TOOL_TYPE_ORDER = { official: 0, commercial: 1, opensource: 2 };
const TIER_ORDER = { S: 0, A: 1, B: 2, '参考': 3, '官方': 4, '商业': 5 };

export async function renderTools(root) {
  const data = await api('/api/v1/tools.json');
  const tools = data.tools;
  const counts = { all: tools.length, paid: tools.filter((t) => t.tool_type !== 'opensource').length, os: tools.filter((t) => t.tool_type === 'opensource').length };
  const categories = [...new Set(tools.map((t) => t.category))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
  const tiers = [...new Set(tools.map((t) => t.tier))].sort((a, b) => (TIER_ORDER[a] ?? 9) - (TIER_ORDER[b] ?? 9));
  const licenses = [...new Set(tools.filter((t) => t.tool_type === 'opensource').map((t) => t.license))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
  const state = { tab: 'all', category: '', tier: '', license: '' };

  root.innerHTML = `<div class="page tools-page">
    ${pageHead('Tools & open source', '工具与开源', '99 个工具：7 个官方工具、3 个商业服务、89 个开源项目。按任务选，不按品牌选；先看适用与不适用，再看接入成本。', `<div class="page-head-mark" aria-hidden="true">${ic('tools')}<span>99 个<br>工具与项目</span></div>`)}
    <section class="panel formula-brief tool-disclaimer"><div>${ic('info')}<p><b>收录不等于推荐。</b> 官方/商业工具依据官方页面或服务商自述，服务商自述未独立实测；价格以官网为准。开源项目为 README 快照，未独立部署实测；<code>snapshot_date</code> 是快照日，不写成“最近更新”。</p></div></section>
    <div class="tool-tabs-wrap"><div class="range-tabs" role="tablist" aria-label="工具类型">
      <button type="button" class="range-tab is-active" data-tool-tab="all" role="tab" aria-selected="true">全部 <small>${counts.all}</small></button>
      <button type="button" class="range-tab" data-tool-tab="paid" role="tab" aria-selected="false">官方与商业 <small>${counts.paid}</small></button>
      <button type="button" class="range-tab" data-tool-tab="os" role="tab" aria-selected="false">开源项目 <small>${counts.os}</small></button>
    </div></div>
    <section class="panel filter-panel tool-filter" aria-label="工具筛选">
      <div class="filter-row">
        <label class="select-field"><span>任务分类</span><select id="tool-category"><option value="">全部分类</option>${categories.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select></label>
        <label class="select-field"><span>推荐级别</span><select id="tool-tier"><option value="">全部级别</option>${tiers.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}</select></label>
        <label class="select-field" id="tool-license-wrap" hidden><span>协议类型</span><select id="tool-license"><option value="">全部协议</option>${licenses.map((l) => `<option value="${esc(l)}">${esc(l)}</option>`).join('')}</select></label>
        <span class="result-count" id="tool-count" aria-live="polite"></span>
      </div>
    </section>
    <div id="tools-grid" class="tools-grid"></div>
  </div>`;

  const grid = root.querySelector('#tools-grid');
  const countEl = root.querySelector('#tool-count');
  const licenseWrap = root.querySelector('#tool-license-wrap');
  const draw = () => {
    licenseWrap.hidden = state.tab !== 'os';
    let list = tools.filter((t) => {
      if (state.tab === 'paid' && t.tool_type === 'opensource') return false;
      if (state.tab === 'os' && t.tool_type !== 'opensource') return false;
      if (state.category && t.category !== state.category) return false;
      if (state.tier && t.tier !== state.tier) return false;
      if (state.tab === 'os' && state.license && t.license !== state.license) return false;
      return true;
    });
    list.sort((a, b) => (TOOL_TYPE_ORDER[a.tool_type] ?? 9) - (TOOL_TYPE_ORDER[b.tool_type] ?? 9) || (TIER_ORDER[a.tier] ?? 9) - (TIER_ORDER[b.tier] ?? 9) || a.name.localeCompare(b.name, 'en'));
    countEl.textContent = `共 ${list.length} 个`;
    grid.innerHTML = list.length ? list.map((t) => `<article class="tool-card panel" id="tool-${esc(t.id)}">
      <div class="tool-top"><span class="tool-type type-${esc(t.tool_type)}">${TOOL_TYPE_LABEL[t.tool_type] || t.tool_type}</span><span class="tier tier-${esc(t.tier)}">${esc(t.tier)}</span><span class="tool-id num">${esc(t.id)}</span></div>
      <h3>${esc(t.name)}</h3><p class="tool-provider">${esc(t.provider)} · ${esc(t.category)}</p>
      <p class="tool-best"><b>适用</b>${esc(t.best_for)}</p><p class="tool-not"><b>不适用</b>${esc(t.not_for)}</p>
      <dl class="tool-facts"><div><dt>接入</dt><dd>${esc(t.access)}</dd></div><div><dt>模块</dt><dd>${esc(t.module)}</dd></div>${t.tool_type === 'opensource' ? `<div><dt>协议</dt><dd>${esc(t.license)}</dd></div>` : ''}<div><dt>快照</dt><dd>${fmtDate(t.snapshot_date)}</dd></div></dl>
      <details class="tool-more"><summary>项目说明</summary><p>${esc(t.description)}</p></details>
      <div class="tool-foot"><span class="tool-level">${esc(t.source_level)}</span><a class="text-link" href="${esc(t.url)}" target="_blank" rel="noopener">查看来源 ${ic('external')}</a></div>
    </article>`).join('') : emptyState('tools', '没有符合条件的工具', '换一个任务分类或推荐级别；也可以切回“全部”。', '<button type="button" class="btn" id="tool-empty-reset">清除筛选</button>');
  };
  root.querySelectorAll('[data-tool-tab]').forEach((btn) => btn.addEventListener('click', () => {
    state.tab = btn.dataset.toolTab; state.license = ''; root.querySelector('#tool-license').value = '';
    root.querySelectorAll('[data-tool-tab]').forEach((b) => { b.classList.toggle('is-active', b === btn); b.setAttribute('aria-selected', String(b === btn)); });
    draw();
  }));
  root.querySelector('#tool-category').addEventListener('change', (e) => { state.category = e.target.value; draw(); });
  root.querySelector('#tool-tier').addEventListener('change', (e) => { state.tier = e.target.value; draw(); });
  root.querySelector('#tool-license').addEventListener('change', (e) => { state.license = e.target.value; draw(); });
  grid.addEventListener('click', (e) => {
    if (!e.target.closest('#tool-empty-reset')) return;
    state.category = ''; state.tier = ''; state.license = '';
    root.querySelector('#tool-category').value = ''; root.querySelector('#tool-tier').value = ''; root.querySelector('#tool-license').value = '';
    draw();
  });
  draw();
}

/* ============================== 实战手册 ============================== */
export async function renderLibrary(root, params) {
  const data = await api('/api/v1/playbooks.json');
  const playbooks = data.playbooks;
  const cats = [...new Set(playbooks.map((p) => p.category))];
  let cat = params.get('cat') || '';
  if (!cats.includes(cat)) cat = '';
  root.innerHTML = `<div class="page library-page">
    ${pageHead('Playbooks', '实战手册', '12 篇可执行手册：每篇都有步骤、今天就能做的清单、常见误区与来源。不是行业科普，是能带到周会上的做法。', `<div class="page-head-mark" aria-hidden="true">${ic('book')}<span>12 篇<br>附清单与来源</span></div>`)}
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
    </article>`).join('') : emptyState('book', '这个分类还没有手册', '切回“全部”查看 12 篇实战手册。');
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
        <section class="panel side-panel"><div class="side-head"><div><span class="eyebrow">Next</span><h2>配套工具</h2></div></div><div class="related-list"><a href="/toolkit/profit"><b>利润与保本 ACOS</b><small>把手册里的利润表算出来</small></a><a href="/toolkit/inventory"><b>库存补货</b><small>补货点、下单日与断货日</small></a><a href="/toolkit/listing"><b>Listing 合规体检</b><small>发布前字段级初筛</small></a></div></section>
      </aside>
    </div>
  </div>`;
}

// __PART3__
/* ============================== Prompt 合集 ============================== */
export async function renderPrompts(root, params) {
  const data = await api('/api/v1/prompts.json');
  const prompts = data.prompts;
  const cats = [...new Set(prompts.map((p) => p.category))];
  let cat = params.get('cat') || '';
  if (!cats.includes(cat)) cat = '';
  root.innerHTML = `<div class="page prompts-page">
    ${pageHead('Prompt library', 'Prompt 合集', '10 个中英双语 Prompt，覆盖 Listing、广告、库存、选品、客服与 AI 工作流。每个都写清适用场景、英文原文、中文翻译与使用注意；复制后把方括号里的内容换成你的数据。', `<div class="page-head-mark" aria-hidden="true">${ic('prompt')}<span>10 个<br>中英双语</span></div>`)}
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
export async function renderWatchlist(root) {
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
    item: { label: '情报', icon: 'feed', href: (d) => `/item/${d.slug}`, title: (d) => d.title, meta: (d) => `${d.category} · 决策分 ${d.decision_score} · ${fmtDate(d.added_at)}` },
    playbook: { label: '手册', icon: 'book', href: (d) => `/library/${d.slug}`, title: (d) => d.title, meta: (d) => `${d.category} · ${d.read_minutes} 分钟` },
    prompt: { label: 'Prompt', icon: 'prompt', href: (d) => `/prompts#prompt-${d.id}`, title: (d) => d.title, meta: (d) => `${d.category} · ${d.role}` },
    tool: { label: '工具', icon: 'tools', href: (d) => `/tools#tool-${d.id}`, title: (d) => d.name, meta: (d) => `${d.provider} · ${d.category}` },
  };
  const favs = store.favorites.items.map((f) => ({ ...f, data: maps[f.type]?.get(f.id) })).filter((f) => f.data);
  const topics = store.favorites.topics;
  const groups = FAV_TYPES.map((type) => ({ type, entries: favs.filter((f) => f.type === type) })).filter((g) => g.entries.length);

  const favHtml = favs.length ? groups.map((g) => `<section class="panel wl-section"><div class="section-head"><div><span class="eyebrow">${esc(typeMeta[g.type].label)}</span><h2>收藏的${esc(typeMeta[g.type].label)} <small>${g.entries.length}</small></h2></div></div><div class="wl-list">${g.entries.map((f) => {
    const tm = typeMeta[f.type];
    return `<div class="wl-row"><span class="wl-type">${ic(tm.icon)}${esc(tm.label)}</span><div class="wl-main"><a href="${esc(tm.href(f.data))}"><b>${esc(tm.title(f.data))}</b></a><small>${esc(tm.meta(f.data))}</small></div>${favButton(f.type, f.id, true)}</div>`;
  }).join('')}</div></section>`).join('') : emptyState('bookmark', '还没有收藏', '在情报、手册、Prompt 或工具卡片上点“收藏”，它们会出现在这里。收藏只保存在这台设备的浏览器里。', '<a class="btn btn-gold" href="/">去精选</a><a class="btn" href="/feed">看全部情报</a>');

  root.innerHTML = `<div class="page watchlist-page">
    ${pageHead('My watchlist', '我的关注', '收藏与主题订阅只保存在这台设备的浏览器里：没有账号、没有跟踪、没有 Cookie，也不会发送邮件或微信推送。', `<div class="page-head-mark" aria-hidden="true">${ic('bookmark')}<span>本地保存<br>可导出 JSON</span></div>`)}
    ${store.available ? '' : `<div class="inline-warning" role="status">${ic('alert')}<span>当前浏览器禁用了本地存储：收藏只保存在内存，关闭页面后会丢失。你仍可导出 JSON 备份。</span></div>`}
    <div class="wl-stats"><div class="panel"><span>已收藏</span><strong class="num">${favs.length}</strong><small>条内容</small></div><div class="panel"><span>已订阅主题</span><strong class="num">${topics.length}</strong><small>个分类</small></div><div class="panel"><span>本地存储</span><strong class="num">${store.available ? '可用' : '不可用'}</strong><small>${store.available ? '关闭页面后仍保留' : '仅本次会话'}</small></div></div>
    <div class="wl-layout">
      <div class="wl-main-col">${favHtml}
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

/* ============================== 关于 / 方法 / API ============================== */
export async function renderAbout(root) {
  const [meta, srcData, glossData] = await Promise.all([
    api('/api/v1/meta.json'), api('/api/v1/sources.json'), api('/api/v1/glossary.json'),
  ]);
  const c = meta.counts;
  const apiFiles = [
    ['meta.json', '站点元数据、11 个分类、8 档来源等级、评分与热度口径'],
    ['items.json', `${c.items} 条编辑精选（含来源对象、详细解读与可选做法）`],
    ['daily.json', `${c.daily_issues} 期日报（30 秒版、动作、风险与引用情报）`],
    ['tools.json', `${c.tools} 个工具与开源项目（快照，不含 stars）`],
    ['playbooks.json', `${c.playbooks} 篇实战手册`],
    ['prompts.json', `${c.prompts} 个中英双语 Prompt`],
    ['inspirations.json', `${c.inspirations.toLocaleString('en-US')} 条痛点雷达全量记录`],
    ['inspirations.csv', '痛点雷达 CSV 下载（UTF-8 BOM）'],
    ['glossary.json', `${c.glossary} 个术语`],
    ['sources.json', `${c.sources} 个公开来源`],
    ['search-index.json', '全局搜索索引与 14 组同义词'],
  ];
  const layer = Object.fromEntries(meta.layers.map((l) => [l.layer, l.count]));
  root.innerHTML = `<div class="page about-page">
    ${pageHead('About & method', '关于 / 方法 / API', '这是一个面向亚马逊卖家的经营情报站：把公开来源整理成“核心事实、详细解读、为什么值得关注、可参考做法”。当前是编辑精选版，不冒充全量自动抓取；每条都保留来源、日期与原文链接。', `<div class="page-head-mark" aria-hidden="true">${ic('info')}<span>v${esc(meta.site_version)}<br>构建日 ${esc(meta.build_date)}</span></div>`)}
    <div class="about-stats">
      <div class="panel"><strong class="num">${c.items}</strong><span>情报</span></div><div class="panel"><strong class="num">${c.inspirations.toLocaleString('en-US')}</strong><span>痛点雷达记录</span></div><div class="panel"><strong class="num">${c.playbooks}</strong><span>实战手册</span></div><div class="panel"><strong class="num">${c.prompts}</strong><span>Prompt</span></div><div class="panel"><strong class="num">${c.tools}</strong><span>工具与开源</span></div><div class="panel"><strong class="num">${c.glossary}</strong><span>术语</span></div><div class="panel"><strong class="num">${c.sources}</strong><span>公开来源</span></div>
    </div>
    <div class="about-grid">
      <section class="panel about-section"><span class="eyebrow">Two layers</span><h2>两层数据库，各管各的</h2>
        <p><b>项目自学习库（内部）：</b>存放规则母本副本、项目私有规则、进度与来源台账、自检清单、反例与决策留痕。它约束我们怎么做，不进入公开站点，也不打包到前端。</p>
        <p><b>业务数据库（本站）：</b>一个 SQLite 库保存情报、日报、手册、Prompt、工具、灵感与术语；构建时导出为只读静态 API，前端只读取这些公开文件。</p>
        <p class="muted">公开页面不含内部台账、规则条文、本地路径或密钥。所有外链指向公开来源。</p></section>
      <section class="panel about-section"><span class="eyebrow">Update rhythm</span><h2>内容来源与更新节奏</h2>
        <p>当前是<b>编辑精选版</b>：${c.items} 条深度情报来自 ${c.sources} 个公开来源（Amazon 官方新闻、Seller Central 帮助与论坛、Amazon Ads、服务商官网、行业媒体与社区），逐条附原文链接。它不是自动抓取的全量新闻，也不承诺实时更新。</p>
        <p>自动化方向参考 AIHOT 的公开做法：多信源采集 → 同一事件归并 → 过滤营销与重复 → 写成中文摘要与推荐理由 → 每日成刊。本站目前尚未接入多信源自动采集，后续会把采集源、去重与筛选结果公开写清楚，不用研究信号冒充新闻。</p>
        <p>没有账号系统、没有跟踪脚本、没有 Cookie；收藏与勾选只保存在你的浏览器本地。官方政策、费率与容量规则会变化，重要决策请以 Seller Central 当前页面为准。</p></section>
    </div>
    <section class="panel about-section"><span class="eyebrow">Sources</span><h2>8 档来源等级</h2>
      <div class="table-scroll"><table class="about-table"><thead><tr><th>归一档</th><th>决策分可靠性</th><th>热度权重</th><th>口径说明</th><th>本站来源数</th></tr></thead><tbody>${meta.source_levels.map((s) => `<tr><td><b>${esc(s.norm)}</b></td><td class="num">${s.reliability}</td><td class="num">${s.weight}</td><td>${esc(s.note || '')}</td><td class="num">${s.count}</td></tr>`).join('')}</tbody></table></div>
      <p class="panel-note">来源数统计自 sources.json 的 ${c.sources} 个公开来源；同一来源可支撑多条情报。</p></section>
    <section class="panel about-section"><span class="eyebrow">Scoring</span><h2>决策分与热度</h2>
      <div class="formula-grid">
        <div><h3>决策分（0–100）</h3><p><code>decision_score = 来源可靠性 + 可执行性 + 影响范围 + 时效性</code></p><ul><li>来源可靠性：官方直连 35 / 官方索引摘要 30 / 服务商自述 22 / 项目仓库快照 22 / 用户原声 20 / 站内观察 20 / 媒体转述 15 / 待核实线索 10</li><li>可执行性：action 30 / direction 20 / info 10</li><li>影响范围：all 20 / role 14 / single 8</li><li>时效性（相对构建日）：≤7 天 15 / ≤30 天 10 / 更早 5</li></ul></div>
        <div><h3>热度（站内相对值）</h3><p><code>${esc(meta.heat.formula)}</code></p><ul><li>编辑加权只进入热度，不影响决策分：0 / 20 / 40。</li><li>${esc(meta.heat.note)}</li><li>首版没有历史基线，变化统一显示“—”。</li></ul></div>
      </div></section>
    <section class="panel about-section"><span class="eyebrow">Radar disclosure</span><h2>痛点雷达 ${c.inspirations.toLocaleString('en-US')} 条怎么构成</h2>
      <p><b>A 层 ${layer.A}：</b>社区需求与经验，含 971 条用户原声（知无不言 814、知乎 116、Seller Forums 41）与 29 条知乎专栏（媒体转述）；采集日 2026-12-27。A 层标题是站内需求归纳，原帖标题保存在 <code>source_title</code>。</p>
      <p><b>B 层 ${layer.B}：</b>GitHub / ModelScope / n8n 开源项目 README 快照（2026-12-30）。<b>C 层 ${layer.C}：</b>${esc(meta.build_date)} 新增多源信号。B、C 层与 A 层合并为 1,200 条，模块按多值拆分后合计 1,354。</p>
      <p>灵感库另有 1,118 个唯一来源链接台账，用于研究阶段追溯；公开 API 的 <code>sources.json</code> 收录 ${c.sources} 个站点级公开来源，两者口径不同。</p></section>
    <section class="panel about-section"><span class="eyebrow">API</span><h2>公开只读 API</h2>
      <p>全部为静态文件，无需密钥；构建脚本会校验文件集合、外链协议与体积。可直接访问，也可下载 CSV。</p>
      <div class="table-scroll"><table class="about-table api-table"><thead><tr><th>文件</th><th>内容</th></tr></thead><tbody>${apiFiles.map(([f, d]) => `<tr><td><a href="/api/v1/${esc(f)}" ${f.endsWith('.csv') ? 'download' : 'target="_blank" rel="noopener"'}>${esc(f)} ${f.endsWith('.csv') ? ic('download') : ic('external')}</a></td><td>${esc(d)}</td></tr>`).join('')}</tbody></table></div></section>
    <section class="panel about-section"><span class="eyebrow">Glossary</span><h2>术语表 <small>${c.glossary} 条</small></h2>
      <details class="about-details"><summary>展开 20 个术语与公式</summary><div class="glossary-grid">${glossData.terms.map((t) => `<article class="gloss-item"><h4>${esc(t.term)} <small>${esc(t.term_en)}</small></h4><p>${esc(t.definition)}</p>${t.formula ? `<code>${esc(t.formula)}</code>` : ''}${t.example ? `<p class="gloss-example">${esc(t.example)}</p>` : ''}${t.source_url ? `<a class="text-link" href="${esc(t.source_url)}" target="_blank" rel="noopener">来源 ${ic('external')}</a>` : ''}</article>`).join('')}</div></details></section>
    <section class="panel about-section"><span class="eyebrow">Source list</span><h2>公开来源 <small>${c.sources} 个</small></h2>
      <details class="about-details"><summary>展开来源清单（含等级与日期）</summary><div class="table-scroll"><table class="about-table"><thead><tr><th>ID</th><th>来源</th><th>归一档</th><th>来源日期</th><th>核对日</th></tr></thead><tbody>${srcData.sources.map((s) => `<tr><td class="num">${esc(s.id)}</td><td><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)} ${ic('external')}</a></td><td>${levelBadge(s.level_norm)}</td><td>${fmtDate(s.published_at)}</td><td>${fmtDate(s.accessed_at)}</td></tr>`).join('')}</tbody></table></div></details></section>
    <section class="panel about-section"><span class="eyebrow">Changelog & copyright</span><h2>更新日志与版权</h2>
      <ul class="changelog"><li><b class="num">${esc(meta.build_date)}</b> v${esc(meta.site_version)} 内容质量修订：移除 36 条信号扩写，保留 ${c.items} 条编辑精选；情报详情改为文章式阅读，日报 30 秒版可直接点进详细文章。</li><li><b class="num">${esc(meta.build_date)}</b> v1.1.0 品牌更新：自媒体 ID 改为「盐焗鸡炒饭」，启用新头像与紫金视觉。</li><li><b class="num">${esc(meta.build_date)}</b> v1.0.0 首发：${c.playbooks} 篇手册、${c.prompts} 个 Prompt、${c.tools} 个工具、${c.inspirations.toLocaleString('en-US')} 条痛点雷达、${c.glossary} 个术语、${c.sources} 个公开来源。</li></ul>
      <p class="muted">站内编辑内容为整理与归纳，原文版权归原作者，外链均指向公开来源。暂不提供在线表单；反馈请通过你获取本站的渠道联系。</p></section>
  </div>`;
}
