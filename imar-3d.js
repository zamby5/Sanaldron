/* imar-3d.js — İmar / Bina Oturumu modülü. dp-3d.js (MapLibre) üzerine eklenti; imar-engine.js hesap motorunu kullanır.
   Veri sırası: elle giriş / onaylı AI çıkarımı → hesap → 3B bina, 360° tur, POI, açı yakalama, PDF. Hiçbir değer uydurulmaz. */
(function(){'use strict';
var E=window.IMAR_ENGINE,EMPTY={type:'FeatureCollection',features:[]};
var S={F:{},front:null,res:null,pois:[],topo:null,quotes:[],alerts:[],conf:[],imgs:[],strip:[],kesit:null,V:{},playing:false,m:null,cache:{}};
var DISC='Örnek yapılaşma simülasyonudur · Bağlayıcı değildir · Resmî imar durumu belgesi esastır';
var PDFJS='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',PDFW='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
function $(i){return document.getElementById(i);}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function lsGet(k,fb){try{var v=localStorage.getItem(k);return v!==null?v:(fb||'');}catch(e){return fb||'';}}
function say(t){var e=$('imMsg'),g=$('imToast');if(e)e.textContent=t||'';if(g)g.textContent=t||'';}
function ease(x){x=Math.max(0,Math.min(1,x));return x<.5?2*x*x:1-Math.pow(-2*x+2,2)/2;}
function lerp(a,b,t){return a+(b-a)*t;}
function fmt(n,d){return (typeof n==='number'&&isFinite(n))?n.toLocaleString('tr-TR',{maximumFractionDigits:d==null?1:d}):'—';}
/* ── Alan tanımları ── */
var FLD=[['belediye','Belediye','t'],['tarih','Belge tarihi','t'],['no','Belge no','t'],['planFonk','Plan fonksiyonu','t'],['nizam','Yapılaşma nizamı','s:Ayrık|Bitişik|Blok'],
 ['alan','Parsel alanı (m², tapu)','n'],['taks','TAKS','n'],['kaks','KAKS (Emsal)','n'],['hmax','Hmax (m)','n'],['katAdedi','Kat adedi','n'],['katYuk','Kat yüksekliği (m)','n'],['blok','Blok sayısı','n'],['bb','Toplam bağımsız bölüm (BB)','n'],['bbBrut','Ort. BB brüt alanı (m², isteğe bağlı)','n'],['blokAralik','Bloklar arası mesafe (m)','n'],
 ['cekOn','Ön çekme (m)','n'],['cekYan','Yan çekme (m)','n'],['cekArka','Arka çekme (m)','n'],
 ['yolKotu','Yol kotu (m)','n'],['arkaKotu','Arka kenar kotu (m)','n'],['sifirKotu','±0,00 kotu (m)','n'],['hmaxBaz','Hmax ölçüm tabanı','s:Yol kotu|Doğal zemin']];
var NAMES={};FLD.forEach(function(f){NAMES[f[0]]=f[1];});
function setF(k,v,src,txt){S.F[k]={v:v,src:src,ok:src!=='ai',txt:txt||''};}
var TH={alan:1,yolKotu:1,arkaKotu:1,sifirKotu:1};
function nv(k){var f=S.F[k];if(!f||f.v===''||f.v==null)return null;var n=E.trNum(f.v,!TH[k]);return isFinite(n)?n:null;}
function tv(k){var f=S.F[k];return f&&f.v!=null&&f.v!==''?String(f.v):'';}
function cur(){return (window.DP&&DP.cur&&DP.cur())||null;}
function mainRing(g){if(!g)return null;if(g.type==='Polygon')return g.coordinates[0];if(g.type==='MultiPolygon'){var b=null,ba=-1;g.coordinates.forEach(function(pg){var r=pg[0],a=0;for(var i=0;i<r.length-1;i++)a+=r[i][0]*r[i+1][1]-r[i+1][0]*r[i][1];a=Math.abs(a);if(a>ba){ba=a;b=r;}});return b;}return null;}
function ringOpen(){var p=cur();return p&&p.feature?E.open(mainRing(p.feature.geometry)||[]):[];}
/* ── Panel ── */
function badge(f){if(!f)return '';return f.src==='elle'?'<i class="imB e">✎ elle</i>':f.src==='veri'?'<i class="imB e">📁 parsel verisi</i>':f.src==='varsayim'?'<i class="imB w">⚠ varsayım</i>':(f.ok?'<i class="imB e">🤖 AI · onaylı</i>':'<i class="imB w">🤖 AI · onay bekliyor</i>');}
function rowHtml(f){var k=f[0],o=S.F[k],v=o&&o.v!=null?o.v:'',inp;
  if(f[2].indexOf('s:')===0){inp='<select data-k="'+k+'"><option value=""></option>'+f[2].slice(2).split('|').map(function(x){return '<option'+(x===v?' selected':'')+'>'+x+'</option>';}).join('')+'</select>';}
  else inp='<input data-k="'+k+'" '+(f[2]==='n'?'inputmode="decimal"':'')+' value="'+esc(v)+'">';
  var chk=o&&o.src==='ai'?'<label class="imC"><input type="checkbox" data-ok="'+k+'"'+(o.ok?' checked':'')+'> onay</label>':'';
  var kay=o&&o.txt?'<div class="imK">“'+esc(o.txt)+'”</div>':'';
  return '<div class="imR" id="imR_'+k+'"><span>'+f[1]+'</span>'+inp+'<span class="imBw">'+badge(o)+chk+'</span>'+kay+'</div>';}
function renderForm(){var h=FLD.map(rowHtml).join('');var e=$('imForm');if(e)e.innerHTML=h;}
/* Doğrusal ardışık parçalar (kadastro ara köşeleri) tek kenar olarak gösterilir */
function edgeGroups(){var r=ringOpen();if(r.length<3)return [];var n=r.length,c0=r.reduce(function(a,c){return [a[0]+c[0],a[1]+c[1]];},[0,0]),lng0=c0[0]/n,lat0=c0[1]/n,L=E.toLocal(r,lng0,lat0),G=E.groups(L);
  return G.gi.map(function(o){return {first:o.idx[0],idx:o.idx,len:o.L,n:o.idx.length,mid:E.toLngLat([[o.mx,o.my]],lng0,lat0)[0]};});}
function edgeOptions(){var G=edgeGroups();if(!G.length)return '';
  return '<option value="">— yola cephe kenarını seçin —</option>'+G.map(function(g,i){return '<option value="'+g.first+'"'+(S.front!==null&&g.idx.indexOf(S.front)>=0?' selected':'')+'>Kenar '+(i+1)+' · '+g.len.toFixed(1)+' m'+(g.n>1?' ('+g.n+' parça)':'')+'</option>';}).join('');}
function buildPanel(){if($('imPanel'))return;
  var d=document.createElement('div');d.innerHTML='<button id="imBtn">🏗 İmar</button><div id="imPanel" hidden><div class="imH"><b>🏗 İmar / Bina Oturumu</b><button id="imX">✕</button></div><div id="imToast"></div>'+
  '<div class="imS"><b>1 · Belge yükle (ayrı iki yuva)</b><p class="imN">PDF’in metin katmanı varsa OCR yapılmaz. Fotoğraf/taranmış belge Groq görsel modeline gider; içerik üçüncü taraf buluta iletilir — malik adı, T.C. kimlik no gibi kişisel veriyi kırpın.</p>'+
  '<div class="imSl"><b>A · Çap / İmar durumu belgesi</b><input type="file" id="imFA" accept=".pdf,image/*"><textarea id="imTA" rows="3" placeholder="…veya belge metnini buraya yapıştırın"></textarea><button class="imb" id="imGA">Oku (AI)</button></div>'+
  '<div class="imSl"><b>B · Plan notları</b><input type="file" id="imFB" accept=".pdf,image/*"><textarea id="imTB" rows="3" placeholder="…veya plan notlarını buraya yapıştırın"></textarea><button class="imb" id="imGB">Oku (AI)</button></div></div>'+
  '<div class="imS"><b>2 · Değerler</b><p class="imN">AI’dan gelen her değer onay bekler; belgeyle karşılaştırıp işaretleyin. Elle girdiğiniz değer onaylı sayılır.</p><div id="imForm"></div><button class="imb" id="imPaiy">Yan/arka çekme: P.A.İ.Y. varsayılanı (3 m) uygula</button><p class="imN">Belge "P.A.İ.Y\'ne göre" diyor veya boş bırakıyorsa kullanın. Varsayımdır; belediyeden teyit edin.</p></div>'+
  '<div class="imS"><b>3 · Yola cephe kenarı</b><select id="imEdge"></select></div>'+
  '<div class="imS"><button class="imb p" id="imCalc">Hesapla ve 3B bina oturumunu göster</button><div id="imRes"></div></div>'+
  '<div class="imS"><b>4 · Çıktılar</b><input id="imCta" value="Detaylı bilgi için iletişime geçin" maxlength="80"><div class="imBt"><button class="imb" id="imPlay">▶ Önizle</button><button class="imb" id="imRec">⏺ Videoyu kaydet</button><button class="imb" id="imSnap">📸 Açıları yakala</button><button class="imb" id="imPdf">📄 PDF raporu</button></div><div id="imPoi" class="imN"></div></div>'+
  '<div id="imMsg"></div></div>';
  while(d.firstChild)document.body.appendChild(d.firstChild);
  $('imBtn').onclick=function(){$('imPanel').hidden=!$('imPanel').hidden;S.V.edgeNums=!$('imPanel').hidden&&S.front===null;};
  $('imX').onclick=function(){$('imPanel').hidden=true;S.V.edgeNums=false;};
  var P=$('imPanel');
  P.addEventListener('input',function(e){var k=e.target.getAttribute&&e.target.getAttribute('data-k');if(!k)return;setF(k,e.target.value,'elle');var b=document.querySelector('#imR_'+k+' .imBw');if(b)b.innerHTML=badge(S.F[k]);});
  P.addEventListener('change',function(e){var t=e.target,k=t.getAttribute&&t.getAttribute('data-ok');if(k&&S.F[k]){S.F[k].ok=t.checked;}if(t.id==='imEdge'){S.front=t.value===''?null:parseInt(t.value,10);S.V.edgeNums=S.front===null;showFront();}
    var kk=t.getAttribute&&t.getAttribute('data-k');if(kk&&t.tagName==='SELECT'){setF(kk,t.value,'elle');}});
  $('imGA').onclick=function(){readSlot('A');};$('imGB').onclick=function(){readSlot('B');};
  $('imPaiy').onclick=function(){['cekYan','cekArka'].forEach(function(k){if(nv(k)==null)setF(k,3,'varsayim','P.A.İ.Y. varsayılanı (en az 3,00 m); belediyeden teyit edin');});renderForm();say('⚠ Yan ve arka çekme P.A.İ.Y. varsayılanı (3 m) olarak girildi — VARSAYIMDIR, belediyeden teyit edin.');};
  $('imCalc').onclick=doCompute;$('imPlay').onclick=function(){play(false);};$('imRec').onclick=function(){play(true);};$('imSnap').onclick=captureAll;$('imPdf').onclick=buildPdf;
  renderForm();}
/* ── Belge okuma (PDF metni → metin modeli; fotoğraf/taranmış → görsel model) ── */
function loadScript(u){return new Promise(function(ok,no){if(document.querySelector('script[src="'+u+'"]'))return ok();var s=document.createElement('script');s.src=u;s.onload=ok;s.onerror=function(){no(new Error('Betik yüklenemedi: '+u));};document.head.appendChild(s);});}
function imgToUrl(file,maxD){return new Promise(function(ok,no){var u=URL.createObjectURL(file),im=new Image();im.onload=function(){var k=Math.min(1,maxD/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);ok(c.toDataURL('image/jpeg',0.85));};im.onerror=function(){no(new Error('Görsel okunamadı'));};im.src=u;});}
async function pdfRead(file){await loadScript(PDFJS);window.pdfjsLib.GlobalWorkerOptions.workerSrc=PDFW;var doc=await window.pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise,out='',n=Math.min(doc.numPages,12),i;
  for(i=1;i<=n;i++){var pg=await doc.getPage(i),tc=await pg.getTextContent();out+=tc.items.map(function(x){return x.str;}).join(' ')+'\n';}
  return {text:out,doc:doc};}
async function pdfImgs(doc,max){var o=[],n=Math.min(doc.numPages,max),i;for(i=1;i<=n;i++){var pg=await doc.getPage(i),vp=pg.getViewport({scale:1.6}),c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;await pg.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;o.push(c.toDataURL('image/jpeg',0.8));}return o;}
async function groq(model,messages,json){var key=lsGet('dpg');if(!key){key=(prompt('Groq API anahtarı (gsk_…):')||'').trim();if(!key)throw new Error('Groq anahtarı girilmedi');try{localStorage.setItem('dpg',key);}catch(e){}}
  var body={model:model,messages:messages,temperature:0,max_tokens:2500};if(json)body.response_format={type:'json_object'};
  var r=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+key},body:JSON.stringify(body)}),t=await r.text(),j;
  try{j=JSON.parse(t);}catch(e){throw new Error('Groq yanıtı okunamadı (HTTP '+r.status+')');}
  if(!r.ok)throw new Error((j.error&&j.error.message)||('HTTP '+r.status));return j.choices[0].message.content;}
