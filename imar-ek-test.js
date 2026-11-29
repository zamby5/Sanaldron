var EK=require('./imar-ek.js'),IMAR=require('./imar-3d.js'),ok=0,bad=0,rows=[];
function t(ad,beklenen,bulunan,pass){rows.push([ad,beklenen,bulunan,pass?'GEÇTİ':'KALDI']);pass?ok++:bad++;}
function near(a,b,e){return Math.abs(a-b)<(e||1e-6);}
/* 1) 3 kotlu parsel: z=0.10x+0.05y+10 → eğim %11,18 */
var pts=[{x:0,y:0,z:10},{x:20,y:0,z:12},{x:0,y:30,z:11.5}],d=EK.kotDuzlemi(pts);
t('Kot düzlemi (3 nokta) eğim %','11,18',d&&d.egimYuzde.toFixed(2),d&&near(d.egimYuzde,Math.hypot(.1,.05)*100,1e-6));
t('Düzlem z(10,10)','11,50',d&&d.z(10,10).toFixed(2),d&&near(d.z(10,10),11.5,1e-6));
var d2=EK.kotDuzlemi([{x:0,y:0,z:10},{x:0,y:30,z:11.5}]);t('2 nokta: hat eğimi %','5,00',d2&&d2.egimYuzde.toFixed(2),d2&&d2.tur==='hat'&&near(d2.egimYuzde,5,1e-6));
t('1 nokta → düz kabul (null)','null',String(EK.kotDuzlemi([{x:0,y:0,z:1}])),EK.kotDuzlemi([{x:0,y:0,z:1}])===null);
var d3=EK.kotDuzlemi([{x:0,y:0,z:0},{x:10,y:0,z:1},{x:20,y:0,z:2}]);t('3 doğrusal nokta → hat %10','10,00',d3&&d3.egimYuzde.toFixed(2),d3&&d3.tur==='hat'&&near(d3.egimYuzde,10));
var ef=EK.egimFarki(11.18,4.0);t('Kaynak farkı 7,18 puan → tutarsız','true',String(ef.tutarsiz),ef.tutarsiz===true);
t('Kaynak farkı 3 puan → tutarlı','false',String(EK.egimFarki(8,5).tutarsiz),EK.egimFarki(8,5).tutarsiz===false);
/* 2) Plan notu fixture + metinde olmayan sayı reddi */
var metin='Plan notu: Ön bahçe çekme mesafesi 5,00 m, yan bahçe çekme mesafesi 3,00 m, arka bahçe 3.00 m olacaktır. TAKS=0,30 KAKS (Emsal)=1,20 Hmax=12,50 m dir.';
var raw={TAKS:{deger:0.30,birim:'',guven:.9,kaynakMetin:'TAKS=0,30'},KAKS:{deger:1.2,kaynakMetin:'KAKS (Emsal)=1,20'},Hmax:{deger:12.5,birim:'m',kaynakMetin:'Hmax=12,50 m'},
 katAdedi:{deger:4,kaynakMetin:'Hmax=12,50 m'},cekmeler:{on:{deger:5,birim:'m',kaynakMetin:'Ön bahçe çekme mesafesi 5,00 m'},sag:{deger:3,kaynakMetin:'yan bahçe çekme mesafesi 3,00 m'},arka:{deger:3,kaynakMetin:'arka bahçe 3.00 m'},sol:null},
 yolKotu:{deger:101.25,birim:'m',kaynakMetin:'kot 101,25'}};
var A=EK.normalizeA(raw,metin);
t('TAKS/KAKS/Hmax/çekmeler doğru çıkarıldı','0.3/1.2/12.5/5/3/3',[A.alan.TAKS&&A.alan.TAKS.deger,A.alan.KAKS&&A.alan.KAKS.deger,A.alan.Hmax&&A.alan.Hmax.deger,A.alan.cekmeOn&&A.alan.cekmeOn.deger,A.alan.cekmeSag&&A.alan.cekmeSag.deger,A.alan.cekmeArka&&A.alan.cekmeArka.deger].join('/'),
  A.alan.TAKS.deger===.3&&A.alan.KAKS.deger===1.2&&A.alan.Hmax.deger===12.5&&A.alan.cekmeOn.deger===5&&A.alan.cekmeSag.deger===3&&A.alan.cekmeArka.deger===3);
