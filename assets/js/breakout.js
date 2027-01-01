import { api, esc, ic } from './core.js';
import { t, pick, getLang } from './lang.js?v=1.6.0';

const money = (v, digits = 2) => `$${Number(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
const money0 = (v) => `$${Math.round(Number(v)).toLocaleString('en-US')}`;
const pct = (v, digits = 1) => `${Number(v) > 0 ? '+' : ''}${Number(v).toFixed(digits)}%`;
const seasonLabel = (s) => t(s === 'seasonal' ? 'breakout.seasonal' : 'breakout.year_round');
const scoreWidth = (v) => Math.max(4, Math.min(100, Math.round(Number(v))));
const isListing = (p) => p.kind === 'listing';
const listName = (p) => t(p.list_type === 'nr' ? 'breakout.list.new' : 'breakout.list.best');
const signalValue = (p) => Number(p.signal_score ?? p.demand_change_pct ?? 0);
const signalText = (p) => (isListing(p) ? `${listName(p)} #${p.list_rank}` : pct(p.demand_change_pct));
const signalLabel = (p) => (isListing(p) ? t('home.bo.signal') : t('home.bo.demand'));
const subLine = (p) => (isListing(p)
  ? `${money(p.price_usd)} · ${Number(p.rating).toFixed(1)}★ · ${Number(p.reviews_count).toLocaleString('en-US')} ${t('breakout.reviews_unit')}`
  : pick(p, 'season_note'));
const topMetric = (p) => (isListing(p)
  ? `<span><small>${esc(listName(p))}</small><b class="num up">#${p.list_rank}</b></span>`
  : `<span><small>${esc(t('home.bo.demand'))}</small><b class="num up">${pct(p.demand_change_pct)}</b></span>`);

const LEVEL_LABELS = {
  zh: { 高: '高', 中高: '中高', 中: '中', 中低: '中低', 低: '低', 榜单实据: '榜单实据' },
  en: { 高: 'High', 中高: 'Medium-high', 中: 'Medium', 中低: 'Medium-low', 低: 'Low', 榜单实据: 'List snapshot' },
  ja: { 高: '高', 中高: '中〜高', 中: '中', 中低: '低〜中', 低: '低', 榜单实据: 'ランキング実データ' },
};
const levelLabel = (v) => (LEVEL_LABELS[getLang()] || LEVEL_LABELS.zh)[v] || v || '—';

function scoreParts(p) {
  if (isListing(p) && p.score_parts) {
    const s = p.score_parts;
    return [
      { key: 'rank', label: t('breakout.score.rank'), value: Number(s.rank), max: 40 },
      { key: 'review', label: t('breakout.score.review'), value: Number(s.review), max: 20 },
      { key: 'rating', label: t('breakout.score.rating'), value: Number(s.rating), max: 15 },
      { key: 'price', label: t('breakout.score.price'), value: Number(s.price), max: 15 },
      { key: 'bonus', label: t('breakout.score.bonus'), value: Number(s.bonus), max: 10 },
    ];
  }
  return [
    { key: 'demand', label: t('breakout.score.demand'), value: Math.min(40, p.demand_change_pct / 5), max: 40 },
    { key: 'margin', label: t('breakout.score.margin'), value: Math.min(25, p.net_margin_pct), max: 25 },
    { key: 'monthly', label: t('breakout.score.monthly'), value: Math.min(20, (p.monthly_profit_est / 8000) * 20), max: 20 },
    { key: 'competition', label: t('breakout.score.competition'), value: p.competition_score, max: 15 },
  ];
}

