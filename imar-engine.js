/* imar-engine.js — Saf hesap motoru: çekme ofseti, taban alanı (TAKS), kat sayısı (Hmax/KAKS), AI çıktısı doğrulama.
   Tarayıcıdan bağımsız; Node ile test edilebilir. Tüm koordinatlar yerel metre (x=doğu, y=kuzey). */
(function(root){'use strict';
var E={};
E.KX=function(lat){return 111320*Math.cos(lat*Math.PI/180);};
E.toLocal=function(ring,lng0,lat0){var kx=E.KX(lat0);return ring.map(function(c){return [(c[0]-lng0)*kx,(c[1]-lat0)*111320];});};
E.toLngLat=function(pts,lng0,lat0){var kx=E.KX(lat0);return pts.map(function(p){return [lng0+p[0]/kx,lat0+p[1]/111320];});};
E.area=function(p){var a=0,n=p.length;for(var i=0;i<n;i++){var q=p[(i+1)%n];a+=p[i][0]*q[1]-q[0]*p[i][1];}return a/2;};
E.open=function(r){r=r.slice();if(r.length>1&&r[0][0]===r[r.length-1][0]&&r[0][1]===r[r.length-1][1])r.pop();return r;};
E.centroid=function(p){var a=0,cx=0,cy=0,n=p.length,i,q,f;for(i=0;i<n;i++){q=p[(i+1)%n];f=p[i][0]*q[1]-q[0]*p[i][1];a+=f;cx+=(p[i][0]+q[0])*f;cy+=(p[i][1]+q[1])*f;}
  if(Math.abs(a)<1e-9){var sx=0,sy=0;p.forEach(function(t){sx+=t[0];sy+=t[1];});return [sx/n,sy/n];}a/=2;return [cx/(6*a),cy/(6*a)];};
E.pip=function(pt,poly){var x=pt[0],y=pt[1],ins=false;for(var i=0,j=poly.length-1;i<poly.length;j=i++){var xi=poly[i][0],yi=poly[i][1],xj=poly[j][0],yj=poly[j][1];
  if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi)+xi))ins=!ins;}return ins;};
/* Yarı-düzlem kırpma (Sutherland–Hodgman): A→B kenarının solunda, en az d kadar içeride kalan kısım. CCW çokgen varsayılır. */
E.clipHalf=function(poly,A,B,d){var dx=B[0]-A[0],dy=B[1]-A[1],len=Math.sqrt(dx*dx+dy*dy);if(len<1e-9)return poly;var nx=-dy/len,ny=dx/len;
  function sd(P){return (P[0]-A[0])*nx+(P[1]-A[1])*ny-d;}
  var out=[],n=poly.length,i,S,P,ds,dp,t;
  for(i=0;i<n;i++){S=poly[i];P=poly[(i+1)%n];ds=sd(S);dp=sd(P);
    if(dp>=0){if(ds<0){t=ds/(ds-dp);out.push([S[0]+(P[0]-S[0])*t,S[1]+(P[1]-S[1])*t]);}out.push(P);}
    else if(ds>=0){t=ds/(ds-dp);out.push([S[0]+(P[0]-S[0])*t,S[1]+(P[1]-S[1])*t]);}}
  return out;};
E.edgeInfo=function(poly){var n=poly.length,o=[],i,a,b,dx,dy,l;for(i=0;i<n;i++){a=poly[i];b=poly[(i+1)%n];dx=b[0]-a[0];dy=b[1]-a[1];l=Math.sqrt(dx*dx+dy*dy)||1e-9;
  o.push({i:i,len:l,ux:dx/l,uy:dy/l,mx:(a[0]+b[0])/2,my:(a[1]+b[1])/2});}return o;};
