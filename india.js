/* SHC Tools — India exam & photo tools. Client-side except AI background remover (owner HF server). */
(function(){
"use strict";
function $(s,r){return (r||document).querySelector(s);}
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function kb(b){return (b/1024).toFixed(1)+" KB";}
function err(box,msg){box.innerHTML='<p class="error" role="alert">⚠ '+esc(msg)+'</p>';}
async function loadImage(file){
  if(!file) throw new Error("Please choose an image file first.");
  if(file.size===0) throw new Error("That file is empty (0 bytes). Choose a real photo or signature image.");
  if(file.size>25*1024*1024) throw new Error("File is larger than 25 MB. Please choose a smaller image.");
  var url=URL.createObjectURL(file);
  try{
    var img=new Image();
    await new Promise(function(res,rej){img.onload=res;img.onerror=function(){rej(new Error("Could not open \""+file.name+"\" as an image. It may be corrupt, or a format this browser cannot read (such as HEIC on some devices). Convert it to JPG or PNG first using our Image Converter."));};img.src=url;});
    if(!img.naturalWidth||!img.naturalHeight) throw new Error("That image has no readable dimensions.");
    if(img.naturalWidth*img.naturalHeight>80e6) throw new Error("That image is over 80 megapixels. Please resize it smaller first.");
    return img;
  } finally { /* keep url alive while img used; revoke later by caller not needed for session */ }
}
function makeCanvas(w,h){var c=document.createElement("canvas");c.width=w;c.height=h;return c;}
function drawCover(ctx,img,w,h,bg){
  ctx.fillStyle=bg||"#ffffff";ctx.fillRect(0,0,w,h);
  var scale=Math.max(w/img.naturalWidth,h/img.naturalHeight);
  var dw=img.naturalWidth*scale,dh=img.naturalHeight*scale;
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
  ctx.drawImage(img,(w-dw)/2,(h-dh)/2,dw,dh);
}
function drawContain(ctx,img,w,h,bg){
  ctx.fillStyle=bg||"#ffffff";ctx.fillRect(0,0,w,h);
  var scale=Math.min(w/img.naturalWidth,h/img.naturalHeight);
  var dw=img.naturalWidth*scale,dh=img.naturalHeight*scale;
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
  ctx.drawImage(img,(w-dw)/2,(h-dh)/2,dw,dh);
}
function whiten(ctx,w,h,threshold){
  var d=ctx.getImageData(0,0,w,h),p=d.data;
  for(var i=0;i<p.length;i+=4){
    var lum=0.299*p[i]+0.587*p[i+1]+0.114*p[i+2];
    if(lum>=threshold){p[i]=p[i+1]=p[i+2]=255;}
    else{var f=Math.max(0,(threshold-lum)/threshold);var boost=1-f*0.25;p[i]=Math.max(0,Math.min(255,p[i]*boost));p[i+1]=Math.max(0,Math.min(255,p[i+1]*boost));p[i+2]=Math.max(0,Math.min(255,p[i+2]*boost));}
    p[i+3]=255;
  }
  ctx.putImageData(d,0,0);
}
function canvasBlob(c,type,q){return new Promise(function(res){c.toBlob(res,type,q);});}
/* Pad a JPEG with harmless COM segments so it reaches a minimum KB floor (many exam portals reject files that are too small). */
async function padJpeg(blob,minBytes){
  if(blob.size>=minBytes) return blob;
  var buf=new Uint8Array(await blob.arrayBuffer());
  if(buf[0]!==0xFF||buf[1]!==0xD8) return blob;
  var need=minBytes-blob.size, parts=[buf.slice(0,2)], remaining=need;
  while(remaining>0){
    var seg=Math.min(remaining,65533);
    if(seg<4){seg=4;}
    var s=new Uint8Array(seg);s[0]=0xFF;s[1]=0xFE;var len=seg-2;s[2]=(len>>8)&255;s[3]=len&255;
    for(var i=4;i<seg;i++)s[i]=0x20;
    parts.push(s);remaining-=seg;
    if(seg===4&&remaining<0)break;
  }
  parts.push(buf.slice(2));
  return new Blob(parts,{type:"image/jpeg"});
}
async function jpegInRange(canvas,minKB,maxKB){
  var minB=Math.round(minKB*1024),maxB=Math.round(maxKB*1024);
  var lo=0.05,hi=0.98,best=null;
  for(var i=0;i<14;i++){
    var q=(lo+hi)/2,b=await canvasBlob(canvas,"image/jpeg",q);
    if(!b) throw new Error("Your browser could not create a JPG from this image.");
    if(b.size>maxB){hi=q;}else{best=b;lo=q;if(b.size>=minB&&q>0.9)break;}
  }
  if(!best){best=await canvasBlob(canvas,"image/jpeg",0.03);}
  var padded=await padJpeg(best,minB);
  return {blob:padded,over:padded.size>maxB,under:padded.size<minB};
}
function downloadLink(blob,name,label){
  var a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.className="button";a.textContent=label||("Download "+name);
  return a;
}
function showResult(box,blob,name,w,h,note,checker){
  box.innerHTML="";
  var img=document.createElement("img");img.src=URL.createObjectURL(blob);img.alt="Preview of "+name;
  img.style.maxWidth="260px";img.style.width="100%";img.style.border="1px solid var(--border,#ccc)";img.style.borderRadius="8px";if(checker){img.className="checker-img";}else{img.style.background="#fff";}
  var p=document.createElement("p");
  p.innerHTML="<strong>"+esc(name)+"</strong><br>"+w+" × "+h+" px · "+kb(blob.size)+(note?"<br>"+esc(note):"");
  box.appendChild(img);box.appendChild(p);box.appendChild(downloadLink(blob,name));
}

/* ---------- Photo / signature resizer (SSC, UPSC, generic presets) ---------- */
var PRESETS={
  ssc:{photo:{w:413,h:531,min:20,max:50,label:"Photo 413×531 px · 20–50 KB (where upload applies)"},sign:{w:709,h:236,min:10,max:20,label:"Signature 709×236 px · 10–20 KB"}},
  upsc:{photo:{w:413,h:531,min:20,max:200,label:"Photo JPG · 20–200 KB (passport shape)"},sign:{w:500,h:500,min:20,max:100,label:"Triple signature 500×500 px · 20–100 KB"}},
  ibps:{photo:{w:200,h:230,min:20,max:50,label:"Photo 200×230 px · 20–50 KB"},sign:{w:140,h:60,min:10,max:20,label:"Signature 140×60 px · 10–20 KB"}},
  rrb:{photo:{w:413,h:531,min:20,max:50,label:"Photo (live in form; file for records) 413×531 · 20–50 KB"},sign:{w:413,h:236,min:30,max:49,label:"Signature 413×236 px · 30–49 KB"}},
  neet:{photo:{w:413,h:531,min:10,max:200,label:"Photo JPG · 10–200 KB"},sign:{w:413,h:138,min:10,max:100,label:"Signature JPG · 10–100 KB"}},
  pan:{photo:{w:197,h:276,min:1,max:20,label:"Photo 197×276 px · max 20 KB"},sign:{w:354,h:157,min:1,max:10,label:"Signature 354×157 px · max 10 KB"}},
  custom:{photo:{w:413,h:531,min:20,max:50,label:"Custom photo"},sign:{w:709,h:236,min:10,max:20,label:"Custom signature"}}
};
function initResizer(root){
  var presetSel=$(".in-preset",root),kindSel=$(".in-kind",root),fileIn=$(".in-file",root),run=$(".in-run",root),box=$(".result-body",root),spec=$(".in-spec",root);
  var wIn=$(".in-w",root),hIn=$(".in-h",root),minIn=$(".in-min",root),maxIn=$(".in-max",root),whiteIn=$(".in-white",root);
  function current(){
    var p=PRESETS[presetSel.value]||PRESETS.custom;var s=p[kindSel.value];
    if(presetSel.value==="custom"&&wIn){return{w:+wIn.value,h:+hIn.value,min:+minIn.value,max:+maxIn.value,label:"Custom "+wIn.value+"×"+hIn.value+" px · "+minIn.value+"–"+maxIn.value+" KB"};}
    return s;
  }
  function sync(){
    var s=current();if(spec)spec.textContent=s.label+" · JPG output";
    if(wIn&&presetSel.value!=="custom"){wIn.value=s.w;hIn.value=s.h;minIn.value=s.min;maxIn.value=s.max;}
  }
  if(presetSel)presetSel.addEventListener("change",sync);
  if(kindSel)kindSel.addEventListener("change",sync);
  sync();
  run.addEventListener("click",async function(){
    try{
      box.innerHTML="<p>Working…</p>";
      var s=current();
      if(!(s.w>=20&&s.w<=4000&&s.h>=20&&s.h<=4000))throw new Error("Width and height must be between 20 and 4000 pixels.");
      if(!(s.min>=1&&s.max>=s.min&&s.max<=2000))throw new Error("Check the KB range: minimum must be at least 1 and maximum must be equal or larger.");
      var img=await loadImage(fileIn.files[0]);
      var c=makeCanvas(s.w,s.h),ctx=c.getContext("2d");
      if(kindSel.value==="sign")drawContain(ctx,img,s.w,s.h,"#ffffff");else drawCover(ctx,img,s.w,s.h,"#ffffff");
      if(whiteIn&&whiteIn.checked)whiten(ctx,s.w,s.h,205);
      var out=await jpegInRange(c,s.min,s.max);
      var name=(presetSel.value==="upsc"?(kindSel.value==="photo"?"photo.jpg":"signature.jpg"):(kindSel.value==="photo"?"photo.jpg":"signature.jpg"));
      var note=out.over?"⚠ Still above "+s.max+" KB at lowest quality — crop tighter or use a simpler background, then try again.":("Within "+s.min+"–"+s.max+" KB ✓ Always confirm the size in your official notice before uploading.");
      showResult(box,out.blob,name,s.w,s.h,note);
    }catch(e){err(box,e.message);}
  });
}

/* ---------- Signature resizer ---------- */
function initSignature(root){
  var fileIn=$(".in-file",root),run=$(".in-run",root),box=$(".result-body",root);
  run.addEventListener("click",async function(){
    try{
      box.innerHTML="<p>Working…</p>";
      var w=+$(".in-w",root).value,h=+$(".in-h",root).value,min=+$(".in-min",root).value,max=+$(".in-max",root).value,thr=+$(".in-thr",root).value;
      if(!(w>=20&&w<=4000&&h>=20&&h<=4000))throw new Error("Width and height must be between 20 and 4000 pixels.");
      if(!(min>=1&&max>=min))throw new Error("Check the KB range values.");
      if(!(thr>=120&&thr<=250))throw new Error("Whitening strength must be between 120 and 250.");
      var img=await loadImage(fileIn.files[0]);
      var c=makeCanvas(w,h),ctx=c.getContext("2d");
      drawContain(ctx,img,w,h,"#ffffff");whiten(ctx,w,h,thr);
      var out=await jpegInRange(c,min,max);
      showResult(box,out.blob,"signature.jpg",w,h,out.over?"⚠ Above "+max+" KB even at lowest quality.":"Within "+min+"–"+max+" KB ✓");
    }catch(e){err(box,e.message);}
  });
}

/* ---------- BMI ---------- */
function bmiValue(weightKg,heightCm){
  if(!(weightKg>0&&weightKg<1000))throw new Error("Enter a weight between 1 and 999 kg.");
  if(!(heightCm>=50&&heightCm<=280))throw new Error("Enter a height between 50 and 280 cm.");
  var m=heightCm/100;return weightKg/(m*m);
}
function initBmi(root){
  var run=$(".in-run",root),box=$(".result-body",root);
  run.addEventListener("click",function(){
    try{
      var unit=$(".in-unit",root).value,w,h;
      if(unit==="metric"){w=+$(".in-weight",root).value;h=+$(".in-height",root).value;}
      else{var lb=+$(".in-weight",root).value,ft=+$(".in-ft",root).value,inch=+$(".in-in",root).value;
        if(!(lb>0)||!(ft>=0)||!(inch>=0&&inch<12))throw new Error("Enter weight in lb and height in feet/inches (inches below 12).");
        w=lb*0.45359237;h=(ft*12+inch)*2.54;}
      var bmi=bmiValue(w,h);
      function cat(b,asia){
        if(asia){return b<18.5?"Underweight":b<23?"Normal (healthy for Asian/Indian cut-offs)":b<27.5?"Overweight (Asian/Indian cut-off)":"Obese (Asian/Indian cut-off)";}
        return b<18.5?"Underweight":b<25?"Normal weight":b<30?"Overweight":"Obese";
      }
      var m=h/100,lo=(18.5*m*m).toFixed(1),hi=(24.9*m*m).toFixed(1),hiA=(22.9*m*m).toFixed(1);
      box.innerHTML="<p style='font-size:2rem;margin:.2em 0'><strong>"+bmi.toFixed(1)+"</strong></p>"+
        "<p>WHO category: <strong>"+cat(bmi,false)+"</strong><br>Asia-Pacific / Indian cut-offs: <strong>"+cat(bmi,true)+"</strong></p>"+
        "<p>Healthy weight range for your height: <strong>"+lo+"–"+hi+" kg</strong> (WHO) · up to <strong>"+hiA+" kg</strong> by Asian cut-offs.</p>"+
        "<p class='muted'>BMI is a screening number, not a diagnosis. Muscle, age and body shape matter — talk to a doctor for personal advice.</p>";
    }catch(e){err(box,e.message);}
  });
}

/* ---------- Image enhancer ---------- */
function initEnhancer(root){
  var fileIn=$(".in-file",root),run=$(".in-run",root),box=$(".result-body",root);
  run.addEventListener("click",async function(){
    try{
      box.innerHTML="<p>Working…</p>";
      var bright=+$(".in-bright",root).value,contrast=+$(".in-contrast",root).value,sat=+$(".in-sat",root).value,sharp=+$(".in-sharp",root).value,scale=+$(".in-scale",root).value;
      var img=await loadImage(fileIn.files[0]);
      var w=Math.round(img.naturalWidth*scale),h=Math.round(img.naturalHeight*scale);
      if(w*h>60e6)throw new Error("Output would be over 60 megapixels. Choose 1× size or a smaller image.");
      var c=makeCanvas(w,h),ctx=c.getContext("2d");
      ctx.filter="brightness("+bright+"%) contrast("+contrast+"%) saturate("+sat+"%)";
      ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
      ctx.drawImage(img,0,0,w,h);ctx.filter="none";
      if(sharp>0){
        var src=ctx.getImageData(0,0,w,h),out=ctx.createImageData(w,h),sp=src.data,op=out.data,k=sharp/100;
        for(var y=0;y<h;y++)for(var x=0;x<w;x++){
          var i=(y*w+x)*4;
          for(var ch=0;ch<3;ch++){
            var center=sp[i+ch];
            var up=sp[Math.max(0,y-1)*w*4+x*4+ch],down=sp[Math.min(h-1,y+1)*w*4+x*4+ch],left=sp[y*w*4+Math.max(0,x-1)*4+ch],right=sp[y*w*4+Math.min(w-1,x+1)*4+ch];
            op[i+ch]=Math.max(0,Math.min(255,center+k*(4*center-up-down-left-right)));
          }
          op[i+3]=255;
        }
        ctx.putImageData(out,0,0);
      }
      var blob=await canvasBlob(c,"image/jpeg",0.92);
      if(!blob)throw new Error("Your browser could not create the enhanced JPG.");
      showResult(box,blob,"enhanced.jpg",w,h,"Before: "+img.naturalWidth+"×"+img.naturalHeight+" px · "+kb(fileIn.files[0].size));
    }catch(e){err(box,e.message);}
  });
}

/* ---------- Background remover: owner's Hugging Face Space + plain fallback ---------- */
/* Alpha-matting refinement of the AI cut-out: the model often leaves a 1px
   background fringe/halo around hair. Erode the alpha edge slightly, feather
   it, apply a soft alpha curve, and decontaminate edge colours against the
   background colour sampled from the original photo. Pure pixel math so it
   can be unit-tested in Node. rgba = cut-out pixels, orig = original photo
   pixels (same size, may be null), strength = light|standard|strong. */
function refineCutout(rgba,w,h,orig,strength){
  var P={light:{erode:0,curve:0.08,decon:0.7},standard:{erode:1,curve:0.10,decon:0.85},strong:{erode:1,curve:0.18,decon:1}}[strength]||{erode:1,curve:0.10,decon:0.85};
  var n=w*h,a0=new Float32Array(n),i,x,y;
  for(i=0;i<n;i++)a0[i]=rgba[i*4+3]/255;
  /* estimate background colour from original pixels the model called transparent */
  var bg=null;
  if(orig){
    var sr=0,sg=0,sb=0,cnt=0;
    for(i=0;i<n;i++){if(a0[i]<0.05){sr+=orig[i*4];sg+=orig[i*4+1];sb+=orig[i*4+2];cnt++;}}
    if(cnt>20)bg=[sr/cnt,sg/cnt,sb/cnt];
  }
  /* erode: alpha becomes the min of its neighbourhood (kills the fringe ring) */
  var ae=a0;
  if(P.erode>0){
    ae=new Float32Array(n);
    for(y=0;y<h;y++)for(x=0;x<w;x++){
      var m=1;
      for(var dy=-P.erode;dy<=P.erode;dy++)for(var dx=-P.erode;dx<=P.erode;dx++){
        var xx=Math.min(w-1,Math.max(0,x+dx)),yy=Math.min(h-1,Math.max(0,y+dy));
        var v=a0[yy*w+xx];if(v<m)m=v;
      }
      ae[y*w+x]=m;
    }
    /* keep strong interior alpha (solid hair strands) from being eaten:
       blend eroded edge with original where original was nearly opaque */
    for(i=0;i<n;i++){if(a0[i]>0.92)ae[i]=Math.max(ae[i],a0[i]-0.25);}
  }
  /* feather: 3x3 box blur mixed back 50% so the edge is not crunchy */
  var af=new Float32Array(n);
  for(y=0;y<h;y++)for(x=0;x<w;x++){
    var sum=0,c=0;
    for(var dy2=-1;dy2<=1;dy2++)for(var dx2=-1;dx2<=1;dx2++){
      var xx2=x+dx2,yy2=y+dy2;
      if(xx2<0||yy2<0||xx2>=w||yy2>=h)continue;
      sum+=ae[yy2*w+xx2];c++;
    }
    af[y*w+x]=ae[y*w+x]*0.5+(sum/c)*0.5;
  }
  for(i=0;i<n;i++){
    var a=af[i];
    /* soft curve: push faint fringe to 0, near-solid to 1 */
    a=(a-P.curve)/(1-2*P.curve);a=a<0?0:(a>1?1:a);a=a*a*(3-2*a);
    var j=i*4;
    if(a<=0.003){rgba[j+3]=0;continue;}
    if(bg&&a<0.98){
      /* unmultiply: observed = fg*a + bg*(1-a)  =>  fg = (obs-bg*(1-a))/a */
      for(var ch=0;ch<3;ch++){
        var fg=(rgba[j+ch]-bg[ch]*(1-a))/Math.max(a,0.08);
        fg=fg<0?0:(fg>255?255:fg);
        rgba[j+ch]=Math.round(rgba[j+ch]*(1-P.decon)+fg*P.decon);
      }
    }
    rgba[j+3]=Math.round(a*255);
  }
  return rgba;
}
async function refineBgBlob(blob,file,strength){
  var img=await loadImage(new File([blob],"out.png",{type:blob.type||"image/png"}));
  var w=img.naturalWidth,h=img.naturalHeight;
  var c=makeCanvas(w,h),ctx=c.getContext("2d",{willReadFrequently:true});
  ctx.drawImage(img,0,0);
  var data=ctx.getImageData(0,0,w,h);
  var orig=null;
  try{
    var oimg=await loadImage(file);
    var oc=makeCanvas(w,h),octx=oc.getContext("2d",{willReadFrequently:true});
    octx.drawImage(oimg,0,0,w,h);
    orig=octx.getImageData(0,0,w,h).data;
  }catch(e){orig=null;}
  refineCutout(data.data,w,h,orig,strength);
  ctx.putImageData(data,0,0);
  var out=await canvasBlob(c,"image/png");
  return {blob:out||blob,w:w,h:h};
}
var HF_BG_URL="https://vishal62023-bg-remove.hf.space/remove-bg";
function initBg(root){
  var fileIn=$(".in-file",root),run=$(".in-run",root),box=$(".result-body",root);
  run.addEventListener("click",async function(){
    var file=fileIn.files[0];
    try{
      if(!file)throw new Error("Please choose an image first.");
      if(file.size===0)throw new Error("That file is empty (0 bytes).");
      if(file.size>25*1024*1024)throw new Error("File is larger than 25 MB. Please choose a smaller image.");
      box.innerHTML="<p>AI server par bhej rahe hain… pehli baar server jaagne me 1–2 minute lag sakta hai, page band mat karo.</p>";
      var fd=new FormData();fd.append("file",file);
      var ctrl=new AbortController();var timer=setTimeout(function(){ctrl.abort();},240000);
      var resp;
      try{resp=await fetch(HF_BG_URL,{method:"POST",body:fd,signal:ctrl.signal});}
      finally{clearTimeout(timer);}
      if(!resp.ok)throw new Error("AI server error ("+resp.status+"). Server busy/so raha ho sakta hai — 1 minute baad phir try karo.");
      var blob=await resp.blob();
      if(!blob.size||blob.type.indexOf("image")!==0)throw new Error("AI server ne image nahi bheji. Phir try karo.");
      box.innerHTML="<p>Background hat gaya — ab hair/edge cleanup ho raha hai…</p>";
      var strength=($(".in-edge",root)||{}).value||"standard";
      var refined;
      try{refined=await refineBgBlob(blob,file,strength);}
      catch(e){var img=await loadImage(new File([blob],"out.png",{type:blob.type}));refined={blob:blob,w:img.naturalWidth,h:img.naturalHeight};}
      showResult(box,refined.blob,"background-removed.png",refined.w,refined.h,"AI background removed ✓ Transparent PNG, edge cleanup: "+strength+". Note: is tool me image processing ke liye Hugging Face server par jaati hai.",true);
    }catch(e){
      if(e.name==="AbortError")err(box,"AI server ne 4 minute me jawab nahi diya (server so raha hoga). Ek baar phir try karo — dusri baar fast hota hai.");
      else err(box,e.message);
    }
  });
}

/* ---------- Resume builder ---------- */
function initResume(root){
  var fields=["name","title","email","phone","city","summary","skills","experience","education","projects"];
  var saved={};try{saved=JSON.parse(localStorage.getItem("shc-resume")||"{}");}catch(e){}
  fields.forEach(function(f){var el=$(".r-"+f,root);if(el&&saved[f])el.value=saved[f];});
  function lines(t){return String(t||"").split(/\n+/).map(function(s){return s.trim();}).filter(Boolean);}
  function render(){
    var v={};fields.forEach(function(f){var el=$(".r-"+f,root);v[f]=el?el.value.trim():"";});
    try{localStorage.setItem("shc-resume",JSON.stringify(v));}catch(e){}
    var tpl=$(".r-template",root)?$(".r-template",root).value:"classic";
    function section(title,items){
      if(!items.length)return "";
      return "<h3>"+title+"</h3>"+items.map(function(x){
        var parts=x.split("|").map(function(s){return s.trim();});
        if(parts.length>1)return "<p><strong>"+esc(parts[0])+"</strong>"+(parts[1]?" — "+esc(parts[1]):"")+(parts[2]?"<br>"+esc(parts.slice(2).join(" | ")):"")+"</p>";
        return "<p>"+esc(x)+"</p>";
      }).join("");
    }
    var contact=[v.email,v.phone,v.city].filter(Boolean).map(esc).join(" · ");
    var skills=v.skills?v.skills.split(/[,\n]/).map(function(s){return s.trim();}).filter(Boolean):[];
    var html="<div class='resume-sheet resume-"+esc(tpl)+"'>"+
      "<h2>"+esc(v.name||"Your Name")+"</h2>"+
      (v.title?"<p class='resume-title'>"+esc(v.title)+"</p>":"")+
      (contact?"<p class='resume-contact'>"+contact+"</p>":"")+
      (v.summary?"<h3>Summary</h3><p>"+esc(v.summary)+"</p>":"")+
      (skills.length?"<h3>Skills</h3><p>"+skills.map(esc).join(" · ")+"</p>":"")+
      section("Experience",lines(v.experience))+
      section("Education",lines(v.education))+
      section("Projects",lines(v.projects))+
      "</div>";
    $(".result-body",root).innerHTML=html;
  }
  fields.forEach(function(f){var el=$(".r-"+f,root);if(el)el.addEventListener("input",render);});
  var tpl=$(".r-template",root);if(tpl)tpl.addEventListener("change",render);
  var printBtn=$(".in-run",root);
  if(printBtn)printBtn.addEventListener("click",function(){
    render();
    var sheet=$(".resume-sheet",root);
    if(!sheet||!$(".r-name",root).value.trim()){err($(".result-body",root),"Add at least your name before printing.");return;}
    var w=window.open("","_blank");
    if(!w){window.print();return;}
    w.document.write("<!DOCTYPE html><html><head><title>Resume</title><style>body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:40px;line-height:1.45}h2{margin:0;font-size:26px}h3{border-bottom:2px solid #0b6e7a;padding-bottom:3px;margin:18px 0 8px;font-size:15px;text-transform:uppercase;letter-spacing:.5px}p{margin:4px 0}.resume-title{font-size:16px;color:#0b6e7a;font-weight:bold}.resume-contact{color:#444}.resume-modern h2{color:#0b3b5e}.resume-modern h3{border-color:#e8a13a}@media print{body{margin:18mm}}</style></head><body>"+sheet.outerHTML+"<script>window.onload=function(){window.print();}<\/script></body></html>");
    w.document.close();
  });
  render();
}

if(typeof document!=="undefined")document.addEventListener("DOMContentLoaded",function(){
  document.querySelectorAll("[data-india-tool]").forEach(function(root){
    var t=root.getAttribute("data-india-tool");
    if(t==="resizer")initResizer(root);
    else if(t==="signature")initSignature(root);
    else if(t==="bmi")initBmi(root);
    else if(t==="enhancer")initEnhancer(root);
    else if(t==="bg")initBg(root);
    else if(t==="resume")initResume(root);
  });
});
/* Exported for Node tests */
if(typeof module!=="undefined"&&module.exports){module.exports={bmiValue:bmiValue,PRESETS:PRESETS,refineCutout:refineCutout};}
})();
