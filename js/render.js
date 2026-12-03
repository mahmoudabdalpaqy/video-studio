// تصيير الفيديو جوه المتصفح: canvas -> WebCodecs (H.264 + AAC) -> MP4 بيتكتب على تخزين الجهاز شوية شوية.
import {Muxer,StreamTarget} from '../vendor/mp4/mp4-muxer.mjs';
const Slides=window.Slides;
export const QUALITY={
  max:{label:'الأعلى (موصى به)',scale:1,ss:2,fps:30,vbr:{v:10e6,h:10e6},note:'1080p، رسم بدقة مضاعفة (2x) ثم تصغير = نص حاد. أبطأ وأكبر ملف.'},
  ultra:{label:'فائق (1440p)',scale:4/3,ss:2,fps:30,vbr:{v:18e6,h:18e6},note:'1440p. محتاج جهاز قوي. بيتأكد إن جهازك يقدر عليه قبل ما يبدأ.'},
  balanced:{label:'متوازن',scale:1,ss:1,fps:30,vbr:{v:5e6,h:5e6},note:'1080p بدون الرسم المضاعف. أسرع وأصغر، والحروف أقل حدة شوية.'},
  fast:{label:'سريع (720p)',scale:2/3,ss:1,fps:30,vbr:{v:2.5e6,h:2.5e6},note:'720p. أسرع وأصغر ملف، بجودة أقل. للتجربة بس.'}
};
export function dims(orient,q){const Q=QUALITY[q];const base=orient==='v'?[1080,1920]:[1920,1080];return [Math.round(base[0]*Q.scale/2)*2,Math.round(base[1]*Q.scale/2)*2];}
export async function capabilities(){
  const c={webcodecs:typeof VideoEncoder!=='undefined'&&typeof AudioEncoder!=='undefined',opfs:!!(navigator.storage&&navigator.storage.getDirectory),
    secure:isSecureContext,wake:'wakeLock' in navigator,mic:!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia),aac:false,opus:false,h264:{},cores:navigator.hardwareConcurrency||0,mem:navigator.deviceMemory||0};
  if(c.webcodecs){
    try{c.aac=(await AudioEncoder.isConfigSupported({codec:'mp4a.40.2',sampleRate:48000,numberOfChannels:1,bitrate:192000})).supported}catch{}
    try{c.opus=(await AudioEncoder.isConfigSupported({codec:'opus',sampleRate:48000,numberOfChannels:1,bitrate:128000})).supported}catch{}
    for(const q of Object.keys(QUALITY)){for(const o of ['v','h']){const [w,h]=dims(o,q);
      try{const r=await VideoEncoder.isConfigSupported({codec:codecFor(w,h),width:w,height:h,bitrate:QUALITY[q].vbr[o],framerate:30});c.h264[q+o]=r.supported}catch{c.h264[q+o]=false}}}
  }
  return c;
}
function codecFor(w,h){const px=w*h;return px>2097152?'avc1.640033':'avc1.640028'}
export async function resampleTo48k(pcm,sr){
  if(sr===48000)return pcm;
  const len=Math.ceil(pcm.length*48000/sr);const oc=new OfflineAudioContext(1,len,48000);
  const b=oc.createBuffer(1,pcm.length,sr);b.copyToChannel(pcm,0);const s=oc.createBufferSource();s.buffer=b;s.connect(oc.destination);s.start();
  return (await oc.startRendering()).getChannelData(0);
}
export function normalize(pcm){ // رفع المستوى لهدف ثابت من غير تقطيع
  let sum=0,pk=0;for(let i=0;i<pcm.length;i+=3){const v=pcm[i];sum+=v*v;if(Math.abs(v)>pk)pk=Math.abs(v)}
  const rms=Math.sqrt(sum/(pcm.length/3))||1e-6;let g=0.10/rms;g=Math.min(g,0.93/(pk||1),8);
  if(g>1.0||g<1.0){for(let i=0;i<pcm.length;i++)pcm[i]*=g}return pcm;
}
export async function decodeFile(blob){
  const ab=await blob.arrayBuffer();const ac=new (window.AudioContext||window.webkitAudioContext)({sampleRate:48000});
  let buf;try{buf=await ac.decodeAudioData(ab)}catch(e){ac.close();throw new Error('الملف الصوتي مش مفهوم أو تالف. جرّب ملف mp3 أو wav أو m4a.')}
  ac.close();const n=buf.length;const out=new Float32Array(n);const ch=buf.numberOfChannels;
  for(let c=0;c<ch;c++){const d=buf.getChannelData(c);for(let i=0;i<n;i++)out[i]+=d[i]/ch}
  return {pcm:out,sampleRate:buf.sampleRate};
}
async function opfsDir(){const root=await navigator.storage.getDirectory();return root.getDirectoryHandle('videos',{create:true})}
export async function listOutputs(){
  if(!navigator.storage?.getDirectory)return [];const d=await opfsDir();const out=[];
  for await(const [name,h] of d.entries()){if(h.kind==='file'){const f=await h.getFile();out.push({name,size:f.size,modified:f.lastModified})}}
  return out.sort((a,b)=>b.modified-a.modified);
}
export async function getOutput(name){const d=await opfsDir();return (await d.getFileHandle(name)).getFile()}
export async function deleteOutput(name){const d=await opfsDir();await d.removeEntry(name)}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// scenes: [{scene, dur?, audio?: Float32Array 48k}] — بيتحدد جوه run حسب الصوت
export async function run(job){
  const {scenes,orient,quality,theme,series,episode,label,getAudio,voiceMode,onProgress,signal,fileName}=job;
  const Q=QUALITY[quality];const [W,H]=dims(orient,quality);const fps=Q.fps;
  const caps=job.caps||await capabilities();
  if(!caps.webcodecs)throw new Error('المتصفح ده مش بيدعم ترميز الفيديو (WebCodecs). افتح الصفحة من Chrome أو Edge حديث.');
  if(!caps.h264[quality+orient])throw new Error('جهازك مش بيدعم ترميز '+W+'×'+H+' بجودة "'+Q.label+'". اختار مستوى أقل من القايمة. (ما غيرتش الجودة من ورا ضهرك.)');
  const audioCodec=caps.aac?'aac':(caps.opus?'opus':null);
  if(voiceMode!=='none'&&!audioCodec)throw new Error('جهازك مش بيرمّز الصوت (لا AAC ولا Opus).');
  const t0=performance.now();let wake=null;try{if(navigator.wakeLock)wake=await navigator.wakeLock.request('screen')}catch{}
  // ملف الخرج
  let writable=null,handle=null,memChunks=null;
  const name=fileName;
  if(caps.opfs){const d=await opfsDir();handle=await d.getFileHandle(name,{create:true});writable=await handle.createWritable()}else memChunks=[];
  let chain=Promise.resolve();let wrErr=null;
  const target=new StreamTarget({chunked:true,chunkSize:1<<22,onData:(data,pos)=>{
    if(memChunks){memChunks.push({data:data.slice(),pos});return}
    chain=chain.then(()=>writable.write({type:'write',position:pos,data})).catch(e=>{wrErr=e})}});
  const muxer=new Muxer({target,video:{codec:'avc',width:W,height:H,frameRate:fps},audio:audioCodec?{codec:audioCodec,sampleRate:48000,numberOfChannels:1}:undefined,fastStart:false});
  let vErr=null,aErr=null;
  const ve=new VideoEncoder({output:(c,m)=>muxer.addVideoChunk(c,m),error:e=>{vErr=e}});
  ve.configure({codec:codecFor(W,H),width:W,height:H,bitrate:Q.vbr[orient],framerate:fps,latencyMode:'quality',bitrateMode:'variable',hardwareAcceleration:'no-preference'});
  let ae=null;
  if(audioCodec){ae=new AudioEncoder({output:(c,m)=>muxer.addAudioChunk(c,m),error:e=>{aErr=e}});
    ae.configure(audioCodec==='aac'?{codec:'mp4a.40.2',sampleRate:48000,numberOfChannels:1,bitrate:192000}:{codec:'opus',sampleRate:48000,numberOfChannels:1,bitrate:160000})}
  const big=document.createElement('canvas');const S=Q.ss;big.width=W*S;big.height=H*S;const bctx=big.getContext('2d');
  const mk=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;return c};
  let cur=mk(),prev=mk();const cctx=()=>cur.getContext('2d');
  let tVideo=0n,audioPos=0;let frameNo=0;const total=scenes.length;let chapters=[];let sceneStartTimes=[];
  const check=()=>{if(vErr)throw new Error('فشل ترميز الفيديو: '+vErr.message);if(aErr)throw new Error('فشل ترميز الصوت: '+aErr.message);if(wrErr)throw new Error('فشل الكتابة على تخزين الجهاز (غالبًا المساحة خلصت): '+wrErr.message);if(signal&&signal.aborted)throw new Error('__cancel')};
  const drawScene=(s,i)=>{
    bctx.setTransform(1,0,0,1,0,0);bctx.clearRect(0,0,big.width,big.height);
    bctx.setTransform(S*W/(orient==='v'?1080:1920),0,0,S*W/(orient==='v'?1080:1920),0,0);
    Slides.draw(bctx,s,{W:orient==='v'?1080:1920,H:orient==='v'?1920:1080,theme,label,series,episode,idx:(i+1)+'/'+total,progress:(i+1)/total});
    const x=cur.getContext('2d');x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';x.drawImage(big,0,0,W,H);
  };
  let sceneAudioTotal=0;
  try{
    for(let i=0;i<total;i++){
      check();
      const sc=scenes[i];
      onProgress&&onProgress({phase:'voice',i,total,msg:'تجهيز الصوت للمشهد '+(i+1)+' من '+total});
      const au=await getAudio(sc,i,(m)=>onProgress&&onProgress({phase:'voice',i,total,msg:m}));
      const dur=Math.max(au.dur,1.5);
      onProgress&&onProgress({phase:'video',i,total,msg:'رسم وترميز المشهد '+(i+1)+' من '+total});
      [prev,cur]=[cur,prev];drawScene(sc.scene,i);
      const nF=Math.max(1,Math.round(dur*fps));const fade=i>0?Math.min(10,nF-1):0;
      sceneStartTimes.push(frameNo/fps);
      if(sc.scene.kind==='chapter'||sc.scene.kind==='title')chapters.push({t:frameNo/fps,title:sc.scene.title||''});
      const fc=document.createElement('canvas');fc.width=W;fc.height=H;const fx=fc.getContext('2d');
      for(let f=0;f<nF;f++){
        let src=cur;
        if(f<fade){fx.globalAlpha=1;fx.drawImage(prev,0,0);fx.globalAlpha=(f+1)/(fade+1);fx.drawImage(cur,0,0);fx.globalAlpha=1;src=fc}
        const vf=new VideoFrame(src,{timestamp:Math.round(frameNo*1e6/fps),duration:Math.round(1e6/fps)});
        ve.encode(vf,{keyFrame:f===0||frameNo%(fps*4)===0});vf.close();frameNo++;
        while(ve.encodeQueueSize>6){await sleep(2);check()}
        if(f%45===0){await sleep(0);}
      }
      // الصوت: نفس طول المشهد بالظبط (بنكمّل بصمت لو أقصر)
      if(ae){
        const n=Math.round(frameNo/fps*48000)-audioPos;const pcm=new Float32Array(n);
        if(au.pcm)pcm.set(au.pcm.subarray(0,Math.min(n,au.pcm.length)),0);
        for(let o=0;o<n;o+=48000){const m=Math.min(48000,n-o);
          ae.encode(new AudioData({format:'f32-planar',sampleRate:48000,numberOfFrames:m,numberOfChannels:1,timestamp:Math.round((audioPos+o)/48000*1e6),data:pcm.subarray(o,o+m)}));
          while(ae.encodeQueueSize>10){await sleep(2);check()}}
        audioPos+=n;
      }
      const el=(performance.now()-t0)/1000;const done=(i+1)/total;
      onProgress&&onProgress({phase:'scene-done',i,total,done,elapsed:el,eta:el/done-el,videoSec:frameNo/fps});
    }
    await ve.flush();if(ae)await ae.flush();check();
    muxer.finalize();
    if(memChunks){/* بدون OPFS: نبني الملف في الذاكرة */
      let size=0;memChunks.forEach(c=>size=Math.max(size,c.pos+c.data.length));const buf=new Uint8Array(size);memChunks.forEach(c=>buf.set(c.data,c.pos));
      const blob=new Blob([buf],{type:'video/mp4'});return {file:blob,name,size:blob.size,sec:frameNo/fps,W,H,fps,audioCodec,chapters,elapsed:(performance.now()-t0)/1000,inMemory:true};
    }
    await chain;check();await writable.close();writable=null;
    const file=await handle.getFile();
    return {file,name,size:file.size,sec:frameNo/fps,W,H,fps,audioCodec,chapters,elapsed:(performance.now()-t0)/1000,videoKbps:Math.round(file.size*8/(frameNo/fps)/1000)};
  }catch(e){
    try{ve.close()}catch{}try{ae&&ae.close()}catch{}
    try{if(writable)await writable.abort()}catch{}
    try{if(handle){const d=await opfsDir();await d.removeEntry(name)}}catch{}
    throw e;
  }finally{try{wake&&wake.release()}catch{}}
}
