(async () => {
  const o = {};
  o.upd = await window.ymApp.checkUpdate();
  // 扫描件 OCR 走视觉模型（桩）
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  localStorage.setItem('ym_mode', 'local');
  state.user = { m: 'github', email: 'github:octocat', name: 'GitHub octocat' };
  showFields(); await sleep(300);
  await enterFieldSub('27', ''); await sleep(500);
  const w = { i: 'W9993001', t: 'Scan Paper', y: 2024, c: 1, au: [], s: [], r: [], ce: [], f: '27', sf: '', a: '', ab: 0, oa: 0, pdfLocal: 'D:/temp/testpdf.pdf', pdf: '' };
  oaAdd([w]);
  localStorage.setItem('ym_ai_cfg', JSON.stringify({ base: 'http://x', model: 'm', key: '', vision: 'glm-4v-flash' }));
  select('W9993001'); await sleep(2500);
  let seen = 0, seenVision = 0, seenImg = false;
  _aiChat = async (p) => {
    seen++;
    if (p && p.model === 'glm-4v-flash') {
      seenVision++;
      const c0 = p.messages && p.messages[0] && p.messages[0].content;
      if (Array.isArray(c0) && c0[1] && String(c0[1].image_url && c0[1].image_url.url).slice(0, 22) === 'data:image/jpeg;base64') seenImg = true;
      return { ok: true, text: 'OCR 出来的正文：This is a scanned page about nuclear data with enough characters.' };
    }
    return { ok: true, text: '中文译文。' };
  };
  document.querySelector('#detail [data-transfull]').click();
  for (let i = 0; i < 20 && !w.zhpdf; i++) await sleep(2000);
  o.vision_calls = seenVision;
  o.img_ok = seenImg;
  o.zhpdf = w.zhpdf || '';
  o.transmsg = (document.getElementById('transmsg') || {}).textContent || '';
  localStorage.removeItem('ym_ai_cfg'); localStorage.removeItem('ym_mode');
  return o;
})()
