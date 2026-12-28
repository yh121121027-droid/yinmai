(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const o = { checks: {} };
  const ck = (k, v) => { o.checks[k] = v; };

  localStorage.setItem('ym_mode', 'online');
  ck('mode_online', onlineMode());
  ck('btn', document.getElementById('fomode').textContent);

  // 登录 → 领域地图（联网计数）
  state.user = { m: 'github', email: 'github:octocat', name: 'GitHub octocat' };
  showFields();
  await sleep(4000);
  const F = window.YM_FIELDS;
  ck('n0', F.list[0].n);
  ck('med_n_online', (F.list.find(x => x.id === '27') || {}).n);

  // 进 医学 专题页
  fmState = { mode: 'subs', fid: '27', q: '' };
  drawFieldMap();
  await _oaMaybeCounts();
  const f27 = F.list.find(x => x.id === '27');
  ck('subs_first', f27.subs[0] && [f27.subs[0].name, f27.subs[0].n]);
  ck('subs_sum_online', f27.subs.reduce((s, x) => s + (x.n || 0), 0));

  // 进领域（联网拉取）
  const t0 = Date.now();
  await enterFieldSub('27', '');
  await sleep(500);
  ck('online_ms', Date.now() - t0);
  ck('works_len', WORKS.length);
  ck('oa_total', state.oaTotal);
  const top = WORKS.slice().sort((a, b) => b.c - a.c)[0] || {};
  ck('top_title', (top.t || '').slice(0, 50));
  ck('top_c', top.c);
  ck('has_abs', !!(top.a && top.a.length > 50));
  ck('top_au', (top.au || []).length);
  ck('top_f', top.f);
  ck('app_shown', document.getElementById('app').style.display);
  ck('hotlist', (document.querySelector('#hotlist .hot .tt') || {}).textContent || '');

  // 点一篇看详情
  const h = document.querySelector('#hotlist .hot');
  if (h) { h.click(); await sleep(300); }
  ck('detail_title', (document.querySelector('#detail h2') || {}).textContent || '');

  // 搜索（联网）
  qel.value = 'cancer immunotherapy';
  qel.dispatchEvent(new Event('input', { bubbles: true }));
  await sleep(3000);
  ck('search_n', document.querySelectorAll('#qres .qi[data-k]').length);
  ck('search_first', ((document.querySelector('#qres .qi[data-k] b') || {}).textContent || '').slice(0, 50));

  // 切回本地
  oaSetMode(false);
  await sleep(200);
  ck('mode_local', onlineMode());
  ck('btn_local', document.getElementById('fomode').textContent);
  ck('local_n_restored', (window.YM_FIELDS.list.find(x => x.id === '27') || {}).n);

  localStorage.removeItem('ym_mode');
  return o;
})()