/* Doğrusal (≈8° içinde) ardışık kenarlar tek "kenar grubu" sayılır: kadastro verisinde bir kenar orta köşelerle parçalı olabilir. */
E.groups=function(poly,tolDeg){var inf=E.edgeInfo(poly),n=inf.length,par=[],i;for(i=0;i<n;i++)par[i]=i;
  function fd(x){while(par[x]!==x){par[x]=par[par[x]];x=par[x];}return x;}
  var cosT=Math.cos((tolDeg||8)*Math.PI/180);
  for(i=0;i<n;i++){var a=inf[i],b=inf[(i+1)%n];if(a.ux*b.ux+a.uy*b.uy>=cosT){var ra=fd(i),rb=fd((i+1)%n);if(ra!==rb)par[rb]=ra;}}
  var ids={},g=[],k=0;for(i=0;i<n;i++){var r=fd(i);if(ids[r]===undefined)ids[r]=k++;g[i]=ids[r];}
  var gi=[];for(i=0;i<k;i++)gi.push({sx:0,sy:0,mx:0,my:0,L:0,idx:[],best:-1,bl:-1});
  inf.forEach(function(e,j){var o=gi[g[j]];o.sx+=e.ux*e.len;o.sy+=e.uy*e.len;o.mx+=e.mx*e.len;o.my+=e.my*e.len;o.L+=e.len;o.idx.push(j);if(e.len>o.bl){o.bl=e.len;o.best=j;}});
  gi.forEach(function(o){var l=Math.sqrt(o.sx*o.sx+o.sy*o.sy)||1;o.ux=o.sx/l;o.uy=o.sy/l;o.mx/=o.L;o.my/=o.L;});
  return {g:g,n:k,inf:inf,gi:gi};};
/* Roller: seçilen kenarın grubu 'on'; ona en uzak ve (tercihen) karşı yönlü grup 'arka'; kalanlar 'yan'. */
E.roles=function(poly,f){var G=E.groups(poly),gf=G.g[f],F=G.gi[gf],nx=-F.uy,ny=F.ux,best=-1,bd=-1e18,fb=-1,fdd=-1e18,i;
  for(i=0;i<G.n;i++){if(i===gf)continue;var o=G.gi[i],dist=(o.mx-F.mx)*nx+(o.my-F.my)*ny,dot=o.ux*F.ux+o.uy*F.uy;if(dist>fdd){fdd=dist;fb=i;}if(dot<-0.7&&dist>bd){bd=dist;best=i;}}
  var back=best>=0?best:fb;return G.inf.map(function(_,k){var gg=G.g[k];return gg===gf?'on':(gg===back?'arka':'yan');});};
E.isConvex=function(p){var n=p.length,i,c;for(i=0;i<n;i++){var a=p[i],b=p[(i+1)%n],d=p[(i+2)%n],ux=b[0]-a[0],uy=b[1]-a[1],vx=d[0]-b[0],vy=d[1]-b[1],la=Math.sqrt(ux*ux+uy*uy)||1e-9,lb=Math.sqrt(vx*vx+vy*vy)||1e-9;c=(ux*vy-uy*vx)/(la*lb);if(c<-0.035)return false;}return true;};   // ≈2°'den küçük sapmalar (kadastro ara köşeleri) doğrusal sayılır
/* İçbükey parsel: her kenarın iç şeridi (genişlik=çekme) parselden çıkarılır; en büyük parça alınır. turf gerekir. */
E.setbackBool=function(poly,sbArr,T){var n=poly.length,res=T.polygon([poly.concat([poly[0]])]),i,a,b,dx,dy,l,nx,ny,d,strip;
  for(i=0;i<n;i++){d=sbArr[i];if(!(d>0))continue;a=poly[i];b=poly[(i+1)%n];dx=b[0]-a[0];dy=b[1]-a[1];l=Math.sqrt(dx*dx+dy*dy);if(l<1e-9)continue;nx=-dy/l;ny=dx/l;
    var ux=dx/l,uy=dy/l,e0=+sbArr[(i-1+n)%n]||0,e1=+sbArr[(i+1)%n]||0,a2=[a[0]-ux*e0,a[1]-uy*e0],b2=[b[0]+ux*e1,b[1]+uy*e1];   // içbükey köşelerde şerit komşu çekme kadar uzatılır (gönyeli ofset)
    strip=T.polygon([[a2,b2,[b2[0]+nx*d,b2[1]+ny*d],[a2[0]+nx*d,a2[1]+ny*d],a2]]);
    try{var df=T.difference(res,strip);if(!df)return [];res=df;}catch(e){return [];}}
  var g=res.geometry,polys=g.type==='Polygon'?[g.coordinates]:g.coordinates,best=null,ba=0;
  polys.forEach(function(pg){var r=pg[0].slice(0,-1),ar=Math.abs(E.area(r));if(ar>ba){ba=ar;best=r;}});
  return best?E.ccwOf(best):[];};
