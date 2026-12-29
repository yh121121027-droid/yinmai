(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const o = {};
  localStorage.clear();
  signIn({ m: 'email', email: 'aaa@test.com', name: 'aaa' }); await sleep(500);
  const p = profAll()[state.user.uid]; p.name = '王五'; p.org = '北大'; p.done = true; const P = profAll(); P[p.uid] = p; profSaveAll(P);
  const L = libCreate('核电子学资料');
  libAddWork(L, { i: 'W1', t: 'Paper A', y: 2020, c: 12, a: 'Au A', doi: '10.1/a' });
  libAddWork(L, { i: 'W2', t: 'Paper B', y: 2021, c: 3, a: 'Au B', doi: '10.1/b' });
  const code = await deckEncode(L);
  o.code_head = code.slice(0, 6); o.code_len = code.length;
  const j = await deckDecode(code);
  o.dec_works = j.works.length; o.dec_by = j.by && j.by.name; o.dec_name = j.name;
  o.dec_org = j.by && j.by.org;
  // 模拟另一台机器/另一个账号导入
  localStorage.removeItem('ym_libs_v2:' + state.user.email);
  LIBS = []; libSel = null;
  await (async () => { const nm = j.name; const NL = libCreate(nm); j.works.forEach(w => libAddWork(NL, w)); })();
  o.imported_works = LIBS[0].works.length;
  // 关注 + 私信数据层
  const f = followsAll(); f.push(Object.assign({ at: Date.now() }, j.by)); followsSave(f);
  o.follow_n = followsAll().length;
  const a = dmsAll(); a.push({ to: j.by.uid, text: '你好', at: Date.now(), mine: true, sent: false }); dmsSave(a);
  o.dm_n = dmsAll().length;
  o.has_share_btn = !!document.getElementById('lvshare');
  o.has_deck_btn = !!document.getElementById('lvdeck');
  localStorage.clear();
  return o;
})()
