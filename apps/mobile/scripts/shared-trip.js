(() => {
  const match=location.pathname.match(/^\/share\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i);
  const key=location.hash.slice(1);
  if(!match||!/^[0-9a-f]{64}$/.test(key)){
    document.querySelector('#status').textContent='Open the full invitation link. The shared trip requires its private link token.';
    return;
  }
  // Token stays in URL fragment; never sent in HTTP path or query.
  location.replace('https://api.renish474.workers.dev/group/#'+match[1]+'.'+key);
})();
