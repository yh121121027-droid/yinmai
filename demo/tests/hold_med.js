(async () => {
  state.user={m:'github',email:'github:octocat',name:'GitHub octocat'}; document.getElementById('fvuser').textContent='已登录：GitHub octocat'; showFields(); await new Promise(r=>setTimeout(r,150));
  await enterFieldSub('27', '');
  await new Promise(() => {});
})()
