(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const o = {};
  localStorage.clear();
  // 1) 邮箱登录 → 建档案 → 首次登录弹完善资料
  signIn({ m: 'email', email: 'abc@test.com', name: 'abc@test.com' });
  await sleep(700);
  o.uid1 = state.user.uid; o.primary1 = state.user.primary;
  o.onboard_dlg = !!document.getElementById('onbdlg');
  // 首次登录走三步引导向导（obName/研究方向/完成）
  document.getElementById('obName').value = '张三';
  document.getElementById('obOrg').value = '清华';
  document.getElementById('obNext').click(); await sleep(50);
  const f1 = document.querySelector('#onbdlg [data-f]'); if(f1) f1.click();
  document.getElementById('obNext').click(); await sleep(50);
  document.getElementById('obDone').click(); await sleep(150);
  o.done = !!profOf(o.uid1).done; o.pname = profOf(o.uid1).name;
  // 2) 往邮箱账号里塞一个文库
  libCreate('张三的库');
  const n1 = LIBS.length;
  // 3) 绑定 GitHub（直接走数据层）
  const P = profAll(), B = bindAll();
  B['github:octocat'] = o.uid1; P[o.uid1].bindings['github:octocat'] = 'github'; profSaveAll(P); bindSaveAll(B);
  // 4) 用 GitHub 登录 → 同一 uid，看到同一份文库
  signIn({ m: 'github', email: 'github:octocat', name: 'GitHub octocat' }); await sleep(200);
  o.uid2 = state.user.uid; o.same_uid = o.uid1 === o.uid2;
  o.primary2 = state.user.primary; o.libs_seen = LIBS.length;
  // 5) 解绑保护：只剩一个解绑
  const d = document.getElementById('profdlg'); if (d) d.remove();
  openProfileDlg(false); await sleep(150);
  o.dlg_rows = document.querySelectorAll('#profdlg .fmbtn').length;
  o.prof_name_shown = document.getElementById('profName').value;
  // 6) 老用户迁移：手动建一个无 uid 的 session
  localStorage.removeItem('ym_profiles_v1'); localStorage.removeItem('ym_bindings_v1');
  // 注意：绑定关系在 localStorage 里，删了模拟「老版本」
  o.ok = true;
  return o;
})()
