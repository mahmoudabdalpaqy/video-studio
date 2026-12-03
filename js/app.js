import * as R from './render.js';
import * as TR from './transcribe.js';
const Slides=window.Slides;
const $=s=>document.querySelector(s);
function h(tag,attrs,...kids){const e=document.createElement(tag);
  for(const [k,v] of Object.entries(attrs||{})){if(v==null||v===false)continue;
    if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else if(k==='class')e.className=v;else if(k==='value')e.value=v;else if(k==='checked')e.checked=!!v;else if(k==='disabled')e.disabled=!!v;else e.setAttribute(k,v===true?'':v)}
  const add=k=>{if(k==null||k===false)return;if(Array.isArray(k))k.forEach(add);else e.append(k.nodeType?k:document.createTextNode(String(k)))};kids.forEach(add);return e}
const uid=()=>Math.random().toString(36).slice(2,9)+Date.now().toString(36).slice(-4);
// ---------- أخطاء ما تتخبّاش
function showErr(msg){const b=$('#errbar');b.hidden=false;b.textContent='حصلت مشكلة: '+msg+'\n(اضغط هنا لإخفاء الرسالة)';b.onclick=()=>b.hidden=true}
window.addEventListener('error',e=>showErr(e.message||'خطأ غير معروف'));
window.addEventListener('unhandledrejection',e=>showErr((e.reason&&e.reason.message)||String(e.reason)));
const offbar=$('#offbar');const upd=()=>offbar.hidden=navigator.onLine;addEventListener('online',upd);addEventListener('offline',upd);upd();
let toastT;function toast(m){const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(toastT);toastT=setTimeout(()=>t.style.display='none',3500)}
// ---------- التخزين
const KEY='studio.v1';
let S=JSON.parse(localStorage.getItem(KEY)||'null')||{series:[],outputs:[],settings:{quality:'max'}};
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){showErr('مش قادر أحفظ شغلك على الجهاز: '+e.message)}}
async function audioDir(){const r=await navigator.storage.getDirectory();return r.getDirectoryHandle('audio',{create:true})}
async function saveBlob(id,blob){const d=await audioDir();const f=await d.getFileHandle(id,{create:true});const w=await f.createWritable();await w.write(blob);await w.close()}
async function loadBlob(id){const d=await audioDir();return (await d.getFileHandle(id)).getFile()}
async function delBlob(id){try{const d=await audioDir();await d.removeEntry(id)}catch{}}
// ---------- نماذج
const PROPHET_SERIES_NAME='أعظم إنسان';
function newScene(kind){return {id:uid(),kind,title:'',sub:'',text:'',items:[],note:'',narrator:'',source:'',narr:'',audioId:''}}
function newEpisode(series,title){const no=series.episodes.length+1;
  return {id:uid(),no,title:title||'',orient:series.mode==='prophet'?'h':'v',theme:series.theme,scenes:[],voice:{engine:'piper',speed:1,audioId:'',url:'',model:'small'},approved:false,includeTitle:series.mode==='prophet',includeSources:series.mode==='prophet',quality:S.settings.quality||'max'}}
