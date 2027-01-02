/* pdf_layout.js —— 全文翻译用「版面解析」：行/段落/上下标、三线表、插图
   依赖 window.pdfjsLib（pdf.js 6.x legacy 打包，需 wasmUrl / cMapUrl / standardFontDataUrl）。
   对外：window.YMPdfLayout
     .extract(u8, opts)  → { pages:[{ no, w, h, blocks }], totalPages }
        blocks: {type:'h'|'p', text} | {type:'tbl', rows:[[cell,...]], head:1}
                | {type:'img', dataUrl, fracW}
     .inline(text)      → 把文本（含 ^{} _{} / Unicode 上下标 / 残留 LaTeX / Markdown）转成安全 HTML
     .plainBlocks(pages) → 便于调试的纯文本摘要
*/
(function () {
  'use strict';

  var CJK = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/;
  var OPS = null;

  /* ---------------- 文本清洗 ---------------- */
  function sanitize(s) {
    return String(s == null ? '' : s)
      .replace(/\u00ad/g, '')
      .replace(/[\u200b-\u200f\u2028\u2029\ufeff]/g, '')
      .replace(/[\ue000-\uf8ff]/g, '')          // 私有区（符号字体常挤出乱码）
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
      .replace(/\ufb00/g, 'ff').replace(/\ufb01/g, 'fi').replace(/\ufb02/g, 'fl')
      .replace(/\ufb03/g, 'ffi').replace(/\ufb04/g, 'ffl')
      .replace(/\ufb05|\ufb06/g, 'st')
      .replace(/\u00a0/g, ' ');
  }

  /* ---------------- 2x3 矩阵 ---------------- */
  function madd(m1, m2) {
    return [
      m1[0] * m2[0] + m1[2] * m2[1], m1[1] * m2[0] + m1[3] * m2[1],
      m1[0] * m2[2] + m1[2] * m2[3], m1[1] * m2[2] + m1[3] * m2[3],
      m1[0] * m2[4] + m1[2] * m2[5] + m1[4], m1[1] * m2[4] + m1[3] * m2[5] + m1[5]
    ];
  }
  function mapPt(m, x, y) {
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  }
  function bboxOfRect(m, x0, y0, x1, y1) {
    var p = [mapPt(m, x0, y0), mapPt(m, x1, y0), mapPt(m, x0, y1), mapPt(m, x1, y1)];
    var bx0 = Math.min(p[0][0], p[1][0], p[2][0], p[3][0]);
    var bx1 = Math.max(p[0][0], p[1][0], p[2][0], p[3][0]);
    var by0 = Math.min(p[0][1], p[1][1], p[2][1], p[3][1]);
    var by1 = Math.max(p[0][1], p[1][1], p[2][1], p[3][1]);
    return { x0: bx0, y0: by0, x1: bx1, y1: by1 };
  }

  /* ---------------- 行构建 ---------------- */
  function buildItems(tc) {
    var out = [];
    var items = (tc && tc.items) || [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it || typeof it.str !== 'string') continue;
      var s = sanitize(it.str);
      if (!s) continue;
      var tr = it.transform || [1, 0, 0, 1, 0, 0];
      var sz = it.height || Math.hypot(tr[2] || 0, tr[3] || 0) || 0;
      if (!s.trim()) {                    // pdf.js 的「伪空格」条：只有位置，宽度不可信
        out.push({ sp: true, x: tr[4], y: tr[5], w: 0, sz: sz > 0 ? sz : 8 });
        continue;
      }
      if (sz < 3) sz = 3;
      out.push({ s: s, x: tr[4], y: tr[5], w: it.width || 0, sz: sz, font: it.fontName || '' });
    }
    return out;
  }

  function groupLines(all) {
    var items = all.filter(function (x) { return !x.sp; });
    var sps = all.filter(function (x) { return x.sp; });
    var sorted = items.slice().sort(function (a, b) { return (b.y - a.y) || (a.x - b.x); });
    var lines = [];
    for (var i = 0; i < sorted.length; i++) {
      var it = sorted[i], placed = false;
      for (var k = lines.length - 1; k >= Math.max(0, lines.length - 4); k--) {
        var L = lines[k], refSz = L.size, dy = it.y - L.baseY;
        var small = it.sz < 0.84 * refSz;
        var tolUp = small ? 0.62 * refSz : 0.42 * refSz;
        var tolDn = small ? 0.2 * refSz : 0.42 * refSz;
        if (dy <= tolUp && dy >= -tolDn) { L.items.push(it); placed = true; break; }
      }
      if (!placed) lines.push({ items: [it], baseY: it.y, size: it.sz });
    }
    // 伪空格挂到最近的一行
    for (var s = 0; s < sps.length; s++) {
      var sp = sps[s], best = null, bd = 1e9;
      for (var j = 0; j < lines.length; j++) {
        var d = Math.abs(lines[j].baseY - sp.y);
        if (d < bd && d < 0.9 * lines[j].size) { bd = d; best = lines[j]; }
      }
      if (best) best.items.push(sp);
    }
    for (var q = 0; q < lines.length; q++) finalizeLine(lines[q]);
    return lines;
  }

  function finalizeLine(L) {
    var its = L.items.slice().sort(function (a, b) { return a.x - b.x; });
    var txtIts = its.filter(function (x) { return !x.sp; });
    // 主字号：按字符数加权出现最多的字号
    var bySize = {}, best = -1, dom = 10;
    for (var i = 0; i < txtIts.length; i++) {
      var k = Math.round(txtIts[i].sz * 2) / 2;
      bySize[k] = (bySize[k] || 0) + txtIts[i].s.length;
    }
    for (var kk in bySize) { if (bySize[kk] > best) { best = bySize[kk]; dom = parseFloat(kk); } }
    var ys = txtIts.filter(function (x) { return Math.abs(x.sz - dom) <= 0.12 * dom; })
      .map(function (x) { return x.y; }).sort(function (a, b) { return a - b; });
    L.size = dom;
    L.y = ys.length ? ys[Math.floor(ys.length / 2)] : txtIts[0].y;

    var segs = [];
    for (var j = 0; j < its.length; j++) {
      var it = its[j];
      if (it.sp) {
        segs.push({ x0: it.x, x1: it.x, s: ' ', kind: 'sp' });
        continue;
      }
      var kind = 'n';
      if (it.sz < 0.84 * dom) {
        var dy = it.y - L.y;
        if (dy > 0.14 * dom) kind = 'sup';
        else if (dy < -0.07 * dom) kind = 'sub';
      }
      var sg = { x0: it.x, x1: it.x + it.w, s: it.s, kind: kind };
      // 相邻同类上下标合并成一段
      var pv = segs[segs.length - 1];
      if (pv && kind !== 'n' && pv.kind === kind && sg.x0 - pv.x1 < 0.45 * dom) {
        pv.s += sg.s; if (sg.x1 > pv.x1) pv.x1 = sg.x1;
      } else segs.push(sg);
    }
    L.segs = segs;
    var x0 = Infinity, x1 = -Infinity;
    for (var q = 0; q < segs.length; q++) {
      if (segs[q].kind === 'sp') continue;
      if (segs[q].x0 < x0) x0 = segs[q].x0;
      if (segs[q].x1 > x1) x1 = segs[q].x1;
    }
    if (!isFinite(x0)) { x0 = 0; x1 = 0; }
    L.x0 = x0; L.x1 = x1;
    L.text = untrack(segsText(segs, dom));
    // 单元格切分（大间隔）
    var cellGap = Math.max(1.7 * dom, 11);
    var cells = [], cur = null, prevEnd = null;
    for (var z = 0; z < segs.length; z++) {
      var s2 = segs[z];
      if (s2.kind === 'sp') continue;
      if (!cur || (prevEnd !== null && s2.x0 - prevEnd > cellGap)) {
        cur = { x0: s2.x0, x1: s2.x1, segs: [] };
        cells.push(cur);
      }
      cur.segs.push(s2); if (s2.x1 > cur.x1) cur.x1 = s2.x1;
      prevEnd = s2.x1;
    }
    for (var c = 0; c < cells.length; c++) cells[c].text = segsText(cells[c].segs, dom).trim();
    L.cells = cells.length >= 2 ? cells : null;
  }

  /* 加宽字距的排版文字（"D E C  2 0 2 6" 这类）还原成正常词：双空格分组，组内单字符去空格 */
  function untrack(s) {
    var t = String(s || '');
    if (!t) return t;
    var sp = (t.match(/ /g) || []).length;
    if (sp / t.length < 0.22) return t;
    return t.split(/\s{2,}/).map(function (g) {
      var parts = g.split(' ');
      if (parts.length >= 2 && parts.every(function (x) { return x.length <= 1; })) return parts.join('');
      return g;
    }).join(' ');
  }
  function segsText(segs, dom) {
    var out = '', prevEnd = null, pendSp = false;
    for (var i = 0; i < segs.length; i++) {
      var sg = segs[i];
      if (sg.kind === 'sp') { pendSp = true; continue; }
      var t = untrack(sg.s).replace(/\s+/g, ' ');
      if (sg.kind !== 'n') t = t.trim();
      if (!t) continue;
      if (!out) {
        t = t.replace(/^ /, '');
      } else if (pendSp || / $/.test(out) || /^ /.test(t)) {
        t = t.replace(/^ /, '');
        if (!/ $/.test(out)) out += ' ';
      } else {
        var gap = prevEnd === null ? 0 : sg.x0 - prevEnd;
        var lastCh = out.slice(-1), firstCh = t[0] || '';
        if (gap > 0.22 * dom && !(CJK.test(lastCh) && CJK.test(firstCh))) out += ' ';
      }
      pendSp = false;
      if (sg.kind === 'sup') out += '^{' + t.trim() + '}';
      else if (sg.kind === 'sub') out += '_{' + t.trim() + '}';
      else out += t;
      prevEnd = sg.x1;
    }
    return out.replace(/\s+/g, ' ').trim();
  }

  /* ---------------- 行聚类（只给分栏/通栏判定用） ---------------- */
  function rawRows(items) {
    var texts = items.filter(function (it) { return !it.sp && it.w <= 0.45 * 9999; });
    texts.sort(function (a, b) { return (b.y - a.y) || (a.x - b.x); });
    var rows = [];
    for (var i = 0; i < texts.length; i++) {
      var it = texts[i], r = null;
      for (var k = rows.length - 1; k >= Math.max(0, rows.length - 4); k--) {
        if (Math.abs(rows[k].y - it.y) <= 0.4 * Math.max(rows[k].sz, it.sz)) { r = rows[k]; break; }
      }
      if (!r) { r = { y: it.y, sz: it.sz, items: [] }; rows.push(r); }
      r.items.push(it);
    }
    for (var j = 0; j < rows.length; j++) {
      var r2 = rows[j], szs = r2.items.map(function (x) { return x.sz; }).sort(function (a, b) { return a - b; });
      r2.sz = szs[Math.floor(szs.length / 2)];
      var x0 = 1e9, x1 = -1e9;
      r2.items.forEach(function (x) { if (x.x < x0) x0 = x.x; if (x.x + x.w > x1) x1 = x.x + x.w; });
      r2.x0 = x0; r2.x1 = x1;
    }
    return rows;
  }

  // 行内按「大间隔」切成的片段（同一 y 上左右两栏的行会被切成两个片段）
  function rawFragments(items) {
    var rows = rawRows(items.filter(function (it) { return !it.sp; }));
    var out = [];
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      var cellGap = Math.max(1.7 * row.sz, 11);
      var its = row.items.slice().sort(function (a, b) { return a.x - b.x; });
      var prevEnd = null, cur = null;
      for (var i = 0; i < its.length; i++) {
        var it = its[i];
        if (!cur || it.x - prevEnd > cellGap) {
          cur = { y: row.y, sz: row.sz, items: [], x0: it.x, x1: it.x + it.w };
          out.push(cur);
        }
        cur.items.push(it);
        if (it.x + it.w > cur.x1) cur.x1 = it.x + it.w;
        prevEnd = it.x + it.w;
      }
    }
    return out;
  }

  /* ---------------- 分栏：在「不是通栏宽段」的片段里找零跨越的竖直空带 ---------------- */
  function findGutterItems(items, W) {
    var lo = Math.round(W * 0.3), hi = Math.round(W * 0.7);
    if (hi - lo < 12) return null;
    var all = rawFragments(items);
    if (all.length < 8) return null;
    // 只用「一栏宽」的片段来判定（通栏的标题/页眉/宽表行不参与）
    var rows = all.filter(function (r) { return (r.x1 - r.x0) <= 0.56 * W; });
    if (rows.length < 6) return null;
    var n = hi - lo + 2;
    var cross = new Array(n).fill(0);
    for (var r = 0; r < rows.length; r++) {
      var mark = new Uint8Array(n), any = false;
      for (var j = 0; j < rows[r].items.length; j++) {
        var it = rows[r].items[j];
        var a = Math.max(lo, Math.floor(it.x)), b = Math.min(hi, Math.ceil(it.x + it.w));
        if (b < a) continue;
        for (var x = a; x <= b; x++) { if (!mark[x - lo]) { mark[x - lo] = 1; any = true; } }
      }
      if (any) for (var x2 = lo; x2 <= hi; x2++) if (mark[x2 - lo]) cross[x2 - lo]++;
    }
    // 取「跨越片段数最少」的最长连续带（不能要求 0：通栏表格行会跨过栏线）
    var minC = Infinity;
    for (var x3 = lo; x3 <= hi; x3++) if (cross[x3 - lo] < minC) minC = cross[x3 - lo];
    if (minC > Math.max(2, Math.round(0.12 * rows.length))) return null;
    var bestLen = 0, bestMid = 0, rs = lo;
    for (var x4 = lo; x4 <= hi + 1; x4++) {
      var ok = (x4 <= hi) && (cross[x4 - lo] <= minC);
      if (!ok) { if (x4 - rs > bestLen) { bestLen = x4 - rs; bestMid = (rs + x4) / 2; } rs = x4 + 1; }
    }
    if (bestLen < 4) return null;
    var nl = 0, nr = 0;
    for (var r2 = 0; r2 < rows.length; r2++) {
      if (rows[r2].x1 <= bestMid) nl++;
      else if (rows[r2].x0 >= bestMid) nr++;
    }
    if (nl < 3 || nr < 3) return null;
    return bestMid;
  }

  // 跨栏行（标题/作者/摘要/页眉）：在栏线处没有「大间隔」断开 → 整行算通栏
  function markSpanningRows(items, gutter, W, spanSet) {
    var rows = rawRows(items.filter(function (it) { return !it.sp; }));
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      if (row.x0 >= gutter || row.x1 <= gutter) continue;      // 完全在一侧
      var cellGap = Math.max(1.7 * row.sz, 11);
      var smallGap = Math.max(5, 0.8 * row.sz);
      var its = row.items.slice().sort(function (a, b) { return a.x - b.x; });
      var cells = [], prevEnd = null, cur = null;
      for (var i = 0; i < its.length; i++) {
        var it = its[i];
        if (!cur || it.x - prevEnd > cellGap) { cur = { x0: it.x, x1: it.x + it.w }; cells.push(cur); }
        else if (it.x + it.w > cur.x1) cur.x1 = it.x + it.w;
        prevEnd = it.x + it.w;
      }
      var spans = false;
      for (var c = 0; c < cells.length; c++) {
        if (cells[c].x0 <= gutter && cells[c].x1 >= gutter) { spans = true; break; }
      }
      if (!spans) {
        for (var c2 = 1; c2 < cells.length; c2++) {
          if (cells[c2 - 1].x1 < gutter && cells[c2].x0 > gutter && (cells[c2].x0 - cells[c2 - 1].x1) <= smallGap) { spans = true; break; }
        }
      }
      if (spans) for (var k = 0; k < its.length; k++) spanSet.add(its[k]);
    }
  }

  // 通栏表格（在双栏页里横跨两栏的表格）：该 y 行切出 ≥3 个单元格且左右两侧都有 → 整行算「通栏」
  function markWideTableRows(items, gutter, W, outSet) {
    var text = items.filter(function (it) { return !it.sp; });
    text.sort(function (a, b) { return (b.y - a.y) || (a.x - b.x); });
    var row = [];
    function flushRow() {
      if (row.length < 3) { row = []; return; }
      var szs = row.map(function (r) { return r.sz; }).sort(function (a, b) { return a - b; });
      var sz = szs[Math.floor(szs.length / 2)];
      var cellGap = Math.max(1.7 * sz, 11);
      var cells = [], prevEnd = null, cur = null;
      for (var i = 0; i < row.length; i++) {
        var it = row[i];
        if (!cur || it.x - prevEnd > cellGap) { cur = { x0: it.x, x1: it.x + it.w }; cells.push(cur); }
        else if (it.x + it.w > cur.x1) cur.x1 = it.x + it.w;
        prevEnd = it.x + it.w;
      }
      var hasL = false, hasR = false;
      for (var c = 0; c < cells.length; c++) {
        if (cells[c].x1 <= gutter + 1) hasL = true;
        if (cells[c].x0 >= gutter - 1) hasR = true;
      }
      if (cells.length >= 3 && hasL && hasR) {
        for (var k = 0; k < row.length; k++) outSet.add(row[k]);
      }
      row = [];
    }
    for (var j = 0; j < text.length; j++) {
      var it = text[j];
      if (row.length) {
        var ref = row[0], tol = 0.5 * Math.max(ref.sz, it.sz);
        if (Math.abs(it.y - ref.y) > tol) flushRow();
      }
      row.push(it);
    }
    flushRow();
  }

  // 行级分派：每行 → L（左栏）/ R（右栏）/ S（通栏）。双栏行按栏线处的大间隔切开；跨栏表格行与标题行整行 S。
  function classifyItems(items, gutter) {
    var map = new Map();
    var rows = rawRows(items.filter(function (it) { return !it.sp; }));
    // 全页正文主字号（用于识别「只有上下标的小行」→ 一律 S，后面再并回主行）
    var bySize = {}, best = -1, body = 10;
    items.forEach(function (it) { if (it.sp) return; var k = Math.round(it.sz * 2) / 2; bySize[k] = (bySize[k] || 0) + it.s.length; });
    for (var kk in bySize) if (bySize[kk] > best) { best = bySize[kk]; body = parseFloat(kk); }
    rows.forEach(function (row) {
      if (row.sz < 0.8 * body) { row.items.forEach(function (it) { map.set(it, 'S'); }); return; }
      if (row.x1 <= gutter + 1) { row.items.forEach(function (it) { map.set(it, 'L'); }); return; }
      if (row.x0 >= gutter - 1) { row.items.forEach(function (it) { map.set(it, 'R'); }); return; }
      var its = row.items.slice().sort(function (a, b) { return a.x - b.x; });
      // 一整行里只有「一个大间隔」把它切成两块（左块在栏线左边结束、右块从它右边开始）→ 不是通栏，按左右两栏分派
      // 例：Elsevier 第一页的关键词列表（左）与 ABSTRACT（右，比栏线宽），原来会被整行误判成通栏并跟正文揉成一段
      var gapsIdx = [];
      for (var g1 = 0; g1 < its.length - 1; g1++) {
        if (its[g1 + 1].x - (its[g1].x + its[g1].w) >= Math.max(1.7 * row.sz, 11)) gapsIdx.push(g1);
      }
      if (gapsIdx.length === 1) {
        var gi02 = gapsIdx[0], aEnd = 0, bStart = 1e9;
        for (var q1 = 0; q1 <= gi02; q1++) if (its[q1].x + its[q1].w > aEnd) aEnd = its[q1].x + its[q1].w;
        for (var q2 = gi02 + 1; q2 < its.length; q2++) if (its[q2].x < bStart) bStart = its[q2].x;
        if (aEnd <= gutter + 1 && bStart >= aEnd + 4) {
          its.slice(0, gi02 + 1).forEach(function (it) { map.set(it, 'L'); });
          its.slice(gi02 + 1).forEach(function (it) { map.set(it, 'R'); });
          return;
        }
      }
      var spans = false;
      for (var i = 0; i < its.length; i++) {
        if (its[i].x < gutter && its[i].x + its[i].w > gutter) { spans = true; break; }   // 有词压在栏线上
      }
      var li = -1;
      if (!spans) {
        for (var j = 0; j < its.length; j++) if (its[j].x + its[j].w <= gutter) li = j;
        if (li < 0 || li >= its.length - 1) spans = true;
      }
      if (!spans) {
        var gap = its[li + 1].x - (its[li].x + its[li].w);
        if (gap < Math.max(0.9 * row.sz, 8)) spans = true;        // 连续文字（标题/页眉）跨栏
      }
      if (!spans) {
        var cellGap = Math.max(1.7 * row.sz, 11);
        function countCells(arr) {
          var n = 1, pe = null;
          for (var k = 0; k < arr.length; k++) { if (pe !== null && arr[k].x - pe > cellGap) n++; pe = arr[k].x + arr[k].w; }
          return n;
        }
        var lc = countCells(its.slice(0, li + 1)), rc = countCells(its.slice(li + 1));
        if (lc >= 2 || rc >= 2) spans = true;                     // 通栏表格行（两侧各有多列）
      }
      if (spans) { row.items.forEach(function (it) { map.set(it, 'S'); }); return; }
      its.slice(0, li + 1).forEach(function (it) { map.set(it, 'L'); });
      its.slice(li + 1).forEach(function (it) { map.set(it, 'R'); });
    });
    return map;
  }

  // 按 y 把 span 行切成若干「带」，带内先左栏（上→下）再右栏（上→下）；连续的 span 行合成一组（以便识别通栏表格）
  function orderBands(sLines, lLines, rLines) {
    var groups = [];
    var idxL = 0, idxR = 0;
    sLines.sort(function (a, b) { return b.y - a.y; });
    lLines.sort(function (a, b) { return b.y - a.y; });
    rLines.sort(function (a, b) { return b.y - a.y; });
    var curS = [];
    function flushS() { if (curS.length) { groups.push({ side: 'S', lines: curS }); curS = []; } }
    for (var s = 0; s < sLines.length; s++) {
      var S = sLines[s], yLim = S.y;
      var gL = [], gR = [];
      while (idxL < lLines.length && lLines[idxL].y > yLim) gL.push(lLines[idxL++]);
      while (idxR < rLines.length && rLines[idxR].y > yLim) gR.push(rLines[idxR++]);
      if (gL.length || gR.length) {
        flushS();
        if (gL.length) groups.push({ side: 'L', lines: gL });
        if (gR.length) groups.push({ side: 'R', lines: gR });
      }
      curS.push(S);
    }
    flushS();
    var gL2 = [], gR2 = [];
    while (idxL < lLines.length) gL2.push(lLines[idxL++]);
    while (idxR < rLines.length) gR2.push(rLines[idxR++]);
    if (gL2.length) groups.push({ side: 'L', lines: gL2 });
    if (gR2.length) groups.push({ side: 'R', lines: gR2 });
    return groups;
  }

  // 孤立的上下标小行（如表格表头的 235 上标）并回最近的主行
  function mergeOrphanSup(lines) {
    if (lines.length < 2) return lines;
    var bySize = {}, best = -1, body = 10;
    lines.forEach(function (L) { var k = Math.round(L.size * 2) / 2; bySize[k] = (bySize[k] || 0) + L.text.length; });
    for (var k in bySize) if (bySize[k] > best) { best = bySize[k]; body = parseFloat(k); }
    var drop = [];
    for (var i = 0; i < lines.length; i++) {
      var L = lines[i];
      if (L.size >= 0.8 * body || L.text.length > 12) continue;
      var cand = null, bd = 1e9;
      for (var j = 0; j < lines.length; j++) {
        if (i === j) continue;
        var C = lines[j];
        if (C.size < 0.72 * body || C.size < 1.15 * L.size) continue;
        var d = Math.abs(C.y - L.y);
        if (d > 0.95 * C.size || d >= bd) continue;
        // 横向要有交叠（或相距不远）
        if (L.x1 < C.x0 - 30 || L.x0 > C.x1 + 30) continue;
        bd = d; cand = C;
      }
      if (cand) {
        for (var q = 0; q < L.items.length; q++) cand.items.push(L.items[q]);
        drop.push(L);
      }
    }
    if (drop.length) {
      for (var z = lines.length - 1; z >= 0; z--) if (drop.indexOf(lines[z]) >= 0) lines.splice(z, 1);
      lines.forEach(function (L) { finalizeLine(L); });
    }
    return lines;
  }

  /* ---------------- 表格（文字型） ---------------- */
  function detectTables(groupLines, tables) {
    var used = {}, out = [];
    var i = 0, n = groupLines.length;
    while (i < n) {
      var L0 = groupLines[i];
      if (!L0.cells || L0.cells.length < 2) { i++; continue; }
      var rows = [L0], anchors = [], prevBase = L0.y;
      for (var c0 = 0; c0 < L0.cells.length; c0++) anchors.push(L0.cells[c0].x0);
      var j = i + 1;
      while (j < n) {
        var L = groupLines[j];
        if (!L.cells || L.cells.length < 2) break;
        var gap = prevBase - L.y;
        if (gap > 2.7 * L.size) break;
        if (Math.abs(L.size - L0.size) > 0.3 * L0.size) break;
        var tol = Math.max(6, 0.55 * L.size), hits = 0;
        for (var c = 0; c < L.cells.length; c++) {
          for (var a = 0; a < anchors.length; a++) if (Math.abs(anchors[a] - L.cells[c].x0) <= tol) { hits++; break; }
        }
        if (hits < 1) break;
        rows.push(L);
        for (var c2 = 0; c2 < L.cells.length; c2++) {
          var x0 = L.cells[c2].x0, has = false;
          for (var a2 = 0; a2 < anchors.length; a2++) if (Math.abs(anchors[a2] - x0) <= tol) { has = true; break; }
          if (!has) anchors.push(x0);
        }
        prevBase = L.y; j++;
      }
      // 校核：至少 2 行、2 列，列数不能太离谱
      if (rows.length >= 2 && anchors.length >= 2 && anchors.length <= 14) {
        anchors.sort(function (a, b) { return a - b; });
        // 合并太近的列锚点
        var cols = [];
        for (var k = 0; k < anchors.length; k++) {
          if (cols.length && anchors[k] - cols[cols.length - 1] < 8) continue;
          cols.push(anchors[k]);
        }
        if (cols.length >= 2) {
          var grid = [], cellCount = 0, rowOk = 0;
          for (var r = 0; r < rows.length; r++) {
            var rowArr = [], cov = 0;
            for (var cc = 0; cc < cols.length; cc++) rowArr.push('');
            for (var c3 = 0; c3 < rows[r].cells.length; c3++) {
              var cell = rows[r].cells[c3], ci = 0, bd = 1e9;
              for (var c4 = 0; c4 < cols.length; c4++) {
                var d = Math.abs(cols[c4] - cell.x0);
                if (d < bd) { bd = d; ci = c4; }
              }
              if (bd > 40 && rowArr[ci]) ci = Math.min(cols.length - 1, ci + 1);
              rowArr[ci] = rowArr[ci] ? (rowArr[ci] + ' ' + cell.text) : cell.text;
              cov++;
            }
            if (cov >= 2) rowOk++;
            cellCount += cov;
            grid.push(rowArr);
          }
          if (cellCount >= 4 && rowOk >= Math.max(2, Math.ceil(rows.length * 0.6))) {
            // 反误报：整表单元格平均长度过长 → 更像双栏正文而不是表格
            var totalLen = 0, maxLen = 0, nCell = 0;
            for (var rr = 0; rr < grid.length; rr++) for (var cq = 0; cq < grid[rr].length; cq++) {
              var cl = grid[rr][cq].length; totalLen += cl; nCell++; if (cl > maxLen) maxLen = cl;
            }
            if (maxLen > 220 || (nCell && totalLen / nCell > 46)) { i++; continue; }
            for (var m = i; m < j; m++) used[m] = 1;
            var ys = rows.map(function (R2) { return R2.y; });
            var xs0 = [], xs1 = [];
            rows.forEach(function (R2) { xs0.push(R2.x0); xs1.push(R2.x1); });
            var tbl = {
              kind: 'tbl', rows: grid, y: Math.max.apply(null, ys),
              yTop: Math.max.apply(null, ys), yBot: Math.min.apply(null, ys),
              x0: Math.min.apply(null, xs0), x1: Math.max.apply(null, xs1),
              size: L0.size,
              box: { x0: Math.min.apply(null, xs0), x1: Math.max.apply(null, xs1), y0: Math.min.apply(null, ys), y1: Math.max.apply(null, ys), sz: L0.size }
            };
            out.push(tbl);
            tables.push(tbl);
            i = j; continue;
          }
        }
      }
      i++;
    }
    return { tables: out, used: used };
  }

  /* ---------------- 段落 ---------------- */
  function isHeadingText(t) {
    t = String(t || '').trim();
    if (!t || t.length > 110) return false;
    if (/^(abstract|摘\s*要|keywords?|关\s*键\s*词|references|参考文献|acknowledg|致\s*谢)/i.test(t)) return false;
    if (/^(fig\.?|figure|table|图|表)\s*[\dIVX]+/i.test(t)) return false;
    return /^(?:[IVX]+|[A-Z]|\d+(?:\.\d+)*)\.?\s+\S/.test(t) || /^(introduction|conclusions?|methods?|results?|discussion|experimental|summary|appendix|绪\s*论|引\s*言|结\s*论|讨\s*论|方\s*法)/i.test(t);
  }

  function assembleParas(groupLines, outBlocks) {
    if (!groupLines.length) return;
    var sizes = {}; var body = 10, best = -1;
    groupLines.forEach(function (L) { var k = Math.round(L.size * 2) / 2; sizes[k] = (sizes[k] || 0) + L.text.length; });
    for (var k in sizes) if (sizes[k] > best) { best = sizes[k]; body = parseFloat(k); }
    var gaps = [];
    for (var i = 1; i < groupLines.length; i++) {
      var g = groupLines[i - 1].y - groupLines[i].y;
      if (g > 0 && g < 4 * body) gaps.push(g);
    }
    gaps.sort(function (a, b) { return a - b; });
    var medGap = gaps.length ? gaps[Math.floor(gaps.length / 2)] : body * 1.2;
    var colRight = 0, colLeft = 1e9;
    groupLines.forEach(function (L) { if (L.x1 > colRight) colRight = L.x1; if (L.x0 < colLeft) colLeft = L.x0; });
    var colW = Math.max(40, colRight - colLeft);

    var cur = null, prev = null;
    function flush() {
      if (!cur) return;
      var raw = Array.isArray(cur.text) ? cur.text.join(' ') : String(cur.text || '');
      var txt = raw.replace(/\s+/g, ' ').replace(/([A-Za-z0-9])\s*-\s+([a-z])/g, '$1$2').trim();
      if (txt.length >= 1) outBlocks.push({ kind: cur.heading ? 'h' : 'p', y: cur.y, text: txt,
        box: { x0: cur.x0, x1: cur.x1, y0: cur.yMin, y1: cur.yMax, sz: cur.size }, lines: cur.lines });
      cur = null;
    }
    for (var i2 = 0; i2 < groupLines.length; i2++) {
      var L = groupLines[i2];
      var heading = (L.size >= body * 1.16) || (L.size >= body * 1.06 && isHeadingText(L.text));
      var bullet = /^([•·▪◦●○–—\-]|\(?\d+[.)]|[a-z][.)])\s+\S/.test(L.text);
      var startNew = !cur;
      if (cur) {
        var gap = prev.y - L.y;
        var shortPrev = prev.x1 < colRight - 1.4 * L.size;
        var indent = L.x0 > colLeft + 0.8 * L.size && prev.x0 < colLeft + 0.8 * L.size;
        if (heading) startNew = true;
        else if (bullet) startNew = true;
        else if (gap > medGap * 1.42 + 0.25 * L.size) startNew = true;
        else if (shortPrev) startNew = true;
        else if (indent) startNew = true;
      }
      if (startNew) { flush(); cur = { text: [L.text], y: L.y, heading: heading, x0: L.x0, x1: L.x1, yMin: L.y, yMax: L.y, size: L.size, lines: [{ x0: L.x0, x1: L.x1, y: L.y, sz: L.size }] }; }
      else {
        if (cur.lines) cur.lines.push({ x0: L.x0, x1: L.x1, y: L.y, sz: L.size });
        var pt = cur.text[cur.text.length - 1], nt = L.text;
        var lastCh = pt.slice(-1), firstCh = nt.slice(0, 1);
        var glued = false;
        if (lastCh === '-' && /^[a-z]/.test(firstCh)) { glued = true; }
        if (glued || (CJK.test(lastCh) && CJK.test(firstCh))) cur.text[cur.text.length - 1] = pt + nt;
        else cur.text[cur.text.length - 1] = pt + ' ' + nt;
        if (L.x0 < cur.x0) cur.x0 = L.x0;
        if (L.x1 > cur.x1) cur.x1 = L.x1;
        if (L.y < cur.yMin) cur.yMin = L.y;
        if (L.y > cur.yMax) cur.yMax = L.y;
        if (L.size > cur.size) cur.size = L.size;
      }
      prev = L;
    }
    flush();
  }

  /* ---------------- 插图 ---------------- */
  function clusterBoxes(boxes, W, H) {
    // 用扫描线 + 并查集合并相邻（≤10pt）盒子
    var n = boxes.length;
    if (!n) return [];
    var parent = new Array(n);
    for (var i = 0; i < n; i++) parent[i] = i;
    function find(a) { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; }
    function uni(a, b) { a = find(a); b = find(b); if (a !== b) parent[b] = a; }
    var GAP = 10;
    var idx = boxes.map(function (b, i) { return i; }).sort(function (a, b) { return boxes[a].x0 - boxes[b].x0; });
    for (var ii = 0; ii < idx.length; ii++) {
      var a = boxes[idx[ii]];
      for (var jj = ii + 1; jj < idx.length; jj++) {
        var b = boxes[idx[jj]];
        if (b.x0 > a.x1 + GAP) break;
        if (b.y0 > a.y1 + GAP) continue;
        if (b.y1 < a.y0 - GAP) continue;
        uni(idx[ii], idx[jj]);
      }
    }
    var groups = {};
    for (var k = 0; k < n; k++) {
      var r = find(k);
      if (!groups[r]) groups[r] = { x0: boxes[k].x0, y0: boxes[k].y0, x1: boxes[k].x1, y1: boxes[k].y1 };
      else {
        var g = groups[r];
        g.x0 = Math.min(g.x0, boxes[k].x0); g.y0 = Math.min(g.y0, boxes[k].y0);
        g.x1 = Math.max(g.x1, boxes[k].x1); g.y1 = Math.max(g.y1, boxes[k].y1);
      }
    }
    return Object.keys(groups).map(function (k) { return groups[k]; });
  }

  async function figureBoxes(page, vp) {
    if (!OPS) return [];
    var op = await page.getOperatorList();
    var fns = op.fnArray, args = op.argsArray;
    var ctm = (vp.transform || [1, 0, 0, 1, 0, 0]).slice(0, 6);
    var stack = [], boxes = [];
    for (var i = 0; i < fns.length; i++) {
      var fn = fns[i], a = args[i];
      if (fn === OPS.save) stack.push(ctm.slice());
      else if (fn === OPS.restore) { if (stack.length) ctm = stack.pop(); }
      else if (fn === OPS.transform) { if (a && a.length >= 6) ctm = madd(ctm, a); }
      else if (fn === OPS.paintFormXObjectBegin) { stack.push(ctm.slice()); if (a && a[0]) ctm = madd(ctm, a[0]); }
      else if (fn === OPS.paintFormXObjectEnd) { if (stack.length) ctm = stack.pop(); }
      else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
        var b = bboxOfRect(ctm, 0, 0, 1, 1);
        if (b.x1 - b.x0 > 6 && b.y1 - b.y0 > 6) boxes.push(b);
      } else if (fn === OPS.constructPath) {
        var mm = a && a[2];
        if (mm && isFinite(mm[0]) && mm[2] >= mm[0]) {
          var b2 = bboxOfRect(ctm, mm[0], mm[1], mm[2], mm[3]);
          var w = b2.x1 - b2.x0, h = b2.y1 - b2.y0;
          if (!isFinite(w) || !isFinite(h)) continue;
          if (w > 4000 || h > 4000) continue;      // 整页背景/剪裁框
          boxes.push(b2);
        }
      }
    }
    return boxes;
  }

  async function rasterizeFigures(page, vp, regions) {
    // 整页渲染一次（scale 2），按区域裁图
    var sc = 2;
    var vp2 = page.getViewport({ scale: sc });
    var cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.ceil(vp2.width));
    cv.height = Math.max(1, Math.ceil(vp2.height));
    var ctx = cv.getContext('2d');
    await page.render({ canvasContext: ctx, viewport: vp2, background: 'rgb(255,255,255)' }).promise;
    var out = [];
    for (var i = 0; i < regions.length; i++) {
      var r = regions[i], pad = 3;
      var sx = Math.max(0, Math.floor((r.x0 - pad) * sc)), sy = Math.max(0, Math.floor((r.y0 - pad) * sc));
      var sw = Math.min(cv.width - sx, Math.ceil((r.x1 - r.x0 + 2 * pad) * sc));
      var sh = Math.min(cv.height - sy, Math.ceil((r.y1 - r.y0 + 2 * pad) * sc));
      if (sw < 8 || sh < 8) { out.push(''); continue; }
      var maxW = 1100, ratio = Math.min(1, maxW / sw);
      var oc = document.createElement('canvas');
      oc.width = Math.max(1, Math.round(sw * ratio)); oc.height = Math.max(1, Math.round(sh * ratio));
      var octx = oc.getContext('2d');
      octx.fillStyle = '#fff'; octx.fillRect(0, 0, oc.width, oc.height);
      octx.drawImage(cv, sx, sy, sw, sh, 0, 0, oc.width, oc.height);
      out.push(oc.toDataURL('image/jpeg', 0.82));
    }
    try { cv.width = 1; cv.height = 1; } catch (e) {}
    return out;
  }

  /* ---------------- 单页解析 ---------------- */
  async function extractPage(page, pageNo, opts) {
    opts = opts || {};
    if (!OPS && window.pdfjsLib) OPS = window.pdfjsLib.OPS;
    var vp = page.getViewport({ scale: 1 });
    var W = vp.width, H = vp.height;
    var tc = await page.getTextContent({ includeMarkedContent: false });
    var items = buildItems(tc);
    var chars = 0, lines = [];
    var blocks = [], tables = [], content = [], gutter = null;
    var lLines = [], rLines = [], sLines = [];

    if (items.length) {
      gutter = findGutterItems(items, W);
      var partL = [], partR = [], partS = [];
      if (gutter) {
        var sideMap = classifyItems(items, gutter);
        for (var ii = 0; ii < items.length; ii++) {
          var it = items[ii];
          if (it.sp) {
            // 伪空格跟随同一行里最近的文本 item 的归属（否则会跟所在栏错位丢失空格）
            var best = null, bd = 1e9;
            for (var jj = 0; jj < items.length; jj++) {
              var o = items[jj];
              if (o.sp || Math.abs(o.y - it.y) > 1.5) continue;
              var d = Math.abs((o.x + (o.w || 0) / 2) - it.x);
              if (d < bd) { bd = d; best = o; }
            }
            var sd0 = best ? (sideMap.get(best) || 'S') : 'S';
            if (sd0 === 'L') partL.push(it); else if (sd0 === 'R') partR.push(it); else partS.push(it);
            continue;
          }
          var side = sideMap.get(it) || 'S';
          if (side === 'L') partL.push(it);
          else if (side === 'R') partR.push(it);
          else partS.push(it);
        }
      } else {
        partS = items;
      }
      lLines = groupLines(partL); rLines = groupLines(partR); sLines = groupLines(partS);
      // 孤立上下标行跨分区并回最近主行（如宽表表头里的 235 上标在右半区）
      var _setL = new Set(lLines), _setR = new Set(rLines), _setS = new Set(sLines);
      var _all = lLines.concat(rLines, sLines);
      mergeOrphanSup(_all);
      lLines = _all.filter(function (x) { return _setL.has(x); });
      rLines = _all.filter(function (x) { return _setR.has(x); });
      sLines = _all.filter(function (x) { return _setS.has(x); });
      lLines.sort(function (a, b) { return b.y - a.y; });
      rLines.sort(function (a, b) { return b.y - a.y; });
      sLines.sort(function (a, b) { return b.y - a.y; });
      lines = lLines.concat(rLines, sLines);
      lines.sort(function (a, b) { return b.y - a.y || a.x0 - b.x0; });
      lines.forEach(function (L) { chars += L.text.length; });
    }

    // 先粗找一遍文字表格（给插图排除用）
    var tables0 = [];
    if (lines.length) {
      var groups0 = orderBands(sLines.slice(), lLines.slice(), rLines.slice());
      groups0.forEach(function (g) { detectTables(g.lines, tables0); });
    }

    // 插图：图片 XObject + 矢量图区域 → 整页渲一次后按区域裁图
    var figs = [], figRegions = [];
    if (opts.figures !== false && lines.length !== undefined) {
      try {
        var raw = await figureBoxes(page, vp);
        var merged = clusterBoxes(raw, W, H);
        var cands = [];
        merged.forEach(function (r) {
          var w = r.x1 - r.x0, h = r.y1 - r.y0;
          if (w < 50 || h < 36) return;
          if (w > 0.95 * W && h > 0.95 * H) return;
          if (w * h < 0.015 * W * H) return;
          for (var t = 0; t < tables0.length; t++) {
            var T = tables0[t];
            var ix = Math.max(0, Math.min(r.x1, T.x1) - Math.max(r.x0, T.x0));
            var iy = Math.max(0, Math.min(r.y1, T.yTop) - Math.max(r.y0, T.yBot));
            if (ix * iy > 0.45 * w * h) return;
          }
          var inLines = lines.filter(function (L) {
            var cx = (L.x0 + L.x1) / 2, cyT = H - L.y;
            return cx > r.x0 && cx < r.x1 && cyT > r.y0 && cyT < r.y1;
          });
          var inChars = 0; inLines.forEach(function (L) { inChars += L.text.length; });
          var textArea = 0; inLines.forEach(function (L) { textArea += (L.x1 - L.x0) * L.size * 1.2; });
          if (inLines.length >= 4 && textArea > 0.28 * w * h) return;
          if (inChars > 0.7 * chars && chars > 50) return;
          cands.push({ x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1, w: w, h: h });
        });
        cands.sort(function (a, b) { return a.y0 - b.y0 || a.x0 - b.x0; });
        cands = cands.slice(0, 8);
        if (cands.length) {
          var urls = await rasterizeFigures(page, vp, cands);
          for (var i = 0; i < cands.length; i++) {
            figRegions.push(cands[i]);
            if (!urls[i]) continue;
            figs.push({
              yPdf: H - cands[i].y0, xc: (cands[i].x0 + cands[i].x1) / 2,
              fracW: Math.min(1, cands[i].w / W), dataUrl: urls[i]
            });
          }
        }
      } catch (e) { try { console.log('figures fail p' + pageNo, e && e.message); } catch (_) {} }
    }

    // 图区域内的文字（坐标刻度、图例字母）不再当正文重复输出
    function inFig(L) {
      var cx = (L.x0 + L.x1) / 2, cy = H - L.y;
      for (var k = 0; k < figRegions.length; k++) {
        var r = figRegions[k];
        if (cx > r.x0 - 2 && cx < r.x1 + 2 && cy > r.y0 - 2 && cy < r.y1 + 2) return true;
      }
      return false;
    }
    if (figRegions.length) {
      lLines = lLines.filter(function (L) { return !inFig(L); });
      rLines = rLines.filter(function (L) { return !inFig(L); });
      sLines = sLines.filter(function (L) { return !inFig(L); });
      chars = 0;
      lLines.concat(rLines, sLines).forEach(function (L) { chars += L.text.length; });
    }

    if (lLines.length || rLines.length || sLines.length) {
      var groups = orderBands(sLines, lLines, rLines);
      groups.forEach(function (g) {
        var res = detectTables(g.lines, tables);
        var used = res.used;
        var rest = g.lines.filter(function (L, idx) { return !used[idx]; });
        var segs = [];
        res.tables.forEach(function (t) { segs.push({ y: t.yTop, kind: 'tbl', tbl: t }); });
        var tmp = [];
        assembleParas(rest, tmp);
        tmp.forEach(function (b) { segs.push({ y: b.y, kind: b.kind, text: b.text, box: b.box, lines: b.lines }); });
        segs.sort(function (a, b) { return b.y - a.y; });
        var ys = g.lines.map(function (L2) { return L2.y; });
        content.push({ y: (g.lines[0] && g.lines[0].y) || 0, segs: segs, side: g.side,
          yMin: Math.min.apply(null, ys), yMax: Math.max.apply(null, ys),
          x0: Math.min.apply(null, g.lines.map(function (L3) { return L3.x0; })),
          x1: Math.max.apply(null, g.lines.map(function (L4) { return L4.x1; })) });
      });
    }

    // 插图按位置插进阅读顺序：同侧、纵向最接近的组内
    figs.forEach(function (f) {
      var g = null, bd = 1e9;
      content.forEach(function (c) {
        var dY = (f.yPdf > c.yMax) ? (f.yPdf - c.yMax) : (f.yPdf < c.yMin ? (c.yMin - f.yPdf) : 0);
        var sideOk = (c.side === 'S') || !gutter;
        if (!sideOk) {
          var near = (f.xc >= c.x0 - 40 && f.xc <= c.x1 + 40);
          if (!near) dY += 500;
        }
        if (dY < bd) { bd = dY; g = c; }
      });
      if (!g && content.length) g = content[0];
      if (g) g.segs.push({ y: f.yPdf, kind: 'img', dataUrl: f.dataUrl, fracW: f.fracW });
    });
    content.forEach(function (c) { c.segs.sort(function (a, b) { return b.y - a.y; }); });

    content.forEach(function (c) {
      c.segs.forEach(function (s) {
        if (s.kind === 'tbl') blocks.push({ type: 'tbl', rows: s.tbl.rows, head: 1, box: s.tbl.box || null });
        else if (s.kind === 'img') blocks.push({ type: 'img', dataUrl: s.dataUrl, fracW: s.fracW });
        else if (s.text) blocks.push({ type: s.kind === 'h' ? 'h' : 'p', text: s.text, box: s.box || null, lines: s.lines || null });
      });
    });
    return { no: pageNo, w: W, h: H, chars: chars, blocks: blocks };
  }

  /* ---------------- 文档 ---------------- */
  function docOpts(opt) {
    var o = Object.assign({
      wasmUrl: 'lib/wasm/',
      cMapUrl: 'lib/cmaps/',
      cMapPacked: true,
      standardFontDataUrl: 'lib/standard_fonts/'
    }, (opt && opt.docOpts) || {});
    return o;
  }
  function ensureWorker() {
    if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
    }
    if (!OPS && window.pdfjsLib) OPS = window.pdfjsLib.OPS;
  }

  async function extract(u8, opt) {
    opt = opt || {};
    ensureWorker();
    var doc = opt.doc || await window.pdfjsLib.getDocument(Object.assign({ data: u8 }, docOpts(opt))).promise;
    var total = doc.numPages;
    var maxPages = Math.min(total, opt.maxPages || 400);
    var pages = [];
    for (var p = 1; p <= maxPages; p++) {
      if (opt.onProg) { try { opt.onProg(p, maxPages); } catch (e) {} }
      var page = await doc.getPage(p);
      var L = await extractPage(page, p, opt);
      pages.push(L);
      try { page.cleanup(); } catch (e) {}
    }
    if (opt.doc !== undefined && !opt.doc) { try { doc.destroy(); } catch (e) {} }
    return { pages: pages, totalPages: total };
  }

  /* ---------------- 行内文本 → 安全 HTML（上下标、残留 LaTeX/Markdown） ---------------- */
  function escHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var SUP = { '\u2070': '0', '\u00b9': '1', '\u00b2': '2', '\u00b3': '3', '\u2074': '4', '\u2075': '5', '\u2076': '6', '\u2077': '7', '\u2078': '8', '\u2079': '9', '\u207a': '+', '\u207b': '-', '\u207c': '=', '\u207d': '(', '\u207e': ')', '\u207f': 'n', '\u2071': 'i' };
  var SUB = { '\u2080': '0', '\u2081': '1', '\u2082': '2', '\u2083': '3', '\u2084': '4', '\u2085': '5', '\u2086': '6', '\u2087': '7', '\u2088': '8', '\u2089': '9', '\u208a': '+', '\u208b': '-', '\u208c': '=', '\u208d': '(', '\u208e': ')', '\u2090': 'a', '\u2091': 'e', '\u2092': 'o', '\u2093': 'x', '\u2095': 'h', '\u2096': 'k', '\u2097': 'l', '\u2098': 'm', '\u2099': 'n', '\u209a': 'p', '\u209b': 's', '\u209c': 't' };
  var GREEK = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω' };

  function inline(s) {
    s = sanitize(s);
    // 上下标用占位符保护
    var tok = 0, keep = [];
    function ph(html) { keep.push(html); return '\u0001' + (tok++) + '\u0002'; }
    // 1) ^{...} / _{...}
    s = s.replace(/\^\{\s*([^{}]{1,80}?)\s*\}/g, function (_m, x) { return ph('<sup>' + escHtml(x) + '</sup>'); });
    s = s.replace(/\_\{\s*([^{}]{1,80}?)\s*\}/g, function (_m, x) { return ph('<sub>' + escHtml(x) + '</sub>'); });
    // 2) Unicode 上下标
    s = s.replace(/[\u2070\u00b9\u00b2\u00b3\u2074-\u207f]+/g, function (m) {
      var t = ''; for (var i = 0; i < m.length; i++) t += (SUP[m[i]] || m[i]);
      return ph('<sup>' + escHtml(t) + '</sup>');
    });
    s = s.replace(/[\u2080-\u209c]+/g, function (m) {
      var t = ''; for (var i = 0; i < m.length; i++) t += (SUB[m[i]] || m[i]);
      return ph('<sub>' + escHtml(t) + '</sub>');
    });
    // 3) 残留 LaTeX
    s = s.replace(/\$([^$\n]{1,160})\$/g, function (m, inner) {
      if (/[\^_\\{}]|\\[a-zA-Z]+/.test(inner)) return inner;
      return m;
    });
    s = s.replace(/\\(?:left|right|big|Big|bigg|Bigg|displaystyle|limits)\b/g, '');
    s = s.replace(/\\(?:text|textrm|mathrm|mathbf|mathit|mathsf|mathtt|operatorname|bf|it|rm)\s*\{([^{}]{0,120})\}/g, '$1');
    s = s.replace(/\\(?:times|cdot)\b/g, '×').replace(/\\cdot\b/g, '·')
      .replace(/\\pm\b/g, '±').replace(/\\mp\b/g, '∓')
      .replace(/\\(?:le|leq)\b/g, '≤').replace(/\\(?:ge|geq)\b/g, '≥')
      .replace(/\\(?:ne|neq)\b/g, '≠').replace(/\\approx\b/g, '≈')
      .replace(/\\sim\b/g, '∼').replace(/\\(?:to|rightarrow|longrightarrow)\b/g, '→')
      .replace(/\\infty\b/g, '∞').replace(/\\degree\b/g, '°').replace(/\^\\circ\b/g, '°')
      .replace(/\\times\s*10/g, '×10').replace(/\\%/g, '%')
      .replace(/\\[;,:!]/g, ' ').replace(/\\quad\b/g, ' ').replace(/\\qquad\b/g, ' ');
    s = s.replace(/\\([A-Za-z]+)/g, function (m, w) { return GREEK[w] || ''; });
    // 4) 单字符 ^x（数学/单位常用）；_x 只认「大写/数字/右括号打头」的写法（H_2O、CO_2），避免误伤文件名里的下划线
    s = s.replace(/([A-Za-z0-9\)\]\}])\^\{?([+-]?[A-Za-z0-9])\}?/g, function (_m, a, b) { return a + ph('<sup>' + escHtml(b) + '</sup>'); });
    s = s.replace(/([A-Z0-9\)\]\}])_\{?([0-9]|[a-z](?![A-Za-z0-9]))\}?/g, function (_m, a, b) { return a + ph('<sub>' + escHtml(b) + '</sub>'); });
    // 5) Markdown 粗体 **x** / __x__
    s = s.replace(/\*\*([^*\n]{1,120})\*\*/g, function (_m, x) { return ph('<b>' + escHtml(x) + '</b>'); });
    s = s.replace(/__([^_\n]{1,120})__/g, function (_m, x) { return ph('<b>' + escHtml(x) + '</b>'); });
    s = s.replace(/^\s{0,3}#{1,6}\s+/gm, '').replace(/`+/g, '');
    // 6) 转义剩余文本
    s = escHtml(s);
    // 7) 还原占位符
    s = s.replace(/\u0001(\d+)\u0002/g, function (_m, i) { return keep[Number(i)] || ''; });
    // 8) 清理
    s = s.replace(/[ \t]+([，。；：！？、）》」』】])/g, '$1').replace(/([（《「『【])[ \t]+/g, '$1');
    s = s.replace(/[ \t]{2,}/g, ' ').trim();
    return s;
  }

  window.YMPdfLayout = {
    extract: extract,
    extractPage: extractPage,
    inline: inline,
    sanitize: sanitize,
    escHtml: escHtml,
    _dbg: { buildItems: buildItems, rawRows: rawRows, rawFragments: rawFragments, findGutterItems: findGutterItems, markWideTableRows: markWideTableRows, markSpanningRows: markSpanningRows, groupLines: groupLines, detectTables: detectTables, assembleParas: assembleParas, mergeOrphanSup: mergeOrphanSup }
  };
})();
