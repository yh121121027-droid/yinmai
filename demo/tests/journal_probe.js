(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  document.querySelector('.loginbtn[data-m="github"]').click(); document.getElementById('loginInput').value='octocat'; document.getElementById('loginGo').click(); await new Promise(r=>setTimeout(r,400));
  document.getElementById('fmode_journal').click();
  const inp = document.getElementById('fjsearch');
  inp.value = 'Cancer Research';
  inp.dispatchEvent(new Event('input'));
  const jb = document.querySelector('#fmapsvg .fball');
  jb.dispatchEvent(new MouseEvent('click', {bubbles: true}));
  await sleep(2500);
  const pool = poolWorks();
  const bad = pool.filter(w => w.v !== state.venue).length;
  return {venue: state.venue, pool: pool.length, bad, first: pool[0] ? [pool[0].t.slice(0,50), pool[0].v] : null,
          top: pool.slice().sort((a,b)=>b.c-a.c)[0].t.slice(0,60),
          hotDom: (document.querySelector('#hotlist .hot')||{}).textContent || ''};
})()
