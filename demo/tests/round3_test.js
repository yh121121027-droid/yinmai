(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const o = {};
  const realGet = oaGet;
  const mk = (n, fid) => ({
    id: 'https://openalex.org/W' + (99000 + n), title: 'Fake Paper ' + n, publication_year: 2021,
    cited_by_count: 10 + n, doi: 'https://doi.org/10.1000/f' + n,
    primary_location: { source: { display_name: 'Nature' } },
    authorships: [{ author: { id: 'https://openalex.org/A1', display_name: 'A' } }],
    primary_topic: { id: 'https://openalex.org/T1', field: { id: 'https://openalex.org/fields/' + fid }, subfield: { display_name: 'Surgery' } },
    referenced_works: [], related_works: [], type: 'article',
    best_oa_location: { pdf_url: 'http://x/1.pdf' }, open_access: { is_oa: true, oa_url: 'http://x/1.pdf' }
  });
  oaGet = async (path) => {
    if (path.indexOf('group_by=primary_topic.subfield.id') >= 0) return { group_by: [
      { key: 'https://openalex.org/subfields/2746', key_display_name: 'Surgery', count: 500000 },
      { key: 'https://openalex.org/subfields/9999', key_display_name: 'Quantum Basket Weaving', count: 12345 } ] };
    if (path.indexOf('group_by=primary_location.source.id') >= 0) return { group_by: [
      { key: 'https://openalex.org/S137773608', key_display_name: 'Nature', count: 999 },
      { key: 'https://openalex.org/S1', key_display_name: 'Fake Journal', count: 5 } ] };
    if (path.indexOf('primary_location.source.id') >= 0) return { meta: { count: 777 }, results: [mk(1, '27'), mk(2, '27')] };
    if (path.indexOf('primary_topic.field.id:27') >= 0) return { meta: { count: 1000 }, results: [mk(3, '27'), mk(4, '27')] };
    return { results: [], meta: { count: 0 }, group_by: [] };
  };
  localStorage.setItem('ym_mode', 'online');
  state.user = { m: 'github', email: 'github:octocat', name: 'GitHub octocat' };
  showFields(); await sleep(500);

  // 9) 在线全量 subfield 球（含本地没有的子域）+ 中文映射
  fmState = { mode: 'subs', fid: '27', q: '' };
  _fmCountTried = {};
  await _oaMaybeCounts();
  const f27 = window.YM_FIELDS.list.find(x => x.id === '27');
  o.subs = (f27.subs || []).map(s => [s.id, s.name, s.zh, s.n]);
  o.subid_cache = _oaSubIdCache.get('surgery');
  o.subs_balls = document.querySelectorAll('#fmapsvg .fball').length;

  // 8) 在线期刊球
  fmState = { mode: 'journals', fid: null, q: '' };
  _fmCountTried = {};
  await _oaMaybeCounts();
  o.jn_online = (_oaJournalsOnline || []).map(x => [x.sid, x.name, x.n]);
  o.jn_balls = [...document.querySelectorAll('#fmapsvg .fball')].slice(0, 12).map(g => g.textContent).filter(t => /Nature|Fake/.test(t)).length;

  // 期刊进入 → 在线拉
  await oaEnterJournal('S137773608', 'Nature');
  await sleep(200);
  o.jn_venue = state.venue;
  o.jn_works = WORKS.length;
  o.jn_wv = WORKS.every(w => w.v === 'Nature');

  // 12) 缓存预填：进领域先秒显
  await enterFieldSub('27', ''); await sleep(200);
  o.cached_for_27 = oaCachedFor('27', '').length;
  o.works_after_field = WORKS.length;

  oaGet = realGet;
  localStorage.removeItem('ym_mode');
  return o;
})()
