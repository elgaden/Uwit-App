/* Otak obrolan uwit: mengubah kalimat biasa jadi catatan. Tanpa API, tanpa koneksi.
   Dipakai di layar chat uwit, dan bisa dipakai apa adanya oleh bot di server.
   Obrolan.paham(teks, k) -> {aksi, ...}. Fungsi ini tidak menyimpan apa-apa; pemanggil yang menyimpan.
   k = {hari:'YYYY-MM-DD', accs:[{id,name}], bills:[{id,name,amt,day}], akun:'id kantong bawaan'} */
var Obrolan=(()=>{
  const p2=n=>String(n).padStart(2,'0'),iso=d=>`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`,tgl=s=>{const[a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c)};
  const rata=s=>s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
  const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  // "dua puluh lima ribu" -> 25000
  const SAT={nol:0,satu:1,se:1,dua:2,tiga:3,empat:4,lima:5,enam:6,tujuh:7,delapan:8,sembilan:9,sepuluh:10,sebelas:11},SLANG={goceng:5e3,ceban:1e4,noceng:2e3,gocap:5e4,seceng:1e3};
  function kata(t){return t.replace(/\b(?:(?:se|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|belas|puluh|ratus|seratus|setengah|koma)\s+)+(?:ribu|juta)\b|\b(?:seribu|sejuta)\b/g,m=>{if(m==='seribu')return'1000';if(m==='sejuta')return'1000000';
      const w=m.split(/\s+/),sk=w.pop()==='juta'?1e6:1e3;let n=0,c=0;for(const x of w){if(x==='setengah')n+=.5;else if(x==='seratus')n+=100;else if(x==='ratus'){n+=c*100;c=0}else if(x==='puluh'){n+=c*10;c=0}else if(x==='belas'){n+=c+10;c=0}else if(x in SAT)c=SAT[x]}n=(n+c)*sk;return n?' '+Math.round(n)+' ':m})
    .replace(/\b(goceng|ceban|noceng|gocap|seceng)\b/g,m=>SLANG[m])}
  function nominal(t){const C=[];const re=/(rp\.?\s*)?(\d+(?:[.,]\d+)*)\s*(ribu|rebu|rb|k|jt|juta)?(?![\p{L}\d])/giu;let m;
    while(m=re.exec(t)){if(/[\p{L}\d\/\-]/u.test(t[m.index-1]||' ')||/^[\/\-]\d/.test(t.slice(re.lastIndex)))continue;const s=m[2],u=(m[3]||'').toLowerCase(),g=/^\d{1,3}(?:[.,]\d{3})+$/.test(s);let n;
      if(g&&!/^j/.test(u))n=+s.replace(/[.,]/g,'')*(u?1e3:1);else if(/^\d+$/.test(s))n=+s*(!u?1:/^j/.test(u)?1e6:1e3);else if(u&&/^\d+[.,]\d+$/.test(s))n=+s.replace(',','.')*(/^j/.test(u)?1e6:1e3);else continue;
      n=Math.round(n);if(n>0&&n<1e13)C.push({n,i:m.index,j:re.lastIndex,kuat:!!(u||m[1]||g)})}
    const k=C.filter(c=>c.kuat);return k.length?k[k.length-1]:C.filter(c=>c.n>=500).pop()||null}
  function tanggal(t,hari){const h=tgl(hari),mundur=n=>{const d=tgl(hari);d.setDate(d.getDate()-n);return iso(d)};let m;
    if(m=t.match(/\b(?:kemarin\s+lusa|kemaren\s+lusa|dua hari (?:yang )?lalu)\b/))return{d:mundur(2),s:m[0]};if(m=t.match(/\b(?:kemarin|kemaren|kmrn|semalam|tadi malam)\b/))return{d:mundur(1),s:m[0]};if(m=t.match(/\b(?:hari ini|barusan|tadi(?: (?:pagi|siang|sore))?)\b/))return{d:hari,s:m[0]};
    if(m=t.match(/\b(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\b/)){const y=m[3]?+m[3]<100?2000+ +m[3]:+m[3]:h.getFullYear(),d=new Date(y,m[2]-1,+m[1]);if(d.getMonth()===m[2]-1)return{d:iso(d>h&&!m[3]?new Date(y-1,m[2]-1,+m[1]):d),s:m[0]}}
    if(m=t.match(/\b(?:tgl|tanggal)\s*(\d{1,2})\b/)){let d=new Date(h.getFullYear(),h.getMonth(),+m[1]);if(d>h)d=new Date(h.getFullYear(),h.getMonth()-1,+m[1]);if(+m[1]>0&&+m[1]<32)return{d:iso(d),s:m[0],hari:+m[1]}}
    return null}
  // cari nama (kantong atau tagihan): nama lengkap dulu, lalu kata depannya bila hanya satu yang cocok
  function cari(t,L){const s=' '+rata(t)+' ',H=[];for(const x of L){const n=rata(x.name);if(n&&s.includes(' '+n+' '))H.push({x,i:s.indexOf(' '+n+' '),n})}
    for(const x of L){if(H.some(h=>h.x===x))continue;const w=rata(x.name).split(' ')[0];if(w.length<3||/^(bank|kartu|dompet|tagihan|cicilan|uang)$/.test(w)&&rata(x.name)!==w)continue;if(L.filter(y=>rata(y.name).split(' ')[0]===w).length===1&&s.includes(' '+w+' '))H.push({x,i:s.indexOf(' '+w+' '),n:w,umum:/^(listrik|paket|internet|air|gas|sewa|pulsa)$/.test(w)})}
    for(const x of L){if(H.some(h=>h.x===x))continue;const w=rata(x.name).split(' ');if(/^(bank|cicilan|tagihan|kartu)$/.test(w[0])&&w[1]&&s.includes(' '+w[1]+' '))H.push({x,i:s.indexOf(' '+w[1]+' '),n:w[1]})}
    return H.sort((a,b)=>a.i-b.i)}
  const TETAP=/listrik|\bpln\b|token|pulsa|kuota|internet|wifi|indihome|pdam|\bair\b|bpjs|cicil|\bkpr\b|asuransi|sekolah|\bspp\b|sewa|kontrakan|\bkos\b|langganan|netflix|spotify|pajak|bensin|flazz|e-?money|e-?toll/i;
  const MASUK=/\b(gaji|gajian|digaji|terima|nerima|dapat|dapet|pemasukan|masuk|bonus|lembur|thr|cair|refund|cashback|dikasih|dibayar)\b/;
  const besar=(s,asli='')=>{const W=asli.match(/[\p{L}\p{N}&'.+-]+/gu)||[];return s.split(' ').map(w=>W.find(x=>x.toLowerCase()===w)||w).join(' ').replace(/^\p{L}/u,c=>c.toUpperCase())};

  function satu(asli,k){
    let t=kata(' '+asli.toLowerCase().replace(/\s+/g,' ')+' ').replace(/\s+/g,' ');const kosong=rata(t)==='';
    const d=tanggal(t,k.hari),tn=d?t.replace(d.s,' '):t,u=nominal(tn),A=cari(tn,k.accs),B=cari(tn,k.bills||[]);
    if(!u){
      if(/\b(hapus|batal|batalkan|urungkan|undo|salah)\b/.test(t))return{aksi:'urung'};
      if(/\b(bayar|lunas|lunasi|dibayar|udah bayar|sudah bayar)\b/.test(t)&&B.length&&!/\?/.test(t))return{aksi:'bayar',bill:B[0].x.id,date:d?.d||k.hari,acc:A.find(a=>!B.some(b=>b.n===a.n))?.x.id};
      if(/\b(tagihan|jatuh tempo|tempo|cicilan)\b/.test(t))return{aksi:'tagihan',bill:B[0]?.x.id};
      if(/\b(saldo|sisa|duit|uang)\b/.test(t))return{aksi:'saldo',acc:A[0]?.x.id};
      if(/\b(pengeluaran|keluar|habis|boros|pemasukan|laporan|rekap|total)\b/.test(t))return{aksi:'rekap',jangka:/hari ini|today/.test(t)?'hari':/minggu/.test(t)?'minggu':'bulan'};
      if(B.length)return{aksi:'tagihan',bill:B[0].x.id};if(A.length)return{aksi:'saldo',acc:A[0].x.id};
      if(kosong||/\b(bantu|bantuan|help|halo|hai|hi|bisa apa|cara|contoh|menu|makasih|terima kasih|thanks)\b/.test(t))return{aksi:'bantu',makasih:/makasih|terima kasih|thanks/.test(t)};
      return{aksi:'bingung'}}
    if(/\b(tambah|tambahin|buat|bikin|catat)\w*\s+tagihan\b|\btagihan\b.*\b(?:tiap|setiap)\b/.test(t)){let n=tn.slice(0,u.i)+' '+tn.slice(u.j);n=n.replace(/\b(?:tolong|tambah|tambahin|buat|bikin|catat|catatin|tagihan|tiap|setiap|bulan|bulanan|tanggal|tgl|sebesar|per)\b/g,' ').replace(/\b\d{1,2}\b/g,' ').replace(/[^\p{L}\p{N}\s&.+-]/gu,' ').replace(/\s+/g,' ').trim();
      const h=t.match(/\b(?:tgl|tanggal)\s*(\d{1,2})\b/);return{aksi:'tagihan-baru',name:besar(n,asli)||'Tagihan',amt:u.n,day:h&&+h[1]>0&&+h[1]<32?+h[1]:null}}
    const ke=tn.match(/\bke\s+(.+)$/),dari=tn.match(/\bdari\s+(.+?)(?=\bke\b|$)/);let type='out',acc=A[0]?.x.id,to=null;
    if(A.length>1||/\b(pindah|pindahin|pindahkan|transfer|tf|top ?up|isi)\b/.test(tn)&&A.length){const T=ke&&cari(ke[1],k.accs)[0],S=dari&&cari(dari[1],k.accs)[0];
      if(T&&(S||A.length>1||/\b(pindah|top ?up|isi)/.test(tn))){to=T.x.id;acc=(S||A.find(a=>a.x!==T.x))?.x.id||(k.akun!==to?k.akun:k.accs.find(a=>a.id!==to)?.id);if(acc&&acc!==to)type='move'}
      else if(A.length>1&&/\b(pindah|transfer|tf|top ?up|isi)/.test(tn)){acc=A[0].x.id;to=A[1].x.id;type='move'}}
    if(type!=='move'&&A.length===1&&/\b(isi|top ?up)\b/.test(tn)&&!/\b(pakai|pake|via|lewat|dari)\b/.test(tn)){const o=k.akun!==A[0].x.id?k.akun:k.accs.find(a=>a.id!==A[0].x.id)?.id;if(o){type='move';to=A[0].x.id;acc=o}}
    if(type!=='move'&&MASUK.test(tn)&&!/\b(beli|bayar|jajan|kirim|biaya)\b/.test(tn))type='in';
    // sisa kalimat jadi keterangan
    let n=tn.slice(0,u.i)+' '+tn.slice(u.j);for(const a of A)n=n.replace(new RegExp(`\\b(?:(?:pakai|pake|via|lewat|dari|ke|dengan|pk|di)\\s+)?${esc(a.n)}\\b`,'i'),' ');
    n=n.replace(/\b(?:tolong|catat|catatin|dong|ya|yah|nih|tadi|aku|saya|barusan|sebesar|senilai|seharga|harga|harganya|habis|total|totalnya|rp)\b/g,' ').replace(/[^\p{L}\p{N}\s&'.+-]/gu,' ').replace(/\s+/g,' ').trim().replace(/^(?:buat|untuk|bayar|beli|dan)\s+(?=\S)/,'').replace(/\s+(?:buat|untuk|pakai|pake|dari|ke|via|di|dan)$/,'').replace(/^[-.\s]+|[-.\s]+$/g,'');
    if(type==='in')n=n.replace(/\s*\b(?:masuk|nerima|terima|dapat|dapet)\b\s*/g,' ').trim();
    const r={aksi:'catat',type,amt:u.n,date:d?.d||k.hari,acc:acc||k.akun,note:besar(n,asli)};if(type==='move'){r.to=to;r.note=/^(pindah|pindahin|pindahkan|transfer|tf|top ?up|isi|saldo|dana)*(\s+(saldo|dana))?$/i.test(n)?'':r.note;return r}
    if(type==='in')r.cat=/lembur/.test(tn)?'Lembur':/bonus|\bthr\b/.test(tn)?'Bonus':/gaji/.test(tn)?'Gaji':'Lainnya';
    else{r.cat=TETAP.test(tn)||B.length?'Biaya Tetap':'Jajan';if(B.length&&!B[0].umum&&!B.every(b=>A.some(a=>a.n===b.n)))r.bill=B[0].x.id}
    return r}
  // satu pesan boleh berisi beberapa catatan: "kopi 25rb, parkir 5rb" atau satu per baris
  function paham(teks,k){const bag=String(teks).slice(0,600).split(/[\n;]+|,\s+|\s+dan\s+(?=.*\d)/).map(s=>s.trim()).filter(Boolean),ada=bag.filter(s=>{const t=kata(' '+s.toLowerCase()+' '),d=tanggal(t,k.hari);return nominal(d?t.replace(d.s,' '):t)});
    if(bag.length>1&&ada.length===bag.length&&!/\btagihan\b/i.test(teks))return bag.slice(0,10).map(s=>satu(s,k));return[satu(String(teks).slice(0,600).replace(/\n/g,' '),k)]}
  return{paham,cari,nominal:t=>nominal(kata(' '+t.toLowerCase()+' '))?.n||null}})();
if(typeof module!=='undefined')module.exports=Obrolan;
