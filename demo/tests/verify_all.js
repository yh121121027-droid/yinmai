(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const o = {checks: {}};
  const ck = (k, v) => { o.checks[k] = v; };

  // 0) 索引一致性
  const F = window.YM_FIELDS, J = window.YM_JOURNALS;
  ck('fields_total', F.total);
  ck('fields_sum', F.list.reduce((s,x)=>s+x.n, 0));
  ck('subs_sum_match', F.list.every(x => !x.subs || x.subs.reduce((s,y)=>s+y.n,0) <= x.n));
  ck('journals', J.length);

  // 1) 登录 → 领域地图
  document.querySelector('.loginbtn[data-m="github"]').click(); document.getElementById('loginInput').value='octocat'; document.getElementById('loginGo').click(); await new Promise(r=>setTimeout(r,400));
  ck('login_ok', document.getElementById('fieldview').style.display === 'flex');
  ck('fballs', document.querySelectorAll('#fmapsvg .fball').length);

  // 2) 医学 → 细分 → 「全部」
  const ball = [...document.querySelectorAll('#fmapsvg .fball')].find(g => g.textContent.includes('医学'));
  ball.dispatchEvent(new MouseEvent('click', {bubbles: true}));
  ck('subs_mode', document.getElementById('fvtitle').textContent);
  ck('subs_balls', document.querySelectorAll('#fmapsvg .fball').length);
  [...document.querySelectorAll('#fmapsvg .fball')].find(g => g.textContent.includes('全部')).dispatchEvent(new MouseEvent('click', {bubbles: true}));
  await sleep(1500);
  ck('app_shown', document.getElementById('app').style.display);
  ck('med_works', WORKS.length);
  ck('med_hot', (document.querySelector('#hotlist .hot .tt') || {}).textContent || '');

  // 3) 点热门 → 摘要懒加载
  document.querySelector('#hotlist .hot').click();
  await sleep(1200);
  ck('detail_title', (document.querySelector('#detail h2') || {}).textContent.slice(0, 40));
  ck('detail_abs_len', ((document.querySelector('#detail .abs') || {}).textContent || '').length);

  // 4) 随机抽 5 篇有摘要的，检查懒加载
  const cand = WORKS.filter(w => w.ab && w.a === undefined);
  const picks = [];
  for(let i=0;i<cand.length && picks.length<5;i+=Math.max(1, Math.floor(cand.length/5))) picks.push(cand[i]);
  for(const w of picks) ensureAbsLoaded(w);
  await sleep(1500);
  ck('lazy_abs_ok', picks.map(w => (w.a||'').length));
  ck('lazy_abs_all', picks.every(w => (w.a||'').length > 0));

  // 5) 搜索
  const q = document.getElementById('q');
  q.value = 'cancer';
  q.dispatchEvent(new Event('input'));
  await sleep(300);
  ck('search_hits', document.querySelectorAll('#qres .qi').length);
  q.value = ''; q.dispatchEvent(new Event('input'));

  // 6) 列表视图
  document.querySelector('nav.tabs button[data-v="list"]').click();
  await sleep(300);
  ck('list_rows', document.querySelectorAll('#listview tbody tr, #list .row, table tbody tr').length);
  document.querySelector('nav.tabs button[data-v="graph"]').click();

  // 7) 切领域 → 旧分片卸掉
  await enterFieldSub('33', '');
  await sleep(500);
  ck('switch_works', WORKS.length);
  ck('switch_loaded', [...loadedFids]);
  ck('switch_hot', (document.querySelector('#hotlist .hot .tt') || {}).textContent || '');

  // 8) 期刊
  document.getElementById('tofields').click();
  document.getElementById('fmode_journal').click();
  ck('journal_balls', document.querySelectorAll('#fmapsvg .fball').length);
  const inp = document.getElementById('fjsearch');
  inp.value = 'Cancer Research'; inp.dispatchEvent(new Event('input'));
  document.querySelector('#fmapsvg .fball').dispatchEvent(new MouseEvent('click', {bubbles: true}));
  await sleep(2500);
  ck('journal_venue', state.venue);
  ck('journal_works', WORKS.length);
  ck('journal_hot', (document.querySelector('#hotlist .hot .tt') || {}).textContent.slice(0, 50));
  ck('journal_filter_ok', poolWorks().every(w => w.v === state.venue));

  // 9) 交叉领域
  document.getElementById('tofields').click();
  document.getElementById('fmode_field').click();
  const xb = document.querySelector('#fmapsvg .xball');
  xb.dispatchEvent(new MouseEvent('click', {bubbles: true}));
  await sleep(2500);
  ck('cross_field', state.field);
  ck('cross_works', WORKS.length);

  return o;
})()
