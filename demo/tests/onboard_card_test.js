(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const o = {};
  localStorage.clear();
  signIn({ m: 'github', email: 'github:octocat', name: 'GitHub octocat' });
  await sleep(700);
  o.wizard_open = !!document.getElementById('onbdlg');
  document.getElementById('obName').value = '李四';
  document.getElementById('obOrg').value = '清华';
  document.getElementById('obNext').click(); await sleep(50);
  o.step2 = !!document.querySelector('#onbdlg [data-f]');
  document.querySelector('#onbdlg [data-f]').click();
  document.getElementById('obNext').click(); await sleep(50);
  o.step3 = !!document.getElementById('obDone');
  document.getElementById('obDone').click(); await sleep(100);
  o.wizard_closed = !document.getElementById('onbdlg');
  const p = profOf(state.user.uid);
  o.name = p.name; o.org = p.org; o.fields = p.fields; o.done = p.done;
  // 名片
  libCreate('示例库');
  openCard(); await sleep(100);
  o.card_open = !!document.getElementById('carddlg');
  o.card_has_name = document.getElementById('cardBody').textContent.indexOf('李四') >= 0;
  o.card_has_org = document.getElementById('cardBody').textContent.indexOf('清华') >= 0;
  document.getElementById('cardClose').click();
  // 资料对话框仍可打开
  openProfileDlg(false); await sleep(50);
  o.prof_open = !!document.getElementById('profdlg');
  o.prof_fields_ok = !!document.getElementById('profName');
  document.getElementById('profdlg').remove();
  localStorage.clear();
  return o;
})()
