(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const o = {};
  localStorage.setItem('ym_mode', 'local');
  state.user = { m: 'github', email: 'github:octocat', name: 'GitHub octocat' };
  showFields(); await sleep(300);
  // 造一个「用户拥有的文章」：把带文字层的 PDF 当 File 导入文库
  const rb = await window.ymFile.read('D:/temp/pdftest/srcText.pdf');
  const f = new File([rb.data], 'owned paper.pdf', { type: 'application/pdf' });
  const L = libCreate('我的测试库');
  await importFiles([f]);
  await sleep(500);
  const w = L.works[0] || {};
  o.imported = L.works.length;
  o.t = (w.t || '').slice(0, 50);
  o.doi = w.doi || '';
  o.pdfLocal = w.pdfLocal || '';
  o.has_file = false;
  if (w.pdfLocal) { try { const r2 = await window.ymFile.read(w.pdfLocal); o.has_file = !!(r2 && r2.ok && r2.data.length > 1000); } catch (e) {} }
  // 文库行有「译」按钮
  openLibView(); await sleep(200);
  libSel = L.id; renderLibList(); renderLibMain(); await sleep(200);
  o.tr_btn = document.querySelectorAll('#lvworks [data-tr]').length;
  // 点「译」→ 全文翻译（桩掉 AI）
  let calls = 0; _aiChat = async () => { calls++; return { ok: true, text: '全文中文译文。' }; };
  const tb = document.querySelector('#lvworks [data-tr]');
  if (tb) tb.click();
  for (let i = 0; i < 15 && !w.zhpdf; i++) await sleep(2000);
  o.calls = calls;
  o.zhpdf = w.zhpdf || '';
  if (w.zhpdf) { const r3 = await window.ymFile.read(w.zhpdf); o.out_bytes = r3.ok ? r3.data.length : 0; }
  const Lz = LIBS.find(l => l.name === '译文');
  o.lib_zh_exists = !!Lz;
  o.lib_zh_n = Lz ? Lz.works.length : 0;
  localStorage.removeItem('ym_mode');
  return o;
})()
