
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import jsQR from 'jsqr';
import {davetLink} from '../www/telsiz-arkadas.mjs';
const ctx={};vm.runInNewContext(await readFile(new URL('../www/vendor/qrcode.js',import.meta.url),'utf8'),ctx);
for(const tur of ['arkadas','kanal']){
 const link=davetLink(tur,'SX-ABCDEF','Şantiye Çatı');
 const qr=ctx.qrcode(0,'M');qr.addData(link);qr.make();
 const n=qr.getModuleCount(),scale=6,w=(n+8)*scale,pixels=new Uint8ClampedArray(w*w*4).fill(255);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++){const i=(((y+4)*scale+dy)*w+(x+4)*scale+dx)*4;pixels[i]=pixels[i+1]=pixels[i+2]=0;}
 assert.equal(jsQR(pixels,w,w)?.data,link);
}
console.log('PASS invitation QR independently decoded for friend and channel links');
