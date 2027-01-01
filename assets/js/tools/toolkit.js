import {
  calcProfit, calcInventory, checkListing, CURRENCIES,
  formatMoney, formatPercent, round2,
} from './formulas.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (name, cls = '') => `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
const readNum = (el) => (el && el.value.trim() !== '' ? Number(el.value) : NaN);
const fmtInt = (n) => Math.round(n).toLocaleString('en-US');
const fmtQty = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });

function localISO() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function toolTabs(active) {
  const tabs = [
    ['profit', '01', '利润与保本 ACOS', '从售价推到净利'],
    ['inventory', '02', '库存补货', '补货点、下单日与断货日'],
    ['listing', '03', 'Listing 合规体检', '75 / 125 字段级初筛'],
  ];
  return `<nav class="tool-tabs" aria-label="卖家工具箱">
    ${tabs.map(([key, no, label, sub]) => `<a class="tool-tab ${key === active ? 'is-active' : ''}" href="/toolkit/${key}" ${key === active ? 'aria-current="page"' : ''}>
      <span class="tool-tab-no">${no}</span><span><b>${label}</b><small>${sub}</small></span></a>`).join('')}
  </nav>`;
}

function toolHead(active, title, desc) {
  return `<header class="page-head tool-head">
    <div><p class="eyebrow">卖家工具箱 · ${active === 'profit' ? '01' : active === 'inventory' ? '02' : '03'}</p>
    <h1>${title}</h1><p class="lede">${desc}</p></div>
    <div class="page-head-mark" aria-hidden="true">${ic('calculator')}<span>本地计算<br>数据不上传</span></div>
  </header>${toolTabs(active)}`;
}

function formulaPanel(html) {
  return `<details class="formula-panel"><summary>${ic('book')}公式与边界说明</summary><div class="formula-body">${html}</div></details>`;
}

/* ============================== 01 利润 ============================== */
const PROFIT_DEFAULT = {
  currency: 'USD', price: '29.99', cogs: '8', freight: '1.2', fulfillment: '4.5',
  referralRate: '15', otherUnitCost: '0.3', returnRate: '5', returnLossRate: '50',
  adCostPerUnit: '3', targetMargin: '10',
};

function profitField(name, label, value, unit = '', hint = '', step = 'any') {
  return `<label class="field"><span class="field-label">${label}${hint ? `<small>${hint}</small>` : ''}</span>
    <span class="input-wrap">${unit ? `<span class="field-unit" data-currency>${unit}</span>` : ''}
    <input type="number" inputmode="decimal" step="${step}" name="${name}" value="${esc(value)}" autocomplete="off">
    ${name.endsWith('Rate') || name === 'targetMargin' ? '<span class="field-suffix">%</span>' : ''}</span></label>`;
}

function profitResult(r) {
  const sign = r.netProfit > 0 ? 'pos' : r.netProfit < 0 ? 'neg' : '';
  const badge = r.netProfit < 0 ? '净利为负' : '净利为正';
  const acos = r.breakEvenAcos === null ? '<b class="neg">不可达</b>' : `<b>${formatPercent(r.breakEvenAcos)}</b>`;
  const roas = r.breakEvenRoas === null ? '<b>—</b>' : `<b>${round2(r.breakEvenRoas).toFixed(2)}</b>`;
  let note = '当前参数下净利为正。保本 ACOS 与保本 ROAS 只说明广告前毛利能承受多少广告费，不代表账户整体盈利。';
  if (r.preAdProfit <= 0) note = '广告前毛利 ≤0，保本 ACOS 不可达。先修正售价或成本结构，再谈广告投放。';
  else if (r.netProfit < 0) note = '单件广告费已高于广告前毛利，当前净利为负。可下调广告、优化转化或重新定价。';
  return `<div class="result-card panel">
    <div class="result-head"><span class="eyebrow">计算结果</span><span class="result-badge ${sign === 'neg' ? 'danger' : 'ok'}">${badge}</span></div>
    <div class="result-hero"><span>净利 / 件</span><strong class="num ${sign}">${formatMoney(r.netProfit, r.currency)}</strong>
      <p>净利率 <b class="num ${sign}">${formatPercent(r.netMargin)}</b> · 单件广告费 ${formatMoney(r.adCostPerUnit, r.currency)}</p></div>
    <div class="result-grid">
      <div><span>广告前毛利 / 件</span><b>${formatMoney(r.preAdProfit, r.currency)}</b><small>售价 − 非广告成本</small></div>
      <div><span>保本 ACOS</span>${acos}<small>广告前毛利 ÷ 售价</small></div>
      <div><span>保本 ROAS</span>${roas}<small>1 ÷ 保本 ACOS</small></div>
      <div><span>建议售价</span><b>${formatMoney(r.suggestedPrice, r.currency)}</b><small>达到目标净利率的定价</small></div>
      <div><span>退货损失 / 件</span><b>${formatMoney(r.returnLoss, r.currency)}</b><small>售价 × 退货率 × 退货损失率</small></div>
      <div><span>非广告成本 / 件</span><b>${formatMoney(r.nonAdCost, r.currency)}</b><small>采购 + 头程 + 履约 + 佣金 + 其他 + 退货</small></div>
    </div>
    <p class="result-note">${note}</p>
    <p class="result-foot">中间计算不舍入，仅展示保留 2 位；币种仅作展示，不做汇率换算。</p>
  </div>`;
}