E.ccwOf=function(p){return E.area(p)<0?p.slice().reverse():p;};
E.setback=function(poly,sbArr){var out=poly.slice(),n=poly.length;for(var i=0;i<n&&out.length>=3;i++){out=E.clipHalf(out,poly[i],poly[(i+1)%n],sbArr[i]);}return out;};
/* Ön kenara hizalı en büyük dikdörtgen (dışbükey için tam, içbükeyde doğrulamalı yaklaşık) */
E.bestRect=function(B,A,ux,uy){var nx=-uy,ny=ux,Q=B.map(function(p){var rx=p[0]-A[0],ry=p[1]-A[1];return [rx*ux+ry*uy,rx*nx+ry*ny];});
  var umin=1e18,umax=-1e18;Q.forEach(function(p){if(p[0]<umin)umin=p[0];if(p[0]>umax)umax=p[0];});
  var eps=(umax-umin)*1e-6+1e-9,us=[],k,i,j;function cl(u){return Math.min(umax-eps,Math.max(umin+eps,u));}
  for(k=0;k<=48;k++)us.push(cl(umin+(umax-umin)*k/48));var dl=(umax-umin)*1e-4+1e-7;Q.forEach(function(p){us.push(cl(p[0]-dl));us.push(cl(p[0]+dl));});us.sort(function(a,b){return a-b;});
  function vext(u){var lo=1e18,hi=-1e18,c=0,q;for(var t=0;t<Q.length;t++){var p=Q[t];q=Q[(t+1)%Q.length];
      if((p[0]<=u&&q[0]>u)||(q[0]<=u&&p[0]>u)){var v=p[1]+(u-p[0])*(q[1]-p[1])/(q[0]-p[0]);if(v<lo)lo=v;if(v>hi)hi=v;c++;}}return c?[lo,hi]:null;}
  var ext=us.map(vext),best=null,ba=0;
  for(i=0;i<us.length;i++){if(!ext[i])continue;for(j=i+1;j<us.length;j++){if(!ext[j])continue;var lo=Math.max(ext[i][0],ext[j][0]),hi=Math.min(ext[i][1],ext[j][1]);
      if(hi<=lo)continue;var ar=(us[j]-us[i])*(hi-lo);if(ar>ba){ba=ar;best=[us[i],us[j],lo,hi];}}}
  if(!best)return null;
  function inside(r){var s=8,a,b,u,v,m=0.002;for(a=0;a<=s;a++)for(b=0;b<=s;b++){u=r[0]+(r[1]-r[0])*(m+(1-2*m)*a/s);v=r[2]+(r[3]-r[2])*(m+(1-2*m)*b/s);if(!E.pip([u,v],Q))return false;}return true;}
  var tries=0;while(!inside(best)&&tries<10){var cu=(best[0]+best[1])/2,cv=(best[2]+best[3])/2,f=0.9;best=[cu+(best[0]-cu)*f,cu+(best[1]-cu)*f,cv+(best[2]-cv)*f,cv+(best[3]-cv)*f];tries++;}
  if(!inside(best))return null;
  return {rect:best,area:(best[1]-best[0])*(best[3]-best[2]),A:A,ux:ux,uy:uy,Q:Q};};
