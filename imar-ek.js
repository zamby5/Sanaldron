/* ═════════ imar-ek.js — ÇEKİRDEK (saf fonksiyonlar; tarayıcısız çalışır) ═════════
   Belge okuma doğrulaması, çap kotları (en küçük kareler düzlemi), POI seçimi, sahne planı, etiket çakışma çözümü. */
(function(root){
'use strict';
var EK={};
var IBARE='Örnek yapılaşma simülasyonudur. Bağlayıcı değildir; resmî imar durumu belgesi esastır.';
EK.IBARE=IBARE;

/* ── Metin / sayı doğrulama (AI uydurmasına karşı) ── */
function trNorm(s){return String(s==null?'':s).toLocaleLowerCase('tr').replace(/\s+/g,' ').trim();}
EK.trNorm=trNorm;
/* Metindeki tüm sayıları aday değer olarak çıkarır. "1.200,50" → 1200.5 ; "5,00" → 5 ; "1.200" → hem 1.2 hem 1200 */
EK.sayilar=function(text){var out=[],re=/\d+(?:[.,]\d+)*/g,m,t,pc,pd,last;
  text=String(text==null?'':text);
  while((m=re.exec(text))){t=m[0];pc=t.indexOf(',')>=0;pd=t.indexOf('.')>=0;
    if(pc&&pd){last=Math.max(t.lastIndexOf(','),t.lastIndexOf('.'));
      out.push(parseFloat(t.slice(0,last).replace(/[.,]/g,'')+'.'+t.slice(last+1)));}
    else if(pc||pd){var sep=pc?',':'.',parts=t.split(sep);
      if(parts.length>2){out.push(parseFloat(parts.join('')));}          /* 1.234.567 */
      else{out.push(parseFloat(parts[0]+'.'+parts[1]));
        if(parts[1].length===3)out.push(parseFloat(parts[0]+parts[1]));}  /* 1.200 belirsiz: iki aday */
    }else out.push(parseFloat(t));}
  return out.filter(function(n){return isFinite(n);});};
/* sayı kaynakMetin içinde gerçekten geçiyor mu */
EK.sayiVarMi=function(deger,kaynakMetin){var n=typeof deger==='number'?deger:parseFloat(String(deger).replace(',','.'));
  if(!isFinite(n))return false;
  return EK.sayilar(kaynakMetin).some(function(x){return Math.abs(x-n)<1e-6;});};
/* kaynakMetin belgenin gerçek metninde geçiyor mu (boşluk/büyük-küçük harf duyarsız) */
EK.alintiVarMi=function(kaynakMetin,belgeMetni){var a=trNorm(kaynakMetin),b=trNorm(belgeMetni);return a.length>0&&b.indexOf(a)>=0;};
/* TC kimlik no benzeri 11 haneli dizileri Groq'a gitmeden maskele */
EK.maskele=function(text){return String(text==null?'':text).replace(/\b\d{11}\b/g,'[MASKELİ]');};

/* ── Şemalar ── */
EK.ALAN_A=['TAKS','KAKS','Hmax','katAdedi','katYuksekligi','cekmeOn','cekmeArka','cekmeSag','cekmeSol','yolGenisligi',
  'yolKotu','sifirKotu','kotFarki','hmaxBaz','planFonksiyonu','nizam','belediye','belgeNo','belgeTarihi','belgeTuru'];
EK.SAYISAL_A=['TAKS','KAKS','Hmax','katAdedi','katYuksekligi','cekmeOn','cekmeArka','cekmeSag','cekmeSol','yolGenisligi','yolKotu','sifirKotu','kotFarki'];
EK.KONU_B=['TAKS','KAKS','Hmax','kat','çekme','çıkma','bodrum','çatı','otopark','diğer'];

function ent(o){return (o&&typeof o==='object')?o:null;}
/* Tek alan doğrulama: sayısal değer kaynakMetin'de geçmeli; (metin biliniyorsa) kaynakMetin belgede geçmeli */
EK.dogrulaAlan=function(e,sayisal,belgeMetni){var o=ent(e);
  if(!o||o.deger==null||o.deger==='')return null;                         /* belgede yok → null */
  var r={deger:o.deger,birim:o.birim||'',guven:(typeof o.guven==='number'?o.guven:null),kaynakMetin:String(o.kaynakMetin||''),durum:'onay_bekliyor',neden:''};
  if(sayisal){var n=typeof o.deger==='number'?o.deger:parseFloat(String(o.deger).replace(',','.'));
    if(!isFinite(n)){r.durum='red';r.neden='Sayısal değer okunamadı';return r;}
    r.deger=n;
    if(!r.kaynakMetin){r.durum='red';r.neden='kaynakMetin yok';return r;}
    if(!EK.sayiVarMi(n,r.kaynakMetin)){r.durum='red';r.neden='Değer kaynakMetin içinde geçmiyor';return r;}}
  else{r.deger=String(o.deger);
    if(!r.kaynakMetin){r.durum='red';r.neden='kaynakMetin yok';return r;}
    if(/\d/.test(r.deger)&&!EK.sayiVarMi(r.deger.match(/\d+(?:[.,]\d+)?/)[0],r.kaynakMetin)){r.durum='red';r.neden='Sayı kaynakMetin içinde geçmiyor';return r;}}
  if(belgeMetni!=null&&belgeMetni!==''&&!EK.alintiVarMi(r.kaynakMetin,belgeMetni)){r.durum='red';r.neden='kaynakMetin belge metninde bulunamadı';}
  return r;};

/* Yuva A: belge → düz alan sözlüğü. Girdi: modelin JSON'u (düz veya iç içe), çıktı: {alan:{...doğrulanmış}} */
EK.normalizeA=function(raw,belgeMetni){var out={},red=[],ham=raw&&typeof raw==='object'?raw:{},flat={};
  function put(k,v){flat[k]=v;}
  var ck=ent(ham.cekmeler)||{},kt=ent(ham.kotlar)||{},kim=ent(ham.belgeKimligi)||{};
  ['TAKS','KAKS','Hmax','katAdedi','katYuksekligi','yolGenisligi','planFonksiyonu','nizam'].forEach(function(k){put(k,ham[k]);});
  put('cekmeOn',ck.on!=null?ck.on:ck.ön);put('cekmeArka',ck.arka);put('cekmeSag',ck.sag!=null?ck.sag:ck.sağ);put('cekmeSol',ck.sol);
  put('yolKotu',kt.yolKotu!=null?kt.yolKotu:ham.yolKotu);put('sifirKotu',kt.sifirKotu!=null?kt.sifirKotu:ham.sifirKotu);
  put('kotFarki',kt.kotFarki!=null?kt.kotFarki:ham.kotFarki);put('hmaxBaz',kt.hmaxBaz!=null?kt.hmaxBaz:ham.hmaxBaz);
  put('belediye',kim.belediye!=null?kim.belediye:ham.belediye);put('belgeNo',kim.no!=null?kim.no:ham.belgeNo);
  put('belgeTarihi',kim.tarih!=null?kim.tarih:ham.belgeTarihi);put('belgeTuru',kim.tur!=null?kim.tur:ham.belgeTuru);
  EK.ALAN_A.forEach(function(k){var v=EK.dogrulaAlan(flat[k],EK.SAYISAL_A.indexOf(k)>=0,belgeMetni);
    if(v){if(v.durum==='red')red.push({alan:k,neden:v.neden,deger:v.deger});else out[k]=v;}});
  var pk=[];(Array.isArray(kt.parselKotlari)?kt.parselKotlari:(Array.isArray(ham.parselKotlari)?ham.parselKotlari:[])).forEach(function(p){
    if(!p)return;var v=EK.dogrulaAlan({deger:p.kot,birim:'m',guven:p.guven,kaynakMetin:p.kaynakMetin},true,belgeMetni);
    if(v&&v.durum!=='red')pk.push({etiket:String(p.etiket==null?'':p.etiket),kot:v.deger,kaynakMetin:v.kaynakMetin});
    else if(v)red.push({alan:'parselKotu '+(p.etiket||''),neden:v.neden,deger:v.deger});});
  return {alan:out,parselKotlari:pk,red:red};};

/* Yuva B: plan notları → [{konu,deger,birim,kaynakMetin}] */
EK.normalizeB=function(raw,belgeMetni){var arr=Array.isArray(raw)?raw:(raw&&Array.isArray(raw.liste)?raw.liste:(raw&&Array.isArray(raw.maddeler)?raw.maddeler:[])),ok=[],red=[];
  arr.forEach(function(m){if(!m||typeof m!=='object')return;
    var konu=EK.KONU_B.indexOf(m.konu)>=0?m.konu:'diğer',
      sayisal=['TAKS','KAKS','Hmax','kat','çekme'].indexOf(konu)>=0,
      v=EK.dogrulaAlan({deger:m.deger,birim:m.birim,guven:m.guven,kaynakMetin:m.kaynakMetin},sayisal,belgeMetni);
    if(!v)return;v.konu=konu;
    if(v.durum==='red')red.push({konu:konu,neden:v.neden,deger:v.deger});else ok.push(v);});
  return {liste:ok,red:red};};

/* A ve B arasında çelişki: aynı alan farklı değerde mi (karar kullanıcıda) */
EK.celiskiler=function(A,B){var c=[],mp={TAKS:'TAKS',KAKS:'KAKS',Hmax:'Hmax',kat:'katAdedi'};
  (B||[]).forEach(function(m){var k=mp[m.konu];if(!k||!A||!A[k]||typeof m.deger!=='number')return;
    if(Math.abs(A[k].deger-m.deger)>1e-9)c.push({alan:k,belge:A[k].deger,planNotu:m.deger,kaynakMetin:m.kaynakMetin});});
  return c;};

/* Okuma sırası (15.2): yapıştırılan metin > PDF metin katmanı > görsel model > elle. OCR/görsel model yalnız son çare. */
EK.okumaYolu=function(s){s=s||{};
  if(s.yapistir&&String(s.yapistir).trim().length>=20)return {yol:'metin-yapistir',gorselModel:false};
  if(s.pdfMetin&&String(s.pdfMetin).trim().length>=40)return {yol:'metin-pdf',gorselModel:false};
  if(s.gorsel&&s.vizModel&&s.anahtar)return {yol:'groq-gorsel',gorselModel:true};
  if(s.gorsel)return {yol:'elle',gorselModel:false,neden:'Görsel okuma şu an yok, alanları elle gir'};
  return {yol:'elle',gorselModel:false,neden:'Belge girilmedi'};};

/* Groq model listesinden görsel destekli modeli seç (kimlik koda sabitlenmez) */
EK.gorselModeliSec=function(ids){ids=(ids||[]).filter(function(x){return typeof x==='string'&&!/whisper|tts|guard|embed|orpheus|distil/i.test(x);});
  var re=/vision|[-_/]vl|qwen3\.\d+-\d+b|llava|pixtral|llama-4|maverick|scout|gemma-?3/i,c=ids.filter(function(x){return re.test(x)&&!/guard/i.test(x);});
  if(!c.length)return null;var pref=c.filter(function(x){return /^qwen\/qwen3\.\d+-\d+b$/.test(x);});return (pref[0]||c[0]);};
EK.metinModeliSec=function(ids,tercih){ids=ids||[];if(tercih&&ids.indexOf(tercih)>=0)return tercih;
  var g=ids.filter(function(x){return /gpt-oss-120b/.test(x);});if(g.length)return g[0];
  g=ids.filter(function(x){return /gpt-oss/.test(x);});return g[0]||null;};

/* Mantık denetimi */
EK.mantik=function(v){var w=[];v=v||{};
  if(v.taks!=null&&(v.taks<=0||v.taks>1))w.push('TAKS 0 ile 1 arasında olmalı.');
  ['on','arka','sag','sol'].forEach(function(k){if(v.cekme&&v.cekme[k]!=null&&v.cekme[k]<0)w.push('Çekmeler negatif olamaz ('+k+').');});
  ['yolKotu','sifirKotu'].forEach(function(k){if(v[k]!=null&&!isFinite(v[k]))w.push('Kot sayısal olmalı ('+k+').');});
  return w;};

/* ── Çap kotları: en küçük kareler düzlemi ──
   pts: [{x,y,z}] yerel metre. ≥3 doğrusal olmayan nokta → düzlem; 2 nokta (veya doğrusal) → hat boyunca eğim; <2 → null (düz kabul). */
EK.kotDuzlemi=function(pts){var n=pts?pts.length:0,i;
  if(n<2)return null;
  var mx=0,my=0,mz=0;pts.forEach(function(p){mx+=p.x;my+=p.y;mz+=p.z;});mx/=n;my/=n;mz/=n;
  var sxx=0,sxy=0,syy=0,sxz=0,syz=0;
  pts.forEach(function(p){var dx=p.x-mx,dy=p.y-my,dz=p.z-mz;sxx+=dx*dx;sxy+=dx*dy;syy+=dy*dy;sxz+=dx*dz;syz+=dy*dz;});
  var det=sxx*syy-sxy*sxy,sc=(sxx+syy)*(sxx+syy);
  function res(a,b,tur){var sl=Math.hypot(a,b);return {a:a,b:b,c:mz-a*mx-b*my,mx:mx,my:my,mz:mz,egimYuzde:sl*100,
    yon:(sl>1e-12?(Math.atan2(-a,-b)*180/Math.PI+360)%360:null),tur:tur,n:n,z:function(x,y){return mz+a*(x-mx)+b*(y-my);}};}
  if(n>=3&&sc>0&&Math.abs(det)>1e-9*sc){var a=(sxz*syy-syz*sxy)/det,b=(syz*sxx-sxz*sxy)/det;return res(a,b,'düzlem');}
  /* doğrusal / 2 nokta: ana yön boyunca doğrusal regresyon */
  var ex,ey,best=0,j;for(i=0;i<n;i++)for(j=i+1;j<n;j++){var d=Math.hypot(pts[i].x-pts[j].x,pts[i].y-pts[j].y);if(d>best){best=d;ex=(pts[j].x-pts[i].x)/d;ey=(pts[j].y-pts[i].y)/d;}}
  if(!(best>1e-9))return null;
  var sss=0,ssz=0;pts.forEach(function(p){var s=(p.x-mx)*ex+(p.y-my)*ey;sss+=s*s;ssz+=s*(p.z-mz);});
  if(!(sss>1e-12))return null;var m=ssz/sss;return res(m*ex,m*ey,'hat');};
EK.egimFarki=function(belgeYuzde,digerYuzde){if(belgeYuzde==null||digerYuzde==null)return null;var d=Math.abs(belgeYuzde-digerYuzde);return {fark:d,tutarsiz:d>5};};

/* ── POI ── */
EK.POI_KAT={airport:'Havalimanı',hospital:'Hastane',school:'Okul',mall:'Çarşı/AVM',center:'Şehir merkezi',beach:'Deniz',water:'Göl/Baraj',road:'Ana yol',landmark:'Önemli yer'};
EK.POI_SIRA=['airport','hospital','school','mall','center','beach','water','road','landmark'];
/* en çok n önemli yer: her kategoriden en yakın, sonra yakından uzağa. Girdi: [{ad,kat,lat,lng,mesafeM,sureDk,rotaTipi,kaynak}] */
EK.poiSec=function(list,n){n=n||6;var by={},out=[];
  (list||[]).forEach(function(p){if(!p||p.lat==null||p.lng==null||!isFinite(p.lat)||!isFinite(p.lng)||!p.ad)return;
    var k=EK.POI_SIRA.indexOf(p.kat)>=0?p.kat:'landmark';if(!by[k]||p.mesafeM<by[k].mesafeM)by[k]=p;});
  EK.POI_SIRA.forEach(function(k){if(by[k]&&out.length<n)out.push(by[k]);});
  return out.sort(function(a,b){return a.mesafeM-b.mesafeM;});};
EK.mesafeTxt=function(m){return m>=1000?(m/1000).toFixed(m>=10000?0:1).replace('.',',')+' km':Math.round(m)+' m';};
/* Mesafe halkası yarıçapları (m): en uzak POI'yi kapsayan ≤4 halka */
EK.halkalar=function(maxM){var A=[250,500,1000,2000,5000,10000,20000,50000,100000],o=[],i;
  for(i=0;i<A.length;i++){o.push(A[i]);if(A[i]>=maxM)break;}return o.slice(-4);};

/* ── Etiket çakışma çözümü (dikey kaydırma, iteratif) ── L:[{x,y,w,h}] merkez koordinat; sınır: [ymin,ymax] ── */
EK.dodge=function(L,ymin,ymax,gap){gap=gap==null?4:gap;var idx=L.map(function(_,i){return i;}).sort(function(a,b){return L[a].y-L[b].y;}),
  pass,i,j,A,B,ov;
  function ovx(p,q){return Math.abs(p.x-q.x)<(p.w+q.w)/2;}
  for(pass=0;pass<4;pass++){
    /* yukarıdan aşağı: çakışanı aşağı it */
    for(i=0;i<idx.length;i++){B=L[idx[i]];if(B.y-B.h/2<ymin)B.y=ymin+B.h/2;
      for(j=0;j<i;j++){A=L[idx[j]];if(ovx(A,B)){ov=(A.y+A.h/2+gap)-(B.y-B.h/2);if(ov>0)B.y+=ov;}}}
    /* aşağıdan yukarı: alt sınırı aşanı yukarı it, üsttekileri de yukarı kaydır */
    for(i=idx.length-1;i>=0;i--){B=L[idx[i]];if(B.y+B.h/2>ymax)B.y=ymax-B.h/2;
      for(j=i+1;j<idx.length;j++){A=L[idx[j]];if(ovx(A,B)){ov=(B.y+B.h/2+gap)-(A.y-A.h/2);if(ov>0)B.y-=ov;}}}
  }
  return L;};
EK.cakisma=function(L,gap){gap=gap||0;var i,j,a,b,c=0;for(i=0;i<L.length;i++)for(j=i+1;j<L.length;j++){a=L[i];b=L[j];
  if(Math.abs(a.x-b.x)<(a.w+b.w)/2&&Math.abs(a.y-b.y)<(a.h+b.h)/2-gap+1e-9)c++;}return c;};

/* ── Sahne planı (16.1) ── */
EK.SAHNE=[['parsel',3],['belge',4],['cekme',5],['yapi',3],['bina',6],['don',10],['poi',8],['ozet',4],['cta',3]];
EK.MAXSN=60;
EK.sahnePlani=function(o){o=o||{};var d=o.sure||{},L=[],t=0,tot=0,k;
  EK.SAHNE.forEach(function(s){if(s[0]==='poi'&&!o.poi)return;if(s[0]==='belge'&&!o.belge)return;if(s[0]==='cta'&&o.cta===false)return;
    var du=d[s[0]]!=null?+d[s[0]]:s[1];if(!(du>0))du=s[1];L.push({ad:s[0],sure:du});tot+=du;});
  k=tot>EK.MAXSN?EK.MAXSN/tot:1;
  L.forEach(function(s){s.sure*=k;s.t0=t;t+=s.sure;s.t1=t;});
  return {sahneler:L,toplam:t};};
EK.ease=function(u){u=u<0?0:u>1?1:u;return u<.5?4*u*u*u:1-Math.pow(-2*u+2,3)/2;};
EK.easeO=function(u){u=u<0?0:u>1?1:u;return 1-Math.pow(1-u,3);};
EK.sahneBul=function(plan,t){var i,s;for(i=0;i<plan.sahneler.length;i++){s=plan.sahneler[i];if(t<s.t1||i===plan.sahneler.length-1)return {i:i,s:s,u:Math.min(1,Math.max(0,(t-s.t0)/(s.t1-s.t0)))};}};
EK.donusAcisi=function(b0,u){return b0+360*EK.ease(u);};

/* Kot kesiti çizimi için yoldan arkaya profil: res (IMAR.hesapla çıktısı), duzlem (kotDuzlemi), kot={sifir,yol} → {ds:[{s,z}], bina:{s0,s1,z0}} */
EK.profil=function(res,duzlem,kot){if(!res||!res.road||!res.rect)return null;
  var ro=res.road,pts=res.xy,toL=function(p){var dx=p[0]-ro.a[0],dy=p[1]-ro.a[1];return [dx*ro.d[0]+dy*ro.d[1],dx*ro.n[0]+dy*ro.n[1]];},
    L=pts.map(toL),R=res.rect.map(toL),ymin=1e9,ymax=-1e9,xs=0;
  L.forEach(function(p){ymin=Math.min(ymin,p[1]);ymax=Math.max(ymax,p[1]);});R.forEach(function(p){xs+=p[0]/R.length;});
  var base=kot.sifir!=null?kot.sifir:(kot.yol!=null?kot.yol:0),ds=[],i,N=24,s,pw,z;
  var cx=ro.a[0]+xs*ro.d[0]+0*ro.n[0],cy=ro.a[1]+xs*ro.d[1];
  for(i=0;i<=N;i++){s=ymin+(ymax-ymin)*i/N;
    if(duzlem){pw=[ro.a[0]+xs*ro.d[0]+s*ro.n[0],ro.a[1]+xs*ro.d[1]+s*ro.n[1]];z=duzlem.z(pw[0],pw[1]);}else z=base;
    ds.push({s:s,z:z});}
  var s0=1e9,s1=-1e9;R.forEach(function(p){s0=Math.min(s0,p[1]);s1=Math.max(s1,p[1]);});
  var zr=duzlem?duzlem.z(ro.a[0]+xs*ro.d[0]+s0*ro.n[0],ro.a[1]+xs*ro.d[1]+s0*ro.n[1]):base;
  return {ds:ds,smin:ymin,smax:ymax,bina:{s0:s0,s1:s1,z0:(kot.sifir!=null?kot.sifir:zr)},taban:base,duz:!duzlem};};

if(typeof module!=='undefined'&&module.exports)module.exports=EK;
root.IMAR_EK=EK;

/* ═════════ TARAYICI BÖLÜMÜ ═════════ */
if(typeof document==='undefined'||typeof window==='undefined')return;
var K=Math.PI/180,IMAR=root.IMAR,PDFJS_V='3.11.174',PDFJS='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/'+PDFJS_V+'/pdf.min.js',PDFW='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/'+PDFJS_V+'/pdf.worker.min.js';
function $(i){return document.getElementById(i);}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function num(v){var n=parseFloat(String(v==null?'':v).replace(',','.'));return isFinite(n)?n:null;}
function fx(v,d){if(v==null||!isFinite(v))return '—';return (+v).toFixed(d==null?1:d).replace('.',',');}
function lsGet(k){try{return localStorage.getItem(k)||'';}catch(e){return '';}}
function mp(){return root.DP3D&&DP3D.map?DP3D.map():null;}
var ES={A:null,B:null,metinA:'',metinB:'',imgs:[],imgI:0,rects:[],kon:{alintilar:[],ozet:[],plan:{}},pois:[],kot:null,model:{}};

/* ── Çevre (POI) verisi: ana uygulama 'imar3d.pois' anahtarına yazar (handoff'tan bağımsız, sekmeler arası) ── */
function poiOku(){try{var o=JSON.parse(lsGet('imar3d.pois')||'null');
  if(o&&Array.isArray(o.pois)&&Date.now()-o.t<6*3600e3){ES.pois=o.pois;ES.poiPid=o.parselId;}}catch(e){}
  var s=$('ekPoiS');if(s)s.textContent=ES.pois.length?('Çevre verisi: '+ES.pois.length+' yer (OSM/Nominatim · mesafe halkaları ve etiketler için)'):'Çevre verisi yok → POI sahnesi atlanır.';}
poiOku();window.addEventListener('storage',function(e){if(e.key==='imar3d.pois')poiOku();});

/* ── Form okuma (imar-3d.js ile aynı kimlikler) ── */
function vals(){var g=function(i){var e=$(i);return e?num(e.value):null;},kat=g('iKat'),ky=g('iKy');
  return {taks:g('iTaks'),kaks:g('iKaks'),hmax:g('iHmax'),katAdedi:kat!=null?Math.round(kat):null,katYuksekligi:ky,
    cekme:{on:g('iCo'),arka:g('iCa'),sag:g('iCs'),sol:g('iCl')},yolKenar:$('iYol')?+$('iYol').value:0};}
function parselRing(){var p=root.DP&&DP.cur&&DP.cur();return p&&p.feature?IMAR.ringOf(p.feature.geometry):null;}
function hesap(){var rg=parselRing();if(!rg)return null;var r=IMAR.hesapla(rg.ring,vals());return r&&r.ok?r:null;}
function izinli(){var c=$('iCap');return !!c&&!c.disabled;}   /* imar-3d.js: onay + hesap tamam ise açık */
function bear(n){return (Math.atan2(n[0],n[1])/K+360)%360;}

/* ── Groq istemcisi (anahtar localStorage 'dpg', Worker 'dpw'; model listeden seçilir) ── */
function fj(url,o){return fetch(url,o).then(function(r){return r.text().then(function(t){var d=null;try{d=t?JSON.parse(t):null;}catch(e){}return {r:r,d:d};});});}
function aiHata(x){var e=x.d&&x.d.error;if(e&&typeof e==='object')e=e.message;return (e?String(e):'')||('HTTP '+x.r.status);}
function modeller(){if(ES.model.ids)return Promise.resolve(ES.model.ids);var k=lsGet('dpg');if(!k)return Promise.resolve([]);
  return fj('https://api.groq.com/openai/v1/models',{headers:{Authorization:'Bearer '+k}}).then(function(x){
    ES.model.ids=(x.r.ok&&x.d&&Array.isArray(x.d.data))?x.d.data.map(function(m){return m.id;}):[];return ES.model.ids;}).catch(function(){return [];});}
function jparse(t){t=String(t||'');var a=t.indexOf('{'),b=t.lastIndexOf('}');if(a<0||b<a)return null;try{return JSON.parse(t.slice(a,b+1));}catch(e){return null;}}
function groqMetin(sys,user){var w=lsGet('dpw'),k=lsGet('dpg');
  if(w)return fj(w.replace(/\/+$/,'')+'/parcel-analysis',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'full',prompt:sys+'\n\n'+user,parcel:{}})})
    .then(function(x){if(!x.r.ok)throw new Error(aiHata(x));return jparse(x.d&&x.d.reply);});
  if(!k)return Promise.reject(new Error('Worker URL veya Groq anahtarı gerekli (ana uygulamadaki ⚙ Ayarlar)'));
  return modeller().then(function(ids){var m=EK.metinModeliSec(ids,lsGet('dpm'))||lsGet('dpm');if(!m)throw new Error('Groq model listesi alınamadı');
    var b={model:m,temperature:0,max_tokens:3000,stream:false,response_format:{type:'json_object'},messages:[{role:'system',content:sys},{role:'user',content:user}]};
    if(/^openai\/gpt-oss/.test(m))b.reasoning_effort='low';
    return fj('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+k},body:JSON.stringify(b)});})
  .then(function(x){if(!x.r.ok)throw new Error(aiHata(x));return jparse(x.d&&x.d.choices&&x.d.choices[0]&&x.d.choices[0].message&&x.d.choices[0].message.content);});}
function groqGorsel(sys,user,imgs){var k=lsGet('dpg');return modeller().then(function(ids){var m=EK.gorselModeliSec(ids);
  if(!k||!m)throw new Error('GORSEL_YOK');
  var c=[{type:'text',text:user}];imgs.slice(0,3).forEach(function(u){c.push({type:'image_url',image_url:{url:u}});});
  return fj('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+k},
    body:JSON.stringify({model:m,temperature:0,max_tokens:3000,stream:false,messages:[{role:'system',content:sys},{role:'user',content:c}]})});})
  .then(function(x){if(!x.r.ok)throw new Error(aiHata(x));return jparse(x.d&&x.d.choices&&x.d.choices[0]&&x.d.choices[0].message&&x.d.choices[0].message.content);});}

var SYS='Sen bir imar belgesi okuyucususun. YALNIZCA geçerli JSON döndür. Belgede yazmayan hiçbir değeri TAHMİN ETME; yoksa null yaz. '+
  'Her değer {"deger":..,"birim":"..","guven":0-1,"kaynakMetin":"belgeden BİREBİR kısa alıntı"} biçiminde olsun; kaynakMetin değerin yazdığı cümleyi/satırı aynen içermeli. Hesap yapma, çıkarım yapma.';
var UA='Yuva A (imar durumu / çap). JSON şeması: {"belgeKimligi":{"tur":..,"belediye":..,"no":..,"tarih":..},"planFonksiyonu":..,"nizam":..,"TAKS":..,"KAKS":..,"Hmax":..,"katAdedi":..,"katYuksekligi":..,'+
  '"cekmeler":{"on":..,"arka":..,"sag":..,"sol":..},"yolGenisligi":..,"kotlar":{"yolKotu":..,"sifirKotu":..,"kotFarki":..,"hmaxBaz":..,"parselKotlari":[{"etiket":"..","kot":..,"kaynakMetin":".."}]}}. Her alan yukarıdaki {deger,birim,guven,kaynakMetin} biçiminde (parselKotlari hariç).';
var UB='Yuva B (plan notları). JSON şeması: {"liste":[{"konu":"TAKS|KAKS|Hmax|kat|çekme|çıkma|bodrum|çatı|otopark|diğer","deger":..,"birim":"..","guven":0-1,"kaynakMetin":".."}]}. Her kural ayrı madde; metinde olmayanı ekleme.';

/* ── pdf.js (yalnızca PDF seçilince yüklenir; sabit sürüm, cdnjs) ── */
function pdfYukle(){if(root.pdfjsLib)return Promise.resolve(root.pdfjsLib);
  return new Promise(function(ok,no){var s=document.createElement('script');s.src=PDFJS;s.onload=function(){
    fetch(PDFW).then(function(r){return r.text();}).then(function(t){try{pdfjsLib.GlobalWorkerOptions.workerSrc=URL.createObjectURL(new Blob([t],{type:'text/javascript'}));}catch(e){}ok(root.pdfjsLib);}).catch(function(){ok(root.pdfjsLib);});};
    s.onerror=function(){no(new Error('pdf.js yüklenemedi (ağ)'));};document.head.appendChild(s);});}
function pdfOku(file){return file.arrayBuffer().then(function(buf){return pdfYukle().then(function(L){return L.getDocument({data:buf}).promise;});}).then(function(doc){
  var n=Math.min(doc.numPages,20),i,pr=Promise.resolve(),txt='';
  for(i=1;i<=n;i++)(function(k){pr=pr.then(function(){return doc.getPage(k);}).then(function(pg){return pg.getTextContent();}).then(function(tc){
    var line='',y=null;tc.items.forEach(function(it){var yy=it.transform?Math.round(it.transform[5]):0;if(y!==null&&Math.abs(yy-y)>3)line+='\n';line+=it.str+' ';y=yy;});txt+=line+'\n';});})(i);
  return pr.then(function(){return {doc:doc,metin:txt,sayfa:n};});});}
function pdfSayfaGorsel(doc,k){return doc.getPage(k).then(function(pg){var v=pg.getViewport({scale:1.6}),cv=document.createElement('canvas');cv.width=v.width;cv.height=v.height;
  return pg.render({canvasContext:cv.getContext('2d'),viewport:v}).promise.then(function(){return cv;});});}
function kucult(src,w,h){var m=1600,s=Math.min(1,m/Math.max(w,h)),cv=document.createElement('canvas');cv.width=Math.round(w*s);cv.height=Math.round(h*s);cv.getContext('2d').drawImage(src,0,0,cv.width,cv.height);return cv;}

/* ── Maskeleme tuvali (kişisel veri: sürükle → siyah kutu) ── */
function mkCiz(){var cv=$('ekMk');if(!cv||!ES.imgs.length)return;var im=ES.imgs[ES.imgI],c=cv.getContext('2d');cv.width=im.cv.width;cv.height=im.cv.height;
  c.drawImage(im.cv,0,0);c.fillStyle='#000';im.rects.forEach(function(r){c.fillRect(r[0],r[1],r[2],r[3]);});$('ekMkN').textContent='Sayfa '+(ES.imgI+1)+'/'+ES.imgs.length+' · '+im.rects.length+' maske';}
function mkBagla(){var cv=$('ekMk'),dr=null;
  function pt(e){var b=cv.getBoundingClientRect(),t=e.touches?e.touches[0]:e;return [(t.clientX-b.left)*cv.width/b.width,(t.clientY-b.top)*cv.height/b.height];}
  function dn(e){e.preventDefault();dr=pt(e);}
  function mv(e){if(!dr)return;e.preventDefault();var p=pt(e),im=ES.imgs[ES.imgI];mkCiz();var c=cv.getContext('2d');c.fillStyle='rgba(0,0,0,.6)';c.fillRect(Math.min(dr[0],p[0]),Math.min(dr[1],p[1]),Math.abs(p[0]-dr[0]),Math.abs(p[1]-dr[1]));}
  function up(e){if(!dr)return;var p=e.changedTouches?[ (e.changedTouches[0].clientX-cv.getBoundingClientRect().left)*cv.width/cv.getBoundingClientRect().width,(e.changedTouches[0].clientY-cv.getBoundingClientRect().top)*cv.height/cv.getBoundingClientRect().height]:pt(e),im=ES.imgs[ES.imgI],
    r=[Math.min(dr[0],p[0]),Math.min(dr[1],p[1]),Math.abs(p[0]-dr[0]),Math.abs(p[1]-dr[1])];dr=null;if(r[2]>6&&r[3]>6)im.rects.push(r);mkCiz();}
  cv.addEventListener('mousedown',dn);cv.addEventListener('mousemove',mv);window.addEventListener('mouseup',up);
  cv.addEventListener('touchstart',dn,{passive:false});cv.addEventListener('touchmove',mv,{passive:false});cv.addEventListener('touchend',up);}
function maskeliGorseller(){return ES.imgs.slice(0,3).map(function(im){var cv=document.createElement('canvas');cv.width=im.cv.width;cv.height=im.cv.height;var c=cv.getContext('2d');
  c.drawImage(im.cv,0,0);c.fillStyle='#000';im.rects.forEach(function(r){c.fillRect(r[0],r[1],r[2],r[3]);});return cv.toDataURL('image/jpeg',.8);});}

/* ── Belge okuma akışı ── */
function msg(s,k){var e=$('ekMsg');e.style.color=k==='err'?'#fca5a5':'#FBBF24';e.textContent=s||'';}
var DOSYA={A:null,B:null};
function dosyaSec(slot,f){DOSYA[slot]=f||null;ES.imgs=[];ES.imgI=0;$('ekMkW').style.display='none';
  if(!f)return;
  if(/^image\//.test(f.type)){var u=URL.createObjectURL(f),im=new Image();im.onload=function(){URL.revokeObjectURL(u);ES.imgs=[{cv:kucult(im,im.naturalWidth,im.naturalHeight),rects:[]}];ES.imgI=0;$('ekMkW').style.display='block';mkCiz();};im.src=u;}}
function oku(slot){
  var ta=$(slot==='A'?'ekTaA':'ekTaB'),f=DOSYA[slot],yap=ta.value,pdfMetin='',pdfDoc=null,pr=Promise.resolve();
  if(!$('ekOnay').checked){msg('Belge Groq\'a (üçüncü taraf bulut) gönderileceği için önce onay kutusunu işaretleyin.','err');return;}
  msg('Okunuyor…');$('ekRes').innerHTML='';
  if(f&&/pdf$/i.test(f.type||f.name))pr=pdfOku(f).then(function(o){pdfMetin=o.metin;pdfDoc=o.doc;});
  pr.then(function(){
    var oy=EK.okumaYolu({yapistir:yap,pdfMetin:pdfMetin,gorsel:!!(f||ES.imgs.length),vizModel:true,anahtar:!!lsGet('dpg')}),metin=null,gorselIstek=false;
    if(oy.yol==='metin-yapistir')metin=yap;else if(oy.yol==='metin-pdf')metin=pdfMetin;else if(oy.yol==='groq-gorsel')gorselIstek=true;
    else{msg('⚠ '+oy.neden+'. Alanları elle girin.','err');return;}
    var ust=slot==='A'?UA:UB;
    if(metin!=null){var m=EK.maskele(metin).slice(0,24000);msg('Metin okunuyor (Groq, '+oy.yol+')…');
      return groqMetin(SYS,ust+'\n\nBELGE METNİ:\n'+m).then(function(j){bitir(slot,j,m,oy.yol);});}
    /* görsel yol: PDF taranmışsa sayfaları çiz */
    var gp=Promise.resolve();
    if(pdfDoc&&!ES.imgs.length){gp=pdfSayfaGorsel(pdfDoc,1).then(function(c1){ES.imgs=[{cv:kucult(c1,c1.width,c1.height),rects:[]}];
      return pdfDoc.numPages>1?pdfSayfaGorsel(pdfDoc,2):null;}).then(function(c2){if(c2)ES.imgs.push({cv:kucult(c2,c2.width,c2.height),rects:[]});
      return pdfDoc.numPages>2?pdfSayfaGorsel(pdfDoc,3):null;}).then(function(c3){if(c3)ES.imgs.push({cv:kucult(c3,c3.width,c3.height),rects:[]});$('ekMkW').style.display='block';mkCiz();});}
    return gp.then(function(){
      if(!ES.imgs.length){msg('⚠ Görsel hazırlanamadı. Alanları elle girin.','err');return;}
      if(!ES.maskeOnay){ES.maskeOnay=true;msg('Gerekirse kişisel alanları (malik adı, T.C. no) kutu çizerek maskeleyin, sonra "Oku"ya tekrar basın.');return;}
      msg('Görsel okunuyor (Groq görsel model; en çok 3 sayfa)…');
      return groqGorsel(SYS,ust,maskeliGorseller()).then(function(j){bitir(slot,j,null,'groq-gorsel');});});
  }).catch(function(e){if(e&&e.message==='GORSEL_YOK')msg('⚠ Görsel okuma şu an yok, alanları elle gir (ya da metni yapıştır).','err');else msg('⚠ '+(e&&e.message||e),'err');});}
function bitir(slot,j,metin,yol){
  if(!j){msg('⚠ Yanıt JSON olarak okunamadı. Alanları elle girin.','err');return;}
  var r=slot==='A'?EK.normalizeA(j,metin):EK.normalizeB(j,metin);
  if(slot==='A'){ES.A=r;ES.metinA=metin||'';}else{ES.B=r;ES.metinB=metin||'';}
  msg('✓ Okundu ('+yol+'). Değerler "onay bekliyor": belge yanında kontrol edip işaretleyin.');ciz();}

/* Doğrulama ekranı: belge metni/görseli + çıkarılan alanlar (satıra tıkla → kaynakMetin vurgulanır) */
function vurgu(metin,alinti){var t=String(metin||''),a=String(alinti||'');if(!t)return '<i>(görsel okundu — kaynak metin yok; değerleri belge görselinden kontrol edin)</i>';
  var lt=t.toLocaleLowerCase('tr'),la=a.toLocaleLowerCase('tr'),i=(lt.length===t.length&&a)?lt.indexOf(la):-1;
  if(i<0)return esc(t.slice(0,6000));return esc(t.slice(Math.max(0,i-400),i))+'<mark>'+esc(t.slice(i,i+a.length))+'</mark>'+esc(t.slice(i+a.length,i+a.length+1200));}
function satir(k,etiket,v,slot){var guv=v.guven!=null?' · güven '+Math.round(v.guven*100)+'%':'';
  return '<tr data-k="'+esc(k)+'" data-s="'+slot+'"><td><input type="checkbox" class="ekC" data-k="'+esc(k)+'" data-s="'+slot+'"></td><td>'+esc(etiket)+'</td><td><b>'+esc(v.deger)+'</b> '+esc(v.birim)+'<br><small>'+esc(v.kaynakMetin)+guv+'</small></td></tr>';}
function ciz(){var h='',c,sl;
  [['A',ES.A,ES.metinA],['B',ES.B,ES.metinB]].forEach(function(s){if(!s[1])return;
    h+='<div class="ekH">'+(s[0]==='A'?'A · İmar durumu / çap':'B · Plan notları')+'</div><div class="ekPv" id="ekPv'+s[0]+'">'+vurgu(s[2],'')+'</div><table class="ekT">';
    if(s[0]==='A'){Object.keys(s[1].alan).forEach(function(k){h+=satir(k,k,s[1].alan[k],'A');});
      (s[1].parselKotlari||[]).forEach(function(p,i){h+=satir('pk'+i,'Köşe/nokta '+(p.etiket||'?'),{deger:p.kot,birim:'m',kaynakMetin:p.kaynakMetin},'A');});}
    else s[1].liste.forEach(function(m,i){h+=satir('b'+i,m.konu,m,'B');});
    h+='</table>';
    if(s[1].red.length)h+='<div class="ekRd">Reddedilen ('+s[1].red.length+', değer kaynak metinde doğrulanamadı): '+s[1].red.map(function(r){return esc((r.alan||r.konu)+': '+r.neden);}).join(' · ')+'</div>';});
  if(ES.A&&ES.B){var cl=EK.celiskiler(ES.A.alan,ES.B.liste);if(cl.length)h+='<div class="ekRd">⚠ Çelişki: '+cl.map(function(x){return esc(x.alan+' belge='+x.belge+' / plan notu='+x.planNotu);}).join(' · ')+' — hangisinin geçerli olduğuna siz karar verin (yalnızca birini işaretleyin).</div>';}
  if(h)h+='<button class="b" id="ekUy">Onaylananları forma aktar</button>';
  $('ekRes').innerHTML=h;
  var rows=$('ekRes').querySelectorAll('tr[data-k]');
  Array.prototype.forEach.call(rows,function(tr){tr.addEventListener('click',function(e){if(e.target.tagName==='INPUT')return;var s=tr.getAttribute('data-s'),k=tr.getAttribute('data-k'),v;
    if(s==='A')v=/^pk\d+$/.test(k)?ES.A.parselKotlari[+k.slice(2)]:ES.A.alan[k];else v=ES.B.liste[+k.slice(1)];
    $('ekPv'+s).innerHTML=vurgu(s==='A'?ES.metinA:ES.metinB,v&&v.kaynakMetin);var mk=$('ekPv'+s).querySelector('mark');if(mk&&mk.scrollIntoView)mk.scrollIntoView({block:'center'});});});
  if($('ekUy'))$('ekUy').onclick=uygula;}
var FORM={TAKS:'iTaks',KAKS:'iKaks',Hmax:'iHmax',katAdedi:'iKat',katYuksekligi:'iKy',cekmeOn:'iCo',cekmeArka:'iCa',cekmeSag:'iCs',cekmeSol:'iCl',belediye:'iBe',belgeNo:'iBn'};
var KONU_FORM={TAKS:'TAKS',KAKS:'KAKS',Hmax:'Hmax',kat:'katAdedi'};
function tarihIso(s){s=String(s||'');var m=s.match(/(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})/);if(m)return m[3]+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[1]).slice(-2);return /^\d{4}-\d{2}-\d{2}$/.test(s)?s:'';}
function uygula(){var sec={},cak=[],ch=$('ekRes').querySelectorAll('.ekC'),pk=[];
  Array.prototype.forEach.call(ch,function(c){if(!c.checked)return;var s=c.getAttribute('data-s'),k=c.getAttribute('data-k'),v,alan;
    if(s==='A'){if(/^pk\d+$/.test(k)){pk.push(ES.A.parselKotlari[+k.slice(2)]);return;}v=ES.A.alan[k];alan=k;}
    else{v=ES.B.liste[+k.slice(1)];alan=KONU_FORM[v.konu];if(!alan){ES.kon.ozet.push(v.konu+': '+v.deger+(v.birim?' '+v.birim:''));ES.kon.alintilar.push(v.kaynakMetin);return;}
      ES.kon.ozet.push(v.konu+': '+v.deger+(v.birim?' '+v.birim:''));ES.kon.alintilar.push(v.kaynakMetin);}
    if(sec[alan]!=null&&sec[alan]!==v.deger)cak.push(alan);sec[alan]=v.deger;});
  if(cak.length){msg('⚠ Aynı alan için farklı iki değer işaretli ('+cak.join(', ')+'): yalnızca birini işaretleyin.','err');return;}
  var n=0;Object.keys(sec).forEach(function(k){var v=sec[k],e;
    if(FORM[k]&&$(FORM[k])){$(FORM[k]).value=String(v).replace('.',',');n++;}
    else if(k==='belgeTarihi'){var t=tarihIso(v);if(t){$('iBd').value=t;n++;}}
    else if(k==='belgeTuru'){var o=$('iBt');if(o){o.value=/çap/i.test(v)?'İmar çapı':'İmar durumu';n++;}}
    else if(k==='planFonksiyonu'){$('ekPf').value=v;n++;}else if(k==='nizam'){$('ekNz').value=v;n++;}
    else if(k==='yolKotu'){$('ekYk').value=String(v).replace('.',',');n++;}else if(k==='sifirKotu'){$('ekSk').value=String(v).replace('.',',');n++;}
    else if(k==='hmaxBaz'){var hb=String(v).toLowerCase();$('ekHb').value=/yol/.test(hb)?'yol':/zemin|arazi/.test(hb)?'zemin':/plan/.test(hb)?'plan':'';n++;}
    else if(k==='kotFarki'){$('ekKf').value=String(v).replace('.',',');n++;}});
  if(pk.length){var L=[];pk.forEach(function(p){var m=String(p.etiket).match(/(\d+)/);L.push((m?m[1]:'?')+': '+String(p.kot).replace('.',','));});
    $('ekPk').value=($('ekPk').value?$('ekPk').value.trim()+'\n':'')+L.join('\n');n+=pk.length;if(L.some(function(x){return x[0]==='?';}))msg('Bazı kot noktalarının köşe numarası belirlenemedi ("?"): satırı "köşe no: kot" biçiminde düzeltin.','err');}
  if(ES.kon.alintilar.length){var pn=$('ekPn');pn.value=(pn.value?pn.value+' ':'')+ES.kon.alintilar.join(' ');pn.value=pn.value.slice(0,600);}
  if($('iSrc'))$('iSrc').value='belge';
  msg('✓ '+n+' değer forma aktarıldı (kaynak: belge). Hesaplamak için "Hesapla ve çiz"e basın; onay kutusunu siz işaretleyin.');}

/* ── Kotlar: düzlem, kaynak karşılaştırma, kesit ── */
function kotNoktalari(){var rg=parselRing();if(!rg)return null;var ring=rg.ring.slice(),pr=IMAR.project(ring),cl=ring.length>1&&ring[0][0]===ring[ring.length-1][0]&&ring[0][1]===ring[ring.length-1][1],n=cl?ring.length-1:ring.length,
  out=[],uyar=[],satirlar=($('ekPk').value||'').split(/\n+/);
  satirlar.forEach(function(s){s=s.trim();if(!s)return;var m=s.match(/^[Kk]?\s*(\d+)\s*[:=]\s*(-?\d+(?:[.,]\d+)?)/);
    if(!m){uyar.push('Satır okunamadı: '+s);return;}var i=+m[1]-1,z=num(m[2]);if(i<0||i>=n){uyar.push('Köşe '+m[1]+' yok (1–'+n+')');return;}
    out.push({no:i+1,x:(ring[i][0]-pr.lng0)*pr.kx,y:(ring[i][1]-pr.lat0)*pr.ky,z:z,ll:ring[i]});});
  return {noktalar:out,uyar:uyar,ref:pr,n:n};}
function kotHesapla(){var k=kotNoktalari(),o=$('ekKotO'),yk=num($('ekYk').value),sk=num($('ekSk').value),h='',dz=null,dem=null,topo=(root.DP&&DP.cur&&DP.cur()||{}).topo||root.IMAR_PRE&&IMAR_PRE.topo||null;
  if(!k){o.textContent='Önce parsel yüklenmeli.';return null;}
  var kf=num($('ekKf').value);
  if(k.noktalar.length){dz=EK.kotDuzlemi(k.noktalar);
    if(dz)h+='Belge kotlarından eğim: <b>%'+fx(dz.egimYuzde,1)+'</b> ('+dz.tur+', '+k.noktalar.length+' nokta'+(dz.yon!=null?', yön '+Math.round(dz.yon)+'°':'')+')<br>';
    else h+='Kot noktaları yetersiz/aynı konumda: zemin düz kabul edildi.<br>';
    var m=mp(),dp=[];
    if(m&&m.queryTerrainElevation){k.noktalar.forEach(function(p){var e=null;try{e=m.queryTerrainElevation(p.ll,{exaggerated:false});}catch(x){}if(typeof e==='number'&&isFinite(e))dp.push({x:p.x,y:p.y,z:e});});}
    if(dp.length>=2)dem=EK.kotDuzlemi(dp);
    if(dem)h+='DEM (Terrarium) eğimi: %'+fx(dem.egimYuzde,1)+' — mutlak yükselti kullanılmadı, yalnızca fark/eğim.<br>';
    else h+='DEM yüklü değil veya yetersiz: karşılaştırma yapılamadı (kot belgede yok → DEM ≈90 m).<br>';
    if(dz&&dem){var ef=EK.egimFarki(dz.egimYuzde,dem.egimYuzde);if(ef&&ef.tutarsiz)h+='<span class="imarR">⚠ kaynaklar tutarsız (fark '+fx(ef.fark,1)+' puan)</span> — belge öncelikli; geçerli kaynağı aşağıdaki seçimle siz belirleyin.<br>';}
    if(dz&&topo&&topo.slope!=null){var e2=EK.egimFarki(dz.egimYuzde,+topo.slope);if(e2&&e2.tutarsiz)h+='<span class="imarR">⚠ belge eğimi ile ana uygulamadaki Horn eğimi (%'+fx(+topo.slope,1)+') tutarsız</span><br>';}}
  else h+='Kot belgede yok: DEM\'e sessizce düşülmedi; zemin düz çizilir (DEM ≈90 m).<br>';
  if(kf!=null&&dz)h+='Belgede yazan kot farkı: '+fx(kf,2)+' m (belge değeri esastır).<br>';
  if(!$('ekHb').value&&(vals().hmax!=null))h+='<span class="imarR">Hmax\'ın neye göre ölçüldüğü seçilmedi (yol kotu / zemin / plan notu) — varsayılmaz.</span><br>';
  if(sk==null&&yk==null)h+='Bina tabanı için ±0,00 veya yol kotu girilmedi: kesitte göreli 0 kullanılır.<br>';
  k.uyar.forEach(function(u){h+='⚠ '+esc(u)+'<br>';});o.innerHTML=h;
  k.duzlem=dz;k.dem=dem;k.sk=sk;k.yk=yk;ES.kot=k;return k;}
function kesitUrl(){var res=hesap();if(!res)return null;var k=kotHesapla(),dz=k&&k.duzlem||null,sk=num($('ekSk').value),yk=num($('ekYk').value),
  pr=EK.profil(res,dz,{sifir:sk,yol:yk});if(!pr)return null;
  var W=1100,H=520,cv=document.createElement('canvas'),c;cv.width=W;cv.height=H;c=cv.getContext('2d');
  var n=res.katSayisi,kh=res.katYuk,z0=pr.bina.z0,top=z0+n*kh,hm=vals().hmax,zs=pr.ds.map(function(d){return d.z;}).concat([z0,top]);if(hm!=null)zs.push(z0+hm);
  var zmin=Math.min.apply(null,zs)-2,zmax=Math.max.apply(null,zs)+2,L=70,R=40,T=60,B=110,
    sc=Math.min((W-L-R)/(pr.smax-pr.smin),(H-T-B)/(zmax-zmin)),X=function(s){return L+(s-pr.smin)*sc;},Y=function(z){return H-B-(z-zmin)*sc;};
  c.fillStyle='#fff';c.fillRect(0,0,W,H);c.fillStyle='#0d2247';c.font='800 20px Nunito,Arial,sans-serif';c.fillText('Kot kesiti — yoldan arkaya (Ön → Arka)',L,32);
  c.beginPath();c.moveTo(X(pr.ds[0].s),H-B+30);pr.ds.forEach(function(d){c.lineTo(X(d.s),Y(d.z));});c.lineTo(X(pr.ds[pr.ds.length-1].s),H-B+30);c.closePath();c.fillStyle='#e7dcc8';c.fill();
  c.beginPath();pr.ds.forEach(function(d,i){i?c.lineTo(X(d.s),Y(d.z)):c.moveTo(X(d.s),Y(d.z));});c.strokeStyle='#7c5e2a';c.lineWidth=3;c.stroke();
  var i;for(i=0;i<n;i++){c.fillStyle=i%2?'#cbd5e1':'#e2e8f0';c.strokeStyle='#0d2247';c.lineWidth=1.5;c.fillRect(X(pr.bina.s0),Y(z0+(i+1)*kh),(pr.bina.s1-pr.bina.s0)*sc,kh*sc);c.strokeRect(X(pr.bina.s0),Y(z0+(i+1)*kh),(pr.bina.s1-pr.bina.s0)*sc,kh*sc);
    c.fillStyle='#0d2247';c.font='700 12px Nunito,Arial,sans-serif';c.textAlign='center';c.fillText((i+1)+'. kat',X((pr.bina.s0+pr.bina.s1)/2),Y(z0+i*kh+kh/2)+4);}
  c.textAlign='left';c.setLineDash([8,5]);c.strokeStyle='#065f46';c.lineWidth=2;c.beginPath();c.moveTo(L,Y(z0));c.lineTo(W-R,Y(z0));c.stroke();c.fillStyle='#065f46';c.font='800 13px Nunito,Arial,sans-serif';
  c.fillText('±0,00'+(sk!=null?' = '+fx(sk,2)+' m':(yk!=null?' (yol kotu '+fx(yk,2)+' m)':' (göreli)')),L+4,Y(z0)-6);
  if(hm!=null){c.strokeStyle='#b91c1c';c.beginPath();c.moveTo(L,Y(z0+hm));c.lineTo(W-R,Y(z0+hm));c.stroke();c.fillStyle='#b91c1c';c.fillText('Hmax = '+fx(hm,2)+' m'+($('ekHb').value?' ('+({yol:'yol kotuna göre',zemin:'zemine göre',plan:'plan notuna göre'}[$('ekHb').value])+')':' (ölçü tabanı belirtilmedi)'),L+4,Y(z0+hm)-6);}
  c.setLineDash([]);c.fillStyle='#0d2247';c.font='700 13px Nunito,Arial,sans-serif';c.fillText('YOL',X(pr.smin),H-B+48);c.textAlign='right';c.fillText('ARKA',X(pr.smax),H-B+48);c.textAlign='left';
  c.fillText('Bina: '+n+' kat × '+fx(kh,1)+' m = '+fx(n*kh,1)+' m · taban '+fx(res.tabanW,1)+' × '+fx(res.tabanD,1)+' m',L,H-B+70);
  c.fillStyle='#92400e';c.font='700 12px Nunito,Arial,sans-serif';
  c.fillText(pr.duz?'Zemin düz kabul edildi (belge kotu yok).':'Zemin: belge kotlarına uydurulan düzlemin yoldan arkaya kesiti; kaynak: belge/elle.',L,H-B+88);
  c.fillText(EK.IBARE,L,H-12);return cv.toDataURL('image/jpeg',.88);}

/* ── IndexedDB (ek:<parselId>) ── */
function idbPut(key,val){return new Promise(function(ok,no){try{var rq=indexedDB.open('imar3d',1);rq.onupgradeneeded=function(){if(!rq.result.objectStoreNames.contains('sonuc'))rq.result.createObjectStore('sonuc');};
  rq.onerror=function(){no(new Error('IndexedDB açılamadı'));};rq.onsuccess=function(){try{var tx=rq.result.transaction('sonuc','readwrite');tx.objectStore('sonuc').put(val,key);
    tx.oncomplete=function(){rq.result.close();ok();};tx.onerror=function(){no(new Error('Depolama yazılamadı (kota dolu olabilir)'));};}catch(e){no(e);}};}catch(e){no(e);}});}

/* ── Harita yardımcıları ── */
function idle(m){return new Promise(function(ok){var d=false,t=setTimeout(function(){if(!d){d=true;ok(false);}},9000);m.once('idle',function(){if(!d){d=true;clearTimeout(t);ok(true);}});m.triggerRepaint();});}
function pill(c,t,x,y,s,bg){c.font='800 '+Math.round(15*s)+'px Nunito,system-ui,sans-serif';var w=c.measureText(t).width+14*s,h=24*s;
  c.fillStyle=bg||'rgba(13,34,71,.88)';c.fillRect(x-w/2,y-h/2,w,h);c.fillStyle='#fff';c.textAlign='center';c.textBaseline='middle';c.fillText(t,x,y);return {w:w,h:h};}
function pillWH(c,t,s){c.font='800 '+Math.round(15*s)+'px Nunito,system-ui,sans-serif';return {w:c.measureText(t).width+14*s,h:24*s};}
function bandAlt(c,W,H,s,extra){var bh=50*s,bd=$('iBd')?$('iBd').value:'';c.fillStyle='rgba(13,34,71,.95)';c.fillRect(0,H-bh,W,bh);c.fillStyle='#b8932a';c.fillRect(0,H-bh,W,2*s);
  c.fillStyle='#FBBF24';c.textAlign='left';c.textBaseline='alphabetic';c.font='700 '+Math.round(13*s)+'px Nunito,sans-serif';c.fillText(EK.IBARE+(bd?'  ('+bd+')':''),14*s,H-bh+22*s);
  if(vals().katYuksekligi==null){c.fillStyle='#fff';c.font='800 '+Math.round(11*s)+'px Nunito,sans-serif';c.fillText('⚠ VARSAYIM: kat yüksekliği 3 m',14*s,H-bh+40*s);}
  c.fillStyle='rgba(255,255,255,.75)';c.font='600 '+Math.round(10*s)+'px sans-serif';c.textAlign='right';c.fillText('© Esri · OpenFreeMap/OSM'+(extra||''),W-10*s,H-4*s);}
function cover(m,W,H){var cv=m.getCanvas(),cw=m.getContainer().clientWidth,sc=Math.max(W/cv.width,H/cv.height),ox=(W-cv.width*sc)/2,oy=(H-cv.height*sc)/2,k=cv.width/cw*sc;
  return {cv:cv,sc:sc,ox:ox,oy:oy,P:function(ll){var q=m.project(ll);return [q.x*k+ox,q.y*k+oy];}};}
function bounds(ptsLL){var b=[1e9,1e9,-1e9,-1e9];ptsLL.forEach(function(p){b[0]=Math.min(b[0],p[0]);b[1]=Math.min(b[1],p[1]);b[2]=Math.max(b[2],p[0]);b[3]=Math.max(b[3],p[1]);});return [[b[0],b[1]],[b[2],b[3]]];}
function turfCircle(c,r){return root.turf?turf.circle(c,r/1000,{steps:96,units:'kilometers'}):null;}
function poiListe(){return EK.poiSec(ES.pois.map(function(p){return p;}),6);}
function merkezLL(res){return IMAR.unproject(res.ref,[res.xy.reduce(function(a,p){return a+p[0];},0)/res.xy.length,res.xy.reduce(function(a,p){return a+p[1];},0)/res.xy.length]);}

/* ── Çevre görüntüsü + kesit + plan notu → IndexedDB 'ek:<id>' (PDF eki için) ── */
function cevreYakala(){var m=mp(),res=hesap();if(!m||!res||!izinli()){$('ekMsg2').textContent='⚠ Önce değerleri onaylayıp "Hesapla ve çiz" yapın.';return;}
  var p=DP.cur(),id=String(p.id||'parsel'),pois=poiListe(),c0=merkezLL(res),W=1280,H=720,sv={c:m.getCenter(),z:m.getZoom(),b:m.getBearing(),p:m.getPitch()},S=ozet(res),rings=[];
  $('ekMsg2').textContent='Yakalanıyor…';
  var pts=res.xy.map(function(q){return IMAR.unproject(res.ref,q);}).concat(pois.map(function(q){return [q.lng,q.lat];})),
    mx=pois.reduce(function(a,q){return Math.max(a,q.mesafeM);},0);
  if(pois.length){rings=EK.halkalar(mx);
    var fc={type:'FeatureCollection',features:rings.map(function(r){var f=turfCircle(c0,r);if(f)f.properties={r:r};return f;}).filter(Boolean)};
    try{if(!m.getSource('ekHalka')){m.addSource('ekHalka',{type:'geojson',data:fc});m.addLayer({id:'ekHalka',type:'line',source:'ekHalka',paint:{'line-color':'#FBBF24','line-width':2,'line-dasharray':[3,2]}});}else m.getSource('ekHalka').setData(fc);}catch(e){}}
  var cm=m.cameraForBounds(bounds(pts),{padding:{top:70,bottom:90,left:60,right:60}});
  m.jumpTo({center:cm?cm.center:c0,zoom:cm?Math.min(cm.zoom,17.5):15,bearing:0,pitch:0});
  idle(m).then(function(ok){if(!ok)throw new Error('Harita karoları zamanında yüklenemedi (ağ/CORS).');
    var o=document.createElement('canvas'),c;o.width=W;o.height=H;c=o.getContext('2d');var cv=cover(m,W,H),s=W/1280;c.drawImage(cv.cv,cv.ox,cv.oy,cv.cv.width*cv.sc,cv.cv.height*cv.sc);
    rings.forEach(function(r){var q=cv.P([c0[0],c0[1]+ r/111320]);pill(c,EK.mesafeTxt(r),q[0],q[1],s,'rgba(146,64,14,.92)');});
    var L=pois.map(function(q){var xy=cv.P([q.lng,q.lat]),t=q.ad+' · '+EK.mesafeTxt(q.mesafeM)+(q.sureDk!=null?' · '+q.sureDk+' dk':''),wh=pillWH(c,t,s);return {x:xy[0],y:xy[1]-20*s,w:wh.w,h:wh.h,t:t,px:xy[0],py:xy[1]};});
    EK.dodge(L,30*s,H-70*s,4*s);
    L.forEach(function(q){c.fillStyle='#ef4444';c.beginPath();c.arc(q.px,q.py,6*s,0,6.3);c.fill();c.strokeStyle='#fff';c.lineWidth=2*s;c.stroke();pill(c,q.t,q.x,q.y,s);});
    var q0=cv.P(c0);c.fillStyle='#b8932a';c.beginPath();c.arc(q0[0],q0[1],8*s,0,6.3);c.fill();
    bandAlt(c,W,H,s);return o.toDataURL('image/jpeg',.85);})
  .then(function(img){var kesit=kesitUrl(),k=ES.kot||{},bd=$('iBd').value;
    var rec={t:Date.now(),parselId:id,belge:{ad:[$('iBt').value,$('iBe').value,$('iBn').value].filter(Boolean).join(' · '),tarih:bd,plan:$('ekPf').value,nizam:$('ekNz').value},
      plan:{ozet:ES.kon.ozet.slice(0,12),alintilar:ES.kon.alintilar.slice(0,3),metin:($('ekPn').value||'').slice(0,600)},
      kot:{yolKotu:num($('ekYk').value),sifirKotu:num($('ekSk').value),hmaxBaz:$('ekHb').value,noktalar:(k.noktalar||[]).map(function(q){return {no:q.no,kot:q.z};}),
        egimBelge:k.duzlem?k.duzlem.egimYuzde:null,egimDem:k.dem?k.dem.egimYuzde:null,egimHorn:(p.topo&&p.topo.slope!=null)?+p.topo.slope:null,egimKaynak:$('ekKs').value,kaynak:'belge/elle'},
      kesit:kesit,cevre:img,poi:pois.map(function(q){return {ad:q.ad,kat:EK.POI_KAT[q.kat]||q.kat,mesafeM:q.mesafeM,sureDk:q.sureDk==null?null:q.sureDk,rotaTipi:q.rotaTipi||'',kaynak:q.kaynak||''};}),onayli:true};
    return idbPut('ek:'+id,rec).then(function(){$('ekMsg2').textContent='✓ Kaydedildi: kesit'+(pois.length?', çevre görüntüsü ('+pois.length+' yer)':'; çevre verisi yok → çevre sayfası eklenmez')+'. PDF\'e ana uygulamadan eklenir.';});})
  .catch(function(e){$('ekMsg2').textContent='⚠ '+(e&&e.message||e);})
  .then(function(){try{if(m.getLayer('ekHalka')){m.removeLayer('ekHalka');m.removeSource('ekHalka');}}catch(e){}m.jumpTo({center:sv.c,zoom:sv.z,bearing:sv.b,pitch:sv.p});});}
function ozet(res){var v=vals();return {taks:v.taks,kaks:v.kaks,hmax:v.hmax,kat:res.katSayisi,taban:res.taban,toplam:res.toplam,cekmeAlan:res.cekmeAlan,parsel:res.parselAlan};}

/* ═════════ 360° / POI VİDEO (Faz 3) ═════════ */
var VID={run:false};
function orbitPause(){var b=$('d3O'),was=!!(b&&b.textContent.indexOf('açık')>-1);if(was&&root.DP3D&&DP3D.toggleOrbit)DP3D.toggleOrbit();return was;}
function lerp(a,b,u){return a+(b-a)*u;}
function videoKaydet(){
  if(VID.run)return;var m=mp(),res=hesap();
  if(!m||!res||!izinli()){$('ekMsg3').textContent='⚠ Önce değerleri onaylayıp "Hesapla ve çiz" yapın.';return;}
  if(!root.MediaRecorder||!HTMLCanvasElement.prototype.captureStream){$('ekMsg3').textContent='⚠ Bu tarayıcı video kaydını desteklemiyor.';return;}
  var portrait=$('ekAs').value==='9:16',W=portrait?1080:1280,H=portrait?1920:720,s=W/1280*(portrait?1.35:1),pois=poiListe(),v=vals(),c0=merkezLL(res),
    belgeVar=!!($('iBe').value||$('iBn').value||$('ekPf').value||$('ekNz').value),cta=($('ekCta').value||'').trim(),
    plan=EK.sahnePlani({poi:pois.length>0,belge:belgeVar,cta:!!cta}),p=DP.cur(),was=orbitPause(),
    ringLL=res.xy.map(function(q){return IMAR.unproject(res.ref,q);}),bb=bounds(ringLL),rb=bear(res.road.n),
    sv={c:m.getCenter(),z:m.getZoom(),b:m.getBearing(),p:m.getPitch()},n=res.katSayisi,kh=res.katYuk,
    rectLL=res.rect.map(function(q){return IMAR.unproject(res.ref,q);}),k=kotHesapla(),srcs=['ekParsel','ekBand','ekYap','ekTaban','ekBina','ekHmax','ekHalka','ekYol'],hid=['imarBand','imarYap','imarYapL','imarYol','imarBina'];
  VID.run=true;$('ekVid').disabled=true;$('ekMsg3').textContent='Hazırlanıyor: harita karoları yükleniyor…';
  function fc(f){return {type:'FeatureCollection',features:f};}
  function poly(ll,pr){var r=ll.slice();r.push(r[0]);return {type:'Feature',properties:pr||{},geometry:{type:'Polygon',coordinates:[r]}};}
  function line(ll){var r=ll.slice();r.push(r[0]);return {type:'Feature',properties:{},geometry:{type:'LineString',coordinates:r}};}
  function addS(id,d){try{if(m.getSource(id))m.getSource(id).setData(d);else m.addSource(id,{type:'geojson',data:d});}catch(e){}}
  function cleanup(){srcs.forEach(function(id){try{['','L'].forEach(function(x){if(m.getLayer(id+x))m.removeLayer(id+x);});if(m.getSource(id))m.removeSource(id);}catch(e){}});
    hid.forEach(function(l){try{if(m.getLayer(l))m.setLayoutProperty(l,'visibility','visible');}catch(e){}});
    m.jumpTo({center:sv.c,zoom:sv.z,bearing:sv.b,pitch:sv.p});if(was&&root.DP3D&&DP3D.toggleOrbit)DP3D.toggleOrbit();VID.run=false;$('ekVid').disabled=false;}
  try{
    hid.forEach(function(l){try{if(m.getLayer(l))m.setLayoutProperty(l,'visibility','none');}catch(e){}});
    addS('ekParsel',fc([line(ringLL)]));addS('ekBand',fc([poly(ringLL)]));addS('ekYap',fc([poly(res.cekmePoly.map(function(q){return IMAR.unproject(res.ref,q);}))]));
    addS('ekTaban',fc([poly(rectLL)]));addS('ekBina',fc([]));
    var cxr=0,cyr=0;rectLL.forEach(function(q){cxr+=q[0]/4;cyr+=q[1]/4;});
    addS('ekHmax',fc(v.hmax!=null?[poly(rectLL.map(function(q){return [cxr+(q[0]-cxr)*1.12,cyr+(q[1]-cyr)*1.12];}),{b:Math.max(0,v.hmax-.25),h:v.hmax})]:[]));
    addS('ekYol',{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:[IMAR.unproject(res.ref,res.road.a),IMAR.unproject(res.ref,res.road.b)]}});
    var rr=pois.length?EK.halkalar(pois.reduce(function(a,q){return Math.max(a,q.mesafeM);},0)):[];
    addS('ekHalka',fc(rr.map(function(r){return turfCircle(c0,r);}).filter(Boolean)));
    m.addLayer({id:'ekParsel',type:'line',source:'ekParsel',paint:{'line-color':'#b8932a','line-width':5,'line-opacity':1}});
    m.addLayer({id:'ekBand',type:'fill',source:'ekBand',paint:{'fill-color':'#f97316','fill-opacity':0}});
    m.addLayer({id:'ekYap',type:'fill',source:'ekYap',paint:{'fill-color':'#14b8a6','fill-opacity':0}});
    m.addLayer({id:'ekTaban',type:'fill',source:'ekTaban',paint:{'fill-color':'#b8932a','fill-opacity':0}});
    m.addLayer({id:'ekYol',type:'line',source:'ekYol',paint:{'line-color':'#ef4444','line-width':6,'line-opacity':0}});
    m.addLayer({id:'ekHalka',type:'line',source:'ekHalka',paint:{'line-color':'#FBBF24','line-width':2.5,'line-dasharray':[3,2],'line-opacity':0}});
    m.addLayer({id:'ekBina',type:'fill-extrusion',source:'ekBina',paint:{'fill-extrusion-color':['get','c'],'fill-extrusion-base':['get','b'],'fill-extrusion-height':['get','h'],'fill-extrusion-opacity':.92}});
    m.addLayer({id:'ekHmax',type:'fill-extrusion',source:'ekHmax',paint:{'fill-extrusion-color':'#ef4444','fill-extrusion-base':['get','b'],'fill-extrusion-height':['get','h'],'fill-extrusion-opacity':0}});
  }catch(e){$('ekMsg3').textContent='⚠ Katmanlar eklenemedi: '+e.message;cleanup();return;}
  function camFor(b,bear,pad,maxZ){var c=m.cameraForBounds(b,{padding:pad,bearing:bear});return {c:c?c.center:c0,z:c?Math.min(c.zoom,maxZ||19.5):17};}
  var pad=portrait?{top:260,bottom:360,left:60,right:60}:{top:110,bottom:130,left:90,right:90},
    kTop=camFor(bb,0,pad,19.2),kBld=camFor(bb,rb,pad,19.5),b5=rb+35,
    poiPts=ringLL.concat(pois.map(function(q){return [q.lng,q.lat];})),kPoi=camFor(bounds(poiPts),b5+360,portrait?{top:260,bottom:420,left:50,right:50}:{top:120,bottom:160,left:90,right:90},17);
  var ayarla={};   /* kamera durumu */
  var cur={c:kTop.c,z:kTop.z-.5,b:0,p:0};
  function setCam(o){cur=o;m.jumpTo({center:o.c,zoom:o.z,bearing:o.b,pitch:o.p});}
  /* Ön yükleme: kritik kameralar */
  var pre=[{c:kTop.c,z:kTop.z,b:0,p:0},{c:kBld.c,z:kBld.z,b:rb,p:45},{c:kBld.c,z:kBld.z,b:90,p:58},{c:kBld.c,z:kBld.z,b:180,p:58},{c:kBld.c,z:kBld.z,b:270,p:58},{c:kBld.c,z:kBld.z,b:0,p:58}];
  if(pois.length){var mid=[lerp(kBld.c[0],kPoi.c[0],.5),lerp(kBld.c[1],kPoi.c[1],.5)];pre.push({c:mid,z:lerp(kBld.z,kPoi.z,.5),b:b5,p:40});pre.push({c:kPoi.c,z:kPoi.z,b:b5,p:25});}
  var pi=0;
  function preNext(){if(pi>=pre.length)return Promise.resolve();setCam(pre[pi++]);$('ekMsg3').textContent='Karolar yükleniyor… '+pi+'/'+pre.length;return idle(m).then(preNext);}
  var mimeC=['video/mp4;codecs=avc1','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'],mime=mimeC.filter(function(t){return MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(t);})[0]||'';
  preNext().then(function(){
    var out=document.createElement('canvas');out.width=W;out.height=H;var c=out.getContext('2d'),stream=out.captureStream(30),chunks=[],rec;
    try{rec=new MediaRecorder(stream,mime?{mimeType:mime,videoBitsPerSecond:12e6}:{videoBitsPerSecond:12e6});}catch(e){throw new Error('Kayıt başlatılamadı: '+e.message);}
    rec.ondataavailable=function(e){if(e.data&&e.data.size)chunks.push(e.data);};
    var bitti=new Promise(function(ok){rec.onstop=ok;});
    var kotLbl=(k&&k.noktalar||[]).map(function(q){return {ll:q.ll,t:'K'+q.no+': '+fx(q.z,2)};});
    var camS5end={c:kBld.c,z:kBld.z,b:b5,p:58};
    function cam(f){var a=f.s.ad,u=EK.ease(f.u),o;
      if(a==='parsel')o={c:kTop.c,z:lerp(kTop.z-.5,kTop.z,u),b:0,p:0};
      else if(a==='belge')o={c:kTop.c,z:kTop.z+.1*u,b:0,p:0};
      else if(a==='cekme')o={c:kTop.c,z:lerp(kTop.z+.1,kTop.z+.1,u),b:0,p:lerp(0,35,u)};
      else if(a==='yapi')o={c:lerp2(kTop.c,kBld.c,u),z:lerp(kTop.z+.1,kBld.z,u),b:lerp(0,rb,u),p:lerp(35,45,u)};
      else if(a==='bina')o={c:kBld.c,z:kBld.z,b:lerp(rb,b5,u),p:lerp(45,58,u)};
      else if(a==='don')o={c:kBld.c,z:kBld.z,b:EK.donusAcisi(b5,f.u),p:58};
      else if(a==='poi')o=pois.length?{c:lerp2(kBld.c,kPoi.c,u),z:lerp(kBld.z,kPoi.z,u),b:b5+360,p:lerp(58,25,u)}:camS5end;
      else o=pois.length?{c:kPoi.c,z:kPoi.z,b:b5+360,p:25}:{c:kBld.c,z:kBld.z,b:b5+360,p:58};
      return o;}
    function lerp2(a,b,u){return [lerp(a[0],b[0],u),lerp(a[1],b[1],u)];}
    function katlar(u){var N=n*kh,h=EK.easeO(u)*N,F=[],i;for(i=0;i<n;i++){var b0=i*kh;if(h<=b0)break;F.push(poly(rectLL,{b:b0,h:Math.min((i+1)*kh-.12,h),c:i%2?'#e2e8f0':'#f8fafc'}));}return {F:F,h:h};}
    var lastKat=-1;
    function layers(f){var a=f.s.ad,u=f.u,idx=plan.sahneler.indexOf(f.s),
      sahneVar=function(ad){return plan.sahneler.some(function(x){return x.ad===ad;});},
      gec=function(ad){var j=-1,i;for(i=0;i<plan.sahneler.length;i++)if(plan.sahneler[i].ad===ad)j=i;return j>=0&&idx>j;},
      at=function(ad){return plan.sahneler[idx]&&plan.sahneler[idx].ad===ad;};
      var band=(at('cekme')?EK.easeO(u):(gec('cekme')?1:0))*.35,yap=(at('yapi')?EK.easeO(u):(gec('yapi')?1:0))*.55,tab=(at('yapi')?EK.easeO((u-.4)/.6):(gec('yapi')?1:0))*.7,yol=(at('cekme')?EK.easeO(u*2):(gec('cekme')?1:0));
      var hz=(at('bina')?EK.easeO((u-.5)/.5):(gec('bina')?1:0))*.5,hal=(at('poi')?EK.easeO(u*2):(gec('poi')?1:0)),ek=gec('bina')&&!at('don')&&!at('poi')&&!gec('poi')?1:0;
      try{m.setPaintProperty('ekBand','fill-opacity',band);m.setPaintProperty('ekYap','fill-opacity',yap);m.setPaintProperty('ekTaban','fill-opacity',gec('bina')?0:tab);m.setPaintProperty('ekYol','line-opacity',yol);
        m.setPaintProperty('ekHalka','line-opacity',hal);m.setPaintProperty('ekHmax','fill-extrusion-opacity',(gec('bina')||at('bina'))?(v.hmax!=null?(at('bina')?hz:.35):0):0);}catch(e){}
      var kk=at('bina')?katlar(u):(gec('bina')?katlar(1):{F:[],h:0});if(kk.F.length!==lastKat||at('bina')){lastKat=kk.F.length;try{m.getSource('ekBina').setData(fc(kk.F));}catch(e){}}
      return kk;}
    function dim(a){c.fillStyle='rgba(13,34,71,'+a+')';c.fillRect(0,0,W,H);}
    function kart(x,y,w,h,baslik,satirlar){c.fillStyle='rgba(255,255,255,.96)';c.fillRect(x,y,w,h);c.fillStyle='#b8932a';c.fillRect(x,y,w,6*s);c.fillStyle='#0d2247';c.textAlign='left';c.textBaseline='alphabetic';
      c.font='800 '+Math.round(26*s)+'px Nunito,Arial,sans-serif';c.fillText(baslik,x+22*s,y+46*s);var yy=y+84*s;
      satirlar.forEach(function(r){c.font='700 '+Math.round(19*s)+'px Nunito,Arial,sans-serif';c.fillStyle='#64748b';c.fillText(r[0],x+22*s,yy);c.fillStyle='#0d2247';c.font='800 '+Math.round(19*s)+'px Nunito,Arial,sans-serif';
        var t=String(r[1]),mw=w-44*s-170*s;while(c.measureText(t).width>mw&&t.length>4)t=t.slice(0,-2);c.fillText(t,x+22*s+190*s,yy);yy+=36*s;});}
    function sarmal(t,x,y,w,lh,max){var words=String(t).split(' '),l='',yy=y,ln=0,i;for(i=0;i<words.length;i++){var tt=l?l+' '+words[i]:words[i];if(c.measureText(tt).width>w&&l){c.fillText(l,x,yy);yy+=lh;l=words[i];if(++ln>=max)return;}else l=tt;}c.fillText(l,x,yy);}
    function overlay(f,kk,t){var a=f.s.ad,u=f.u,cv=cover(m,W,H),P=cv.P,ana=EK.easeO(Math.min(1,u*4)),sah=a;
      c.drawImage(cv.cv,cv.ox,cv.oy,cv.cv.width*cv.sc,cv.cv.height*cv.sc);
      var idx=plan.sahneler.indexOf(f.s);
      function titleChip(tx){pill(c,tx,W/2,(portrait?150:60)*s*(portrait?.5:1)+30*s,s*1.15);}
      var ada=(p&&p.ada!=null&&p.parsel!=null)?('Ada '+p.ada+' · Parsel '+p.parsel):'Parsel',alan=res.parselAlan;
      if(a==='parsel'){titleChip(ada+' · '+fx(alan,0)+' m²');}
      if(a==='belge'){var rows=[['Belge türü',$('iBt').value],['Belediye',$('iBe').value],['Belge no',$('iBn').value],['Belge tarihi',$('iBd').value],['Plan fonksiyonu',$('ekPf').value],['Yapılaşma nizamı',$('ekNz').value]].filter(function(r){return r[1];}),
        kw=Math.min(W-80*s,640*s),kh2=(110+rows.length*36)*s;c.globalAlpha=ana;kart((W-kw)/2,H*.5-kh2/2,kw,kh2,'İmar durumu',rows);c.globalAlpha=1;}
      if(a==='cekme'){res.kenarlar.forEach(function(E,i){var ro=res.roller[i],q=P(IMAR.unproject(res.ref,E.mid)),al=EK.easeO((u*5)-i*.6);
        if(al>0.02){c.globalAlpha=Math.min(1,al);pill(c,IMAR.ROL[ro]+' '+fx(v.cekme[ro],1)+' m',q[0],q[1],s);c.globalAlpha=1;}});}
      if(a==='yapi'){titleChip('Yapılaşma alanı '+fx(res.cekmeAlan,0)+' m² · taban '+fx(res.taban,0)+' m²');}
      if(a==='bina'||a==='don'){var nn=a==='bina'?Math.min(n,Math.ceil(kk.h/kh-1e-9)):n,hh=a==='bina'?Math.min(kk.h,n*kh):n*kh;
        titleChip(nn+' / '+n+' kat · '+fx(hh,1)+' m'+(v.hmax!=null?' (Hmax '+fx(v.hmax,1)+' m)':''));
        if(v.hmax!=null&&a==='bina'&&u>.5){var qh=P(rectLL[0]);pill(c,'Hmax çizgisi '+fx(v.hmax,1)+' m',qh[0],qh[1]-60*s,s,'rgba(185,28,28,.9)');}
        kotLbl.forEach(function(q){var xy=P(q.ll);pill(c,q.t,xy[0],xy[1],s*.9,'rgba(6,95,70,.92)');});
        if(a==='don')pill(c,'360° · '+Math.round(((EK.donusAcisi(b5,f.u)-b5)%361+361)%361)+'°',W/2,(portrait?140:70)*s,s);}
      if(a==='poi'||a==='ozet'||a==='cta'){}
      if(a==='poi'){titleChip('ÇEVRE VE ERİŞİM');var Lb=[];
        pois.forEach(function(q,i){var al=EK.easeO((u*1.6)-.15-i*.12);if(al<=0.01)return;var xy=P([q.lng,q.lat]),tt=q.ad+' · '+EK.mesafeTxt(q.mesafeM)+(q.sureDk!=null?' · '+q.sureDk+' dk':''),wh=pillWH(c,tt,s);Lb.push({x:xy[0],y:xy[1]-22*s,w:wh.w,h:wh.h,t:tt,px:xy[0],py:xy[1],al:al});});
        EK.dodge(Lb,90*s,H-90*s,5*s);Lb.forEach(function(q){c.globalAlpha=Math.min(1,q.al);c.fillStyle='#ef4444';c.beginPath();c.arc(q.px,q.py,7*s,0,6.3);c.fill();c.strokeStyle='#fff';c.lineWidth=2*s;c.stroke();pill(c,q.t,q.x,q.y,s);c.globalAlpha=1;});
        rr.forEach(function(r){var xy=P([c0[0],c0[1]+r/111320]);c.globalAlpha=Math.min(1,hal01(u));pill(c,EK.mesafeTxt(r),xy[0],xy[1],s*.85,'rgba(146,64,14,.92)');c.globalAlpha=1;});}
      if(a==='ozet'){dim(.78);var al2=EK.easeO(u*3),sm=ozet(res),kw2=Math.min(W-70*s,700*s),rows2=[['TAKS',v.taks!=null?fx(v.taks,2):'—'],['KAKS (Emsal)',v.kaks!=null?fx(v.kaks,2):'—'],['Hmax',v.hmax!=null?fx(v.hmax,1)+' m':'—'],['Kat sayısı',String(n)],['Taban alanı',fx(res.taban,1)+' m²'],['Toplam inşaat',fx(res.toplam,1)+' m²']],kh3=(110+rows2.length*36+(ES.kon.alintilar.length?120:0))*s;
        c.globalAlpha=al2;kart((W-kw2)/2,H*.5-kh3/2,kw2,kh3,'Örnek yapılaşma özeti',rows2);
        if(ES.kon.alintilar.length){c.fillStyle='#92400e';c.font='700 '+Math.round(15*s)+'px Nunito,Arial,sans-serif';c.textAlign='left';sarmal('Plan notu: “'+ES.kon.alintilar[0].slice(0,160)+'”',(W-kw2)/2+22*s,H*.5-kh3/2+kh3-96*s,kw2-44*s,22*s,3);}c.globalAlpha=1;}
      if(a==='cta'){dim(.85);c.globalAlpha=EK.easeO(u*3);c.fillStyle='#b8932a';c.fillRect(40*s,H*.5-120*s,W-80*s,4*s);c.fillRect(40*s,H*.5+120*s,W-80*s,4*s);c.fillStyle='#fff';c.textAlign='center';c.textBaseline='middle';c.font='800 '+Math.round(40*s)+'px Nunito,Arial,sans-serif';
        var lines=cta.split(/\n|\|/).map(function(x){return x.trim();}).filter(Boolean).slice(0,4),i2;for(i2=0;i2<lines.length;i2++)c.fillText(lines[i2],W/2,H*.5-((lines.length-1)*30*s)+i2*60*s);c.globalAlpha=1;}
      /* kuzey oku + zorunlu ibare bandı (kayıt boyunca sabit) */
      var br=m.getBearing()*K;c.save();c.translate(W-46*s,(portrait?60:46)*s);c.rotate(-br);c.fillStyle='#b8932a';c.beginPath();c.moveTo(0,-22*s);c.lineTo(9*s,10*s);c.lineTo(0,4*s);c.lineTo(-9*s,10*s);c.closePath();c.fill();c.restore();
      c.fillStyle='#fff';c.font='800 '+Math.round(13*s)+'px Nunito,sans-serif';c.textAlign='center';c.textBaseline='alphabetic';c.fillText('K',W-46*s,(portrait?60:46)*s+30*s);
      bandAlt(c,W,H,s);}
    function hal01(u){return EK.easeO(u*2);}
    $('ekMsg3').textContent='● Kayıt sürüyor (≈'+Math.round(plan.toplam)+' sn)…';rec.start(500);
    var T0=performance.now(),dur=plan.toplam;
    return new Promise(function(done){(function tick(){var t=(performance.now()-T0)/1000;if(t>=dur){done();return;}
      var f=EK.sahneBul(plan,t);setCam(cam(f));var kk=layers(f);overlay(f,kk,t);$('ekMsg3').textContent='● Kayıt sürüyor… '+Math.round(t)+' / '+Math.round(dur)+' sn · '+f.s.ad;requestAnimationFrame(tick);})();})
    .then(function(){rec.stop();return bitti;}).then(function(){
      var blob=new Blob(chunks,{type:(mime||'video/webm').split(';')[0]}),url=URL.createObjectURL(blob),ext=/mp4/.test(blob.type)?'mp4':'webm',vd=$('ekVideo');
      vd.src=url;vd.style.display='block';var a=$('ekIndir');a.href=url;a.download='imar-simulasyon.'+ext;a.style.display='inline-block';
      $('ekMsg3').textContent='✓ Video hazır ('+Math.round(dur)+' sn, '+W+'×'+H+', '+ext+'). Önizleyip indirin.';});
  }).catch(function(e){$('ekMsg3').textContent='⚠ '+(e&&e.message||e);}).then(cleanup);}