function profitError(message) {
  return `<div class="result-card panel result-error" role="alert"><div class="result-head"><span class="eyebrow">计算结果</span><span class="result-badge danger">输入有误</span></div>
    <p class="error-msg">${esc(message)}</p><p class="result-note">请检查售价、成本与比例。比例字段按百分比填写（如 15 表示 15%），取值须在 0–100 之间。</p></div>`;
}

export function renderProfit(root, meta) {
  const d = PROFIT_DEFAULT;
  root.innerHTML = `<div class="page toolkit-page">${toolHead('profit', '利润与保本 ACOS', '把售价、佣金、退货与广告费拆到单件，先算清单件净利，再决定广告能出多少价。')}
    <div class="tool-layout">
      <section class="panel tool-form-panel">
        <div class="panel-head"><div><span class="eyebrow">Inputs</span><h2>输入参数</h2></div>
          <div class="tool-form-actions"><button type="button" class="btn btn-sm" id="profit-example">填入示例</button><button type="button" class="btn btn-sm btn-ghost" id="profit-reset">重置</button></div></div>
        <form id="profit-form" class="tool-form" novalidate>
          <label class="field"><span class="field-label">展示币种<small>仅展示，不换算</small></span><span class="input-wrap"><select name="currency">${CURRENCIES.map((c) => `<option value="${c}" ${c === d.currency ? 'selected' : ''}>${c}</option>`).join('')}</select></span></label>
          ${profitField('price', '售价', d.price, d.currency)}
          ${profitField('cogs', '采购成本', d.cogs, d.currency)}
          ${profitField('freight', '头程运费', d.freight, d.currency)}
          ${profitField('fulfillment', '履约费', d.fulfillment, d.currency)}
          ${profitField('referralRate', '佣金比例', d.referralRate)}
          ${profitField('otherUnitCost', '其他单件成本', d.otherUnitCost, d.currency)}
          ${profitField('returnRate', '退货率', d.returnRate)}
          ${profitField('returnLossRate', '退货损失率', d.returnLossRate, '', '退货一次损失多少')}
          ${profitField('adCostPerUnit', '单件广告费', d.adCostPerUnit, d.currency)}
          ${profitField('targetMargin', '目标净利率', d.targetMargin)}
        </form>
      </section>
      <div id="profit-result" class="tool-result" aria-live="polite"></div>
    </div>
    ${formulaPanel(`<p><code>returnLoss = price × returnRate × returnLossRate</code></p>
      <p><code>nonAdCost = cogs + freight + fulfillment + price × referralRate + otherUnitCost + returnLoss</code></p>
      <p><code>preAdProfit = price − nonAdCost</code>；<code>netProfit = preAdProfit − adCostPerUnit</code>；<code>netMargin = netProfit ÷ price</code></p>
      <p><code>breakEvenAcos = preAdProfit ÷ price</code>（广告前毛利 ≤0 时为“不可达”）；<code>breakEvenRoas = 1 ÷ breakEvenAcos</code></p>
      <p><code>suggestedPrice = (cogs + freight + fulfillment + otherUnitCost + adCostPerUnit) ÷ (1 − referralRate − targetMargin − returnRate × returnLossRate)</code></p>
      <p class="formula-warn">当佣金比例 + 目标净利率 + 退货损失摊销 ≥ 100%（分母 ≤0）时报错；售价 ≤0、成本为负或比例超出 0–100% 时报错。目标净利率填 0 时，建议售价为保本售价。</p>`)}
  </div>`;

  const form = root.querySelector('#profit-form');
  const result = root.querySelector('#profit-result');
  const update = () => {
    const f = form.elements;
    const currency = f.currency.value;
    form.querySelectorAll('[data-currency]').forEach((el) => { el.textContent = currency; });
    const nums = ['price', 'cogs', 'freight', 'fulfillment', 'referralRate', 'otherUnitCost', 'returnRate', 'returnLossRate', 'adCostPerUnit', 'targetMargin'];
    if (nums.every((n) => f[n].value.trim() === '')) {
      result.innerHTML = `<div class="result-card panel result-empty"><span class="eyebrow">等待输入</span><h2>填写左侧参数后自动计算</h2><p>不知道从哪开始？点“填入示例”，会载入一组售价 29.99 的基准数据。</p></div>`;
      return;
    }
    try {
      const r = calcProfit({
        price: readNum(f.price), cogs: readNum(f.cogs), freight: readNum(f.freight),
        fulfillment: readNum(f.fulfillment), referralRate: readNum(f.referralRate) / 100,
        otherUnitCost: f.otherUnitCost.value.trim() === '' ? 0 : readNum(f.otherUnitCost),
        returnRate: readNum(f.returnRate) / 100, returnLossRate: readNum(f.returnLossRate) / 100,
        adCostPerUnit: f.adCostPerUnit.value.trim() === '' ? 0 : readNum(f.adCostPerUnit),
        targetMargin: readNum(f.targetMargin) / 100, currency,
      });
      result.innerHTML = profitResult(r);
    } catch (e) { result.innerHTML = profitError(e.message); }
  };
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  form.addEventListener('submit', (e) => e.preventDefault());
  root.querySelector('#profit-example').addEventListener('click', () => {
    Object.entries(d).forEach(([k, v]) => { if (form.elements[k]) form.elements[k].value = v; });
    update();
  });
  root.querySelector('#profit-reset').addEventListener('click', () => {
    form.querySelectorAll('input[type="number"]').forEach((i) => { i.value = ''; });
    form.elements.currency.value = 'USD';
    update();
  });
  update();
}