E.rectPoly=function(r,A,ux,uy,scale){var nx=-uy,ny=ux,cu=(r[0]+r[1])/2,cv=(r[2]+r[3])/2,s=scale||1,u0=cu+(r[0]-cu)*s,u1=cu+(r[1]-cu)*s,v0=cv+(r[2]-cv)*s,v1=cv+(r[3]-cv)*s;
  return {pts:[[u0,v0],[u1,v0],[u1,v1],[u0,v1]].map(function(p){return [A[0]+p[0]*ux+p[1]*nx,A[1]+p[0]*uy+p[1]*ny];}),v0:v0,v1:v1,u0:u0,u1:u1};};
function num(x){return typeof x==='number'&&isFinite(x);}
/* Zorunlu alan denetimi → eksik alan adları */
E.missing=function(v){var m=[];if(!num(v.sb&&v.sb.on))m.push('Ön çekme');if(!num(v.sb&&v.sb.yan))m.push('Yan çekme');if(!num(v.sb&&v.sb.arka))m.push('Arka çekme');
  if(!(v.taks>0))m.push('TAKS');if(!(v.hmax>0)&&!(v.katAdedi>0)&&!(v.kaks>0))m.push('Hmax, kat adedi veya KAKS');return m;};
E.compute=function(inp){var res={ok:false,log:[],warnings:[]};
  var ring=E.open(inp.ring||[]);if(ring.length<3){res.reason='Parsel halkası geçersiz';return res;}
  var n=ring.length,lng0=0,lat0=0;ring.forEach(function(c){lng0+=c[0];lat0+=c[1];});lng0/=n;lat0/=n;
  var L=E.toLocal(ring,lng0,lat0),rev=E.area(L)<0;if(rev)L=L.slice().reverse();
  var map=function(i){return rev?(n-2-i+n)%n:i;};
  var f0=inp.frontIdx|0;if(f0<0||f0>=n)f0=0;var f=map(f0);
  var Ageom=Math.abs(E.area(L)),A=inp.alan>0?inp.alan:Ageom;
  if(inp.alan>0&&Math.abs(inp.alan-Ageom)/inp.alan>0.03)res.warnings.push('Tapu alanı ('+Math.round(inp.alan)+' m²) ile çizim alanı ('+Math.round(Ageom)+' m²) %3\'ten fazla farklı; TAKS/KAKS tapu alanına göre hesaplandı.');
  var roles=E.roles(L,f),inf=E.edgeInfo(L),sb=inp.sb||{},sbArr=roles.map(function(r){return +sb[r]||0;});
  var T=E.turf||root.turf,B;
  if(E.isConvex(L)||!T)B=E.setback(L,sbArr);else B=E.setbackBool(L,sbArr,T);
  if(!E.isConvex(L)&&!T)res.warnings.push('Parsel içbükey ve turf yüklü değil: çekme yaklaşık (yarı-düzlem) hesaplandı.');
  if(!E.isConvex(L))res.warnings.push('Parsel içbükey: çekme şerit çıkarma yöntemiyle hesaplandı, yalnızca en büyük parça kullanıldı.');
  res.edges=[];for(var i=0;i<n;i++){var k=map(i);res.edges.push({i:i,len:inf[k].len,role:roles[k],sb:sbArr[k]});}
  if(B.length<3||Math.abs(E.area(B))<1){res.reason='Çekmelerden sonra yapılaşma alanı kalmıyor';res.buildable=[];return res;}
  var GR=E.groups(L),gF=GR.gi[GR.g[f]],Fe=L[f],ux=gF.ux,uy=gF.uy,nx=-uy,ny=ux;
  var br=E.bestRect(B,Fe,ux,uy),footArea,rinfo=null,N0=Math.max(1,Math.floor(inp.blok||1)),N=N0,gap=inp.blokAralik>0?inp.blokAralik:6,rects=[],sc=1;
  if(br){rinfo=br;var r0=br.rect,Wd=r0[1]-r0[0],Dp=r0[3]-r0[2],alongU=Wd>=Dp,len=alongU?Wd:Dp,minD=5,q;
    while(N>1&&(len-(N-1)*gap)/N<minD)N--;
    if(N<N0)res.warnings.push('Bloklar arası '+gap+' m mesafe ve en az '+minD+' m blok boyutu nedeniyle '+N0+' yerine '+N+' blok sığdı.');
    var bl=(len-(N-1)*gap)/N;
    for(q=0;q<N;q++){var o=q*(bl+gap);rects.push(alongU?[r0[0]+o,r0[0]+o+bl,r0[2],r0[3]]:[r0[0],r0[1],r0[2]+o,r0[2]+o+bl]);}
    footArea=rects.reduce(function(a2,r){return a2+(r[1]-r[0])*(r[3]-r[2]);},0);
    if(N>1)res.log.push(N+' blok: '+(alongU?'cephe':'derinlik')+' doğrultusunda, aralarında '+gap+' m mesafeyle dizildi (blok başına ≈ '+(footArea/N).toFixed(1)+' m²)');}
  else{footArea=Math.abs(E.area(B));res.warnings.push('Yapılaşma alanına dikdörtgen yerleştirilemedi; çekme poligonunun tamamı taban kabul edildi.');}
  var maxFoot=inp.taks>0?inp.taks*A:Infinity;
  if(footArea>maxFoot){sc=Math.sqrt(maxFoot/footArea);res.log.push('TAKS sınırı: '+(+inp.taks)+' × '+A.toFixed(1)+' = '+maxFoot.toFixed(1)+' m² (çekme sonrası sığan: '+footArea.toFixed(1)+' m²)');
    footArea=maxFoot;if(!rinfo){var c=E.centroid(B);B=B.map(function(p){return [c[0]+(p[0]-c[0])*sc,c[1]+(p[1]-c[1])*sc];});}}
  else res.log.push('Çekme sonrası yapılaşma alanı taban alanını belirliyor: '+footArea.toFixed(1)+' m²'+(inp.taks>0?' (TAKS sınırı '+maxFoot.toFixed(1)+' m²)':''));
  var kh=inp.katYuk>0?inp.katYuk:3,caps=[];
  if(inp.hmax>0)caps.push(Math.floor(inp.hmax/kh+1e-9));if(inp.katAdedi>0)caps.push(Math.floor(inp.katAdedi));
  if(inp.kaks>0&&footArea>0)caps.push(Math.floor(inp.kaks*A/footArea+1e-9));
  if(!caps.length){res.reason='Hmax, kat adedi veya KAKS gerekli';return res;}
  var floors=Math.min.apply(null,caps);
  if(floors<1){floors=1;if(inp.kaks>0&&footArea*floors>inp.kaks*A+1e-6){var s2=Math.sqrt(inp.kaks*A/(footArea*floors));footArea*=s2*s2;sc*=s2;res.warnings.push('KAKS tek kata bile yetmediği için taban alanı küçültüldü.');}}
  if(footArea<25)res.warnings.push('Taban alanı çok küçük ('+footArea.toFixed(1)+' m²); çekmeler ve parsel ölçüleri kontrol edilmeli.');
  res.log.push('Kat sayısı = min('+caps.join(', ')+') = '+floors+(inp.hmax>0?'  [Hmax '+inp.hmax+' m ÷ kat '+kh+' m]':''));
  var polys=[];
  if(rinfo){var kes=[];rects.forEach(function(rc){var rp=E.rectPoly(rc,Fe,ux,uy,sc);polys.push(rp.pts);kes.push([rp.v0,rp.v1]);});res.kesit={v0:kes[0][0],v1:kes[0][1],list:kes};}else polys.push(B);
  var poly=polys[0];
  var depth=0;L.forEach(function(p){var v=(p[0]-Fe[0])*nx+(p[1]-Fe[1])*ny;if(v>depth)depth=v;});
  var cs=polys.map(function(pg){return E.centroid(pg);}),cF=[cs.reduce(function(a2,c){return a2+c[0];},0)/cs.length,cs.reduce(function(a2,c){return a2+c[1];},0)/cs.length],az=(Math.atan2(nx,ny)*180/Math.PI+360)%360;
  function ll(p){return E.toLngLat(p,lng0,lat0);}function close(r){return r.concat([r[0]]);}
  res.ok=true;res.lng0=lng0;res.lat0=lat0;res.parcelArea=A;res.geomArea=Ageom;res.buildable=close(ll(B));res.foot=close(ll(poly));res.footArea=footArea;
  res.floors=floors;res.katYuk=kh;res.height=floors*kh;res.totalArea=floors*footArea;res.maxTotal=inp.kaks>0?inp.kaks*A:null;
  var nB=polys.length,bb=inp.bb>0?Math.floor(inp.bb):0;res.nBlok=nB;res.bb=bb;res.blocks=polys.map(function(pg,i){return {foot:close(ll(pg)),area:Math.abs(E.area(pg)),center:ll([cs[i]])[0],bb:bb?Math.floor(bb/nB)+(i<bb%nB?1:0):0};});
  res.bbPerFloor=bb?bb/(nB*floors):null;res.avgBrut=bb?res.totalArea/bb:null;res.bbEst=(!bb&&inp.bbBrut>0)?Math.floor(res.totalArea/inp.bbBrut):null;
  if(bb){res.log.push(bb+' BB · '+nB+' blok · '+floors+' kat → blok başına '+(bb/nB).toFixed(1)+' BB, kat başına blok başına '+(bb/(nB*floors)).toFixed(2)+' BB; ortalama brüt ≈ '+res.avgBrut.toFixed(1)+' m²/BB (ortak alanlar dahil)');
    if(bb%(nB*floors)!==0)res.warnings.push('BB sayısı ('+bb+') blok × kat ('+nB+'×'+floors+') sayısına eşit bölünmüyor; kat başına BB değişken olacak.');}
  else if(res.bbEst)res.log.push('Tahmini BB ≈ '+res.bbEst+' (toplam inşaat '+res.totalArea.toFixed(0)+' m² ÷ ortalama brüt '+inp.bbBrut+' m²) — TAHMİNDİR');
  res.center=ll([cF])[0];res.frontAz=az;res.depth=depth;res.frontIdx=f0;
  /* Etiket konumları: kenar orta noktasından, çekme kadar içeride */
  res.labels=[];res.groups=GR.n;
  GR.gi.forEach(function(o,gi){var k2=o.best,I=inf[k2],d=Math.max(sbArr[k2],1.5)/2,p0=L[k2],q0=L[(k2+1)%n],tx=(p0[0]+q0[0])/2,ty=(p0[1]+q0[1])/2,inx=-I.uy,iny=I.ux,orig=-1,j;
    for(j=0;j<n;j++){if(map(j)===k2){orig=j;break;}}
    res.labels.push({i:orig,g:gi,role:roles[k2],sb:sbArr[k2],pos:ll([[tx+inx*d,ty+iny*d]])[0],mid:ll([[tx,ty]])[0]});});
  return res;};
