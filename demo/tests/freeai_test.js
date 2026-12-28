(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const o = {};
  localStorage.removeItem('ym_ai_cfg');
  o.cfg_default = aiCfg();
  localStorage.setItem('ym_mode', 'local');
  state.user = { m: 'github', email: 'github:octocat', name: 'GitHub octocat' };
  showFields(); await sleep(300);
  await enterFieldSub('27', ''); await sleep(500);
  const w = { i: 'W9991001', t: 'Deep learning for nuclear data evaluation', y: 2023, c: 1, au: [['A1', 'A']], s: [], r: [], ce: [], f: '27', sf: '', a: 'We propose a neural network approach to evaluate nuclear cross section data with uncertainty quantification.', ab: 1, oa: 0 };
  oaAdd([w]);
  select('W9991001'); await sleep(300);
  // 走真实免费接口
  const t0 = Date.now();
  document.querySelector('#detail [data-zh]').click();
  await sleep(25000);
  o.ms = Date.now() - t0;
  o.zh = (w.zh || '').slice(0, 120);
  o.zh_len = (w.zh || '').length;
  // 对话框：默认填充 + 预设 + 测试按钮存在
  aiDlg(); await sleep(100);
  o.dlg_base = document.getElementById('aiBase').value;
  o.dlg_model = document.getElementById('aiModel').value;
  o.presets = document.querySelectorAll('#aidlg .aipre').length;
  o.has_test = !!document.getElementById('aiTest');
  document.querySelector('#aidlg .aipre').click();
  o.after_pre = document.getElementById('aiModel').value;
  localStorage.removeItem('ym_mode');
  return o;
})()