/* ── Panel ── */
var CSS='#imarEk{position:absolute;right:8px;bottom:8px;z-index:3;width:min(380px,calc(100vw - 16px));max-height:62vh;overflow:auto;background:rgba(13,34,71,.95);color:#fff;border:1px solid #b8932a;border-radius:12px;padding:8px 10px;font:600 12px Nunito,system-ui,sans-serif}'+
 '@media (max-width:760px){#imarEk{right:8px;left:8px;bottom:auto;top:8px;width:auto;max-height:46vh}}'+
 '#imarEk summary{cursor:pointer;color:#b8932a;font-weight:800;font-size:13px}#imarEk .ekH{margin:10px 0 4px;font-weight:800;color:#b8932a}#imarEk label{display:block;font-size:10px;color:#cbd5e1;margin-top:4px}'+
 '#imarEk input:not([type=checkbox]),#imarEk select,#imarEk textarea{width:100%;box-sizing:border-box;padding:5px;border-radius:6px;border:1px solid #475569;background:#0b1730;color:#fff;font:600 12px Nunito,system-ui,sans-serif}'+
 '#imarEk .b{border:0;border-radius:14px;padding:7px 11px;background:#b8932a;color:#0d2247;font:800 11px Nunito,sans-serif;margin:6px 4px 0 0;cursor:pointer}#imarEk .b[disabled]{opacity:.4}'+
 '#imarEk .ekPv{max-height:140px;overflow:auto;background:#0b1730;border:1px solid #475569;border-radius:6px;padding:6px;white-space:pre-wrap;font:500 11px/1.4 monospace}#imarEk mark{background:#FBBF24;color:#000}'+
 '#imarEk .ekT{width:100%;border-collapse:collapse;margin-top:4px}#imarEk .ekT td{border-bottom:1px solid #334155;padding:4px;vertical-align:top;cursor:pointer}#imarEk small{color:#94a3b8}'+
 '#imarEk .ekRd{color:#fca5a5;font-size:11px;margin-top:4px}#imarEk .ekM{margin-top:6px;font-size:11px;color:#FBBF24;min-height:14px}#imarEk canvas{max-width:100%;border:1px solid #475569;touch-action:none}'+
 '#imarEk video{width:100%;margin-top:6px;display:none}#imarEk a.b{display:none;text-decoration:none}';
