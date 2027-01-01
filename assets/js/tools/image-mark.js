import { esc, ic, toolHead, toolClose, formulaPanel } from './toolkit.js?v=1.6.1';

export const MARK = 'contains-synthetic-performer';
const XMP_HEADER = 'http://ns.adobe.com/xap/1.0/\0';
const XMP_NS_DC = 'http://purl.org/dc/elements/1.1/';
const enc = new TextEncoder();
const dec = new TextDecoder('utf-8');

const concat = (parts) => {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
};

const ascii = (bytes, start, end) => String.fromCharCode(...bytes.subarray(start, end));
const u32 = (bytes, i) => ((bytes[i] << 24) | (bytes[i + 1] << 16) | (bytes[i + 2] << 8) | bytes[i + 3]) >>> 0;
const writeU32 = (bytes, i, value) => {
  bytes[i] = (value >>> 24) & 255; bytes[i + 1] = (value >>> 16) & 255;
  bytes[i + 2] = (value >>> 8) & 255; bytes[i + 3] = value & 255;
};

export function sniffImage(bytes) {
  if (!bytes || bytes.length < 4) return '';
  if (bytes[0] === 0xFF && bytes[1] === 0xD8) return 'jpeg';
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47
    && bytes[4] === 0x0D && bytes[5] === 0x0A && bytes[6] === 0x1A && bytes[7] === 0x0A) return 'png';
  return '';
}

function matchAscii(bytes, start, text) {
  if (start + text.length > bytes.length) return false;
  for (let i = 0; i < text.length; i++) if (bytes[start + i] !== text.charCodeAt(i)) return false;
  return true;
}

function findJpegXmp(bytes) {
  let i = 2;
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xFF) { i++; continue; }
    const marker = bytes[i + 1];
    if (marker === 0xFF) { i++; continue; }
    if (marker === 0xD8 || marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) { i += 2; continue; }
    if (marker === 0xDA || marker === 0xD9) break;
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (len < 2 || i + 2 + len > bytes.length) break;
    const payloadStart = i + 4;
    const payloadEnd = i + 2 + len;
    if (marker === 0xE1 && payloadEnd - payloadStart > XMP_HEADER.length && matchAscii(bytes, payloadStart, XMP_HEADER)) {
      return { segStart: i, payloadStart, payloadEnd, xml: dec.decode(bytes.subarray(payloadStart + XMP_HEADER.length, payloadEnd)) };
    }
    i = payloadEnd;
  }
  return null;
}

