(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const o = {};
  const em = 'pwtest@example.com';
  const h = await pwHash('oldpass123');
  accPut({ email: em, salt: h.salt, hash: h.hash, provider: 'email', created: Date.now() });
  signIn({ m: 'email', email: em, name: em });
  pwDlg(); await sleep(100);
  o.dlg = !!document.getElementById('pwdmain');
  // 旧密码错
  document.getElementById('pwOld').value = 'wrongpass'; document.getElementById('pwNew').value = 'newpass456'; document.getElementById('pwOk').click(); await sleep(400);
  o.wrong_msg = document.getElementById('pwMsg').textContent;
  // 新密码太短
  document.getElementById('pwOld').value = 'oldpass123'; document.getElementById('pwNew').value = 'abc'; document.getElementById('pwOk').click(); await sleep(300);
  o.short_msg = document.getElementById('pwMsg').textContent;
  // 正确
  document.getElementById('pwOld').value = 'oldpass123'; document.getElementById('pwNew').value = 'newpass456'; document.getElementById('pwOk').click(); await sleep(800);
  o.dlg_closed = !document.getElementById('pwdmain');
  const a2 = accAll()[em];
  const t1 = await pwHash('newpass456', a2.salt);
  o.new_hash_match = t1.hash === a2.hash;
  const t0 = await pwHash('oldpass123', a2.salt);
  o.old_hash_match = t0.hash === a2.hash;
  // 非邮箱账号
  signIn({ m: 'github', email: 'github:octocat', name: 'GitHub octocat' });
  pwDlg(); await sleep(100);
  o.github_dlg = !!document.getElementById('pwdmain');
  localStorage.removeItem('ym_mode');
  return o;
})()
