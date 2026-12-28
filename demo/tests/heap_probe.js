(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const mb = () => Math.round(performance.memory.usedJSHeapSize / 1e6);
  const o = {};
  document.querySelector('.loginbtn[data-m="github"]').click(); document.getElementById('loginInput').value='octocat'; document.getElementById('loginGo').click(); await new Promise(r=>setTimeout(r,400));
  await sleep(300);
  o.base = mb();
  await enterFieldSub('27', '');
  if(window.gc) window.gc(); await sleep(200);
  o.afterMed = mb();
  o.n = WORKS.length;
  o.awSize = authorWorks.size;
  o.byId = byId.size;
  // 试删 s（相似边）
  const saved = [];
  WORKS.forEach(w => { saved.push(w.s); w.s = null; });
  if(window.gc) window.gc(); await sleep(200);
  o.afterDelS = mb();
  WORKS.forEach(w => { w.s = saved.shift(); });
  await sleep(300);
  o.restored = mb();
  // 试删 au
  WORKS.forEach(w => { w._au = w.au; w.au = []; });
  if(window.gc) window.gc(); await sleep(200);
  o.afterDelAu = mb();
  WORKS.forEach(w => { w.au = w._au; delete w._au; });
  await sleep(300);
  o.restored2 = mb();
  return o;
})()