/* ── AI çıktısı: JSON ayıklama ve doğrulama ── */
E.parseJson=function(t){if(!t)return null;t=String(t).replace(/```json|```/g,'');var a=t.indexOf('{'),b=t.lastIndexOf('}');if(a<0||b<=a)return null;try{return JSON.parse(t.slice(a,b+1));}catch(e){return null;}};
/* Türkçe sayı: 0,40 · 1250,5 · 1.250,50 · (binlik nokta yalnızca noThousand=false iken: 1.250 → 1250) */
E.trNum=function(x,noThousand){if(typeof x==='number')return isFinite(x)?x:NaN;var s=String(x==null?'':x).replace(/\s|m²|m2|%/gi,'');if(!s)return NaN;var c=s.indexOf(','),d=s.indexOf('.');
  if(c>=0&&d>=0){if(c>d)s=s.replace(/\./g,'').replace(',','.');else s=s.replace(/,/g,'');}
  else if(c>=0){s=s.replace(',','.');}
  else if(d>=0&&!noThousand&&/^\d{1,3}(\.\d{3})+$/.test(s)){s=s.replace(/\./g,'');}
  return /^-?\d+(\.\d+)?$/.test(s)?parseFloat(s):NaN;};
var WORDS={'bir':1,'iki':2,'üç':3,'dört':4,'beş':5,'altı':6,'yedi':7,'sekiz':8,'dokuz':9,'on':10,'yirmi':20};   // Belgelerde "Kat Adedi İKİ" gibi sözcükle yazılan sayılar
E.numbers=function(t){var m=String(t||'').match(/\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?/g)||[],o=[];
  var low=String(t||'').toLocaleLowerCase('tr-TR');Object.keys(WORDS).forEach(function(w){if(new RegExp('(^|[^a-zçğıöşü])'+w+'([^a-zçğıöşü]|$)').test(low))o.push(WORDS[w]);});
  m.forEach(function(x){var a=E.trNum(x,true),b=E.trNum(x,false);if(isFinite(a))o.push(a);if(isFinite(b)&&b!==a)o.push(b);});return o;};
