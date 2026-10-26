import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import jsQR from 'jsqr';
const require=createRequire(import.meta.url),vendor=readFileSync('public/vendor/qrcode-2.0.4.js','utf8');
assert.equal(vendor.replaceAll('\r\n','\n'),readFileSync(require.resolve('qrcode-generator'),'utf8').replaceAll('\r\n','\n'));
const context={};runInNewContext(vendor,context);
for(const url of ['https://clima-a-dois.wyllbour.workers.dev/cadastro?convite=CLIMA-ABCD1234','http://127.0.0.1:8789/cadastro?convite=CLIMA-1234ABCD']){
  const qr=context.qrcode(0,'M');qr.addData(url,'Byte');qr.make();
  const count=qr.getModuleCount(),scale=5,margin=4,size=(count+2*margin)*scale,data=new Uint8ClampedArray(size*size*4).fill(255);
  for(let y=0;y<count;y++)for(let x=0;x<count;x++)if(qr.isDark(y,x))for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++){
    const offset=(((y+margin)*scale+dy)*size+(x+margin)*scale+dx)*4;data[offset]=data[offset+1]=data[offset+2]=0;
  }
  assert.equal(jsQR(data,size,size)?.data,url,'Independent decoder must recover the complete invitation URL');
}
console.log('PASS: shipped QR encoder matches pinned package; independent decoder recovers complete invitation URLs.');