function findPngXmp(bytes) {
  let i = 8;
  while (i + 12 <= bytes.length) {
    const len = u32(bytes, i);
    const type = ascii(bytes, i + 4, i + 8);
    const dataStart = i + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > bytes.length) break;
    if (type === 'iTXt') {
      const data = bytes.subarray(dataStart, dataEnd);
      const zero = data.indexOf(0);
      if (zero > 0 && ascii(data, 0, zero) === 'XML:com.adobe.xmp') {
        const compFlag = data[zero + 1];
        if (compFlag !== 0) throw new Error('PNG 中的 XMP 为压缩格式，暂不支持；请先转存为未压缩 XMP 的 JPEG 或 PNG。');
        let p = zero + 3;
        const langEnd = data.indexOf(0, p);
        if (langEnd < 0) break;
        p = langEnd + 1;
        const transEnd = data.indexOf(0, p);
        if (transEnd < 0) break;
        p = transEnd + 1;
        return { chunkStart: i, dataStart, dataEnd, xml: dec.decode(data.subarray(p)) };
      }
    }
    i = dataEnd + 4;
    if (type === 'IEND') break;
  }
  return null;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function pngChunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  writeU32(out, 0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  writeU32(out, 8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function pngItxt(xml) {
  const keyword = enc.encode('XML:com.adobe.xmp');
  const text = enc.encode(xml);
  const out = new Uint8Array(keyword.length + 5 + text.length);
  out.set(keyword, 0);
  out.set([0, 0, 0, 0, 0], keyword.length);
  out.set(text, keyword.length + 5);
  return out;
}

function buildPngWithXmp(bytes, xml) {
  const parts = [bytes.subarray(0, 8)];
  let i = 8;
  let replaced = false;
  while (i + 12 <= bytes.length) {
    const len = u32(bytes, i);
    const type = ascii(bytes, i + 4, i + 8);
    const end = i + 12 + len;
    if (end > bytes.length) throw new Error('PNG 文件结构不完整，未修改文件。');
    if (type === 'iTXt') {
      const data = bytes.subarray(i + 8, i + 8 + len);
      const zero = data.indexOf(0);
      if (zero > 0 && ascii(data, 0, zero) === 'XML:com.adobe.xmp') {
        parts.push(pngChunk('iTXt', pngItxt(xml)));
        replaced = true;
        i = end;
        continue;
      }
    }
    if (type === 'IEND' && !replaced) {
      parts.push(pngChunk('iTXt', pngItxt(xml)));
      parts.push(bytes.subarray(i, end));
      replaced = true;
      i = end;
      break;
    }
    parts.push(bytes.subarray(i, end));
    i = end;
    if (type === 'IEND') break;
  }
  if (!replaced) throw new Error('PNG 中未找到 IEND，无法写入 XMP。');
  return concat(parts);
}

function buildJpegWithXmp(bytes, xml, existing) {
  const payload = concat([enc.encode(XMP_HEADER), enc.encode(xml)]);
  const segLen = payload.length + 2;
  if (segLen > 65535) throw new Error('XMP 数据超过 JPEG 单段上限。');
  const seg = new Uint8Array(4 + payload.length);
  seg[0] = 0xFF; seg[1] = 0xE1; seg[2] = (segLen >>> 8) & 255; seg[3] = segLen & 255;
  seg.set(payload, 4);
  if (existing) return concat([bytes.subarray(0, existing.segStart), seg, bytes.subarray(existing.payloadEnd)]);
  let insertAt = 2;
  if (bytes[2] === 0xFF && bytes[3] === 0xE0) {
    const app0Len = (bytes[4] << 8) | bytes[5];
    if (app0Len >= 2 && 2 + 2 + app0Len <= bytes.length) insertAt = 2 + 2 + app0Len;
  }
  return concat([bytes.subarray(0, insertAt), seg, bytes.subarray(insertAt)]);
}

export function hasMarker(xml) {
  if (!xml) return false;
  const m = String(xml).match(/<dc:subject\b[^>]*>([\s\S]*?)<\/dc:subject>/i);
  return !!(m && m[1].includes(MARK));
}

export function buildXmp(date = new Date().toISOString()) {
  return `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about="" xmlns:dc="${XMP_NS_DC}" xmlns:xmp="http://ns.adobe.com/xap/1.0/">
   <dc:subject>
    <rdf:Bag>
     <rdf:li>${MARK}</rdf:li>
    </rdf:Bag>
   </dc:subject>
   <xmp:CreatorTool>Yanjuji AMZ Intel - AI Image Marker</xmp:CreatorTool>
   <xmp:ModifyDate>${date}</xmp:ModifyDate>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
}

export function ensureMarker(xml) {
  if (hasMarker(xml)) return xml;
  const li = `<rdf:li>${MARK}</rdf:li>`;
  const selfSubject = xml.match(/<dc:subject\b[^>]*\/>/i);
  if (selfSubject) {
    return xml.replace(selfSubject[0], `<dc:subject xmlns:dc="${XMP_NS_DC}"><rdf:Bag>${li}</rdf:Bag></dc:subject>`);
  }
  const re = /(<dc:subject\b[^>]*>)([\s\S]*?)(<\/dc:subject>)/i;
  const block = xml.match(re);
  if (block) {
    let inner = block[2];
    if (/<rdf:Bag\b[^>]*\/>/i.test(inner)) inner = inner.replace(/<rdf:Bag\b[^>]*\/>/i, `<rdf:Bag>${li}</rdf:Bag>`);
    else if (/<\/rdf:Bag>/i.test(inner)) inner = inner.replace(/<\/rdf:Bag>/i, `${li}</rdf:Bag>`);
    else if (/<rdf:Seq\b[^>]*\/>/i.test(inner)) inner = inner.replace(/<rdf:Seq\b[^>]*\/>/i, `<rdf:Seq>${li}</rdf:Seq>`);
    else if (/<\/rdf:Seq>/i.test(inner)) inner = inner.replace(/<\/rdf:Seq>/i, `${li}</rdf:Seq>`);
    else inner += `<rdf:Bag>${li}</rdf:Bag>`;
    return xml.replace(re, `${block[1]}${inner}${block[3]}`);
  }
  const newBlock = `<dc:subject xmlns:dc="${XMP_NS_DC}"><rdf:Bag>${li}</rdf:Bag></dc:subject>`;
  if (/<\/rdf:Description>/i.test(xml)) {
    return xml.replace(/<\/rdf:Description>/i, `  ${newBlock}\n </rdf:Description>`);
  }
  const selfDesc = xml.match(/<rdf:Description\b[^>]*\/>/i);
  if (selfDesc) {
    const open = selfDesc[0].replace(/\/>\s*$/, '>');
    return xml.replace(selfDesc[0], `${open}\n  ${newBlock}\n </rdf:Description>`);
  }
  throw new Error('现有 XMP 结构无法识别，未修改文件。');
}

export function inspectImage(bytes) {
  const kind = sniffImage(bytes);
  if (!kind) return { kind: '', marked: false, hasXmp: false, error: '仅支持 JPEG 或 PNG 文件。' };
  try {
    const found = kind === 'jpeg' ? findJpegXmp(bytes) : findPngXmp(bytes);
    const xml = found ? found.xml : '';
    return { kind, marked: hasMarker(xml), hasXmp: !!found, error: '' };
  } catch (e) {
    return { kind, marked: false, hasXmp: false, error: e.message || '无法读取图片元数据。' };
  }
}

export function addMarker(bytes, options = {}) {
  const kind = sniffImage(bytes);
  if (!kind) throw new Error('仅支持 JPEG 或 PNG 文件。');
  const existing = kind === 'jpeg' ? findJpegXmp(bytes) : findPngXmp(bytes);
  if (existing && hasMarker(existing.xml)) return { bytes, kind, changed: false, xml: existing.xml };
  const xml = existing ? ensureMarker(existing.xml) : buildXmp(options.date);
  const out = kind === 'jpeg' ? buildJpegWithXmp(bytes, xml, existing) : buildPngWithXmp(bytes, xml);
  const check = inspectImage(out);
  if (!check.marked) throw new Error('写入后读回校验失败，未生成文件。');
  return { bytes: out, kind, changed: true, xml };
}

function fmtSize(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

const kindLabel = (kind) => kind === 'jpeg' ? 'JPEG' : kind === 'png' ? 'PNG' : '未知';

function resultCard(state) {
  if (!state.bytes) {
    return `<div class="result-card panel"><div class="result-head"><span class="eyebrow">检查结果</span><span class="result-badge">等待图片</span></div>
      <p class="result-note">选择一张 JPEG 或 PNG 图片，工具会读取文件中的 XMP 元数据，检查是否已经包含 <code>${MARK}</code>。</p>
      <div class="result-grid"><div><span>写入字段</span><b>XMP dc:subject</b><small>IPTC 兼容关键字</small></div><div><span>处理位置</span><b>浏览器本地</b><small>文件不会上传</small></div></div></div>`;
  }
  if (state.error) {
    return `<div class="result-card panel result-error" role="alert"><div class="result-head"><span class="eyebrow">检查结果</span><span class="result-badge danger">无法处理</span></div>
      <p class="error-msg">${esc(state.error)}</p><p class="result-note">请换一张 JPEG/PNG，或先用支持 IPTC/XMP 的编辑器另存后再试。</p></div>`;
  }
  const marked = state.marked;
  const badge = marked ? '<span class="result-badge ok">已含标识</span>' : '<span class="result-badge warn">未写入标识</span>';
  const note = state.changed
    ? '已写入 XMP 并通过读回校验。下载后请再用支持 IPTC 的编辑器核对一次，确认上传到 Amazon 的文件没有被其他软件改写元数据。'
    : marked
      ? '文件已经在 dc:subject 中包含 contains-synthetic-performer。可以直接下载原文件；如需重新生成，请先清空。'
      : '当前文件还没有该关键字。点击「写入标识」后，工具会在 XMP 的 dc:subject 中添加关键字，并读回校验。';
  return `<div class="result-card panel">
    <div class="result-head"><span class="eyebrow">检查结果</span>${badge}</div>
    <div class="result-hero"><span>文件类型</span><strong class="num">${kindLabel(state.kind)}</strong><p>${esc(state.name)} · ${fmtSize(state.bytes.length)}</p></div>
    <div class="result-grid">
      <div><span>dc:subject</span><b>${marked ? '已包含' : '未包含'}</b><small>${MARK}</small></div>
      <div><span>XMP 元数据</span><b>${state.hasXmp ? '已检测到' : '未检测到'}</b><small>${state.hasXmp ? '保留原有字段' : '将新建 XMP 包'}</small></div>
    </div>
    <p class="result-note">${note}</p>
    <p class="result-foot">只处理图片文件，不修改画面；不替代 Amazon 的最终审核。</p>
  </div>`;
}

export function renderImageMark(root) {
  root.innerHTML = `<div class="page toolkit-page">
    ${toolHead('image', 'AI 人像图片标识', '给含 AI 生成人物的商品图写入 Amazon 要求的 XMP 关键字 contains-synthetic-performer，并读回校验。文件只在你的浏览器里处理，不会上传服务器。')}
    <div class="tool-layout">
      <section class="panel tool-form-panel">
        <div class="panel-head"><div><span class="eyebrow">Upload</span><h2>选择图片</h2></div>
          <div class="tool-form-actions"><button type="button" class="btn btn-sm btn-ghost" id="im-reset">清空</button></div></div>
        <label class="upload-drop" for="im-file">${ic('upload')}<b>选择 JPEG 或 PNG 图片</b><small>支持 .jpg / .jpeg / .png，最大 30 MB；本地读取，不上传</small>
          <input id="im-file" type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png">
        </label>
        <div id="im-preview" class="im-preview" hidden><img id="im-img" alt="待处理图片预览"></div>
        <div class="tool-actions">
          <button type="button" class="btn btn-gold" id="im-apply" disabled>${ic('shield')}写入标识</button>
          <button type="button" class="btn" id="im-download" disabled>${ic('download')}下载已标识图片</button>
        </div>
        <p id="im-status" class="import-status" role="status" aria-live="polite">还没有选择图片。</p>
        <p class="panel-note">写入的是文件元数据，不会改变图片内容；如果图片已经含标识，工具不会重复写入。</p>
      </section>
      <div id="im-result" class="tool-result" aria-live="polite">${resultCard({})}</div>
    </div>
    <section class="panel tool-rule-card">
      <div class="section-head"><div><span class="eyebrow">When to label</span><h2>什么时候需要标</h2></div><a class="text-link" href="https://sellercentral.amazon.com/help/hub/reference/external/G1881?locale=zh-CN" target="_blank" rel="noopener">官方图片指南 ${ic('external')}</a></div>
      <div class="rule-grid">
        <div><h3>需要标识</h3><ul><li>商品图片、A+ 等面向买家的媒体中，包含<strong>照片级逼真、完全由 AI 生成的人物</strong>（不是基于真人）。</li><li>人物可能只露出部分身体，只要属于上述合成人物，也按官方要求判断。</li></ul></div>
        <div><h3>通常不需要</h3><ul><li>真实人物，即使图片经过 AI 修图或美化。</li><li>电影、游戏等作品中的角色；非人物主体；非照片级逼真的插画/卡通；画面中没有人物。</li></ul></div>
      </div>
      <p class="panel-note">Amazon 官方说明：在支持 IPTC 的元数据编辑器中，把关键字 <code>${MARK}</code> 加入文件的 XMP <code>dc:subject</code> 字段；A+ 上传时也可以在 A+ Content Manager 勾选 “AI-generated people”。两种方式按官方说明二选一，具体以 Seller Central 当前页面为准。</p>
    </section>
    ${formulaPanel(`<p><b>写入位置：</b>JPEG 的 APP1 XMP 段或 PNG 的 iTXt（<code>XML:com.adobe.xmp</code>）块，字段为 <code>dc:subject</code> 的 <code>rdf:Bag</code>，关键字为 <code>${MARK}</code>。</p>
      <p><b>已有 XMP：</b>工具会保留原有字段，只追加关键字；如果已有 <code>dc:subject</code> 但没有该关键字，会追加到原 Bag 中。无法解析的 XMP 会报错，不会强行改写。</p>
      <p><b>边界：</b>只支持 JPEG/PNG；不支持压缩 XMP 的 PNG；不处理视频。Amazon 可能更新字段、适用范围与生效时间，请以 Seller Central 当前页面与 A+ 上传界面为准。本工具不提供法律意见。</p>
      <p><b>隐私：</b>读取、写入、预览与下载都在浏览器本地完成；不上传文件、不记录文件名、不保存到服务器。</p>`)}
  ${toolClose()}</div>`;

  const fileInput = root.querySelector('#im-file');
  const applyBtn = root.querySelector('#im-apply');
  const downloadBtn = root.querySelector('#im-download');
  const resetBtn = root.querySelector('#im-reset');
  const statusEl = root.querySelector('#im-status');
  const resultEl = root.querySelector('#im-result');
  const preview = root.querySelector('#im-preview');
  const img = root.querySelector('#im-img');
  let state = { bytes: null, name: '', kind: '', marked: false, changed: false, hasXmp: false, error: '', outBytes: null, outName: '', previewUrl: '' };

  const setStatus = (text, kind = '') => { statusEl.textContent = text; statusEl.className = `import-status ${kind}`; };
  const draw = () => { resultEl.innerHTML = resultCard(state); };
  const revokePreview = () => { if (state.previewUrl) { URL.revokeObjectURL(state.previewUrl); state.previewUrl = ''; } };
  const reset = () => {
    revokePreview();
    state = { bytes: null, name: '', kind: '', marked: false, changed: false, hasXmp: false, error: '', outBytes: null, outName: '', previewUrl: '' };
    fileInput.value = '';
    preview.hidden = true;
    img.removeAttribute('src');
    applyBtn.disabled = true;
    downloadBtn.disabled = true;
    setStatus('还没有选择图片。');
    draw();
  };

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    if (file.size > 30 * 1024 * 1024) {
      state = { bytes: null, name: file.name, kind: '', marked: false, changed: false, hasXmp: false, error: '文件超过 30 MB，浏览器本地处理可能不稳定。', outBytes: null, outName: '', previewUrl: '' };
      preview.hidden = true; applyBtn.disabled = true; downloadBtn.disabled = true;
      setStatus('文件过大，未读取。', 'error'); draw(); return;
    }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const info = inspectImage(bytes);
      revokePreview();
      state = { bytes, name: file.name, kind: info.kind, marked: info.marked, changed: false, hasXmp: info.hasXmp, error: info.error, outBytes: info.marked ? bytes : null, outName: file.name, previewUrl: '' };
      if (info.kind) {
        state.previewUrl = URL.createObjectURL(new Blob([bytes], { type: info.kind === 'jpeg' ? 'image/jpeg' : 'image/png' }));
        img.src = state.previewUrl;
        preview.hidden = false;
      } else {
        preview.hidden = true;
      }
      applyBtn.disabled = !info.kind || info.marked || !!info.error;
      downloadBtn.disabled = !info.marked || !!info.error;
      if (info.error) setStatus(info.error, 'error');
      else if (info.marked) setStatus('检测到文件已含 contains-synthetic-performer，可直接下载。', 'success');
      else setStatus('已读取文件，尚未写入标识。', '');
      draw();
    } catch (e) {
      state = { bytes: null, name: file.name, kind: '', marked: false, changed: false, hasXmp: false, error: e.message || '读取文件失败。', outBytes: null, outName: '', previewUrl: '' };
      preview.hidden = true; applyBtn.disabled = true; downloadBtn.disabled = true;
      setStatus('读取文件失败。', 'error'); draw();
    }
  });

  applyBtn.addEventListener('click', () => {
    if (!state.bytes || state.error) return;
    try {
      const res = addMarker(state.bytes);
      const check = inspectImage(res.bytes);
      if (!check.marked) throw new Error('写入后读回校验失败。');
      const ext = res.kind === 'jpeg' ? (state.name.toLowerCase().endsWith('.jpeg') ? '.jpeg' : '.jpg') : '.png';
      const base = state.name.replace(/\.[^.]+$/, '') || 'image';
      state = { ...state, marked: true, changed: res.changed, hasXmp: check.hasXmp, outBytes: res.bytes, outName: `${base}-ai-marked${ext}`, error: '' };
      applyBtn.disabled = true;
      downloadBtn.disabled = false;
      setStatus(res.changed ? '已写入 dc:subject，并通过读回校验。' : '文件已含标识，无需重复写入。', 'success');
      draw();
    } catch (e) {
      state = { ...state, error: e.message || '写入失败。' };
      applyBtn.disabled = true;
      downloadBtn.disabled = true;
      setStatus('写入失败，未生成文件。', 'error');
      draw();
    }
  });

  downloadBtn.addEventListener('click', () => {
    if (!state.outBytes) return;
    const blob = new Blob([state.outBytes], { type: state.kind === 'jpeg' ? 'image/jpeg' : 'image/png' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = state.outName || 'ai-marked-image';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    setStatus(`已触发下载：${state.outName}`, 'success');
  });

  resetBtn.addEventListener('click', reset);
  reset();
}