function panel(){var d=document.createElement('details');d.id='imarEk';
  d.innerHTML='<style>'+CSS+'</style><summary>📄 Belge oku · kot · çevre · video</summary>'+
  '<label style="display:flex;gap:6px;align-items:flex-start;margin-top:8px"><input type="checkbox" id="ekOnay" style="width:auto;margin-top:2px"><span>Belge/metin okunmak üzere <b>Groq\'a (üçüncü taraf bulut)</b> gönderilecek. Malik adı, T.C. no gibi kişisel veriyi gizledim veya maskeledim; ham belge kalıcı saklanmaz.</span></label>'+
  '<div class="ekH">A · Çap / İmar durumu belgesi</div><label>PDF veya fotoğraf (kamera/galeri)<input id="ekFA" type="file" accept="application/pdf,image/*"></label>'+
  '<label>…veya metni yapıştır<textarea id="ekTaA" rows="3" placeholder="İmar durumu metni"></textarea></label><button class="b" id="ekOkA">A\'yı oku</button>'+
  '<div class="ekH">B · Plan notları</div><label>PDF veya fotoğraf<input id="ekFB" type="file" accept="application/pdf,image/*"></label>'+
  '<label>…veya plan notlarını yapıştır (en güvenilir)<textarea id="ekTaB" rows="3"></textarea></label><button class="b" id="ekOkB">B\'yi oku</button>'+
  '<div id="ekMkW" style="display:none;margin-top:6px"><div class="ekH">Maskeleme (kişisel alanları kutu çizerek kapatın)</div><canvas id="ekMk"></canvas><div><button class="b" id="ekMkG">Geri al</button><button class="b" id="ekMkP">◀</button><button class="b" id="ekMkN2">▶</button> <span id="ekMkN"></span></div></div>'+
  '<div class="ekM" id="ekMsg"></div><div id="ekRes"></div>'+
  '<div class="ekH">Kotlar (belge/çap)</div><div class="g" style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><label>Yol kotu (m)<input id="ekYk" inputmode="decimal"></label><label>±0,00 kotu (m)<input id="ekSk" inputmode="decimal"></label>'+
  '<label>Belgede yazan kot farkı (m)<input id="ekKf" inputmode="decimal"></label><label>Hmax neye göre?<select id="ekHb"><option value="">— seçilmedi —</option><option value="yol">Yol kotu</option><option value="zemin">Zemin</option><option value="plan">Plan notu</option></select></label></div>'+
  '<label>Parsel kotları (satır: "köşe no: kot")<textarea id="ekPk" rows="3" placeholder="1: 101,25&#10;2: 100,80&#10;3: 99,90"></textarea></label>'+
  '<button class="b" id="ekKose">Köşe no göster</button><button class="b" id="ekKotB">Kotları hesapla</button><label>Eğim kaynağı kararı<select id="ekKs"><option value="belge">Belge (öncelikli)</option><option value="dem">DEM</option></select></label><div class="ekM" id="ekKotO" style="color:#e2e8f0"></div>'+
  '<div class="ekH">Belge kartı / özet</div><div class="g" style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><label>Plan fonksiyonu<input id="ekPf" maxlength="60"></label><label>Yapılaşma nizamı<input id="ekNz" maxlength="40"></label></div>'+
  '<label>Plan notu (belgeden aynen, ≤600 karakter)<textarea id="ekPn" rows="2" maxlength="600"></textarea></label>'+
  '<div class="ekH">Çevre + kesit (PDF eki)</div><div class="ekM" id="ekPoiS"></div><button class="b" id="ekCev">📷 Çevre + kot kesiti yakala</button><div class="ekM" id="ekMsg2"></div>'+
  '<div class="ekH">Video (360° + çevre)</div><label>Kapanış satırı (marka · telefon; "|" ile satır böl)<input id="ekCta" maxlength="120"></label><label>Oran<select id="ekAs"><option value="9:16">9:16 dikey</option><option value="16:9">16:9 yatay</option></select></label>'+
  '<button class="b" id="ekVid">⏺ Videoyu kaydet</button><a class="b" id="ekIndir">⬇ İndir</a><video id="ekVideo" controls playsinline></video><div class="ekM" id="ekMsg3"></div>';
  return d;}
