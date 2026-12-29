(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const errs = []; window.onerror = (m) => errs.push(String(m));
  localStorage.clear();
  const box = document.getElementById('intro'); if (box) box.style.display = 'none';
  state.user = { m: 'github', email: 'github:octocat', name: 'GitHub octocat' };
  state.user = null; signIn({ m: 'github', email: 'github:octocat', name: 'GitHub octocat' }); await sleep(300);
  const p = profAll()[state.user.uid]; p.done = true; const P = profAll(); P[p.uid] = p; profSaveAll(P);
  document.getElementById('onbdlg') && document.getElementById('onbdlg').remove();
  showFields(); await sleep(500);
  const o = { errs };
  o.fvhead_btns = Array.from(document.querySelectorAll('#fvhead button')).map(b => b.textContent.trim());
  o.has_dup = o.fvhead_btns.filter(x => x === '资料' || x === '名片').length;
  document.getElementById('fvuser').click(); await sleep(100);
  o.menu = !!document.getElementById('mymenu');
  o.menu_items = Array.from(document.querySelectorAll('#mymenu button')).map(b => b.textContent.replace(/\s+/g, ' ').trim());
  await enterFieldSub('27', ''); await sleep(700);
  o.sub_title = document.getElementById('fvtitle').textContent;
  o.sub_head_btns = Array.from(document.querySelectorAll('#fvhead button')).filter(b => b.offsetParent !== null).map(b => b.textContent.trim());
  return o;
})()
