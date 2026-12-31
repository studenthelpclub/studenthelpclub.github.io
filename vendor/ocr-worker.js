/* SHC Tools OCR worker wrapper: serves the self-hosted English traineddata
   (base64 in eng-traineddata.js) to Tesseract.js so nothing is fetched from a CDN. */
importScripts("/vendor/eng-traineddata.js");
(function(){
  var realFetch=self.fetch.bind(self);
  self.fetch=function(url,opts){
    if(typeof url==="string"&&url.indexOf("eng.traineddata")>=0){
      var b64=self.__ENG_TRAINEDDATA_GZ_B64,bin=atob(b64),bytes=new Uint8Array(bin.length);
      for(var i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
      return Promise.resolve(new Response(bytes,{status:200,headers:{"Content-Type":"application/octet-stream"}}));
    }
    return realFetch(url,opts);
  };
})();
importScripts("/vendor/tesseract-worker.min.js");
