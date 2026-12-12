'use strict';
const fs=require('fs'), path=require('path');
const {env, AutoTokenizer, AutoProcessor, CLIPTextModelWithProjection, CLIPVisionModelWithProjection, RawImage} = require('@xenova/transformers');
env.localModelPath='/tmp/ocrbench/models/';
env.allowRemoteModels=false;
env.useBrowserCache=false;

const LABELS=[
 'a photo of a person','a screenshot of a computer screen','a slide with text','a whiteboard with writing',
 'a product shot of an object','an outdoor scene','an indoor room','a classroom with students',
 'a chart or graph','a document with text','a crowd of people','a car on a street',
 'a face close-up','an empty wall','a drawing or cartoon'
];

(async function(){
  const tok=await AutoTokenizer.from_pretrained('Xenova/clip-vit-base-patch32');
  const proc=await AutoProcessor.from_pretrained('Xenova/clip-vit-base-patch32');
  const text=await CLIPTextModelWithProjection.from_pretrained('Xenova/clip-vit-base-patch32',{quantized:false});
  const vision=await CLIPVisionModelWithProjection.from_pretrained('Xenova/clip-vit-base-patch32',{quantized:false});
  const t0=Date.now();
  const tx=await text(tok(LABELS,{padding:true,truncation:true}));
  const labelEmb=tx.text_embeds;   // normalized
  const textMs=Date.now()-t0;
  const dir='/home/sandbox/rk3/build/vision-bench/frames';
  const rows=[];
  for(const f of fs.readdirSync(dir).filter(n=>n.endsWith('.png')).sort()){
    const img=await RawImage.read(path.join(dir,f));
    const inputs=await proc(img);
    const t1=process.hrtime.bigint();
    const out=await vision(inputs);
    const ms=Number(process.hrtime.bigint()-t1)/1e6;
    const e=out.image_embeds.data;
    const scores=LABELS.map((lab,i)=>{
      let s=0; for(let k=0;k<e.length;k++) s+=e[k]*labelEmb.data[i*e.length+k];
      return {lab, s};
    }).sort((a,b)=>b.s-a.s);
    rows.push({frame:f, ms:+ms.toFixed(0), top:scores.slice(0,3).map(x=>x.lab)});
  }
  console.log(JSON.stringify({textEncoderMs:textMs, frames:rows},null,1));
  console.log('peakRSS_MB', Math.round(process.memoryUsage().rss/1048576));
})().catch(e=>{console.log('ERR '+e.message);process.exit(1)});
