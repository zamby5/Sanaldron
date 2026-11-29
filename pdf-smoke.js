require('fake-indexeddb/auto');var fs=require('fs'),{JSDOM}=require('jsdom');
var h=fs.readFileSync('index.html','utf8'),m=h.match(/<script id="imar-pdf-addon2">([\s\S]*?)<\/script>/)[1];
function run(withRec){return new Promise(function(done){
  var dom=new JSDOM('<body></body>',{runScripts:'outside-only',url:'http://localhost/'}),w=dom.window,log=[];
  w.indexedDB=global.indexedDB;w.parcels=[{id:'p1'}];w.selId='p1';w.ntf=function(x){log.push('ntf:'+x);};
  w.html2canvas=function(el){return Promise.resolve({toDataURL:function(){return 'data:image/jpeg;base64,AAAA';}});};
  function J(){this.save=function(){log.push('save');};this.addPage=function(){log.push('addPage');};this.addImage=function(){log.push('addImage');};}
  w.jspdf={jsPDF:J};
  w.doPDF=async function(){var d=new w.jspdf.jsPDF();log.push('ana-sayfalar');d.save();};
  function put(k,v){return new Promise(function(ok){var rq=indexedDB.open('imar3d',1);rq.onupgradeneeded=function(){rq.result.createObjectStore('sonuc');};rq.onsuccess=function(){var tx=rq.result.transaction('sonuc','readwrite');tx.objectStore('sonuc').put(v,k);tx.oncomplete=function(){rq.result.close();ok();};};});}
  (async function(){
    if(withRec){await put('ek:p1',{t:Date.now(),onayli:true,belge:{ad:'İmar durumu · Muratpaşa',tarih:'2026-11-01'},plan:{ozet:['TAKS: 0.3'],alintilar:['TAKS=0,30']},kot:{yolKotu:100,sifirKotu:100.5,hmaxBaz:'yol',noktalar:[{no:1,kot:100}],egimBelge:11,egimDem:3,egimHorn:4,egimKaynak:'belge'},kesit:'data:image/jpeg;base64,AAAA',cevre:'data:image/jpeg;base64,AAAA',poi:[{ad:'Hastane',kat:'Hastane',mesafeM:3000,sureDk:6,rotaTipi:'araç',kaynak:'OSM · OSRM süre'}]});}
    w.eval(m);await w.doPDF();done(log);})();});}
(async function(){var a=await run(false),b=await run(true),rows=[];
 function t(x,y){rows.push('| '+x+' | '+(y?'GEÇTİ':'KALDI')+' |');}
 t('Kayıt yoksa PDF hiç değişmez (ek sayfa yok): '+a.join(','),a.join(',')==='ana-sayfalar,save');
 t('Kayıt varsa ana sayfalardan SONRA 2 ek sayfa, sonra kaydet: '+b.join(','),b.join(',')==='ana-sayfalar,addPage,addImage,addPage,addImage,save');
 console.log('| Test | Sonuç |\n|---|---|\n'+rows.join('\n'));})();
