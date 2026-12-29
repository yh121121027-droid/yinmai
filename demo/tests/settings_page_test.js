(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const errs = []; window.onerror = (m) => errs.push(String(m));
  const box = document.getElementById('intro'); if (box) box.style.display = 'none';
  localStorage.setItem('ym_mode', 'local');
  state.user = { m: 'github', email: 'github:octocat', name: 'GitHub octocat' };
  const o = { errs };
  settingsOpen(); await sleep(100);
  const d = document.getElementById('setpage');
  o.open = !!d && d.style.display === 'flex';
  o.title = d.querySelector('.sph b').textContent;
  o.rows = Array.from(d.querySelectorAll('.srow')).map(x => x.textContent.replace(/\s+/g, ' ').trim());
  // 进二级页：界面与显示
  d.querySelector('[data-act="display"]').click(); await sleep(60);
  o.title2 = d.querySelector('.sph b').textContent;
  o.rows2 = Array.from(d.querySelectorAll('.srow')).map(x => x.textContent.replace(/\s+/g, ' ').trim()).slice(0, 4);
  // 切深色
  const t0 = curTheme(); d.querySelector('[data-act="theme"]').click(); await sleep(60);
  o.theme_changed = curTheme() !== t0;
  // 选松石绿
  d.querySelector('[data-act="scheme:teal"]').click(); await sleep(60);
  o.scheme_ok = curScheme().id === 'teal';
  // 返回上一级
  document.getElementById('setback').click(); await sleep(50);
  o.back_title = d.querySelector('.sph b').textContent;
  // 存储空间
  d.querySelector('[data-act="storage"]').click(); await sleep(50);
  o.storage_rows = Array.from(d.querySelectorAll('.srow')).map(x => x.textContent.replace(/\s+/g, ' ').trim());
  // 关闭
  settingsClose();
  o.closed = d.style.display === 'none';
  // 我的菜单只有4项
  openMyMenu(); await sleep(50);
  o.menu = Array.from(document.querySelectorAll('#mymenu button')).map(b => b.textContent.trim());
  myMenuClose();
  setScheme('slate'); applyTheme('light');
  return o;
})()