var SYS='Sen bir imar belgesi okuma yardımcısısın. YALNIZCA geçerli JSON döndür. Belgede AÇIKÇA yazmayan hiçbir değeri tahmin etme; bulunmayan alanı yazma. Her sayısal alan için "kaynakMetin", belgeden AYNEN alınmış, sayıyı içeren kısa parça olmalı. '+
 'Şema: {"alanlar":{"alan":{"deger":sayı,"kaynakMetin":""},"taks":{},"kaks":{},"hmax":{},"katAdedi":{},"katYuk":{},"cekOn":{},"cekYan":{},"cekArka":{},"yolKotu":{},"arkaKotu":{},"sifirKotu":{}},"metinler":{"belediye":{"deger":"","kaynakMetin":""},"tarih":{},"no":{},"planFonk":{},"nizam":{},"hmaxBaz":{}},"alintilar":["belgeden aynen cümle (en çok 3)"],"uyarilar":["belgeden aynen kısıt/uyarı ifadesi (en çok 3)"]}. '+
 'TAKS ve KAKS ondalık sayıdır (0,40 → 0.4); Emsal=KAKS; Hmax ve çekmeler metre; ön bahçe=cekOn, yan bahçe=cekYan, arka bahçe=cekArka; alan parsel alanı m²; hmaxBaz "Yol kotu" veya "Doğal zemin". Yol mesafesi veya ön bahçe=cekOn; saçak seviyesi, maxh veya Hmax=hmax; kat adedi sözcükle yazılmış olabilir (İKİ=2): sayıyı yaz, kaynakMetin sözcüğü aynen içersin. "P.A.İ.Y\'ne göre belirlenecektir" gibi sayı vermeyen ifadelerde değer YAZMA. uyarilar: belgeden aynen alınmış sit/koruma/kontrollü kullanım/yalnızca bilgi amaçlıdır türü kısıt ifadeleri.';