t('katAdedi=4 reddi (kaynakMetin\'de 4 yok)','red',A.alan.katAdedi?'kabul':'red',!A.alan.katAdedi&&A.red.some(function(r){return r.alan==='katAdedi';}));
t('yolKotu 101,25 reddi (belge metninde yok)','red',A.alan.yolKotu?'kabul':'red',!A.alan.yolKotu);
t('Belgede olmayan alan (sol çekme) null → alan yok','yok',A.alan.cekmeSol?'var':'yok',!A.alan.cekmeSol);
var A2=EK.normalizeA({TAKS:{deger:0.35,kaynakMetin:'TAKS=0,35'}},metin);t('Uydurma TAKS=0,35 (metinde yok) reddedilir','red',A2.alan.TAKS?'kabul':'red',!A2.alan.TAKS);
var A3=EK.normalizeA({TAKS:{deger:0.3,kaynakMetin:'TAKS 0,30'}},metin);t('kaynakMetin belgede birebir yok → red','red',A3.alan.TAKS?'kabul':'red',!A3.alan.TAKS);
t('Model görsel yolu (metin yok): alıntı kontrolü atlanır, sayı kontrolü sürer','kabul',EK.normalizeA({TAKS:{deger:.3,kaynakMetin:'TAKS 0,30'}},null).alan.TAKS?'kabul':'red',!!EK.normalizeA({TAKS:{deger:.3,kaynakMetin:'TAKS 0,30'}},null).alan.TAKS);
var B=EK.normalizeB([{konu:'TAKS',deger:.3,kaynakMetin:'TAKS=0,30'},{konu:'Hmax',deger:15,kaynakMetin:'Hmax=15 m'},{konu:'çatı',deger:'çatı eğimi serbest',kaynakMetin:'zzz'}],metin);
t('B: 1 geçerli, 2 red','1/2',B.liste.length+'/'+B.red.length,B.liste.length===1&&B.red.length===2);
var cl=EK.celiskiler({Hmax:{deger:12.5}},[{konu:'Hmax',deger:9.5,kaynakMetin:'Hmax=9,50'}]);t('A–B çelişkisi bulunur','1',String(cl.length),cl.length===1);
t('TC kimlik maskeleme','[MASKELİ]',EK.maskele('malik 12345678901 ada').match(/\[MASKELİ\]/)[0],/MASKEL/.test(EK.maskele('malik 12345678901 ada')));
t('Mantık: TAKS 1,2 uyarı','1 uyarı',EK.mantik({taks:1.2,cekme:{on:5}}).length+' uyarı',EK.mantik({taks:1.2}).length===1);
/* 3) Okuma yolu: metin katmanlı PDF'te görsel model çağrılmaz */
var y=EK.okumaYolu({pdfMetin:new Array(60).join('x'),gorsel:true,vizModel:'v',anahtar:true});t('Metin katmanlı PDF → görsel model YOK','metin-pdf/false',y.yol+'/'+y.gorselModel,y.yol==='metin-pdf'&&y.gorselModel===false);
y=EK.okumaYolu({gorsel:true,vizModel:null,anahtar:true});t('Taranmış belge + görsel model yok → elle','elle',y.yol,y.yol==='elle'&&/elle/.test(y.neden));
y=EK.okumaYolu({gorsel:true,vizModel:'q',anahtar:true});t('Taranmış belge + model var → groq-gorsel','groq-gorsel',y.yol,y.yol==='groq-gorsel');
t('Görsel model seçimi (listeden)','qwen/qwen3.8-27b',EK.gorselModeliSec(['openai/gpt-oss-120b','whisper-large-v3','qwen/qwen3.8-27b']),EK.gorselModeliSec(['openai/gpt-oss-120b','whisper-large-v3','qwen/qwen3.8-27b'])==='qwen/qwen3.8-27b');
t('Görsel model yoksa null','null',String(EK.gorselModeliSec(['openai/gpt-oss-120b'])),EK.gorselModeliSec(['openai/gpt-oss-120b'])===null);
/* 4) Sahne planı */
var P=EK.sahnePlani({poi:true,belge:true});t('Toplam süre (POI var)','46',P.toplam.toFixed(1),near(P.toplam,46));
var P2=EK.sahnePlani({poi:false,belge:true});t('POI yoksa sahne atlanır, süre kısalır','38',P2.toplam.toFixed(1)+' / poi sahnesi '+(P2.sahneler.some(function(s){return s.ad==='poi';})?'var':'yok'),near(P2.toplam,38)&&!P2.sahneler.some(function(s){return s.ad==='poi';}));
var P3=EK.sahnePlani({poi:true,belge:true,sure:{don:40}});t('Süre 60 sn\'yi aşamaz (ölçeklenir)','60',P3.toplam.toFixed(1),near(P3.toplam,60));
t('360° sahnesi 10 sn','10',String(P.sahneler.filter(function(s){return s.ad==='don';})[0].sure),near(P.sahneler.filter(function(s){return s.ad==='don';})[0].sure,10));
t('Tam 360° döner: son açı = ilk + 360','405',String(EK.donusAcisi(45,1)),near(EK.donusAcisi(45,1),405)&&near(EK.donusAcisi(45,0),45));
var mono=true,prev=-1,u;for(u=0;u<=1.0001;u+=.02){var a=EK.donusAcisi(0,u);if(a<prev-1e-9)mono=false;prev=a;}
t('Dönüş monoton + başı/sonu yumuşak (hız≈0)','monoton, v(0)<v(.5)',(EK.donusAcisi(0,.02)-EK.donusAcisi(0,0)).toFixed(2)+'° < '+(EK.donusAcisi(0,.52)-EK.donusAcisi(0,.5)).toFixed(2)+'°',mono&&(EK.donusAcisi(0,.02)-EK.donusAcisi(0,0))<(EK.donusAcisi(0,.52)-EK.donusAcisi(0,.5))/5);
/* 5) POI */
var pl=[{ad:'A Havalimanı',kat:'airport',lat:36,lng:30,mesafeM:12000},{ad:'B Hastane',kat:'hospital',lat:36,lng:30,mesafeM:3000},{ad:'C Hastane',kat:'hospital',lat:36,lng:30,mesafeM:5000},
 {ad:'D Okul',kat:'school',lat:36,lng:30,mesafeM:800},{ad:'E AVM',kat:'mall',lat:36,lng:30,mesafeM:2500},{ad:'F Merkez',kat:'center',lat:36,lng:30,mesafeM:4000},{ad:'G Plaj',kat:'beach',lat:36,lng:30,mesafeM:6000},{ad:'H Yol',kat:'road',lat:36,lng:30,mesafeM:900},{ad:'koordinatsız',kat:'mall',mesafeM:10}];
