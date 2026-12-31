/* SHC Tools PDF & image tools. 100% client-side: files never leave the browser.
   Uses vendored pdf-lib (MIT), pdf.js (Apache-2.0) in /vendor/. */
(function(){
"use strict";
var MAX_PDF=50*1024*1024, MAX_IMG=25*1024*1024, MAX_PAGES=300, MAX_FILES=50;
function $(s,r){return (r||document).querySelector(s);}
function fmtSize(b){if(!isFinite(b)||b<0)return"—";if(b<1024)return b+" B";if(b<1048576)return (b/1024).toFixed(1)+" KB";return (b/1048576).toFixed(2)+" MB";}
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function baseName(n){return (n||"file").replace(/\.[^.]+$/,"").replace(/[^\w\- ]+/g,"").trim()||"file";}
function download(blob,name){var a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},4000);}
function err(root,msg){var b=$(".result-body",root);if(b)b.innerHTML='<p role="alert" style="color:#b91c1c;font-weight:650">⚠ '+esc(msg)+"</p>";}
function ok(root,html){var b=$(".result-body",root);if(b)b.innerHTML=html;}
function busy(root,msg){ok(root,"<p>"+esc(msg)+"</p>");}
async function readBytes(file){return new Uint8Array(await file.arrayBuffer());}
async function checkPdf(file){
  if(!file)throw new Error("Please choose a PDF file first.");
  if(file.size===0)throw new Error('"'+file.name+'" is empty (0 bytes). Choose a valid PDF.');
  if(file.size>MAX_PDF)throw new Error('"'+file.name+'" is '+fmtSize(file.size)+". The limit here is 50 MB per PDF so your browser does not freeze.");
  var bytes=await readBytes(file);
  var head=String.fromCharCode.apply(null,bytes.slice(0,5));
  if(head!=="%PDF-")throw new Error('"'+file.name+'" is not a real PDF file (its contents do not start with %PDF). Renaming another file to .pdf does not make it a PDF.');
  return bytes;
}
async function loadPdf(file){
  var bytes=await checkPdf(file),doc;
  try{doc=await PDFLib.PDFDocument.load(bytes,{ignoreEncryption:false});}
  catch(e){
    if(/encrypt/i.test(e.message||""))throw new Error('"'+file.name+'" is password-protected. This tool cannot open encrypted PDFs — remove the password in your PDF reader first, then try again.');
    throw new Error('"'+file.name+'" could not be read. It may be corrupt or incomplete. Try opening it in a PDF reader to check it.');
  }
  if(doc.isEncrypted)throw new Error('"'+file.name+'" is password-protected. Remove the password in your PDF reader first, then try again.');
  var n=doc.getPageCount();
  if(n===0)throw new Error('"'+file.name+'" has no pages.');
  if(n>MAX_PAGES)throw new Error('"'+file.name+'" has '+n+" pages. The limit here is "+MAX_PAGES+" pages per file.");
  return {doc:doc,bytes:bytes,pages:n};
}
function parseRanges(text,total,label){
  text=(text||"").trim();
  if(!text)throw new Error("Enter which pages to "+(label||"use")+", for example 1-3, 5, 8-10.");
  var out=[],seen={};
  text.split(",").forEach(function(part){
    part=part.trim();if(!part)throw new Error('Page list has an empty part. Use a format like 1-3, 5, 8-10.');
    var m=part.match(/^(\d+)\s*(?:-\s*(\d+))?$/);
    if(!m)throw new Error('"'+part+'" is not a valid page or range. Use numbers like 3 or 2-5.');
    var a=parseInt(m[1],10),b=m[2]?parseInt(m[2],10):a;
    if(a<1||b<1)throw new Error("Page numbers start at 1, not 0.");
    if(a>b)throw new Error("Range "+a+"-"+b+" goes backwards. Write it as "+b+"-"+a+".");
    if(b>total)throw new Error("This PDF has only "+total+" page"+(total===1?"":"s")+", so page "+b+" does not exist.");
    for(var i=a;i<=b;i++){if(!seen[i]){seen[i]=1;out.push(i);}}
  });
  if(!out.length)throw new Error("No pages selected.");
  return out;
}
function checkImageFile(file){
  if(!file)throw new Error("Please choose an image first.");
  if(file.size===0)throw new Error('"'+file.name+'" is empty (0 bytes).');
  if(file.size>MAX_IMG)throw new Error('"'+file.name+'" is '+fmtSize(file.size)+". The limit here is 25 MB per image.");
  if(file.type&&file.type.indexOf("image/")!==0)throw new Error('"'+file.name+'" is not an image file.');
}
function loadImage(file){
  checkImageFile(file);
  return new Promise(function(resolve,reject){
    var url=URL.createObjectURL(file),img=new Image();
    img.onload=function(){URL.revokeObjectURL(url);
      if(!img.naturalWidth||!img.naturalHeight){reject(new Error('"'+file.name+'" has no readable picture data.'));return;}
      resolve(img);};
    img.onerror=function(){URL.revokeObjectURL(url);reject(new Error('"'+file.name+'" could not be opened as an image. It may be corrupt, or a format browsers cannot read (such as HEIC on some devices). Convert it to JPG or PNG first.'));};
    img.src=url;
  });
}
function canvasBlob(canvas,type,quality){
  return new Promise(function(resolve,reject){
    canvas.toBlob(function(b){b?resolve(b):reject(new Error("Your browser could not create the output image. Try a smaller size."));},type,quality);
  });
}
function drawToCanvas(img,w,h,bg){
  var c=document.createElement("canvas");c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));
  var x=c.getContext("2d");if(bg){x.fillStyle=bg;x.fillRect(0,0,c.width,c.height);}
  x.drawImage(img,0,0,c.width,c.height);return c;
}
async function renderPdfPages(bytes,scale,onPage){
  if(typeof pdfjsLib==="undefined")throw new Error("The PDF renderer did not load. Refresh the page and try again.");
  pdfjsLib.GlobalWorkerOptions.workerSrc="/vendor/pdf.worker.min.js";
  var task=pdfjsLib.getDocument({data:bytes.slice()}),pdf;
  try{pdf=await task.promise;}
  catch(e){
    if(e&&e.name==="PasswordException")throw new Error("This PDF is password-protected. Remove the password in your PDF reader first, then try again.");
    throw new Error("This PDF could not be rendered. It may be corrupt or incomplete.");
  }
  if(pdf.numPages>MAX_PAGES)throw new Error("This PDF has "+pdf.numPages+" pages. The limit here is "+MAX_PAGES+" pages.");
  var out=[];
  for(var i=1;i<=pdf.numPages;i++){
    var page=await pdf.getPage(i),vp=page.getViewport({scale:scale});
    if(vp.width>8000||vp.height>8000)throw new Error("Page "+i+" is extremely large. Choose a lower quality/scale.");
    var c=document.createElement("canvas");c.width=Math.round(vp.width);c.height=Math.round(vp.height);
    var x=c.getContext("2d");x.fillStyle="#ffffff";x.fillRect(0,0,c.width,c.height);
    await page.render({canvasContext:x,viewport:vp}).promise;
    out.push(c);if(onPage)onPage(i,pdf.numPages);
  }
  return out;
}

