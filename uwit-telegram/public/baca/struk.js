/* Memahami hasil baca: total, tempat, tanggal, jenis. Prinsipnya: angka hanya dipakai bila ada alasannya
   (label total, tulisan Rp/IDR, atau tunai dikurangi kembali). Kalau tidak ada, hasilnya kosong, bukan tebakan. */
var Struk=(()=>{
  // susun potongan teks jadi baris, dengan kemiringan foto diperhitungkan
  function baris(B){if(!B.length)return[];const a=[...B].filter(b=>b.w>b.h*3).map(b=>b.a).sort((x,y)=>x-y),m=a[a.length>>1]||0,c=Math.cos(m),s=Math.sin(m);
    const P=B.map(b=>({...b,u:b.x*c+b.y*s-b.w/2,v:-b.x*s+b.y*c})).sort((x,y)=>x.v-y.v),R=[];
    for(const p of P){let r=null;for(const q of R)if(Math.abs(q.v-p.v)<.55*Math.min(q.h,p.h)&&q.c.every(z=>p.u>z.u+z.w*.8||z.u>p.u+p.w*.8)&&(!r||Math.abs(q.v-p.v)<Math.abs(r.v-p.v)))r=q;if(r){r.c.push(p);r.v=r.c.reduce((x,z)=>x+z.v,0)/r.c.length;r.h=Math.max(r.h,p.h)}else R.push({v:p.v,h:p.h,c:[p]})}
    return R.sort((x,y)=>x.v-y.v).map(r=>{r.c.sort((x,y)=>x.u-y.u);return{v:r.v,h:r.h,c:r.c,t:r.c.map(z=>z.t).join('  ')}})}
  const rapi=s=>s.replace(/[，﹐]/g,',').replace(/[：]/g,':').replace(/[．。]/g,'.');
  const digit=s=>s.replace(/[OoQD]/g,'0').replace(/[Il|!]/g,'1').replace(/S/g,'5').replace(/B/g,'8');
  // semua nominal dalam satu teks. Ribuan harus tiga angka; nomor telepon, NPWP, dan kartu ditolak.
  function uang(t){t=rapi(t);const H=[];const re=/(rp\.?|idr|1dr|ldr)?\s*[:=]?\s*([-(]?)((?:[\dOoQIl|SB]{1,3}(?:\s?[.,]\s?[\dOoQIl|SB]{3})+(?:[.,]\d{2})?(?![\dA-Za-z]))|\d{3,8}(?![\d]))/gi;let m;
    while(m=re.exec(t)){const rpx=!!m[1],raw=m[3],i=m.index+m[0].length-raw.length,be=t.slice(Math.max(0,i-1),i),af=t.slice(i+raw.length,i+raw.length+2);
      if(/[\dA-Za-z*]/.test(be)&&!rpx||/^[-\/.,:]\s?\d/.test(af)||/^\s?[*%]/.test(af))continue;if(!/\d/.test(raw))continue;if(/[-\/]$/.test(be)&&/\d\s?[-\/]$/.test(t.slice(0,i)))continue;
      let d=digit(raw.replace(/\s/g,''));const g=/^\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?$/.test(d);if(g)d=d.replace(/[.,]\d{2}$/,'').replace(/[.,]/g,'');const n=+d;
      if(!(n>=100&&n<1e10))continue;H.push({n,rp:rpx,titik:g,neg:!!m[2]&&!rpx,i})}
    return H}
  const K={
    kuat:/grand\s*total|\b[a-z]{4,5}\s*be[l1i]an[jl]a\b|total\s*(?:belanja|bayar|pembayaran|payment|tagihan|harga|transaksi|akhir|due|amount)|(?:jumlah|total)\s*(?:yang\s*)?(?:di)?bayar|top\s*up\s*amount|nominal(?!\s*(?:pulsa|bayar|uang|tunai))|\bamount\b|jumlah\s*(?:transfer|tagihan)|harga\s*(?:total|akhir)/i,
    biasa:/\btota[l1i]\b|\bjumlah\b/i,bukan:/item|qty|disc|diskon|hemat|poin|point|barang|sub\s*-?\s*tota|ppn|dpp|pajak|kembali|tunai|saldo|pcs/i,
    sub:/sub\s*-?\s*tota/i,tunai:/\b(?:tuna[il1]|cash|bayar|dibayar)\b/i,kembali:/ke[a-z]{1,2}ba[l1i]|change/i,non:/non\s*-?\s*tuna[il1]|qris|debit|kredit|gopay|ovo|dana|shopeepay|\bcard\b|e-?money|flazz/i,
    kalimat:/(?:sebesar|senilai|transfer(?:\s+of)?|pembayaran(?:\s+sebesar)?)\s*(?:rp\.?|idr)/i};
  const BLN={jan:1,feb:2,mar:3,apr:4,may:5,mei:5,jun:6,jul:7,aug:8,agu:8,ags:8,sep:9,oct:10,okt:10,nov:11,dec:12,des:12},p2=n=>String(n).padStart(2,'0');
  function tanggal(R,kini){const ok=(y,m,d)=>{y=+y;if(y<100)y+=2000;m=+m;d=+d;const t=new Date(y,m-1,d);if(t.getMonth()!==m-1||m<1||y<2015)return null;const s=`${y}-${p2(m)}-${p2(d)}`;return s<=kini?s:null};
    for(const r of R){const t=rapi(r.t).replace(/v[.\s]*20\d\d[.\d]*/ig,'').replace(/jatuh\s*tempo[^\d]*\d{1,2}[-\s\/.]\w+[-\s\/.]\d{2,4}/i,'');let m,x;if((m=t.match(/(\d{1,2})[\s\-\/.]*(jan|feb|mar|apr|ma[yi]|jun|jul|aug|agu|ags|sep|o[ck]t|nov|de[cs])[a-z]*[\s\-\/.,']*(20\d\d|\d{2}(?!\d))/i))&&(x=ok(m[3],BLN[m[2].toLowerCase()],m[1])))return x;
      if((m=t.match(/(?<!\d)(20\d\d)[-\/.](\d{1,2})[-\/.](\d{1,2})(?!\d)/))&&(x=ok(m[1],m[2],m[3])))return x;
      if((m=t.match(/(?<![\d.])(\d{1,2})\s?[-\/.]\s?(\d{1,2})\s?[-\/.]\s?(20\d\d|\d{2})(?![\d.])/))&&(x=ok(m[3],m[2],m[1])||(+m[2]>12?ok(m[3],m[1],m[2]):null)))return x}return null}
  const TOKO=[[/indomaret|indomarco/i,'Indomaret'],[/alfamart|alfaria/i,'Alfamart'],[/alfamidi/i,'Alfamidi'],[/superindo|super indo/i,'Superindo'],[/hypermart/i,'Hypermart'],[/tokopedia/i,'Tokopedia'],[/shopee/i,'Shopee'],[/pertamina|spbu/i,'SPBU'],[/k-?24/i,'Apotek K-24'],[/\bo!?\s?save\b/i,'O!Save'],[/flazz/i,'Isi Flazz'],[/cash withdrawal|tarik tunai/i,'Tarik tunai'],[/hokben/i,'HokBen'],[/starbucks/i,'Starbucks'],[/mcdonald/i,"McDonald's"],[/\bkfc\b/i,'KFC'],[/allianz/i,'Allianz'],[/\bpln\b|token listrik/i,'Listrik PLN'],[/pdam/i,'PDAM'],[/bpjs/i,'BPJS']];
  function tempat(R){for(let i=0;i<R.length;i++){const m=R[i].t.match(/(?:payment\s*to|merchant\s*name|nama\s*merchant|penerima|dibayar\s*ke|bayar\s*ke|to\s*merchant)\s*:?\s*(.*)$/i);if(m){let s=(R[i].c.length>1?R[i].c[R[i].c.length-1].t:m[1]).trim();const nx=R[i+1];if(s&&nx&&nx.c.length===1&&nx.c[0].u>.25&&nx.v-R[i].v<R[i].h*2.6&&!/acquirer|rrn/i.test(nx.t))s+=' '+nx.t.trim();s=s.replace(/^[^\wÀ-ÿ]+|[\s,.]+$/g,'');if(s.length>2)return/spbu/i.test(s)?'SPBU '+(s.split(/[,]/).pop().trim().replace(/^SPBU\b.*/i,'')||''):s.slice(0,60)}}
    const all=R.map(r=>r.t).join(' ');for(const[r,n]of TOKO)if(r.test(all))return n;
    for(const r of R.slice(0,6)){const s=r.t.replace(/\s+/g,' ').trim();if(/[A-Za-z]{4}/.test(s)&&s.length<34&&!/\bbca\b|grupbca|whatsapp|successful|berhasil|npwp|^jl|jalan|telp|www|http|\d{4}/i.test(s)&&(s.match(/[A-Za-z]/g)||[]).length/s.length>.7)return s}return''}
  const TETAP=/\bpln\b|token|listrik|pdam|bpjs|premi|polis|asuransi|allianz|prudential|internet|indihome|wifi|cicilan|angsuran|\bkpr\b|\bspp\b|iuran|pajak bumi|flazz|e-?money|spbu|pertamina/i;

  function pahami(B,kini){
    const R=baris(B),hs=B.map(b=>b.h).sort((x,y)=>x-y),mid=hs[hs.length>>1]||1,C=[],add=(n,s,k)=>{if(n>=100)C.push({n,s,k})};
    let tunai=0,kembali=null,sub=0;
    R.forEach((r,i)=>{let U=uang(r.t).filter(u=>!u.neg);const ada=re=>re.test(rapi(r.t));
      // label di kiri dan angkanya di baris berikut
      const label=ada(K.kuat)||ada(K.biasa);if(!U.length&&label&&R[i+1]&&!/[A-Za-z]{4}/.test(R[i+1].t.replace(/rp|idr/i,'')))U=uang(R[i+1].t);
      const u=U[U.length-1];
      if(ada(K.kembali)){const m=rapi(r.t).match(/\b[0O]\s*$/);if(u)kembali=u.n;else if(m)kembali=0;return}
      if(!u||!(u.titik||u.rp||u.n>=1000)||u.n<200)return;
      if(ada(/tota[l1i]\s*[il1]tem/i)&&u.titik){add(u.n,42,'jumlah barang');return}
      if(ada(K.sub)){sub=u.n;add(u.n,28,'subtotal');return}
      if(ada(K.kuat)&&!/item|qty|disc|diskon|hemat/i.test(r.t)){add(u.n,ada(/grand|belanja|bayar|payment|tagihan/i)?90:75,'total');return}
      if(ada(K.kalimat)){const q=uang(rapi(r.t).slice(rapi(r.t).search(K.kalimat)))[0];if(q)add(q.n,80,'kalimat');return}
      if(ada(K.non)&&!ada(/kartu|card\s*(?:id|n)|number|no\./i)&&u.titik&&!u.rp){add(u.n,58,'nontunai');return}
      if(ada(K.tunai)&&!ada(/total|non/i)){tunai=u.n;return}
      if(ada(K.biasa)&&!ada(K.bukan)){add(u.n,66,'total');return}
      if(u.rp&&(u.titik||u.n>=1000)){const big=r.h/mid;add(u.n,r.c.length===1&&big>1.25?84:44,'rupiah')}
    });
    if(tunai&&kembali!==null&&tunai>kembali)add(tunai-kembali,62,'kembalian');else if(tunai&&kembali===null)add(tunai,34,'tunai');
    // bukti yang saling cocok saling menguatkan
    const G=new Map();for(const c of C){const g=G.get(c.n)||{n:c.n,s:0,k:new Set()};g.s=Math.max(g.s,c.s);g.k.add(c.k);G.set(c.n,g)}
    const L=[...G.values()].map(g=>({...g,s:g.s+(g.k.size-1)*14})).sort((a,b)=>b.s-a.s||b.n-a.n),top=L[0],all=R.map(r=>r.t).join(' ');
    return{total:top&&top.s>=40?top.n:null,yakin:!!top&&(top.k.size>1||top.s>=84),tanggal:tanggal(R,kini),tempat:tempat(R),jenis:TETAP.test(all)?'Biaya Tetap':'Jajan',baris:R.map(r=>r.t)}}

  // slip gaji: gaji bersih, lembur, bonus
  function slip(B,kini){const R=baris(B),cari=re=>{for(let i=0;i<R.length;i++)if(re.test(rapi(R[i].t))){const u=uang(R[i].t);if(u.length)return u[u.length-1].n;const v=R[i+1]&&!/[A-Za-z]{4}/.test(R[i+1].t)?uang(R[i+1].t):[];if(v.length)return v[v.length-1].n}return 0};
    const all=R.map(r=>r.t).join(' '),m=all.match(/\b(jan|feb|mar|apr|ma[yi]|jun|jul|aug|agu|sep|o[ck]t|nov|de[cs])[a-z]*[\s\-]*(20\d\d)/i);
    return{bersih:cari(/take\s*home|gaji\s*bersih|diterima|net(?:to)?\s*(?:pay|salary)|penerimaan\s*bersih/i)||null,lembur:cari(/lembur|overtime/i),bonus:cari(/bonus|insentif|\bthr\b|incentive/i),bulan:m?`${m[2]}-${p2(BLN[m[1].toLowerCase()])}`:null,tanggal:tanggal(R,kini),baris:R.map(r=>r.t)}}
  return{pahami,slip,baris,uang}})();
if(typeof module!=='undefined')module.exports=Struk;
