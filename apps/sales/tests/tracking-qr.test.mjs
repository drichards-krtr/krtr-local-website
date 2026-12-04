import test from 'node:test';
import assert from 'node:assert/strict';
import QRCode from 'qrcode';
import sharp from 'sharp';
import jsQR from 'jsqr';
test('download QR pixels decode the permanent URL at every error correction level; SVG stays vector',async()=>{
 for(const slug of ['web','fb','ig','tt'])for(const level of ['L','M','Q','H']){
 const url='https://go.krtrlocal.tv/flyer/'+slug;const options={width:1200,margin:4,errorCorrectionLevel:level};
 const png=await QRCode.toBuffer(url,options);const {data,info}=await sharp(png).ensureAlpha().raw().toBuffer({resolveWithObject:true});assert.equal(info.width,1200);assert.equal(info.height,1200);
 const result=jsQR(new Uint8ClampedArray(data),info.width,info.height);assert.equal(result?.data,url);
 const svg=await QRCode.toString(url,{...options,type:'svg'});assert.match(svg,/<path/);assert.doesNotMatch(svg,/<image|data:image/);
 }
});
