/* reader.js —— 全屏阅读/对照器：原文 PDF ⇄ 中文译文 PDF 并排、缩放、高亮、批注
   依赖 index.html 里的 window.pdfjsLib 与 window.ymFile。数据存 localStorage：ym_ann_<workId> */
(function () {
  'use strict';
  const ZOOMS = [0.5, 0.67, 0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.5, 3];
  const COLORS = { y: '#ffe066', g: '#9be89b', b: '#9ecbff', p: '#ffa8d0' };
  const COLOR_ZH = { y: '黄', g: '绿', b: '蓝', p: '粉' };
  const STEP = 24;

  let R = null; // 当前阅读器状态

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function uid() { return 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function tip(msg) { try { if (typeof toast === 'function') toast(msg); } catch (e) {} }
  function toU8(d) {
    if (!d) return null;
    if (d instanceof Uint8Array) return d;
    if (d instanceof ArrayBuffer) return new Uint8Array(d);
    if (d.data) {
      if (d.data instanceof Uint8Array) return d.data;
      if (d.data instanceof ArrayBuffer) return new Uint8Array(d.data);
    }
    try { return new Uint8Array(d); } catch (e) { return null; }
  }

  function annKey(id) { return 'ym_ann_' + id; }
  function loadAnn(id) {
    try {
      const o = JSON.parse(localStorage.getItem(annKey(id)) || '{}') || {};
      return { h: Array.isArray(o.h) ? o.h : [], n: Array.isArray(o.n) ? o.n : [] };
    } catch (e) { return { h: [], n: [] }; }
  }
  function saveAnn() {
    if (!R) return;
    try { localStorage.setItem(annKey(R.id), JSON.stringify(R.ann)); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('ym-ann-changed', { detail: { id: R.id } })); } catch (e) {}
  }

  function injectCSS() {
    if (document.getElementById('ymrdr-css')) return;
    const st = document.createElement('style');
    st.id = 'ymrdr-css';
    st.textContent = [
      '#ymrdr{position:fixed;inset:0;z-index:880;background:var(--bg);color:var(--text);display:flex;flex-direction:column;font-size:12.5px}',
      '#ymrdrBar{display:flex;align-items:center;gap:6px;padding:6px 10px;border-bottom:1px solid var(--line);background:var(--panel);flex-wrap:wrap}',
      '#ymrdrBar .rdrTtl{font-weight:700;font-size:13px;max-width:34vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-right:6px}',
      '#ymrdrBar button{font:inherit;font-size:12px;padding:2px 8px;border:1px solid var(--line);background:var(--panel);color:var(--text);border-radius:5px;cursor:pointer}',
      '#ymrdrBar button:hover{background:var(--hover)}',
      '#ymrdrBar button.on{background:var(--accent);color:var(--afg,#fff);border-color:var(--accent)}',
      '#ymrdrBar button:disabled{opacity:.45;cursor:default}',
      '#ymrdrBody{flex:1;display:flex;min-height:0}',
      '.rdrCol{flex:1;display:flex;flex-direction:column;min-width:0;border-right:1px solid var(--line)}',
      '.rdrCol:last-of-type{border-right:none}',
      '.rdrChdr{font-size:11.5px;font-weight:700;color:var(--muted);padding:3px 10px;border-bottom:1px solid var(--line);background:var(--panel);flex:none}',
      '.rdrScroll{flex:1;overflow:auto;padding:8px;background:var(--bg);position:relative}',
      '.rdrPg{position:relative;margin:0 auto 10px;box-shadow:0 1px 5px rgba(0,0,0,.18);background:#fff}',
      '.rdrPg canvas{display:block;width:100%;height:100%}',
      '.rdrPg.need{background:repeating-linear-gradient(45deg,#f3f4f6,#f3f4f6 12px,#eceff3 12px,#eceff3 24px)}',
      '.rdrPgTip{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#9ca3af;font-size:12px;pointer-events:none}',
      '.rdrOv{position:absolute;inset:0;overflow:hidden}',
      '.rdrHl{position:absolute;border-radius:3px;mix-blend-mode:multiply;cursor:pointer;border:1px solid rgba(0,0,0,.15)}',
      'html[data-theme="dark"] .rdrHl{mix-blend-mode:normal;opacity:.55}',
      '.rdrHl.sel{outline:2px solid var(--accent)}',
      '.rdrNt{position:absolute;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:4px 4px 4px 0;background:#f59e0b;color:#fff;font-size:11px;line-height:20px;text-align:center;cursor:pointer;box-shadow:0 1px 3px rgba(0,0,0,.3);user-select:none}',
      '.rdrNt.has{background:#d97706}',
      '#ymrdrScrollL.hl #ymrdrScrollL{cursor:crosshair}',
      '.rdrScroll.tool-hl .rdrPg{cursor:crosshair}',
      '.rdrScroll.tool-note .rdrPg{cursor:cell}',
      '#ymrdrProg{display:none;flex:none;padding:5px 10px;border-top:1px solid var(--line);background:var(--panel);font-size:11px;color:var(--text)}',
      '#ymrdrProg .lab{display:flex;justify-content:space-between;margin-bottom:3px}',
      '#ymrdrProg .bar{height:8px;border-radius:4px;background:rgba(127,127,127,.25);overflow:hidden}',
      '#ymrdrProg .fill{height:100%;width:0%;border-radius:4px;background:var(--accent);transition:width .25s}',
      '#ymrdrStatus{font-size:11px;color:var(--muted);padding:2px 10px;border-top:1px solid var(--line);background:var(--panel);flex:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '#ymrdrPanel{width:270px;flex:none;border-left:1px solid var(--line);background:var(--panel);display:none;flex-direction:column;min-height:0}',
      '#ymrdrPanel.on{display:flex}',
      '#ymrdrPanel .ph{padding:6px 10px;font-weight:700;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center}',
      '#ymrdrList{flex:1;overflow:auto;padding:6px}',
      '.rdrAnn{border:1px solid var(--line);border-radius:6px;padding:5px 7px;margin-bottom:6px;cursor:pointer;background:var(--panel)}',
      '.rdrAnn:hover{background:var(--hover)}',
      '.rdrAnn .m{font-size:11px;color:var(--muted);display:flex;gap:6px;align-items:center}',
      '.rdrAnn .dot{width:10px;height:10px;border-radius:2px;display:inline-block;flex:none}',
      '.rdrAnn .tx{font-size:12px;margin-top:2px;white-space:pre-wrap;word-break:break-word}',
      '.rdrAnn .q{font-size:11px;color:var(--muted);margin-top:2px;max-height:42px;overflow:hidden}',
      '.rdrAnn .del{float:right;font-size:11px;color:#b91c1c;cursor:pointer;padding:0 3px}',
      '#ymrdrEdit{position:fixed;z-index:890;background:var(--panel);border:1px solid var(--line);border-radius:8px;box-shadow:0 6px 24px rgba(0,0,0,.25);padding:8px;width:270px;display:none}',
      '#ymrdrEdit textarea{width:100%;height:64px;font:inherit;font-size:12px;border:1px solid var(--line);border-radius:5px;background:var(--bg);color:var(--text);padding:4px 6px;resize:vertical}',
      '#ymrdrEdit .row{display:flex;align-items:center;gap:6px;margin-top:6px;flex-wrap:wrap}',
      '#ymrdrEdit .sw{width:16px;height:16px;border-radius:4px;border:1px solid rgba(0,0,0,.25);cursor:pointer;display:inline-block}',
      '#ymrdrEdit .sw.on{outline:2px solid var(--accent)}',
      '#ymrdrEdit button{font:inherit;font-size:12px;padding:2px 9px;border:1px solid var(--line);background:var(--panel);color:var(--text);border-radius:5px;cursor:pointer}',
      '#ymrdrEdit button.pri{background:var(--accent);color:var(--afg,#fff);border-color:var(--accent)}',
      '#ymrdrEdit .hint{font-size:11px;color:var(--muted);margin-bottom:4px;max-height:44px;overflow:hidden}',
      '.rdrTxt{padding:10px 16px 40px;line-height:1.85;font-family:"Times New Roman","SimSun","宋体",serif;color:var(--text);max-width:880px;margin:0 auto}',
      '.rdrTxtPg{margin-bottom:14px;border-bottom:1px dashed var(--line);padding-bottom:12px}',
      '.rdrTxtLbl{font-size:11px;color:var(--muted);margin-bottom:6px}',
      '.rdrTxtP{margin:0 0 .6em;text-align:justify;white-space:pre-wrap;word-break:break-word}',
      '#ymrdrSelBtn{position:fixed;z-index:895;display:none;font:inherit;font-size:12px;padding:2px 7px;border-radius:6px;border:1px solid var(--accent);background:var(--accent);color:var(--afg,#fff);cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}',
      '#ymrdrTrPop{position:fixed;z-index:896;display:none;max-width:360px;max-height:44vh;overflow:auto;background:var(--panel);border:1px solid var(--line);border-radius:8px;box-shadow:0 8px 26px rgba(0,0,0,.28);padding:8px 10px;font-size:12.5px;line-height:1.6;white-space:pre-wrap;color:var(--text)}',
      '#ymrdrTrPop .h{font-size:11px;color:var(--muted);margin-bottom:4px}',
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ===================== 打开 / 关闭 ===================== */

  async function open(opts) {
    const o = opts || {};
    if (R) close(true);
    injectCSS();
    const id = String(o.id || 'local');
    R = {
      id,
      title: o.title || '阅读器',
      zoom: 1,
      tool: 'select',
      color: 'y',
      sync: true,
      compare: false,
      ann: loadAnn(id),
      cols: { L: null, R: null },
      selAnn: null,
      syncGuard: false,
      hasOrig: false,
      hasZh: false,
      zhMode: 'pdf',
      zhText: null,
      zhTextTok: 0,
      undo: [],
      busyTr: false,
      onTranslate: (typeof o.onTranslate === 'function') ? o.onTranslate : null,
      zhPath: (o.zh && o.zh.path) ? o.zh.path : '',
      preferZh: !!o.preferZh,
      fs: (function(){ try { const v = parseInt(localStorage.getItem('ym_rdr_fs') || '15', 10); return (v >= 11 && v <= 28) ? v : 15; } catch (e) { return 15; } })(),
    };
    buildDOM();
    document.getElementById('ymrdrTitle').textContent = R.title;
    bindBar();

    // 载入原文
    const origSrc = o.orig && (o.orig.path || o.orig.url) ? o.orig : null;
    const zhSrc = o.zh && (o.zh.path || o.zh.url) ? o.zh : null;
    status('正在载入原文…');
    try {
      let bytes = null;
      if (origSrc) bytes = await bytesOf(origSrc);
      if (!bytes && zhSrc) { // 只有译文：把它当主列
        bytes = await bytesOf(zhSrc);
        if (bytes) { R.hasZh = false; R.onlyZh = true; }
      }
      if (!bytes) throw new Error('没有可用的 PDF（原文和译文都取不到）');
      R.hasOrig = true;
      R.cols.L = await makeCol('L', bytes);
      if (zhSrc && !R.onlyZh) {
        status('正在载入译文…');
        try {
          const zb = await bytesOf(zhSrc);
          if (zb) { R.cols.R = await makeCol('R', zb); R.hasZh = true; }
        } catch (e) { R.hasZh = false; }
      }
    } catch (e) {
      status('打开没成：' + ((e && e.message) || e));
      return;
    }
    const btnCmp = document.getElementById('ymrdrCmp');
    btnCmp.disabled = !(R.hasZh || R.onTranslate);
    btnCmp.title = R.hasZh ? '原文与译文并排对照' : (R.onTranslate ? '还没有译文：点这里现场整篇翻译并并排对照' : '这篇还没有译文 PDF');
    paintZhMode();
    if (R.hasZh && o.compare !== false) { if (R.preferZh) R.zhMode = 'text'; setCompare(true); }
    else layout();
    // 恢复上次这个窗口的缩放 / 双语模式 / 字号
    try {
      const vv = JSON.parse(localStorage.getItem('ym_rdr_view_' + R.id) || 'null');
      if (vv && vv.zoom && vv.zoom >= 0.5 && vv.zoom <= 3) { R.zoom = vv.zoom; }
      if (vv && vv.fs && vv.fs >= 11 && vv.fs <= 28) R.fs = vv.fs;
      if (vv && (vv.zhMode === 'text' || vv.zhMode === 'pdf')) R.zhMode = vv.zhMode;
      if (R.zoom !== 1 || (vv && vv.zhMode)) layout();
    } catch (e) {}
    renderAnnList();
    status();
  }

  function close(silent) {
    if (!R) return;
    try { saveAnn(); localStorage.setItem('ym_rdr_view_' + R.id, JSON.stringify({ zoom: R.zoom, zhMode: R.zhMode, fs: R.fs, at: Date.now() })); } catch (e) {}
    const cb = R.onClose;
    try { document.getElementById('ymrdr') && document.getElementById('ymrdr').remove(); } catch (e) {}
    try { document.getElementById('ymrdrEdit') && document.getElementById('ymrdrEdit').remove(); } catch (e) {}
    try { if (window._ymrdrProgTimer) { clearInterval(window._ymrdrProgTimer); window._ymrdrProgTimer = null; } } catch (e) {}
    R = null;
    if (!silent && typeof cb === 'function') { try { cb(); } catch (e) {} }
  }

  async function bytesOf(src) {
    if (!src) return null;
    if (src.path && window.ymFile && window.ymFile.read) {
      const r = await window.ymFile.read(src.path);
      if (r && r.ok && r.data) return toU8(r.data);
    }
    if (src.url && window.ymFile && window.ymFile.fetchBytes) {
      const r = await window.ymFile.fetchBytes(src.url);
      if (r && r.ok && r.data) return toU8(r.data);
    }
    return null;
  }

  /* ===================== DOM ===================== */

  function buildDOM() {
    const d = document.createElement('div');
    d.id = 'ymrdr';
    d.innerHTML = ''
      + '<div id="ymrdrBar">'
      + '<button id="ymrdrBack" title="返回（批注已自动保存）">← 返回</button>'
      + '<span class="rdrTtl" id="ymrdrTitle"></span>'
      + '<button id="ymrdrUndo" title="撤销上一步批注/高亮改动">↶ 撤销</button>'
      + '<button id="ymrdrSave" title="保存批注、缩放、字号">💾 保存</button>'
      + '<button id="ymrdrZhSave" title="把译文 PDF 另存到自选位置" style="display:none">⬇ 另存译文…</button>'
      + '<button id="ymrdrZoomOut" title="缩小 (Ctrl+滚轮 / -)">−</button>'
      + '<span id="ymrdrZoomPct" style="min-width:38px;text-align:center">100%</span>'
      + '<button id="ymrdrZoomIn" title="放大 (Ctrl+滚轮 / =)">+</button>'
      + '<button id="ymrdrZoomFit" title="适应栏宽 100%">适应</button>'
      + '<span style="width:1px;height:16px;background:var(--line);margin:0 4px"></span>'
      + '<button id="ymrdrCmp" title="原文与译文并排对照">📖 对照译文</button>'
      + '<button id="ymrdrZhPdf" title="译文按 PDF 原样显示">译文PDF</button>'
      + '<button id="ymrdrZhTxt" title="译文按文本显示，可自定义字号">译文文本</button>'
      + '<span id="ymrdrFsBox" style="display:none;align-items:center;gap:4px"><button id="ymrdrFsDown" title="译文文本字号减小">A−</button><span id="ymrdrFsVal" style="min-width:34px;text-align:center">15px</span><button id="ymrdrFsUp" title="译文文本字号加大">A+</button></span>'
      + '<button id="ymrdrSync" class="on" title="两侧按比例同步滚动">↕ 同步滚动</button>'
      + '<span style="width:1px;height:16px;background:var(--line);margin:0 4px"></span>'
      + '<button id="ymrdrToolSel" class="on" title="选择 / 点开已有批注">✏ 指针</button>'
      + '<button id="ymrdrToolHl" title="高亮：在页面上拖出矩形">▭ 高亮</button>'
      + '<button id="ymrdrToolNote" title="批注：点页面插一条笔记">📌 批注</button>'
      + '<span id="ymrdrColors" style="display:inline-flex;gap:4px;align-items:center">'
      + Object.keys(COLORS).map(k => '<span class="rdrSw" data-c="' + k + '" title="高亮颜色：' + COLOR_ZH[k] + '" style="display:inline-block;width:15px;height:15px;border-radius:4px;border:1px solid rgba(0,0,0,.2);cursor:pointer;background:' + COLORS[k] + '"></span>').join('')
      + '</span>'
      + '<span style="width:1px;height:16px;background:var(--line);margin:0 4px"></span>'
      + '<button id="ymrdrListBtn" title="批注列表">📑 批注 <b id="ymrdrAnnN">0</b></button>'
      + '<button id="ymrdrExport" title="导出批注为 Markdown">⬇ 导出批注</button>'
      + '<button id="ymrdrClose" style="margin-left:auto" title="关闭 (Esc)">✕ 关闭</button>'
      + '</div>'
      + '<div id="ymrdrBody">'
      + '<div class="rdrCol" id="ymrdrColL"><div class="rdrChdr" id="ymrdrHdrL">原文 PDF</div><div class="rdrScroll" id="ymrdrScrollL"></div></div>'
      + '<div class="rdrCol" id="ymrdrColR" style="display:none"><div class="rdrChdr" id="ymrdrHdrR">中文译文 PDF</div><div class="rdrScroll" id="ymrdrScrollR"></div></div>'
      + '<div id="ymrdrPanel"><div class="ph"><span>批注与高亮</span><span id="ymrdrPanelClose" style="cursor:pointer;color:var(--muted)">✕</span></div><div id="ymrdrList"></div></div>'
      + '</div>'
      + '<div id="ymrdrProg"><div class="lab"><span id="ymrdrProgTxt"></span><span id="ymrdrProgPct"></span></div><div class="bar"><div class="fill" id="ymrdrProgFill"></div></div></div>'
      + '<div id="ymrdrStatus"></div>'
      + '<button id="ymrdrSelBtn" title="翻译选中的词/句">译</button>'
      + '<div id="ymrdrTrPop"></div>';
    document.body.appendChild(d);

    const ed = document.createElement('div');
    ed.id = 'ymrdrEdit';
    ed.innerHTML = '<div class="hint" id="ymrdrEditQ"></div><textarea id="ymrdrEditTx" placeholder="写点批注（可留空）…"></textarea>'
      + '<div class="row"><span id="ymrdrEditSw"></span><span style="flex:1"></span>'
      + '<button id="ymrdrEditTr" title="把上面摘录的文字译成中文">译</button>'
      + '<button id="ymrdrEditDel">删除</button><button id="ymrdrEditCancel">取消</button><button class="pri" id="ymrdrEditSave">保存</button></div>';
    document.body.appendChild(ed);

    // 颜色点
    document.querySelectorAll('#ymrdrColors .rdrSw').forEach(el => {
      el.onclick = () => { R.color = el.dataset.c; paintColorChips(); };
    });
    paintColorChips();
    bindTranslate();
    document.addEventListener('keydown', onKey);
    // 全文翻译进度条：轮询 window._trProg（index.html 的 pdfFullTranslate 写）
    if (window._ymrdrProgTimer) clearInterval(window._ymrdrProgTimer);
    window._ymrdrProgTimer = setInterval(() => {
      const box = document.getElementById('ymrdrProg'); if (!box) return;
      const p = window._trProg;
      if (!p || (Date.now() - (p.at || 0)) > 4000 || p.pct == null) { if (box.style.display !== 'none') box.style.display = 'none'; return; }
      box.style.display = 'block';
      const t = document.getElementById('ymrdrProgTxt'), pc = document.getElementById('ymrdrProgPct'), fi = document.getElementById('ymrdrProgFill');
      if (t) t.textContent = p.label || '正在翻译…';
      if (pc) pc.textContent = (p.pct >= 100 || p.pct <= 0) ? '' : (p.pct + '%');
      if (fi) fi.style.width = Math.max(2, Math.min(100, p.pct)) + '%';
    }, 300);
  }

  /* ===================== 划词翻译 / 生词本 ===================== */
  function _gloss() { try { return String(localStorage.getItem('ym_gloss') || '').trim(); } catch (e) { return ''; } }
  async function _askAI(sys, user) {
    try {
      const c = (typeof aiCfg === 'function') ? aiCfg() : null;
      if (!c || !c.base || !c.model) return { ok: false, error: '还没配 AI 接口：设置 → AI 翻译接口' };
      if (!(window.ymAI && window.ymAI.chat)) return { ok: false, error: '这个版本没带 AI 通道' };
      const r = await window.ymAI.chat({ base: c.base, key: c.key, model: c.model, messages: [{ role: 'system', content: sys }, { role: 'user', content: user }] });
      if (r && r.ok) return { ok: true, text: String(r.text || '') };
      return { ok: false, error: (r && r.error) || '接口没回' };
    } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  }
  function _wordSave(en, zh) {
    try {
      const arr = JSON.parse(localStorage.getItem('ym_words') || '[]') || [];
      const k = String(en || '').slice(0, 300);
      const i = arr.findIndex(x => x && x.en === k);
      if (i >= 0) arr.splice(i, 1);
      arr.push({ en: k, zh: String(zh || '').slice(0, 400), at: Date.now() });
      while (arr.length > 200) arr.shift();
      localStorage.setItem('ym_words', JSON.stringify(arr));
    } catch (e) {}
  }
  function _popShow(html, x, y) {
    const p = document.getElementById('ymrdrTrPop'); if (!p) return;
    p.innerHTML = html; p.style.display = 'block';
    p.style.left = Math.max(8, Math.min(window.innerWidth - 372, x)) + 'px';
    p.style.top = Math.max(50, Math.min(window.innerHeight - 220, y)) + 'px';
  }
  function _popHide() { const p = document.getElementById('ymrdrTrPop'); if (p) p.style.display = 'none'; }
  async function translateText(txt, x, y) {
    const t = String(txt || '').trim().slice(0, 800);
    if (!t) return;
    const g = _gloss();
    _popShow('<div class="h">翻译中…</div>' + esc(t.slice(0, 160)), x, y);
    const r = await _askAI('你是学术英语助手。把用户给的片段（英文或中英混排）译成简体中文，并给出生词/术语的简明释义；只输出中文译文与释义，不要客套。'
      + (g ? ('\n\n术语表（优先按此译法，原文=中文）：\n' + g.slice(0, 1500)) : ''), t);
    if (r && r.ok) {
      const out = String(r.text || '').trim().replace(/^<think>[\s\S]*?<\/think>\s*/i, '');
      _popShow('<div class="h">原文：' + esc(t.slice(0, 120)) + '</div>' + esc(out), x, y);
      _wordSave(t, out);
    } else {
      _popShow('<div class="h">没译成：' + esc((r && r.error) || '未知原因') + '</div>' + esc(t.slice(0, 120)), x, y);
    }
  }
  function bindTranslate() {
    const btn = document.getElementById('ymrdrSelBtn');
    if (btn) btn.onclick = () => {
      const t = btn.dataset.txt || '';
      const b = btn.getBoundingClientRect();
      btn.style.display = 'none';
      translateText(t, b.left - 40, b.top - 20);
    };
    const edTr = document.getElementById('ymrdrEditTr');
    if (edTr) edTr.onclick = () => {
      const q = (R && R.editTarget && R.editTarget.q) || '';
      const b = edTr.getBoundingClientRect();
      if (!q) { try { tip('这条没有摘录文字（先在「▭ 高亮」拖框选中区域，再点评注里的「译」）'); } catch (e) {} return; }
      translateText(q, b.left - 120, b.bottom + 8);
    };
    if (window._ymrdrTrBound) return;
    window._ymrdrTrBound = true;
    document.addEventListener('mouseup', () => {
      setTimeout(() => {
        if (!R) return;
        const bb = document.getElementById('ymrdrSelBtn');
        if (!bb) return;
        const sel = window.getSelection ? window.getSelection() : null;
        const txt = sel ? String(sel.toString() || '').trim() : '';
        if (!txt || txt.length < 2) { bb.style.display = 'none'; return; }
        const node = sel.anchorNode && (sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode);
        if (!node || !node.closest || !node.closest('#ymrdr')) { bb.style.display = 'none'; return; }
        try {
          const rg = sel.getRangeAt(0).getBoundingClientRect();
          bb.style.display = 'block';
          bb.style.left = Math.max(8, Math.min(window.innerWidth - 46, rg.left + rg.width / 2 - 14)) + 'px';
          bb.style.top = Math.max(56, rg.top - 30) + 'px';
          bb.dataset.txt = txt.slice(0, 800);
        } catch (e) { bb.style.display = 'none'; }
      }, 10);
    });
    document.addEventListener('mousedown', e => {
      const p = document.getElementById('ymrdrTrPop');
      if (p && p.style.display === 'block' && !p.contains(e.target)) _popHide();
    });
  }

  function paintColorChips() {
    document.querySelectorAll('#ymrdrColors .rdrSw').forEach(el => {
      el.style.outline = el.dataset.c === R.color ? '2px solid var(--accent)' : 'none';
      el.style.outlineOffset = '1px';
    });
  }

  function paintEditChips() {
    const box = document.getElementById('ymrdrEditSw');
    if (!box) return;
    const cur = R.editTarget ? R.editTarget.c : null;
    box.innerHTML = Object.keys(COLORS).map(c => '<span class="sw' + (c === cur ? ' on' : '') + '" data-c="' + c + '" style="background:' + COLORS[c] + '"></span>').join('');
    box.querySelectorAll('.sw').forEach(el => el.onclick = () => {
      if (!R.editTarget) return;
      R.editTarget.c = el.dataset.c;
      paintEditChips();
    });
  }

  function bindBar() {
    document.getElementById('ymrdrClose').onclick = () => close();
    document.getElementById('ymrdrBack').onclick = () => close();
    document.getElementById('ymrdrUndo').onclick = () => undoAnn();
    document.getElementById('ymrdrSave').onclick = () => saveAll();
    document.getElementById('ymrdrZhSave').onclick = async () => {
      if (!R) return;
      if (!R.zhPath) { try { tip('这个译文只有 PDF 缓存，没有文件路径'); } catch (e) {} return; }
      try {
        if (window.ymFile && window.ymFile.savePdfAs) {
          const r = await window.ymFile.savePdfAs({ src: R.zhPath, name: '译文-' + (R.title || 'paper').slice(0, 50).replace(/[\/:*?"<>|]+/g, '_') + '.pdf' });
          if (r && r.ok) { try { tip('译文已另存到：' + r.path); } catch (e) {} }
          else if (r && r.error) try { tip('另存失败：' + r.error); } catch (e) {}
        } else try { tip('这个版本没有另存通道'); } catch (e) {}
      } catch (e) { try { tip('另存失败：' + ((e && e.message) || e)); } catch (e2) {} }
    };
    document.getElementById('ymrdrZoomIn').onclick = () => stepZoom(1);
    document.getElementById('ymrdrZoomOut').onclick = () => stepZoom(-1);
    document.getElementById('ymrdrZoomFit').onclick = () => { R.zoom = 1; applyZoom(); };
    document.getElementById('ymrdrCmp').onclick = async () => {
      if (!R) return;
      if (R.hasZh) { setCompare(!R.compare); return; }
      if (!R.onTranslate) { try { tip('还没有译文：先回详情页点「全文翻译成中文 PDF」'); } catch (e) {} return; }
      if (R.busyTr) return;
      R.busyTr = true;
      status('还没有译文：正在整篇翻译（首次要几分钟，完成后自动并排显示）…');
      try {
        const res = await R.onTranslate();
        const zsrc = res && res.zh;
        if (!zsrc) { try { tip('翻译没成，看提示信息'); } catch (e) {} status(); return; }
        const zb = await bytesOf({ path: zsrc });
        if (!zb) { status('译文文件读不出来：' + zsrc); return; }
        R.zhText = null;
        R.zhPath = zsrc;
        R.cols.R = await makeCol('R', zb);
        R.hasZh = true;
        const btn = document.getElementById('ymrdrCmp');
        if (btn) { btn.disabled = false; btn.title = '原文与译文并排对照'; }
        R.busyTr = false;
        setCompare(true);
      } catch (e) {
        R.busyTr = false;
        status('翻译出错：' + ((e && e.message) || e));
      }
    };
    document.getElementById('ymrdrZhPdf').onclick = () => setZhMode('pdf');
    document.getElementById('ymrdrZhTxt').onclick = () => setZhMode('text');
    document.getElementById('ymrdrFsUp').onclick = () => changeFs(1);
    document.getElementById('ymrdrFsDown').onclick = () => changeFs(-1);
    document.getElementById('ymrdrSync').onclick = () => {
      R.sync = !R.sync;
      document.getElementById('ymrdrSync').classList.toggle('on', R.sync);
    };
    document.getElementById('ymrdrToolSel').onclick = () => setTool('select');
    document.getElementById('ymrdrToolHl').onclick = () => setTool('hl');
    document.getElementById('ymrdrToolNote').onclick = () => setTool('note');
    document.getElementById('ymrdrListBtn').onclick = () => document.getElementById('ymrdrPanel').classList.toggle('on');
    document.getElementById('ymrdrPanelClose').onclick = () => document.getElementById('ymrdrPanel').classList.remove('on');
    document.getElementById('ymrdrExport').onclick = () => exportAnn();
    ['L', 'R'].forEach(side => {
      const sc = document.getElementById('ymrdrScroll' + side);
      sc.addEventListener('scroll', () => onScroll(side), { passive: true });
      sc.addEventListener('wheel', onWheel, { passive: false });
    });
    const ed = document.getElementById('ymrdrEdit');
    document.getElementById('ymrdrEditCancel').onclick = closeEdit;
    document.getElementById('ymrdrEditDel').onclick = () => {
      if (R.editTarget) { removeAnn(R.editTarget); closeEdit(); }
    };
    document.getElementById('ymrdrEditSave').onclick = () => {
      if (!R.editTarget) { closeEdit(); return; }
      const tx = document.getElementById('ymrdrEditTx').value.trim();
      const t = R.editTarget;
      pushUndo();
      if (t.kind === 'n') { if (!tx) { removeAnn(t); closeEdit(); return; } t.text = tx; }
      else { t.note = tx; }
      saveAnn(); repaintOverlays(); renderAnnList(); updateAnnN(); closeEdit();
    };
    // 阻止点击编辑器时跑到别处
    ed.addEventListener('mousedown', e => e.stopPropagation());
  }

  function pushUndo() {
    if (!R) return;
    try {
      R.undo.push(JSON.stringify(R.ann));
      if (R.undo.length > 40) R.undo.shift();
    } catch (e) {}
  }
  function undoAnn() {
    if (!R || !R.undo.length) { try { tip('没有可撤销的上一步'); } catch (e) {} return; }
    try {
      R.ann = JSON.parse(R.undo.pop());
      saveAnn(); repaintOverlays(); renderAnnList(); updateAnnN();
      try { tip('已撤销上一步'); } catch (e) {}
    } catch (e) {}
  }
  function saveAll() {
    if (!R) return;
    saveAnn();
    try { localStorage.setItem('ym_rdr_view_' + R.id, JSON.stringify({ zoom: R.zoom, zhMode: R.zhMode, fs: R.fs, at: Date.now() })); } catch (e) {}
    try { tip('已保存：批注 ' + (R.ann.h.length + R.ann.n.length) + ' 条，缩放 ' + Math.round(R.zoom * 100) + '%，字号 ' + R.fs + 'px'); } catch (e) {}
  }

  function setTool(t) {
    R.tool = t;
    document.getElementById('ymrdrToolSel').classList.toggle('on', t === 'select');
    document.getElementById('ymrdrToolHl').classList.toggle('on', t === 'hl');
    document.getElementById('ymrdrToolNote').classList.toggle('on', t === 'note');
    ['L', 'R'].forEach(side => {
      const sc = document.getElementById('ymrdrScroll' + side);
      if (sc) { sc.classList.toggle('tool-hl', t === 'hl'); sc.classList.toggle('tool-note', t === 'note'); }
    });
    if (t !== 'select') closeEdit();
  }

  function onKey(e) {
    if (!R) return;
    if (e.key === 'Escape') {
      const ed = document.getElementById('ymrdrEdit');
      if (ed && ed.style.display === 'block') { closeEdit(); e.preventDefault(); return; }
      close(); return;
    }
    if (e.ctrlKey || e.metaKey) {
      if (e.key === '+' || e.key === '=') { stepZoom(1); e.preventDefault(); }
      else if (e.key === '-') { stepZoom(-1); e.preventDefault(); }
      else if (e.key === '0') { R.zoom = 1; applyZoom(); e.preventDefault(); }
    }
  }

  function onWheel(e) {
    if (!R || !(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    const dir = e.deltaY < 0 ? 1 : -1;
    debounceZoom(dir);
  }
  let _zoomT = null, _zoomAcc = 0;
  function debounceZoom(dir) {
    _zoomAcc += dir;
    clearTimeout(_zoomT);
    _zoomT = setTimeout(() => {
      const steps = _zoomAcc; _zoomAcc = 0;
      if (!R) return;
      let z = R.zoom;
      for (let k = 0; k < Math.abs(steps); k++) z = nextZoom(z, steps > 0 ? 1 : -1);
      R.zoom = z; applyZoom();
    }, 120);
  }

  function status(msg) {
    const el = document.getElementById('ymrdrStatus');
    if (!el) return;
    if (msg) { el.textContent = msg; return; }
    if (!R) return;
    const p = [];
    if (R.cols.L) p.push('原文 ' + R.cols.L.doc.numPages + ' 页');
    if (R.cols.R) p.push('译文 ' + R.cols.R.doc.numPages + ' 页');
    p.push('缩放 ' + Math.round(R.zoom * 100) + '%');
    if (R.hasZh && R.zhMode === 'text') p.push('译文文本 字号 ' + R.fs + 'px（A−/A+ 调）');
    p.push('批注 ' + (R.ann.h.length + R.ann.n.length) + ' 条');
    p.push('高亮：拖矩形选区域；批注：点页面插笔记；点已有标记可写/改备注');
    el.textContent = p.join(' · ');
  }

  /* ===================== 列 / 文档 / 页面 ===================== */

  async function makeCol(side, bytes) {
    if (!window.pdfjsLib) throw new Error('pdf.js 没加载');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
    const doc = await window.pdfjsLib.getDocument({ data: bytes.slice(), wasmUrl: 'lib/wasm/', cMapUrl: 'lib/cmaps/', cMapPacked: true, standardFontDataUrl: 'lib/standard_fonts/' }).promise;
    const col = {
      side, doc, pages: [], limit: 0, tok: 0, io: null, pageW: 0,
      sc: document.getElementById('ymrdrScroll' + side),
    };
    return col;
  }

  function layout() {
    if (!R) return;
    const cmp = !!(R.compare && R.cols.R);
    const colR = document.getElementById('ymrdrColR');
    colR.style.display = cmp ? 'flex' : 'none';
    const txtMode = cmp && R.zhMode === 'text';
    const clearR = () => {
      if (!R.cols.R) return;
      if (R.cols.R.io) { try { R.cols.R.io.disconnect(); } catch (e) {} R.cols.R.io = null; }
      R.cols.R.tok++;
      R.cols.R.pages = []; R.cols.R.limit = 0;
      R.cols.R.sc.innerHTML = '';
    };
    if (!cmp) clearR();
    rebuildCol(R.cols.L);
    if (cmp) {
      if (txtMode) {
        clearR();
        ensureZhText().then(() => { if (R && R.zhMode === 'text' && R.compare) return renderZhText(); }).catch(() => {});
      } else {
        rebuildCol(R.cols.R);
      }
    }
    document.getElementById('ymrdrZoomPct').textContent = Math.round(R.zoom * 100) + '%';
    paintZhMode();
    status();
  }

  function paintZhMode() {
    if (!R) return;
    const has = !!R.hasZh;
    const bp = document.getElementById('ymrdrZhPdf'), bt = document.getElementById('ymrdrZhTxt'), fb = document.getElementById('ymrdrFsBox');
    if (!bp) return;
    bp.style.display = has ? '' : 'none';
    bt.style.display = has ? '' : 'none';
    bp.classList.toggle('on', has && R.zhMode === 'pdf');
    bt.classList.toggle('on', has && R.zhMode === 'text');
    fb.style.display = has ? 'inline-flex' : 'none';
    const zs = document.getElementById('ymrdrZhSave');
    if (zs) zs.style.display = has ? '' : 'none';
    const fv = document.getElementById('ymrdrFsVal');
    if (fv) fv.textContent = R.fs + 'px';
  }

  function setZhMode(m) {
    if (!R || !R.hasZh) return;
    R.zhMode = (m === 'text') ? 'text' : 'pdf';
    if (!R.compare) {
      R.compare = true;
      document.getElementById('ymrdrCmp').classList.add('on');
    }
    layout();
  }

  async function ensureZhText() {
    if (!R || !R.cols.R) return null;
    if (R.zhText) return R.zhText;
    const doc = R.cols.R.doc;
    const out = [];
    const n = Math.min(doc.numPages, 200);
    for (let p = 1; p <= n; p++) {
      const pg = await doc.getPage(p);
      const tc = await pg.getTextContent();
      const t = (tc.items || []).map(it => it.str || '').join(' ').replace(/\s+/g, ' ').trim();
      out.push({ p, t });
    }
    if (R) R.zhText = out;
    return out;
  }

  async function renderZhText() {
    if (!R || !R.cols.R) return;
    const tok = ++R.zhTextTok;
    const pages = await ensureZhText();
    if (!R || R.zhTextTok !== tok || R.zhMode !== 'text' || !R.compare) return;
    const sc = R.cols.R.sc;
    const ratio = sc.scrollTop / Math.max(1, sc.scrollHeight);
    if (!pages || !pages.length) {
      sc.innerHTML = '<div style="padding:12px;color:var(--muted)">译文里没提取到文字，可以切回「译文PDF」</div>';
      return;
    }
    sc.innerHTML = '<div class="rdrTxt" id="ymrdrTxt" style="font-size:' + R.fs + 'px">'
      + pages.map(pt => '<div class="rdrTxtPg"><div class="rdrTxtLbl">第 ' + pt.p + ' 页</div>'
        + (pt.t ? '<p class="rdrTxtP">' + esc(pt.t) + '</p>' : '<div class="rdrTxtLbl">（本页无文字）</div>') + '</div>').join('')
      + '</div>';
    sc.scrollTop = Math.round(ratio * Math.max(1, sc.scrollHeight));
    status();
  }

  function changeFs(d) {
    if (!R) return;
    R.fs = Math.max(11, Math.min(28, R.fs + d));
    try { localStorage.setItem('ym_rdr_fs', String(R.fs)); } catch (e) {}
    const fv = document.getElementById('ymrdrFsVal');
    if (fv) fv.textContent = R.fs + 'px';
    // 在「译文PDF」模式下调字号 → 自动切到译文文本，立刻看到效果
    if (R.hasZh && R.zhMode !== 'text') {
      R.zhMode = 'text';
      if (!R.compare) { R.compare = true; const bc = document.getElementById('ymrdrCmp'); if (bc) bc.classList.add('on'); }
      layout();
      setTimeout(() => { const el2 = document.getElementById('ymrdrTxt'); if (el2) el2.style.fontSize = R.fs + 'px'; status(); }, 120);
      return;
    }
    const el = document.getElementById('ymrdrTxt');
    if (el) el.style.fontSize = R.fs + 'px';
    status();
  }

  function setCompare(on) {
    if (!R || !R.hasZh) return;
    R.compare = !!on;
    document.getElementById('ymrdrCmp').classList.toggle('on', R.compare);
    layout();
  }

  function rebuildCol(col) {
    col.tok++;
    const tok = col.tok;
    col.pages = [];
    col.limit = 0;
    if (col.io) { try { col.io.disconnect(); } catch (e) {} col.io = null; }
    col.sc.innerHTML = '';
    const W = Math.max(220, (col.sc.clientWidth || 520) - 22) * R.zoom;
    col.pageW = W;
    col.io = new IntersectionObserver(entries => {
      if (!R || col.tok !== tok) return;
      entries.forEach(en => {
        if (en.isIntersecting) {
          const idx = Number(en.target.dataset.idx);
          renderPage(col, idx).catch(() => {});
        }
      });
    }, { root: col.sc, rootMargin: '700px 0px' });
    extendCol(col, tok).catch(() => {});
  }

  async function extendCol(col, tok) {
    const total = col.doc.numPages;
    const to = Math.min(total, col.limit + STEP);
    for (let p = col.limit + 1; p <= to; p++) {
      if (!R || R.cols[col.side] !== col || col.tok !== tok) return;
      const page = await col.doc.getPage(p);
      if (!R || R.cols[col.side] !== col || col.tok !== tok) return;
      const vp0 = page.getViewport({ scale: 1 });
      const h = Math.round(col.pageW * (vp0.height / vp0.width));
      const el = document.createElement('div');
      el.className = 'rdrPg need';
      el.dataset.idx = String(p - 1);
      el.style.width = Math.round(col.pageW) + 'px';
      el.style.height = h + 'px';
      const ov = document.createElement('div');
      ov.className = 'rdrOv';
      el.appendChild(ov);
      const tipEl = document.createElement('div');
      tipEl.className = 'rdrPgTip';
      tipEl.textContent = '第 ' + p + ' 页';
      el.appendChild(tipEl);
      col.sc.appendChild(el);
      const rec = { idx: p - 1, el, ov, page: null, vp: null, rendered: false, rendering: false, texset: null };
      col.pages.push(rec);
      bindPagePointer(col, rec);
      col.io.observe(el);
    }
    col.limit = to;
  }

  async function renderPage(col, idx) {
    const rec = col.pages[idx];
    if (!rec || rec.rendered || rec.rendering) return;
    rec.rendering = true;
    try {
      const tok = col.tok;
      const page = await col.doc.getPage(idx + 1);
      const vp0 = page.getViewport({ scale: 1 });
      const sc = col.pageW / vp0.width;
      const vp = page.getViewport({ scale: sc });
      let dpr = Math.min(2, window.devicePixelRatio || 1);
      if (col.pageW * dpr > 3200) dpr = Math.max(1, 3200 / col.pageW); // 高分屏按实际像素画，只封顶总像素防爆内存
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.floor(vp.width * dpr));
      cv.height = Math.max(1, Math.floor(vp.height * dpr));
      cv.style.width = vp.width + 'px';
      cv.style.height = vp.height + 'px';
      rec.el.insertBefore(cv, rec.el.firstChild);
      const ctx = cv.getContext('2d');
      await page.render({ canvasContext: ctx, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null }).promise;
      if (!R || R.cols[col.side] !== col || col.tok !== tok) { try { rec.el.removeChild(cv); } catch (e) {} rec.rendering = false; return; }
      rec.page = page; rec.vp = vp; rec.rendered = true; rec.rendering = false;
      rec.el.classList.remove('need');
      const tipEl = rec.el.querySelector('.rdrPgTip');
      if (tipEl) tipEl.remove();
      paintOverlay(col, rec);
      trimRendered(col);
    } catch (e) {
      rec.rendering = false;
    }
  }

  function trimRendered(col) {
    // 只留离视口最近的 8 张已渲染页，其余释放回占位（滚回来再画），避免高倍缩放吃爆内存
    const rendered = col.pages.filter(p => p.rendered);
    if (rendered.length <= 8) return;
    const mid = col.sc.scrollTop + col.sc.clientHeight / 2;
    rendered.sort((a, b) => Math.abs((a.el.offsetTop + a.el.offsetHeight / 2) - mid) - Math.abs((b.el.offsetTop + b.el.offsetHeight / 2) - mid));
    rendered.slice(8).forEach(rec => {
      rec.rendered = false; rec.rendering = false;
      try { const cv = rec.el.querySelector('canvas'); if (cv) cv.remove(); } catch (e) {}
      rec.el.classList.add('need');
      try { if (col.io) { col.io.unobserve(rec.el); col.io.observe(rec.el); } } catch (e) {}
    });
  }

  function onScroll(side) {
    if (!R) return;
    const col = R.cols[side];
    if (!col) return;
    // 触底自动加载下一页段
    if (col.sc.scrollTop + col.sc.clientHeight > col.sc.scrollHeight - 700 && col.limit < col.doc.numPages) {
      extendCol(col, col.tok).catch(() => {});
    }
    // 同步滚动
    if (!R.sync || R.syncGuard) return;
    const other = R.cols[side === 'L' ? 'R' : 'L'];
    if (!other || !R.compare) return;
    if (side === 'L' && document.getElementById('ymrdrColR').style.display === 'none') return;
    const max1 = Math.max(1, col.sc.scrollHeight - col.sc.clientHeight);
    const max2 = Math.max(1, other.sc.scrollHeight - other.sc.clientHeight);
    R.syncGuard = true;
    other.sc.scrollTop = Math.round(col.sc.scrollTop / max1 * max2);
    setTimeout(() => { R.syncGuard = false; }, 40);
  }

  function stepZoom(dir) {
    R.zoom = nextZoom(R.zoom, dir);
    applyZoom();
  }
  function nextZoom(z, dir) {
    if (dir > 0) { for (const v of ZOOMS) if (v > z + 0.005) return v; return ZOOMS[ZOOMS.length - 1]; }
    for (let i = ZOOMS.length - 1; i >= 0; i--) if (ZOOMS[i] < z - 0.005) return ZOOMS[i];
    return ZOOMS[0];
  }
  function applyZoom() {
    if (!R) return;
    const ratios = {};
    ['L', 'R'].forEach(side => {
      const c = R.cols[side];
      if (c) ratios[side] = c.sc.scrollTop / Math.max(1, c.sc.scrollHeight);
    });
    layout();
    ['L', 'R'].forEach(side => {
      const c = R.cols[side];
      if (c) c.sc.scrollTop = Math.round(ratios[side] * c.sc.scrollHeight);
    });
  }

  /* ===================== 批注层 ===================== */

  function annsOfPage(p) {
    const out = [];
    R.ann.h.forEach(a => { if (a.p === p) out.push(a); });
    R.ann.n.forEach(a => { if (a.p === p) out.push(a); });
    return out;
  }

  function paintOverlay(col, rec) {
    if (!R) return;
    const ov = rec.ov;
    ov.innerHTML = '';
    if (col.side !== 'L') return; // 批注只挂原文
    annsOfPage(rec.idx + 1).forEach(a => {
      if (a.kind === 'n') {
        // note pin
        const el = document.createElement('div');
        el.className = 'rdrNt' + (a.text ? ' has' : '');
        el.style.left = (a.x * 100) + '%';
        el.style.top = (a.y * 100) + '%';
        el.textContent = '📌';
        el.title = a.text || '（空批注）';
        el.dataset.aid = a.id;
        el.onmousedown = e => e.stopPropagation();
        el.onclick = e => { e.stopPropagation(); openEdit(a, el); };
        ov.appendChild(el);
      } else {
        const el = document.createElement('div');
        el.className = 'rdrHl' + (R.showAnn === a.id ? ' sel' : '');
        el.style.left = (a.x * 100) + '%';
        el.style.top = (a.y * 100) + '%';
        el.style.width = (a.w * 100) + '%';
        el.style.height = (a.h * 100) + '%';
        el.style.background = COLORS[a.c] || COLORS.y;
        el.title = (a.q ? '“' + a.q.slice(0, 90) + '”' : '') + (a.note ? '\n' + a.note : '');
        el.dataset.aid = a.id;
        el.onmousedown = e => e.stopPropagation();
        el.onclick = e => { e.stopPropagation(); openEdit(a, el); };
        ov.appendChild(el);
      }
    });
  }
  function repaintOverlays() {
    if (!R) return;
    const col = R.cols.L;
    if (!col) return;
    col.pages.forEach(rec => { if (rec.rendered) paintOverlay(col, rec); });
  }

  function bindPagePointer(col, rec) {
    const el = rec.el;
    el.addEventListener('mousedown', e => {
      if (!R || col.side !== 'L' || R.tool === 'select') return;
      if (e.button !== 0) return;
      const rect = el.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      if (R.tool === 'note') {
        pushUndo();
        const a = { kind: 'n', id: uid(), p: rec.idx + 1, x: clamp01(nx), y: clamp01(ny), text: '', ts: Date.now() };
        R.ann.n.push(a);
        saveAnn(); paintOverlay(col, rec); renderAnnList(); updateAnnN();
        openEdit(a, null);
        e.preventDefault();
        return;
      }
      // 高亮拖框
      e.preventDefault();
      const x0 = nx, y0 = ny;
      const tmp = document.createElement('div');
      tmp.className = 'rdrHl';
      tmp.style.background = COLORS[R.color];
      tmp.style.opacity = '.5';
      rec.ov.appendChild(tmp);
      let moved = false;
      const mm = ev => {
        const nx1 = clamp01((ev.clientX - rect.left) / rect.width);
        const ny1 = clamp01((ev.clientY - rect.top) / rect.height);
        const x = Math.min(x0, nx1), y = Math.min(y0, ny1);
        const w = Math.abs(nx1 - x0), h = Math.abs(ny1 - y0);
        tmp.style.left = (x * 100) + '%'; tmp.style.top = (y * 100) + '%';
        tmp.style.width = (w * 100) + '%'; tmp.style.height = (h * 100) + '%';
        if (w > 0.008 || h > 0.008) moved = true;
      };
      const mu = async ev => {
        document.removeEventListener('mousemove', mm);
        document.removeEventListener('mouseup', mu);
        const nx1 = clamp01((ev.clientX - rect.left) / rect.width);
        const ny1 = clamp01((ev.clientY - rect.top) / rect.height);
        const x = Math.min(x0, nx1), y = Math.min(y0, ny1);
        const w = Math.abs(nx1 - x0), h = Math.abs(ny1 - y0);
        try { tmp.remove(); } catch (e2) {}
        if (!moved || w < 0.008 || h < 0.008) return;
        pushUndo();
        const a = { kind: 'h', id: uid(), p: rec.idx + 1, x, y, w, h, c: R.color, note: '', q: '', ts: Date.now() };
        R.ann.h.push(a);
        let q = '';
        try { q = await snippetOf(col, rec, a); } catch (e3) {}
        if (q) a.q = q;
        saveAnn(); paintOverlay(col, rec); renderAnnList(); updateAnnN();
        openEdit(a, null);
      };
      document.addEventListener('mousemove', mm);
      document.addEventListener('mouseup', mu);
    });
  }
  function clamp01(v) { return Math.max(0, Math.min(1, v)); }

  async function snippetOf(col, rec, a) {
    try {
      if (!rec.page) rec.page = await col.doc.getPage(rec.idx + 1);
      if (!rec.vp) {
        const vp0 = rec.page.getViewport({ scale: 1 });
        rec.vp = rec.page.getViewport({ scale: col.pageW / vp0.width });
      }
      if (!rec.texset) rec.texset = await rec.page.getTextContent();
      const vp = rec.vp;
      const W = rec.el.clientWidth, H = rec.el.clientHeight;
      const out = [];
      for (const it of (rec.texset.items || [])) {
        if (!it.str || !it.str.trim()) continue;
        const tx = window.pdfjsLib.Util.transform(vp.transform, it.transform);
        const fx = tx[4], fy = tx[5];
        const cx = fx / W, cy = fy / H; // vp 变换后 y 已是从页面顶端往下
        const fw = (it.width || 0) * (vp.scale || 1) / W;
        const fh = (Math.hypot(tx[2], tx[3]) || 8) / H;
        if (cx + fw >= a.x - 0.004 && cx <= a.x + a.w + 0.004 && cy + fh >= a.y - 0.002 && cy - fh <= a.y + a.h + 0.004) out.push(it.str);
      }
      return out.join(' ').replace(/\s+/g, ' ').trim().slice(0, 400);
    } catch (e) { return ''; }
  }

  function removeAnn(a) {
    if (!R || !a) return;
    pushUndo();
    if (a.kind === 'n') R.ann.n = R.ann.n.filter(x => x.id !== a.id);
    else R.ann.h = R.ann.h.filter(x => x.id !== a.id);
    saveAnn(); repaintOverlays(); renderAnnList(); updateAnnN();
    if (R.editTarget && R.editTarget.id === a.id) R.editTarget = null;
  }

  function updateAnnN() {
    const el = document.getElementById('ymrdrAnnN');
    if (el && R) el.textContent = String(R.ann.h.length + R.ann.n.length);
    status();
  }

  /* ===================== 批注编辑弹层 ===================== */

  function openEdit(a, anchorEl) {
    if (!R) return;
    R.editTarget = a;
    const ed = document.getElementById('ymrdrEdit');
    document.getElementById('ymrdrEditQ').textContent = (a.kind === 'h' && a.q) ? ('摘录：' + a.q) : (a.kind === 'n' ? '页面批注' : '高亮区域');
    document.getElementById('ymrdrEditTx').value = a.kind === 'n' ? (a.text || '') : (a.note || '');
    document.getElementById('ymrdrEditDel').textContent = '删除';
    paintEditChips();
    ed.style.display = 'block';
    // 定位：靠近锚点元素或鼠标位置
    let left = window.innerWidth / 2 - 135, top = window.innerHeight / 2 - 80;
    if (anchorEl && anchorEl.getBoundingClientRect) {
      const b = anchorEl.getBoundingClientRect();
      left = Math.min(window.innerWidth - 290, Math.max(8, b.left));
      top = Math.min(window.innerHeight - 190, b.bottom + 6);
    }
    ed.style.left = left + 'px';
    ed.style.top = Math.max(48, top) + 'px';
    setTimeout(() => { try { document.getElementById('ymrdrEditTx').focus(); } catch (e) {} }, 30);
  }
  function closeEdit() {
    const ed = document.getElementById('ymrdrEdit');
    if (ed) ed.style.display = 'none';
    if (R) R.editTarget = null;
  }

  /* ===================== 批注列表 / 跳转 / 导出 ===================== */

  function renderAnnList() {
    const box = document.getElementById('ymrdrList');
    if (!box || !R) return;
    const all = [];
    R.ann.h.forEach(a => all.push(a));
    R.ann.n.forEach(a => all.push(a));
    all.sort((a, b) => (a.p - b.p) || (a.y - b.y) || (a.ts - b.ts));
    if (!all.length) { box.innerHTML = '<div style="color:var(--muted);padding:8px">还没有批注。切到「▭ 高亮」在页面上拖个框，或「📌 批注」在页面上点一下。</div>'; return; }
    box.innerHTML = all.map(a => {
      const isN = a.kind === 'n';
      const head = isN ? '📌 第 ' + a.p + ' 页' : '■ 第 ' + a.p + ' 页 · ' + (COLOR_ZH[a.c] || '黄') + '色高亮';
      const bodyTx = isN ? (a.text || '（空批注）') : (a.note || '（未写备注）');
      const q = (!isN && a.q) ? '<div class="q">“' + esc(a.q) + '”</div>' : '';
      return '<div class="rdrAnn" data-aid="' + a.id + '"><div class="m">' + (isN ? '' : '<span class="dot" style="background:' + (COLORS[a.c] || COLORS.y) + '"></span>')
        + '<span>' + head + '</span><span class="del" data-dela="' + a.id + '" title="删除">✕</span></div>'
        + '<div class="tx">' + esc(bodyTx) + '</div>' + q + '</div>';
    }).join('');
    box.querySelectorAll('.rdrAnn').forEach(el => el.onclick = ev => {
      if (ev.target && ev.target.dataset && ev.target.dataset.dela) {
        const id = ev.target.dataset.dela;
        const a = all.find(x => x.id === id);
        if (a) removeAnn(a);
        return;
      }
      const a = all.find(x => x.id === el.dataset.aid);
      if (a) jumpToAnn(a);
    });
  }

  function jumpToAnn(a) {
    if (!R) return;
    const col = R.cols.L;
    if (!col) return;
    if (R.tool === 'hl' || R.tool === 'note') setTool('select');
    // 确保页已创建
    const ensure = async () => {
      while (col.limit < a.p && col.limit < col.doc.numPages) {
        await extendCol(col, col.tok);
      }
      const rec = col.pages[a.p - 1];
      if (!rec) return;
      rec.el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      if (!rec.rendered) { try { await renderPage(col, a.idx); } catch (e) {} }
      R.showAnn = a.id;
      repaintOverlays();
      const ov = rec.ov;
      const target = ov && ov.querySelector('[data-aid="' + a.id + '"]');
      if (target) openEdit(a, target);
    };
    ensure().catch(() => {});
  }

  function exportText() {
    if (!R) return '';
    const lines = [];
    lines.push('# 批注 · ' + R.title);
    lines.push('');
    const all = [];
    R.ann.h.forEach(a => all.push(a));
    R.ann.n.forEach(a => all.push(a));
    all.sort((a, b) => (a.p - b.p) || (a.y - b.y) || (a.ts - b.ts));
    if (!all.length) lines.push('（暂无批注）');
    all.forEach(a => {
      if (a.kind === 'n') {
        lines.push('- 第 ' + a.p + ' 页 · 📌 批注：' + (a.text || '（空）'));
      } else {
        lines.push('- 第 ' + a.p + ' 页 · [' + (COLOR_ZH[a.c] || '黄') + '色高亮] ' + (a.note || '（未写备注）'));
        if (a.q) lines.push('  > ' + a.q);
      }
    });
    return lines.join('\n') + '\n';
  }

  async function exportAnn() {
    if (!R) return;
    const text = exportText();
    const base = String(R.title || '批注').slice(0, 60).replace(/[\\/:*?"<>|]+/g, '_');
    try {
      if (window.ymFile && window.ymFile.save) {
        const r = await window.ymFile.save({ name: base + '-批注.md', text, filters: [{ name: 'Markdown', extensions: ['md'] }] });
        if (r && r.ok) { tip('批注已导出：' + r.path); return; }
        if (r && r.canceled) return;
      }
    } catch (e) {}
    try {
      const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = base + '-批注.md';
      document.body.appendChild(a); a.click();
      setTimeout(() => { try { URL.revokeObjectURL(a.href); a.remove(); } catch (e) {} }, 800);
      tip('批注已下载');
    } catch (e) { tip('导出没成：' + ((e && e.message) || e)); }
  }

  window.YMReader = {
    open, close,
    isOpen: () => !!R,
    _exportText: () => exportText(),
    _state: () => R,
    _openEdit: openEdit,
  };
})();
