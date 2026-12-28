(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const o = {};
  localStorage.setItem('ym_mode', 'local');
  state.user = { m: 'github', email: 'github:octocat', name: 'GitHub octocat' };
  showFields(); await sleep(300);
  await enterFieldSub('27', ''); await sleep(500);
  const w = { i: 'W9992003', t: '', y: 0, c: 0, au: [], s: [], r: [], ce: [], f: '27', sf: '', a: '', ab: 0, oa: 0, doi: '', pdfLocal: 'D:/temp/pdftest/srcText.pdf', pdf: '' };
  oaAdd([w]);
  select('W9992003'); await sleep(4000);
  o.auto_title = w.t;
  o.auto_doi = w.doi || '';
  let calls = 0;
  _aiChat = async () => { calls++; return { ok: true, text: '这是中文译文。' }; };
  document.querySelector('#detail [data-transfull]').click();
  for (let i = 0; i < 15 && !w.zhpdf; i++) await sleep(2000);
  o.calls = calls;
  o.zhpdf = w.zhpdf || '';
  o.transmsg = (document.getElementById('transmsg') || {}).textContent || '';
  if (w.zhpdf) { const rb = await window.ymFile.read(w.zhpdf); o.pdf_bytes = rb.ok ? rb.data.length : 0; o.magic = rb.ok ? String.fromCharCode(rb.data[0], rb.data[1], rb.data[2], rb.data[3], rb.data[4]) : ''; }
  // 摘要翻译 → 自动存摘要 PDF + 入文库
  document.querySelector('#detail [data-zh]').click();
  await sleep(4000);
  o.zh = (w.zh || '').slice(0, 30);
  o.zhpdf_after = w.zhpdf || '';
  const Lz = LIBS.find(l => l.name === '译文');
  o.lib_exists = !!Lz;
  o.lib_n = Lz ? Lz.works.length : 0;
  o.lib_has = Lz ? Lz.works.some(x => x.i === 'W9992003') : false;
  o.lib_zh = Lz && Lz.works[0] ? (Lz.works[0].zh || '').slice(0, 20) : '';
  o.lib_zhpdf = Lz && Lz.works[0] ? !!Lz.works[0].zhpdf : false;
  localStorage.removeItem('ym_mode');
  return o;
})()
