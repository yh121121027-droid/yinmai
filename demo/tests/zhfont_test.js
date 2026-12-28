(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const o = {};
  localStorage.setItem('ym_mode', 'local');
  state.user = { m: 'github', email: 'github:octocat', name: 'GitHub octocat' };
  showFields(); await sleep(300);
  await enterFieldSub('27', ''); await sleep(500);
  const w = { i: 'W9990001', t: 'PDF 预览测试', y: 2024, c: 1, au: [['A1', 'Someone']], s: [], r: [], ce: [], f: '27', sf: '', a: 'This paper studies X.', ab: 1, oa: 0, pdfLocal: '', pdf: '' };
  oaAdd([w]);
  localStorage.setItem('ym_ai_cfg', JSON.stringify({ base: 'https://api.example.com', model: 'm1', key: 'k1' }));
  _aiChat = async () => ({ ok: true, text: '这是中文译文 123 ABC。' });
  select('W9990001'); await sleep(300);
  document.querySelector('#detail [data-zh]').click();
  await sleep(400);
  const box = document.getElementById('zhbox');
  o.zh = box ? box.textContent : '';
  o.ff = box ? getComputedStyle(box).fontFamily : '';
  o.parent_ff = getComputedStyle(document.querySelector('#detail .abs')).fontFamily;
  localStorage.removeItem('ym_ai_cfg'); localStorage.removeItem('ym_mode');
  return o;
})()
