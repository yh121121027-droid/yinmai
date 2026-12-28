(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const o = {};
  localStorage.setItem('ym_mode', 'local');
  state.user = { m: 'github', email: 'github:octocat', name: 'GitHub octocat' };
  showFields(); await sleep(300);
  await enterFieldSub('27', ''); await sleep(500);

  // 论文（W 号）→ 左侧预览开
  const wp = { i: 'W9990001', t: 'PDF 预览测试', y: 2024, c: 1, au: [['A1', 'Someone']], s: [], r: [], ce: [], f: '27', sf: '', a: 'This paper studies X.', ab: 1, oa: 0, pdfLocal: 'D:/temp/testpdf.pdf', pdf: '' };
  // 非论文（文库导入那种 X 号）→ 不该预览
  const wn = { i: 'X2_2021', t: '一本笔记', y: 2021, c: 0, au: [], s: [], r: [], ce: [], f: '27', sf: '', a: 'note', ab: 1, pdfLocal: 'D:/temp/testpdf.pdf', pdf: '' };
  oaAdd([wp, wn]);
  select('W9990001'); await sleep(3500);
  o.paper_pane = document.getElementById('pdfpane').style.display;
  o.paper_cv = document.querySelectorAll('#pdfscroll canvas').length;
  select('X2_2021'); await sleep(400);
  o.nonpaper_pane = document.getElementById('pdfpane').style.display;

  // AI 翻译：桩掉 _aiChat
  let sent = null;
  _aiChat = async (p) => { sent = p; return { ok: true, text: '这是中文译文。' }; };
  localStorage.setItem('ym_ai_cfg', JSON.stringify({ base: 'https://api.example.com', model: 'm1', key: 'k1' }));
  select('W9990001'); await sleep(300);
  o.has_zh_btn = !!document.querySelector('#detail [data-zh]');
  document.querySelector('#detail [data-zh]').click();
  await sleep(400);
  o.zh_shown = (document.getElementById('zhbox') || {}).textContent || '';
  o.sent_model = sent && sent.model;
  o.sent_has_abs = !!(sent && sent.messages && sent.messages[1].content.indexOf('This paper studies X.') >= 0);

  // 没配 cfg → 点翻译应弹 AI 配置框
  localStorage.removeItem('ym_ai_cfg');
  const wp2 = Object.assign({}, wp, { i: 'W9990002', zh: '' });
  oaAdd([wp2]); select('W9990002'); await sleep(300);
  document.querySelector('#detail [data-zh]').click(); await sleep(100);
  o.aidlg_open = !!document.getElementById('aidlg');
  // 填表保存
  document.getElementById('aiBase').value = 'https://api.deepseek.com';
  document.getElementById('aiModel').value = 'deepseek-chat';
  document.getElementById('aiKey').value = 'sk-test';
  document.getElementById('aiSave').click();
  o.ai_cfg_saved = localStorage.getItem('ym_ai_cfg');
  localStorage.removeItem('ym_ai_cfg'); localStorage.removeItem('ym_mode');
  return o;
})()
