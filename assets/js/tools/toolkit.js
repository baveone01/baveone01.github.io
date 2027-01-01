export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const ic = (name, cls = '') => `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

export function toolTabs(active) {
  const tabs = [
    ['image', '01', 'AI 人像图片标识', '写入 XMP dc:subject'],
    ['packing', '02', '装箱单生成', '箱号 × SKU 矩阵'],
  ];
  return `<nav class="tool-tabs" aria-label="卖家工具箱">
    ${tabs.map(([key, no, label, sub]) => `<a class="tool-tab ${key === active ? 'is-active' : ''}" href="/toolkit/${key}" ${key === active ? 'aria-current="page"' : ''}>
      <span class="tool-tab-no">${no}</span><span><b>${label}</b><small>${sub}</small></span></a>`).join('')}
  </nav>`;
}

export function toolHead(active, title, desc) {
  return `<header class="page-head tool-head">
    <div><p class="eyebrow">卖家工具箱 · ${active === 'image' ? '01' : '02'}</p>
    <h1>${title}</h1><p class="lede">${desc}</p></div>
    <div class="page-head-mark" aria-hidden="true">${ic(active === 'image' ? 'shield' : 'box')}<span>本地处理<br>文件不上传</span></div>
  </header>${toolTabs(active)}`;
}

export function formulaPanel(html) {
  return `<details class="formula-panel"><summary>${ic('book')}规则与边界说明</summary><div class="formula-body">${html}</div></details>`;
}
