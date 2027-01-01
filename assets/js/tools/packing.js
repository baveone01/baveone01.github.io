import { esc, ic, toolHead, toolClose, formulaPanel } from './toolkit.js?v=1.6.1';

const DELIMS = ['\t', ','];
const CARTON_ALIASES = new Set(['箱号', '箱', '包装箱', 'carton', 'cartonno', 'carton no', 'box', 'boxno', 'box no']);
const SKU_ALIASES = new Set(['sku', 'sku编号', '产品sku', '货号', '品号', 'item', 'item sku']);
const QTY_ALIASES = new Set(['数量', '件数', 'qty', 'quantity', '数量(pcs)', '数量（pcs）', 'pcs']);

const norm = (s) => String(s ?? '').trim().replace(/^\uFEFF/, '').toLowerCase().replace(/\s+/g, ' ');

function splitRows(text, delim) {
  const rows = [];
  let row = [], cell = '', inQuotes = false;
  const s = String(text ?? '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') { cell += '"'; i++; } else inQuotes = false;
      } else cell += ch;
    } else if (ch === '"' && cell === '') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(cell); cell = '';
    } else if (ch === '\n') {
      row.push(cell); rows.push(row); row = []; cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function detectHeader(row) {
  const cells = row.map(norm);
  const hasCarton = cells.some((c) => CARTON_ALIASES.has(c));
  const hasSku = cells.some((c) => SKU_ALIASES.has(c));
  const hasQty = cells.some((c) => QTY_ALIASES.has(c));
  return hasCarton && hasSku && hasQty;
}

function columnIndex(row, aliases, fallback) {
  const idx = row.findIndex((c) => aliases.has(norm(c)));
  return idx >= 0 ? idx : fallback;
}

export function parsePackingText(text) {
  const s = String(text ?? '');
  const delim = s.includes('\t') ? '\t' : ',';
  const raw = splitRows(s, delim);
  const rows = [];
  const errors = [];
  if (!raw.length) return { rows, errors: [{ line: 0, message: '没有可解析的内容。' }], header: false };
  let header = false;
  let ci = 0, si = 1, qi = 2;
  if (detectHeader(raw[0])) {
    header = true;
    ci = columnIndex(raw[0], CARTON_ALIASES, 0);
    si = columnIndex(raw[0], SKU_ALIASES, 1);
    qi = columnIndex(raw[0], QTY_ALIASES, 2);
  }
  for (let r = 0; r < raw.length; r++) {
    const line = r + 1;
    if (header && r === 0) continue;
    const cells = raw[r].map((c) => String(c ?? '').trim());
    if (cells.every((c) => c === '')) continue;
    if (cells.length < 3) { errors.push({ line, message: '至少需要 3 列：箱号、SKU、数量。' }); continue; }
    const carton = cells[ci] ?? '';
    const sku = cells[si] ?? '';
    const qtyRaw = (cells[qi] ?? '').replace(/,/g, '').trim();
    if (!carton) { errors.push({ line, message: '箱号为空。' }); continue; }
    if (!sku) { errors.push({ line, message: 'SKU 为空。' }); continue; }
    const qty = Number(qtyRaw);
    if (qtyRaw === '' || !Number.isFinite(qty) || !Number.isInteger(qty) || qty <= 0) {
      errors.push({ line, message: `数量「${cells[qi] ?? ''}」不是正整数。` }); continue;
    }
    rows.push({ line, carton, sku, qty });
  }
  if (!rows.length && !errors.length) errors.push({ line: 0, message: '没有有效数据行。' });
  return { rows, errors, header };
}

const cartonCompare = (a, b) => {
  const na = /^\d+$/.test(a) ? Number(a) : NaN;
  const nb = /^\d+$/.test(b) ? Number(b) : NaN;
  if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
  if (Number.isFinite(na)) return -1;
  if (Number.isFinite(nb)) return 1;
  return a.localeCompare(b, 'zh-CN', { numeric: true });
};
const skuCompare = (a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });

export function buildPackingMatrix(rows) {
  const cartonSet = new Set(), skuSet = new Set();
  const matrix = new Map();
  for (const r of rows) {
    cartonSet.add(r.carton); skuSet.add(r.sku);
    if (!matrix.has(r.sku)) matrix.set(r.sku, new Map());
    const m = matrix.get(r.sku);
    m.set(r.carton, (m.get(r.carton) || 0) + r.qty);
  }
  const cartons = [...cartonSet].sort(cartonCompare);
  const skus = [...skuSet].sort(skuCompare);
  const rowsOut = skus.map((sku) => {
    const values = cartons.map((c) => matrix.get(sku).get(c) || 0);
    return { sku, values, total: values.reduce((a, b) => a + b, 0) };
  });
  const colTotals = cartons.map((c) => rowsOut.reduce((sum, row) => sum + row.values[cartons.indexOf(c)], 0));
  return {
    cartons, skus, rows: rowsOut, colTotals,
    grandTotal: rowsOut.reduce((sum, r) => sum + r.total, 0),
    sourceRows: rows.length,
  };
}