/* ============================== 02 库存 ============================== */
const INVENTORY_DEFAULT = {
  stock: '600', inbound: '300', dailySales: '30', leadTime: '30',
  safetyDays: '15', targetCoverDays: '75',
};

function invField(name, label, value, unit, hint = '') {
  return `<label class="field"><span class="field-label">${label}${hint ? `<small>${hint}</small>` : ''}</span>
    <span class="input-wrap"><input type="number" inputmode="decimal" step="any" name="${name}" value="${esc(value)}" autocomplete="off"><span class="field-suffix">${unit}</span></span></label>`;
}

function inventoryResult(r, targetCoverDays) {
  const now = r.orderStatus === 'now';
  const badge = now ? '立即下单' : `${Math.floor(r.daysUntilOrder)} 天后下单`;
  const orderHint = now
    ? (r.overdueDays > 0 ? `已过补货点 ${r.overdueDays} 天` : '今天就是补货点')
    : `${Math.floor(r.daysUntilOrder)} 天后 · 建议下单日`;
  const warnHtml = r.warnings.length ? `<ul class="warn-list">${r.warnings.map((w) => `<li>${ic('alert')}${esc(w)}</li>`).join('')}</ul>` : '';
  return `<div class="result-card panel">
    <div class="result-head"><span class="eyebrow">补货结论</span><span class="result-badge ${now ? 'danger' : 'ok'}">${badge}</span></div>
    <div class="result-hero"><span>建议补货量</span><strong class="num">${fmtInt(r.replenishQty)} <small>件</small></strong>
      <p>目标覆盖 ${fmtQty(targetCoverDays)} 天 · 下单后按目标覆盖补足现货与在途</p></div>
    <div class="result-grid">
      <div><span>现货可售天数</span><b>${round2(r.stockDays).toFixed(2)} 天</b><small>仅现货库存</small></div>
      <div><span>含在途可售天数</span><b>${round2(r.totalDays).toFixed(2)} 天</b><small>现货 + 在途/在单</small></div>
      <div><span>补货点</span><b>${fmtInt(r.reorderPoint)} 件</b><small>日均销量 ×（交期 + 安全天数）</small></div>
      <div><span>建议下单日</span><b class="${now ? 'neg' : ''}">${r.orderDate}</b><small>${orderHint}</small></div>
      <div><span>预计断货日</span><b>${r.stockoutDate}</b><small>按含在途库存与当前日均销量</small></div>
      <div><span>+20% 销量压力测试</span><b>${r.stress.stockoutDate}</b><small>总可售 ${round2(r.stress.totalDays).toFixed(2)} 天 · 日均 ${fmtQty(r.stress.dailySales)} 件</small></div>
    </div>
    ${warnHtml}
    <p class="result-note">容量与库龄风险请到 Seller Central Capacity Monitor 核对。本工具只算数量与日期，不判断容量资格、库龄阈值或补货审批。</p>
    <p class="result-foot">日期按 UTC 纯日期运算，避免时区漂移；下单日按整天向下取，断货日按整天向下取。</p>
  </div>`;
}

