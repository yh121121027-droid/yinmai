(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const mb = () => Math.round(performance.memory.usedJSHeapSize / 1e6);
  const o = {before: mb()};
  document.querySelector('.loginbtn[data-m="github"]').click(); document.getElementById('loginInput').value='octocat'; document.getElementById('loginGo').click(); await new Promise(r=>setTimeout(r,400));
  await sleep(200);
  o.afterLogin = mb();
  await enterFieldSub('27', '');
  await sleep(300);
  o.afterMed = {heapMB: mb(), n: WORKS.length, idx: idx.length};
  await enterFieldSub('33', '');
  await sleep(300);
  o.afterSoc = {heapMB: mb(), n: WORKS.length};
  printOut = o;
  return o;
})()
