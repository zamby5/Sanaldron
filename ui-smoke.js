var fs=require('fs'),{JSDOM}=require('jsdom');
var html='<!DOCTYPE html><body><div id="dp3d"><div id="imarP"></div></div>'+['iTaks','iKaks','iHmax','iKat','iKy','iCo','iCa','iCs','iCl','iBe','iBn'].map(function(i){return '<input id="'+i+'">';}).join('')+
 '<input id="iBd" type="date"><select id="iBt"><option>İmar durumu</option><option>İmar çapı</option></select><select id="iSrc"><option value="belge">b</option><option value="kullanici">k</option></select><select id="iYol"><option value="0">0</option></select><button id="iCap" disabled></button></body>';
var dom=new JSDOM(html,{runScripts:'outside-only',url:'http://localhost/'}),w=dom.window,calls=[];
w.localStorage.setItem('dpg','test-key');
var metin='Plan notu: Ön bahçe çekme mesafesi 5,00 m, yan bahçe çekme mesafesi 3,00 m, arka bahçe 3,00 m. TAKS=0,30 KAKS=1,20 Hmax=12,50 m. Malik 12345678901 ada.';
w.fetch=function(url,o){calls.push({url:url,body:o&&o.body});
  if(/\/models/.test(url))return Promise.resolve({ok:true,status:200,text:function(){return Promise.resolve(JSON.stringify({data:[{id:'openai/gpt-oss-120b'},{id:'qwen/qwen3.8-27b'}]}));}});
  var j={TAKS:{deger:0.3,birim:'',guven:.95,kaynakMetin:'TAKS=0,30'},KAKS:{deger:1.2,kaynakMetin:'KAKS=1,20'},Hmax:{deger:12.5,birim:'m',kaynakMetin:'Hmax=12,50 m'},
    katAdedi:{deger:4,kaynakMetin:'Hmax=12,50 m'},cekmeler:{on:{deger:5,birim:'m',kaynakMetin:'Ön bahçe çekme mesafesi 5,00 m'},arka:{deger:3,birim:'m',kaynakMetin:'arka bahçe 3,00 m'},sag:null,sol:null}};
  return Promise.resolve({ok:true,status:200,text:function(){return Promise.resolve(JSON.stringify({choices:[{message:{content:JSON.stringify(j)}}]}));}});};
w.DP={cur:function(){return {id:'p1',feature:{type:'Feature',geometry:{type:'Polygon',coordinates:[[[30,36],[30.000222,36],[30.000222,36.00027],[30,36.00027],[30,36]]]}}};}};
w.eval(fs.readFileSync('imar-3d.js','utf8'));w.eval(fs.readFileSync('imar-ek.js','utf8'));
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
var d=w.document,out=[];function t(a,b){out.push([a,b?'GEÇTİ':'KALDI']);}
(async function(){
  await sleep(700);
  t('Panel kuruldu (#imarEk)',!!d.getElementById('imarEk'));
  d.getElementById('ekTaA').value=metin;
  d.getElementById('ekOkA').click();await sleep(100);
  t('Onay kutusu işaretsizken Groq çağrısı YOK (model listesi dahil)',calls.length===0);
  d.getElementById('ekOnay').checked=true;d.getElementById('ekOkA').click();await sleep(400);
  var chat=calls.filter(function(c){return /chat\/completions/.test(c.url);});
  t('Yapıştırılan metinle tek metin isteği; görsel (image_url) YOK',chat.length===1&&!/image_url/.test(chat[0].body));
  t('T.C. kimlik no Groq\'a gitmeden maskelendi',/MASKEL/.test(chat[0].body)&&!/12345678901/.test(chat[0].body));
  t('Temperature 0 + JSON modu',/"temperature":0/.test(chat[0].body)&&/json_object/.test(chat[0].body));
  var rows=d.querySelectorAll('#ekRes tr[data-k]'),red=d.querySelector('#ekRes .ekRd');
  t('5 alan onay bekliyor (TAKS, KAKS, Hmax, ön, arka) — kat=4 reddedildi','rows='+rows.length,rows.length===5&&red&&/katAdedi/.test(red.textContent));
  t('Onaysız değer forma YAZILMADI',d.getElementById('iTaks').value==='');
  Array.prototype.forEach.call(d.querySelectorAll('.ekC'),function(c){c.checked=true;});
  d.getElementById('ekUy').click();
  t('Onaylanan değerler forma aktarıldı (TAKS 0,3 / ön çekme 5 / Hmax 12,5)',d.getElementById('iTaks').value==='0,3'&&d.getElementById('iCo').value==='5'&&d.getElementById('iHmax').value==='12,5');
  t('Onay kutusu (iOk) kullanıcıya bırakıldı: kapalı',!d.getElementById('iOk'));
  d.getElementById('ekPk').value='1: 100,00\n2: 102,00\n3: 103,50';d.getElementById('ekKotB').click();
  var ko=d.getElementById('ekKotO').textContent;
  t('Kot hesabı: düzlem eğimi gösterilir ve DEM yoksa belirtilir',/Belge kotlarından eğim/.test(ko)&&/DEM/.test(ko));
  d.getElementById('ekPk').value='';d.getElementById('ekKotB').click();
  t('Kot yoksa DEM\'e sessizce düşülmez, not görünür',/Kot belgede yok/.test(d.getElementById('ekKotO').textContent));
  console.log('| Test | Sonuç |\n|---|---|');out.forEach(function(r){console.log('| '+r[0]+' | '+r[1]+' |');});
  process.exit(out.some(function(r){return r[1]==='KALDI';})?1:0);
})();
