// uso: node ktx.mjs entrada.ktx2 salida.rgba  -> imprime ancho alto
import {readFileSync,writeFileSync} from 'node:fs';import {createRequire} from 'node:module';import {pathToFileURL} from 'node:url';
const dir='/home/claude/recamara/node_modules/three/examples/jsm/libs/basis/';
const src=readFileSync(dir+'basis_transcoder.js','utf8');const mod={exports:{}};
new Function('module','exports','require','__filename','__dirname',src+';module.exports=BASIS;')(mod,mod.exports,createRequire(import.meta.url),dir+'basis_transcoder.js',dir);
const B=await mod.exports({wasmBinary:readFileSync(dir+'basis_transcoder.wasm')});B.initializeBasis();
const a=process.argv.slice(2);
for(let i=0;i<a.length;i+=2){const f=new B.KTX2File(new Uint8Array(readFileSync(a[i])));if(!f.isValid())throw Error('mal '+a[i]);f.startTranscoding();
const w=f.getWidth(),h=f.getHeight(),o=new Uint8Array(f.getImageTranscodedSizeInBytes(0,0,0,13));f.transcodeImage(o,0,0,0,13,0,-1,-1);writeFileSync(a[i+1],o);console.log(a[i],w,h,o.length);f.close();f.delete();}
