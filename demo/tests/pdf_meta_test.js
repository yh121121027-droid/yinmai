(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const o = {};
  localStorage.setItem('ym_mode', 'local');
  state.user = { m: 'github', email: 'github:octocat', name: 'GitHub octocat' };
  showFields(); await sleep(300);
  await enterFieldSub('27', ''); await sleep(500);
  const w = { i: 'W9990003', t: '未命名3', y: 0, c: 0, au: [], s: [], r: [], ce: [], f: '27', sf: '', a: '', ab: 0, oa: 0, doi: '', pdfLocal: 'D:/temp/testpdf.pdf', pdf: '' };
  oaAdd([w]);
  select('W9990003');
  await sleep(6000);
  o.pmeta = w.pmeta || null;
  o.doi_now = w.doi;
  o.year_now = w.y;
  o.au_now = (w.au || []).length;
  o.metasum = (document.getElementById('metasum') || {}).textContent || '';
  o.exp_btns = document.querySelectorAll('#detail [data-exp]').length;
  o.gbt = exportRefs([w], 'gbt').slice(0, 200);
  o.bib = exportRefs([w], 'bib').slice(0, 200);
  localStorage.removeItem('ym_mode');
  return o;
})()