function sparkline(trend) {
  const vals = (trend || []).map(Number);
  if (vals.length < 2) return '';
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const pts = vals.map((v, i) => {
    const x = 12 + (i * 256) / (vals.length - 1);
    const y = 66 - ((v - min) / span) * 50;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  const area = `12,72 ${pts} 268,72`;
  return `<svg class="bo-spark" viewBox="0 0 280 80" role="img" aria-label="${esc(t('breakout.detail.trend_title'))}">
    <polygon points="${area}" class="bo-spark-area"></polygon>
    <polyline points="${pts}" class="bo-spark-line"></polyline>
  </svg>`;
}

export function breakoutTop3Html(data) {
  const top = (data.products || []).slice(0, 3);
  if (!top.length) return '';
  return `<section class="home-bo" aria-labelledby="home-bo-title">
    <div class="home-bo-head">
      <div><span class="eyebrow">${esc(t('breakout.eyebrow'))}</span><h2 id="home-bo-title">${esc(t('home.breakout.title'))} <small>${esc(t('home.breakout.top3'))}</small></h2></div>
      <a class="text-link" href="/breakout">${esc(t('breakout.title'))} ${ic('arrow-right')}</a>
    </div>
    <div class="home-bo-grid">${top.map((p) => `<a class="home-bo-card" href="/breakout/${esc(p.slug)}">
      <span class="home-bo-top"><span class="bo-rank-badge">#${p.rank}</span><span class="bo-season-tag is-${esc(p.season)}">${esc(seasonLabel(p.season))}</span></span>
      <strong class="home-bo-name">${esc(pick(p, 'name'))}</strong>
      <span class="home-bo-cat">${esc(pick(p, 'category'))}</span>
      <span class="home-bo-metrics">
        ${topMetric(p)}
        <span><small>${esc(t('home.bo.profit'))}</small><b class="num">${money(p.net_profit_usd)}</b></span>
        <span><small>${esc(t('home.bo.monthly'))}</small><b class="num">${money0(p.monthly_profit_est)}</b></span>
      </span>
      <span class="home-bo-foot"><span>${esc(t('common.score'))} <b class="num">${p.opportunity_score}</b></span><span>${esc(t('breakout.view'))} ${ic('arrow-right')}</span></span>
    </a>`).join('')}</div>
  </section>`;
}

export function homeBreakoutPicksHtml(data) {
  const picks = [...(data.products || [])].sort((a, b) => b.opportunity_score - a.opportunity_score).slice(0, 4);
  if (!picks.length) return '';
  return `<section class="panel side-panel side-bo" aria-labelledby="side-bo-title">
    <div class="side-head"><div><span class="eyebrow">${esc(t('home.side.breakout_eyebrow'))}</span><h2 id="side-bo-title">${esc(t('home.side.breakout_title'))}</h2></div><a class="text-link" href="/breakout">${esc(t('home.side.more'))} ${ic('arrow-right')}</a></div>
    <div class="side-bo-list">${picks.map((p) => `<a class="side-bo-row" href="/breakout/${esc(p.slug)}">
      <span class="side-bo-rank num">${String(p.rank).padStart(2, '0')}</span>
      <span class="side-bo-main"><strong>${esc(pick(p, 'name'))}</strong><small>${esc(pick(p, 'category'))} · ${esc(seasonLabel(p.season))}</small><span class="side-bo-profit"><span>${esc(t('home.side.profit_short'))} <b class="num">${money(p.net_profit_usd)}</b></span><span>${esc(t('home.side.monthly_short'))} <b class="num">${money0(p.monthly_profit_est)}</b></span></span></span>
      <span class="side-bo-metric"><b class="num up">${isListing(p) ? `#${p.list_rank}` : pct(p.demand_change_pct)}</b><small>${esc(isListing(p) ? listName(p) : t('home.side.demand'))}</small></span>
    </a>`).join('')}</div>
    <p class="panel-note">${esc(t('home.side.breakout_note'))}</p>
  </section>`;
}

export function homeSearchSurgeHtml(data) {
  const list = [...(data.products || [])].sort((a, b) => b.search_trend_pct - a.search_trend_pct || a.rank - b.rank).slice(0, 6);
  if (!list.length) return '';
  const max = Math.max(...list.map((p) => p.search_trend_pct), 1);
  return `<section class="panel side-panel side-surge" aria-labelledby="side-surge-title">
    <div class="side-head"><div><span class="eyebrow">${esc(t('home.side.surge_eyebrow'))}</span><h2 id="side-surge-title">${esc(t('home.side.surge_title'))}</h2></div><a class="text-link" href="/breakout?sort=search">${esc(t('home.side.more'))} ${ic('arrow-right')}</a></div>
    <div class="side-surge-list">${list.map((p, i) => `<a class="side-surge-row" href="/breakout/${esc(p.slug)}">
      <span class="side-surge-no num">${String(i + 1).padStart(2, '0')}</span>
      <span class="side-surge-main"><strong>${esc(pick(p, 'name'))}</strong><small>${esc(pick(p, 'category'))} · ${esc(seasonLabel(p.season))}</small><span class="side-surge-bar"><i style="width:${Math.max(6, Math.round((p.search_trend_pct / max) * 100))}%"></i></span></span>
      <span class="side-surge-pct num">+${p.search_trend_pct}%<small>${esc(t('home.side.search_trend'))}</small></span>
    </a>`).join('')}</div>
    <p class="panel-note">${esc(t('home.side.surge_note'))}</p>
  </section>`;
}

const amazonUrl = (p) => p.amazon_url || `https://www.amazon.com/s?k=${encodeURIComponent((p.keywords || []).join(' '))}`;
const thumbHtml = (p, cls = 'bo-thumb') => (p.image
  ? `<img class="${cls}" src="${esc(p.image)}" width="64" height="51" alt="${esc(pick(p, 'name'))}${esc(t('breakout.image_note'))}" loading="lazy" decoding="async">`
  : `<span class="${cls} bo-thumb-fallback">${ic('box')}</span>`);

export async function renderBreakout(root, params) {
  const data = await api('/api/v1/breakouts.json');
  const products = data.products || [];
  const threshold = Number(data.threshold || 70);
  const cats = [...new Set(products.map((p) => p.category))];
  const state = {
    season: params.get('season') || 'all',
    cat: params.get('cat') || '',
    sort: params.get('sort') || 'opportunity',
  };
  if (state.sort === 'demand') state.sort = 'signal';
  if (!['all', 'seasonal', 'year_round'].includes(state.season)) state.season = 'all';
  if (!cats.includes(state.cat)) state.cat = '';
  if (!['opportunity', 'signal', 'search', 'profit', 'margin', 'monthly'].includes(state.sort)) state.sort = 'opportunity';
  const avgMargin = products.length ? products.reduce((n, p) => n + p.net_margin_pct, 0) / products.length : 0;
  const seasonalN = products.filter((p) => p.season === 'seasonal').length;

  root.innerHTML = `<div class="page breakout-page">
    <header class="page-head"><div><p class="eyebrow">${esc(t('breakout.eyebrow'))}</p><h1>${esc(t('breakout.title'))}</h1><p class="lede">${esc(t('breakout.lede'))}</p></div><div class="page-head-mark" aria-hidden="true">${ic('trend')}<span>${esc(t('breakout.market'))}<br>${esc(t('breakout.updated', { date: data.updated_at }))}</span></div></header>
    <div class="bo-stats">
      <div class="panel"><span>${esc(t('breakout.stats.products'))}</span><strong class="num">${products.length}</strong><small>${esc(t('breakout.stats.products_sub'))}</small></div>
      <div class="panel"><span>${esc(t('breakout.stats.seasonal'))}</span><strong class="num">${seasonalN}</strong><small>${esc(t('breakout.stats.seasonal_sub'))}</small></div>
      <div class="panel"><span>${esc(t('breakout.stats.year_round'))}</span><strong class="num">${products.length - seasonalN}</strong><small>${esc(t('breakout.stats.year_round_sub'))}</small></div>
      <div class="panel"><span>${esc(t('breakout.stats.avg_margin'))}</span><strong class="num">${avgMargin.toFixed(1)}%</strong><small>${esc(t('breakout.stats.avg_margin_sub'))}</small></div>
    </div>
    <section class="panel bo-notice"><div class="bo-notice-ic">${ic('info')}</div><div><p class="bo-notice-top"><span class="bo-badge">${esc(t('breakout.badge.mixed'))}</span><span class="bo-updated">${esc(t('breakout.updated', { date: data.updated_at }))}</span></p><p>${esc(pick(data, 'data_note'))}</p></div></section>
    <section class="panel bo-controls" aria-label="${esc(t('breakout.filter.category'))}">
      <div class="range-tabs bo-tabs" role="tablist">${['all', 'seasonal', 'year_round'].map((k) => `<button type="button" class="range-tab ${state.season === k ? 'is-active' : ''}" data-bo-season="${k}" role="tab" aria-selected="${state.season === k}">${esc(t(`breakout.tab.${k}`))} <small>${k === 'all' ? products.length : products.filter((p) => p.season === k).length}</small></button>`).join('')}</div>
      <div class="filter-row bo-filters">
        <label class="select-field"><span>${esc(t('breakout.filter.category'))}</span><select id="bo-cat"><option value="">${esc(t('breakout.filter.category'))}</option>${cats.map((c) => `<option value="${esc(c)}" ${c === state.cat ? 'selected' : ''}>${esc(pick(products.find((p) => p.category === c), 'category'))}</option>`).join('')}</select></label>
        <label class="select-field"><span>${esc(t('breakout.sort'))}</span><select id="bo-sort">${['opportunity', 'signal', 'search', 'profit', 'margin', 'monthly'].map((k) => `<option value="${k}" ${state.sort === k ? 'selected' : ''}>${esc(t(`breakout.sort.${k}`))}</option>`).join('')}</select></label>
        <span class="result-count" id="bo-count" aria-live="polite"></span>
      </div>
    </section>
    <div class="bo-board panel">
      <div class="bo-cut-legend"><span class="bo-cut-pill">${esc(t('breakout.cut.label'))} ${threshold}</span><span>${esc(t('breakout.cut.note', { n: threshold }))}</span><b class="bo-cut-stats" id="bo-cut-stats"></b></div>
      <div class="bo-table-wrap">
        <table class="bo-table">
          <thead><tr><th>${esc(t('breakout.col.rank'))}</th><th>${esc(t('breakout.col.product'))}</th><th>${esc(t('breakout.col.signal'))}</th><th>${esc(t('breakout.col.profit'))}</th><th>${esc(t('breakout.col.monthly'))}</th><th>${esc(t('breakout.col.score'))}</th><th>${esc(t('breakout.col.amazon'))}</th></tr></thead>
          <tbody id="bo-tbody"></tbody>
        </table>
      </div>
      <div id="bo-list" class="bo-cards"></div>
    </div>
    <section class="bo-method-grid">
      <section class="panel bo-method"><span class="eyebrow">Method</span><h2>${esc(t('breakout.method'))}</h2>
        <ul class="bo-formula-list"><li>${esc(t('breakout.method.demand'))}</li><li>${esc(t('breakout.method.score'))}</li><li>${esc(t('breakout.method.profit'))}</li></ul>
        <p class="panel-note">${esc(t('breakout.detail.assumption_text'))}</p>
      </section>
      <section class="panel bo-update"><span class="eyebrow">Update &amp; sources</span><h2>${esc(t('breakout.update.title'))}</h2>
        <dl class="bo-update-list">
          <div><dt>${esc(t('breakout.update.channels'))}</dt><dd>${esc(t('breakout.update.channels_text'))}</dd></div>
          <div><dt>${esc(t('breakout.update.cadence'))}</dt><dd>${esc(t('breakout.update.cadence_text'))}</dd></div>
          <div><dt>${esc(t('breakout.update.pipeline'))}</dt><dd>${esc(t('breakout.update.pipeline_text'))}</dd></div>
        </dl>
        <p class="bo-source-links">${esc(t('breakout.detail.sources'))}: ${(data.sources || []).map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)} ${ic('external')}</a>`).join(' ')}</p>
      </section>
    </section>
  </div>`;

  const listEl = root.querySelector('#bo-list');
  const tbody = root.querySelector('#bo-tbody');
  const countEl = root.querySelector('#bo-count');
  const cutStatsEl = root.querySelector('#bo-cut-stats');
  const sorters = {
    opportunity: (a, b) => b.opportunity_score - a.opportunity_score,
    signal: (a, b) => signalValue(b) - signalValue(a),
    search: (a, b) => b.search_trend_pct - a.search_trend_pct,
    profit: (a, b) => b.net_profit_usd - a.net_profit_usd,
    margin: (a, b) => b.net_margin_pct - a.net_margin_pct,
    monthly: (a, b) => b.monthly_profit_est - a.monthly_profit_est,
  };
  const writeURL = () => {
    const q = new URLSearchParams();
    if (state.season !== 'all') q.set('season', state.season);
    if (state.cat) q.set('cat', state.cat);
    if (state.sort !== 'opportunity') q.set('sort', state.sort);
    const qs = q.toString();
    history.replaceState(null, '', `/breakout${qs ? `?${qs}` : ''}`);
  };
  const maxSignal = Math.max(...products.map(signalValue), 1);
  const tagsHtml = (p) => `<span class="bo-tags"><span class="bo-season-tag is-${esc(p.season)}">${esc(seasonLabel(p.season))}</span><span class="bo-cat">${esc(pick(p, 'category'))}</span></span>`;
  const cutRow = `<tr class="bo-cut-row"><td colspan="7"><span class="bo-cut-line"></span><b>${esc(t('breakout.cut.label'))} ${threshold}</b><span class="bo-cut-above">${esc(t('breakout.cut.above', { n: threshold }))}</span><span class="bo-cut-below">${esc(t('breakout.cut.below', { n: threshold }))}</span><span class="bo-cut-line"></span></td></tr>`;
  const tableRow = (p) => {
    const url = `/breakout/${esc(p.slug)}`;
    const below = p.opportunity_score < threshold;
    return `<tr class="bo-tr ${p.rank <= 3 ? 'is-top' : ''} ${below ? 'is-below' : ''}">
      <td><span class="bo-rank"><b class="num">${String(p.rank).padStart(2, '0')}</b><small>${p.rank <= 3 ? 'TOP' : ''}</small></span></td>
      <td><a class="bo-prod-link" href="${url}">${thumbHtml(p)}<span class="bo-prod-info">${tagsHtml(p)}<strong>${esc(pick(p, 'name'))}</strong><small>${esc(subLine(p))}</small></span></a></td>
      <td><div class="bo-cell-metric"><b class="num ${isListing(p) ? '' : 'up'}">${esc(signalText(p))}</b><span class="bo-bar"><i style="width:${Math.round((signalValue(p) / maxSignal) * 100)}%"></i></span></div></td>
      <td><div class="bo-cell-metric"><b class="num">${money(p.net_profit_usd)}</b><small>${esc(t('breakout.detail.margin'))} ${p.net_margin_pct.toFixed(1)}%</small></div></td>
      <td><div class="bo-cell-metric"><b class="num">${money0(p.monthly_profit_est)}</b><small>${Number(p.monthly_units_est).toLocaleString('en-US')} ${esc(t('breakout.detail.units'))}</small></div></td>
      <td><div class="bo-cell-score"><b class="num">${p.opportunity_score}</b><span class="bo-score-bar"><i style="width:${scoreWidth(p.opportunity_score)}%"></i><em class="bo-cut-mark" style="left:${threshold}%"></em></span></div></td>
      <td><a class="bo-amz" href="${esc(amazonUrl(p))}" target="_blank" rel="noopener nofollow">${esc(t('breakout.amazon_short'))} ${ic('external')}</a></td>
    </tr>`;
  };
  const cardRow = (p) => {
    const url = `/breakout/${esc(p.slug)}`;
    const below = p.opportunity_score < threshold;
    return `<article class="bo-card ${p.rank <= 3 ? 'is-top' : ''} ${below ? 'is-below' : ''}">
      <div class="bo-card-head"><span class="bo-rank"><b class="num">${String(p.rank).padStart(2, '0')}</b><small>${p.rank <= 3 ? 'TOP' : ''}</small></span><a class="bo-prod-link" href="${url}">${thumbHtml(p)}<span class="bo-prod-info">${tagsHtml(p)}<strong>${esc(pick(p, 'name'))}</strong><small>${esc(subLine(p))}</small></span></a></div>
      <div class="bo-card-metrics">
        <span><small>${esc(t('breakout.col.signal'))}</small><b class="num ${isListing(p) ? '' : 'up'}">${esc(signalText(p))}</b><span class="bo-bar"><i style="width:${Math.round((signalValue(p) / maxSignal) * 100)}%"></i></span></span>
        <span><small>${esc(t('breakout.col.profit'))}</small><b class="num">${money(p.net_profit_usd)}</b><small>${esc(t('breakout.detail.margin'))} ${p.net_margin_pct.toFixed(1)}%</small></span>
        <span><small>${esc(t('breakout.col.monthly'))}</small><b class="num">${money0(p.monthly_profit_est)}</b><small>${Number(p.monthly_units_est).toLocaleString('en-US')} ${esc(t('breakout.detail.units'))}</small></span>
        <span><small>${esc(t('breakout.col.score'))}</small><b class="num">${p.opportunity_score}</b><span class="bo-score-bar"><i style="width:${scoreWidth(p.opportunity_score)}%"></i><em class="bo-cut-mark" style="left:${threshold}%"></em></span></span>
      </div>
      <div class="bo-card-foot"><a class="text-link" href="${url}">${esc(t('breakout.view'))} ${ic('arrow-right')}</a><a class="bo-amz" href="${esc(amazonUrl(p))}" target="_blank" rel="noopener nofollow">${esc(t('breakout.amazon_short'))} ${ic('external')}</a></div>
    </article>`;
  };
  const cutCard = `<div class="bo-cut-card"><b>${esc(t('breakout.cut.label'))} ${threshold}</b><span>${esc(t('breakout.cut.above', { n: threshold }))}</span><small>${esc(t('breakout.cut.below', { n: threshold }))}</small></div>`;
  const draw = () => {
    const list = products.filter((p) => (state.season === 'all' || p.season === state.season) && (!state.cat || p.category === state.cat))
      .sort((a, b) => sorters[state.sort](a, b) || a.rank - b.rank);
    countEl.textContent = t('breakout.count', { n: list.length });
    const above = list.filter((p) => p.opportunity_score >= threshold).length;
    if (cutStatsEl) cutStatsEl.textContent = t('breakout.cut.stats', { a: above, b: list.length - above });
    const empty = `<div class="empty-state bo-empty">${ic('trend')}<h3>${esc(t('breakout.empty'))}</h3><p>${esc(t('breakout.empty_hint'))}</p></div>`;
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="7">${empty}</td></tr>`;
      listEl.innerHTML = empty;
      return;
    }
    let rows = list.map(tableRow).join('');
    let cards = list.map(cardRow).join('');
    if (state.sort === 'opportunity') {
      const idx = list.findIndex((p) => p.opportunity_score < threshold);
      if (idx > 0 && idx < list.length) {
        rows = list.slice(0, idx).map(tableRow).join('') + cutRow + list.slice(idx).map(tableRow).join('');
        cards = list.slice(0, idx).map(cardRow).join('') + cutCard + list.slice(idx).map(cardRow).join('');
      }
    }
    tbody.innerHTML = rows;
    listEl.innerHTML = cards;
  };
  root.querySelectorAll('[data-bo-season]').forEach((btn) => btn.addEventListener('click', () => {
    state.season = btn.dataset.boSeason;
    root.querySelectorAll('[data-bo-season]').forEach((b) => { b.classList.toggle('is-active', b === btn); b.setAttribute('aria-selected', String(b === btn)); });
    writeURL(); draw();
  }));
  root.querySelector('#bo-cat').addEventListener('change', (e) => { state.cat = e.target.value; writeURL(); draw(); });
  root.querySelector('#bo-sort').addEventListener('change', (e) => { state.sort = e.target.value; writeURL(); draw(); });
  draw();
}

