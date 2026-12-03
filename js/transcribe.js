// تفريغ الصوت لنص جوه المتصفح بنموذج Whisper (transformers.js). أول مرة بينزّل النموذج من الإنترنت وبعدها بيتخزن.
const CDN='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.6';
export const MODELS={
  base:{id:'onnx-community/whisper-base',label:'سريع (base) ~ 80 ميجا',mb:80},
  small:{id:'onnx-community/whisper-small',label:'أدق (small) ~ 250 ميجا',mb:250}
};
let lib=null,pipes={};
export async function pcm16k(pcm,sr){
  if(sr===16000)return pcm;
  const len=Math.ceil(pcm.length*16000/sr);const oc=new OfflineAudioContext(1,len,16000);
  const b=oc.createBuffer(1,pcm.length,sr);b.copyToChannel(pcm,0);const s=oc.createBufferSource();s.buffer=b;s.connect(oc.destination);s.start();
  return (await oc.startRendering()).getChannelData(0);
}
export async function transcribe(pcm,sr,{model='base',onStatus,language='arabic'}={}){
  if(!lib){onStatus&&onStatus('تحميل أداة التفريغ...');try{lib=await import(CDN)}catch(e){throw new Error('تعذر تحميل أداة التفريغ. التفريغ محتاج إنترنت أول مرة. '+e.message)}
    lib.env.allowLocalModels=false;}
  const M=MODELS[model];
  if(!pipes[model]){
    onStatus&&onStatus('تنزيل نموذج التفريغ ('+M.mb+' ميجا تقريبًا، مرة واحدة)...');
    let last=0;
    pipes[model]=await lib.pipeline('automatic-speech-recognition',M.id,{dtype:'q8',device:'wasm',
      progress_callback:p=>{if(p.status==='progress'&&onStatus&&Date.now()-last>700){last=Date.now();onStatus('تنزيل النموذج '+Math.round(p.progress||0)+'%')}}});
  }
  onStatus&&onStatus('جاري التفريغ...');
  const a=await pcm16k(pcm,sr);
  const out=await pipes[model](a,{language,task:'transcribe',chunk_length_s:30,stride_length_s:5});
  return (out.text||'').trim();
}
