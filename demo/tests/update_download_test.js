(async () => {
  const o = {};
  try{
    const r = await window.ymApp.checkUpdate();
    o.upd = { ok: r.ok, latest: r.latest, n: (r.assets || []).length };
    const a = (r.assets || []).find(x => /\.exe$/i.test(x.name));
    o.asset = a ? a.name : '';
    if(a){
      const t0 = Date.now();
      const d = await window.ymApp.downloadUpdate({ url: a.url, name: a.name });
      o.ms = Date.now() - t0;
      o.res = { ok: d.ok, bytes: d.bytes, verified: d.verified, path: d.path, error: d.error || '' };
    }
  }catch(e){ o.err = String((e && e.message) || e); }
  return o;
})()