function kurulum(){if($('imarEk'))return;var host=$('dp3d')||document.body,d=panel();host.appendChild(d);poiOku();
  $('ekFA').onchange=function(){ES.maskeOnay=false;dosyaSec('A',this.files[0]);};$('ekFB').onchange=function(){ES.maskeOnay=false;dosyaSec('B',this.files[0]);};
  $('ekOkA').onclick=function(){oku('A');};$('ekOkB').onclick=function(){oku('B');};
  $('ekMkG').onclick=function(){var im=ES.imgs[ES.imgI];if(im){im.rects.pop();mkCiz();}};$('ekMkP').onclick=function(){if(ES.imgI>0){ES.imgI--;mkCiz();}};$('ekMkN2').onclick=function(){if(ES.imgI<ES.imgs.length-1){ES.imgI++;mkCiz();}};mkBagla();
  $('ekKotB').onclick=kotHesapla;$('ekCev').onclick=cevreYakala;$('ekVid').onclick=videoKaydet;
  var mk=[];$('ekKose').onclick=function(){var m=mp(),rg=parselRing();if(!m||!rg||!root.maplibregl)return;
    if(mk.length){mk.forEach(function(x){x.remove();});mk=[];this.textContent='Köşe no göster';return;}
    var r=rg.ring.slice();if(r.length>1&&r[0][0]===r[r.length-1][0]&&r[0][1]===r[r.length-1][1])r.pop();
    r.forEach(function(q,i){var e=document.createElement('div');e.textContent=i+1;e.style.cssText='background:#b8932a;color:#0d2247;font:800 12px Nunito,sans-serif;border-radius:50%;width:20px;height:20px;text-align:center;line-height:20px;border:1px solid #fff';
      mk.push(new maplibregl.Marker({element:e}).setLngLat(q).addTo(m));});this.textContent='Köşe no gizle';};
  window.addEventListener('pagehide',function(){ES.imgs=[];ES.metinA='';ES.metinB='';});}
/* imar-3d.js paneli (#imarP) kurulduktan sonra */
(function bekle(n){if($('imarP')){kurulum();return;}if(n>600)return;setTimeout(function(){bekle(n+1);},250);})(0);
if(root.DP3D&&DP3D.open){var _o=DP3D.open;DP3D.open=function(){var r=_o.apply(this,arguments);(function bk(n){if($('imarP')){kurulum();return;}if(n>600)return;setTimeout(function(){bk(n+1);},250);})(0);return r;};}
})(typeof window!=='undefined'?window:globalThis);
