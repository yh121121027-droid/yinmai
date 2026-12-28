(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const o = {};
  // oaToW: 取 open-access pdf 链接
  const w1 = oaToW({ id: 'https://openalex.org/W999001', title: 'Test OA Paper', publication_year: 2024, cited_by_count: 3, doi: 'https://doi.org/10.1000/t1',
    primary_location: { source: { display_name: 'J' } }, authorships: [], primary_topic: { field: { id: 'https://openalex.org/fields/27' }, subfield: { display_name: 'Surgery' } },
    best_oa_location: { pdf_url: 'http://127.0.0.1:8899/test.pdf' }, open_access: { is_oa: true, oa_url: 'http://127.0.0.1:8899/test.pdf' }, referenced_works: [], related_works: [] });
  o.w1_pdf = w1.pdf;
  const w2 = oaToW({ id: 'https://openalex.org/W999002', title: 'No OA', publication_year: 2024, cited_by_count: 1, primary_topic: { field: { id: 'https://openalex.org/fields/27' } }, open_access: { is_oa: false }, best_oa_location: null });
  o.w2_pdf = w2.pdf;
  o.has_dl_btn = false; o.no_oa_hint = false;
  state.user = { m: 'github', email: 'github:octocat', name: 'GitHub octocat' };
  showFields(); await sleep(500);
  // 注入到图谱（本地模式，避免联网）
  localStorage.setItem('ym_mode', 'local');
  await enterFieldSub('27', ''); await sleep(400);
  oaAdd([w1, w2]);
  select(w1.i); await sleep(200);
  o.has_dl_btn = !!document.querySelector('#detail [data-pdf]');
  select(w2.i); await sleep(200);
  o.no_oa_hint = (document.querySelector('#detail .notice') || {}).textContent || '';
  select(w1.i); await sleep(200);
  // 真下载
  const btn = document.querySelector('#detail [data-pdf]');
  if (btn) { btn.click(); await sleep(2500); }
  o.pdfmsg = (document.getElementById('pdfmsg') || {}).textContent || '';
  // 非 PDF 拦截
  const r2 = await window.ymFile.download({ url: 'http://127.0.0.1:8899/fake.pdf', name: 'fake' });
  o.fake_res = r2;
  // 清掉刚下的文件
  try { if (window.ymFile && window.ymFile.reveal) {} } catch (e) {}
  localStorage.removeItem('ym_mode');
  return o;
})()
