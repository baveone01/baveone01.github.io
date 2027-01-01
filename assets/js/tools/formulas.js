/**
 * Pure calculation functions shared by toolkit pages and Node tests.
 * No DOM, no network, no imports. All intermediate calculations stay unrounded.
 * Display rounding (2 decimals, half-up on absolute value) is exported for UI only.
 */

export const CURRENCIES = ['CNY', 'USD', 'EUR', 'GBP', 'JPY'];

export function round2(value) {
  const sign = value < 0 ? -1 : 1;
  // +1e-9 corrects binary representation noise for exact decimal halves such as 1.005.
  const rounded = Math.floor(Math.abs(value) * 100 + 0.5 + 1e-9) / 100;
  return rounded === 0 ? 0 : sign * rounded;
}

export function formatMoney(value, currency = 'USD') {
  const n = round2(Number(value));
  return `${currency} ${n.toFixed(2)}`;
}

export function formatPercent(value) {
  return `${(round2(Number(value) * 100)).toFixed(2)}%`;
}

function requireNumber(value, label) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label}必须是有效数字`);
  }
  return value;
}

function requireRange(value, label, { min = 0, max = Infinity, exclusiveMin = false } = {}) {
  requireNumber(value, label);
  if (exclusiveMin ? value <= min : value < min) {
    throw new Error(`${label}必须${exclusiveMin ? '大于' : '不小于'} ${min}`);
  }
  if (value > max) throw new Error(`${label}不能超过 ${max}`);
  return value;
}

function requireInteger(value, label) {
  requireNumber(value, label);
  if (!Number.isInteger(value)) throw new Error(`${label}必须是整数`);
  return value;
}

export function calcProfit(input = {}) {
  const {
    price, cogs, freight, fulfillment, referralRate, otherUnitCost = 0,
    returnRate, returnLossRate, adCostPerUnit, targetMargin, currency = 'USD',
  } = input;

  requireRange(price, '售价', { exclusiveMin: true, min: 0 });
  requireRange(cogs, '采购成本');
  requireRange(freight, '头程运费');
  requireRange(fulfillment, '履约费');
  requireRange(otherUnitCost, '其他单件成本');
  requireRange(adCostPerUnit, '单件广告费');
  for (const [value, label] of [
    [referralRate, '佣金比例'], [returnRate, '退货率'],
    [returnLossRate, '退货损失率'], [targetMargin, '目标净利率'],
  ]) {
    requireRange(value, label, { min: 0, max: 1 });
  }
  if (!CURRENCIES.includes(currency)) throw new Error('不支持的币种');

  const returnLoss = price * returnRate * returnLossRate;
  const nonAdCost = cogs + freight + fulfillment + price * referralRate + otherUnitCost + returnLoss;
  const preAdProfit = price - nonAdCost;
  const netProfit = preAdProfit - adCostPerUnit;
  const netMargin = netProfit / price;
  const breakEvenAcos = preAdProfit > 0 ? preAdProfit / price : null;
  const breakEvenRoas = breakEvenAcos && breakEvenAcos > 0 ? 1 / breakEvenAcos : null;
  const denominator = 1 - referralRate - targetMargin - returnRate * returnLossRate;
  if (denominator <= 0) {
    throw new Error('佣金比例 + 目标净利率 + 退货损失摊销必须 < 100%');
  }
  const suggestedPrice = (cogs + freight + fulfillment + otherUnitCost + adCostPerUnit) / denominator;

  return {
    currency, adCostPerUnit, returnLoss, nonAdCost, preAdProfit, netProfit, netMargin,
    breakEvenAcos, breakEvenRoas, suggestedPrice, denominator,
  };
}

function parseISODate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('基准日期格式必须为 YYYY-MM-DD');
  }
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    throw new Error('基准日期不是有效日期');
  }
  return dt;
}

function addDays(iso, days) {
  const dt = parseISODate(iso);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function calcInventory(input = {}) {
  const {
    stock, inbound, dailySales, leadTime, safetyDays, targetCoverDays, baseDate,
  } = input;
  requireRange(stock, '现货库存');
  requireRange(inbound, '在途库存');
  requireRange(dailySales, '日均销量', { exclusiveMin: true, min: 0 });
  requireInteger(leadTime, '交期天数');
  requireRange(leadTime, '交期天数');
  requireInteger(safetyDays, '安全天数');
  requireRange(safetyDays, '安全天数');
  requireRange(targetCoverDays, '目标覆盖天数', { exclusiveMin: true, min: 0 });
  parseISODate(baseDate);

  const stockDays = stock / dailySales;
  const totalDays = (stock + inbound) / dailySales;
  const reorderPoint = dailySales * (leadTime + safetyDays);
  const daysUntilOrder = totalDays - leadTime - safetyDays;
  const orderDate = addDays(baseDate, Math.floor(daysUntilOrder));
  const orderStatus = daysUntilOrder <= 0 ? 'now' : 'upcoming';
  const overdueDays = daysUntilOrder <= 0 ? Math.ceil(-daysUntilOrder) : 0;
  const rawReplenish = dailySales * targetCoverDays - stock - inbound;
  const replenishQty = Math.max(0, Math.ceil(rawReplenish - 1e-9));
  const stockoutDate = addDays(baseDate, Math.floor(totalDays));

  const stressSales = dailySales * 1.2;
  const stress = {
    dailySales: stressSales,
    stockDays: stock / stressSales,
    totalDays: (stock + inbound) / stressSales,
    stockoutDate: addDays(baseDate, Math.floor((stock + inbound) / stressSales)),
  };
  const warnings = [];
  if (targetCoverDays < leadTime) {
    warnings.push('目标覆盖天数低于交期，可能到货即缺货');
  }
  if (daysUntilOrder <= 0) {
    warnings.push('已到或已过补货点，建议立即下单');
  }

  return {
    stockDays, totalDays, reorderPoint, orderDate, orderStatus, daysUntilOrder,
    overdueDays, replenishQty, stockoutDate, stress, warnings,
  };
}

const RISK_DEFAULT = [];
const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'of', 'to', 'in', 'on', 'a', 'an', 'this', 'that',
  'your', 'our', 'you', 'from', 'by', 'or', 'is', 'are', 'it', 'as', 'at', 'be',
]);

function normText(value) {
  return String(value ?? '')
    .replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/\u3000/g, ' ')
    .toLowerCase()
    .trim();
}

function charLen(value) {
  return Array.from(value).length;
}

function scanRiskWords(text, riskWords) {
  const haystack = normText(text);
  const list = riskWords
    .map((w) => (typeof w === 'string' ? { word: w, category: '', reason: '' } : w))
    .filter((w) => w && w.word)
    .map((w) => ({ ...w, needle: normText(w.word) }))
    .filter((w) => w.needle)
    .sort((a, b) => b.needle.length - a.needle.length);
  const ranges = [];
  const hits = [];
  for (const item of list) {
    let from = 0;
    while (from <= haystack.length - item.needle.length) {
      const idx = haystack.indexOf(item.needle, from);
      if (idx < 0) break;
      const end = idx + item.needle.length;
      const overlaps = ranges.some(([s, e]) => idx < e && end > s);
      if (!overlaps) {
        ranges.push([idx, end]);
        hits.push(item);
        break;
      }
      from = idx + 1;
    }
  }
  return hits;
}

export function checkListing(input = {}, riskWords = RISK_DEFAULT) {
  const title = String(input.title ?? '').trim();
  const highlights = String(input.highlights ?? '').trim();
  const brand = String(input.brand ?? '').trim();
  const keyAttribute = String(input.keyAttribute ?? '').trim();
  const titleLen = charLen(title);
  const highlightsLen = charLen(highlights);
  const totalLen = titleLen + highlightsLen;
  const issues = [];
  const add = (field, severity, code, message) => issues.push({ field, severity, code, message });

  if (titleLen === 0) add('title', 'error', 'TITLE_EMPTY', '商品名为空，请填写商品名');
  if (titleLen > 75) add('title', 'error', 'TITLE_TOO_LONG', `商品名 ${titleLen} 字符，超过 75 字符上限（超出 ${titleLen - 75}）`);
  if (highlightsLen === 0) add('highlights', 'warn', 'HIGHLIGHTS_EMPTY', '亮点为空，建议填写 125 字符内的关键卖点');
  if (highlightsLen > 125) add('highlights', 'error', 'HIGHLIGHTS_TOO_LONG', `亮点 ${highlightsLen} 字符，超过 125 字符上限（超出 ${highlightsLen - 125}）`);
  if (titleLen > 0 && highlightsLen > 0 && totalLen > 200) add('title+highlights', 'error', 'TOTAL_TOO_LONG', `商品名与亮点合计 ${totalLen} 字符，超过 200 字符上限（超出 ${totalLen - 200}）`);

  const titleNorm = normText(title);
  if (brand && !titleNorm.includes(normText(brand))) {
    add('title', 'warn', 'BRAND_MISSING', '品牌名建议放入商品名（品牌名计入 75 字符）');
  }
  if (keyAttribute && !titleNorm.includes(normText(keyAttribute))) {
    add('title', 'warn', 'ATTRIBUTE_MISSING', '关键变体属性建议放入商品名');
  }

  for (const [field, text] of [['title', title], ['highlights', highlights]]) {
    if (!text) continue;
    for (const hit of scanRiskWords(text, riskWords)) {
      add(field, 'warn', 'RISK_WORD', `命中风险词「${hit.word}」${hit.category ? `（${hit.category}）` : ''}：${hit.reason || '建议人工复核'}`);
    }
  }

  // Repeated words in the title (site heuristic: lowercase, punctuation stripped, length >= 3).
  let titleForTokens = titleNorm;
  if (brand) titleForTokens = titleForTokens.split(normText(brand)).join(' ');
  const tokens = titleForTokens.match(/[a-z0-9]+|[\u4e00-\u9fff]+/g) || [];
  const counts = new Map();
  for (const token of tokens) {
    if (token.length < 3 || STOP_WORDS.has(token)) continue;
    counts.set(token, (counts.get(token) || 0) + 1);
  }
  for (const [word, n] of counts) {
    if (n >= 2) add('title', 'warn', 'REPEATED_WORD', `词语「${word}」在商品名出现 ${n} 次，建议删除重复`);
  }

  // All-caps words: >= 3 consecutive uppercase letters, excluding brand tokens.
  const brandTokens = new Set((brand.match(/[A-Za-z]+/g) || []).map((w) => w.toLowerCase()));
  const caps = (title.match(/[A-Za-z]+/g) || []).filter((w) => w.length >= 3 && w === w.toUpperCase() && !brandTokens.has(w.toLowerCase()));
  if (caps.length >= 3) {
    add('title', 'warn', 'ALL_CAPS', `商品名有 ${caps.length} 个全大写词，建议改用正常大小写`);
  }

  const titleBang = (title.match(/[!！]/g) || []).length;
  const highlightsBang = (highlights.match(/[!！]/g) || []).length;
  if (titleBang + highlightsBang >= 1) {
    const field = titleBang && highlightsBang ? 'title+highlights' : titleBang ? 'title' : 'highlights';
    add(field, 'warn', 'EXCLAMATION', `感叹号属于促销化表达，建议删除（商品名 ${titleBang} 个，亮点 ${highlightsBang} 个）`);
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warnCount = issues.filter((i) => i.severity === 'warn').length;
  const score = Math.max(0, 100 - 15 * errorCount - 5 * warnCount);
  return {
    titleLen, highlightsLen, totalLen, issues, errorCount, warnCount, score,
    ok: errorCount === 0,
    riskHits: issues.filter((i) => i.code === 'RISK_WORD').length,
  };
}