function inventoryError(message) {
  return `<div class="result-card panel result-error" role="alert"><div class="result-head"><span class="eyebrow">补货结论</span><span class="result-badge danger">输入有误</span></div>
    <p class="error-msg">${esc(message)}</p><p class="result-note">现货、在途不能为负；日均销量必须大于 0；交期与安全天数须为整数；基准日期格式为 YYYY-MM-DD。</p></div>`;
}

export function renderInventory(root, meta) {
  const d = INVENTORY_DEFAULT;
  const today = localISO();
  root.innerHTML = `<div class="page toolkit-page">${toolHead('inventory', '库存补货', '把现货、在途、交期与安全天数放在一张表上，算清补货点、下单日、补货量与断货日。')}
    <div class="tool-layout">
      <section class="panel tool-form-panel">
        <div class="panel-head"><div><span class="eyebrow">Inputs</span><h2>库存参数</h2></div>
          <div class="tool-form-actions"><button type="button" class="btn btn-sm" id="inv-example">填入示例</button><button type="button" class="btn btn-sm btn-ghost" id="inv-reset">重置</button></div></div>
        <form id="inv-form" class="tool-form" novalidate>
          ${invField('stock', '现货库存', d.stock, '件', 'FBA 可售')}
          ${invField('inbound', '在途 / 在单', d.inbound, '件')}
          ${invField('dailySales', '日均销量', d.dailySales, '件/天')}
          ${invField('leadTime', '交期', d.leadTime, '天', '整数')}
          ${invField('safetyDays', '安全天数', d.safetyDays, '天', '整数')}
          ${invField('targetCoverDays', '目标覆盖天数', d.targetCoverDays, '天')}
          <label class="field"><span class="field-label">基准日期<small>默认今天</small></span><span class="input-wrap"><input type="date" name="baseDate" value="${today}"></span></label>
        </form>
      </section>
      <div id="inv-result" class="tool-result" aria-live="polite"></div>
    </div>
    ${formulaPanel(`<p><code>stockDays = stock ÷ dailySales</code>；<code>totalDays = (stock + inbound) ÷ dailySales</code></p>
      <p><code>reorderPoint = dailySales × (leadTime + safetyDays)</code></p>
      <p><code>orderDate = baseDate + (totalDays − leadTime − safetyDays) 天</code>；≤0 显示“立即下单”，负数日期仍计算并显示“已过补货点 N 天”</p>
      <p><code>replenishQty = max(0, ceil(dailySales × targetCoverDays − stock − inbound))</code></p>
      <p><code>stockoutDate = baseDate + floor(totalDays) 天</code>；压力测试用 <code>dailySales × 1.2</code> 重算总可售天数与断货日</p>
      <p class="formula-warn">目标覆盖天数低于交期时提示“可能到货即缺货”。容量/库龄阈值不写死，请以 Seller Central 当前页面为准。</p>`)}
  </div>`;

  const form = root.querySelector('#inv-form');
  const result = root.querySelector('#inv-result');
  const update = () => {
    const f = form.elements;
    const names = ['stock', 'inbound', 'dailySales', 'leadTime', 'safetyDays', 'targetCoverDays'];
    if (names.every((n) => f[n].value.trim() === '')) {
      result.innerHTML = `<div class="result-card panel result-empty"><span class="eyebrow">等待输入</span><h2>填写左侧库存参数后自动计算</h2><p>点“填入示例”可载入一组 30 天交期、15 天安全库存的基准数据。</p></div>`;
      return;
    }
    try {
      const r = calcInventory({
        stock: readNum(f.stock), inbound: f.inbound.value.trim() === '' ? 0 : readNum(f.inbound),
        dailySales: readNum(f.dailySales), leadTime: readNum(f.leadTime), safetyDays: readNum(f.safetyDays),
        targetCoverDays: readNum(f.targetCoverDays), baseDate: f.baseDate.value,
      });
      result.innerHTML = inventoryResult(r, readNum(f.targetCoverDays));
    } catch (e) { result.innerHTML = inventoryError(e.message); }
  };
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  form.addEventListener('submit', (e) => e.preventDefault());
  root.querySelector('#inv-example').addEventListener('click', () => {
    Object.entries(d).forEach(([k, v]) => { if (form.elements[k]) form.elements[k].value = v; });
    form.elements.baseDate.value = today;
    update();
  });
  root.querySelector('#inv-reset').addEventListener('click', () => {
    form.querySelectorAll('input[type="number"]').forEach((i) => { i.value = ''; });
    form.elements.baseDate.value = today;
    update();
  });
  update();
}

