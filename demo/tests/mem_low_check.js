(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const o = {};
  document.querySelector('.loginbtn[data-m="github"]').click(); document.getElementById('loginInput').value='octocat'; document.getElementById('loginGo').click(); await new Promise(r=>setTimeout(r,400));
  await enterFieldSub('27', '');
  o.n1 = WORKS.length;
  o.loaded1 = [...loadedFids];
  // 点第一篇热门，看摘要懒加载
  document.querySelector('#hotlist .hot').click();
  await sleep(1200);
  o.detailTitle = (document.querySelector('#detail h2') || {}).textContent.slice(0, 50);
  o.absText = ((document.querySelector('#detail .abs') || {}).textContent || '').slice(0, 60);
  o.absLoadedAfter = byId.get(state.sel) ? (byId.get(state.sel).a || '').length : -1;

  // 搜索
  const q = document.getElementById('q');
  q.value = 'cancer';
  q.dispatchEvent(new Event('input'));
  await sleep(200);
  o.qhits = document.querySelectorAll('#qres .qi').length;
  o.qfirst = (document.querySelector('#qres .qi') || {}).textContent.slice(0, 60);

  // 切到社会 sci（33）看旧分片是否卸掉
  await enterFieldSub('33', '');
  await sleep(500);
  o.n2 = WORKS.length;
  o.loaded2 = [...loadedFids];
  o.byIdSize = byId.size;
  return o;
})()
