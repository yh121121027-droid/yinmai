(async () => {
  const o = {};
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  o.loginShown = getComputedStyle(document.getElementById('login')).display;
  o.appDisplay = document.getElementById('app').style.display;

  // 邮箱登录
  document.querySelector('.loginbtn[data-m="email"]').click();
  o.step2 = document.getElementById('loginstep2').style.display;
  document.getElementById('loginInput').value = 'test@example.com';
  document.getElementById('loginGo').click();
  o.fieldview = document.getElementById('fieldview').style.display;
  o.appAfterLogin = document.getElementById('app').style.display;
  o.fballs = document.querySelectorAll('#fmapsvg .fball').length;
  o.xballs = document.querySelectorAll('#fmapsvg .xball').length;
  o.fvuser = document.getElementById('fvuser').textContent;
  o.labels = [...document.querySelectorAll('#fmapsvg .fball')].slice(0, 5).map(g => g.textContent);

  // 点「医学」球
  const ball = [...document.querySelectorAll('#fmapsvg .fball')].find(g => g.textContent.includes('医学'));
  o.ballFound = !!ball;
  if (ball) ball.dispatchEvent(new MouseEvent('click', {bubbles: true}));
  await sleep(1500);
  o.appShown = document.getElementById('app').style.display;
  o.field = state.field;
  o.n = WORKS.length;
  o.gnodes = G.nodes.length;
  o.hot1 = (document.querySelector('#hotlist .hot') || {}).textContent || '';
  // 节点标签是否可见
  const tnode = document.querySelector('#graph .node text');
  o.nodeLabelOpacity = tnode ? tnode.getAttribute('opacity') : null;
  o.nodeLabelText = tnode ? tnode.textContent.slice(0, 30) : null;
  // 点第一只热门文献看详情
  const hot0 = document.querySelector('#hotlist .hot');
  if (hot0) hot0.click();
  await sleep(120);
  o.detailTitle = (document.querySelector('#detail h2') || {}).textContent || '';
  o.detailHasAbs = !!document.querySelector('#detail .abs');

  // 返回领域地图
  document.getElementById('tofields').click();
  o.backToFields = document.getElementById('fieldview').style.display;
  // 点一个交叉球
  const xb = document.querySelector('#fmapsvg .xball');
  if (xb) xb.dispatchEvent(new MouseEvent('click', {bubbles: true}));
  await sleep(2000);
  o.afterCross = {field: state.field, n: WORKS.length, g: G.nodes.length};
  return o;
})()