/* Sayı, kaynak metinde geçmeli (yüzde biçimi x/100 de kabul) */
E.grounded=function(val,src){if(!num(val)||!src)return false;return E.numbers(src).some(function(n){return Math.abs(n-val)<1e-6||Math.abs(n/100-val)<1e-6;});};
E.norm=function(s){return String(s||'').replace(/\s+/g,' ').trim().toLowerCase();};
var NUMK=['alan','taks','kaks','hmax','katAdedi','katYuk','cekOn','cekYan','cekArka','yolKotu','arkaKotu','sifirKotu'];
E.NUMK=NUMK;
/* json: {alanlar:{taks:{deger,kaynakMetin},...}, metinler:{belediye:{...}}, alintilar:[..]} ; srcText: ham metin (varsa) */
E.accept=function(json,srcText){var out={fields:{},rejected:[],quotes:[],alerts:[]};if(!json)return out;var A=json.alanlar||{},T=json.metinler||{},ns=E.norm(srcText);
  NUMK.forEach(function(k){var o=A[k];if(!o||o.deger==null)return;var v=typeof o.deger==='number'?o.deger:E.trNum(o.deger,k!=='alan'&&k.indexOf('Kotu')<0);
    if(!num(v)){out.rejected.push(k+': sayı değil');return;}
    if(!E.grounded(v,o.kaynakMetin)){out.rejected.push(k+': değer kaynak metinde yok');return;}
    if(ns&&E.norm(o.kaynakMetin).length>3&&ns.indexOf(E.norm(o.kaynakMetin))<0){out.rejected.push(k+': kaynak metin belgede bulunamadı');return;}
    if((k==='taks'||k==='kaks')&&v>10){out.rejected.push(k+': değer makul değil');return;}
    out.fields[k]={v:v,kaynakMetin:o.kaynakMetin};});
  ['belediye','tarih','no','planFonk','nizam','hmaxBaz'].forEach(function(k){var o=T[k];if(!o||!o.deger)return;out.fields[k]={v:String(o.deger).slice(0,120),kaynakMetin:o.kaynakMetin||''};});
  (json.alintilar||[]).slice(0,3).forEach(function(q){if(typeof q!=='string'||q.length<8)return;if(ns&&ns.indexOf(E.norm(q))<0){out.rejected.push('alıntı belgede bulunamadı');return;}out.quotes.push(q.slice(0,400));});
  (json.uyarilar||[]).slice(0,3).forEach(function(q){if(typeof q!=='string'||q.length<8)return;if(ns&&ns.indexOf(E.norm(q))<0)return;out.alerts.push(q.slice(0,300));});
  return out;};
if(typeof module!=='undefined'&&module.exports)module.exports=E;else root.IMAR_ENGINE=E;
})(typeof window!=='undefined'?window:this);
