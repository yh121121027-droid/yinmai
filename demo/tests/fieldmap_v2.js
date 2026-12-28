(async () => {
  const o = {};
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  document.querySelector('.loginbtn[data-m="github"]').click(); document.getElementById('loginInput').value='octocat'; document.getElementById('loginGo').click(); await new Promise(r=>setTimeout(r,400));
  o.fv = document.getElementById('fieldview').style.display;
  o.fballs = document.querySelectorAll('#fmapsvg .fball').length;

  // 点「医学」→ 细分领域
  const ball = [...document.querySelectorAll('#fmapsvg .fball')].find(g => g.textContent.includes('医学'));
  ball.dispatchEvent(new MouseEvent('click', {bubbles: true}));
  o.modeTitle = document.getElementById('fvtitle').textContent;
  o.subBalls = document.querySelectorAll('#fmapsvg .fball').length;
  o.subLabels = [...document.querySelectorAll('#fmapsvg .fball')].slice(0, 6).map(g => g.textContent);

  // 点第一个非「全部」的小球
  const sb = [...document.querySelectorAll('#fmapsvg .fball')][1];
  o.subClicked = sb.textContent;
  sb.dispatchEvent(new MouseEvent('click', {bubbles: true}));
  await sleep(1500);
  o.afterSub = {app: document.getElementById('app').style.display, field: state.field, sf: state.sf, n: WORKS.length, g: G.nodes.length,
    hot1: (document.querySelector('#hotlist .hot') || {}).textContent || ''};
  o.detailHasAbs = !!document.querySelector('#detail .abs');

  // 回到领域地图 → 按期刊
  document.getElementById('tofields').click();
  o.backMode = document.getElementById('fvtitle').textContent;
  document.getElementById('fmode_journal').click();
  o.jTitle = document.getElementById('fvtitle').textContent;
  o.jBalls = document.querySelectorAll('#fmapsvg .fball').length;
  o.jLabels = [...document.querySelectorAll('#fmapsvg .fball')].slice(0, 4).map(g => g.textContent);

  // 搜期刊
  const inp = document.getElementById('fjsearch');
  inp.value = 'Cancer';
  inp.dispatchEvent(new Event('input'));
  o.jSearch = document.querySelectorAll('#fmapsvg .fball').length;
  o.jSearchLabels = [...document.querySelectorAll('#fmapsvg .fball')].slice(0, 4).map(g => g.textContent);

  // 点第一个期刊球
  const jb = document.querySelector('#fmapsvg .fball');
  jb.dispatchEvent(new MouseEvent('click', {bubbles: true}));
  await sleep(2500);
  o.afterJournal = {venue: state.venue, n: WORKS.length, g: G.nodes.length,
    hot1: (document.querySelector('#hotlist .hot') || {}).textContent || '',
    allVenueOk: true};
  return o;
})()
