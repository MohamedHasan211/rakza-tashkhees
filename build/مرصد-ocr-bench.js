'use strict';
const fs=require('fs'), {execFileSync}=require('child_process');
const ort=require('onnxruntime-node');
const MAGICK='/opt/instinct/media/bin/magick';

function dims(f){const d=execFileSync(MAGICK,[f,'-format','%w %h','info:'],{encoding:'utf8'}).trim().split(' ').map(Number);return {w:d[0],h:d[1]};}
function raw(f){return execFileSync(MAGICK,[f,'-depth','8','-alpha','off','rgb:-'],{maxBuffer:1<<28});}
function loadDict(yml){
  const lines=fs.readFileSync(yml,'utf8').split(/\r?\n/);
  const i=lines.findIndex(l=>/^\s*character_dict:/.test(l)); const out=[];
  for(let k=i+1;k<lines.length;k++){const m=lines[k].match(/^\s*-\s?(.*)$/); if(!m) break; let v=m[1];
    if(/^'.*'$/.test(v)||/^".*"$/.test(v)) v=v.slice(1,-1); out.push(v);}
  return out;
}
function resize(src,sw,sh,dw,dh){
  const out=Buffer.alloc(dw*dh*3);
  for(let y=0;y<dh;y++){const sy=Math.min(sh-1,Math.floor(y*sh/dh));
    for(let x=0;x<dw;x++){const sx=Math.min(sw-1,Math.floor(x*sw/dw));
      const si=(sy*sw+sx)*3, di=(y*dw+x)*3; out[di]=src[si];out[di+1]=src[si+1];out[di+2]=src[si+2];}}
  return out;
}
function chw(rgb,w,h,bgr){
  const out=new Float32Array(3*w*h);
  for(let i=0;i<w*h;i++)for(let c=0;c<3;c++){const s=(bgr?[2,1,0]:[0,1,2])[c];out[c*w*h+i]=(rgb[i*3+s]/255-0.5)/0.5;}
  return out;
}
const AR=/[\u0600-\u06FF]/;
function stripDiacritics(s){return s.replace(/[\u064B-\u0652\u0670\u0640]/g,'');}
function norm(s){
  return stripDiacritics(String(s||''))
    .replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
    .replace(/[^\u0600-\u06FF\sA-Za-z0-9]/g,' ')
    .replace(/\s+/g,' ').trim();
}
function words(s){return norm(s).split(' ').filter(Boolean);}
function score(truth, got){
  const T=words(truth), G=words(got);
  const used=new Array(G.length).fill(false);
  let hit=0;
  T.forEach(t=>{ for(let i=0;i<G.length;i++){ if(!used[i] && G[i]===t){used[i]=true;hit++;break;} } });
  return {total:T.length, correct:hit, gotWords:G.length, acc:T.length?+(hit/T.length).toFixed(3):0};
}
function hasDiacritics(s){return /[\u064B-\u0652]/.test(String(s||''));}

(async function(){
  const dict=['<blank>'].concat(loadDict('/tmp/ocrbench/rec.yml'),[' ']);
  const sess=await ort.InferenceSession.create('/tmp/ocrbench/rec.onnx');
  async function paddle(file){
    const {w,h}=dims(file); const buf=raw(file);
    const th=48, tw=Math.min(1600,Math.max(16,Math.round(w*th/h)));
    const t0=process.hrtime.bigint();
    const out=await sess.run({x:new ort.Tensor('float32',chw(resize(buf,w,h,tw,th),tw,th,true),[1,3,th,tw])});
    const ms=Number(process.hrtime.bigint()-t0)/1e6;
    const lg=out[sess.outputNames[0]], T=lg.dims[1], C=lg.dims[2], d=lg.data;
    let prev=-1, txt='';
    for(let t=0;t<T;t++){let b=0,bv=-1e9;for(let c=0;c<C;c++){const v=d[t*C+c];if(v>bv){bv=v;b=c;}}
      if(b!==prev&&b!==0) txt+=(dict[b]||''); prev=b;}
    /* الناتج بترتيب بصري من الشمال — نعيده لعربي منطقي */
    /* الناتج بترتيب بصري من الشمال: نعكس ترتيب الكلمات دايمًا،
       ونعكس حروف الكلمة بس لو عربي — اللاتيني بيفضل زي ما هو */
    const toks=txt.split(/\s+/).filter(Boolean);
    const logical=toks.reverse().map(function(w){ return /[\u0600-\u06FF]/.test(w)? w.split('').reverse().join('') : w; }).join(' ');
    return {text:logical, ms:+ms.toFixed(0)};
  }
  function tess(file){
    const t0=process.hrtime.bigint();
    let out='';
    try{ out=execFileSync('/usr/bin/tesseract',[file,'-','-l','ara+eng','--tessdata-dir','/tmp/tessdata'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}); }catch(e){ out=''; }
    const ms=Number(process.hrtime.bigint()-t0)/1e6;
    return {text:out.replace(/\s+/g,' ').trim(), ms:+ms.toFixed(0)};
  }
  const cases=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
  const rows=[];
  for(const c of cases){
    const p=await paddle(c.file), t=tess(c.file);
    rows.push({file:c.file, truth:c.truth,
      paddle:{...p, ...score(c.truth,p.text), diacritics:hasDiacritics(p.text)},
      tesseract:{...t, ...score(c.truth,t.text), diacritics:hasDiacritics(t.text)}});
  }
  console.log(JSON.stringify(rows,null,1));
})().catch(e=>{console.log('ERR '+e.message);process.exit(1)});