/* Minimal ZIP writer (store method): reliable everywhere, no dependency. */
var CRC_TABLE=null;
function crc32(bytes){
  if(!CRC_TABLE){CRC_TABLE=[];for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;CRC_TABLE[n]=c>>>0;}}
  var crc=0xFFFFFFFF;
  for(var i=0;i<bytes.length;i++)crc=CRC_TABLE[(crc^bytes[i])&0xFF]^(crc>>>8);
  return (crc^0xFFFFFFFF)>>>0;
}
function makeZip(files){
  var enc=new TextEncoder(),chunks=[],central=[],offset=0;
  function u16(v){return new Uint8Array([v&255,(v>>8)&255]);}
  function u32(v){return new Uint8Array([v&255,(v>>8)&255,(v>>16)&255,(v>>24)&255]);}
  files.forEach(function(f){
    var name=enc.encode(f.name),crc=crc32(f.data),size=f.data.length;
    var local=[u32(0x04034b50),u16(20),u16(0x0800),u16(0),u16(0),u16(0x21),u32(crc),u32(size),u32(size),u16(name.length),u16(0),name];
    local.forEach(function(c){chunks.push(c);});
    chunks.push(f.data);
    central.push([u32(0x02014b50),u16(20),u16(20),u16(0x0800),u16(0),u16(0),u16(0x21),u32(crc),u32(size),u32(size),
      u16(name.length),u16(0),u16(0),u16(0),u16(0),u32(0),u32(offset),name]);
    offset+=local.reduce(function(a,c){return a+c.length;},0)+size;
  });
  var centralSize=0;
  central.forEach(function(parts){parts.forEach(function(c){chunks.push(c);centralSize+=c.length;});});
  [u32(0x06054b50),u16(0),u16(0),u16(files.length),u16(files.length),u32(centralSize),u32(offset),u16(0)]
    .forEach(function(c){chunks.push(c);});
  return new Blob(chunks,{type:"application/zip"});
}
/* ---------- file list UI (merge / jpg-to-pdf) ---------- */
function setupList(root,accept){
  var input=$(".pt-files",root),list=$(".pt-list",root),files=[];
  function render(){
    if(!list)return;
    list.innerHTML=files.map(function(f,i){
      return '<li>'+esc(f.name)+' <span class="muted">('+fmtSize(f.size)+')</span> '+
      '<button type="button" class="pt-up" data-i="'+i+'" aria-label="Move up">↑</button>'+
      '<button type="button" class="pt-down" data-i="'+i+'" aria-label="Move down">↓</button>'+
      '<button type="button" class="pt-del" data-i="'+i+'" aria-label="Remove">✕</button></li>';
    }).join("");
    list.querySelectorAll(".pt-up").forEach(function(b){b.onclick=function(){var i=+b.dataset.i;if(i>0){var t=files[i-1];files[i-1]=files[i];files[i]=t;render();}};});
    list.querySelectorAll(".pt-down").forEach(function(b){b.onclick=function(){var i=+b.dataset.i;if(i<files.length-1){var t=files[i+1];files[i+1]=files[i];files[i]=t;render();}};});
    list.querySelectorAll(".pt-del").forEach(function(b){b.onclick=function(){files.splice(+b.dataset.i,1);render();};});
  }
  input.addEventListener("change",function(){
    var added=Array.prototype.slice.call(input.files||[]);
    if(files.length+added.length>MAX_FILES){err(root,"Too many files. The limit is "+MAX_FILES+" files at once.");input.value="";return;}
    files=files.concat(added);input.value="";render();
    if(files.length)ok(root,"<p>"+files.length+" file"+(files.length===1?"":"s")+" ready. Use ↑ ↓ to set the order, then run the tool.</p>");
  });
  return {get:function(){return files;}};
}
function singleFile(root){var i=$(".pt-files",root);return i&&i.files&&i.files[0];}
function val(root,id){var e=$(id,root);return e?e.value:"";}
function numVal(root,id,label,min,max){
  var v=parseFloat(val(root,id));
  if(!isFinite(v))throw new Error(label+" must be a number.");
  if(v<min||v>max)throw new Error(label+" must be between "+min+" and "+max+".");
  return v;
}
/* ---------- tools ---------- */
var tools={
"merge-pdf":async function(root,state){
  var files=state.get();
  if(files.length<2)throw new Error("Add at least 2 PDF files to merge. One file alone has nothing to merge with.");
  busy(root,"Merging "+files.length+" PDFs…");
  var out=await PDFLib.PDFDocument.create(),total=0;
  for(var i=0;i<files.length;i++){
    var loaded=await loadPdf(files[i]);
    var pages=await out.copyPages(loaded.doc,loaded.doc.getPageIndices());
    pages.forEach(function(p){out.addPage(p);});total+=loaded.pages;
    if(total>1000)throw new Error("The merged file would exceed 1,000 pages. Merge in smaller batches.");
  }
  var bytes=await out.save();
  download(new Blob([bytes],{type:"application/pdf"}),"merged.pdf");
  ok(root,"<p><strong>Done.</strong> "+files.length+" PDFs merged into one file with "+total+" pages ("+fmtSize(bytes.length)+"). Your download has started.</p>");
},
"split-pdf":async function(root){
  var f=singleFile(root),loaded=await loadPdf(f);
  var mode=val(root,"#pt-mode");
  if(mode==="each"){
    if(loaded.pages===1)throw new Error("This PDF has only 1 page, so there is nothing to split. It is already a single page.");
    busy(root,"Splitting into "+loaded.pages+" files…");
    var zipFiles=[];
    for(var i=0;i<loaded.pages;i++){
      var d=await PDFLib.PDFDocument.create();
      var p=await d.copyPages(loaded.doc,[i]);d.addPage(p[0]);
      zipFiles.push({name:baseName(f.name)+"-page-"+(i+1)+".pdf",data:await d.save()});
    }
    download(makeZip(zipFiles),baseName(f.name)+"-split.zip");
    ok(root,"<p><strong>Done.</strong> "+loaded.pages+" single-page PDFs are in the downloaded ZIP file.</p>");
  }else{
    var ranges=val(root,"#pt-ranges").split(";").map(function(s){return s.trim();}).filter(Boolean);
    if(!ranges.length)throw new Error("Enter ranges separated by semicolons, for example 1-3; 4-6; 7");
    busy(root,"Splitting…");
    if(ranges.length===1){
      var pages=parseRanges(ranges[0],loaded.pages,"extract");
      var d1=await PDFLib.PDFDocument.create();
      (await d1.copyPages(loaded.doc,pages.map(function(n){return n-1;}))).forEach(function(p){d1.addPage(p);});
      var b1=await d1.save();
      download(new Blob([b1],{type:"application/pdf"}),baseName(f.name)+"-pages.pdf");
      ok(root,"<p><strong>Done.</strong> Extracted "+pages.length+" page"+(pages.length===1?"":"s")+" ("+fmtSize(b1.length)+").</p>");
    }else{
      var zipFiles2=[];
      for(var r=0;r<ranges.length;r++){
        var pg=parseRanges(ranges[r],loaded.pages,"extract");
        var d2=await PDFLib.PDFDocument.create();
        (await d2.copyPages(loaded.doc,pg.map(function(n){return n-1;}))).forEach(function(p){d2.addPage(p);});
        zipFiles2.push({name:baseName(f.name)+"-part-"+(r+1)+".pdf",data:await d2.save()});
      }
      download(makeZip(zipFiles2),baseName(f.name)+"-split.zip");
      ok(root,"<p><strong>Done.</strong> "+ranges.length+" PDF files are in the downloaded ZIP.</p>");
    }
  }
},
"extract-pdf-pages":async function(root){
  var f=singleFile(root),loaded=await loadPdf(f);
  var pages=parseRanges(val(root,"#pt-ranges"),loaded.pages,"extract");
  if(pages.length===loaded.pages)throw new Error("You selected every page, so the result would be identical to the original. Choose fewer pages, or just use the original file.");
  busy(root,"Extracting…");
  var d=await PDFLib.PDFDocument.create();
  (await d.copyPages(loaded.doc,pages.map(function(n){return n-1;}))).forEach(function(p){d.addPage(p);});
  var bytes=await d.save();
  download(new Blob([bytes],{type:"application/pdf"}),baseName(f.name)+"-extracted.pdf");
  ok(root,"<p><strong>Done.</strong> Extracted "+pages.length+" of "+loaded.pages+" pages ("+fmtSize(bytes.length)+").</p>");
},
"rotate-pdf":async function(root){
  var f=singleFile(root),loaded=await loadPdf(f);
  var angle=parseInt(val(root,"#pt-angle"),10);
  if([90,180,270].indexOf(angle)<0)throw new Error("Choose a rotation of 90, 180, or 270 degrees.");
  var which=val(root,"#pt-ranges").trim();
  var pages=which?parseRanges(which,loaded.pages,"rotate"):loaded.doc.getPageIndices().map(function(i){return i+1;});
  pages.forEach(function(n){
    var page=loaded.doc.getPage(n-1);
    page.setRotation(PDFLib.degrees(((page.getRotation().angle+angle)%360+360)%360));
  });
  var bytes=await loaded.doc.save();
  download(new Blob([bytes],{type:"application/pdf"}),baseName(f.name)+"-rotated.pdf");
  ok(root,"<p><strong>Done.</strong> Rotated "+pages.length+" page"+(pages.length===1?"":"s")+" by "+angle+"°.</p>");
},
"jpg-to-pdf":async function(root,state){
  var files=state.get();
  if(!files.length)throw new Error("Add at least one JPG or PNG image.");
  busy(root,"Building PDF from "+files.length+" image"+(files.length===1?"":"s")+"…");
  var size=val(root,"#pt-pagesize"),margin=numVal(root,"#pt-margin","Margin",0,100);
  var dims={a4:[595.28,841.89],letter:[612,792],fit:null};
  var doc=await PDFLib.PDFDocument.create();
  for(var i=0;i<files.length;i++){
    var img=await loadImage(files[i]);
    var canvas=drawToCanvas(img,img.naturalWidth,img.naturalHeight,"#ffffff");
    var jpg=await canvasBlob(canvas,"image/jpeg",0.92);
    var embedded=await doc.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
    var pw,ph;
    if(size==="fit"){pw=img.naturalWidth*72/96;ph=img.naturalHeight*72/96;}
    else{var d=dims[size]||dims.a4;pw=d[0];ph=d[1];if(img.naturalWidth>img.naturalHeight){var t=pw;pw=ph;ph=t;}}
    var page=doc.addPage([pw,ph]);
    var availW=pw-margin*2,availH=ph-margin*2;
    if(availW<=0||availH<=0)throw new Error("That margin is too large for the page. Reduce it.");
    var scale=Math.min(availW/img.naturalWidth,availH/img.naturalHeight);
    var w=img.naturalWidth*scale,h=img.naturalHeight*scale;
    page.drawImage(embedded,{x:(pw-w)/2,y:(ph-h)/2,width:w,height:h});
  }
  var bytes=await doc.save();
  download(new Blob([bytes],{type:"application/pdf"}),"images.pdf");
  ok(root,"<p><strong>Done.</strong> "+files.length+" image"+(files.length===1?"":"s")+" converted to a "+files.length+"-page PDF ("+fmtSize(bytes.length)+").</p>");
},
"pdf-to-jpg":async function(root){
  var f=singleFile(root),bytes=await checkPdf(f);
  var quality=numVal(root,"#pt-quality","Quality",10,100)/100;
  var scale=parseFloat(val(root,"#pt-scale"))||2;
  if([1,1.5,2,3].indexOf(scale)<0)throw new Error("Choose a valid resolution.");
  busy(root,"Rendering pages…");
  var canvases=await renderPdfPages(bytes,scale,function(i,n){busy(root,"Rendering page "+i+" of "+n+"…");});
  if(canvases.length===1){
    download(await canvasBlob(canvases[0],"image/jpeg",quality),baseName(f.name)+".jpg");
    ok(root,"<p><strong>Done.</strong> 1 page converted to JPG. Your download has started.</p>");
  }else{
    var zipFiles=[];
    for(var i=0;i<canvases.length;i++){
      zipFiles.push({name:baseName(f.name)+"-page-"+(i+1)+".jpg",data:new Uint8Array(await (await canvasBlob(canvases[i],"image/jpeg",quality)).arrayBuffer())});
    }
    download(makeZip(zipFiles),baseName(f.name)+"-jpg.zip");
    ok(root,"<p><strong>Done.</strong> "+canvases.length+" pages converted to JPG images inside the downloaded ZIP.</p>");
  }
},
"compress-pdf":async function(root){
  var f=singleFile(root),bytes=await checkPdf(f);
  var level=val(root,"#pt-level");
  var conf={high:{scale:1.2,q:0.55,label:"Strong"},balanced:{scale:1.7,q:0.72,label:"Balanced"},light:{scale:2.2,q:0.85,label:"Light"}}[level];
  if(!conf)throw new Error("Choose a compression level.");
  busy(root,"Compressing… large files can take a minute.");
  var canvases=await renderPdfPages(bytes,conf.scale,function(i,n){busy(root,"Compressing page "+i+" of "+n+"…");});
  var doc=await PDFLib.PDFDocument.create();
  for(var i=0;i<canvases.length;i++){
    var jpg=await canvasBlob(canvases[i],"image/jpeg",conf.q);
    var embedded=await doc.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
    var w=canvases[i].width/conf.scale*72/96*1.333,h=canvases[i].height/conf.scale*72/96*1.333;
    /* canvas px at scale s of 72dpi points: points = px / s */
    w=canvases[i].width/conf.scale;h=canvases[i].height/conf.scale;
    var page=doc.addPage([w,h]);page.drawImage(embedded,{x:0,y:0,width:w,height:h});
  }
  var out=await doc.save();
  var saved=f.size-out.length,pct=f.size?Math.round(saved/f.size*100):0;
  download(new Blob([out],{type:"application/pdf"}),baseName(f.name)+"-compressed.pdf");
  if(saved>0)ok(root,"<p><strong>Done.</strong> "+fmtSize(f.size)+" → "+fmtSize(out.length)+" ("+pct+"% smaller, "+canvases.length+" pages). Note: pages are stored as images, so text is no longer selectable — best for scanned PDFs.</p>");
  else ok(root,"<p><strong>Heads up:</strong> the result ("+fmtSize(out.length)+") is not smaller than your original ("+fmtSize(f.size)+"). Your PDF is probably already optimized or mostly text. Keep the original; try Strong compression only if it is a scanned document.</p>");
},
"add-page-numbers-to-pdf":async function(root){
  var f=singleFile(root),loaded=await loadPdf(f);
  var start=Math.round(numVal(root,"#pt-start","Starting number",0,100000));
  var pos=val(root,"#pt-position"),size=numVal(root,"#pt-fontsize","Font size",6,36);
  var font=await loaded.doc.embedFont(PDFLib.StandardFonts.Helvetica);
  var pages=loaded.doc.getPages();
  pages.forEach(function(page,i){
    var label=String(start+i),w=font.widthOfTextAtSize(label,size),pw=page.getWidth(),ph=page.getHeight();
    var x=pos.indexOf("left")>=0?36:(pos.indexOf("right")>=0?pw-36-w:(pw-w)/2);
    var y=pos.indexOf("top")===0?ph-36:28;
    page.drawText(label,{x:x,y:y,size:size,font:font,color:PDFLib.rgb(0.15,0.15,0.15)});
  });
  var bytes=await loaded.doc.save();
  download(new Blob([bytes],{type:"application/pdf"}),baseName(f.name)+"-numbered.pdf");
  ok(root,"<p><strong>Done.</strong> Page numbers added to "+pages.length+" pages, starting at "+start+".</p>");
},
"pdf-watermark":async function(root){
  var f=singleFile(root),loaded=await loadPdf(f);
  var text=val(root,"#pt-text").trim();
  if(!text)throw new Error("Type the watermark text first, for example CONFIDENTIAL.");
  if(text.length>60)throw new Error("Watermark text is too long (60 characters maximum) to fit across a page.");
  if(/[^\x20-\x7E]/.test(text))throw new Error("Watermark text must use plain English letters, numbers, and punctuation. Accents and other scripts are not supported by the built-in font.");
  var opacity=numVal(root,"#pt-opacity","Opacity",5,90)/100;
  var font=await loaded.doc.embedFont(PDFLib.StandardFonts.HelveticaBold);
  loaded.doc.getPages().forEach(function(page){
    var pw=page.getWidth(),ph=page.getHeight();
    var size=Math.min(72,(pw*0.9)/(font.widthOfTextAtSize(text,72)/72));
    if(size<10)size=10;
    var w=font.widthOfTextAtSize(text,size);
    page.drawText(text,{x:(pw-w)/2,y:ph/2,size:size,font:font,
      color:PDFLib.rgb(0.55,0.55,0.55),opacity:opacity,rotate:PDFLib.degrees(35)});
  });
  var bytes=await loaded.doc.save();
  download(new Blob([bytes],{type:"application/pdf"}),baseName(f.name)+"-watermarked.pdf");
  ok(root,"<p><strong>Done.</strong> “"+esc(text)+"” watermark added to "+loaded.pages+" pages.</p>");
},
"image-compressor":async function(root){
  var f=singleFile(root),img=await loadImage(f);
  var quality=numVal(root,"#pt-quality","Quality",5,100)/100;
  var maxW=Math.round(numVal(root,"#pt-maxwidth","Maximum width",0,20000));
  var scale=maxW>0&&img.naturalWidth>maxW?maxW/img.naturalWidth:1;
  var canvas=drawToCanvas(img,img.naturalWidth*scale,img.naturalHeight*scale,"#ffffff");
  var blob=await canvasBlob(canvas,"image/jpeg",quality);
  download(blob,baseName(f.name)+"-compressed.jpg");
  var pct=f.size?Math.round((f.size-blob.size)/f.size*100):0;
  ok(root,"<p><strong>Done.</strong> "+fmtSize(f.size)+" → "+fmtSize(blob.size)+
    (pct>0?" ("+pct+"% smaller)":" (not smaller — the original was already well compressed; keep whichever looks better)")+
    ", "+canvas.width+"×"+canvas.height+" px JPG.</p>");
},
"image-resizer":async function(root){
  var f=singleFile(root),img=await loadImage(f);
  var mode=val(root,"#pt-mode"),w,h;
  if(mode==="percent"){
    var pct=numVal(root,"#pt-percent","Percentage",1,400);
    w=img.naturalWidth*pct/100;h=img.naturalHeight*pct/100;
  }else{
    w=numVal(root,"#pt-width","Width",1,20000);
    var hv=val(root,"#pt-height").trim();
    if(hv===""){h=img.naturalHeight*w/img.naturalWidth;}
    else{h=numVal(root,"#pt-height","Height",1,20000);}
  }
  if(w*h>60000000)throw new Error("That size is over 60 megapixels and may crash your browser tab. Choose a smaller size.");
  var type=val(root,"#pt-format");
  if(["image/jpeg","image/png","image/webp"].indexOf(type)<0)throw new Error("Choose JPG, PNG, or WebP.");
  var canvas=drawToCanvas(img,w,h,type==="image/jpeg"?"#ffffff":null);
  var ext=type==="image/jpeg"?"jpg":type.split("/")[1];
  var blob=await canvasBlob(canvas,type,0.92);
  download(blob,baseName(f.name)+"-"+canvas.width+"x"+canvas.height+"."+ext);
  ok(root,"<p><strong>Done.</strong> Resized from "+img.naturalWidth+"×"+img.naturalHeight+" to "+canvas.width+"×"+canvas.height+" px ("+fmtSize(blob.size)+").</p>");
},
"image-converter":async function(root){
  var f=singleFile(root),img=await loadImage(f);
  var type=val(root,"#pt-format");
  if(["image/jpeg","image/png","image/webp"].indexOf(type)<0)throw new Error("Choose JPG, PNG, or WebP.");
  var quality=numVal(root,"#pt-quality","Quality",5,100)/100;
  var canvas=drawToCanvas(img,img.naturalWidth,img.naturalHeight,type==="image/jpeg"?"#ffffff":null);
  var ext=type==="image/jpeg"?"jpg":type.split("/")[1];
  var blob=await canvasBlob(canvas,type,quality);
  download(blob,baseName(f.name)+"."+ext);
  ok(root,"<p><strong>Done.</strong> Converted to "+ext.toUpperCase()+" ("+fmtSize(blob.size)+", "+canvas.width+"×"+canvas.height+" px)."+
    (type==="image/jpeg"?" Transparent areas became white, because JPG has no transparency.":"")+"</p>");
},
"crop-image":async function(root){
  var f=singleFile(root),img=await loadImage(f);
  var x=Math.round(numVal(root,"#pt-x","Left (X)",0,100000)),
      y=Math.round(numVal(root,"#pt-y","Top (Y)",0,100000)),
      w=Math.round(numVal(root,"#pt-w","Width",1,100000)),
      h=Math.round(numVal(root,"#pt-h","Height",1,100000));
  if(x>=img.naturalWidth||y>=img.naturalHeight)
    throw new Error("The crop start ("+x+", "+y+") is outside the image, which is "+img.naturalWidth+"×"+img.naturalHeight+" px.");
  if(x+w>img.naturalWidth||y+h>img.naturalHeight)
    throw new Error("The crop box goes past the edge of the image ("+img.naturalWidth+"×"+img.naturalHeight+" px). Reduce width/height or move the start point.");
  var c=document.createElement("canvas");c.width=w;c.height=h;
  c.getContext("2d").drawImage(img,x,y,w,h,0,0,w,h);
  var type=val(root,"#pt-format");
  if(["image/jpeg","image/png"].indexOf(type)<0)type="image/png";
  var blob=await canvasBlob(c,type,0.92);
  download(blob,baseName(f.name)+"-cropped."+(type==="image/jpeg"?"jpg":"png"));
  ok(root,"<p><strong>Done.</strong> Cropped to "+w+"×"+h+" px ("+fmtSize(blob.size)+").</p>");
}
};
/* crop preview drag */
function setupCrop(root){
  var input=$(".pt-files",root),box=$("#pt-preview",root);
  if(!input||!box)return;
  var imgEl=null,natural={w:0,h:0},start=null,edited=false;
  ["#pt-x","#pt-y","#pt-w","#pt-h"].forEach(function(id){var el=$(id,root);
    if(el)el.addEventListener("input",function(){edited=true;});});
  input.addEventListener("change",async function(){
    try{
      var img=await loadImage(input.files[0]);natural={w:img.naturalWidth,h:img.naturalHeight};
      box.innerHTML="";imgEl=document.createElement("img");
      imgEl.src=URL.createObjectURL(input.files[0]);imgEl.alt="Image to crop";
      imgEl.style.maxWidth="100%";imgEl.style.display="block";imgEl.draggable=false;
      box.appendChild(imgEl);
      if(!edited)setVals(0,0,natural.w,natural.h);
      ok(root,"<p>Image loaded: "+natural.w+"×"+natural.h+" px. Drag on the image to select the crop area, or type exact numbers.</p>");
      imgEl.addEventListener("pointerdown",function(e){start=pos(e);imgEl.setPointerCapture(e.pointerId);});
      imgEl.addEventListener("pointermove",function(e){if(!start)return;var p=pos(e);
        setVals(Math.min(start.x,p.x),Math.min(start.y,p.y),Math.abs(p.x-start.x),Math.abs(p.y-start.y));});
      imgEl.addEventListener("pointerup",function(){start=null;});
    }catch(e){err(root,e.message);}
  });
  function pos(e){var r=imgEl.getBoundingClientRect();
    return{x:Math.round((e.clientX-r.left)/r.width*natural.w),y:Math.round((e.clientY-r.top)/r.height*natural.h)};}
  function setVals(x,y,w,h){
    [["#pt-x",x],["#pt-y",y],["#pt-w",Math.max(1,w)],["#pt-h",Math.max(1,h)]].forEach(function(p){
      var el=$(p[0],root);if(el)el.value=p[1];});
  }
}
document.querySelectorAll("[data-pdftool]").forEach(function(root){
  var name=root.getAttribute("data-pdftool");
  var state=(name==="merge-pdf"||name==="jpg-to-pdf")?setupList(root):null;
  if(name==="crop-image")setupCrop(root);
  var btn=$(".pt-run",root);
  if(!btn||!tools[name])return;
  btn.addEventListener("click",async function(){
    btn.disabled=true;
    try{await tools[name](root,state);}
    catch(e){err(root,e&&e.message?e.message:"Something went wrong. Check the file and try again.");}
    btn.disabled=false;
  });
});
})();