async function askAI(slot,text,imgs){var hint=slot==='A'?'Bu belge çap / imar durumu belgesidir; belge kimliği, çekmeler, kotlar, nizam öncelikli.':'Bu belge plan notlarıdır; TAKS, KAKS, Hmax, kat, çekme ve ilgili cümleler öncelikli.';
  var models=imgs&&imgs.length?[lsGet('dpv')||'qwen/qwen3.8-27b','qwen/qwen3.6-27b']:[lsGet('dpm')||'openai/gpt-oss-120b','openai/gpt-oss-20b'],err=null,i;
  for(i=0;i<models.length;i++){try{var msgs=imgs&&imgs.length?[{role:'system',content:SYS},{role:'user',content:[{type:'text',text:hint+' Görsellerdeki belgeyi oku.'}].concat(imgs.map(function(u){return {type:'image_url',image_url:{url:u}};}))}]:
      [{role:'system',content:SYS},{role:'user',content:hint+'\n\nBELGE METNİ:\n'+text.slice(0,24000)}];
    return await groq(models[i],msgs,!(imgs&&imgs.length));}catch(e){err=e;if(!/model|404|decommission|not found|does not exist|support/i.test(e.message))break;}}
  throw err||new Error('AI yanıtı alınamadı');}
async function readSlot(slot){try{var ta=$('imT'+slot).value.trim(),fi=$('imF'+slot).files[0],text='',imgs=null;
    if(ta)text=ta;else if(fi){say('Belge okunuyor…');if(/pdf$/i.test(fi.name)||fi.type==='application/pdf'){var r=await pdfRead(fi);text=r.text.trim();if(text.length<80){text='';imgs=await pdfImgs(r.doc,3);}}else imgs=[await imgToUrl(fi,1600)];}
    else{say('Dosya seçin veya metin yapıştırın.');return;}
    if(!confirm('Belge içeriği Groq (üçüncü taraf bulut) servisine gönderilecek. Malik adı / T.C. kimlik no gibi kişisel veri varsa kırpıp gizleyin. Devam edilsin mi?'))return;
    say('AI okuyor…');var raw=await askAI(slot,text,imgs),acc=E.accept(E.parseJson(raw),text||null);applyAi(acc);renderForm();
    say('✔ '+Object.keys(acc.fields).length+' alan okundu (onay bekliyor)'+(acc.rejected.length?' · reddedilen: '+acc.rejected.join('; '):'')+(S.conf.length?' · ÇELİŞKİ: '+S.conf.join('; '):''));
  }catch(e){say('⚠ '+e.message+' — alanları elle girebilirsiniz.');}}
function applyAi(acc){Object.keys(acc.fields).forEach(function(k){var n=acc.fields[k],o=S.F[k];
    if(o&&(o.src==='elle'||o.src==='veri'||o.src==='ai')&&String(o.v)!==String(n.v)){S.conf.push(NAMES[k]+': '+o.v+' ≠ '+n.v);return;}
    if(!o||o.src==='varsayim'||o.src==='ai')setF(k,n.v,'ai',n.kaynakMetin);});
  acc.quotes.forEach(function(q){if(S.quotes.indexOf(q)<0&&S.quotes.length<3)S.quotes.push(q);});
  (acc.alerts||[]).forEach(function(q){if(S.alerts.indexOf(q)<0&&S.alerts.length<4)S.alerts.push(q);});}
/* ── Hesap ── */
function clearBad(){var a=document.querySelectorAll?document.querySelectorAll('.imBad'):[],i;for(i=0;i<a.length;i++)a[i].classList.remove('imBad');}
function bad(id){var e=$(id);if(e&&e.classList)e.classList.add('imBad');return e;}
function goTo(e){try{if(e&&e.scrollIntoView)e.scrollIntoView({block:'center',behavior:'smooth'});}catch(x){}}
var MISS={'Ön çekme':['cekOn'],'Yan çekme':['cekYan'],'Arka çekme':['cekArka'],'TAKS':['taks'],'Hmax, kat adedi veya KAKS':['hmax','katAdedi','kaks']};
function doCompute(){clearBad();
  try{var p=cur();if(!p){say('⚠ Parsel yok');return;}
    var ky=nv('katYuk')||3,kyd=false;if(S.F.katYuk&&S.F.katYuk.src==='varsayim'&&nv('hmax')>0&&nv('katAdedi')>0){ky=nv('hmax')/nv('katAdedi');kyd=true;}
    var inp={ring:ringOpen(),frontIdx:S.front,alan:nv('alan'),taks:nv('taks'),kaks:nv('kaks'),hmax:nv('hmax'),katAdedi:nv('katAdedi'),katYuk:ky,blok:Math.max(1,Math.round(nv('blok')||1)),bb:nv('bb'),bbBrut:nv('bbBrut'),blokAralik:nv('blokAralik')||6,sb:{on:nv('cekOn'),yan:nv('cekYan'),arka:nv('cekArka')}};
    var miss=E.missing(inp),first=null;
    if(miss.length){miss.forEach(function(n){(MISS[n]||[]).forEach(function(k){var e=bad('imR_'+k);if(!first)first=e;});});goTo(first);say('⚠ Eksik alan (kırmızı işaretli): '+miss.join(', '));return;}
    if(S.front===null){goTo(bad('imEdge'));say('⚠ Yola cephe kenarını seçin (haritadaki numaralı kenarlardan biri)');S.V.edgeNums=true;return;}
    var un=[],uk=[];Object.keys(S.F).forEach(function(k){var f=S.F[k];if(f&&f.src==='ai'&&!f.ok&&f.v!==''&&f.v!=null){un.push(NAMES[k]);uk.push(k);}});
    if(un.length){uk.forEach(function(k){var e=bad('imR_'+k);if(!first)first=e;});goTo(first);say('⚠ Onay bekleyen alan var (kırmızı): '+un.join(', ')+' — belgeyle karşılaştırıp "onay" kutusunu işaretleyin.');return;}
    E.turf=window.turf;var r=E.compute(inp);S.res=r;
    if(!r.ok){try{setLayers(null);}catch(e){}$('imRes').innerHTML='<div class="imW">⚠ '+esc(r.reason||'Hesaplanamadı')+'</div>';goTo($('imRes'));say('⚠ '+(r.reason||'Hesaplanamadı'));return;}
    var w=r.warnings.slice(),t=S.topo;
    if(kyd)w.push('Kat yüksekliği Hmax ÷ kat adedi = '+fmt(ky,2)+' m olarak alındı (varsayım).');
    S.alerts.forEach(function(a){w.push('Belgede: “'+a+'”');});
    if(t&&t.slope>10)w.push('Arazi eğimi yaklaşık %'+t.slope+' — kazı/dolgu bina oturumunu etkiler (3B sahnede zemin düz çizilir).');
    var y=nv('yolKotu'),a=nv('arkaKotu');if(y!=null&&a!=null&&r.depth>1){var bs=Math.abs(a-y)/r.depth*100;if(t&&typeof t.slope==='number'&&Math.abs(bs-t.slope)>5)w.push('Kaynaklar tutarsız: belge kotlarından eğim %'+bs.toFixed(1)+', DEM %'+t.slope+'. Belge öncelikli.');}
    if(S.conf.length)w.push('Belgeler arası çelişki: '+S.conf.join('; '));
    r.warn2=w;S.V.edgeNums=false;
    try{setLayers(r);}catch(e){w.push('3B katmanlar çizilemedi: '+e.message);console.error('[imar] katman',e);}
    $('imRes').innerHTML='<div class="imO">'+(r.nBlok>1?'<b>'+r.nBlok+' blok</b> · ':'')+'<b>'+fmt(r.footArea,1)+' m²</b> taban · <b>'+r.floors+' kat</b> · <b>'+fmt(r.height,1)+' m</b> · toplam <b>'+fmt(r.totalArea,0)+' m²</b>'+(r.maxTotal?' (emsal sınırı '+fmt(r.maxTotal,0)+' m²)':'')+(r.bb?'<br><b>'+r.bb+' BB</b> · ort. brüt ≈ '+fmt(r.avgBrut,0)+' m²/BB':(r.bbEst?'<br>tahmini BB ≈ <b>'+r.bbEst+'</b> (tahmindir)':''))+'</div><ul>'+r.log.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul>'+(w.length?'<ul class="imW">'+w.map(function(x){return '<li>⚠ '+esc(x)+'</li>';}).join('')+'</ul>':'');
    goTo($('imRes'));say('✔ Hesaplandı: '+(r.nBlok>1?r.nBlok+' blok · ':'')+fmt(r.footArea,1)+' m² taban · '+r.floors+' kat. Önizle / kaydet / açıları yakala.');
  }catch(e){console.error('[imar] hesap',e);say('⚠ Hesaplama hatası: '+e.message);}}
