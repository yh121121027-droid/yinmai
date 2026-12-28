(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const o = {};
  localStorage.setItem('ym_mode', 'local');
  localStorage.setItem('ym_theme', 'dark');
  setScheme('teal');
  o.sc = curScheme().name;
  o.heat_mid = heatColor(0.5);
  o.heat_blue_scheme = (function(){ setScheme('blue'); const h = heatColor(0.5); setScheme('teal'); return h; })();
  o.pal0 = curScheme().pal[0];
  state.user = { m: 'github', email: 'github:octocat', name: 'GitHub octocat' };
  showFields(); await sleep(600);
  o.balls = document.querySelectorAll('#fmapsvg .fball').length;
  const c0 = document.querySelector('#fmapsvg .fball circle');
  o.ball_fill = c0 ? c0.getAttribute('fill') : '';
  o.scheme_btn = document.querySelectorAll('.schemebtn').length;
  document.querySelector('.schemebtn').click(); await sleep(100);
  o.pop = !!document.getElementById('schemepop');
  o.items = document.querySelectorAll('#schemepop .schitem').length;
  document.querySelector('#schemepop .schitem[data-s="warm"]').click(); await sleep(200);
  o.after = curScheme().name;
  o.lg = (document.getElementById('lggrad') || {}).style ? document.getElementById('lggrad').style.background.slice(0, 40) : '';
  setScheme('blue');
  return o;
})()
