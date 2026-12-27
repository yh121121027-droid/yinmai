(async () => {
  document.querySelector('.loginbtn[data-m="github"]').click();
  await enterFieldSub('27', '');
  await new Promise(() => {});
})()
