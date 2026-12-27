(async () => {
  const out = {};
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const svgEl = document.getElementById('graph');
  const rect = () => svgEl.getBoundingClientRect();

  // 1) 滚轮缩放
  const k0 = G.k;
  let rd = rect();
  svgEl.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, clientX: rd.left + 300, clientY: rd.top + 300, bubbles: true, cancelable: true }));
  out.zoom = { k0: +k0.toFixed(3), k1: +G.k.toFixed(3), changed: G.k !== k0 };
  document.getElementById('zfit').click();

  // 2) 空白拖拽平移
  const tx0 = G.tx, ty0 = G.ty;
  rd = rect();
  svgEl.dispatchEvent(new MouseEvent('mousedown', { clientX: rd.left + 20, clientY: rd.top + 20, bubbles: true, buttons: 1 }));
  svgEl.dispatchEvent(new MouseEvent('mousemove', { clientX: rd.left + 90, clientY: rd.top + 70, bubbles: true, buttons: 1 }));
  svgEl.dispatchEvent(new MouseEvent('mouseup', { clientX: rd.left + 90, clientY: rd.top + 70, bubbles: true }));
  out.pan = { dx: Math.round(G.tx - tx0), dy: Math.round(G.ty - ty0) };
  document.getElementById('zfit').click();

  // 3) hover tooltip
  const nodeEl = svgEl.querySelector('.node');
  if (nodeEl) {
    const nr = nodeEl.getBoundingClientRect();
    nodeEl.dispatchEvent(new MouseEvent('mousemove', { clientX: nr.left + 2, clientY: nr.top + 2, bubbles: true }));
    out.tip = { shown: document.getElementById('tip').style.display, text: document.getElementById('tip').textContent.slice(0, 30) };
  } else out.tip = 'no node';

  // 4) 拖节点（注意：zfit 后节点元素可能被重建，要重新取）
  const nodeEl2 = svgEl.querySelector('.node');
  const dn = nodeEl2 ? G.nodes.find(x => x.id === nodeEl2.dataset.id) : null;
  const n0 = dn || G.nodes[0], ox = n0.x, oy = n0.y;
  if (nodeEl2) {
    const nr = nodeEl2.getBoundingClientRect();
    nodeEl2.dispatchEvent(new MouseEvent('mousedown', { clientX: nr.left + 2, clientY: nr.top + 2, bubbles: true, buttons: 1 }));
    svgEl.dispatchEvent(new MouseEvent('mousemove', { clientX: nr.left + 60, clientY: nr.top + 50, bubbles: true, buttons: 1 }));
    svgEl.dispatchEvent(new MouseEvent('mouseup', { clientX: nr.left + 60, clientY: nr.top + 50, bubbles: true }));
    out.drag = { moved: Math.abs(n0.x - ox) + Math.abs(n0.y - oy) > 0.5, dx: Math.round(n0.x - ox), dy: Math.round(n0.y - oy) };
  }

  // 5) 空白点击取消选中
  const w0 = KB.works.find(w => (w.au || []).length > 0) || KB.works[0];
  addAndSelect(w0.i);
  await sleep(150);
  const selBefore = state.sel;
  rd = rect();
  svgEl.dispatchEvent(new MouseEvent('click', { clientX: rd.left + 8, clientY: rd.top + 8, bubbles: true }));
  out.blankDeselect = { before: selBefore === w0.i, after: state.sel === null, overview: (document.querySelector('#detail h2') || {}).textContent };

  // 6) 切 tab 再切回来，图谱状态保留
  const gcount = state.graphIds.size;
  document.querySelector('.tabs button[data-v="list"]').click();
  const listShown = document.getElementById('listview').style.display;
  document.querySelector('.tabs button[data-v="graph"]').click();
  out.tab = { listShown, graphShown: svgEl.style.display, nodesKept: G.nodes.length === gcount, gcount };

  // 7) 详情里作者名点击
  addAndSelect(w0.i);
  await sleep(200);
  const aSpan = document.querySelector('#detail .au span[data-a]');
  const gBefore = state.graphIds.size;
  if (aSpan) aSpan.click();
  out.authorSpan = { found: !!aSpan, added: state.graphIds.size - gBefore };

  // 8) 更早/更晚 条目点击
  addAndSelect(w0.i);
  await sleep(200);
  const items = document.querySelectorAll('#detail .ritem');
  const last = items[items.length - 1];
  const selA = state.sel;
  if (last) last.click();
  await sleep(100);
  out.earlierLater = { items: items.length, clicked: !!last, selChanged: state.sel !== selA, newSel: state.sel };

  // 9) 服务端 500 时的表现（把 fetch 临时换成返回 500，再恢复）
  const origFetch = window.fetch;
  window.fetch = () => Promise.resolve(new Response('boom', { status: 500 }));
  const r500 = await srvGet('/health');
  out.srv500 = { ret: r500, ok: SRV.ok, badge: document.getElementById('srvbadge').textContent };
  window.fetch = origFetch;
  await srvGet('/health');
  out.srvRecover = { ok: SRV.ok, badge: document.getElementById('srvbadge').textContent };

  return out;
})()
