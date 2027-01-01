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
}
/* Detect the real format from magic bytes — extensions and MIME types lie. */
function sniffFormat(b){
  function eq(off,arr){for(var i=0;i<arr.length;i++)if(b[off+i]!==arr[i])return false;return true;}
  function str(off,len){var t="";for(var i=0;i<len;i++)t+=String.fromCharCode(b[off+i]||0);return t;}
  if(b.length<12)return "unknown";
  if(eq(0,[0x89,0x50,0x4E,0x47]))return "PNG";
  if(eq(0,[0xFF,0xD8,0xFF]))return "JPEG";
  if(str(0,4)==="GIF8")return "GIF";
  if(str(0,4)==="RIFF"&&str(8,4)==="WEBP")return "WebP";
  if(str(0,2)==="BM")return "BMP";
  if(eq(0,[0x49,0x49,0x2A,0x00])||eq(0,[0x4D,0x4D,0x00,0x2A])||eq(0,[0x49,0x49,0x2B,0x00])||eq(0,[0x4D,0x4D,0x00,0x2B]))return "TIFF";
  if(str(4,4)==="ftyp"){var brand=str(8,4);
    if(/heic|heix|hevc|heim|heis|hevm|hevs|mif1|mif2|msf1/.test(brand))return "HEIC";
    if(/avif|avis/.test(brand))return "AVIF";
    return "HEIC";}
  if(str(0,5)==="%PDF-")return "PDF";
  var head=str(0,Math.min(b.length,512)).replace(/^\uFEFF/,"").trimStart();
  if(head.indexOf("<svg")>=0||(head.indexOf("<?xml")===0&&head.indexOf("<svg")>=0))return "SVG";
  return "unknown";
}
var scriptCache={};
function loadScript(src){
  if(scriptCache[src])return scriptCache[src];
  scriptCache[src]=new Promise(function(resolve,reject){
    var el=document.createElement("script");el.src=src;
    el.onload=function(){resolve();};
    el.onerror=function(){delete scriptCache[src];reject(new Error("A helper library ("+src+") failed to load. Check your connection and try again."));};
    document.head.appendChild(el);
  });
  return scriptCache[src];
}
function bitmapToCanvas(src,w,h){
  var c=document.createElement("canvas");c.width=w;c.height=h;
  c.getContext("2d").drawImage(src,0,0,w,h);
  c.naturalWidth=w;c.naturalHeight=h;return c;
}
async function decodeNative(blob,file,format){
  var bmp=null;
  if(window.createImageBitmap){
    try{bmp=await createImageBitmap(blob);}catch(e){bmp=null;}
  }
  if(bmp){
    var w=bmp.width,h=bmp.height;
    if(!w||!h)throw new Error('"'+file.name+'" ('+format+') has no readable picture data.');
    var scale=1;
    if(w>12000||h>12000||w*h>80000000)scale=Math.min(12000/w,12000/h,Math.sqrt(80000000/(w*h)));
    var c=bitmapToCanvas(bmp,Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
    if(bmp.close)bmp.close();
    return c;
  }
  return new Promise(function(resolve,reject){
    var url=URL.createObjectURL(blob),img=new Image();
    img.onload=function(){URL.revokeObjectURL(url);
      if(!img.naturalWidth||!img.naturalHeight){reject(new Error('"'+file.name+'" ('+format+') has no readable picture data.'));return;}
      resolve(bitmapToCanvas(img,img.naturalWidth,img.naturalHeight));};
    img.onerror=function(){URL.revokeObjectURL(url);
      reject(new Error('"'+file.name+'" looks like a '+format+' file, but your browser could not decode it. It may be corrupt or use an unsupported variant (for example interlaced/CMYK). Try re-exporting it as JPG or PNG.'));};
    img.src=url;
  });
}
async function decodeTiff(bytes,file){
  await loadScript("/vendor/pako.min.js");
  await loadScript("/vendor/UTIF.js");
  var ifds;
  try{ifds=UTIF.decode(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));}
  catch(e){throw new Error('"'+file.name+'" looks like a TIFF, but it could not be read. It may be corrupt.');}
  if(!ifds||!ifds.length)throw new Error('"'+file.name+'" is a TIFF with no image pages.');
  var page=ifds[0];
  try{UTIF.decodeImage(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),page);}
  catch(e){throw new Error('"'+file.name+'" is a TIFF using compression this tool cannot decode. Re-export it as PNG or JPG.');}
  var rgba=UTIF.toRGBA8(page),w=page.width,h=page.height;
  if(!w||!h||w*h>80000000)throw new Error('"'+file.name+'" is a TIFF with unsupported size ('+w+"×"+h+").");
  var c=document.createElement("canvas");c.width=w;c.height=h;
  var ctx=c.getContext("2d"),imgData=ctx.createImageData(w,h);
  imgData.data.set(rgba);ctx.putImageData(imgData,0,0);
  c.naturalWidth=w;c.naturalHeight=h;return c;
}
async function decodeHeic(file){
  await loadScript("/vendor/heic2any.min.js");
  var blob;
  try{blob=await heic2any({blob:file,toType:"image/jpeg",quality:0.92});}
  catch(e){throw new Error('"'+file.name+'" looks like a HEIC/HEIF photo (iPhone format), but conversion failed. On your iPhone, open Photos > Share > Save as JPG, or set Camera > Formats > Most Compatible, then try again.');}
  if(Array.isArray(blob))blob=blob[0];
  return decodeNative(blob,file,"HEIC");
}
async function decodeSvg(bytes,file){
  var text=new TextDecoder().decode(bytes);
  var m=text.match(/<svg[^>]*>/i);
  if(!m)throw new Error('"'+file.name+'" does not contain a valid SVG drawing.');
  var tag=m[0],w=parseFloat((tag.match(/\bwidth\s*=\s*"([\d.]+)/)||[])[1]),
      h=parseFloat((tag.match(/\bheight\s*=\s*"([\d.]+)/)||[])[1]);
  if(!w||!h){var vb=(tag.match(/viewBox\s*=\s*"([\d.\s-]+)"/)||[])[1];
    if(vb){var parts=vb.trim().split(/\s+/).map(Number);w=parts[2];h=parts[3];}}
  if(!w||!h||!isFinite(w)||!isFinite(h)){w=1024;h=1024;}
  var scale=Math.min(1,4096/Math.max(w,h));
  var blob=new Blob([text],{type:"image/svg+xml"});
  var c=await decodeNative(blob,file,"SVG");
  if(c.width!==Math.round(w*scale)||c.height!==Math.round(h*scale)){
    var out=bitmapToCanvas(c,Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));return out;}
  return c;
}
/* Returns a canvas (with naturalWidth/naturalHeight) for any supported image. */
async function loadImage(file){
  checkImageFile(file);
  var bytes=await readBytes(file);
  var format=sniffFormat(bytes);
  if(format==="PDF")throw new Error('"'+file.name+'" is a PDF, not an image. Use the PDF tools instead.');
  if(format==="TIFF")return decodeTiff(bytes,file);
  if(format==="HEIC")return decodeHeic(file);
  if(format==="SVG")return decodeSvg(bytes,file);
  if(format==="unknown"){
    /* Last chance: trust the browser (covers AVIF/JXL on newer browsers). */
    try{return await decodeNative(file,file,"image");}
    catch(e){throw new Error('"'+file.name+'" is not a recognized image. Supported formats: JPG, PNG, WebP, GIF, BMP, SVG, TIFF, HEIC/HEIF and AVIF. The file may be corrupt or renamed from another type.');}
  }
  var mime={PNG:"image/png",JPEG:"image/jpeg",GIF:"image/gif",WebP:"image/webp",BMP:"image/bmp",AVIF:"image/avif"}[format];
  return decodeNative(new Blob([bytes],{type:mime}),file,format);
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
  if(!files.length)throw new Error("Add at least one image (JPG, PNG, WebP, GIF, BMP, SVG, TIFF or HEIC).");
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
},"pdf-to-word":async function(root){
  var f=singleFile(root);
  var forceEl=$("#pt-ocr",root),force=!!(forceEl&&forceEl.checked);
  var r=await getPdfPagesWithOcr(root,f,force);
  if(!pagesCharCount(r.pages))throw new Error("No readable text was found in this PDF"+(r.usedOcr?" even with OCR. The scan may be too faint or low-resolution.":"."));
  var blob=makeDocx(r.pages,r.meta);
  download(new Blob([blob],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"}),baseName(f.name)+".docx");
  ok(root,"<p><strong>Done.</strong> "+r.pages.length+" page"+(r.pages.length===1?"":"s")+" converted to Word (.docx)"+(r.usedOcr?" using OCR":" from the PDF text layer")+(r.meta&&(r.meta.header.length||r.meta.footer.length)?". Page headers/footers, fonts, justification and images were carried over":"")+". Headings and paragraphs are preserved; complex tables and exact layout are simplified — check the document before sharing.</p>");
},"pdf-to-text":async function(root){
  var f=singleFile(root);
  var forceEl=$("#pt-ocr",root),force=!!(forceEl&&forceEl.checked);
  var r=await getPdfPagesWithOcr(root,f,force);
  var text=pagesToPlainText(r.pages);
  if(!text.trim())throw new Error("No readable text was found in this PDF"+(r.usedOcr?" even with OCR. The scan may be too faint or low-resolution.":"."));
  download(new Blob([text],{type:"text/plain;charset=utf-8"}),baseName(f.name)+".txt");
  ok(root,"<p><strong>Done.</strong> Extracted "+text.length.toLocaleString()+" characters from "+r.pages.length+" page"+(r.pages.length===1?"":"s")+(r.usedOcr?" using OCR":"")+". Your .txt download has started.</p><pre style=\"white-space:pre-wrap;max-height:300px;overflow:auto\">"+esc(text.slice(0,3000))+(text.length>3000?"\n…":"")+"</pre>");
},"ocr-pdf":async function(root){
  var f=singleFile(root);
  var r=await getPdfPagesWithOcr(root,f,true);
  var text=pagesToPlainText(r.pages);
  if(!text.trim())throw new Error("OCR found no readable English text. The scan may be too faint, rotated, or in another language (OCR here reads English).");
  var format=val(root,"#pt-format");
  if(format==="docx"){
    download(new Blob([makeDocx(r.pages)],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"}),baseName(f.name)+"-ocr.docx");
  }else{
    download(new Blob([text],{type:"text/plain;charset=utf-8"}),baseName(f.name)+"-ocr.txt");
  }
  ok(root,"<p><strong>Done.</strong> OCR read "+r.pages.length+" page"+(r.pages.length===1?"":"s")+" ("+text.length.toLocaleString()+" characters). Always proofread OCR output — similar-looking characters can be misread.</p><pre style=\"white-space:pre-wrap;max-height:300px;overflow:auto\">"+esc(text.slice(0,3000))+(text.length>3000?"\n…":"")+"</pre>");
}
};

/* ---------- PDF text extraction / Word / OCR ---------- */
async function openPdfJs(bytes){
  if(typeof pdfjsLib==="undefined")throw new Error("The PDF reader did not load. Refresh the page and try again.");
  pdfjsLib.GlobalWorkerOptions.workerSrc="/vendor/pdf.worker.min.js";
  try{return await pdfjsLib.getDocument({data:bytes.slice()}).promise;}
  catch(e){
    if(e&&e.name==="PasswordException")throw new Error("This PDF is password-protected. Remove the password in your PDF reader first, then try again.");
    throw new Error("This PDF could not be read. It may be corrupt or incomplete.");
  }
}
function isBoldFont(name){return /bold|black|heavy|semibold|demi/i.test(name||"");}
function isItalicFont(name){return /italic|oblique/i.test(name||"");}
var FONT_MAP=[[/times|roman|serif/i,"Times New Roman"],[/arial|helvetica/i,"Arial"],
 [/calibri/i,"Calibri"],[/century\s*gothic/i,"Century Gothic"],[/georgia/i,"Georgia"],
 [/cambria/i,"Cambria"],[/garamond/i,"Garamond"],[/verdana/i,"Verdana"],
 [/tahoma/i,"Tahoma"],[/courier/i,"Courier New"],[/comic/i,"Comic Sans MS"],
 [/trebuchet/i,"Trebuchet MS"],[/palatino|book\s*antiqua/i,"Palatino Linotype"],
 [/garamond/i,"Garamond"],[/impact/i,"Impact"],[/segoe/i,"Segoe UI"]];
function mapFontFamily(name){
  var n=String(name||"").replace(/^[A-Z]{6}\+/,"")
    .replace(/[-,](Bold|Italic|Oblique|Regular|MT|PSMT|PS|Roman|Book|Light|Medium|Semibold|Black|Heavy).*$/i,"")
    .replace(/([a-z])([A-Z])/g,"$1 $2").trim();
  for(var i=0;i<FONT_MAP.length;i++)if(FONT_MAP[i][0].test(n))return FONT_MAP[i][1];
  return /^[A-Za-z][A-Za-z ]{1,30}$/.test(n)?n:"Calibri";
}
function cleanLineText(t){
  return t.replace(/\s+/g," ")
    .replace(/\s+([,.;:!?%])/g,"$1")
    .replace(/\s+([)\]}])/g,"$1")
    .replace(/([(\[{])\s+/g,"$1")
    .replace(/\s+(['’](?:s|re|ve|ll|d|m|t)\b)/gi,"$1")
    .trim();
}
/* Group pdf.js text items into visual lines using geometry.
   Space-only items are real word separators in many PDFs (Word-made ones
   especially) — dropping them merges words, so they are kept. When a PDF
   has no space items, a horizontal gap wider than ~0.12em is a space
   (a real space is ~0.19-0.25em; letter-to-letter gaps are ~0). */
/* Letter-spaced (tracked) text: pdf.js returns each word as one item of
   single characters separated by spaces ("S o l v e d", "( S H C )"),
   while the real word spaces arrive as separate wide space items.
   Collapsing such an item restores the word without touching real
   spaces. All-digit sequences ("1 2 3") are left alone. */
function collapseLetterSpaced(text){
  var lead=(text.match(/^\s+/)||[""])[0],trail=(text.match(/\s+$/)||[""])[0];
  var t=text.trim();
  if(!/^[^ ](?: [^ ]){2,}$/.test(t))return text;
  var toks=t.split(" ");
  if(toks.length>16)return text;
  if(toks.every(function(tok){return/^\d$/.test(tok);}))return text;
  return lead+toks.join("")+trail;
}
function itemsToLines(items,fontNames,pageDims){
  fontNames=fontNames||{};
  var parts=[];
  (items||[]).forEach(function(it){
    if(!it||typeof it.str!=="string"||it.str==="")return;
    var t=it.transform||[1,0,0,1,0,0];
    var size=Math.sqrt(t[2]*t[2]+t[3]*t[3])||it.height||10;
    var fname=fontNames[it.fontName]||it.fontName||"";
    parts.push({x:t[4],y:t[5],w:it.width||0,size:size,text:collapseLetterSpaced(it.str),
      bold:isBoldFont(fname),italic:isItalicFont(fname),family:mapFontFamily(fname),eol:!!it.hasEOL});
  });
  parts.sort(function(a,b){return (b.y-a.y)||(a.x-b.x);});
  var lines=[];
  parts.forEach(function(p){
    var best=null,bestDy=1e9;
    for(var i=0;i<lines.length;i++){
      var dy=Math.abs(lines[i].y-p.y);
      if(dy<=Math.max(1.5,Math.min(p.size,lines[i].size)*0.4)&&dy<bestDy){best=lines[i];bestDy=dy;}
    }
    if(!best){best={y:p.y,size:p.size,parts:[]};lines.push(best);}
    best.parts.push(p);
    if(p.size>best.size&&p.text.trim())best.size=p.size;
  });
  lines.sort(function(a,b){return b.y-a.y;});
  /* Build one segment (a run of parts with no large horizontal gap).
     A gap wider than ~2.4em is not a word space — it separates the
     left/center/right segments of a header/footer line (or columns),
     so segments are kept apart with their own geometry instead of
     being merged into one line of text. */
  function buildSegment(segParts){
    /* Single-character parts in a row (some generators emit tracked
       text glyph by glyph): join where the gap is letter-spacing
       sized, keep a space where it is word sized. The median gap of
       the run sets the scale, so a wider gap marks the word break. */
    var runStart=-1;
    function markRun(a,b){
      if(b-a<3)return;
      var gaps=[];
      for(var gi=a+1;gi<b;gi++)gaps.push(segParts[gi].x-(segParts[gi-1].x+segParts[gi-1].w));
      gaps.sort(function(x,y){return x-y;});
      var med=gaps[Math.floor(gaps.length/2)]||0;
      for(var mi=a+1;mi<b;mi++){
        var g=segParts[mi].x-(segParts[mi-1].x+segParts[mi-1].w);
        if(g<=Math.max(segParts[mi].size*0.35,med*1.6))segParts[mi].joinPrev=true;
      }
    }
    segParts.forEach(function(p,i){
      var single=p.text.trim().length===1;
      if(single&&runStart<0)runStart=i;
      if(!single&&runStart>=0){markRun(runStart,i);runStart=-1;}
    });
    if(runStart>=0)markRun(runStart,segParts.length);
    var runs=[],prev=null,chars=0,boldChars=0,sizeChars=0,x0=null,xEnd=0,famChars={};
    function pushRun(text,bold,italic,family){
      if(!text)return;
      var last=runs[runs.length-1];
      if(last&&last.bold===bold&&last.italic===italic&&last.family===family)last.text+=text;
      else runs.push({text:text,bold:bold,italic:italic,family:family});
    }
    segParts.forEach(function(p){
      var isSpace=!p.text.trim();
      if(prev&&!isSpace&&prev.text.trim()&&!p.joinPrev){
        var gap=p.x-(prev.x+prev.w);
        var prevEndsSpace=/\s$/.test(prev.text),startsSpace=/^\s/.test(p.text);
        if(!prevEndsSpace&&!startsSpace&&gap>p.size*0.12)pushRun(" ",false,false);
      }
      pushRun(p.text,p.bold,p.italic,p.family);
      if(!isSpace){
        if(x0===null)x0=p.x;
        xEnd=Math.max(xEnd,p.x+p.w);
        chars+=p.text.trim().length;
        if(p.bold)boldChars+=p.text.trim().length;
        sizeChars+=p.size*p.text.trim().length;
        famChars[p.family]=(famChars[p.family]||0)+p.text.trim().length;
      }
      prev=p;
    });
    var domFamily="Calibri",domBest=0;
    Object.keys(famChars).forEach(function(k){if(famChars[k]>domBest){domBest=famChars[k];domFamily=k;}});
    var text=cleanLineText(runs.map(function(r){return r.text;}).join(""));
    if(!text)return null;
    /* Re-clean runs; if they no longer add up to the segment text, fall
       back to one run carrying the majority style. */
    var cleaned=runs.map(function(r){return{text:r.text.replace(/\s+/g," ")
        .replace(/\s+([,.;:!?%])/g,"$1").replace(/\s+([)\]}])/g,"$1")
        .replace(/([(\[{])\s+/g,"$1"),bold:r.bold,italic:r.italic,family:r.family};})
      .filter(function(r){return r.text;});
    for(var ri=1;ri<cleaned.length;ri++){
      if(/^[,.\;:!?%)\]}]/.test(cleaned[ri].text))
        cleaned[ri-1].text=cleaned[ri-1].text.replace(/\s+$/,"");
      if(/[(\[{]$/.test(cleaned[ri-1].text.replace(/\s+$/,"")))
        cleaned[ri].text=cleaned[ri].text.replace(/^\s+/,"");
    }
    cleaned=cleaned.filter(function(r){return r.text;});
    if(cleaned.length){
      cleaned[0].text=cleaned[0].text.replace(/^\s+/,"");
      cleaned[cleaned.length-1].text=cleaned[cleaned.length-1].text.replace(/\s+$/,"");
      cleaned=cleaned.filter(function(r){return r.text;});
    }
    if(cleanLineText(cleaned.map(function(r){return r.text;}).join(""))!==text)
      cleaned=[{text:text,bold:chars>0&&boldChars/chars>0.6,italic:false,family:domFamily}];
    return{x0:x0===null?0:x0,xEnd:xEnd,size:chars?sizeChars/chars:11,
      text:text,runs:cleaned,family:domFamily,chars:chars,
      boldRatio:chars?boldChars/chars:0};
  }
  var out=[];
  lines.forEach(function(l){
    l.parts.sort(function(a,b){return a.x-b.x;});
    /* Margin-zone lines with a tab-sized gap are tabbed header/footer
       layouts; there a much smaller gap can still separate segments
       (a wide letter-spaced centre segment can end only ~0.7em before
       the right segment starts). Same-alignment pieces are merged
       back together when the header/footer is assembled. */
    var inMarginZone=pageDims&&(l.y>pageDims.h*0.9||l.y<pageDims.h*0.09);
    var hasTabGap=false,scanPrev=null;
    l.parts.forEach(function(p){
      if(p.text.trim()&&scanPrev&&
         p.x-(scanPrev.x+scanPrev.w)>Math.max(p.size,scanPrev.size)*2.4)hasTabGap=true;
      if(p.text.trim())scanPrev=p;
    });
    var segGapEm=inMarginZone&&hasTabGap?0.6:2.4;
    var groups=[[]],lastNonSpace=null;
    l.parts.forEach(function(p){
      if(p.text.trim()&&lastNonSpace){
        var gap=p.x-(lastNonSpace.x+lastNonSpace.w);
        if(gap>Math.max(p.size,lastNonSpace.size)*segGapEm)groups.push([]);
      }
      groups[groups.length-1].push(p);
      if(p.text.trim())lastNonSpace=p;
    });
    var segments=groups.map(buildSegment).filter(function(s){return s;});
    if(!segments.length)return;
    var chars=0,boldChars=0,sizeChars=0,famChars={},runs=[];
    segments.forEach(function(s,i){
      if(i)runs.push({text:" ",bold:false,italic:false});
      s.runs.forEach(function(r){runs.push(r);});
      chars+=s.chars;boldChars+=s.boldRatio*s.chars;sizeChars+=s.size*s.chars;
      famChars[s.family]=(famChars[s.family]||0)+s.chars;
    });
    var domFamily="Calibri",domBest=0;
    Object.keys(famChars).forEach(function(k){if(famChars[k]>domBest){domBest=famChars[k];domFamily=k;}});
    out.push({y:l.y,x0:segments[0].x0,xEnd:segments[segments.length-1].xEnd,
      size:chars?sizeChars/chars:l.size,
      text:segments.map(function(s){return s.text;}).join(" "),
      runs:runs,family:domFamily,segments:segments,
      boldRatio:chars?boldChars/chars:0});
  });
  return out;
}
function percentile(sorted,p){
  if(!sorted.length)return 0;
  return sorted[Math.min(sorted.length-1,Math.max(0,Math.floor(sorted.length*p)))];
}
var HYPHEN_PREFIX={re:1,pre:1,well:1,self:1,cross:1,non:1,mid:1,long:1,high:1,
  full:1,part:1,state:1,first:1,second:1,co:1,anti:1,over:1,under:1,all:1};
function appendLine(block,line){
  var sep=" ";
  if(/-$/.test(block.text)&&/[A-Za-z]-$/.test(block.text)&&/^[a-z]/.test(line.text)){
    var frag=(block.text.match(/([A-Za-z]+)-$/)||[])[1]||"";
    if(HYPHEN_PREFIX[frag.toLowerCase()])sep="";
    else{ /* soft hyphen: drop it and rejoin the word */
      block.text=block.text.slice(0,-1);
      var last=block.runs[block.runs.length-1];
      if(last)last.text=last.text.replace(/-$/,"");
      sep="";
    }
  }
  block.text+=sep+line.text;
  if(sep)block.runs.push({text:sep,bold:false,italic:false});
  line.runs.forEach(function(r){
    var last=block.runs[block.runs.length-1];
    if(last&&last.bold===r.bold&&last.italic===r.italic&&last.family===r.family)last.text+=r.text;
    else block.runs.push({text:r.text,bold:r.bold,italic:r.italic,family:r.family});
  });
  block.runs=block.runs.filter(function(r){return r.text;});
}
/* Turn one page's lines into heading / paragraph / list blocks. */
function linesToBlocks(lines,pageWidth,bodySize){
  if(!lines.length)return[];
  var gaps=[];
  for(var i=1;i<lines.length;i++){
    var g=lines[i-1].y-lines[i].y;
    if(g>bodySize*0.7&&g<bodySize*2.4)gaps.push(g);
  }
  gaps.sort(function(a,b){return a-b;});
  var lineHeight=gaps.length?percentile(gaps,0.5):bodySize*1.35;
  var bodyLines=lines.filter(function(l){return Math.abs(l.size-bodySize)<=bodySize*0.15;});
  var ref=bodyLines.length>=3?bodyLines:lines;
  var x0s=ref.map(function(l){return l.x0;}).sort(function(a,b){return a-b;});
  var xEnds=ref.map(function(l){return l.xEnd;}).sort(function(a,b){return a-b;});
  var left=percentile(x0s,0.1),right=percentile(xEnds,0.9);
  var textWidth=Math.max(50,right-left);
  var blocks=[],cur=null,prev=null;
  function flush(){if(cur){blocks.push(cur);cur=null;}}
  lines.forEach(function(l){
    var centered=l.x0-left>textWidth*0.16&&right-l.xEnd>textWidth*0.16&&l.text.length<100;
    var isHeading=l.text.length<=140&&
      (l.size>=bodySize*1.14||(l.boldRatio>0.7&&l.size>=bodySize*1.02&&
        (centered||!prev||prev.y-l.y>lineHeight*1.25||prev.xEnd<right-textWidth*0.16)));
    var isList=!isHeading&&/^(?:[•·▪◦*\-–]\s+|\d{1,3}[.)]\s+|[A-Za-z][.)]\s+|\(\d{1,3}\)\s+)/.test(l.text);
    if(isHeading){
      flush();
      var lastB=blocks[blocks.length-1];
      /* Wrapped heading: same size/indent, normal line gap, and not the
         start of a new numbered/section heading -> continue previous. */
      if(lastB&&lastB.type==="h"&&prev&&prev.y-l.y<=lineHeight*1.45&&
         Math.abs(l.size-prev.size)<=bodySize*0.08&&Math.abs(l.x0-prev.x0)<=bodySize&&
         !/^(section|chapter|part|qn\b|question\b|\d{1,3}[.)]|[IVX]{1,5}[.)])/i.test(l.text)){
        appendLine(lastB,l);lastB.size=Math.max(lastB.size,l.size);
      }else{
        blocks.push({type:"h",level:l.size>=bodySize*1.4?1:2,text:l.text,runs:l.runs.slice(),
          size:l.size,y:l.y,align:centered?"center":"left",family:l.family});
      }
      prev=l;return;
    }
    var brk=false;
    if(cur&&prev){
      var vgap=prev.y-l.y;
      if(vgap>lineHeight*1.4)brk=true;                       /* blank line */
      else if(isList)brk=true;                                /* new list item */
      else if(centered)brk=true;                              /* title-ish line */
      else if(Math.abs(l.size-cur.size)>bodySize*0.16)brk=true;/* font size change */
      else if(prev.xEnd<right-Math.max(36,textWidth*0.16)&&
              /[.!?:;"”’)\]]$/.test(prev.text)&&
              l.x0<=left+bodySize*0.8)brk=true;               /* short last line = paragraph end */
      else if(l.x0>left+bodySize*1.3&&prev.x0<=left+bodySize*0.6&&
              cur.type!=="li")brk=true;                       /* first-line indent */
    }
    if(!cur||brk){
      flush();
      cur={type:isList?"li":"p",size:l.size,text:l.text,runs:l.runs.slice(),y:l.y,align:centered?"center":null,family:l.family};
    }else appendLine(cur,l);
    prev=l;
  });
  flush();
  return blocks;
}

/* ---- Embedded image extraction (for PDF to Word) ---- */
function adler32(bytes){
  var a=1,b=0;
  for(var i=0;i<bytes.length;i++){a=(a+bytes[i])%65521;b=(b+a)%65521;}
  return ((b<<16)|a)>>>0;
}
async function zlibCompress(bytes){
  if(typeof CompressionStream!=="undefined"){
    try{
      var cs=new CompressionStream("deflate");
      var stream=new Blob([bytes]).stream().pipeThrough(cs);
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }catch(e){/* fall through to stored blocks */}
  }
  var out=[0x78,0x01],pos=0;
  while(pos<bytes.length||pos===0){
    var len=Math.min(65535,bytes.length-pos),last=pos+len>=bytes.length?1:0;
    out.push(last,len&255,(len>>8)&255,(~len)&255,((~len)>>8)&255);
    for(var i=0;i<len;i++)out.push(bytes[pos+i]);
    pos+=len;if(last)break;
  }
  var ad=adler32(bytes);
  out.push((ad>>>24)&255,(ad>>>16)&255,(ad>>>8)&255,ad&255);
  return new Uint8Array(out);
}
function pngChunk(type,data){
  var enc=new TextEncoder(),t=enc.encode(type);
  var out=new Uint8Array(12+data.length),dv=new DataView(out.buffer);
  dv.setUint32(0,data.length);out.set(t,4);out.set(data,8);
  var crc=crc32(out.subarray(4,8+data.length));
  dv.setUint32(8+data.length,crc);
  return out;
}
/* img: pdf.js image object {width,height,kind,data} kind 1=gray1bpp 2=RGB 3=RGBA */
async function imageToPng(img){
  var w=img.width,h=img.height;
  if(!w||!h||w>8000||h>8000||!img.data)return null;
  var rgba=new Uint8Array(w*h*4),d=img.data,i,j;
  if(img.kind===3){rgba.set(d.subarray(0,w*h*4));}
  else if(img.kind===2){for(i=0,j=0;i<w*h;i++,j+=3){rgba[i*4]=d[j];rgba[i*4+1]=d[j+1];rgba[i*4+2]=d[j+2];rgba[i*4+3]=255;}}
  else if(img.kind===1){
    var rowBytes=Math.ceil(w/8);
    for(var y=0;y<h;y++)for(var x=0;x<w;x++){
      var bit=(d[y*rowBytes+(x>>3)]>>(7-(x&7)))&1,v=bit?255:0,o=(y*w+x)*4;
      rgba[o]=rgba[o+1]=rgba[o+2]=v;rgba[o+3]=255;
    }
  }else return null;
  /* Downscale very wide images so the .docx stays a sane size. */
  var MAXW=1600;
  if(w>MAXW){
    var nw=MAXW,nh=Math.max(1,Math.round(h*MAXW/w)),small=new Uint8Array(nw*nh*4);
    for(var sy=0;sy<nh;sy++)for(var sx=0;sx<nw;sx++){
      var so=(Math.floor(sy*h/nh)*w+Math.floor(sx*w/nw))*4,do2=(sy*nw+sx)*4;
      small[do2]=rgba[so];small[do2+1]=rgba[so+1];small[do2+2]=rgba[so+2];small[do2+3]=rgba[so+3];
    }
    rgba=small;w=nw;h=nh;
  }
  var raw=new Uint8Array(h*(1+w*4));
  for(var ry=0;ry<h;ry++){raw[ry*(1+w*4)]=0;raw.set(rgba.subarray(ry*w*4,(ry+1)*w*4),ry*(1+w*4)+1);}
  var idat=await zlibCompress(raw);
  var ihdr=new Uint8Array(13),dv=new DataView(ihdr.buffer);
  dv.setUint32(0,w);dv.setUint32(4,h);ihdr[8]=8;ihdr[9]=6; /* 8-bit RGBA */
  var parts=[new Uint8Array([137,80,78,71,13,10,26,10]),
    pngChunk("IHDR",ihdr),pngChunk("IDAT",idat),pngChunk("IEND",new Uint8Array(0))];
  var total=parts.reduce(function(a,c){return a+c.length;},0),out=new Uint8Array(total),off=0;
  parts.forEach(function(c){out.set(c,off);off+=c.length;});
  return out;
}
function matMul(m,n){
  return [m[0]*n[0]+m[1]*n[2],m[0]*n[1]+m[1]*n[3],m[2]*n[0]+m[3]*n[2],
          m[2]*n[1]+m[3]*n[3],m[4]*n[0]+m[5]*n[2]+n[4],m[4]*n[1]+m[5]*n[3]+n[5]];
}
/* Find painted images on a page with their placement rectangle (PDF points,
   origin bottom-left) by tracking the transform matrix through the
   operator list. Returns [{name|inline,x,y,w,h}] y = bottom edge. */
function pageImagePlacements(ops){
  var OPS=pdfjsLib.OPS,ctm=[1,0,0,1,0,0],stack=[],out=[];
  for(var i=0;i<ops.fnArray.length;i++){
    var fn=ops.fnArray[i],args=ops.argsArray[i];
    if(fn===OPS.save)stack.push(ctm.slice());
    else if(fn===OPS.restore)ctm=stack.pop()||[1,0,0,1,0,0];
    else if(fn===OPS.transform)ctm=matMul(args,ctm);
    else if(fn===OPS.paintFormXObjectBegin){
      /* Images inside a form XObject are placed by the form matrix;
         ignoring it put them at the wrong size/position (or off-page),
         so scanned/cover pages inside forms were dropped. */
      stack.push(ctm.slice());
      if(args&&args[0]&&args[0].length===6)ctm=matMul(args[0],ctm);
    }
    else if(fn===OPS.paintFormXObjectEnd)ctm=stack.pop()||[1,0,0,1,0,0];
    else if(fn===OPS.paintImageXObject||fn===OPS.paintInlineImageXObject||
            fn===OPS.paintImageMaskXObject){
      var xs=[],ys=[];
      [[0,0],[1,0],[0,1],[1,1]].forEach(function(pt){
        xs.push(ctm[0]*pt[0]+ctm[2]*pt[1]+ctm[4]);
        ys.push(ctm[1]*pt[0]+ctm[3]*pt[1]+ctm[5]);
      });
      var x0=Math.min.apply(null,xs),x1=Math.max.apply(null,xs);
      var y0=Math.min.apply(null,ys),y1=Math.max.apply(null,ys);
      out.push({ref:args[0],inline:fn===OPS.paintInlineImageXObject,
        x:x0,y:y0,w:x1-x0,h:y1-y0});
    }
  }
  return out;
}
function resolvePdfImage(page,ref){
  return new Promise(function(resolve){
    var done=false;
    function fin(v){if(!done){done=true;resolve(v||null);}}
    try{
      if(typeof ref==="object"&&ref!==null)return fin(ref);
      if(page.objs.has(ref))return fin(page.objs.get(ref));
      page.objs.get(ref,fin);
      setTimeout(function(){
        try{if(page.commonObjs.has(ref))return fin(page.commonObjs.get(ref));}catch(e){}
        fin(null);
      },3000);
    }catch(e){
      try{page.commonObjs.get(ref,fin);}catch(e2){fin(null);}
    }
  });
}
async function extractTextPages(bytes,onPage){
  var pdf=await openPdfJs(bytes);
  if(pdf.numPages>MAX_PAGES)throw new Error("This PDF has "+pdf.numPages+" pages. The limit here is "+MAX_PAGES+" pages.");
  var pageLines=[],dims=[],sizeChars={},pageImages=[],imgBudget=60;
  for(var i=1;i<=pdf.numPages;i++){
    var page=await pdf.getPage(i),tc=await page.getTextContent();
    var vp=page.getViewport({scale:1});
    dims.push({w:vp.width,h:vp.height});
    /* Real font names (for bold/italic/family) live on the loaded font
       objects, which the operator list populates. */
    var fontNames={},ops=null;
    try{
      ops=await page.getOperatorList();
      tc.items.forEach(function(it){
        if(it.fontName&&!(it.fontName in fontNames)){
          try{var f=page.commonObjs.get(it.fontName);fontNames[it.fontName]=(f&&f.name)||"";}
          catch(e){fontNames[it.fontName]="";}
        }
      });
    }catch(e){/* font detection is best-effort */}
    var lines=itemsToLines(tc.items,fontNames,{w:vp.width,h:vp.height});
    lines.forEach(function(l){
      var k=Math.round(l.size*2)/2;
      sizeChars[k]=(sizeChars[k]||0)+l.text.length;
    });
    pageLines.push(lines);
    /* Embedded images with placement, for the Word output. */
    var imgs=[];
    var placements=[];
    if(ops){try{placements=pageImagePlacements(ops);}catch(e){placements=[];}}
    /* Body text only, excluding header/footer margin lines. A scanned
       questions page can carry a full header+footer text layer
       (~100 chars) while its actual content is one big image, so the
       old "total text < 50 chars" test never rendered it and the page
       vanished from the Word output. */
    var bodyTextChars=lines.reduce(function(a,l){
      return a+((l.y>vp.height*0.09&&l.y<vp.height*0.9)?l.text.length:0);
    },0);
    var imgCoverage=placements.reduce(function(a,pl){
      var w=Math.min(pl.w,vp.width),h=Math.min(pl.h,vp.height);
      return a+Math.max(0,w)*Math.max(0,h);
    },0)/(vp.width*vp.height);
    var sparseImagePage=bodyTextChars<250&&imgCoverage>0.15;
    /* Image/sparse page (cover, scan, questions sheet): in the browser,
       render the whole page to one image so nothing on it is lost. */
    if((bodyTextChars<50||sparseImagePage)&&
       typeof document!=="undefined"&&document.createElement){
      try{
        var rvp=page.getViewport({scale:2});
        var rc=document.createElement("canvas");
        rc.width=Math.round(rvp.width);rc.height=Math.round(rvp.height);
        var rx=rc.getContext("2d");
        rx.fillStyle="#ffffff";rx.fillRect(0,0,rc.width,rc.height);
        await page.render({canvasContext:rx,viewport:rvp}).promise;
        var rblob=await canvasBlob(rc,"image/png");
        imgs.push({type:"img",text:"",y:vp.height,centerY:vp.height/2,fullPage:true,rendered:true,
          img:{data:new Uint8Array(await rblob.arrayBuffer()),wPt:vp.width,hPt:vp.height}});
      }catch(e){imgs=[];/* fall back to embedded-image extraction below */}
    }
    if(!imgs.length&&ops&&imgBudget>0){
      var textChars=lines.reduce(function(a,l){return a+l.text.length;},0);
      for(var pi2=0;pi2<placements.length&&imgBudget>0;pi2++){
        var pl=placements[pi2];
        if(pl.w<10||pl.h<10)continue;
        var centerY=pl.y+pl.h/2;
        /* Header/footer-zone artwork (logos) is skipped in the body,
           unless this is a sparse image page whose content that
           artwork may be; the repeated header/footer text is kept as
           Word header/footer either way. */
        if(!sparseImagePage&&(centerY>vp.height*0.92||centerY<vp.height*0.05))continue;
        /* Full-page background behind real text would duplicate the page. */
        if(pl.w*pl.h>vp.width*vp.height*0.9&&bodyTextChars>250)continue;
        try{
          var imgObj=await resolvePdfImage(page,pl.ref);
          if(!imgObj)continue;
          var png=await imageToPng(imgObj);
          if(!png)continue;
          imgs.push({type:"img",text:"",y:pl.y+pl.h,centerY:centerY,
            fullPage:pl.w*pl.h>vp.width*vp.height*0.5&&sparseImagePage,
            img:{data:png,wPt:pl.w,hPt:pl.h}});
          imgBudget--;
        }catch(e){/* one bad image must not fail the conversion */}
      }
    }
    pageImages.push(imgs);
    try{page.cleanup();}catch(e){}
    if(onPage)onPage(i,pdf.numPages);
  }
  var bodySize=11,best=0;
  Object.keys(sizeChars).forEach(function(k){
    if(sizeChars[k]>best){best=sizeChars[k];bodySize=parseFloat(k);}
  });
  /* Dominant body font family: most characters at near-body size. */
  var famChars={};
  pageLines.forEach(function(lines){lines.forEach(function(l){
    if(Math.abs(l.size-bodySize)<=bodySize*0.2)
      famChars[l.family]=(famChars[l.family]||0)+l.text.length;
  });});
  var bodyFamily="Calibri",famBest=0;
  Object.keys(famChars).forEach(function(k){
    if(famChars[k]>famBest){famBest=famChars[k];bodyFamily=k;}
  });
  /* Line spacing from the median gap between body lines. */
  var gapRatios=[];
  pageLines.forEach(function(lines){
    for(var gi=1;gi<lines.length;gi++){
      var g=lines[gi-1].y-lines[gi].y;
      if(g>bodySize*0.9&&g<bodySize*2.2&&
         Math.abs(lines[gi].size-bodySize)<=bodySize*0.2)gapRatios.push(g/bodySize);
    }
  });
  gapRatios.sort(function(a,b){return a-b;});
  var lineRatio=gapRatios.length?percentile(gapRatios,0.5):1.3;
  lineRatio=Math.min(1.6,Math.max(1.05,Math.round(lineRatio*100)/100));
  /* Repeated headers/footers: same line (digits normalised) in the
     top/bottom margin zone on at least half the pages. They move into
     real Word header/footer parts instead of the body. */
  /* Repetition is counted per segment, not per whole line: a footer
     like "Page | 1   Solved by: …   Website: …" is three segments
     whose page-number segment changes every page, so the whole line
     never repeats verbatim — its segments (digits normalised) do. */
  var counts={},removed=0;
  function norm(t){return t.toLowerCase().replace(/\d+/g,"#").replace(/\s+/g," ").trim();}
  function inMargin(l,h){return l.y>h*0.9||l.y<h*0.09;}
  function lineSegments(l){return l.segments&&l.segments.length?l.segments:
    [{text:l.text,x0:l.x0,xEnd:l.xEnd,size:l.size,family:l.family,boldRatio:l.boldRatio,runs:l.runs}];}
  pageLines.forEach(function(lines,pi){
    var seen={};
    lines.forEach(function(l){
      if(!inMargin(l,dims[pi].h))return;
      lineSegments(l).forEach(function(s){
        var n=norm(s.text);if(!seen[n]){seen[n]=1;counts[n]=(counts[n]||0)+1;}
      });
    });
  });
  var threshold=pageLines.length>=3?Math.ceil(pageLines.length*0.5):
                pageLines.length===2?2:Infinity;
  function isRepeatedSeg(s){
    if(counts[norm(s.text)]<threshold)return false;
    /* A large numbered line in the top zone is a repeated page heading
       ("Assignment answer page 1/2/3"), not a header. */
    if(s.size>bodySize*1.15&&/\d/.test(s.text)&&!/^\s*page\s*[|:.\-]?\s*\d{1,4}\s*$/i.test(s.text))return false;
    return true;
  }
  function segAlign(s,pw,segCount){
    var cx=(s.x0+s.xEnd)/2;
    if(segCount<=1)
      return Math.abs(cx-pw/2)<pw*0.14?"center":(cx>pw*0.72?"right":"left");
    if(s.x0<pw*0.18&&cx<pw*0.42)return"left";
    if(s.xEnd>pw*0.82&&cx>pw*0.58)return"right";
    return cx<pw*0.36?"left":(cx>pw*0.64?"right":"center");
  }
  /* Representative header/footer lines: margin lines carrying repeated
     segments, clustered by y (one entry per visual line, the version
     with the most repeated segments wins), top line first. */
  function zoneLines(top){
    var entries=[];
    pageLines.forEach(function(lines,pi){
      lines.forEach(function(l){
        if(!inMargin(l,dims[pi].h))return;
        if(top!==(l.y>dims[pi].h*0.9))return;
        var segs=lineSegments(l).filter(isRepeatedSeg);
        if(!segs.length)return;
        entries.push({y:l.y,pageW:dims[pi].w,segs:segs});
      });
    });
    entries.sort(function(a,b){return b.y-a.y;});
    var clusters=[];
    entries.forEach(function(e){
      var c=null;
      for(var i=0;i<clusters.length;i++)
        if(Math.abs(clusters[i].y-e.y)<=8){c=clusters[i];break;}
      if(!c){c={y:e.y,best:e};clusters.push(c);}
      else if(e.segs.length>c.best.segs.length)c.best=e;
    });
    return clusters.slice(0,4).map(function(c){
      var e=c.best;
      var mapped=e.segs.map(function(s){
        return{text:s.text,size:s.size,family:s.family,
          bold:s.boldRatio>0.6,align:segAlign(s,e.pageW,e.segs.length)};
      });
      var merged=[];
      mapped.forEach(function(s){
        var last=merged[merged.length-1];
        if(last&&last.align===s.align)last.text+=" "+s.text;
        else merged.push(s);
      });
      return{y:e.y,segments:merged};
    });
  }
  /* Page setup + margins from the dominant page size and text bounds. */
  var pageW=dims[0]?dims[0].w:595,pageH=dims[0]?dims[0].h:842;
  var lefts=[],rights=[],tops=[],bottoms=[];
  pageLines.forEach(function(lines,pi){
    var body=lines.filter(function(l){return !inMargin(l,dims[pi].h)&&
      Math.abs(l.size-bodySize)<=bodySize*0.35;});
    if(body.length<3)return;
    lefts.push(percentile(body.map(function(l){return l.x0;}).sort(function(a,b){return a-b;}),0.1));
    rights.push(dims[pi].w-percentile(body.map(function(l){return l.xEnd;}).sort(function(a,b){return a-b;}),0.9));
    tops.push(dims[pi].h-Math.max.apply(null,body.map(function(l){return l.y+l.size;})));
    bottoms.push(Math.min.apply(null,body.map(function(l){return l.y;})));
  });
  function medianClamp(arr,def,lo,hi){
    if(!arr.length)return def;
    arr.sort(function(a,b){return a-b;});
    return Math.min(hi,Math.max(lo,percentile(arr,0.5)));
  }
  var pages=pageLines.map(function(lines,pi){
    var kept=[];
    lines.forEach(function(l){
      if(!inMargin(l,dims[pi].h)){kept.push(l);return;}
      /* Drop repeated header/footer segments (and bare page numbers)
         from the body; keep any non-repeated segment of the line. */
      var segs=lineSegments(l).filter(function(s){
        if(isRepeatedSeg(s)||/^(page\s*)?\d{1,4}$/i.test(s.text)){removed++;return false;}
        return true;
      });
      if(!segs.length)return;
      if(segs.length===lineSegments(l).length){kept.push(l);return;}
      var runs=[];
      segs.forEach(function(s,i){
        if(i)runs.push({text:" ",bold:false,italic:false});
        (s.runs||[{text:s.text,bold:false,italic:false}]).forEach(function(r){runs.push(r);});
      });
      kept.push({y:l.y,x0:segs[0].x0,xEnd:segs[segs.length-1].xEnd,size:l.size,
        text:segs.map(function(s){return s.text;}).join(" "),runs:runs,
        family:l.family,segments:segs,boldRatio:l.boldRatio});
    });
    var blocks=linesToBlocks(kept,dims[pi].w,bodySize);
    /* Splice images in at their vertical position on the page. */
    var imgs=pageImages[pi].slice().sort(function(a,b){return b.centerY-a.centerY;});
    imgs.forEach(function(im){
      var at=blocks.length;
      for(var bi=0;bi<blocks.length;bi++){
        if(blocks[bi].type!=="img"&&typeof blocks[bi].y==="number"&&blocks[bi].y<im.centerY){at=bi;break;}
      }
      blocks.splice(at,0,im);
    });
    return blocks;
  });
  /* Heading sizes actually seen, per level. */
  var hSizes={1:[],2:[]};
  pages.forEach(function(blocks){blocks.forEach(function(b){
    if(b.type==="h"&&b.size)hSizes[b.level===1?1:2].push(b.size);
  });});
  function medianOr(arr,def){
    if(!arr.length)return def;
    arr.sort(function(a,b){return a-b;});return percentile(arr,0.5);
  }
  pages.meta={
    bodyFamily:bodyFamily,bodySize:bodySize,lineRatio:lineRatio,
    pageW:pageW,pageH:pageH,
    margins:{left:medianClamp(lefts,72,36,90),right:medianClamp(rights,72,36,90),
      top:medianClamp(tops,48,36,54),bottom:medianClamp(bottoms,42,30,48)},
    header:zoneLines(true),footer:zoneLines(false),
    heading1Size:medianOr(hSizes[1],bodySize*1.5),
    heading2Size:medianOr(hSizes[2],bodySize*1.25)
  };
  pages.removedHeaderFooter=removed;
  return pages;
}
function pagesCharCount(pages){
  return pages.reduce(function(a,pg){return a+pg.reduce(function(b,bl){return b+bl.text.length;},0);},0);
}
async function ocrPages(root,bytes){
  await loadScript("/vendor/tesseract.min.js");
  busy(root,"Loading OCR engine (about 7 MB, first time only)…");
  var canvases=await renderPdfPages(bytes,2.5,function(i,n){busy(root,"Rendering page "+i+" of "+n+" for OCR…");});
  if(canvases.length>50)throw new Error("OCR here is limited to 50 pages per PDF (yours has "+canvases.length+") so your browser does not freeze. Split the PDF first, then OCR each part.");
  var worker;
  try{
    worker=await Tesseract.createWorker("eng",1,{
      workerPath:"/vendor/ocr-worker.js",
      corePath:"/vendor/tesseract-core-lstm.wasm.js",
      langPath:"/vendor",cacheMethod:"none",gzip:true,
      logger:function(m){if(m.status==="recognizing text")busy(root,"OCR reading text… "+Math.round(m.progress*100)+"% (this page)");}});
  }catch(e){throw new Error("The OCR engine could not start in this browser. Try a recent Chrome, Edge, Firefox or Safari.");}
  var pages=[];
  try{
    for(var i=0;i<canvases.length;i++){
      busy(root,"OCR page "+(i+1)+" of "+canvases.length+"… scanned pages take a few seconds each.");
      var blob=await canvasBlob(canvases[i],"image/png");
      var res=await worker.recognize(blob);
      var text=(res.data.text||"").trim();
      var blocks=text.split(/\n\s*\n/).map(function(t){return{type:"p",text:t.replace(/\s*\n\s*/g," ").trim()};}).filter(function(b){return b.text;});
      pages.push(blocks);
    }
  }finally{try{await worker.terminate();}catch(e){}}
  return pages;
}
function xmlEsc(t){return String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}
function docxRunXml(r,meta,blockSize){
  var rPr="";
  var fam=r.family&&r.family!==meta.bodyFamily?r.family:null;
  var sz=blockSize&&Math.abs(blockSize-meta.bodySize)>0.6?Math.round(blockSize*2):null;
  if(r.bold||r.italic||fam||sz){
    rPr="<w:rPr>"+
      (fam?'<w:rFonts w:ascii="'+xmlEsc(fam)+'" w:hAnsi="'+xmlEsc(fam)+'"/>':"")+
      (r.bold?"<w:b/>":"")+(r.italic?"<w:i/>":"")+
      (sz?'<w:sz w:val="'+sz+'"/><w:szCs w:val="'+sz+'"/>':"")+"</w:rPr>";
  }
  return "<w:r>"+rPr+'<w:t xml:space="preserve">'+xmlEsc(r.text)+"</w:t></w:r>";
}
function headerFooterXml(kind,lines,meta){
  var textWidthPt=Math.max(200,(meta.pageW||595)-
    ((meta.margins&&meta.margins.left)||72)-((meta.margins&&meta.margins.right)||72));
  function segRuns(seg){
    var text=seg.text||"";
    var rPr='<w:rPr><w:rFonts w:ascii="'+xmlEsc(seg.family||meta.bodyFamily)+
      '" w:hAnsi="'+xmlEsc(seg.family||meta.bodyFamily)+'"/>'+
      (seg.bold?"<w:b/>":"")+'<w:sz w:val="'+Math.round((seg.size||meta.bodySize)*2)+'"/></w:rPr>';
    function run(t){return t?"<w:r>"+rPr+'<w:t xml:space="preserve">'+xmlEsc(t)+"</w:t></w:r>":"";}
    /* Real PAGE field wherever the number sits: "Page | 3", "Page 3 of 9",
       "3" alone, or a number followed by more footer text. Only the
       digits are replaced; surrounding text is kept as-is. */
    var m=text.match(/\bpage\s*[|:.\-]?\s*(\d{1,4})\b/i)||
          text.match(/^\s*(\d{1,4})\s*$/);
    if(!m)return run(text);
    var digitAt=m.index+m[0].lastIndexOf(m[1]);
    return run(text.slice(0,digitAt))+
      "<w:r>"+rPr+'<w:fldChar w:fldCharType="begin"/></w:r>'+
      "<w:r>"+rPr+'<w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>'+
      "<w:r>"+rPr+'<w:fldChar w:fldCharType="separate"/></w:r>'+
      run(m[1])+
      "<w:r>"+rPr+'<w:fldChar w:fldCharType="end"/></w:r>'+
      run(text.slice(digitAt+m[1].length));
  }
  var body=lines.map(function(l){
    /* Accept both the segment shape and the old flat line shape. */
    var segs=l.segments&&l.segments.length?l.segments:
      [{text:l.text,size:l.size,family:l.family,bold:l.bold,align:l.align||"center"}];
    var spacing='<w:spacing w:after="0" w:line="240" w:lineRule="auto"/>';
    if(segs.length<=1){
      return '<w:p><w:pPr>'+spacing+'<w:jc w:val="'+(segs[0].align||"center")+
        '"/></w:pPr>'+segRuns(segs[0])+"</w:p>";
    }
    /* Left/center/right segments on one line via tab stops, the way
       Word itself lays out such footers — not one merged line. */
    var rank={left:0,center:1,right:2};
    var ordered=segs.slice().sort(function(a,b){
      return (rank[a.align||"left"]-rank[b.align||"left"]);
    });
    var runs="",pos=0;
    ordered.forEach(function(seg){
      var r=rank[seg.align||"left"];
      if(runs&&pos===r)runs+="<w:r><w:t xml:space=\"preserve\"> </w:t></w:r>";
      while(pos<r){runs+="<w:r><w:tab/></w:r>";pos++;}
      runs+=segRuns(seg);
      if(pos===r&&r<2)pos=r; /* next segment tabs from here */
    });
    return '<w:p><w:pPr><w:tabs>'+
      '<w:tab w:val="center" w:pos="'+Math.round(textWidthPt*10)+'"/>'+
      '<w:tab w:val="right" w:pos="'+Math.round(textWidthPt*20)+'"/>'+
      "</w:tabs>"+spacing+'<w:jc w:val="left"/></w:pPr>'+runs+"</w:p>";
  }).join("");
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    "<w:"+kind+' xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'+
    (body||"<w:p/>")+"</w:"+kind+">";
}

function makeDocx(pages,metaIn){
  var enc=new TextEncoder();
  var meta=metaIn||pages.meta||{};
  meta={
    bodyFamily:meta.bodyFamily||"Calibri",
    bodySize:meta.bodySize||11,
    lineRatio:meta.lineRatio||1.3,
    pageW:meta.pageW||595,pageH:meta.pageH||842,
    margins:meta.margins||{left:72,right:72,top:54,bottom:54},
    header:meta.header||[],footer:meta.footer||[],
    heading1Size:meta.heading1Size||(meta.bodySize||11)*1.5,
    heading2Size:meta.heading2Size||(meta.bodySize||11)*1.25
  };
  var textWidthPt=Math.max(200,meta.pageW-meta.margins.left-meta.margins.right);
  var textHeightPt=Math.max(200,meta.pageH-meta.margins.top-meta.margins.bottom);
  var images=[],body="";
  /* Flatten pages into one continuous flow. A forced break after every
     PDF page left most of a blank page whenever Word's text ran even
     slightly longer than the PDF's, so breaks now happen only around
     image-only pages (cover/scan pages), via pageBreakBefore on the
     following paragraph — never as an empty paragraph. A paragraph
     split across a PDF page boundary is rejoined instead of leaving
     its tail as an orphan paragraph. */
  var flat=[],prevText=null,prevImageOnly=false,started=false;
  pages.forEach(function(blocks){
    var meaningful=blocks.filter(function(b){
      return (b.type==="img"&&b.img&&b.img.data)||(b.text&&b.text.trim());
    }).map(function(b){
      var c={};Object.keys(b).forEach(function(k){c[k]=b[k];});
      if(b.runs)c.runs=b.runs.map(function(r){
        var rc={};Object.keys(r).forEach(function(k){rc[k]=r[k];});return rc;
      });
      return c;
    });
    if(!meaningful.length){prevText=null;prevImageOnly=false;return;}
    /* A full-page render already contains the page's sparse text;
       keeping the extracted text blocks too would duplicate it. */
    var fullPageImg=meaningful.filter(function(b){return b.type==="img"&&b.fullPage&&b.rendered;});
    if(fullPageImg.length)meaningful=fullPageImg.slice(0,1);
    var imageOnly=meaningful.every(function(b){return b.type==="img";});
    var first=meaningful[0];
    if(!imageOnly&&prevText&&first.type==="p"&&first.align!=="center"&&
       /^[a-z,;:)\]]/.test(first.text.trim())&&
       !/[.!?]["”’)\]]*$/.test(prevText.text.trim())&&
       (!first.size||!prevText.size||Math.abs(first.size-prevText.size)<=1.5)){
      if(!first.runs||!first.runs.length)
        first.runs=[{text:first.text,bold:false,italic:false}];
      if(!prevText.runs||!prevText.runs.length)
        prevText.runs=[{text:prevText.text,bold:false,italic:false}];
      appendLine(prevText,first);
      meaningful.shift();
    }
    var imgScale=1;
    if(imageOnly){
      var totalH=meaningful.reduce(function(a,b){
        var w=Math.min(b.img.wPt,textWidthPt);
        return a+b.img.hPt*(w/b.img.wPt);
      },0);
      if(totalH>textHeightPt*0.96)imgScale=(textHeightPt*0.96)/totalH;
    }
    var breakBefore=started&&(imageOnly||prevImageOnly);
    meaningful.forEach(function(b,bi){
      flat.push({b:b,breakBefore:bi===0&&breakBefore,
        imageOnlyPage:imageOnly,imgScale:imgScale});
    });
    if(meaningful.length)started=true;
    prevImageOnly=imageOnly;
    var textBlocks=meaningful.filter(function(b){return b.type!=="img";});
    if(textBlocks.length)prevText=textBlocks[textBlocks.length-1];
    else if(imageOnly)prevText=null;
  });
  flat.forEach(function(entry){
    var b=entry.b,imgScale=entry.imgScale;
    var pb=entry.breakBefore?"<w:pageBreakBefore/>":"";
      if(b.type==="img"&&b.img&&b.img.data){
        var idx=images.length;images.push(b.img);
        var maxH=entry.imageOnlyPage?textHeightPt*0.96:textHeightPt;
        var wPt=Math.min(b.img.wPt,textWidthPt)*imgScale;
        var hPt=b.img.hPt*(wPt/b.img.wPt);
        if(hPt>maxH){hPt=maxH;wPt=b.img.wPt*(hPt/b.img.hPt);}
        var cx=Math.round(wPt*12700),cy=Math.round(hPt*12700);
        body+='<w:p><w:pPr>'+pb+'<w:jc w:val="center"/><w:spacing w:before="'+
          (entry.imageOnlyPage?0:60)+'" w:after="'+(entry.imageOnlyPage?0:120)+
          '" w:line="240" w:lineRule="auto"/></w:pPr>'+
          "<w:r><w:drawing>"+
          '<wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0">'+
          '<wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="'+(idx+1)+'" name="Image '+(idx+1)+'"/>'+
          '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">'+
          '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'+
          '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">'+
          '<pic:nvPicPr><pic:cNvPr id="'+(idx+1)+'" name="image'+(idx+1)+'.png"/><pic:cNvPicPr/></pic:nvPicPr>'+
          '<pic:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="rIdImg'+(idx+1)+'"/>'+
          "<a:stretch><a:fillRect/></a:stretch></pic:blipFill>"+
          '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm>'+
          '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>'+
          "</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>";
        return;
      }
      var pPr="";
      if(b.type==="h"){
        pPr='<w:pPr><w:pStyle w:val="Heading'+(b.level===1?1:2)+'"/>'+pb+
          '<w:keepNext/><w:jc w:val="'+(b.align==="center"?"center":"left")+'"/></w:pPr>';
      }else if(b.type==="li"){
        pPr='<w:pPr><w:pStyle w:val="BodyText"/>'+pb+'<w:ind w:left="360" w:hanging="180"/>'+
          '<w:jc w:val="'+(b.align==="center"?"center":"both")+'"/><w:spacing w:after="60"/></w:pPr>';
      }else{
        pPr='<w:pPr><w:pStyle w:val="BodyText"/>'+pb+
          '<w:jc w:val="'+(b.align==="center"?"center":(b.align==="right"?"right":"both"))+'"/></w:pPr>';
      }
      var runs=(b.runs&&b.runs.length)?b.runs:[{text:b.text,bold:false,italic:false}];
      body+="<w:p>"+pPr+runs.map(function(r){
        return docxRunXml(r,meta,b.type==="h"?null:b.size);
      }).join("")+"</w:p>";
  });
  if(!body)body="<w:p/>";
  var tw=function(pt){return Math.round(pt*20);};
  var sectPr="<w:sectPr>"+
    (meta.header.length?'<w:headerReference w:type="default" r:id="rIdHeader"/>':"")+
    (meta.footer.length?'<w:footerReference w:type="default" r:id="rIdFooter"/>':"")+
    '<w:pgSz w:w="'+tw(meta.pageW)+'" w:h="'+tw(meta.pageH)+'"/>'+
    '<w:pgMar w:top="'+tw(meta.margins.top)+'" w:bottom="'+tw(meta.margins.bottom)+
    '" w:left="'+tw(meta.margins.left)+'" w:right="'+tw(meta.margins.right)+
    '" w:header="360" w:footer="360"/></w:sectPr>';
  var documentXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '+
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>'+
    body+sectPr+"</w:body></w:document>";
  var fam=xmlEsc(meta.bodyFamily),szHalf=Math.round(meta.bodySize*2);
  var lineTwips=Math.min(360,Math.max(240,Math.round(meta.lineRatio*185)));
  var stylesXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'+
    '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="'+fam+'" w:hAnsi="'+fam+
    '" w:eastAsia="'+fam+'" w:cs="'+fam+'"/><w:sz w:val="'+szHalf+'"/><w:szCs w:val="'+szHalf+
    '"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="60" w:line="'+lineTwips+
    '" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>'+
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/>'+
    '<w:qFormat/><w:pPr><w:jc w:val="both"/><w:spacing w:after="60" w:line="'+lineTwips+
    '" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="'+fam+'" w:hAnsi="'+fam+
    '"/><w:sz w:val="'+szHalf+'"/></w:rPr></w:style>'+
    '<w:style w:type="paragraph" w:styleId="BodyText"><w:name w:val="Body Text"/>'+
    '<w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:jc w:val="both"/>'+
    '<w:spacing w:after="60" w:line="'+lineTwips+'" w:lineRule="auto"/></w:pPr>'+
    '<w:rPr><w:rFonts w:ascii="'+fam+'" w:hAnsi="'+fam+'"/><w:sz w:val="'+szHalf+'"/></w:rPr></w:style>'+
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/>'+
    '<w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:jc w:val="left"/>'+
    '<w:spacing w:before="180" w:after="80" w:line="260" w:lineRule="auto"/>'+
    '<w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:rFonts w:ascii="'+fam+'" w:hAnsi="'+fam+
    '"/><w:b/><w:sz w:val="'+Math.round(meta.heading1Size*2)+'"/></w:rPr></w:style>'+
    '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/>'+
    '<w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:jc w:val="left"/>'+
    '<w:spacing w:before="140" w:after="60" w:line="260" w:lineRule="auto"/>'+
    '<w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:rFonts w:ascii="'+fam+'" w:hAnsi="'+fam+
    '"/><w:b/><w:sz w:val="'+Math.round(meta.heading2Size*2)+'"/></w:rPr></w:style></w:styles>';
  var contentTypes='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
    '<Default Extension="xml" ContentType="application/xml"/>'+
    (images.length?'<Default Extension="png" ContentType="image/png"/>':"")+
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'+
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'+
    (meta.header.length?'<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>':"")+
    (meta.footer.length?'<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>':"")+
    "</Types>";
  var rels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
  var docRels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'+
    (meta.header.length?'<Relationship Id="rIdHeader" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>':"")+
    (meta.footer.length?'<Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>':"")+
    images.map(function(im,i){
      return '<Relationship Id="rIdImg'+(i+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image'+(i+1)+'.png"/>';
    }).join("")+"</Relationships>";
  var files=[
    {name:"[Content_Types].xml",data:enc.encode(contentTypes)},
    {name:"_rels/.rels",data:enc.encode(rels)},
    {name:"word/document.xml",data:enc.encode(documentXml)},
    {name:"word/styles.xml",data:enc.encode(stylesXml)},
    {name:"word/_rels/document.xml.rels",data:enc.encode(docRels)}
  ];
  if(meta.header.length)files.push({name:"word/header1.xml",data:enc.encode(headerFooterXml("hdr",meta.header,meta))});
  if(meta.footer.length)files.push({name:"word/footer1.xml",data:enc.encode(headerFooterXml("ftr",meta.footer,meta))});
  images.forEach(function(im,i){files.push({name:"word/media/image"+(i+1)+".png",data:im.data});});
  return makeZip(files);
}
function pagesToPlainText(pages){
  return pages.map(function(blocks){return blocks.filter(function(b){return b.text;}).map(function(b){return b.text;}).join("\n\n");}).join("\n\n--- Page break ---\n\n");
}
async function getPdfPagesWithOcr(root,f,forceOcr){
  var bytes=await checkPdf(f);
  if(forceOcr)return{pages:await ocrPages(root,bytes),usedOcr:true};
  busy(root,"Reading the PDF text…");
  var pages=await extractTextPages(bytes,function(i,n){busy(root,"Reading page "+i+" of "+n+"…");});
  if(pagesCharCount(pages)<Math.max(20,pages.length*20)){
    busy(root,"This looks like a scanned PDF (no text layer), so OCR will read it instead…");
    return{pages:await ocrPages(root,bytes),usedOcr:true};
  }
  return{pages:pages,usedOcr:false,meta:pages.meta,removedHeaderFooter:pages.removedHeaderFooter||0};
}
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
      imgEl.src=img.toDataURL("image/png");imgEl.alt="Image to crop";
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