/* ============================== 03 Listing ============================== */
const LISTING_SAFE = {
  title: 'Baveone 60L 收纳箱 加厚防水 车载家用大容量 可折叠 搬家整理 衣物棉被储物 耐用防潮 品质可靠实用安全环保 居家旅行收纳好帮手 节省空间',
  highlights: '加厚防水牛津布，可折叠收纳；适合车载、家用与搬家整理；60L 大容量，耐用防潮。',
  brand: 'Baveone', keyAttribute: '60L',
};
const LISTING_PROBLEM = {
  title: 'Baveone BEST 收纳箱 收纳箱 大容量 加厚防水 车载家用 搬家整理 衣物储物',
  highlights: '100%有效防水，绝对耐用！', brand: 'Baveone', keyAttribute: '60L',
};

function listingResult(r, riskNote) {
  const label = { title: '商品名', highlights: '亮点', 'title+highlights': '商品名与亮点' };
  const cls = r.errorCount ? 'score-bad' : r.warnCount ? 'score-warn' : 'score-good';
  const status = r.errorCount ? '有错误' : r.warnCount ? '有提示' : '通过';
  const issues = r.issues.length
    ? `<ul class="issue-list">${r.issues.map((i) => `<li class="issue ${i.severity}"><span class="issue-sev">${i.severity === 'error' ? '错误' : '提示'}</span><span class="issue-body"><b>${label[i.field] || i.field}</b>${esc(i.message)}</span></li>`).join('')}</ul>`
    : `<div class="issue-empty">${ic('check')}<div><b>结构初筛通过</b><p>字符数、品牌、关键属性与风险词均未触发提示。仍需按类目政策人工复核。</p></div></div>`;
  const meter = (name, len, limit) => {
    const over = len > limit;
    return `<div class="meter-row"><div class="meter-top"><span>${name}</span><b class="${over ? 'neg' : ''}">${len} / ${limit}</b></div><div class="meter"><i class="${over ? 'over' : ''}" style="width:${Math.min(100, (len / limit) * 100).toFixed(1)}%"></i></div></div>`;
  };
  return `<div class="result-card panel">
    <div class="result-head"><span class="eyebrow">体检结果</span><span class="result-badge ${r.errorCount ? 'danger' : r.warnCount ? 'warn' : 'ok'}">${status}</span></div>
    <div class="listing-score"><div class="score-dial ${cls}" style="--score:${r.score}"><strong>${r.score}</strong><span>初筛分</span></div>
      <div><p class="score-line">错误 <b>${r.errorCount}</b> · 提示 <b>${r.warnCount}</b></p><p class="score-note">满分 100；每个错误 −15，每个提示 −5，最低 0 分。初筛分不是 Amazon 合规结论。</p></div></div>
    <div class="meters">${meter('商品名', r.titleLen, 75)}${meter('亮点', r.highlightsLen, 125)}${meter('合计', r.totalLen, 200)}</div>
    ${issues}
    <p class="result-note">${esc(riskNote)}</p>
    <p class="result-foot">字符按 Unicode 码点计数（1 个 emoji = 1 字符）；仅空格视为空。75/125 依据 SRC-AMZ-TITLE（2026-08-03 官方直连），以当前类目政策为准；品牌名计入 75 字符。</p>
  </div>`;
}

function listingPlaceholder() {
  return `<div class="result-card panel result-empty"><span class="eyebrow">等待输入</span><h2>填写商品名与亮点后自动体检</h2><p>这是发布前初筛：查字符数、品牌、关键属性、风险词、重复词、全大写与感叹号，不替代 Amazon 审核。</p></div>`;
}

