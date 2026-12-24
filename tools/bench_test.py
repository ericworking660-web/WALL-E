# 接線台自動測試：先在 web 資料夾跑 python -m http.server 8090，再執行本檔（需要 playwright）
import asyncio, json
from playwright.async_api import async_playwright
WIRES=[('esp:3V3','bb:A1'),('bb:B1','pca:VCC'),('bb:C1','L:VCC'),('bb:D1','L:R_EN'),('bb:E1','bb:A2'),('bb:B2','L:L_EN'),('bb:C2','R:VCC'),('bb:D2','R:R_EN'),('bb:E2','bb:A5'),('bb:B5','R:L_EN'),('bb:C5','mic:VDD'),
 ('bb:B3','esp:5V'),('bb:C3','amp:VIN'),('bb:B4','esp:GND'),('bb:C4','pca:GND'),('bb:D4','amp:GND'),('bb:E4','bb:A6'),('bb:B6','mic:GND'),('bb:C6','mic:L/R'),
 ('esp:G40','bb:A7'),('bb:B7','amp:BCLK'),('bb:C7','mic:SCK'),('esp:G41','bb:A8'),('bb:B8','amp:LRCLK'),('bb:C8','mic:WS'),('esp:G42','mic:SD'),
 ('esp:G21','pca:SDA'),('esp:G47','pca:SCL'),('esp:G14','L:RPWM'),('esp:G38','L:LPWM'),('esp:G19','R:RPWM'),('esp:G20','R:LPWM'),
 ('esp:G39','amp:DIN'),
 ('L:B+','blk:+3'),('L:B−','blk:−3'),('R:B+','blk:+4'),('R:B−','blk:−4'),('L:M+','mL:端子 1'),('L:M−','mL:端子 2'),('R:M+','mR:端子 1'),('R:M−','mR:端子 2'),('amp:VO+','spk:pin1'),('amp:VO-','spk:pin2')]
LEADS=[('bat:+','blk:+0'),('bat:−','blk:−0'),('py:IN+','blk:+1'),('py:IN−','blk:−1'),('m5:IN+','blk:+2'),('m5:IN−','blk:−2'),('m5:OUT+','bb:A3'),('m5:OUT−','bb:A4'),
 ('py:OUT+','pca:#connector11'),('py:OUT−','pca:#connector12'),('cap:+','pca:#connector11'),('cap:-','pca:#connector12')]
JS=r'''([wires,leads,extra])=>{const B=window.__bench,P=B.pins;
 const find=s=>{const [i,n]=s.split(':');if(i==='blk'){const row=n[0]==='+'?0:1;return 'blk:t'+row+n.slice(1)}
  if(i==='bb')return 'bb:'+Object.keys(P).find(k=>k.startsWith('bb:')&&P[k].name===n).slice(3);
  if(n[0]==='#')return i+':'+n.slice(1);
  const c=Object.keys(P).filter(k=>P[k].inst===i&&P[k].name===n&&!(P[k].type==='pca'&&/^connector(11|12|7|8)$/.test(P[k].cid)));if(!c.length)throw 'no pin '+s;return c[0]};
 const errs=[];
 for(const [a,b] of wires){try{const A=find(a),Bb=find(b);B.pick(A);B.pick(Bb)}catch(e){errs.push(String(e))}}
 for(const [a,b] of leads){try{const L=Object.keys(P).find(k=>P[k].inst===a.split(':')[0]&&P[k].name===a.split(':')[1]&&P[k].lead);const T=find(b);P[L].x=P[T].x;P[L].y=P[T].y;B.snapLead(P[L]);if(P[L].at!==T)errs.push('lead '+a+' snapped to '+P[L].at)}catch(e){errs.push(String(e))}}
 for(const [inst,pl] of Object.entries(B.plugs)){const i=+inst.slice(1);const pw=Object.keys(P).find(k=>P[k].inst==='pca'&&P[k].name==='PWM'+i);const mid=Object.keys(P).filter(k=>P[k].inst==='pca'&&P[k].name==='5.0V').map(k=>P[k]).sort((a,b)=>Math.hypot(a.x-P[pw].x,a.y-P[pw].y)-Math.hypot(b.x-P[pw].x,b.y-P[pw].y))[0];
  pl.x=mid.x;pl.y=mid.y;pl.flip=false;B.snapPlug(pl);if(!pl.at){pl.flip=true;B.snapPlug(pl)}if(!pl.at)errs.push('plug '+inst)}
 for(const [a,b] of extra){B.pick(find(a));B.pick(find(b))}
 B.render();const out=B.check();return {errs,out:out.map(h=>h.replace(/<[^>]+>/g,''))}}'''
async def run(pg, extra=(), leadsOverride=None, label=''):
    await pg.goto('http://localhost:8090/bench/index.html'); await pg.evaluate("localStorage.clear()"); await pg.reload(); await pg.wait_for_timeout(1500)
    r=await pg.evaluate(JS,[WIRES,leadsOverride or LEADS,list(extra)])
    print('==',label,'| errs',r['errs'][:4]); [print('  ',x[:170]) for x in r['out'][:4]]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome'); pg=await b.new_page(viewport={'width':1400,'height':860})
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        await run(pg,label='全部接對')
        await pg.screenshot(path='/tmp/b2_all.png')
        await run(pg,label='5V 接到 G4（不可以）',extra=[('bb:E3','esp:G4')])
        L2=[x if x[0]!='cap:+' else ('cap:+','pca:#connector12') for x in LEADS]; L2=[x if x[0]!='cap:-' else ('cap:-','pca:#connector11') for x in L2]
        await run(pg,label='電容接反',leadsOverride=L2)
        L3=[x if x[0]!='bat:+' else ('bat:+','bb:A10') for x in LEADS]
        await run(pg,label='電池線插麵包板',leadsOverride=L3)
        await run(pg,label='左板 pin 8 接 GND',extra=[('bb:D6','L:#connector7')])
        await run(pg,label='12V 接到 ESP32',extra=[('blk:+5','esp:G2')])
        await run(pg,label='5V 排接到 3V3 排',extra=[('bb:D3','bb:D5')])
        print('page errors',errs); await b.close()
asyncio.run(main())
