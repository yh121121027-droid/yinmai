(async () => {
  const o = {};
  const cfg = aiCfg();
  localStorage.setItem('ym_ai_cfg', JSON.stringify({ base: cfg.base, model: cfg.model, key: cfg.key, vision: 'mock-vision' }));
  const _orig = _aiChat; let calls = 0;
  _aiChat = async (p) => { calls++; return { ok: true, text: 'MOCK OCR 第一页正文 12345' }; };
  try{
    const r = await window.ymFile.read('D:/temp/pdftest/paperA.pdf');
    const u8 = r.data;
    const res = await pdfOcrPages(u8, 3, () => {});
    o.pages = res.length;
    o.first = res.length ? res[0].t.slice(0, 24) : '';
    o.calls = calls;
  }catch(e){ o.err = String((e && e.message) || e); }
  _aiChat = _orig;
  localStorage.removeItem('ym_ai_cfg');
  return o;
})()
