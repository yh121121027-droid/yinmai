(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const o = {};
  localStorage.setItem('ym_mode', 'local');
  state.user = { m: 'github', email: 'github:octocat', name: 'GitHub octocat' };
  showFields(); await sleep(400);
  await enterFieldSub('27', ''); await sleep(600);
  const w = { i: 'W999999999', t: 'PDF 预览测试', y: 2024, c: 1, au: [['A1', 'Someone']], s: [], r: [], ce: [], f: '27', sf: '', a: '摘要', ab: 1, oa: 0,
    pdfLocal: 'D:/temp/testpdf.pdf', pdf: '' };
  oaAdd([w]);
  select('W999999999');
  await sleep(9000);
  const pane = document.getElementById('pdfpane');
  o.pane_disp = pane.style.display;
  o.canvases = document.querySelectorAll('#pdfscroll canvas').length;
  const cv0 = document.querySelector('#pdfscroll canvas');
  o.cv0 = cv0 ? [cv0.width, cv0.height] : null;
  o.stat = document.getElementById('pdfstat').textContent;
  o.side_w = document.getElementById('side').clientWidth;
  o.hasErr = (document.getElementById('pdfscroll').textContent || '').slice(0, 80);
  // 选没 PDF 的
  const other = WORKS.find(x => x.i !== 'W999999999');
  if (other) { select(other.i); await sleep(300); }
  o.after_disp = document.getElementById('pdfpane').style.display;
  o.after_sidew = document.getElementById('side').clientWidth;
  localStorage.removeItem('ym_mode');
  return o;
})()
