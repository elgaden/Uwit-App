#!/bin/sh
# Menyusun folder public dari layar Artha. Hanya dipakai saat layarnya berubah.
set -e; cd "$(dirname "$0")"; A=${1:-../app}
rm -rf public; mkdir -p public/bot public/baca; cp $A/baca/* public/baca/; cp $A/bot/obrolan.js public/bot/; cp tambahan/bot-package.json public/bot/package.json; cp tambahan/sambung.js public/; cp tambahan/otomatis.html public/baca/; cp tambahan/ikon.svg tambahan/ikon-*.png tambahan/manifest.webmanifest public/ 2>/dev/null || true
python3 - "$A" <<'P'
import sys
s=open(sys.argv[1]+'/index.html').read()
def g(a,b,n=1):
    global s
    assert s.count(a)==n,(a[:60],s.count(a)); s=s.replace(a,b)
i=s.index('<meta name="claude:search"');s=s[:i]+s[s.index('\n',i)+1:]
g('<title>Artha</title>','<title>Artha</title>\n<meta name="robots" content="noindex"><meta name="theme-color" content="#45484e"><link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/ikon.svg"><link rel="apple-touch-icon" href="/ikon-180.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="Artha">')
g('<script src="bot/obrolan.js"></script>','<script src="/sambung.js"></script><script src="bot/obrolan.js"></script>')
g("Data tidak bisa disimpan di tampilan ini. Buka halamannya di claude.ai sambil masuk ke akunmu.","Kamu belum masuk. Kirim /artha ke bot Telegram, lalu buka dari tautannya.")
# nama pencatat, hanya bila yang mencatat lebih dari satu orang
g("`${t.cat}, ${aName(t.acc)}`)}</small>","`${t.cat}, ${aName(t.acc)}`)}${rame&&t.oleh?`, oleh ${esc(t.oleh)}`:''}</small>")
g("let tx=[],cfg=DEF","let rame=false,tx=[],cfg=DEF")
g("if(!s.metadata.fromCache)ready.tx=true;ok()","rame=new Set(tx.map(t=>t.oleh).filter(Boolean)).size>1;if(!s.metadata.fromCache)ready.tx=true;ok()")
open('public/index.html','w').write(s)
P
cat > public/_headers <<'H'
/*
  X-Content-Type-Options: nosniff
  X-Robots-Tag: noindex
  Referrer-Policy: no-referrer
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' blob: data:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self' https://web.telegram.org
H