export async function renderBreakoutDetail(root, slug) {
  const data = await api('/api/v1/breakouts.json');
  const products = data.products || [];
  const threshold = Number(data.threshold || 70);
  const p = products.find((x) => x.slug === slug);
  if (!p) {
    root.innerHTML = `<div class="page breakout-page"><div class="empty-state panel">${ic('trend')}<h3>${esc(t('breakout.detail.none'))}</h3><div class="empty-actions"><a class="btn btn-gold" href="/breakout">${esc(t('breakout.detail.back'))}</a></div></div></div>`;
    return;
  }
  const parts = scoreParts(p);
  const costs = [
    { label: t('breakout.detail.referral'), value: p.price_usd * p.referral_rate },
    { label: t('breakout.detail.fba'), value: p.fba_fee_usd },
    { label: t('breakout.detail.cogs'), value: p.cogs_usd },
    { label: t('breakout.detail.freight'), value: p.freight_usd },
    { label: t('breakout.detail.ad'), value: p.ad_cost_usd },
    { label: t('breakout.detail.return_loss'), value: p.return_loss_usd },
  ];
  const signals = [
    { key: 'rank', label: t('breakout.detail.rank_gain'), value: p.rank_gain_pct, weight: data.weights.rank_gain },
    { key: 'search', label: t('breakout.detail.search'), value: p.search_trend_pct, weight: data.weights.search_trend },
    { key: 'social', label: t('breakout.detail.social'), value: p.social_mentions_pct, weight: data.weights.social_mentions },
  ];
  const maxSignal = Math.max(...signals.map((s) => s.value), 1);
  const others = products.filter((x) => x.slug !== slug).slice(0, 4);
  const listing = isListing(p);
  const signalsHtml = listing ? `<div class="bo-signal-grid">
      <div class="bo-signal"><span>${esc(t('breakout.detail.list_rank'))}</span><b class="num">#${p.list_rank}</b><small>${esc(listName(p))} · 2027-01-01</small><span class="bo-bar"><i style="width:${Math.max(6, Math.round((signalValue(p) / 100) * 100))}%"></i></span></div>
      <div class="bo-signal"><span>${esc(t('breakout.detail.price'))}</span><b class="num">${money(p.price_usd)}</b><small>${esc(data.updated_at)}</small></div>
      <div class="bo-signal"><span>${esc(t('breakout.detail.rating'))}</span><b class="num">${Number(p.rating).toFixed(1)}★</b><small>${Number(p.reviews_count).toLocaleString('en-US')} ${esc(t('breakout.reviews_unit'))}</small></div>
      <div class="bo-signal"><span>${esc(t('breakout.cut.label'))}</span><b class="num">${p.opportunity_score} / 100</b><small>${esc(t('breakout.cut.label'))} ${threshold}</small><span class="bo-bar"><i style="width:${scoreWidth(p.opportunity_score)}%"></i></span></div>
    </div>` : `<div class="bo-signal-grid">${signals.map((s) => `<div class="bo-signal"><span>${esc(s.label)}</span><b class="num up">${pct(s.value, 0)}</b><small>${esc(t('breakout.detail.weight', { n: Math.round(s.weight * 100) }))}</small><span class="bo-bar"><i style="width:${Math.round((s.value / maxSignal) * 100)}%"></i></span></div>`).join('')}</div>
    <div class="bo-trend-wrap"><div class="bo-trend-head"><span>${esc(t('breakout.detail.trend_title'))}</span><small>${esc(t('breakout.detail.trend_note'))}</small></div>${sparkline(p.trend)}</div>`;
  const firstMetric = listing
    ? `<div><span>${esc(t('breakout.detail.list_rank'))}</span><strong class="num up">#${p.list_rank}</strong><small>${esc(listName(p))}</small></div>`
    : `<div><span>${esc(t('breakout.detail.demand'))}</span><strong class="num up">${pct(p.demand_change_pct)}</strong><small>${esc(t('breakout.col.demand'))}</small></div>`;
  const sub = listing ? `${listName(p)} #${p.list_rank} · ${pick(p, 'category')} · ${money(p.price_usd)} · ${Number(p.rating).toFixed(1)}★ (${Number(p.reviews_count).toLocaleString('en-US')} ${t('breakout.reviews_unit')})` : `${pick(p, 'season_note')} · ${pick(p, 'category')}`;
  const fullName = listing ? (p.title_full || pick(p, 'name')).replace(/^[a-z]/, (c) => c.toUpperCase()) : pick(p, 'name');

  root.innerHTML = `<div class="page breakout-page breakout-detail-page">
    <nav class="breadcrumb" aria-label="breadcrumb"><a href="/breakout">${esc(t('breakout.title'))}</a><span>/</span><span>${esc(pick(p, 'name'))}</span></nav>
    <header class="bo-detail-hero">
      <div class="bo-detail-copy">
        <div class="bo-detail-top"><span class="bo-rank-badge is-lg">#${p.rank}</span><span class="bo-season-tag is-${esc(p.season)}">${esc(seasonLabel(p.season))}</span><span class="bo-cat">${esc(pick(p, 'category'))}</span><span class="bo-updated">${esc(t('breakout.detail.updated'))} ${esc(data.updated_at)}</span></div>
        <h1>${esc(fullName)}</h1>
        <p class="bo-detail-sub">${esc(sub)}</p>
        <div class="bo-detail-metrics">
          ${firstMetric}
          <div><span>${esc(t('breakout.detail.net'))}</span><strong class="num">${money(p.net_profit_usd)}</strong><small>${esc(t('breakout.detail.margin'))} ${p.net_margin_pct.toFixed(1)}%</small></div>
          <div><span>${esc(t('breakout.detail.monthly'))}</span><strong class="num">${money0(p.monthly_profit_est)}</strong><small>${Number(p.monthly_units_est).toLocaleString('en-US')} ${esc(t('breakout.detail.units'))}/${esc(t('breakout.detail.month'))}</small></div>
          <div><span>${esc(t('common.score'))}</span><strong class="num">${p.opportunity_score}<small>/100</small></strong><small>${esc(t('breakout.cut.label'))} ${threshold}</small></div>
        </div>
      </div>
      <a class="bo-detail-media" href="${esc(amazonUrl(p))}" target="_blank" rel="noopener nofollow">${thumbHtml(p, 'bo-detail-img')}<span>${esc(t(listing ? 'breakout.detail.listing_image_caption' : 'breakout.detail.image_caption'))} ${ic('external')}</span></a>
    </header>

    <div class="bo-detail-grid">
      <div class="bo-detail-main">
        <section class="panel bo-block"><div class="section-head"><div><span class="eyebrow">Demand signals</span><h2>${esc(t('breakout.detail.signals'))}</h2></div><span class="section-hint">${esc(listing ? t('breakout.detail.listing_note_short') : t('breakout.detail.demand_weighted'))}</span></div>
          ${signalsHtml}
          ${listing ? `<p class="panel-note">${esc(t('breakout.detail.listing_note'))}</p>` : ''}
        </section>

        <section class="panel bo-block"><div class="section-head"><div><span class="eyebrow">Unit economics</span><h2>${esc(t('breakout.detail.profit'))}</h2></div><span class="section-hint">${esc(t('breakout.detail.per_unit'))}</span></div>
          <div class="bo-profit">
            <div class="bo-profit-row bo-profit-head"><span>${esc(t('breakout.detail.item'))}</span><span>${esc(t('breakout.detail.amount'))}</span><span>${esc(t('breakout.detail.share_of_price'))}</span></div>
            <div class="bo-profit-row is-price"><span>${esc(t('breakout.detail.price'))}</span><b class="num">${money(p.price_usd)}</b><small>100%</small></div>
            ${costs.map((c) => `<div class="bo-profit-row is-cost"><span>− ${esc(c.label)}</span><b class="num">−${money(c.value)}</b><small>${((c.value / p.price_usd) * 100).toFixed(1)}%</small></div>`).join('')}
            <div class="bo-profit-row is-net"><span>${esc(t('breakout.detail.net'))}</span><b class="num">${money(p.net_profit_usd)}</b><small>${p.net_margin_pct.toFixed(1)}%</small></div>
          </div>
          <p class="panel-note">${esc(listing ? t('breakout.detail.listing_note') : t('breakout.detail.assumption_text'))}</p>
        </section>

        <section class="bo-story-grid">
          <article class="panel bo-story"><span class="eyebrow">Why now</span><h2>${esc(t('breakout.detail.why'))}</h2><p>${esc(pick(p, 'why'))}</p></article>
          <article class="panel bo-story is-risk"><span class="eyebrow">Risk</span><h2>${esc(t('breakout.detail.risk'))}</h2><p>${esc(pick(p, 'risk'))}</p></article>
          <article class="panel bo-story is-fit"><span class="eyebrow">Fit</span><h2>${esc(t('breakout.detail.fit'))}</h2><p>${esc(pick(p, 'fit'))}</p></article>
        </section>

        <section class="panel bo-block bo-keywords"><span class="eyebrow">Keywords</span><h2>${esc(t('breakout.detail.keywords'))}</h2><div class="tag-row">${(p.keywords || []).map((k) => `<span class="tag">${esc(k)}</span>`).join('')}</div></section>
      </div>

      <aside class="bo-detail-side">
        <section class="panel bo-block"><div class="side-head"><div><span class="eyebrow">Score</span><h2>${esc(t('breakout.detail.score_breakdown'))}</h2></div><b class="num side-total">${p.opportunity_score}</b></div>
          <div class="bo-score-parts">${parts.map((s) => `<div class="bo-score-part"><div><span>${esc(s.label)}</span><b class="num">${s.value.toFixed(1)}<small>/${s.max}</small></b></div><span class="bo-score-bar"><i style="width:${scoreWidth((s.value / s.max) * 100)}%"></i></span></div>`).join('')}</div>
          <p class="panel-note">${esc(t('breakout.method.score'))}</p>
        </section>
        <section class="panel bo-block bo-facts"><dl class="source-facts">
          <div><dt>${esc(t('breakout.detail.competition'))}</dt><dd>${esc(levelLabel(p.competition))} <small class="num">${listing ? `${Number(p.reviews_count).toLocaleString('en-US')} ${esc(t('breakout.reviews_unit'))}` : `${p.competition_score}/15`}</small></dd></div>
          <div><dt>${esc(t('breakout.detail.confidence'))}</dt><dd>${esc(levelLabel(p.confidence))}</dd></div>
          <div><dt>${esc(t('breakout.detail.season'))}</dt><dd>${esc(seasonLabel(p.season))} · ${esc(pick(p, 'season_note'))}</dd></div>
          <div><dt>${esc(t('breakout.detail.updated'))}</dt><dd>${esc(data.updated_at)}</dd></div>
        </dl><p class="panel-note">${esc(t('breakout.detail.source_note'))}</p></section>
        <section class="panel bo-block"><span class="eyebrow">Sources</span><h2>${esc(t('breakout.detail.sources'))}</h2><div class="pb-sources">${(data.sources || []).map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener"><b>${esc(s.name)}</b><small>${esc(t('breakout.detail.source_type'))} ${ic('external')}</small></a>`).join('')}</div></section>
        <section class="panel bo-block"><div class="side-head"><div><span class="eyebrow">More</span><h2>${esc(t('breakout.detail.next'))}</h2></div></div><div class="related-list">${others.map((o) => `<a href="/breakout/${esc(o.slug)}"><b>${esc(pick(o, 'name'))}</b><small>#${o.rank} · ${esc(signalText(o))} · ${esc(t('common.score'))} ${o.opportunity_score}</small></a>`).join('')}</div><a class="text-link bo-back-link" href="/breakout">${ic('arrow-right')} ${esc(t('breakout.detail.back'))}</a></section>
      </aside>
    </div>
  </div>`;
}