function newSeries(name,mode){return {id:uid(),name,mode,theme:mode==='prophet'?'green':'blue',episodes:[]}}
function findEp(id){for(const s of S.series){const e=s.episodes.find(x=>x.id===id);if(e)return {s,e}}return null}
const SAMPLES={
 sure:{title:'Sure (عيّنة من الشورت المنشور)',file:'samples/sure_voice_published.wav',label:'أدوات AI · كل يوم',scenes:[
  {kind:'hook',title:'فلوسك بتروح فين كل شهر؟',sub:'تطبيق مجاني ومفتوح المصدر'},{kind:'name',title:'Sure',sub:'تطبيق فلوس شخصي مفتوح المصدر'},
  {kind:'list',title:'بتعمل إيه؟',items:['حساباتك ومصاريفك في مكان واحد','تشوف فلوسك رايحة فين بالرسم','مفتوح المصدر: بياناتك عندك']},
  {kind:'list',title:'ببلاش؟',items:['مفتوح المصدر، رخصة AGPL','تقدر تشغله على سيرفرك'],note:'الرابط في أول تعليق'},{kind:'cta',title:'الرابط في أول تعليق',sub:'كل يوم أداة جديدة'}]},
 nod:{title:'Nod (عيّنة من الشورت المنشور)',file:'samples/nod_voice_published.wav',label:'أدوات AI · كل يوم',scenes:[
  {kind:'hook',title:'وكيل بيخلص مهامه على مواقع حقيقية',sub:'وبيسألك قبل ما ينفذ'},{kind:'name',title:'Nod',sub:'وكيل شخصي مفتوح المصدر من فريق n8n'},
  {kind:'list',title:'بيشتغل إزاي؟',items:['على جهازك، بالموديل اللي تختاره','يتابع فاتورة أو يلغي اشتراك تجريبي','678 تجربة، صفر خطوة من غير إذنك']},{kind:'cta',title:'الرابط في أول تعليق',sub:'كل يوم أداة جديدة'}]}
};
// ---------- التحقق (وضع السيرة صارم)
const NEEDS_SRC=['text','quote','list','timeline'];
function validate(ep,series){
  const errs=[],warns=[];const prophet=series.mode==='prophet';
  if(!ep.title.trim())errs.push({msg:'اكتب عنوان الحلقة.'});
  if(!ep.scenes.length)errs.push({msg:'مفيش مشاهد. أضف مشهد أو الصق نص.'});
  ep.scenes.forEach((s,i)=>{
    const n='المشهد '+(i+1);
    const empty=!(s.title||'').trim()&&!(s.text||'').trim()&&!(s.items||[]).length;
    if(empty&&s.kind!=='sources')errs.push({i,msg:n+': فاضي.'});
    if(['text','quote'].includes(s.kind)&&!(s.text||'').trim())errs.push({i,msg:n+': اكتب النص.'});
    if(['list','timeline'].includes(s.kind)&&!(s.items||[]).length)errs.push({i,msg:n+': اكتب بند واحد على الأقل.'});
    if(prophet&&NEEDS_SRC.includes(s.kind)){
      const src=(s.source||'').trim();
      if(!src)errs.push({i,msg:n+': لازم مصدر موثّق. كل معلومة بمصدرها على الشاشة.'});
      else if(!/[0-9٠-٩]/.test(src))errs.push({i,msg:n+': المصدر محتاج رقم (صفحة أو رقم حديث أو رقم آية) عشان يتراجع.'});
    }
    const txt=[s.title,s.text,s.sub,s.narrator,s.narr,(s.items||[]).join(' ')].join(' ');
    if(prophet&&/(النبي|رسول الله)(?![^.،؛\n]{0,14}(ﷺ|صلى الله عليه وسلم|صلّى الله عليه وسلّم))/.test(txt))warns.push({i,msg:n+': ذكرت النبي من غير ﷺ بعده.'});
  });
  if(prophet&&!ep.approved)errs.push({msg:'لازم تأكّد بنفسك: "راجعت كل معلومة مع مصدرها وأوافق". ده قرارك انتا.',gate:true});
  return {errs,warns};
}
function fixSalawat(s){const f=t=>(t||'').replace(/(النبي|رسول الله)(?![^.،؛\n]{0,14}(ﷺ|صلى الله عليه وسلم|صلّى الله عليه وسلّم))/g,'$1 ﷺ');['title','text','sub','narrator','narr'].forEach(k=>s[k]=f(s[k]));s.items=(s.items||[]).map(f)}
// ---------- استيراد نص
function chunkSentences(t,max){const parts=t.replace(/\s+/g,' ').trim().split(/(?<=[.!?؟؛])\s+/);const out=[];let cur='';for(const p of parts){if(cur&&(cur+' '+p).length>max){out.push(cur);cur=p}else cur=cur?cur+' '+p:p}if(cur)out.push(cur);return out}
const NUMLINE=/^\s*(?:[0-9٠-٩]+\s*[.)\-–:،]|[-•*]\s)\s*/;
const BRSRC=/\s*[\[【]([^\]】]+)[\]】]\s*$/;
function splitTrailingSource(t){const m=t.match(BRSRC);if(m&&m[1].trim())return {text:t.slice(0,m.index).trim(),source:m[1].trim()};return {text:t.trim(),source:''}}
function parseScript(text){
  const out=[];const blocks=text.replace(/\r/g,'').split(/\n\s*\n/);
  for(const b of blocks){
    let lines=b.split('\n').map(l=>l.trim()).filter(Boolean);if(!lines.length)continue;
    const numbered=lines.filter(l=>/^\s*[0-9٠-٩]+\s*[.)\-–:،]/.test(l)).length;
    const bullets=lines.filter(l=>/^\s*[-•*]\s/.test(l));
    const bulletScript=bullets.length>=2&&bullets.length===lines.length&&(bullets.some(l=>BRSRC.test(l))||bullets.every(l=>l.length>60));
    if(numbered>=2||bulletScript){ // نص مرقّم: سطر = مشهد، ومفيش تقطيع للسطر
      const items=[];lines.forEach(l=>{if(NUMLINE.test(l))items.push(l.replace(NUMLINE,''));else if(items.length)items[items.length-1]+=' '+l;else items.push(l)});
      items.forEach(it=>{const r=splitTrailingSource(it);if(!r.text)return;const sc=newScene('text');sc.text=r.text;sc.source=r.source;out.push(sc)});
      continue}
    let source='';const sl=lines.findIndex(l=>/^(المصدر|مصدر)\s*[:：]/.test(l));
    if(sl>=0){source=lines[sl].replace(/^(المصدر|مصدر)\s*[:：]\s*/,'');lines.splice(sl,1)}
    if(!lines.length)continue;
    if(!source){const li=lines.length-1;const r=splitTrailingSource(lines[li]);if(r.source&&r.text){lines[li]=r.text;source=r.source}else if(r.source&&!r.text){source=r.source;lines.pop()}}
    if(!lines.length)continue;
    if(lines[0].startsWith('# ')){const s=newScene('chapter');s.title=lines[0].slice(2).trim();out.push(s);lines=lines.slice(1);if(!lines.length)continue}
    if(lines[0].startsWith('> ')){const s=newScene('quote');s.text=lines.map(l=>l.replace(/^>\s?/,'')).join(' ');s.source=source;out.push(s);continue}
    if(lines.every(l=>/^[-•*]\s/.test(l))){const s=newScene('list');s.items=lines.map(l=>l.replace(/^[-•*]\s*/,''));s.source=source;out.push(s);continue}
    for(const c of chunkSentences(lines.join(' '),240)){const s=newScene('text');s.text=c;s.source=source;out.push(s)}
  }
  return out;
}
// ---------- أدوات واجهة
const fmtT=s=>{s=Math.max(0,Math.round(s));const m=Math.floor(s/60);return m+':'+String(s%60).padStart(2,'0')};
const fmtMB=b=>(b/1048576).toFixed(b>1e7?1:2)+' ميجا';
let CAPS=null;async function caps(){return CAPS||(CAPS=await R.capabilities())}
const SAMPLE_LABEL=(ep,series)=>ep.label||(series.mode==='prophet'?series.name:'');
function drawTo(canvas,scene,ep,series,idx,total){
  const v=ep.orient==='v';const LW=v?1080:1920,LH=v?1920:1080;const pw=v?540:960,ph=v?960:540;
  canvas.width=pw;canvas.height=ph;const ctx=canvas.getContext('2d');ctx.setTransform(pw/LW,0,0,pw/LW,0,0);
  Slides.draw(ctx,Object.assign({},scene),{W:LW,H:LH,theme:Slides.THEMES[ep.theme],label:SAMPLE_LABEL(ep,series),series:series.mode==='prophet'?series.name:'',episode:series.mode==='prophet'?('الحلقة '+ep.no):'',idx:(idx+1)+'/'+total,progress:(idx+1)/total});
}
function dl(blob,name){const a=h('a',{href:URL.createObjectURL(blob),download:name});document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000)}
// ---------- شاشة الرئيسية
function newGeneral(orient){let s=S.series.find(x=>x.mode==='general'&&x.name==='فيديوهات منفردة');if(!s){s=newSeries('فيديوهات منفردة','general');S.series.push(s)}const e=newEpisode(s,'');e.orient=orient;e.theme='green';s.episodes.push(e);save();location.hash='#/ep/'+e.id}
function makeSample(k){const sm=SAMPLES[k];let s=S.series.find(x=>x.name==='عيّنات الشورتس');if(!s){s=newSeries('عيّنات الشورتس','general');S.series.push(s)}
  const e=newEpisode(s,sm.title);e.orient='v';e.theme='blue';e.label=sm.label;e.voice={engine:'rec',speed:1,audioId:'',url:sm.file,model:'small'};
  e.scenes=sm.scenes.map(x=>Object.assign(newScene(x.kind),x));s.episodes.push(e);save();location.hash='#/ep/'+e.id}