const csvCell = (v) => {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function packingToCsv(m) {
  const header = ['SKU', ...m.cartons.map((c) => `箱${c}`), '合计'];
  const lines = [header.map(csvCell).join(',')];
  for (const row of m.rows) {
    lines.push([row.sku, ...row.values.map((v) => v || ''), row.total].map(csvCell).join(','));
  }
  lines.push(['合计', ...m.colTotals.map((v) => v || ''), m.grandTotal].map(csvCell).join(','));
  return lines.join('\r\n') + '\r\n';
}

const DEMO = '箱号\tSKU\t数量\n1\tSKU-A\t12\n1\tSKU-B\t5\n2\tSKU-A\t8\n2\tSKU-C\t7\n3\tSKU-B\t10';

function matrixTable(m) {
  const head = `<thead><tr><th>SKU</th>${m.cartons.map((c) => `<th>箱 ${esc(c)}</th>`).join('')}<th>合计</th></tr></thead>`;
  const body = m.rows.map((r) => `<tr><th scope="row">${esc(r.sku)}</th>${r.values.map((v) => `<td class="num">${v ? v : '<span class="muted">—</span>'}</td>`).join('')}<td class="num"><b>${r.total}</b></td></tr>`).join('');
  const foot = `<tfoot><tr><th>每箱合计</th>${m.colTotals.map((v) => `<td class="num">${v}</td>`).join('')}<td class="num"><b>${m.grandTotal}</b></td></tr></tfoot>`;
  return `<div class="table-scroll packing-table-wrap"><table class="packing-table">${head}<tbody>${body}</tbody>${foot}</table></div>`;
}

function resultHtml(m, meta) {
  if (!m) {
    return `<div class="result-card panel"><div class="result-head"><span class="eyebrow">装箱矩阵</span><span class="result-badge">等待输入</span></div>
      <p class="result-note">在左侧粘贴「箱号 / SKU / 数量」或上传 CSV/TXT，点击「生成矩阵」。支持从 Excel 直接复制三列，也支持带表头。</p>
      <div class="result-grid"><div><span>输出</span><b>SKU × 箱号</b><small>自动汇总同箱同 SKU</small></div><div><span>导出</span><b>CSV / 打印</b><small>空白表示该箱无此 SKU</small></div></div></div>`;
  }
  return `<div class="result-card panel packing-print-area">
    <div class="result-head"><span class="eyebrow">装箱矩阵</span><span class="result-badge ok">已生成</span></div>
    <div class="result-hero"><span>总件数</span><strong class="num">${m.grandTotal}</strong><p>${m.skus.length} 个 SKU · ${m.cartons.length} 个箱号 · ${m.sourceRows} 条明细</p></div>
    <div class="result-grid">
      <div><span>SKU 数</span><b class="num">${m.skus.length}</b><small>按字母/数字排序</small></div>
      <div><span>箱数</span><b class="num">${m.cartons.length}</b><small>按箱号排序</small></div>
      <div><span>总件数</span><b class="num">${m.grandTotal}</b><small>所有箱所有 SKU 合计</small></div>
    </div>
    ${matrixTable(m)}
    <div class="tool-actions packing-actions"><button type="button" class="btn btn-gold" id="pack-download">${ic('download')}下载 CSV</button><button type="button" class="btn" id="pack-print">${ic('copy')}打印</button></div>
    <p class="result-foot">CSV 带 UTF-8 BOM，可直接用 Excel 打开；空白单元格表示该箱没有这个 SKU。表头：箱号 / SKU / 数量。</p>
  </div>`;
}

export function renderPacking(root) {
  root.innerHTML = `<div class="page toolkit-page">
    ${toolHead('packing', '装箱单生成', '把「箱号 / SKU / 数量」粘贴进来（支持从 Excel 直接复制，或上传 CSV/TXT），自动汇总成 SKU × 箱号 的装箱矩阵。所有处理只在本地浏览器完成，不上传、不保存。')}
    <div class="tool-layout">
      <section class="panel tool-form-panel">
        <div class="panel-head"><div><span class="eyebrow">Input</span><h2>粘贴或上传明细</h2></div>
          <div class="tool-form-actions"><button type="button" class="btn btn-sm" id="pack-example">填入示例</button><button type="button" class="btn btn-sm btn-ghost" id="pack-clear">清空</button></div></div>
        <label class="field"><span class="field-label">箱号 / SKU / 数量 <small>支持制表符、逗号；可带表头</small></span>
          <textarea id="pack-input" rows="13" spellcheck="false" placeholder="箱号	SKU	数量&#10;1	SKU-A	12&#10;1	SKU-B	5&#10;2	SKU-A	8"></textarea></label>
        <div class="tool-actions"><button type="button" class="btn btn-gold" id="pack-generate">${ic('list')}生成矩阵</button><label class="btn btn-ghost file-btn">${ic('upload')}上传 CSV/TXT<input id="pack-file" type="file" accept=".csv,.tsv,.txt,text/csv,text/plain"></label></div>
        <p id="pack-status" class="import-status" role="status" aria-live="polite">还没有生成。</p>
        <p class="panel-note">示例为虚构数据。请勿把真实客户姓名、地址、电话、订单号等个人信息粘贴到公开分享的表格里。</p>
      </section>
      <div id="pack-result" class="tool-result" aria-live="polite">${resultHtml(null)}</div>
    </div>
    ${formulaPanel(`<p><b>输入：</b>每行一条明细，三列为 <code>箱号</code>、<code>SKU</code>、<code>数量</code>。同一箱可以放多个 SKU，同一个 SKU 也可以分多箱；重复的「箱号 + SKU」会累加。</p>
      <p><b>输出：</b>SKU 为行、箱号为列，单元格为该箱该 SKU 的数量；空白表示没有。另附每行合计、每箱合计与总件数。</p>
      <p><b>校验：</b>箱号与 SKU 不能为空；数量必须是正整数。发现坏行会按行号报错，不会悄悄跳过。带表头时自动识别「箱号 / SKU / 数量」（或 carton / sku / qty）。</p>
      <p><b>隐私：</b>解析、汇总、CSV 导出都在浏览器本地完成；刷新页面即清空，不会上传到服务器。</p>`)}
  ${toolClose()}</div>`;

  const input = root.querySelector('#pack-input');
  const statusEl = root.querySelector('#pack-status');
  const resultEl = root.querySelector('#pack-result');
  const fileInput = root.querySelector('#pack-file');
  let current = null;
  const setStatus = (text, kind = '') => { statusEl.textContent = text; statusEl.className = `import-status ${kind}`; };

  const generate = () => {
    const parsed = parsePackingText(input.value);
    if (parsed.errors.length) {
      current = null;
      const lines = parsed.errors.slice(0, 8).map((e) => `第 ${e.line || '—'} 行：${e.message}`).join('；');
      setStatus(`发现 ${parsed.errors.length} 个问题：${lines}${parsed.errors.length > 8 ? '；……' : ''}`, 'error');
      resultEl.innerHTML = `<div class="result-card panel result-error" role="alert"><div class="result-head"><span class="eyebrow">装箱矩阵</span><span class="result-badge danger">输入有误</span></div>
        <p class="error-msg">请先修正输入，再生成矩阵。不会跳过坏行。</p><ul class="error-list">${parsed.errors.slice(0, 8).map((e) => `<li>第 ${e.line || '—'} 行：${esc(e.message)}</li>`).join('')}</ul></div>`;
      return;
    }
    current = buildPackingMatrix(parsed.rows);
    resultEl.innerHTML = resultHtml(current);
    setStatus(`已生成：${current.skus.length} 个 SKU、${current.cartons.length} 个箱号、共 ${current.grandTotal} 件。`, 'success');
    resultEl.querySelector('#pack-download')?.addEventListener('click', download);
    resultEl.querySelector('#pack-print')?.addEventListener('click', () => window.print());
  };

  const download = () => {
    if (!current) return;
    const csv = '\uFEFF' + packingToCsv(current);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'packing-list.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    setStatus('已触发下载：packing-list.csv', 'success');
  };

  root.querySelector('#pack-example').addEventListener('click', () => { input.value = DEMO; setStatus('已填入示例，点击「生成矩阵」。'); });
  root.querySelector('#pack-clear').addEventListener('click', () => { input.value = ''; current = null; resultEl.innerHTML = resultHtml(null); setStatus('已清空。'); fileInput.value = ''; });
  root.querySelector('#pack-generate').addEventListener('click', generate);
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { setStatus('文件超过 2 MB，请先拆分后再上传。', 'error'); return; }
    try {
      input.value = await file.text();
      generate();
    } catch (e) {
      setStatus(`读取文件失败：${e.message || '未知错误'}`, 'error');
    }
  });
}
