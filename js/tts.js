// صوت Piper داخل المتصفح (WASM). الموديل بيتنزل مرة وحدة من Hugging Face وبعدين بيتخزن على الجهاز.
(function(){
const HF='https://huggingface.co/diffusionstudio/piper-voices/resolve/main/';
const VOICES={
  'ar_JO-kareem-medium':{path:'ar/ar_JO/kareem/medium/ar_JO-kareem-medium.onnx',label:'كريم (عربي، محلي)',mb:63},
  'ar_JO-kareem-low':{path:'ar/ar_JO/kareem/low/ar_JO-kareem-low.onnx',label:'كريم خفيف (عربي، محلي)',mb:63}
};
const cacheName='studio-voices-v1';
let ort=null,phon=null,sess=null,cfg=null,loadedId=null;
function loadScript(src){return new Promise((res,rej)=>{if(document.querySelector('script[src="'+src+'"]'))return res();const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=()=>rej(new Error('تعذر تحميل الملف '+src));document.head.appendChild(s);});}
async function fetchCached(url,progress){
  const c=await caches.open(cacheName);let r=await c.match(url);
  if(!r){
    const resp=await fetch(url);
    if(!resp.ok)throw new Error('تعذر تنزيل الصوت ('+resp.status+'). تأكد إن الإنترنت شغال. '+url);
    const total=+resp.headers.get('content-length')||0;const rd=resp.body.getReader();const parts=[];let got=0;
    for(;;){const {done,value}=await rd.read();if(done)break;parts.push(value);got+=value.length;progress&&progress(got,total);}
    const blob=new Blob(parts);await c.put(url,new Response(blob));r=await c.match(url);
  }
  return r;
}
async function init(voiceId,progress){
  if(sess&&loadedId===voiceId)return;
  const v=VOICES[voiceId];if(!v)throw new Error('صوت غير معروف: '+voiceId);
  if(!ort){await loadScript('vendor/ort/ort.wasm.min.js');ort=window.ort;ort.env.wasm.wasmPaths=new URL('vendor/ort/',location.href).href;ort.env.wasm.numThreads=(self.crossOriginIsolated?Math.min(4,navigator.hardwareConcurrency||2):1);}
  if(!phon){await loadScript('vendor/piper/piper_phonemize.js');phon=window.createPiperPhonemize;}
  cfg=await (await fetchCached(HF+v.path+'.json')).json();
  const buf=await (await fetchCached(HF+v.path,progress)).arrayBuffer();
  sess=await ort.InferenceSession.create(buf,{executionProviders:['wasm']});loadedId=voiceId;
}
function phonemeIds(text){
  return new Promise(async(resolve,reject)=>{
    try{
      const m=await phon({print:d=>{try{resolve(JSON.parse(d).phoneme_ids)}catch(e){reject(e)}},printErr:()=>{},
        locateFile:u=>u.endsWith('.wasm')?new URL('vendor/piper/piper_phonemize.wasm',location.href).href:u.endsWith('.data')?new URL('vendor/piper/piper_phonemize.data',location.href).href:u});
      m.callMain(['-l',cfg.espeak.voice,'--input',JSON.stringify([{text:text.trim()}]),'--espeak_data','/espeak-ng-data']);
    }catch(e){reject(e)}
  });
}
function splitText(t,max=220){
  const parts=t.replace(/\s+/g,' ').trim().split(/(?<=[.!?؟،؛:])\s+/);const out=[];let cur='';
  for(const p of parts){if((cur+' '+p).length>max&&cur){out.push(cur);cur=p}else cur=cur?cur+' '+p:p}
  if(cur)out.push(cur);return out;
}
// بترجع {pcm:Float32Array, sampleRate}
async function speak(text,opt){
  opt=opt||{};await init(opt.voice||'ar_JO-kareem-medium',opt.progress);
  const sr=cfg.audio.sample_rate;const outs=[];let total=0;
  const lengthScale=(cfg.inference.length_scale||1)/(opt.speed||1);
  for(const ch of splitText(text)){
    const ids=await phonemeIds(ch);
    const feeds={input:new ort.Tensor('int64',ids,[1,ids.length]),input_lengths:new ort.Tensor('int64',[ids.length]),
      scales:new ort.Tensor('float32',[cfg.inference.noise_scale,lengthScale,cfg.inference.noise_w])};
    if(cfg.num_speakers>1)feeds.sid=new ort.Tensor('int64',[0]);
    const r=await sess.run(feeds);const d=r.output.data;outs.push(d);total+=d.length;
    const gap=new Float32Array(Math.round(sr*0.18));outs.push(gap);total+=gap.length;
  }
  const pcm=new Float32Array(total);let o=0;for(const d of outs){pcm.set(d,o);o+=d.length}
  return {pcm,sampleRate:sr};
}
window.TTS={VOICES,speak,init,info:()=>cfg&&{sampleRate:cfg.audio.sample_rate,voice:loadedId}};
})();