function floorsFc(r,hNow){var f=[],kh=r.katYuk,i,bl=(r.blocks&&r.blocks.length)?r.blocks:[{foot:r.foot}];
  for(i=0;i<r.floors;i++){var b=i*kh,top=Math.min(hNow,(i+1)*kh-0.15);if(top<=b+0.02)continue;bl.forEach(function(B){f.push({type:'Feature',properties:{b:b,h:top,c:i%2?'#d9c58a':'#efe2b6'},geometry:{type:'Polygon',coordinates:[B.foot]}});});}
  return {type:'FeatureCollection',features:f};}
function setLayers(r){var m=S.m;if(!m)return;if(!r){['imarB','imarF'].forEach(function(s){m.getSource(s).setData(EMPTY);});return;}
  m.getSource('imarB').setData({type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[r.buildable]}});m.getSource('imarF').setData(floorsFc(r,r.height));m.setPaintProperty('imarBfill','fill-opacity',0.18);S.V.floorsH=r.height;}
function showFront(){var m=S.m;if(!m)return;var r=ringOpen(),src=m.getSource('imarE');if(S.front==null||r.length<3){src.setData(EMPTY);return;}
  var g=edgeGroups().filter(function(x){return x.idx.indexOf(S.front)>=0;})[0],idx=g?g.idx:[S.front];
  src.setData({type:'Feature',properties:{},geometry:{type:'MultiLineString',coordinates:idx.map(function(i){return [r[i],r[(i+1)%r.length]];})}});}
/* ── Etiket / kart / POI katmanı (kayıt, yakalama ve canlı görünüm için 2B tuvale çizilir) ── */
function rr(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();}
function pill(c,x,y,t,s,bg,fg,rects){c.font='700 '+Math.round(22*s)+'px Inter,Segoe UI,Arial,sans-serif';var pw=c.measureText(t).width+20*s,ph=34*s,px=x-pw/2,py=y-ph/2,k;
  if(rects){for(k=0;k<14;k++){var hit=false;for(var q=0;q<rects.length;q++){var o=rects[q];if(px<o[0]+o[2]&&px+pw>o[0]&&py<o[1]+o[3]&&py+ph>o[1]){hit=true;py=o[1]+o[3]+4*s;break;}}if(!hit)break;}rects.push([px,py,pw,ph]);}
  c.fillStyle=bg||'rgba(13,34,71,.88)';rr(c,px,py,pw,ph,10*s);c.fill();c.fillStyle=fg||'#fff';c.textAlign='center';c.textBaseline='middle';c.fillText(t,x,py+ph/2+1*s);return {x:x,y:py+ph/2};}
function drawOverlay(c,W,H,s,tr,o){var m=S.m,V=S.V,r=S.res;if(!m)return;o=o||{};c.save();
  function P(ll){var p=m.project(ll);return {x:p.x*tr.sx+tr.ox,y:p.y*tr.sy+tr.oy};}
  var rects=[];
  if(V.edgeNums){edgeGroups().forEach(function(g,i){var p=P(g.mid);pill(c,p.x,p.y,String(i+1),s,'rgba(251,191,36,.95)','#0d2247');});}
  if(r&&r.ok){
    if(V.sb){var nS=V.sbN==null?99:V.sbN,names={on:'Ön',yan:'Yan',arka:'Arka'};r.labels.forEach(function(l,i){if(i>=nS)return;var p=P(l.pos);pill(c,p.x,p.y,names[l.role]+' '+fmt(l.sb,1)+' m',s,'rgba(184,147,42,.92)','#fff',rects);});}
    if(V.kot){var y=nv('yolKotu'),a2=nv('arkaKotu'),ed=r.labels.filter(function(l){return l.role==='on';})[0],ak=r.labels.filter(function(l){return l.role==='arka';})[0];
      if(y!=null&&ed){var p1=P(ed.mid);pill(c,p1.x,p1.y+30*s,'Yol kotu '+fmt(y,2),s,'rgba(6,95,70,.9)','#fff',rects);}
      if(a2!=null&&ak){var p2=P(ak.mid);pill(c,p2.x,p2.y-30*s,'Arka kot '+fmt(a2,2),s,'rgba(6,95,70,.9)','#fff',rects);}}
    if(V.tag){var pc=P(r.center),k=V.floorsShown==null?r.floors:V.floorsShown,nb=r.nBlok>1;
      if(nb)r.blocks.forEach(function(bk,bi){var pb=P(bk.center);pill(c,pb.x,pb.y-(34+Math.min(k,12)*5)*s,'Blok '+String.fromCharCode(65+bi)+(bk.bb?' · '+bk.bb+' BB':''),s,'rgba(184,147,42,.95)','#0d2247',rects);});
      pill(c,pc.x,pc.y-(nb?96+Math.min(k,12)*6:60+Math.min(k,12)*6)*s,(nb?r.nBlok+' blok · ':'')+k+' kat · '+fmt(Math.min(r.height,k*r.katYuk),1)+' m'+(r.bb?' · '+r.bb+' BB':''),s,'rgba(13,34,71,.92)','#fff',rects);}}
  if(V.ringLabels&&S.rings){S.rings.forEach(function(g){var p=P(g.label);pill(c,p.x,p.y,g.km+' km',s,'rgba(255,255,255,.9)','#0d2247',rects);});}
  if(V.poiN>0&&S.poiShow){S.poiShow.slice(0,V.poiN).forEach(function(q){var p=P([q.lng,q.lat]);
      c.fillStyle='#F59E0B';c.beginPath();c.arc(p.x,p.y,7*s,0,6.2832);c.fill();c.strokeStyle='#fff';c.lineWidth=2*s;c.stroke();
      var t=q.ad+' · '+(q.mesafeM>=1000?fmt(q.mesafeM/1000,1)+' km':Math.round(q.mesafeM)+' m')+(q.sureDk?' · '+Math.round(q.sureDk)+' dk':'');pill(c,p.x,p.y-30*s,t,s,'rgba(13,34,71,.92)','#fff',rects);});}
  if(V.card){var cd=V.card,land=W>H,cw=land?Math.min(W*.4,720*s):Math.min(W*.86,820*s),ch=(110+cd.rows.length*52)*s,x=land?W-cw-30*s:(W-cw)/2,y2=land?Math.max(H*.12,(H*.86-ch)/2):Math.max(H*.46,H*.865-ch-18*s);c.globalAlpha=Math.min(1,V.cardA==null?1:V.cardA);
    c.fillStyle='rgba(13,34,71,.93)';rr(c,x,y2,cw,ch,22*s);c.fill();c.fillStyle='#b8932a';c.fillRect(x+24*s,y2+68*s,cw-48*s,3*s);
    c.fillStyle='#fff';c.textAlign='left';c.textBaseline='alphabetic';c.font='800 '+Math.round(36*s)+'px Inter,Segoe UI,Arial,sans-serif';c.fillText(cd.title,x+24*s,y2+52*s);
    c.font='600 '+Math.round(26*s)+'px Inter,Segoe UI,Arial,sans-serif';cd.rows.forEach(function(rw,i){var yy=y2+(110+i*52)*s;c.fillStyle='#cbd5e1';c.textAlign='left';c.fillText(rw[0],x+24*s,yy);c.fillStyle='#fff';c.textAlign='right';c.fillText(rw[1],x+cw-24*s,yy);});c.globalAlpha=1;}
  if(o.title){pill(c,W/2,40*s+(o.top||0),o.title,s,'rgba(13,34,71,.9)','#fff');}
  if(o.disc!==false){c.font='600 '+Math.round(18*s)+'px Inter,Segoe UI,Arial,sans-serif';c.textAlign='center';c.textBaseline='alphabetic';c.fillStyle='rgba(0,0,0,.55)';c.fillText(DISC,W/2+1,H-48*s+1);c.fillStyle='#fff';c.fillText(DISC,W/2,H-48*s);}
  c.restore();}
