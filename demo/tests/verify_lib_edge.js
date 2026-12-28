(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const o = {errs: []};
  window.addEventListener('error', e => o.errs.push(String(e.message).slice(0, 160)));
  localStorage.clear(); LIBS.length = 0; libSel = null;

  document.querySelector('.loginbtn[data-m="github"]').click(); document.getElementById('loginInput').value='octocat'; document.getElementById('loginGo').click(); await new Promise(r=>setTimeout(r,400));
  document.getElementById('btnlib2').click();
  o.libview = document.getElementById('libview').style.display;

  // 空名不应建库
  document.getElementById('lvnew').click(); await sleep(100);
  document.getElementById('dlginput').value = '   ';
  document.getElementById('dlgok').click(); await sleep(100);
  o.afterEmptyNew = LIBS.length;

  document.getElementById('lvnew').click(); await sleep(100);
  document.getElementById('dlginput').value = '我的第一篇';
  document.getElementById('dlgok').click(); await sleep(100);
  o.afterNew = LIBS.length;

  document.getElementById('lvclose').click();
  await enterFieldSub('27', '');
  document.querySelector('#hotlist .hot').click(); await sleep(500);
  addCurrentToLib(); await sleep(100);
  document.getElementById('dlgselect').value = LIBS[0].id;
  document.getElementById('dlgok').click(); await sleep(400);
  o.added = LIBS[0].works.length;

  addCurrentToLib(); await sleep(100);
  document.getElementById('dlgselect').value = LIBS[0].id;
  document.getElementById('dlgok').click(); await sleep(200);
  o.dupToast = document.getElementById('toast').textContent;
  o.afterDup = LIBS[0].works.length;

  openLibView(); await sleep(100);
  openLibGraph(LIBS[0].id); await sleep(600);
  o.graph = {nodes: G.nodes.length, pool: poolWorks().length, lib: state.lib};

  openLibView(); await sleep(100);
  document.getElementById('lvdel').click(); await sleep(100);
  document.getElementById('dlgselect').value = 'yes';
  document.getElementById('dlgok').click(); await sleep(200);
  o.afterDel = {libs: LIBS.length, stateLib: state.lib};

  return o;
})()