export function renderListing(root, meta) {
  const riskNote = meta?.risk_words?.note || '站内经验清单（非官方禁词表）。仅用于发布前初筛；是否违规以 Amazon 当前类目政策与官方审核为准。';
  root.innerHTML = `<div class="page toolkit-page">${toolHead('listing', 'Listing 合规体检', '发布前先做字段级初筛：商品名 75、亮点 125、合计 200，再查品牌、关键属性与风险词。')}
    <div class="tool-layout">
      <section class="panel tool-form-panel">
        <div class="panel-head"><div><span class="eyebrow">Inputs</span><h2>Listing 文本</h2></div>
          <div class="tool-form-actions"><button type="button" class="btn btn-sm" id="list-safe">填入合规示例</button><button type="button" class="btn btn-sm" id="list-problem">填入问题示例</button><button type="button" class="btn btn-sm btn-ghost" id="list-reset">重置</button></div></div>
        <form id="list-form" class="tool-form" novalidate>
          <label class="field"><span class="field-label">商品名 <small>≤ 75 字符</small></span><span class="input-wrap"><textarea name="title" rows="3" placeholder="品牌 + 核心词 + 关键属性 + 卖点">${esc(LISTING_SAFE.title)}</textarea></span></label>
          <label class="field"><span class="field-label">亮点 / 五点 <small>≤ 125 字符</small></span><span class="input-wrap"><textarea name="highlights" rows="4" placeholder="把最重要的卖点写进 125 字符内">${esc(LISTING_SAFE.highlights)}</textarea></span></label>
          <div class="field-pair">
            <label class="field"><span class="field-label">品牌名 <small>可选，计入 75 字符</small></span><span class="input-wrap"><input type="text" name="brand" value="${esc(LISTING_SAFE.brand)}" autocomplete="off"></span></label>
            <label class="field"><span class="field-label">关键变体属性 <small>可选，如颜色/尺寸</small></span><span class="input-wrap"><input type="text" name="keyAttribute" value="${esc(LISTING_SAFE.keyAttribute)}" autocomplete="off"></span></label>
          </div>
        </form>
      </section>
      <div id="list-result" class="tool-result" aria-live="polite"></div>
    </div>
    ${formulaPanel(`<p><code>titleLen ≤ 75</code>；<code>highlightsLen ≤ 125</code>；<code>titleLen + highlightsLen ≤ 200</code>（字符按 Unicode 码点）。</p>
      <p><b>错误</b>：商品名为空、商品名 &gt;75、亮点 &gt;125、合计 &gt;200。<b>提示</b>：亮点为空、品牌名缺失、关键属性缺失、风险词命中、商品名重复词（小写去标点长度 ≥3，排除品牌与停用词，出现 ≥2 次）、全大写词 ≥3 个（连续 ≥3 个字母，排除品牌）、出现感叹号。</p>
      <p><code>score = max(0, 100 − 15 × error − 5 × warn)</code>。</p>
      <p class="formula-warn">风险词来自站内经验清单（26 词，非官方禁词表）；重复词与全大写阈值为站内经验规则。是否违规以 Amazon 当前类目政策与官方审核为准。</p>`)}
  </div>`;

  const form = root.querySelector('#list-form');
  const result = root.querySelector('#list-result');
  const update = () => {
    const f = form.elements;
    if (f.title.value.trim() === '' && f.highlights.value.trim() === '') {
      result.innerHTML = listingPlaceholder();
      return;
    }
    const r = checkListing({
      title: f.title.value, highlights: f.highlights.value,
      brand: f.brand.value, keyAttribute: f.keyAttribute.value,
    }, meta?.risk_words?.words || []);
    result.innerHTML = listingResult(r, riskNote);
  };
  const fill = (obj) => {
    Object.entries(obj).forEach(([k, v]) => { if (form.elements[k]) form.elements[k].value = v; });
    update();
  };
  form.addEventListener('input', update);
  form.addEventListener('submit', (e) => e.preventDefault());
  root.querySelector('#list-safe').addEventListener('click', () => fill(LISTING_SAFE));
  root.querySelector('#list-problem').addEventListener('click', () => fill(LISTING_PROBLEM));
  root.querySelector('#list-reset').addEventListener('click', () => {
    form.querySelectorAll('textarea, input[type="text"]').forEach((i) => { i.value = ''; });
    update();
  });
  update();
}