function recOverlay(c,W,H,s,m){var el=m.getContainer(),cw=el.clientWidth||1,ch=el.clientHeight||1;drawOverlay(c,W,H,s,{sx:W/cw,sy:H/ch,ox:0,oy:0},{disc:true});}
function liveInit(m){var host=$('dp3d')||document.body,cv=document.createElement('canvas');cv.id='imOv';cv.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';host.appendChild(cv);
  m.on('render',function(){if(!S.liveOn&&S.liveOn!==undefined)return;var el=m.getContainer(),dpr=window.devicePixelRatio||1,W=Math.round(el.clientWidth*dpr),H=Math.round(el.clientHeight*dpr);if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H;}
    var c=cv.getContext('2d');c.clearRect(0,0,W,H);if(DP3D.isRec&&DP3D.isRec())return;drawOverlay(c,W,H,Math.min(W,H)/1080*1.1,{sx:dpr,sy:dpr,ox:0,oy:0},{disc:false});});}
/* ── POI + halkalar ── */
function preparePoi(){var all=(S.pois||[]).filter(function(q){return q&&isFinite(q.lat)&&isFinite(q.lng)&&q.mesafeM>0;}).sort(function(a,b){return a.mesafeM-b.mesafeM;}),seen={},out=[];
  all.forEach(function(q){var k=q.kat||q.ad;if(!seen[k]&&out.length<6){seen[k]=1;out.push(q);}});all.forEach(function(q){if(out.length<6&&out.indexOf(q)<0)out.push(q);});S.poiShow=out;
  var md=out.length?Math.max.apply(null,out.map(function(q){return q.mesafeM;}))/1000:0,R=[0.5,1,2,3,5,10,20,50].filter(function(r){return r<=md*1.25;}).slice(-3);S.rings=[];
  var fc={type:'FeatureCollection',features:[]};if(S.res&&S.res.ok&&window.turf)R.forEach(function(r){var g=turf.circle(S.res.center,r,{units:'kilometers',steps:72});fc.features.push({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:g.geometry.coordinates[0]}});
    S.rings.push({km:r,label:turf.destination(S.res.center,r,0,{units:'kilometers'}).geometry.coordinates});});
  S.m.getSource('imarR').setData(fc);}
/* ── Zaman çizelgesi (≈46 sn): parsel · çap · çekme · taban · yükselme · 360° · POI · özet · CTA ── */
function camFor(pts,pad){var b=[1e9,1e9,-1e9,-1e9],z=17;pts.forEach(function(p){b[0]=Math.min(b[0],p[0]);b[1]=Math.min(b[1],p[1]);b[2]=Math.max(b[2],p[0]);b[3]=Math.max(b[3],p[1]);});
  var P=pad||{top:70,bottom:70+(S.padB||0),left:40,right:40+(S.padR||0)};
  try{var c=S.m.cameraForBounds([[b[0],b[1]],[b[2],b[3]]],{padding:P});if(c&&isFinite(c.zoom))z=c.zoom;}catch(e){}
  return {c:[(b[0]+b[2])/2,(b[1]+b[3])/2],z:z};}
function cam(c,z,p,b){S.m.jumpTo({center:c,zoom:z,pitch:p,bearing:b,padding:{top:0,bottom:S.padB||0,left:0,right:S.padR||0}});}
function cardBelge(){return {title:'İmar Durumu',rows:[['Belediye',tv('belediye')||'—'],['Belge',(tv('tarih')||'—')+(tv('no')?' · '+tv('no'):'')],['Plan fonksiyonu',tv('planFonk')||'—'],['Yapılaşma nizamı',tv('nizam')||'—']]};}
function cardOzet(){var r=S.res,rows=[['TAKS / KAKS',fmt(nv('taks'),2)+' / '+fmt(nv('kaks'),2)],['Hmax',nv('hmax')!=null?fmt(nv('hmax'),1)+' m':'—'],['Kat · yükseklik',r.floors+' kat · '+fmt(r.height,1)+' m'],['Taban alanı',fmt(r.footArea,1)+' m²'+(r.nBlok>1?' ('+r.nBlok+' blok)':'')],['Toplam inşaat alanı',fmt(r.totalArea,0)+' m²']];
  if(r.bb)rows.push(['Bağımsız bölüm',r.bb+' BB · ≈ '+fmt(r.avgBrut,0)+' m²/BB']);else if(r.bbEst)rows.push(['Tahmini BB',r.bbEst+' (tahmindir)']);return {title:'Yapılaşma Özeti',rows:rows};}