function home(){
  const root=h('div');
  root.append(h('div',{class:'card'},h('h1',{},'أهلاً. اعمل أي فيديو من هنا.'),
    h('p',{class:'muted'},'شورتات عمودية، فيديوهات طويلة بفصول، وسلسلة "'+PROPHET_SERIES_NAME+'" بمصادر على الشاشة. كل حاجة بتتعمل على جهازك ده بس ومبتتنشرش في أي مكان.'),
    h('div',{class:'row'},
      h('button',{class:'primary big',onclick:()=>{let s=S.series.find(x=>x.mode==='prophet');if(!s){s=newSeries(PROPHET_SERIES_NAME,'prophet');S.series.push(s)}const e=newEpisode(s,'');s.episodes.push(e);save();location.hash='#/ep/'+e.id}},'+ حلقة جديدة في سلسلة '+PROPHET_SERIES_NAME),
      h('button',{class:'big',onclick:()=>newGeneral('v')},'+ شورت عمودي'),
      h('button',{class:'big',onclick:()=>newGeneral('h')},'+ فيديو طويل بفصول'))));
  root.append(h('div',{class:'card'},h('h2',{},'عيّنات من شورتاتك المنشورة'),h('p',{class:'muted small'},'بنفس الشرائح والصوت بتاع الشورتين اللي نزلتهم. افتحها وصيّرها وقارن.'),
    h('div',{class:'row'},...Object.entries(SAMPLES).map(([k,v])=>h('button',{onclick:()=>makeSample(k)},'عيّنة: '+v.title)))));
  if(!S.series.length)root.append(h('p',{class:'muted pad'},'لسه مفيش مشاريع. ابدأ من الأزرار فوق.'));
  S.series.forEach(se=>{
    root.append(h('div',{class:'card series'},h('h2',{},h('span',{},(se.mode==='prophet'?'📖 ':'🎞️ ')+se.name),
      h('span',{class:'row'},h('button',{class:'mini',onclick:()=>{const n=prompt('اسم السلسلة',se.name);if(n&&n.trim()){se.name=n.trim();save();route()}}},'✏️'),
        h('button',{class:'mini danger',onclick:()=>{if(confirm('تمسح السلسلة "'+se.name+'" وكل حلقاتها من الجهاز؟ ده مش بيرجع.')){S.series=S.series.filter(x=>x!==se);save();route()}}},'🗑'))),
      se.mode==='prophet'?h('div',{class:'box guard small'},'🛡 وضع السيرة: مفيش صور ولا أشخاص ولا تمثيل خالص، وكل معلومة لازم مصدرها يظهر على الشاشة.'):null,
      ...se.episodes.map(ep=>h('div',{class:'ep'},h('div',{class:'t'},h('b',{},(se.mode==='prophet'?'الحلقة '+ep.no+': ':'')+(ep.title||'(من غير عنوان)')),h('div',{class:'muted small'},ep.scenes.length+' مشهد · '+(ep.orient==='v'?'عمودي':'أفقي'))),
        h('button',{onclick:()=>location.hash='#/ep/'+ep.id},'فتح'),
        h('button',{class:'mini',title:'نسخة',onclick:()=>{const c=JSON.parse(JSON.stringify(ep));c.id=uid();c.no=se.episodes.length+1;c.title+=' (نسخة)';c.approved=false;c.scenes.forEach(s=>s.id=uid());se.episodes.push(c);save();route()}},'⧉'),
        h('button',{class:'mini danger',onclick:()=>{if(confirm('تمسح الحلقة؟')){se.episodes=se.episodes.filter(x=>x!==ep);se.episodes.forEach((x,i)=>x.no=i+1);save();route()}}},'🗑')))));
  });
  root.append(h('div',{class:'card'},h('h2',{},'نسخة احتياطية'),h('p',{class:'muted small'},'مشاريعك محفوظة على الجهاز ده بس. الفيديوهات نفسها بتتحمل لملفات عندك. خد نسخة من النصوص والإعدادات كل فترة.'),
    h('div',{class:'row'},h('button',{onclick:()=>{const b=new Blob([JSON.stringify({series:S.series},null,1)],{type:'application/json'});dl(b,'studio-backup.json')}},'تصدير نسخة (JSON)'),
      h('label',{class:'btn'},'استيراد نسخة',h('input',{type:'file',accept:'.json',hidden:true,onchange:async e=>{try{const j=JSON.parse(await e.target.files[0].text());if(!Array.isArray(j.series))throw new Error('الملف مش نسخة من الاستوديو');S.series.push(...j.series);save();route();toast('تم الاستيراد')}catch(er){showErr('الاستيراد فشل: '+er.message)}}})))));
  return root;
}
// ---------- المحرر
function editor(id){
  const f=findEp(id);if(!f)return h('div',{class:'card'},'الحلقة مش موجودة.',h('a',{href:'#/'},' ارجع للرئيسية'));
  const {s:series,e:ep}=f;const prophet=series.mode==='prophet';
  let sel=0,pvT=null,busy=false,abort=null;
  const root=h('div');
  const pv=h('canvas',{class:'pv'+(ep.orient==='h'?' h':'')});
  const scenesBox=h('div');const vbox=h('div');const qbox=h('div');const rbox=h('div');const chkbox=h('div');
  const redraw=()=>{clearTimeout(pvT);pvT=setTimeout(()=>{const sc=ep.scenes[sel];pv.className='pv'+(ep.orient==='h'?' h':'');
    if(!sc){pv.width=540;pv.height=960;const c=pv.getContext('2d');c.fillStyle='#0A3326';c.fillRect(0,0,540,960);return}
    Slides.loadFonts().then(()=>drawTo(pv,sc,ep,series,sel,ep.scenes.length)).catch(e=>showErr('الخط العربي مش اتحمّل: '+e.message))},60)};
  const persist=()=>{save();redraw();renderCheck()};
  function renderCheck(){
    const {errs,warns}=validate(ep,series);chkbox.replaceChildren();
    if(prophet)chkbox.append(h('div',{class:'box guard'},h('b',{},'🛡 فحص وضع السيرة (بيشتغل لوحده)'),
      h('ul',{class:'small'},h('li',{},'✔ مفيش رفع صور ولا توليد صور ولا خانة بتطلب شخص في الوضع ده. البرنامج مش بيرسم أي شكل بشري. الشرائح نص وخطوط وزخرفة بس.'),
        h('li',{},'✔ مفيش صوت بيتكلم بلسان النبي ﷺ. الراوي بيتكلم عنه. نصوص الأحاديث بتتقرأ كمنقول بنسبتها.'),
        h('li',{},(errs.some(e=>/مصدر/.test(e.msg))?'✘':'✔')+' كل مشهد معلومة عليه مصدر برقم ظاهر على الشاشة.'),
        h('li',{class:'muted'},'اللي البرنامج مش قادر يتأكد منه: إن المصدر حقيقي، وإن النص مطابق للمصدر. المراجعة دي عليك قبل ما تعلّم "راجعت".'))));
    if(errs.length)chkbox.append(h('div',{class:'box bad'},h('b',{},'لازم يتصلح قبل التصيير:'),h('ul',{},...errs.map(e=>h('li',{},e.msg,e.i!=null?h('button',{class:'mini',onclick:()=>{sel=e.i;scenesBox.querySelectorAll('.scene')[e.i]?.scrollIntoView({behavior:'smooth',block:'center'});redraw();paintSel()}},'روح له'):null)))));
    if(warns.length)chkbox.append(h('div',{class:'box warn'},h('b',{},'تنبيهات:'),h('ul',{},...warns.map(w=>h('li',{},w.msg,h('button',{class:'mini',onclick:()=>{fixSalawat(ep.scenes[w.i]);save();drawScenes();renderCheck();redraw()}},'أضفها')))),h('button',{onclick:()=>{warns.forEach(w=>fixSalawat(ep.scenes[w.i]));save();drawScenes();renderCheck();redraw()}},'أضف ﷺ في كل الأماكن')));
    if(!errs.length&&!busy)chkbox.append(h('div',{class:'box ok'},'✔ كل الشروط تمام. تقدر تصيّر.'));
    scenesBox.querySelectorAll('.scene').forEach((el,i)=>el.classList.toggle('err',errs.some(e=>e.i===i)));
  }
  function paintSel(){scenesBox.querySelectorAll('.scene').forEach((el,i)=>el.classList.toggle('sel',i===sel))}
  function drawScenes(){scenesBox.replaceChildren();ep.scenes.forEach((sc,i)=>scenesBox.append(sceneCard(sc,i)));paintSel()}
  function kindList(){return Object.entries(Slides.KINDS).filter(([k,v])=>!v.auto&&(prophet?!v.short:true))}
  function sceneCard(sc,i){
    const K=Slides.KINDS[sc.kind];
    const inp=(label,key,opt={})=>{const el=opt.area?h('textarea',{}):h('input',{type:'text'});el.value=opt.list?(sc[key]||[]).join('\n'):(sc[key]||'');if(opt.ph)el.placeholder=opt.ph;if(opt.rows)el.rows=opt.rows;if(opt.dl)el.setAttribute('list',opt.dl);
      el.addEventListener('input',()=>{sc[key]=opt.list?el.value.split('\n').map(x=>x.trim()).filter(Boolean):el.value;sel=i;persist();paintSel()});el.addEventListener('focus',()=>{sel=i;paintSel();redraw()});
      return h('div',{},h('label',{},label),el)};
    const fs=K.fields;
    const kindSel=h('select',{style:'flex:1;min-width:150px'},...kindList().map(([k,v])=>h('option',{value:k,selected:k===sc.kind},v.label)));kindSel.addEventListener('change',()=>{sc.kind=kindSel.value;persist();drawScenes()});
    const card=h('div',{class:'scene'},
      h('div',{class:'hd'},h('span',{class:'no'},i+1),kindSel,
        h('button',{class:'mini',disabled:i===0,onclick:()=>{[ep.scenes[i-1],ep.scenes[i]]=[ep.scenes[i],ep.scenes[i-1]];sel=i-1;save();drawScenes();redraw();renderCheck()}},'▲'),
        h('button',{class:'mini',disabled:i===ep.scenes.length-1,onclick:()=>{[ep.scenes[i+1],ep.scenes[i]]=[ep.scenes[i],ep.scenes[i+1]];sel=i+1;save();drawScenes();redraw();renderCheck()}},'▼'),
        h('button',{class:'mini',onclick:()=>{const c=JSON.parse(JSON.stringify(sc));c.id=uid();ep.scenes.splice(i+1,0,c);save();drawScenes();renderCheck()}},'⧉'),
        h('button',{class:'mini danger',onclick:()=>{if(confirm('تمسح المشهد '+(i+1)+'؟')){ep.scenes.splice(i,1);sel=Math.max(0,Math.min(sel,ep.scenes.length-1));save();drawScenes();redraw();renderCheck()}}},'🗑')),
      fs.includes('title')?inp(sc.kind==='chapter'?'عنوان الفصل':'العنوان','title'):null,
      fs.includes('sub')?inp('سطر فرعي (اختياري)','sub'):null,
      fs.includes('text')?inp(sc.kind==='quote'?'النص المنقول بالضبط':'النص','text',{area:true,rows:4}):null,
      fs.includes('narrator')?inp('من قال / من رواه (اختياري)','narrator',{ph:'مثال: رواه ...'}):null,
      fs.includes('items')?inp(sc.kind==='timeline'?'بنود: كل سطر "التاريخ | الحدث"':'بنود (كل سطر بند)','items',{area:true,list:true,rows:4,ph:sc.kind==='timeline'?'التاريخ | الحدث':''}):null,
      fs.includes('note')?inp('ملاحظة (اختياري)','note'):null,
      fs.includes('source')?inp('المصدر'+(prophet?' (إجباري، بيظهر على الشاشة)':' (اختياري)'),'source',{dl:'srcs',ph:'اسم الكتاب، الجزء والصفحة أو رقم الحديث / الآية'}):null,
      h('details',{},h('summary',{class:'muted small'},'تعليق صوتي مختلف عن النص + ملف صوت لهذا المشهد'),
        inp('النص اللي يتقرأ بصوت (لو فاضي بيقرأ نص المشهد)','narr',{area:true,rows:3}),
        h('div',{class:'row'},h('label',{class:'btn'},sc.audioId?'استبدل ملف الصوت':'ارفع ملف صوت للمشهد',h('input',{type:'file',accept:'audio/*',hidden:true,onchange:async e=>{try{const fl=e.target.files[0];if(!fl)return;sc.audioId='a'+uid();await saveBlob(sc.audioId,fl);save();toast('اتحفظ صوت المشهد '+(i+1));drawScenes()}catch(er){showErr('فشل حفظ الصوت: '+er.message)}}})),
          sc.audioId?h('button',{class:'mini danger',onclick:async()=>{await delBlob(sc.audioId);sc.audioId='';save();drawScenes()}},'شيل الصوت'):null)));
    card.addEventListener('click',()=>{if(sel!==i){sel=i;paintSel();redraw()}});
    return card;
  }
  function addMenu(){
    const ta=h('textarea',{rows:8,placeholder:'# الفصل الأول: ...\n\nفقرة...\nالمصدر: ...'});
    return h('div',{class:'card'},h('h2',{},'إضافة مشاهد'),
      h('div',{class:'row'},...kindList().map(([k,v])=>h('button',{onclick:()=>{const sc=newScene(k);ep.scenes.push(sc);sel=ep.scenes.length-1;save();drawScenes();redraw();renderCheck();scenesBox.lastChild.scrollIntoView({behavior:'smooth',block:'center'})}},'+ '+v.label))),
      h('details',{style:'margin-top:10px'},h('summary',{},'📝 الصق سكربت كامل وأنا أقسّمه مشاهد'),
        h('p',{class:'muted small'},'سطر فاضي بين كل فقرة. "# عنوان" بيعمل فصل. "> نص" نص منقول. "المصدر: ..." في آخر الفقرة بيتحط على المشهد. "- بند" لقايمة. الفقرات الطويلة بتتقسم لشرائح.'),
        ta,h('button',{class:'primary',onclick:()=>{if(!ta.value.trim())return toast('الصق النص الأول');const ns=parseScript(ta.value);ep.scenes.push(...ns);save();ta.value='';drawScenes();redraw();renderCheck();toast('اتضاف '+ns.length+' مشهد')}},'قسّم وضيف')),
      h('datalist',{id:'srcs'},...['القرآن الكريم','صحيح البخاري','صحيح مسلم','سنن الترمذي','سنن أبي داود','سيرة ابن هشام','الرحيق المختوم','الطبقات الكبرى لابن سعد'].map(v=>h('option',{value:v+'، '}))));
  }
  // ---------- الصوت
  function wavBlob(p,sr){const b=new ArrayBuffer(44+p.length*2),v=new DataView(b);const w=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));w(0,'RIFF');v.setUint32(4,36+p.length*2,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,p.length*2,true);for(let i=0;i<p.length;i++)v.setInt16(44+i*2,Math.max(-1,Math.min(1,p[i]))*32767,true);return new Blob([b],{type:'audio/wav'})}
  function voicePanel(){
    vbox.replaceChildren();const v=ep.voice;
    const eng=(val,title,desc)=>h('label',{class:'chk box',style:'cursor:pointer'},h('input',{type:'radio',name:'eng',checked:v.engine===val,onchange:()=>{v.engine=val;save();voicePanel()}}),h('span',{},h('b',{},title),h('div',{class:'muted small'},desc)));
    vbox.append(h('h2',{},'🎙 الصوت'),
      eng('piper','صوت عربي جاهز داخل البرنامج (Piper، "كريم")','مش صوتك ومش الصوت المصري اللي عجبك. فصحى بنبرة أردنية، وأظنه أضعف من صوت Gemini في شورتاتك (انتا اللي تحكم بعد ما تسمعه). بيشتغل على جهازك من غير حساب. أول مرة بينزّل 63 ميجا وبعدها محفوظ. الصوت 22 كيلوهرتز ويتحوّل 48 كيلوهرتز.'),
      eng('rec','صوتك انتا (تسجيل أو ملف)','الأفضل جودة. سجّل التعليق كله أو ارفع ملف. بيتقسم على المشاهد حسب طول كل نص. ولو عايز توقيت مظبوط ارفع ملف صوت لكل مشهد (من "تعليق صوتي مختلف" في المشهد).'),
      eng('none','من غير صوت','الفيديو بيتحدد طوله حسب سرعة القراءة، وتضيف صوتك بعدين من أي تطبيق.'));
    if(v.engine==='piper'){const lab=h('label',{},'سرعة الكلام: '+v.speed.toFixed(2));
      vbox.append(lab,h('input',{type:'range',min:'0.7',max:'1.3',step:'0.05',value:v.speed,style:'width:100%',oninput:e=>{v.speed=+e.target.value;lab.textContent='سرعة الكلام: '+v.speed.toFixed(2);save()}}),
      h('button',{onclick:async e=>{const b=e.target;b.disabled=true;try{const t0=performance.now();const o=await TTS.speak('بسم الله. هذه تجربة لصوت التعليق داخل الاستوديو.',{speed:v.speed,progress:(g,t)=>{b.textContent='تنزيل الصوت '+Math.round(g/(t||63e6)*100)+'%'}});const pcm=await R.resampleTo48k(o.pcm,o.sampleRate);const blob=wavBlob(R.normalize(pcm),48000);new Audio(URL.createObjectURL(blob)).play();toast('اتولّد في '+((performance.now()-t0)/1000).toFixed(1)+' ثانية')}catch(er){showErr('الصوت فشل: '+er.message)}b.disabled=false;b.textContent='جرّب الصوت'}},'جرّب الصوت'))}
    if(v.engine==='rec'){
      vbox.append(h('div',{class:'row'},h('label',{class:'btn'},'ارفع ملف صوت',h('input',{type:'file',accept:'audio/*',hidden:true,onchange:async e=>{try{const fl=e.target.files[0];if(!fl)return;if(v.audioId)await delBlob(v.audioId);v.audioId='a'+uid();v.url='';await saveBlob(v.audioId,fl);save();voicePanel();toast('اتحفظ الملف')}catch(er){showErr('فشل حفظ الصوت: '+er.message)}}})),
        v.audioId||v.url?h('span',{class:'ok'},'✔ في صوت متحدد للحلقة'+(v.url?' (عيّنة من شورتك المنشور)':'')):h('span',{class:'warn'},'لسه مفيش صوت')),recorder());
    }
    vbox.append(h('div',{class:'box small'},h('b',{},'الصوت المستخدم دلوقتي: '),
      v.engine==='piper'?'Piper كريم، عربي، توليد محلي على جهازك. مش صوتك.':v.engine==='rec'?(v.url?'صوت شورتك المنشور (عيّنة).':v.audioId?'ملفك أو تسجيلك انتا.':'لا صوت لسه.'):'بدون صوت.',
      h('div',{class:'muted'},'التقاط الصوت في الفيديو: 48 كيلوهرتز أحادي، AAC بمعدل 192 ك.ب/ث (أو Opus 160 لو جهازك مفيهوش AAC، وهيظهر لك تحذير).')),
      h('div',{class:'box warn small'},'❗ استنساخ صوتك من دقيقة وقراءة الباقي بصوتك: مش متاح جوه الصفحة. السبب: نماذج الاستنساخ العربي كبيرة (أكتر من 1 جيجا) وبتحتاج كرت شاشة، ومفيش نسخة بتشتغل داخل المتصفح. اللي متاح: سجّل بصوتك، أو ارفع ملفات صوت لكل مشهد من أي مصدر.'));
  }
  // ---------- التسجيل والتفريغ
  function recorder(){
    const box=h('div',{class:'box'});const status=h('div',{class:'muted small'});const out=h('div');let mr=null,chunks=[],t0=0,timer=null,stream=null,lastBlob=null;
    const rbtn=h('button',{class:'primary'},'🔴 ابدأ التسجيل');
    const modelSel=h('select',{},...Object.entries(TR.MODELS).map(([k,m])=>h('option',{value:k,selected:k===ep.voice.model},m.label)));
    modelSel.onchange=()=>{ep.voice.model=modelSel.value;save()};
    const tx=h('textarea',{rows:6});
    const txbox=h('div',{hidden:true},h('label',{},'النص المفرّغ (عدّله، التفريغ بيغلط خصوصًا في الآيات والأحاديث والأسماء)'),tx,
      h('div',{class:'row'},h('button',{onclick:()=>{const ns=parseScript(tx.value);ep.scenes.push(...ns);save();drawScenes();redraw();renderCheck();toast('اتضاف '+ns.length+' مشهد')}},'حوّله مشاهد'),h('button',{onclick:()=>navigator.clipboard?.writeText(tx.value).then(()=>toast('اتنسخ'))},'انسخ')),
      h('p',{class:'muted small'},'في وضع السيرة: المشاهد اللي بتتضاف من هنا من غير مصدر، ولازم تحط لها مصدرها قبل التصيير.'));
    function showResult(){out.replaceChildren(h('audio',{controls:true,src:URL.createObjectURL(lastBlob),style:'width:100%'}),
      h('div',{class:'row'},h('button',{onclick:async()=>{try{if(ep.voice.audioId)await delBlob(ep.voice.audioId);ep.voice.audioId='a'+uid();ep.voice.url='';await saveBlob(ep.voice.audioId,lastBlob);save();voicePanel();toast('التسجيل بقى صوت الحلقة')}catch(e){showErr('فشل الحفظ: '+e.message)}}},'استخدمه كصوت للحلقة'),
        h('button',{onclick:()=>dl(lastBlob,'recording.'+(lastBlob.type.includes('mp4')?'m4a':'webm'))},'نزّله')),
      h('label',{},'دقة التفريغ'),modelSel,
      h('button',{class:'primary',onclick:async e=>{const b=e.target;b.disabled=true;try{
          const dec=await R.decodeFile(lastBlob);const text=await TR.transcribe(dec.pcm,dec.sampleRate,{model:ep.voice.model,onStatus:s=>status.textContent=s});
          status.textContent='خلص التفريغ. راجعه بنفسك قبل ما تستخدمه.';tx.value=text;txbox.hidden=false}catch(er){showErr('التفريغ فشل: '+er.message);status.textContent='التفريغ فشل. اقرأ رسالة الخطأ اللي فوق. تقدر تكتب النص يدويًا.'}b.disabled=false}},'📝 فرّغ التسجيل لنص'))}
    rbtn.onclick=async()=>{
      if(mr&&mr.state==='recording'){mr.stop();return}
      if(!navigator.mediaDevices?.getUserMedia||!isSecureContext)return showErr('التسجيل محتاج صفحة https (أو localhost) ومتصفح بيدعم الميكروفون.');
      try{stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false}})}
      catch(e){return showErr(e.name==='NotAllowedError'?'الميكروفون مقفول للصفحة. اضغط على القفل جنب عنوان الصفحة وفعّل الميكروفون وجرّب تاني.':e.name==='NotFoundError'?'مفيش ميكروفون متوصل بالجهاز.':'الميكروفون فشل: '+e.message)}
      chunks=[];const mt=['audio/webm;codecs=opus','audio/mp4','audio/webm'].find(t=>MediaRecorder.isTypeSupported(t));
      mr=new MediaRecorder(stream,{mimeType:mt,audioBitsPerSecond:192000});mr.ondataavailable=e=>chunks.push(e.data);
      mr.onstop=()=>{clearInterval(timer);stream.getTracks().forEach(t=>t.stop());rbtn.textContent='🔴 سجّل تاني';lastBlob=new Blob(chunks,{type:mr.mimeType});status.textContent='اتسجّل '+fmtT((Date.now()-t0)/1000)+' · '+fmtMB(lastBlob.size);showResult()};
      t0=Date.now();mr.start(1000);rbtn.textContent='⏹ وقّف';timer=setInterval(()=>status.textContent='بيسجّل... '+fmtT((Date.now()-t0)/1000),500);
    };
    box.append(h('b',{},'سجّل صوتك وفرّغه لنص'),h('p',{class:'muted small'},'التفريغ بيتم جوه المتصفح بنموذج Whisper. أول مرة محتاج إنترنت وتنزيل (80 أو 250 ميجا) وبعدها بيتخزن. على جهاز ضعيف التفريغ أبطأ من الصوت نفسه. نموذج "أدق" أحسن بوضوح من "سريع" على اللهجة المصرية، بس لسه بيغلط في كلمات.'),rbtn,status,out,txbox);return box;
  }
  // ---------- الجودة
  const benchRes={};
  function estimateSec(){return ep.scenes.reduce((a,sc)=>a+Math.max(3,Slides.narration(sc).split(/\s+/).length/2.3),0)}
  async function bench(orient,q){
    const [W,H]=R.dims(orient,q);const cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d');x.fillStyle='#0A3326';x.fillRect(0,0,W,H);
    let err=null;const enc=new VideoEncoder({output:()=>{},error:e=>err=e});enc.configure({codec:W*H>2097152?'avc1.640033':'avc1.640028',width:W,height:H,bitrate:R.QUALITY[q].vbr[orient],framerate:30,latencyMode:'quality',bitrateMode:'variable'});
    const t0=performance.now();const N=90;for(let i=0;i<N;i++){x.fillStyle='#'+((i*997)%0xffffff).toString(16).padStart(6,'0');x.fillRect(0,H-100,W*(i/N),60);const f=new VideoFrame(cv,{timestamp:i*33333});enc.encode(f,{keyFrame:i%30===0});f.close();while(enc.encodeQueueSize>6)await new Promise(r=>setTimeout(r,2))}
    await enc.flush();enc.close();if(err)throw err;return N/((performance.now()-t0)/1000);
  }
  function qualityPanel(){
    qbox.replaceChildren();caps().then(c=>{
      const dur=estimateSec();
      qbox.append(h('h2',{},'🎚 الجودة'),h('p',{class:'muted small'},'الافتراضي هو الأعلى. البرنامج مش بيخفّض الجودة لوحده أبدًا. لو جهازك مش قادر هيقولك ويسيبك تختار.'));
      Object.entries(R.QUALITY).forEach(([k,Q])=>{const [w,hh]=R.dims(ep.orient,k);const ok=c.h264[k+ep.orient];
        qbox.append(h('label',{class:'chk box',style:'cursor:pointer;opacity:'+(ok?1:.55)},h('input',{type:'radio',name:'q',checked:ep.quality===k,onchange:()=>{ep.quality=k;S.settings.quality=k;save();qualityPanel()}}),
          h('span',{},h('b',{},Q.label+' · '+w+'×'+hh+' · '+Q.fps+' إطار/ث'),h('div',{class:'muted small'},Q.note),
            h('div',{class:'small '+(ok?'ok':'bad')},ok?'✔ جهازك يدعمها':'✘ جهازك مش بيدعم الترميز ده بالمقاس ده'),
            benchRes[k+ep.orient]?h('div',{class:'small'},'مقاس سرعتك: ~'+benchRes[k+ep.orient].toFixed(0)+' إطار/ث ← حوالي '+Math.ceil(60*30/benchRes[k+ep.orient])+' ثانية ترميز لكل دقيقة فيديو (غير وقت الصوت)'):null)))});
      qbox.append(h('button',{onclick:async e=>{const b=e.target;b.disabled=true;b.textContent='جاري القياس...';try{for(const k of Object.keys(R.QUALITY)){if(c.h264[k+ep.orient])benchRes[k+ep.orient]=await bench(ep.orient,k)}}catch(er){showErr('القياس فشل: '+er.message)}b.disabled=false;qualityPanel()}},'قِس سرعة جهازي'));
      if(dur>600&&((c.cores&&c.cores<=4)||/Android|Mobile/i.test(navigator.userAgent)))qbox.append(h('div',{class:'box warn small'},'⚠ الحلقة حوالي '+fmtT(dur)+' وجهازك شكله موبايل أو معالج محدود. الجودة العالية هتاخد وقت أطول (قِس سرعة جهازك فوق). لو عايز أسرع اختار "متوازن" بنفسك، هيطلع أنعم شوية.'));
    });
  }
  // ---------- التصيير
  function buildScenes(){
    const list=[];
    if(ep.includeTitle)list.push({scene:{kind:'title',title:ep.title,sub:'',id:'auto-title'},auto:4});
    let chap=0;ep.scenes.forEach(s=>{const c=Object.assign({},s);if(c.kind==='chapter')c.chapterNo=++chap;list.push({scene:c})});
    if(ep.includeSources){const srcs=[...new Set(ep.scenes.map(s=>(s.source||'').trim()).filter(Boolean))];
      for(let i=0;i<srcs.length;i+=8)list.push({scene:{kind:'sources',items:srcs.slice(i,i+8),id:'auto-src'+i},auto:Math.min(14,4+srcs.slice(i,i+8).length*1.5)})}
    return list;
  }
  async function startRender(){
    const {errs}=validate(ep,series);if(errs.length){renderCheck();chkbox.scrollIntoView({behavior:'smooth'});return toast('فيه حاجات لازم تتصلح الأول')}
    const c=await caps();const q=ep.quality;
    if(!c.h264[q+ep.orient])return showErr('جهازك مش بيدعم "'+R.QUALITY[q].label+'" ('+R.dims(ep.orient,q).join('×')+'). اختار مستوى أقل من قسم الجودة. ما غيّرتش حاجة من ورا ضهرك.');
    if(ep.voice.engine!=='none'&&!c.aac&&!c.opus)return showErr('جهازك مش بيرمّز الصوت. اختار "من غير صوت" أو جرّب Chrome أو Edge.');
    busy=true;abort=new AbortController();rbox.replaceChildren();
    const prog=h('progress',{max:1,value:0});const msg=h('div',{},'بيبدأ...');const stat=h('div',{class:'muted small'});
    rbox.append(h('div',{class:'box'},h('b',{},'📍 التصيير شغال على الجهاز ده (مش على سيرفر، ومفيش حاجة بتترفع).'),h('div',{class:'muted small'},'سيب الشاشة مفتوحة ومتقفلش التبويب. البرنامج بيمنع الشاشة تنام.'),prog,msg,stat,h('button',{class:'danger',onclick:()=>abort.abort()},'إلغاء')));
    try{
      const scenes=buildScenes();const v=ep.voice;
      let whole=null;
      const own=async sc=>{const b=await loadBlob(sc.audioId);const d=await R.decodeFile(b);return R.normalize(await R.resampleTo48k(d.pcm,d.sampleRate))};
      if(v.engine==='rec'&&(v.audioId||v.url)){msg.textContent='تحضير ملف الصوت...';
        const b=v.url?await (await fetch(v.url)).blob():await loadBlob(v.audioId);const d=await R.decodeFile(b);if(d.pcm.length/d.sampleRate>1800)throw new Error('ملف الصوت أطول من 30 دقيقة، ده كتير على ذاكرة التليفون. قسّمه لحلقتين.');
        whole=R.normalize(await R.resampleTo48k(d.pcm,d.sampleRate))}
      else if(v.engine==='rec'&&!scenes.some(x=>x.scene.audioId))throw new Error('اخترت "صوتك انتا" بس مفيش تسجيل ولا ملف. سجّل أو ارفع ملف أو اختار صوت تاني.');
      const wts=scenes.map(x=>x.auto||x.scene.audioId?0:Math.max(15,Slides.narration(x.scene).length+(x.scene.title?14:0)));const wsum=wts.reduce((a,b)=>a+b,0)||1;
      const segs=[];if(whole){let o=0;wts.forEach(w=>{const n=Math.round(whole.length*w/wsum);segs.push(whole.subarray(o,o+n));o+=n})}
      if(v.engine==='piper'){msg.textContent='تجهيز الصوت العربي (أول مرة بينزّل 63 ميجا)...';await TTS.init('ar_JO-kareem-medium',(g,t)=>{prog.removeAttribute('value');stat.textContent='تنزيل الصوت '+(t?Math.round(g/t*100)+'%':fmtMB(g))});prog.value=0}
      const safe=(series.name+'-'+ep.no+'-'+Date.now().toString(36)).replace(/[^\p{L}\p{N}_-]+/gu,'_');const fileName=safe+'.mp4';
      const getAudio=async(sc,i,say)=>{
        const x=scenes[i];
        if(x.scene.audioId){const pcm=await own(x.scene);return {pcm,dur:pcm.length/48000+0.4}}
        if(x.auto)return {dur:x.auto};
        if(v.engine==='piper'){say('توليد الصوت للمشهد '+(i+1)+'...');const o=await TTS.speak(Slides.narration(x.scene),{speed:v.speed});const pcm=R.normalize(await R.resampleTo48k(o.pcm,o.sampleRate));return {pcm,dur:pcm.length/48000+0.5}}
        if(whole){const pcm=segs[i];return {pcm,dur:Math.max(1.5,pcm.length/48000)}}
        return {dur:Math.max(3,Slides.narration(x.scene).split(/\s+/).length/2.3)};
      };
      const res=await R.run({scenes,orient:ep.orient,quality:q,theme:Slides.THEMES[ep.theme],series:prophet?series.name:'',episode:prophet?('الحلقة '+ep.no):'',label:SAMPLE_LABEL(ep,series),caps:c,getAudio,voiceMode:v.engine==='none'?'none':'voice',signal:abort.signal,fileName,
        onProgress:p=>{if(p.phase==='scene-done'){prog.value=p.done;stat.textContent='مشهد '+(p.i+1)+' من '+p.total+' · عدّى '+fmtT(p.elapsed)+' · باقي حوالي '+fmtT(p.eta)+' · طول الفيديو لحد دلوقتي '+fmtT(p.videoSec)}else msg.textContent=p.msg}});
      const meta={name:res.name,title:(prophet?series.name+' - الحلقة '+ep.no+': ':'')+ep.title,sec:res.sec,W:res.W,H:res.H,fps:res.fps,size:res.size,audioCodec:v.engine==='none'?'بدون صوت':(res.audioCodec==='aac'?'AAC 48kHz 192kbps':'Opus 48kHz 160kbps'),kbps:Math.round(res.size*8/res.sec/1000),elapsed:res.elapsed,date:Date.now(),chapters:res.chapters,voice:v.engine};
      S.outputs.unshift(meta);save();busy=false;showResult(res,meta);renderCheck();
    }catch(e){busy=false;rbox.replaceChildren();
      if(e.message==='__cancel')rbox.append(h('div',{class:'box warn'},'اتلغى التصيير. الملف الناقص اتمسح.'));
      else rbox.append(h('div',{class:'box bad'},'التصيير وقف: '+e.message,h('div',{class:'small'},'الملف الناقص اتمسح. مفيش حاجة اتبعتت لأي مكان.')));
    }
  }
  function showResult(res,meta){
    rbox.replaceChildren();const url=URL.createObjectURL(res.file);
    const warn=res.audioCodec==='opus'&&meta.voice!=='none'?h('div',{class:'box warn small'},'⚠ جهازك مفيهوش ترميز AAC فاتسجّل الصوت Opus داخل MP4. بيشتغل في كروم وأغلب المشغلات، بس بعض التطبيقات القديمة ممكن ما تسمعوش. لو حصل جرّب جهاز تاني.'):null;
    const chap=meta.chapters.length>1?meta.chapters.map(c=>fmtT(c.t)+' '+c.title).join('\n'):'';
    const sf=()=>new File([res.file],meta.name,{type:'video/mp4'});
    rbox.append(h('div',{class:'box ok'},h('b',{},'✔ الفيديو جاهز واتحفظ على جهازك'),h('video',{src:url,controls:true,playsinline:true}),warn,
      h('table',{class:'kv'},...[['الدقة',meta.W+'×'+meta.H+' @ '+meta.fps+' إطار/ث'],['المدة',fmtT(meta.sec)],['الحجم',fmtMB(meta.size)+' (متوسط '+meta.kbps+' ك.ب/ث)'],['الصوت',meta.audioCodec],['وقت التصيير',fmtT(meta.elapsed)+' ('+(meta.elapsed/meta.sec).toFixed(2)+'× من مدة الفيديو)'],['الاسم',meta.name]].map(r=>h('tr',{},h('td',{},r[0]),h('td',{},r[1])))),
      h('div',{class:'row'},h('button',{class:'primary',onclick:()=>dl(res.file,meta.name)},'⬇ نزّل الفيديو'),
        navigator.canShare&&navigator.canShare({files:[sf()]})?h('button',{onclick:()=>navigator.share({files:[sf()],title:meta.title}).catch(()=>{})},'📤 شارك'):null,
        chap?h('button',{onclick:()=>{navigator.clipboard?.writeText(chap).then(()=>toast('اتنسخت الفصول'))}},'انسخ الفصول (للوصف)'):null,
        h('a',{class:'btn',href:'#/lib'},'فيديوهاتي')),
      h('p',{class:'muted small'},prophet?'ده مش منشور. مراجعة المحتوى والنشر قرارك انتا.':'ده مش منشور في أي مكان.')));
    rbox.scrollIntoView({behavior:'smooth'});
  }
  // ---------- التجميع
  const titleIn=h('input',{type:'text',value:ep.title,placeholder:prophet?'عنوان الحلقة':'عنوان الفيديو'});titleIn.oninput=()=>{ep.title=titleIn.value;save();renderCheck()};
  const orientSel=h('select',{},h('option',{value:'v',selected:ep.orient==='v'},'عمودي 9:16 (شورت / ريلز)'),h('option',{value:'h',selected:ep.orient==='h'},'أفقي 16:9 (فيديو طويل)'));orientSel.onchange=()=>{ep.orient=orientSel.value;save();redraw();qualityPanel()};
  const themeSel=h('select',{},...Object.entries(Slides.THEMES).map(([k,t])=>h('option',{value:k,selected:k===ep.theme},t.name)));themeSel.onchange=()=>{ep.theme=themeSel.value;save();redraw()};
  const opts=prophet?h('div',{},h('label',{class:'chk'},h('input',{type:'checkbox',checked:ep.includeTitle,onchange:e=>{ep.includeTitle=e.target.checked;save()}}),'بطاقة افتتاحية موحّدة ("'+series.name+'" + رقم الحلقة + العنوان)'),
    h('label',{class:'chk',style:'margin-top:6px'},h('input',{type:'checkbox',checked:ep.includeSources,onchange:e=>{ep.includeSources=e.target.checked;save()}}),'شريحة مراجع في آخر الحلقة (بتتجمع لوحدها)')):null;
  const approve=prophet?h('label',{class:'chk box guard'},h('input',{type:'checkbox',checked:ep.approved,onchange:e=>{ep.approved=e.target.checked;save();renderCheck()}}),h('span',{},'راجعت كل معلومة مع مصدرها بنفسي وأوافق على تصيير الحلقة دي. (التصيير مش نشر. النشر قرارك بعدها.)')):null;
  root.append(h('p',{},h('a',{href:'#/'},'← الرئيسية')),
    h('div',{class:'cols'},
      h('div',{},
        h('div',{class:'card'},h('h1',{},prophet?'📖 '+series.name+' · الحلقة '+ep.no:'🎞️ '+series.name),h('label',{},'العنوان'),titleIn,h('div',{class:'row'},h('div',{class:'grow'},h('label',{},'الشكل'),orientSel),h('div',{class:'grow'},h('label',{},'اللون'),themeSel)),opts),
        chkbox,
        h('div',{class:'card'},h('h2',{},'المشاهد'),scenesBox,ep.scenes.length?null:h('p',{class:'muted'},'لسه مفيش مشاهد. أضف من تحت أو الصق سكربت.')),
        addMenu(),h('div',{class:'card'},vbox),h('div',{class:'card'},qbox)),
      h('div',{class:'sticky'},h('div',{class:'card'},h('h2',{},'معاينة (نفس اللي هيتصيّر)'),pv,
          h('div',{class:'row',style:'justify-content:center;margin-top:8px'},h('button',{onclick:()=>{sel=Math.max(0,sel-1);paintSel();redraw()}},'‹ السابق'),h('button',{onclick:()=>{sel=Math.min(ep.scenes.length-1,sel+1);paintSel();redraw()}},'التالي ›'))),
        h('div',{class:'card'},approve,h('button',{class:'primary big',id:'renderBtn',style:'width:100%;margin-top:8px',onclick:startRender},'🎬 صيّر الفيديو'),rbox))));
  drawScenes();voicePanel();qualityPanel();renderCheck();redraw();
  return root;
}
// ---------- الفيديوهات
async function library(){
  const root=h('div');root.append(h('h1',{},'📁 فيديوهاتي'),h('p',{class:'muted'},'الفيديوهات محفوظة على الجهاز ده بس. "نزّل" بيحط نسخة في مجلد التنزيلات عندك عشان تلاقيها في معرض الصور أو الملفات.'));
  let files=[];try{files=await R.listOutputs()}catch(e){showErr('مش قادر أقرا الفيديوهات: '+e.message)}
  const est=navigator.storage?.estimate?await navigator.storage.estimate():null;
  if(est)root.append(h('div',{class:'muted small'},'المساحة المستخدمة للتطبيق: '+fmtMB(est.usage||0)+' من '+fmtMB(est.quota||0)));
  if(!files.length)root.append(h('div',{class:'card'},'لسه مفيش فيديوهات.'));
  files.forEach(f=>{const m=S.outputs.find(o=>o.name===f.name);const slot=h('div');
    root.append(h('div',{class:'card'},h('b',{},m?m.title:f.name),h('div',{class:'muted small'},(m?fmtT(m.sec)+' · '+m.W+'×'+m.H+' · ':'')+fmtMB(f.size)+' · '+new Date(f.modified).toLocaleString('ar-EG')),slot,
      h('div',{class:'row'},h('button',{onclick:async()=>{const file=await R.getOutput(f.name);slot.replaceChildren(h('video',{src:URL.createObjectURL(file),controls:true,playsinline:true}))}},'▶ شغّل'),
      h('button',{class:'primary',onclick:async()=>dl(await R.getOutput(f.name),f.name)},'⬇ نزّل'),
      h('button',{class:'danger',onclick:async()=>{if(confirm('تمسح الفيديو من الجهاز؟')){await R.deleteOutput(f.name);S.outputs=S.outputs.filter(o=>o.name!==f.name);save();route()}}},'🗑 امسح'))))});
  return root;
}
// ---------- فحص الجهاز
async function check(){
  const c=await caps();const root=h('div');const ok=v=>v?h('span',{class:'ok'},'✔ نعم'):h('span',{class:'bad'},'✘ لا');
  const rows=[['المتصفح',navigator.userAgent.replace(/\).*/,')')],['الصفحة آمنة (https أو localhost)',ok(c.secure)],['ترميز الفيديو (WebCodecs)',ok(c.webcodecs)],['حفظ الملفات الكبيرة على الجهاز (OPFS)',ok(c.opfs)],
    ['ترميز الصوت AAC',c.aac?ok(true):h('span',{class:'warn'},'✘ لا (هيستخدم Opus)')],['ترميز الصوت Opus',ok(c.opus)],['الميكروفون متاح',ok(c.mic)],['منع نوم الشاشة أثناء التصيير',ok(c.wake)],
    ['عدد أنوية المعالج',String(c.cores||'غير معروف')],['الذاكرة (تقريبي)',c.mem?c.mem+' جيجا':'غير معروف'],['متثبّت كتطبيق',ok(matchMedia('(display-mode: standalone)').matches)]];
  Object.keys(R.QUALITY).forEach(k=>['v','h'].forEach(o=>rows.push(['H.264 '+R.QUALITY[k].label+' '+R.dims(o,k).join('×'),ok(c.h264[k+o])])));
  root.append(h('h1',{},'🩺 فحص الجهاز'),h('p',{class:'muted'},'بيقولك إيه اللي جهازك يقدر عليه وإيه الناقص.'),h('div',{class:'card'},h('table',{class:'kv'},...rows.map(r=>h('tr',{},h('td',{},r[0]),h('td',{},r[1]))))));
  if(!c.webcodecs||!c.opfs)root.append(h('div',{class:'box bad'},'ناقص: '+[!c.webcodecs&&'ترميز الفيديو',!c.opfs&&'التخزين'].filter(Boolean).join(' و ')+'. افتح من Chrome أو Edge حديث (على أندرويد: Chrome).'));
  const out=h('div');root.append(h('div',{class:'card'},h('h2',{},'تجربة تصيير حقيقية (6 ثواني)'),h('p',{class:'muted small'},'بتصيّر فيديو قصير بالإعدادات العليا على جهازك وتقولك النتيجة. بتتمسح بعد التجربة.'),
    h('button',{class:'primary',id:'selftest',onclick:async e=>{const b=e.target;b.disabled=true;out.replaceChildren('جاري...');try{await Slides.loadFonts();
      const sc=['اختبار الجودة','نص عربي حاد وواضح','تجربة التصيير على جهازي'].map(t=>({scene:{kind:'hook',title:t,sub:'استوديو الفيديو',id:t},auto:2}));
      const res=await R.run({scenes:sc,orient:'v',quality:'max',theme:Slides.THEMES.green,series:'',episode:'',label:'فحص',caps:c,getAudio:async()=>({dur:2}),voiceMode:'none',fileName:'selftest-'+Date.now().toString(36)+'.mp4'});
      out.replaceChildren(h('div',{class:'box ok',id:'selftest-ok'},'✔ نجح: '+res.W+'×'+res.H+' · '+fmtT(res.sec)+' · '+fmtMB(res.size)+' · اتصيّر في '+res.elapsed.toFixed(1)+' ثانية'));await R.deleteOutput(res.name)}catch(er){out.replaceChildren(h('div',{class:'box bad'},'فشل: '+er.message))}b.disabled=false}},'ابدأ التجربة'),out));
  return root;
}
// ---------- الراوتر
const app=$('#app');
async function route(){
  const hash=location.hash||'#/';document.querySelectorAll('#tabs a').forEach(a=>a.classList.toggle('on',(hash==='#/'&&a.dataset.t==='home')||(hash.startsWith('#/lib')&&a.dataset.t==='lib')||(hash.startsWith('#/check')&&a.dataset.t==='check')));
  try{let v;if(hash.startsWith('#/ep/'))v=editor(hash.slice(5));else if(hash.startsWith('#/lib'))v=await library();else if(hash.startsWith('#/check'))v=await check();else v=home();app.replaceChildren(v);window.scrollTo(0,0)}
  catch(e){showErr(e.message);app.replaceChildren(h('div',{class:'card'},'حصلت مشكلة في فتح الصفحة. ',h('a',{href:'#/'},'الرئيسية')))}
}
addEventListener('hashchange',route);
if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
let dip=null;addEventListener('beforeinstallprompt',e=>{e.preventDefault();dip=e;$('#installwrap').replaceChildren(h('button',{class:'mini',onclick:async()=>{dip.prompt();await dip.userChoice;dip=null;$('#installwrap').replaceChildren()}},'⬇ ثبّت التطبيق'))});
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js').catch(()=>{});
Slides.loadFonts().catch(e=>showErr('الخطوط مش اتحمّلت: '+e.message));
route();
window.__studio={S,R,validate,parseScript,newScene,newEpisode,newSeries,route,save};
