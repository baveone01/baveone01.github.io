export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const ic = (name, cls = '') => `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

const TOOL_TABS = [
  ['image', '01', 'AI 人像图片标识', '写入 XMP dc:subject'],
  ['packing', '02', '装箱单生成', '箱号 × SKU 矩阵'],
];

export function toolTabs(active) {
  return `<nav class="tool-tabs" aria-label="卖家工具箱">
    ${TOOL_TABS.map(([key, no, label, sub]) => `<a class="tool-tab ${key === active ? 'is-active' : ''}" href="/toolkit/${key}" ${key === active ? 'aria-current="page"' : ''}>
      <span class="tool-tab-no">${no}</span><span><b>${label}</b><small>${sub}</small></span></a>`).join('')}
  </nav>`;
}

export function toolHead(active, title, desc) {
  const rail = `<aside class="toolkit-rail" aria-label="卖家工具箱二级导航">
    <p class="toolkit-rail-kicker">Toolkit</p>
    <p class="toolkit-rail-title">卖家工具箱</p>
    <nav class="toolkit-rail-nav">
      ${TOOL_TABS.map(([key, no, label, sub]) => `<a class="toolkit-rail-link ${key === active ? 'is-active' : ''}" href="/toolkit/${key}" ${key === active ? 'aria-current="page"' : ''}>
        <span class="toolkit-rail-no">${no}</span><span class="toolkit-rail-text"><b>${label}</b><small>${sub}</small></span></a>`).join('')}
    </nav>
    <div class="toolkit-rail-note">${ic('shield')}<span>本地处理<br>文件不上传</span></div>
  </aside>`;
  return `<div class="toolkit-shell">
    ${rail}
    <div class="toolkit-content">
      <header class="page-head tool-head">
        <div><p class="eyebrow">卖家工具箱 · ${active === 'image' ? '01' : '02'}</p>
        <h1>${title}</h1><p class="lede">${desc}</p></div>
        <div class="page-head-mark" aria-hidden="true">${ic(active === 'image' ? 'shield' : 'box')}<span>本地处理<br>文件不上传</span></div>
      </header>`;
}

export function toolClose() { return '</div></div>'; }

export function formulaPanel(html) {
  return `<details class="formula-panel"><summary>${ic('book')}规则与边界说明</summary><div class="formula-body">${html}</div></details>`;
}
