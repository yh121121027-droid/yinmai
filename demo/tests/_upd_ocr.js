(async () => {
  const o = {};
  o.upd = await window.ymApp.checkUpdate();
  // 造一张带字的图测 OCR
  const cv = document.createElement('canvas'); cv.width = 520; cv.height = 120;
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 520, 120);
  g.fillStyle = '#000'; g.font = '36px Arial'; g.fillText('Hello Nuclear Data', 20, 70);
  const img = cv.toDataURL('image/jpeg', 0.9);
  const r = await window.ymFile.ocrPage({ key: 'helloworld', image: img });
  o.ocr_ok = r && r.ok;
  o.ocr_text = (r && r.text || '').slice(0, 80);
  o.ocr_err = (r && r.error) || '';
  return o;
})()
