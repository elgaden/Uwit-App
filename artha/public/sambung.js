/* Menyambungkan layar Artha ke server. Bentuknya sama dengan penyimpanan di Claude, jadi layarnya tidak perlu diubah.
   Perubahan dari bot atau orang lain diambil setiap beberapa detik selama layar terbuka. */
(()=>{
  const q=new URLSearchParams(location.hash.slice(1)),data=q.get('tgWebAppData'),kabar=(n,d)=>{try{const s=JSON.stringify(d||{});if(window.TelegramWebviewProxy)TelegramWebviewProxy.postEvent(n,s);else if(window.external?.notify)external.notify(JSON.stringify({eventType:n,eventData:d||{}}));else if(parent!==window)parent.postMessage(JSON.stringify({eventType:n,eventData:d||{}}),'https://web.telegram.org')}catch{}};
  if(data){kabar('web_app_ready');kabar('web_app_expand');kabar('web_app_setup_swipe_behavior',{allow_vertical_swipe:false});try{const t=JSON.parse(q.get('tgWebAppThemeParams')||'{}').bg_color;if(t){const n=parseInt(t.slice(1),16),l=(n>>16)*.3+(n>>8&255)*.59+(n&255)*.11;document.documentElement.dataset.theme=l<128?'dark':'light'}}catch{}history.replaceState(null,'',location.pathname)}
  let kunci='',rev=0,P=null,mati=false,sudah=false;const isi=new Map(),L=new Set();
  const minta=async(p,o={})=>{const r=await fetch(p,{...o,headers:{'content-type':'application/json','x-artha':'1',...(kunci?{authorization:'Bearer '+kunci}:{})}});if(!r.ok){const e=Error((await r.json().catch(()=>({}))).galat||'HTTP '+r.status);e.status=r.status;throw e}return r.json()};
  const tarik=()=>P||=(async()=>{const d=await minta('/api/data?sejak='+rev),S=new Set();rev=Math.max(rev,d.rev);sudah=true;for(const[j,r,v]of d.dok){if((isi.get(j)?.r||0)>=r)continue;isi.set(j,{r,v});S.add(j.split('/')[0])}for(const l of L)if(S.has(l.g)||!l.awal){l.awal=true;l.f()}})().finally(()=>P=null);
  const segar=async()=>{await P?.catch?.(()=>{});return tarik()};
  const tulis=async(j,v)=>{try{await minta('/api/dok',{method:'POST',body:JSON.stringify({j,isi:v,...(j==='pengaturan'?{rev:isi.get(j)?.r||0}:{})})})}catch(e){if(e.status===409)await segar();throw e}await segar()};
  const jalur=p=>p.replace(/^data\/users\/[^/]+\/(lists\/)?/,''),salin=v=>JSON.parse(JSON.stringify(v));
  const dok=j=>({id:j.split('/').pop(),set:v=>tulis(j,salin(v)),delete:()=>tulis(j,null),onSnapshot:f=>pantau(j.split('/')[0],()=>{const v=isi.get(j)?.v;f({id:j.split('/').pop(),exists:!!v,data:()=>v&&salin(v),metadata:{fromCache:false}})})});
  const pantau=(g,f)=>{const l={g,f,awal:false};L.add(l);if(sudah){l.awal=true;f()}return()=>L.delete(l)};
  const acak=()=>Date.now().toString(36)+[...crypto.getRandomValues(new Uint8Array(6))].map(v=>v.toString(36).padStart(2,'0')).join('');
  const db={doc:p=>dok(jalur(p)),collection:p=>{const c=jalur(p);return{doc:i=>dok(c+'/'+(i||acak())),onSnapshot:f=>pantau(c,()=>f({docs:[...isi].filter(([j,d])=>d.v&&j.startsWith(c+'/')).map(([j,d])=>({id:j.slice(c.length+1),data:()=>salin(d.v)})),metadata:{fromCache:false}}))}}};
  const mulai=(async()=>{if(data)kunci=(await minta('/api/masuk',{method:'POST',body:JSON.stringify({data})})).kunci;await tarik()})();mulai.catch(()=>{});
  setInterval(()=>{if(!document.hidden&&!mati)tarik().catch(e=>{if(e.status===401){mati=true;const m=document.getElementById('msg');m.textContent='Sesi habis. Kirim /artha ke bot Telegram untuk masuk lagi.';m.hidden=false}})},5000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!mati)tarik().catch(()=>{})});
  const unduh={save:async({filename,data:d})=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([d],{type:'text/csv;charset=utf-8'}));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)}};
  window.claude={use:async n=>{if(n==='downloads')return data?null:unduh;await mulai;return n==='db'?db:n==='user'?{id:async()=>'aku'}:null}};
})();
