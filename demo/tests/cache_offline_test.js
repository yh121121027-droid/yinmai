(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const o = {};
  const mk = (n) => ({
    id: 'https://openalex.org/W' + n, title: 'Fake Paper ' + n, publication_year: 2020 + (n % 3),
    cited_by_count: 100 - n, doi: 'https://doi.org/10.1000/x' + n,
    primary_location: { source: { display_name: 'Fake Journal' } },
    authorships: [{ author: { id: 'https://openalex.org/A' + n, display_name: 'Author ' + n } }],
    primary_topic: { id: 'https://openalex.org/T' + (1000 + n), field: { id: 'https://openalex.org/fields/27' }, subfield: { display_name: 'Surgery' } },
    referenced_works: ['https://openalex.org/W' + (n + 50)], related_works: ['https://openalex.org/W' + (n + 60)], type: 'article'
  });
  let nres = 2;
  const realGet = oaGet;
  oaGet = async (path) => {
    if (path.indexOf('/works?filter=') === 0) return { meta: { count: 12345 }, results: Array.from({ length: nres }, (_, i) => mk(i + 1)) };
    if (path.indexOf('/works/W') === 0) { const w = mk(+path.slice(8)); w.abstract_inverted_index = { hello: [0], world: [1] }; return w; }
    return { results: [] };
  };
  localStorage.setItem('ym_mode', 'online');
  state.user = { m: 'github', email: 'github:octocat', name: 'GitHub octocat' };
  showFields(); await sleep(800);
  oaCacheReset(); await sleep(100);
  o.cnt0 = oaCacheCount();

  await enterFieldSub('27', ''); await sleep(200);
  o.works1 = WORKS.length;
  o.cnt1 = oaCacheCount();
  await oaCacheFlush(); await sleep(200);
  let d = await window.ymOaCache.load();
  o.disk1 = Object.keys(d || {}).length;

  // 摘要补取也进缓存
  const w1 = WORKS[0];
  await oaFillWork(w1); await oaCacheFlush(); await sleep(200);
  d = await window.ymOaCache.load();
  o.disk_abs = (d[w1.i] && d[w1.i].a) || '';

  // 第二次进同领域：合并后应 2 篇（不多不少）
  await enterFieldSub('27', ''); await sleep(100);
  o.works2 = WORKS.length;
  o.kept_abs = (WORKS.find(w => w.i === w1.i) || {}).a !== undefined;

  // 先攒 3 条缓存（模拟以前下过的），stub 只返回 2 条 → 合并后应 3
  oaAdd([oaToW(mk(3))]); await oaCacheFlush(); await sleep(100);
  o.cnt_before = oaCacheCount();
  await enterFieldSub('27', ''); await sleep(100);
  o.works3 = WORKS.length;

  // 模拟重启：清内存再读盘
  OA_CACHE = {}; _oaCacheReady = null;
  await oaCacheLoad();
  o.reload_cnt = oaCacheCount();

  // 联网挂掉时 → 用缓存兜底
  oaGet = async (p) => { throw new Error('今天的额度用完了（429）'); };
  await enterFieldSub('27', ''); await sleep(100);
  o.offline_works = WORKS.length;
  o.offline_mode_still = onlineMode();
  oaGet = realGet;
  localStorage.removeItem('ym_mode');
  return o;
})()