function play(rec){if(S.playing)return;if(!S.res||!S.res.ok){say('Önce hesaplayın.');return;}if(!S.m){say('Harita hazır değil');return;}
  S.playing=true;S.orbitWas=DP3D.orbitOn();DP3D.setOrbit(false);var started=false;
  function go(){var r=S.res,m=S.m,pr=ringOpen(),el=m.getContainer(),ls=el.clientWidth>el.clientHeight;S.padB=Math.round(el.clientHeight*(ls?0.14:0.38));S.padR=ls?Math.round(el.clientWidth*0.34):0;   // parsel üstte/solda; bilgi kartı ve Ada/Parsel bandı alttaki/sağdaki boşlukta
    var pc=turf.center(cur().feature).geometry.coordinates;preparePoi();
    var cp=camFor(pr),hasPoi=S.poiShow&&S.poiShow.length>0,cpoi=hasPoi?camFor(pr.concat(S.poiShow.map(function(q){return [q.lng,q.lat];})),{top:120,bottom:120+S.padB,left:70,right:70+S.padR}):cp;
    var zB=cp.z+0.5,D=[3,4,5,3,6,10,hasPoi?8:0,4,3],T=0,st=[];D.forEach(function(d){st.push(T);T+=d;});S.total=T;var t0=performance.now(),V=S.V;
    V.card=null;V.sb=false;V.tag=false;V.kot=false;V.poiN=0;V.ringLabels=false;V.edgeNums=false;S.m.setPaintProperty('imarBfill','fill-opacity',0);S.m.getSource('imarF').setData(EMPTY);S.m.setPaintProperty('imarRing','line-opacity',0);
    var b0=r.frontAz+180;
    function tick(now){if(!S.playing)return;var t=(now-t0)/1000;if(t>=T){finish(rec&&started);return;}
      var i=0;while(i<D.length-1&&t>=st[i]+D[i])i++;var u=D[i]?(t-st[i])/D[i]:1,e=ease(u),h=r.height;
      V.card=null;V.sb=(i===2);V.tag=(i>=4&&i<=5)||i===7;V.kot=(i>=2&&i<=5);V.ringLabels=false;V.poiN=0;
      if(i===0){cam(pc,lerp(cp.z-0.6,cp.z,e),lerp(0,20,e),0);}
      else if(i===1){cam(pc,cp.z,lerp(20,30,e),lerp(0,15,e));V.card=cardBelge();V.cardA=Math.min(1,u*4,(1-u)*4);}
      else if(i===2){cam(pc,cp.z+0.2,lerp(30,40,e),lerp(15,30,e));V.sbN=Math.ceil(u*1.4*r.labels.length);m.setPaintProperty('imarBfill','fill-opacity',0.2*e);}
      else if(i===3){cam(pc,cp.z+0.3,40,30);m.setPaintProperty('imarBfill','fill-opacity',0.2);m.getSource('imarF').setData(floorsFc(r,0.4*e));V.floorsShown=0;}
      else if(i===4){var hn=h*e;cam(r.center,lerp(cp.z+0.3,zB,e),lerp(40,56,e),lerp(30,b0,e));m.getSource('imarF').setData(floorsFc(r,Math.max(0.4,hn)));V.floorsShown=Math.min(r.floors,Math.ceil(hn/r.katYuk-1e-6));}
      else if(i===5){V.floorsShown=r.floors;cam(r.center,zB,58,b0+360*e);}
      else if(i===6){V.floorsShown=r.floors;cam(lerp2(r.center,cpoi.c,e),lerp(zB,cpoi.z,e),lerp(58,12,e),b0+360);m.setPaintProperty('imarRing','line-opacity',Math.min(1,u*3));V.ringLabels=u>.35;V.poiN=Math.floor(u*1.3*S.poiShow.length+0.99);V.tag=false;}
      else if(i===7){m.setPaintProperty('imarRing','line-opacity',0);V.floorsShown=r.floors;cam(pc,cp.z+0.3,lerp(30,45,e),lerp(b0,b0+20,e));V.card=cardOzet();V.cardA=Math.min(1,u*4);}
      else {V.floorsShown=r.floors;cam(pc,cp.z+0.1,45,b0+20+10*u);V.card={title:$('imCta').value||'Detaylı bilgi için iletişime geçin',rows:[['Ada / Parsel',(cur().ada||'—')+' / '+(cur().parsel||'—')]]};V.cardA=Math.min(1,u*4,(1-u)*3);}
      S.raf=requestAnimationFrame(tick);}
    S.raf=requestAnimationFrame(tick);}
  if(rec&&!(DP3D.isRec&&DP3D.isRec())){DP3D.rec('free');started=true;setTimeout(go,800);}else go();}
function lerp2(a,b,t){return [lerp(a[0],b[0],t),lerp(a[1],b[1],t)];}
function finish(stopRec){S.playing=false;cancelAnimationFrame(S.raf);S.padB=0;S.padR=0;try{S.m.jumpTo({padding:{top:0,bottom:0,left:0,right:0}});}catch(e){}var V=S.V;V.card=null;V.sb=true;V.sbN=99;V.tag=true;V.kot=true;V.poiN=0;V.ringLabels=false;V.floorsShown=null;
  if(S.res&&S.res.ok){S.m.getSource('imarF').setData(floorsFc(S.res,S.res.height));S.m.setPaintProperty('imarBfill','fill-opacity',0.18);}S.m.setPaintProperty('imarRing','line-opacity',0);
  if(stopRec&&DP3D.isRec&&DP3D.isRec())DP3D.rec();setTimeout(function(){DP3D.setOrbit(!!S.orbitWas);},400);say('✔ Sahne bitti.'+(stopRec?' Video indirilecek.':''));}
/* ── Açı yakalama (PDF için) ── */
function waitIdle(m){return new Promise(function(ok){var done=false;function f(){if(done)return;done=true;setTimeout(ok,250);}m.once('idle',f);setTimeout(f,7000);try{m.triggerRepaint();}catch(e){}});}
function snap(W,H,title,q){var m=S.m,cv=document.createElement('canvas');cv.width=W;cv.height=H;var c=cv.getContext('2d'),mc=m.getCanvas(),el=m.getContainer(),cw=el.clientWidth||1,ch=el.clientHeight||1,k=Math.max(W/cw,H/ch),ox=(W-cw*k)/2,oy=(H-ch*k)/2;
  c.drawImage(mc,ox,oy,cw*k,ch*k);drawOverlay(c,W,H,Math.min(W,H)/1080*1.3,{sx:k,sy:k,ox:ox,oy:oy},{disc:true,title:title,top:0});return cv.toDataURL('image/jpeg',q||0.85);}
async function captureAll(){if(S.playing||!S.res||!S.res.ok){say('Önce hesaplayın.');return;}S.padB=0;S.padR=0;var m=S.m,r=S.res,pr=ringOpen(),cp=camFor(pr),zB=cp.z+0.5,V=S.V;
  S.orbitWas=DP3D.orbitOn();DP3D.setOrbit(false);S.liveOn=true;V.card=null;V.sb=true;V.sbN=99;V.tag=true;V.kot=true;V.floorsShown=null;V.poiN=0;V.edgeNums=false;S.imgs=[];S.strip=[];S.envImg=null;
  try{var A=[['Kuş bakışı',0,0,cp.z],['İzometrik (güneybatı)',45,56,zB],['Ön cephe (yol tarafı)',r.frontAz,56,zB],['Doğu görünümü',270,56,zB],['Kuzey görünümü',180,56,zB],['Batı görünümü',90,56,zB]],i;
    for(i=0;i<A.length;i++){say('Yakalanıyor '+(i+1)+'/'+(A.length+8+1)+'…');cam(i===0?cp.c:r.center,A[i][3],A[i][2],A[i][1]);await waitIdle(m);S.imgs.push({ad:A[i][0],url:snap(1280,720,A[i][0])});}
    V.tag=false;V.sb=false;V.kot=false;
    for(i=0;i<8;i++){say('360° şerit '+(i+1)+'/8…');cam(r.center,zB,58,i*45);await waitIdle(m);S.strip.push({ad:(i*45)+'°',url:snap(640,360,(i*45)+'°',0.8)});}
    preparePoi();if(S.poiShow&&S.poiShow.length){var cpoi=camFor(pr.concat(S.poiShow.map(function(q){return [q.lng,q.lat];})),{top:90,bottom:90,left:60,right:60});say('Çevre görünümü…');m.setPaintProperty('imarRing','line-opacity',1);
      cam(cpoi.c,cpoi.z,0,0);V.poiN=99;V.ringLabels=true;V.tag=false;await waitIdle(m);S.envImg=snap(1280,720,'Çevre ve erişim');V.poiN=0;V.ringLabels=false;m.setPaintProperty('imarRing','line-opacity',0);}
    S.kesit=drawKesit();finish(false);await saveResult();say('✔ '+S.imgs.length+' açı + '+S.strip.length+' kare 360° şerit'+(S.envImg?' + çevre':'')+' yakalandı. PDF’e hazır.');
  }catch(e){finish(false);say('⚠ Yakalama başarısız: '+e.message+' (karo CORS/ağ sorunu olabilir)');}}
