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
  var blob=makeDocx(r.pages);
  download(new Blob([blob],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"}),baseName(f.name)+".docx");
  ok(root,"<p><strong>Done.</strong> "+r.pages.length+" page"+(r.pages.length===1?"":"s")+" converted to Word (.docx)"+(r.usedOcr?" using OCR":" from the PDF text layer")+(r.removedHeaderFooter?". Repeated page headers/footers were removed":"")+". Headings and paragraphs are preserved; complex tables and exact layout are simplified — check the document before sharing.</p>");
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
function itemsToLines(items,fontNames){
  fontNames=fontNames||{};
  var parts=[];
  (items||[]).forEach(function(it){
    if(!it||typeof it.str!=="string"||it.str==="")return;
    var t=it.transform||[1,0,0,1,0,0];
    var size=Math.sqrt(t[2]*t[2]+t[3]*t[3])||it.height||10;
    var fname=fontNames[it.fontName]||it.fontName||"";
    parts.push({x:t[4],y:t[5],w:it.width||0,size:size,text:it.str,
      bold:isBoldFont(fname),italic:isItalicFont(fname),eol:!!it.hasEOL});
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
  var out=[];
  lines.forEach(function(l){
    l.parts.sort(function(a,b){return a.x-b.x;});
    var runs=[],prev=null,chars=0,boldChars=0,sizeChars=0,x0=null,xEnd=0;
    function pushRun(text,bold,italic){
      if(!text)return;
      var last=runs[runs.length-1];
      if(last&&last.bold===bold&&last.italic===italic)last.text+=text;
      else runs.push({text:text,bold:bold,italic:italic});
    }
    l.parts.forEach(function(p){
      var isSpace=!p.text.trim();
      if(prev&&!isSpace&&prev.text.trim()){
        var gap=p.x-(prev.x+prev.w);
        var prevEndsSpace=/\s$/.test(prev.text),startsSpace=/^\s/.test(p.text);
        if(!prevEndsSpace&&!startsSpace){
          if(gap>p.size*2.4)pushRun("   ",false,false);
          else if(gap>p.size*0.12)pushRun(" ",false,false);
        }
      }
      pushRun(p.text,p.bold,p.italic);
      if(!isSpace){
        if(x0===null)x0=p.x;
        xEnd=Math.max(xEnd,p.x+p.w);
        chars+=p.text.trim().length;
        if(p.bold)boldChars+=p.text.trim().length;
        sizeChars+=p.size*p.text.trim().length;
      }
      prev=p;
    });
    var text=cleanLineText(runs.map(function(r){return r.text;}).join(""));
    if(!text)return;
    /* Re-clean runs; if they no longer add up to the line text, fall back
       to one run carrying the line's majority style. */
    var cleaned=runs.map(function(r){return{text:r.text.replace(/\s+/g," ")
        .replace(/\s+([,.;:!?%])/g,"$1").replace(/\s+([)\]}])/g,"$1")
        .replace(/([(\[{])\s+/g,"$1"),bold:r.bold,italic:r.italic};})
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
      cleaned=[{text:text,bold:chars>0&&boldChars/chars>0.6,italic:false}];
    out.push({y:l.y,x0:x0===null?0:x0,xEnd:xEnd,
      size:chars?sizeChars/chars:l.size,text:text,runs:cleaned,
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
    if(last&&last.bold===r.bold&&last.italic===r.italic)last.text+=r.text;
    else block.runs.push({text:r.text,bold:r.bold,italic:r.italic});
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
        appendLine(lastB,l);
      }else{
        blocks.push({type:"h",level:l.size>=bodySize*1.4?1:2,text:l.text,runs:l.runs.slice()});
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
      cur={type:isList?"li":"p",size:l.size,text:l.text,runs:l.runs.slice()};
    }else appendLine(cur,l);
    prev=l;
  });
  flush();
  blocks.forEach(function(b){delete b.size;});
  return blocks;
}
async function extractTextPages(bytes,onPage){
  var pdf=await openPdfJs(bytes);
  if(pdf.numPages>MAX_PAGES)throw new Error("This PDF has "+pdf.numPages+" pages. The limit here is "+MAX_PAGES+" pages.");
  var pageLines=[],dims=[],sizeChars={};
  for(var i=1;i<=pdf.numPages;i++){
    var page=await pdf.getPage(i),tc=await page.getTextContent();
    var vp=page.getViewport({scale:1});
    dims.push({w:vp.width,h:vp.height});
    /* Real font names (for bold/italic) live on the loaded font objects. */
    var fontNames={};
    try{
      if(tc.items.length)await page.getOperatorList();
      tc.items.forEach(function(it){
        if(it.fontName&&!(it.fontName in fontNames)){
          try{var f=page.commonObjs.get(it.fontName);fontNames[it.fontName]=(f&&f.name)||"";}
          catch(e){fontNames[it.fontName]="";}
        }
      });
    }catch(e){/* bold detection is best-effort */}
    var lines=itemsToLines(tc.items,fontNames);
    lines.forEach(function(l){
      var k=Math.round(l.size*2)/2;
      sizeChars[k]=(sizeChars[k]||0)+l.text.length;
    });
    pageLines.push(lines);
    try{page.cleanup();}catch(e){}
    if(onPage)onPage(i,pdf.numPages);
  }
  var bodySize=11,best=0;
  Object.keys(sizeChars).forEach(function(k){
    if(sizeChars[k]>best){best=sizeChars[k];bodySize=parseFloat(k);}
  });
  /* Drop repeated headers/footers: same line (digits normalised) in the
     top/bottom margin zone on at least half the pages. */
  var counts={},removed=0;
  function norm(t){return t.toLowerCase().replace(/\d+/g,"#").replace(/\s+/g," ").trim();}
  function inMargin(l,h){return l.y>h*0.9||l.y<h*0.09;}
  pageLines.forEach(function(lines,pi){
    var seen={};
    lines.forEach(function(l){
      if(inMargin(l,dims[pi].h)){var n=norm(l.text);if(!seen[n]){seen[n]=1;counts[n]=(counts[n]||0)+1;}}
    });
  });
  var threshold=pageLines.length>=3?Math.ceil(pageLines.length*0.5):
                pageLines.length===2?2:Infinity;
  var pages=pageLines.map(function(lines,pi){
    var kept=lines.filter(function(l){
      if(!inMargin(l,dims[pi].h))return true;
      if(counts[norm(l.text)]>=threshold){removed++;return false;}
      if(/^(page\s*)?\d{1,4}$/i.test(l.text)){removed++;return false;}
      return true;
    });
    return linesToBlocks(kept,dims[pi].w,bodySize);
  });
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
function makeDocx(pages){
  var enc=new TextEncoder();
  var body="";
  pages.forEach(function(blocks,pi){
    if(pi>0)body+='<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    if(!blocks.length)body+="<w:p/>";
    blocks.forEach(function(b){
      var pPr="";
      if(b.type==="h")pPr='<w:pPr><w:pStyle w:val="Heading'+(b.level===1?1:2)+'"/></w:pPr>';
      else if(b.type==="li")pPr='<w:pPr><w:ind w:left="360" w:hanging="180"/><w:spacing w:after="60"/></w:pPr>';
      else pPr='<w:pPr><w:spacing w:after="120"/></w:pPr>';
      var runs=(b.runs&&b.runs.length)?b.runs:[{text:b.text,bold:false,italic:false}];
      body+="<w:p>"+pPr+runs.map(function(r){
        var rPr=(r.bold||r.italic)?"<w:rPr>"+(r.bold?"<w:b/>":"")+(r.italic?"<w:i/>":"")+"</w:rPr>":"";
        return "<w:r>"+rPr+'<w:t xml:space="preserve">'+xmlEsc(r.text)+"</w:t></w:r>";
      }).join("")+"</w:p>";
    });
  });
  var documentXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+
    '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:bottom="1440" w:left="1440" w:right="1440"/></w:sectPr></w:body></w:document>';
  var stylesXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'+
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:sz w:val="22"/></w:rPr></w:style>'+
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="240" w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style>'+
    '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="200" w:after="100"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style></w:styles>';
  var contentTypes='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
    '<Default Extension="xml" ContentType="application/xml"/>'+
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'+
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>';
  var rels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
  var docRels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
  return makeZip([
    {name:"[Content_Types].xml",data:enc.encode(contentTypes)},
    {name:"_rels/.rels",data:enc.encode(rels)},
    {name:"word/document.xml",data:enc.encode(documentXml)},
    {name:"word/styles.xml",data:enc.encode(stylesXml)},
    {name:"word/_rels/document.xml.rels",data:enc.encode(docRels)}
  ]);
}
function pagesToPlainText(pages){
  return pages.map(function(blocks){return blocks.map(function(b){return b.text;}).join("\n\n");}).join("\n\n--- Page break ---\n\n");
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
  return{pages:pages,usedOcr:false,removedHeaderFooter:pages.removedHeaderFooter||0};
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
