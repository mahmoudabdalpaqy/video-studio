// رسم الشرائح على canvas. نفس الدالة بتستخدم للمعاينة وللفيديو النهائي.
(function(){
const THEMES={
  blue:{name:'أزرق (زي الشورتين المنشورين)',bg:'#0B1F3A',bg2:'#0B1F3A',fg:'#F4F7FB',accent:'#3DDC97',soft:'#C9D6E8',dim:'#8FA6C4',barbg:'#16304F',band:'#102a4a',legacy:true},
  green:{name:'أخضر وذهبي (سلسلة أعظم إنسان)',bg:'#0A3326',bg2:'#06201A',fg:'#F7F1E1',accent:'#D9B45B',soft:'#E6DDC4',dim:'#A9B8A6',barbg:'#0F4636',band:'#072A20',legacy:false},
  night:{name:'ليلي هادي',bg:'#14161F',bg2:'#0B0C12',fg:'#F2F2F5',accent:'#7FB5FF',soft:'#CFD3DE',dim:'#8A90A2',barbg:'#242838',band:'#0F111A',legacy:false}
};
const KINDS={
  hook:{label:'افتتاحية (جملة كبيرة)',fields:['title','sub'],short:true},
  name:{label:'اسم كبير',fields:['title','sub'],short:true},
  cta:{label:'ختام / دعوة',fields:['title','sub'],short:true},
  title:{label:'بطاقة العنوان',fields:['title','sub']},
  chapter:{label:'عنوان فصل',fields:['title','sub'],chapter:true},
  text:{label:'فقرة',fields:['title','text','source']},
  quote:{label:'نص منقول (آية / حديث / قول)',fields:['text','narrator','source']},
  list:{label:'نقاط',fields:['title','items','note','source']},
  timeline:{label:'خط زمني',fields:['title','items','source']},
  sources:{label:'قائمة المصادر (تتولّد لوحدها)',fields:[],auto:true}
};
const FONT="'NA','Noto Sans Arabic',sans-serif", SERIF="'NN','Noto Naskh Arabic',serif";
let fontsReady=null;
function loadFonts(){
  if(fontsReady)return fontsReady;
  const base=new URL('fonts/',document.baseURI).href;
  const defs=[['NA','NotoSansArabic-Bold.ttf','700'],['NA','NotoSansArabic-Regular.ttf','400'],['NN','NotoNaskhArabic-Bold.ttf','700'],['NN','NotoNaskhArabic-Regular.ttf','400']];
  fontsReady=Promise.all(defs.map(async([fam,f,w])=>{const ff=new FontFace(fam,`url(${base+f})`,{weight:w});await ff.load();document.fonts.add(ff);}));
  return fontsReady;
}
function wrap(ctx,text,maxW){
  const out=[];
  for(const para of String(text).split('\n')){
    const words=para.split(/\s+/).filter(Boolean);let cur='';
    if(!words.length){out.push('');continue}
    for(const w of words){const t=cur?cur+' '+w:w;if(ctx.measureText(t).width>maxW&&cur){out.push(cur);cur=w}else cur=t}
    if(cur)out.push(cur);
  }
  return out;
}
// بترسم نص ملفوف وبترجع الارتفاع. fit={maxH,min} تصغّر الخط لحد ما يدخل.
function block(ctx,text,o){
  let size=o.size,lines;
  for(;;){
    ctx.font=`${o.weight||400} ${size}px ${o.font||FONT}`;
    lines=wrap(ctx,text,o.w);const h=lines.length*size*o.lh;
    if(!o.maxH||h<=o.maxH||size<=(o.min||28))break;size-=2;
  }
  const lh=size*o.lh;const h=lines.length*lh;
  if(o.draw){
    ctx.fillStyle=o.color;ctx.textBaseline='alphabetic';
    ctx.textAlign=o.align||'right';
    const x=o.align==='center'?o.x-o.w/2+o.w/2:o.x;
    lines.forEach((l,i)=>ctx.fillText(l,o.align==='center'?o.x:o.x,o.y+i*lh+(lh+size*0.62)/2-lh*0.0));
  }
  return {h,size,lines:lines.length};
}
function drawBG(ctx,W,H,T){
  if(T.legacy){ctx.fillStyle=T.bg;ctx.fillRect(0,0,W,H);return}
  const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,T.bg);g.addColorStop(1,T.bg2);ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  // زخرفة هندسية هادية (خطوط فقط، مفيش أي شكل بشري)
  ctx.save();ctx.globalAlpha=0.07;ctx.strokeStyle=T.accent;ctx.lineWidth=2;
  const s=Math.min(W,H)*0.12;
  for(let y=-s;y<H+s;y+=s){for(let x=-s;x<W+s;x+=s){ctx.beginPath();const cx=x+((Math.round(y/s)%2)?s/2:0);ctx.moveTo(cx,y-s/2);ctx.lineTo(cx+s/2,y);ctx.lineTo(cx,y+s/2);ctx.lineTo(cx-s/2,y);ctx.closePath();ctx.stroke();}}
  ctx.restore();
}

// رسم سطر عربي فيه أرقام مراجع (1:52-53) بترتيب صح: الأرقام شمال-لليمين، والكلام يمين-لشمال
function mixedFill(ctx,text,xRight,y){
  const parts=String(text).split(/([0-9٠-٩]+(?:[:：][0-9٠-٩]+)?(?:[-–][0-9٠-٩]+)?)/).filter(x=>x!=='');
  const al=ctx.textAlign;ctx.textAlign='left';let x=xRight;
  for(const part of parts){const isNum=/^[0-9٠-٩]/.test(part);ctx.direction=isNum?'ltr':'rtl';
    const w=ctx.measureText(part).width;x-=w;ctx.fillText(part,x,y)}
  ctx.direction='ltr';ctx.textAlign=al;
}
function sourceBand(ctx,W,H,T,src,pad,u){
  // شريط المصدر: يظهر على الشاشة مع المعلومة نفسها
  const size=Math.round(40*u);ctx.font=`400 ${size}px ${FONT}`;
  const w=W-pad*2-40*u;const lines=wrap(ctx,'المصدر: '+src,w).slice(0,3);
  const lh=size*1.55,bh=lines.length*lh+34*u;const y=H-bh-60*u;
  ctx.fillStyle=T.band;ctx.fillRect(pad*0.5,y,W-pad,bh);
  ctx.fillStyle=T.accent;ctx.fillRect(W-pad*0.5-6*u,y,6*u,bh);
  ctx.fillStyle=T.soft;ctx.textAlign='right';ctx.textBaseline='alphabetic';
  lines.forEach((l,i)=>mixedFill(ctx,l,W-pad-20*u,y+17*u+i*lh+size*1.1));
  return y;
}
function topLabel(ctx,W,pad,T,label,idx,u){
  ctx.textBaseline='alphabetic';
  if(label){ctx.font=`700 ${Math.round(38*u)}px ${FONT}`;ctx.fillStyle=T.accent;ctx.textAlign='right';ctx.fillText(label,W-pad,pad*0.75+30*u)}
  if(idx){ctx.font=`400 ${Math.round(34*u)}px ${FONT}`;ctx.fillStyle=T.dim;ctx.textAlign='left';ctx.direction='ltr';ctx.fillText(idx,pad,pad*0.75+30*u);ctx.direction='rtl'}
}
// ctx: سياق في إحداثيات (W,H) المنطقية. u = مقياس الخط (1 للعمودي 1080 ، 1 للأفقي 1920×1080 كمان).
function draw(ctx,scene,o){
  const {W,H,theme:T,label='',idx='',series='',episode='',progress=1}=o;
  const vertical=H>W;const u=vertical?1:1;
  const pad=vertical?90:140;
  ctx.save();ctx.direction='rtl';
  drawBG(ctx,W,H,T);
  const k=scene.kind;
  const right=W-pad,bw=W-pad*2;
  const hasSrc=!!(scene.source&&String(scene.source).trim());
  const srcSpace=hasSrc?(vertical?260:200):0;
  const top=pad+(vertical?60:30);
  const bottom=H-pad-srcSpace-(T.legacy?30:0);
  const availH=bottom-top;
  const body=(items)=>items;
  if(T.legacy){
    // نفس القالب القديم للشورتين: wrap مع padding 110/90 والمحتوى في النص عموديًا
    const lp=[110,90];
    const cy=(ch)=>Math.max(top,(H-ch)/2);
    ctx.fillStyle=T.fg;
    let items=[];
    const R=W-90,BW=W-180;
    const meas=(txt,size,weight,lh,color,extraTop=0)=>({txt,size,weight,lh,color,extraTop});
    if(k==='name'){items=[meas(scene.title,150,700,1.15,T.accent),meas(scene.sub,52,400,1.6,T.soft,36)]}
    else if(k==='list'){items=[meas(scene.title,80,700,1.28,T.fg)]}
    else{items=[meas(scene.title,104,700,1.28,T.fg),meas(scene.sub,52,400,1.6,T.soft,36)]}
    let hh=0;const ms=items.map(it=>{if(!it.txt)return null;ctx.font=`${it.weight} ${it.size}px ${FONT}`;const ls=wrap(ctx,it.txt,BW);const h=ls.length*it.size*it.lh;hh+=h+it.extraTop;return {it,ls,h}}).filter(Boolean);
    let listH=0,listLines=[];
    if(k==='list'){ctx.font=`400 56px ${FONT}`;(scene.items||[]).forEach(b=>{const ls=wrap(ctx,b,BW-70);listLines.push(ls);listH+=ls.length*56*1.5+40});hh+=60+listH;}
    let noteH=0,noteLs=[];
    if(k==='list'&&scene.note){ctx.font=`400 40px ${FONT}`;noteLs=wrap(ctx,scene.note,BW-34);noteH=70+noteLs.length*40*1.5;hh+=noteH}
    let y=(H-hh)/2;
    ctx.textAlign='right';ctx.textBaseline='alphabetic';
    ms.forEach(m=>{y+=m.it.extraTop;ctx.font=`${m.it.weight} ${m.it.size}px ${FONT}`;ctx.fillStyle=m.it.color;const lh=m.it.size*m.it.lh;m.ls.forEach((l,i)=>ctx.fillText(l,R,y+i*lh+(lh+m.it.size*0.62)/2-lh*0+0));y+=m.h});
    if(k==='list'){
      y+=60;
      listLines.forEach(ls=>{ctx.font=`400 56px ${FONT}`;ctx.fillStyle=T.fg;const lh=84;ls.forEach((l,i)=>ctx.fillText(l,R-70,y+i*lh+(lh+56*0.62)/2));
        ctx.fillStyle=T.accent;ctx.beginPath();ctx.arc(R-16,y+22+16+0,16,0,Math.PI*2);ctx.fill();y+=ls.length*84+40});
      if(noteLs.length){y+=30;ctx.fillStyle=T.accent;ctx.fillRect(R-6,y,6,noteLs.length*60+0);ctx.fillStyle=T.dim;ctx.font=`400 40px ${FONT}`;noteLs.forEach((l,i)=>ctx.fillText(l,R-34,y+i*60+(60+40*0.62)/2))}
    }
    // top
    ctx.textBaseline='alphabetic';
    ctx.font=`700 38px ${FONT}`;ctx.fillStyle=T.accent;ctx.textAlign='right';ctx.fillText(label,W-90,80+38*0.95);
    ctx.font=`400 34px ${FONT}`;ctx.fillStyle=T.dim;ctx.textAlign='left';ctx.direction='ltr';ctx.fillText(idx,90,80+34*0.95);ctx.direction='rtl';
    // bar
    ctx.fillStyle=T.barbg;rr(ctx,90,H-100,W-180,10,6);ctx.fill();ctx.fillStyle=T.accent;rr(ctx,90+(W-180)*(1-progress),H-100,(W-180)*progress,10,6);ctx.fill();
    ctx.restore();return;
  }
  // ---- القوالب الجديدة
  const tfont=FONT;
  ctx.textAlign='right';
  const label2=label||(series?series:'');
  if(k==='title'){
    const cx=W/2;ctx.textAlign='center';
    ctx.fillStyle=T.accent;ctx.fillRect(cx-90,H*0.30,180,5);
    const a=block(ctx,series||scene.title,{size:vertical?150:170,weight:700,lh:1.25,w:bw,x:cx,y:H*0.32,color:T.accent,align:'center',draw:true,maxH:H*0.2,min:80});
    let y=H*0.32+a.h+50;
    if(episode){const b=block(ctx,episode,{size:vertical?56:58,weight:400,lh:1.4,w:bw,x:cx,y,color:T.soft,align:'center',draw:true});y+=b.h+30}
    const c=block(ctx,scene.title&&scene.title!==series?scene.title:'',{size:vertical?96:92,weight:700,lh:1.3,w:bw,x:cx,y,color:T.fg,align:'center',draw:true,maxH:H*0.25,min:48});y+=c.h+30;
    if(scene.sub){const d=block(ctx,scene.sub,{size:vertical?48:46,weight:400,lh:1.5,w:bw,x:cx,y,color:T.soft,align:'center',draw:true});y+=d.h}
    ctx.fillStyle=T.accent;ctx.fillRect(cx-90,Math.max(H*0.72,y+40),180,5);
  }else if(k==='chapter'){
    const cx=W/2;ctx.textAlign='center';
    ctx.font=`400 ${vertical?44:42}px ${FONT}`;ctx.fillStyle=T.accent;ctx.fillText(scene.chapterNo?('الفصل '+scene.chapterNo):'فصل جديد',cx,H*0.38);
    ctx.fillStyle=T.accent;ctx.fillRect(cx-60,H*0.40,120,4);
    const a=block(ctx,scene.title,{size:vertical?118:120,weight:700,lh:1.3,w:bw,x:cx,y:H*0.43,color:T.fg,align:'center',draw:true,maxH:H*0.3,min:56});
    if(scene.sub)block(ctx,scene.sub,{size:50,weight:400,lh:1.5,w:bw,x:cx,y:H*0.43+a.h+36,color:T.soft,align:'center',draw:true});
  }else if(k==='text'||k==='list'||k==='timeline'||k==='quote'){
    let y=top+(vertical?40:10);
    topLabel(ctx,W,pad,T,label2,idx,u);
    if(k!=='quote'&&scene.title){const a=block(ctx,scene.title,{size:vertical?84:80,weight:700,lh:1.3,w:bw,x:right,y,color:T.accent,draw:true,maxH:availH*0.22,min:44});y+=a.h+30;ctx.fillStyle=T.accent;ctx.globalAlpha=.6;ctx.fillRect(right-120,y-10,120,4);ctx.globalAlpha=1;y+=26}
    const remain=bottom-y;
    if(k==='text'){if(!scene.title){const m=block(ctx,scene.text||'',{size:vertical?64:62,weight:400,lh:1.65,w:bw,x:right,y,color:T.fg,draw:false,maxH:remain,min:34,font:SERIF});y+=Math.max(0,(remain-m.h)*0.4)}block(ctx,scene.text||'',{size:vertical?64:62,weight:400,lh:1.65,w:bw,x:right,y,color:T.fg,draw:true,maxH:remain,min:34,font:SERIF})}
    else if(k==='quote'){
      const qh=remain;ctx.fillStyle=T.accent;ctx.globalAlpha=.9;ctx.fillRect(right-8,y,8,Math.min(qh,H*0.55));ctx.globalAlpha=1;
      const a=block(ctx,scene.text||'',{size:vertical?72:70,weight:700,lh:1.75,w:bw-50,x:right-40,y:y+10,color:T.fg,draw:true,maxH:qh-90,min:36,font:SERIF});
      if(scene.narrator)block(ctx,scene.narrator,{size:42,weight:400,lh:1.5,w:bw-50,x:right-40,y:y+a.h+40,color:T.accent,draw:true});
    }else if(k==='list'){
      const its=scene.items||[];let size=vertical?58:56;const avail=remain-(scene.note?110:0);
      for(;;){ctx.font=`400 ${size}px ${FONT}`;let tot=0;its.forEach(b=>{tot+=wrap(ctx,b,bw-70).length*size*1.45+size*0.55});if(tot<=avail||size<=32)break;size-=2}
      its.forEach(b=>{ctx.font=`400 ${size}px ${FONT}`;const ls=wrap(ctx,b,bw-70);ctx.fillStyle=T.accent;ctx.beginPath();ctx.arc(right-14,y+size*0.62,Math.max(9,size*0.2),0,Math.PI*2);ctx.fill();ctx.fillStyle=T.fg;ctx.textAlign='right';ls.forEach((l,i)=>ctx.fillText(l,right-60,y+i*size*1.45+size*1.05));y+=ls.length*size*1.45+size*0.55});
      if(scene.note)block(ctx,scene.note,{size:40,weight:400,lh:1.5,w:bw,x:right,y:y+10,color:T.dim,draw:true});
    }else if(k==='timeline'){
      const its=scene.items||[];let size=vertical?52:50;
      const rows=its.map(s=>{const i=s.indexOf('|');return i<0?['',s]:[s.slice(0,i).trim(),s.slice(i+1).trim()]});
      const dateW=vertical?250:300;
      for(;;){ctx.font=`400 ${size}px ${FONT}`;let tot=0;rows.forEach(r=>{tot+=Math.max(1,wrap(ctx,r[1],bw-dateW-60).length)*size*1.45+size*0.7});if(tot<=remain||size<=30)break;size-=2}
      const lx=right-dateW-24;ctx.fillStyle=T.accent;ctx.globalAlpha=.5;
      let yy=y;const y0=y;
      rows.forEach(r=>{ctx.font=`400 ${size}px ${FONT}`;const ls=wrap(ctx,r[1],bw-dateW-60);const h=Math.max(1,ls.length)*size*1.45;
        ctx.globalAlpha=1;ctx.fillStyle=T.accent;ctx.font=`700 ${size}px ${FONT}`;ctx.textAlign='right';
        const dl=wrap(ctx,r[0],dateW);dl.slice(0,2).forEach((l,i)=>ctx.fillText(l,right,yy+i*size*1.2+size*1.0));
        ctx.beginPath();ctx.arc(lx,yy+size*0.7,10,0,Math.PI*2);ctx.fill();
        ctx.font=`400 ${size}px ${FONT}`;ctx.fillStyle=T.fg;ls.forEach((l,i)=>ctx.fillText(l,lx-40,yy+i*size*1.45+size*1.05));yy+=h+size*0.7});
      ctx.globalAlpha=.5;ctx.fillStyle=T.accent;ctx.fillRect(lx-2,y0+size*0.7,4,Math.max(0,yy-y0-size*1.4-size*0.0));ctx.globalAlpha=1;
    }
  }else if(k==='sources'){
    topLabel(ctx,W,pad,T,label2,idx,u);
    let y=top+30;const a=block(ctx,'المصادر',{size:84,weight:700,lh:1.3,w:bw,x:right,y,color:T.accent,draw:true});y+=a.h+30;
    const its=scene.items||[];let size=vertical?42:40;
    for(;;){ctx.font=`400 ${size}px ${FONT}`;let tot=0;its.forEach(b=>{tot+=wrap(ctx,b,bw-60).length*size*1.5+size*0.4});if(tot<=bottom-y||size<=22)break;size-=2}
    its.forEach((b,i)=>{ctx.font=`400 ${size}px ${FONT}`;const ls=wrap(ctx,b,bw-60);ctx.fillStyle=T.accent;ctx.textAlign='right';ctx.fillText((i+1)+'.',right,y+size*1.05);ctx.fillStyle=T.fg;ls.forEach((l,j)=>mixedFill(ctx,l,right-60,y+j*size*1.5+size*1.05));y+=ls.length*size*1.5+size*0.4});
  }else{ // hook / name / cta بالقالب الجديد
    const cx=W/2;ctx.textAlign='center';
    const a=block(ctx,scene.title||'',{size:k==='name'?170:110,weight:700,lh:1.28,w:bw,x:cx,y:H*0.36,color:k==='name'?T.accent:T.fg,align:'center',draw:true,maxH:H*0.3,min:56});
    if(scene.sub)block(ctx,scene.sub,{size:52,weight:400,lh:1.6,w:bw,x:cx,y:H*0.36+a.h+36,color:T.soft,align:'center',draw:true});
  }
  if(hasSrc&&k!=='sources')sourceBand(ctx,W,H,T,String(scene.source).trim(),pad,u);
  if(!T.legacy&&k!=='title'){ // شريط تقدم رفيع
    ctx.fillStyle=T.barbg;ctx.fillRect(0,H-12,W,12);ctx.fillStyle=T.accent;ctx.fillRect(W-W*progress,H-12,W*progress,12);
  }
  ctx.restore();
}
function rr(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}
// نص التعليق الصوتي الافتراضي للمشهد
function narration(s){
  if(s.narr&&s.narr.trim())return s.narr.trim();
  const p=[];
  if(s.kind==='quote'){if(s.narrator)p.push(s.narrator);p.push(s.text)}
  else{if(s.title&&s.kind!=='sources')p.push(s.title);if(s.sub)p.push(s.sub);if(s.text)p.push(s.text);
    if(s.items)p.push(...s.items.map(x=>String(x).replace('|','، ')));if(s.note)p.push(s.note)}
  return p.filter(Boolean).join('. ').replace(/ﷺ/g,'صلى الله عليه وسلم');
}
window.Slides={THEMES,KINDS,draw,loadFonts,narration,wrap};
})();