/* ── Kot kesiti (belge kotlarından; yol → arka) ── */
function drawKesit(){var r=S.res,y=nv('yolKotu');if(!r||y==null)return null;var a=nv('arkaKotu'),z0=nv('sifirKotu'),d=Math.max(r.depth,1),W=1000,H=360,cv=document.createElement('canvas');cv.width=W;cv.height=H;var c=cv.getContext('2d');
  if(a==null)a=y;var base=z0!=null?z0:y,top=base+r.height,lo=Math.min(y,a,base)-1.5,hi=Math.max(y,a,top)+1.5,x0=50,x1=W-30,py=function(z){return H-40-(z-lo)/(hi-lo)*(H-80);},px=function(v){return x0+v/d*(x1-x0);};
  c.fillStyle='#fff';c.fillRect(0,0,W,H);c.strokeStyle='#8b6b3a';c.lineWidth=4;c.fillStyle='rgba(139,107,58,.2)';c.beginPath();c.moveTo(px(0),py(y));c.lineTo(px(d),py(a));c.lineTo(px(d),H-40);c.lineTo(px(0),H-40);c.closePath();c.fill();
  c.beginPath();c.moveTo(px(0),py(y));c.lineTo(px(d),py(a));c.stroke();
  if(r.kesit){(r.kesit.list||[[r.kesit.v0,r.kesit.v1]]).forEach(function(vv){var v0=vv[0],v1=vv[1],k;for(k=0;k<r.floors;k++){c.fillStyle=k%2?'#d9c58a':'#efe2b6';c.strokeStyle='#0d2247';c.lineWidth=2;c.fillRect(px(v0),py(base+(k+1)*r.katYuk),px(v1)-px(v0),py(base+k*r.katYuk)-py(base+(k+1)*r.katYuk));c.strokeRect(px(v0),py(base+(k+1)*r.katYuk),px(v1)-px(v0),py(base+k*r.katYuk)-py(base+(k+1)*r.katYuk));}});}
  c.fillStyle='#0d2247';c.font='600 20px Inter,Segoe UI,Arial,sans-serif';c.textAlign='left';c.fillText('Yol  '+fmt(y,2)+' m',x0,py(y)-10);c.textAlign='right';c.fillText('Arka  '+fmt(a,2)+' m',x1,py(a)-10);c.textAlign='center';c.fillText('±0,00 = '+fmt(base,2)+' m · bina '+fmt(r.height,1)+' m ('+r.floors+' kat)',W/2,26);
  var hm=nv('hmax');if(hm!=null&&tv('hmaxBaz')==='Yol kotu'){c.setLineDash([8,6]);c.strokeStyle='#dc2626';c.beginPath();c.moveTo(x0,py(y+hm));c.lineTo(x1,py(y+hm));c.stroke();c.setLineDash([]);c.fillStyle='#dc2626';c.textAlign='left';c.fillText('Hmax '+fmt(hm,1)+' m (yol kotundan)',x0,py(y+hm)-8);}
  return cv.toDataURL('image/png');}
