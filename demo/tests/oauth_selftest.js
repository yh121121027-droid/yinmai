// oauth 自测：假授权服务器（本地 http）+ 本地回调，跑通 orcid / github 授权码 + 设备码
const http = require('http');
const o = require('../oauth.js');

const PORT = 51899;
function srv(handler) {
  return new Promise(res => {
    const s = http.createServer(handler);
    s.listen(0, '127.0.0.1', () => res({ s, port: s.address().port }));
  });
}

(async () => {
  let stateSeen = null;
  // 假 token 端点
  const tok = await srv((req, res) => {
    let b = '';
    req.on('data', c => b += c);
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      if (b.includes('device_code')) {
        res.end(JSON.stringify({ access_token: 'gho_dev' }));
      } else if (b.includes('code=goodcode')) {
        res.end(JSON.stringify({ access_token: 'at1', orcid: '0000-0002-1825-0097', name: 'Sofia Garcia' }));
      } else {
        res.end(JSON.stringify({ error: 'invalid_grant', error_description: 'bad code' }));
      }
    });
  });
  // 假 user 端点
  const usr = await srv((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ login: 'octocat', name: 'The Octocat' }));
  });
  // 假设备码端点
  const dev = await srv((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ device_code: 'dc1', user_code: 'ABCD-1234', verification_uri: 'https://github.com/login/device', interval: 5 }));
  });

  const base = 'http://127.0.0.1:' + tok.port;

  // --- orcid：open 回调里模拟浏览器跳回 /callback ---
  const p1 = o.orcidLogin({
    clientId: 'cid', clientSecret: 'csec',
    authorizeUrl: base + '/oauth/authorize',
    tokenUrl: base + '/oauth/token',
    open: (u) => {
      stateSeen = new URL(u).searchParams.get('state');
      http.get(o.OAUTH_CB + '?code=goodcode&state=' + stateSeen, (r) => r.resume());
    },
  });
  const r1 = await p1;
  console.log('orcid', JSON.stringify(r1));

  // --- github 授权码 ---
  const p2 = o.githubLogin({
    clientId: 'cid', clientSecret: 'csec',
    authorizeUrl: base + '/login/oauth/authorize',
    tokenUrl: base + '/login/oauth/access_token',
    userUrl: 'http://127.0.0.1:' + usr.port + '/user',
    open: (u) => {
      const st = new URL(u).searchParams.get('state');
      http.get(o.OAUTH_CB + '?code=goodcode&state=' + st, (r) => r.resume());
    },
  });
  console.log('github', JSON.stringify(await p2));

  // --- 设备码 ---
  const d = await o.githubDeviceStart({ clientId: 'cid', deviceUrl: 'http://127.0.0.1:' + dev.port + '/device/code' });
  console.log('device_start', JSON.stringify(d));
  const p = await o.githubDevicePoll({ clientId: 'cid', deviceCode: d.device_code,
    tokenUrl: base + '/login/oauth/access_token', userUrl: 'http://127.0.0.1:' + usr.port + '/user' });
  console.log('device_poll', JSON.stringify(p));

  // --- 回调 state 不对要报错 ---
  const p3 = o.orcidLogin({
    clientId: 'cid', clientSecret: 'csec',
    authorizeUrl: base + '/oauth/authorize', tokenUrl: base + '/oauth/token',
    open: () => { http.get(o.OAUTH_CB + '?code=goodcode&state=WRONG', (r) => r.resume()); },
  });
  try { await p3; console.log('bad_state NOT rejected'); } catch(e){ console.log('bad_state', 'rejected:', e.message); }

  tok.s.close(); usr.s.close(); dev.s.close();
  process.exit(0);
})();
