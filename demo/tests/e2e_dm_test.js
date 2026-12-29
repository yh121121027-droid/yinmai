(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const o = {};
  localStorage.clear();
  signIn({ m: 'email', email: 'bob@test.com', name: 'bob' }); await sleep(300);
  const k = await myKeys();
  o.did = k.did; o.did_form = /^did:ym:[A-Za-z0-9_-]{24}$/.test(k.did || '');
  const L = libCreate('测试构筑');
  libAddWork(L, { i: 'W9', t: 'Paper X', y: 2022, c: 5, a: 'Au', doi: '10.9/x' });
  const code = await deckEncode(L);
  const j = await deckDecode(code);
  o.has_sig = !!j.sig; o.has_pub = !!(j.by && j.by.dhPub && j.by.sigPub); o.by_did = j.by.did;
  // 验签
  const _o = Object.assign({}, j); delete _o.sig;
  o.sig_ok = await _verifyText(JSON.stringify(_o), j.sig, j.by.sigPub);
  // 篡改后验签应失败
  const _t = Object.assign({}, _o); _t.name = '篡改过';
  o.sig_bad_ok = await _verifyText(JSON.stringify(_t), j.sig, j.by.sigPub);
  // 端到端：模拟收件人 alice 的密钥对
  const aliceSig = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign','verify']);
  const aliceDh = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']);
  const aliceDhPub = await crypto.subtle.exportKey('jwk', aliceDh.publicKey);
  const aliceDhPriv = await crypto.subtle.exportKey('jwk', aliceDh.privateKey);
  const box = await _dmEncrypt('你好，这是端到端加密的私信', aliceDhPub);
  o.box_len = box.length;
  o.box_not_plain = box.indexOf('你好') < 0;
  const plain = await _dmDecrypt(box, k.dhPub, aliceDhPriv, aliceDhPub);
  o.dec_ok = plain === '你好，这是端到端加密的私信';
  // 用错误密钥解 → 应抛异常
  let wrong = false;
  try { const other = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']);
        await _dmDecrypt(box, k.dhPub, await crypto.subtle.exportKey('jwk', other.privateKey), await crypto.subtle.exportKey('jwk', other.publicKey)); }
  catch(e){ wrong = true; }
  o.wrong_key_fails = wrong;
  o.sans = getComputedStyle(document.body).fontFamily;
  localStorage.clear();
  return o;
})()