/* ── Sonucu IndexedDB’ye yaz (ana uygulama/başka sayfa okuyabilsin) ── */
function saveResult(){return new Promise(function(ok){try{var q=indexedDB.open('imar3d',1);q.onupgradeneeded=function(){q.result.createObjectStore('sonuc');};q.onerror=function(){ok();};q.onsuccess=function(){try{var tx=q.result.transaction('sonuc','readwrite');tx.objectStore('sonuc').put({t:Date.now(),imgs:S.imgs,strip:S.strip,env:S.envImg,kesit:S.kesit,res:{footArea:S.res.footArea,floors:S.res.floors,height:S.res.height,totalArea:S.res.totalArea},alanlar:S.F},(cur()&&cur().id)||'p');tx.oncomplete=function(){ok();};tx.onerror=function(){ok();};}catch(e){ok();}};}catch(e){ok();}});}
/* ── PDF (HTML şablon → html2canvas → A4 jsPDF; Türkçe karakterler korunur) ── */
function srcTxt(k){var f=S.F[k];if(!f)return '—';return f.src==='elle'?'elle':f.src==='veri'?'parsel verisi':f.src==='varsayim'?'VARSAYIM':'belge (AI, onaylı)';}
function pgWrap(title,body,n){var p=cur()||{};return '<div class="pg"><div class="ph"><b>DroneParsel · İmar ve Bina Oturumu</b><span>'+esc((p.il||'')+' '+(p.ilce||'')+' · Ada '+(p.ada||'—')+' Parsel '+(p.parsel||'—'))+'</span></div><h2>'+esc(title)+'</h2>'+body+'<div class="pf">'+esc(DISC)+(tv('tarih')?' · Belge tarihi: '+esc(tv('tarih')):'')+'<span>'+n+'</span></div></div>';}
function pdfPages(){var r=S.res,p=cur()||{},pg=[],n=1,rows=function(a){return a.map(function(x){return '<tr><td>'+esc(x[0])+'</td><td>'+esc(x[1])+'</td><td>'+esc(x[2]||'')+'</td></tr>';}).join('');};
  var hero=S.imgs[1]||S.imgs[0];
  pg.push(pgWrap('Kapak ve sonuç özeti','<div class="hero">'+(hero?'<img src="'+hero.url+'">':'')+'</div><div class="tl"><div><b>'+fmt(r.footArea,1)+' m²</b>taban alanı</div><div><b>'+r.floors+' kat</b>'+fmt(r.height,1)+' m</div><div><b>'+fmt(r.totalArea,0)+' m²</b>toplam inşaat</div><div><b>'+fmt(r.parcelArea,0)+' m²</b>parsel alanı</div></div>'+
    '<table>'+rows([['İl / İlçe',(p.il||'—')+' / '+(p.ilce||'—')],['Ada / Parsel',(p.ada||'—')+' / '+(p.parsel||'—')],['Nitelik',p.nitelik||'—'],['Belediye',tv('belediye')||'—','Kaynak: '+srcTxt('belediye')],['Blok / BB',r.nBlok+' blok'+(r.bb?' · '+r.bb+' BB (ort. brüt ≈ '+fmt(r.avgBrut,0)+' m²/BB)':(r.bbEst?' · tahmini BB ≈ '+r.bbEst+' (tahmindir)':'')),'']])+'</table>',n++));
  var T=[['Parsel alanı (m²)',fmt(nv('alan'),1),srcTxt('alan')],['TAKS',fmt(nv('taks'),2),srcTxt('taks')],['KAKS (Emsal)',fmt(nv('kaks'),2),srcTxt('kaks')],['Hmax (m)',fmt(nv('hmax'),1),srcTxt('hmax')],['Kat adedi',fmt(nv('katAdedi'),0),srcTxt('katAdedi')],['Kat yüksekliği (m)',fmt(nv('katYuk'),1),srcTxt('katYuk')],['Blok sayısı',fmt(nv('blok'),0),srcTxt('blok')],['Toplam BB',fmt(nv('bb'),0),srcTxt('bb')],['Bloklar arası mesafe (m)',fmt(nv('blokAralik'),1),srcTxt('blokAralik')],
    ['Yapılaşma nizamı',tv('nizam')||'—',srcTxt('nizam')],['Plan fonksiyonu',tv('planFonk')||'—',srcTxt('planFonk')],['Yol kotu (m)',fmt(nv('yolKotu'),2),srcTxt('yolKotu')],['Arka kenar kotu (m)',fmt(nv('arkaKotu'),2),srcTxt('arkaKotu')],['±0,00 kotu (m)',fmt(nv('sifirKotu'),2),srcTxt('sifirKotu')],['Hmax ölçüm tabanı',tv('hmaxBaz')||'—',srcTxt('hmaxBaz')]];
  var ED=r.edges.map(function(e){return ['Kenar '+(e.i+1)+' ('+({on:'Ön',yan:'Yan',arka:'Arka'})[e.role]+')',fmt(e.len,1)+' m · çekme '+fmt(e.sb,1)+' m',''];});
  pg.push(pgWrap('İmar durumu ve yapılaşma koşulları','<table><tr><th>Alan</th><th>Değer</th><th>Kaynak</th></tr>'+rows(T)+'</table><h3>Çekmeler</h3><table>'+rows(ED)+'</table><h3>Hesap adımları</h3><ul>'+r.log.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul>'+
    ((r.warn2&&r.warn2.length)?'<h3>Uyarılar</h3><ul class="w">'+r.warn2.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul>':'')+(S.quotes.length?'<h3>Plan notundan aynen alıntılar</h3>'+S.quotes.map(function(q){return '<blockquote>“'+esc(q)+'”</blockquote>';}).join(''):''),n++));
  if(S.imgs.length)pg.push(pgWrap('3B bina oturumu · açılar','<div class="g2">'+S.imgs.map(function(i){return '<figure><img src="'+i.url+'"><figcaption>'+esc(i.ad)+'</figcaption></figure>';}).join('')+'</div>',n++));
  if(S.strip.length||S.kesit)pg.push(pgWrap('360° çevre ve kot kesiti','<div class="g4">'+S.strip.map(function(i){return '<figure><img src="'+i.url+'"><figcaption>'+esc(i.ad)+'</figcaption></figure>';}).join('')+'</div>'+(S.kesit?'<h3>Kot kesiti (yol → arka)</h3><img class="ks" src="'+S.kesit+'"><p class="s">Zemin 3B sahnede düz çizilir; eğim bu kesitte belge kotlarıyla gösterilir.</p>':''),n++));
  if(S.poiShow&&S.poiShow.length){preparePoi();pg.push(pgWrap('Çevre ve erişim',(S.envImg?'<img class="ks" src="'+S.envImg+'">':'')+'<table><tr><th>Yer</th><th>Mesafe (kuş uçuşu) · süre</th><th>Kaynak</th></tr>'+rows(S.poiShow.map(function(q){return [q.ad+(q.kat?' ('+q.kat+')':''),(q.mesafeM>=1000?fmt(q.mesafeM/1000,1)+' km':Math.round(q.mesafeM)+' m')+(q.sureDk?' · '+Math.round(q.sureDk)+' dk':''),q.kaynak||''];}))+'</table>',n++));}
  return pg;}
async function buildPdf(){if(!S.res||!S.res.ok){say('Önce hesaplayın.');return;}if(!S.imgs.length){say('Önce "Açıları yakala" ile görselleri alın.');return;}
  try{say('PDF hazırlanıyor…');var host=document.createElement('div');host.id='imPdfHost';host.innerHTML=pdfPages().join('');document.body.appendChild(host);var pgs=host.querySelectorAll('.pg'),pdf=new window.jspdf.jsPDF('p','mm','a4'),i;
    for(i=0;i<pgs.length;i++){var cv=await window.html2canvas(pgs[i],{scale:2,useCORS:true,backgroundColor:'#ffffff'});if(i)pdf.addPage();pdf.addImage(cv.toDataURL('image/jpeg',0.92),'JPEG',0,0,210,297);}
    host.remove();var p=cur()||{};pdf.save('imar-bina-oturumu-'+(p.ada||'a')+'-'+(p.parsel||'p')+'.pdf');say('✔ PDF indirildi ('+pgs.length+' sayfa).');}
  catch(e){var h=$('imPdfHost');if(h)h.remove();say('⚠ PDF oluşturulamadı: '+e.message);}}
/* ── Başlatma ── */
function initMap(m){S.m=m;
  m.addSource('imarB',{type:'geojson',data:EMPTY});m.addSource('imarF',{type:'geojson',data:EMPTY});m.addSource('imarE',{type:'geojson',data:EMPTY});m.addSource('imarR',{type:'geojson',data:EMPTY});
  m.addLayer({id:'imarBfill',type:'fill',source:'imarB',paint:{'fill-color':'#ffffff','fill-opacity':0}});
  m.addLayer({id:'imarBline',type:'line',source:'imarB',paint:{'line-color':'#b8932a','line-width':2.5,'line-dasharray':[2,1.5]}});
  m.addLayer({id:'imarX',type:'fill-extrusion',source:'imarF',paint:{'fill-extrusion-color':['get','c'],'fill-extrusion-height':['get','h'],'fill-extrusion-base':['get','b'],'fill-extrusion-opacity':0.96}});
  m.addLayer({id:'imarFront',type:'line',source:'imarE',paint:{'line-color':'#FBBF24','line-width':6}});
  m.addLayer({id:'imarRing',type:'line',source:'imarR',paint:{'line-color':'#ffffff','line-width':2,'line-dasharray':[3,2],'line-opacity':0}});
  var H=window.IMAR_HANDOFF||{},p=cur();S.pois=H.pois||[];S.topo=H.topo||null;S.V={sb:true,sbN:99,tag:true,kot:true,edgeNums:false};
  if(p){var ta=E.trNum(p.tapu_alan,false);if(isFinite(ta)&&ta>0)setF('alan',ta,'veri','tapu alanı');else if(p.alan)setF('alan',Math.round(p.alan*10)/10,'veri','çizim alanı (turf); tapu alanını girin');}if(!S.F.katYuk)setF('katYuk',3,'varsayim');if(!S.F.blok)setF('blok',1,'varsayim');if(!S.F.blokAralik)setF('blokAralik',6,'varsayim');
  buildPanel();$('imEdge').innerHTML=edgeOptions();renderForm();
  $('imPoi').textContent=S.pois.length?('Çevre verisi: '+S.pois.length+' yer aktarıldı (POI sahnesi açık).'):'Çevre verisi (POI) aktarılmadı: POI sahnesi atlanır. Ana uygulamadan "🏗 İmar / 3B" ile açın.';
  DP3D.overlay=recOverlay;liveInit(m);}
function boot(){if(!window.DP3D||!E){console.warn('imar-3d: DP3D veya motor yok');return;}DP3D.onReady(initMap);}
window.IMAR={S:S,compute:doCompute,play:play,captureAll:captureAll,buildPdf:buildPdf,_drawOverlay:drawOverlay,_floorsFc:floorsFc,_drawKesit:drawKesit,_pdfPages:pdfPages,_preparePoi:preparePoi,_applyAi:applyAi,_setF:setF};
boot();
})();