var s=EK.poiSec(pl,6);t('POI ≤6, her kategoriden en yakın, koordinatsız elenir','6; hastane=B',s.length+'; '+(s.filter(function(x){return x.kat==='hospital';})[0]||{}).ad,s.length===6&&s.filter(function(x){return x.kat==='hospital';})[0].ad==='B Hastane'&&!s.some(function(x){return x.ad==='koordinatsız';}));
t('pois boş → boş liste (POI sahnesi atlanır)','0',String(EK.poiSec([],6).length),EK.poiSec([]).length===0);
t('Halka yarıçapları','[2000,5000,10000,20000] (12 km için)',JSON.stringify(EK.halkalar(12000)),JSON.stringify(EK.halkalar(12000))==='[2000,5000,10000,20000]');
/* 6) Etiket çakışma: aynı noktaya 6 etiket */
var L=[];for(var i=0;i<6;i++)L.push({x:500+i*10,y:300+i,w:220,h:28});var c0=EK.cakisma(L);EK.dodge(L,40,700,4);var c1=EK.cakisma(L,0);
t('Etiket çakışması (önce→sonra)','>0 → 0',c0+' → '+c1,c0>0&&c1===0);
var L2=[];for(i=0;i<6;i++)L2.push({x:500,y:690,w:220,h:28});EK.dodge(L2,40,700,4);t('Alt sınırda yığılma: çakışma 0 ve sınır içinde','0',EK.cakisma(L2,0)+' / maxY='+Math.max.apply(null,L2.map(function(q){return q.y+q.h/2;})).toFixed(0),EK.cakisma(L2,0)===0&&Math.max.apply(null,L2.map(function(q){return q.y+q.h/2;}))<=700.01&&Math.min.apply(null,L2.map(function(q){return q.y-q.h/2;}))>=39.99);
/* 7) Profil (20×30 parsel, ön 5 / yan 3 / arka 3) */
var g={type:'Polygon',coordinates:[[[30,36],[30.000222,36],[30.000222,36.00027],[30,36.00027],[30,36]]]},ring=IMAR.ringOf(g).ring;
var res=IMAR.hesapla(ring,{taks:.3,kaks:1.2,hmax:12.5,katAdedi:null,katYuksekligi:null,cekme:{on:5,arka:3,sag:3,sol:3},yolKenar:0});
var pr=EK.profil(res,d,{sifir:100,yol:null});t('Kesit profili üretilir (zemin eğimli, bina tabanı ±0,00=100)','ds=25; z0=100',pr?pr.ds.length+'; '+pr.bina.z0:'null',pr&&pr.ds.length===25&&pr.bina.z0===100&&pr.bina.s0>=pr.smin);
var pr2=EK.profil(res,null,{sifir:null,yol:null});t('Kot yoksa düz kabul işaretlenir','duz=true',String(pr2.duz),pr2.duz===true);
console.log('| # | Test | Beklenen | Bulunan | Sonuç |\n|---|---|---|---|---|');rows.forEach(function(r,i){console.log('| '+(i+1)+' | '+r.join(' | ')+' |');});console.log('\nGeçen: '+ok+'  Kalan: '+bad);process.exit(bad?1:0);
