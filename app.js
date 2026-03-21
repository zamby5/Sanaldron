/* ==========================================================================
   GAYRİMENKUL FİNANS VE YATIRIM PROJESİ - ANA MOTOR (app.js)
   Tüm Modüller, Animasyonlar ve TKGM API Entegrasyonu
   ========================================================================== */

// ------------------------------------------------------------------
// 0. AYARLAR VE HARİTA BAŞLATMA
// ------------------------------------------------------------------

// DİKKAT: Buraya kendi Mapbox Public Token'ını girmelisin (pk.eyJ ile başlayan)
mapboxgl.accessToken = '5MTBrMmcyc3NmaGVkaWFvZHAifQ._GYRj_lVNkEzTbfR0MtVLg'; 

// DİKKAT: Cloudflare'de oluşturduğumuz Worker'ın tam adresi (Sonunda / olmadan)
const WORKER_URL = 'https://tkgm-proxy.miyicioglu.workers.dev';

// Harita Stil Tanımlamaları (Gece ve Gündüz Altlıkları)
const MAP_STYLES = {
    light: 'mapbox://styles/mapbox/light-v11',
    dark: 'mapbox://styles/mapbox/dark-v11'
};

// Haritayı İnşa Et
const map = new mapboxgl.Map({
    container: 'map',
    style: MAP_STYLES.light,
    center: [30.7133, 36.8969], // Başlangıç Noktası: Antalya, Muratpaşa
    zoom: 12.5,
    pitch: 0,
    bearing: 0,
    preserveDrawingBuffer: true, // Ekran görüntüsü (11. Madde) için KRİTİK AYAR!
    antialias: true // 3D binaların daha pürüzsüz görünmesi için
});

// Türkçe Dil Desteği ve Navigasyon (Pusula) Kontrolleri
map.addControl(new mapboxgl.NavigationControl({ showCompass: true, showZoom: true }), 'top-right');

// 3D Binaları Yükleyen Fonksiyon (Harita stili değiştikçe yeniden çağrılmalı)
function add3DBuildings() {
    if (map.getLayer('3d-buildings')) return; // Zaten varsa ekleme
    
    const layers = map.getStyle().layers;
    const labelLayerId = layers.find(
        (layer) => layer.type === 'symbol' && layer.layout['text-field']
    )?.id;

    map.addLayer(
        {
            'id': '3d-buildings',
            'source': 'composite',
            'source-layer': 'building',
            'filter': ['==', 'extrude', 'true'],
            'type': 'fill-extrusion',
            'minzoom': 15,
            'paint': {
                'fill-extrusion-color': '#aaa',
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-base': ['get', 'min_height'],
                'fill-extrusion-opacity': 0.6
            }
        },
        labelLayerId
    );
}

map.on('load', () => {
    add3DBuildings();
});

// ------------------------------------------------------------------
// 1. GECE / GÜNDÜZ MODU SİSTEMİ (Gerçek Tema Geçişi)
// ------------------------------------------------------------------
const themeToggleBtn = document.getElementById('themeToggle');
const htmlEl = document.documentElement;
let isDarkMode = false;

themeToggleBtn.addEventListener('click', () => {
    isDarkMode = !isDarkMode;
    
    // HTML üzerindeki data-theme yapısını değiştir (CSS glassmorphism renkleri için)
    htmlEl.setAttribute('data-theme', isDarkMode ? 'dark' : 'light');
    
    // Buton ikonunu değiştir
    themeToggleBtn.innerHTML = isDarkMode ? '<i class="fas fa-sun"></i>' : '<i class="fas fa-moon"></i>';
    
    // Mapbox Altlığını Değiştir
    map.setStyle(isDarkMode ? MAP_STYLES.dark : MAP_STYLES.light);
    
    // Stil değiştiğinde 3D binalar ve varsa parsel çizimleri kaybolur. Yeniden yüklemek gerekir.
    map.once('style.load', () => {
        add3DBuildings();
        if (lastParcelData) redrawParcel(lastParcelData); // Varsa son çizilen parseli geri getir
    });
});

// ------------------------------------------------------------------
// 2. HIZ VE PRO MOD GEÇİŞİ (Panel Yönetimi)
// ------------------------------------------------------------------
const btnSpeed = document.getElementById('btnSpeedMode');
const btnPro = document.getElementById('btnProMode');
const proPanel = document.getElementById('proPanel');

btnSpeed.addEventListener('click', () => {
    btnSpeed.classList.add('active');
    btnPro.classList.remove('active');
    proPanel.classList.add('hidden'); // Harita ekranını genişlet, karmaşayı kapat
});

btnPro.addEventListener('click', () => {
    btnPro.classList.add('active');
    btnSpeed.classList.remove('active');
    proPanel.classList.remove('hidden'); // Sol kontrol panelini aç
});

// ------------------------------------------------------------------
// 3. TKGM WORKER BAĞLANTISI VE HİYERARŞİK SEÇİM SİSTEMİ
// ------------------------------------------------------------------
const ilSelect = document.getElementById('ilSelect');
const ilceSelect = document.getElementById('ilceSelect');
const mahalleSelect = document.getElementById('mahalleSelect');
const adaInput = document.getElementById('adaInput');
const parselInput = document.getElementById('parselInput');
const btnSorgula = document.getElementById('btnSorgula');
const tapuDataContainer = document.getElementById('tapuDataContainer');

// İl Listesini Worker'dan Çek (Açılışta otomatik çalışır)
async function fetchIller() {
    try {
        const response = await fetch(`${WORKER_URL}/il`);
        if (!response.ok) throw new Error('İl verisi alınamadı');
        const iller = await response.json();
        
        ilSelect.innerHTML = '<option value="">İl Seçiniz</option>';
        iller.forEach(il => {
            ilSelect.innerHTML += `<option value="${il.id}">${il.text}</option>`;
        });
    } catch (error) {
        ilSelect.innerHTML = '<option value="">Bağlantı Hatası!</option>';
        console.error("Worker Hatası (İl):", error);
    }
}
fetchIller();

// İl Seçildiğinde -> İlçeleri Çek
ilSelect.addEventListener('change', async (e) => {
    const ilId = e.target.value;
    resetFormLevel(1); // Alt menüleri sıfırla
    
    if (!ilId) return;

    ilceSelect.innerHTML = '<option value="">İlçeler Yükleniyor...</option>';
    try {
        const response = await fetch(`${WORKER_URL}/ilce/${ilId}`);
        const ilceler = await response.json();
        
        ilceSelect.innerHTML = '<option value="">İlçe Seçiniz</option>';
        ilceler.forEach(ilce => {
            ilceSelect.innerHTML += `<option value="${ilce.id}">${ilce.text}</option>`;
        });
        ilceSelect.disabled = false;
    } catch (error) {
        ilceSelect.innerHTML = '<option value="">Hata Oluştu</option>';
    }
});

// İlçe Seçildiğinde -> Mahalleleri Çek ve Piyasayı Güncelle
ilceSelect.addEventListener('change', async (e) => {
    const ilceId = e.target.value;
    const ilceAdi = e.target.options[e.target.selectedIndex].text;
    resetFormLevel(2);
    
    if (!ilceId) return;

    // Uzman Detayı: İlçe değiştiğinde Pro Panel'deki Piyasa Değerlerini Dinamik Güncelle
    updateMarketStats(ilceAdi);

    mahalleSelect.innerHTML = '<option value="">Mahalleler Yükleniyor...</option>';
    try {
        const response = await fetch(`${WORKER_URL}/mahalle/${ilceId}`);
        const mahalleler = await response.json();
        
        mahalleSelect.innerHTML = '<option value="">Mahalle Seçiniz</option>';
        mahalleler.forEach(mahalle => {
            mahalleSelect.innerHTML += `<option value="${mahalle.id}">${mahalle.text}</option>`;
        });
        mahalleSelect.disabled = false;
    } catch (error) {
        mahalleSelect.innerHTML = '<option value="">Hata Oluştu</option>';
    }
});

// Mahalle Seçildiğinde -> Ada/Parsel Girişini Aktif Et
mahalleSelect.addEventListener('change', (e) => {
    if (e.target.value) {
        adaInput.disabled = false;
        parselInput.disabled = false;
        btnSorgula.disabled = false;
    } else {
        resetFormLevel(3);
    }
});

// Form Sıfırlama Yardımcısı
function resetFormLevel(level) {
    if (level <= 1) {
        ilceSelect.innerHTML = '<option value="">Önce İl Seçin</option>';
        ilceSelect.disabled = true;
    }
    if (level <= 2) {
        mahalleSelect.innerHTML = '<option value="">Önce İlçe Seçin</option>';
        mahalleSelect.disabled = true;
    }
    adaInput.value = '';
    parselInput.value = '';
    adaInput.disabled = true;
    parselInput.disabled = true;
    btnSorgula.disabled = true;
}

// ------------------------------------------------------------------
// 4. SORGULAMA, PARSEL ÇİZİMİ VE BİLGİ BASIMI
// ------------------------------------------------------------------
let lastParcelData = null; // Stil değişince yeniden çizebilmek için saklıyoruz

btnSorgula.addEventListener('click', async () => {
    const mahalleId = mahalleSelect.value;
    const ada = adaInput.value;
    const parsel = parselInput.value;

    if (!mahalleId || !ada || !parsel) {
        alert("Lütfen Ada ve Parsel numarasını eksiksiz girin.");
        return;
    }

    // Buton Yükleniyor Durumu
    const originalBtnText = btnSorgula.innerHTML;
    btnSorgula.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Hedef Aranıyor...';
    btnSorgula.disabled = true;
    
    tapuDataContainer.innerHTML = `<div class="status-message"><i class="fas fa-satellite-dish fa-spin"></i> TKGM Sisteminden parsel verisi çekiliyor...</div>`;

    try {
        const response = await fetch(`${WORKER_URL}/parsel/${mahalleId}/${ada}/${parsel}`);
        const data = await response.json();

        if (data.error || !data.geometry || !data.geometry.coordinates) {
            throw new Error("Parsel bulunamadı veya hatalı veri.");
        }

        lastParcelData = data; // Veriyi hafızaya al

        // Panele Tapu Verisini Bas
        const props = data.properties || {};
        const sistemAlani = props.hesaplananAlan ? `${props.hesaplananAlan} m²` : 'Hesaplanamadı';
        const resmiAlan = props.alan ? `${props.alan} m²` : 'Bilinmiyor';
        
        tapuDataContainer.innerHTML = `
            <div style="background: var(--bg-main); padding: 12px; border-radius: 6px; border-left: 4px solid var(--accent-color);">
                <ul class="market-stats-list" style="gap: 5px;">
                    <li><span class="label">Ada/Parsel:</span> <strong>${ada} / ${parsel}</strong></li>
                    <li><span class="label">Nitelik:</span> <strong style="color:var(--accent-color);">${props.nitelik || 'Belirtilmemiş'}</strong></li>
                    <li><span class="label">Resmi Alan (TKGM):</span> <strong>${resmiAlan}</strong></li>
                    <li><span class="label">Geometrik Alan:</span> <strong style="color:var(--success-color);">${sistemAlani}</strong></li>
                </ul>
            </div>
        `;

        // Haritada Parseli Çiz ve Oraya Uç
        redrawParcel(data);

        // Bounding Box (Kutu) merkezini bulup kamerayı oraya yönlendir
        if (props.minLon && props.maxLat) {
            const centerLon = (props.minLon + props.maxLon) / 2;
            const centerLat = (props.minLat + props.maxLat) / 2;

            map.flyTo({
                center: [centerLon, centerLat],
                zoom: 18.5,
                pitch: 55,     // Drone bakış açısı
                bearing: -20,  // Hafif çapraz açı
                speed: 1.2,
                curve: 1.4,
                essential: true
            });
        }

    } catch (error) {
        console.error("Sorgu Hatası:", error);
        tapuDataContainer.innerHTML = `<div class="status-message" style="color: var(--danger-color);"><i class="fas fa-exclamation-triangle"></i> Parsel bulunamadı. Lütfen bilgileri kontrol edin.</div>`;
    } finally {
        btnSorgula.innerHTML = originalBtnText;
        btnSorgula.disabled = false;
    }
});

// Parseli Haritaya Çizen Alt Fonksiyon (Night/Day Mod Değişiminde de kullanılır)
function redrawParcel(data) {
    if (!data || !data.geometry) return;

    const sourceId = 'tkgm-parcel-source';
    
    // Eski katmanları temizle
    if (map.getSource(sourceId)) {
        if (map.getLayer('tkgm-parcel-fill')) map.removeLayer('tkgm-parcel-fill');
        if (map.getLayer('tkgm-parcel-line')) map.removeLayer('tkgm-parcel-line');
        map.removeSource(sourceId);
    }

    // Yeni Kaynağı Ekle
    map.addSource(sourceId, {
        'type': 'geojson',
        'data': {
            'type': 'Feature',
            'geometry': data.geometry
        }
    });

    // İçi Saydam Dolgulu Katman
    map.addLayer({
        'id': 'tkgm-parcel-fill',
        'type': 'fill',
        'source': sourceId,
        'paint': {
            'fill-color': isDarkMode ? '#3d8bfd' : '#0d6efd',
            'fill-opacity': 0.35
        }
    });

    // Çerçeve (Sınır) Çizgisi Katmanı
    map.addLayer({
        'id': 'tkgm-parcel-line',
        'type': 'line',
        'source': sourceId,
        'paint': {
            'line-color': '#dc3545',
            'line-width': 4,
            'line-dasharray': [2, 1] // Kesik Çizgi Efekti
        }
    });
}

// Dinamik Piyasa Verileri Güncelleyici (İlçe Bazlı Simülasyon)
function updateMarketStats(ilceAdi) {
    const priceKonut = document.getElementById('priceKonut');
    const priceTicari = document.getElementById('priceTicari');
    const priceImarli = document.getElementById('priceImarli');
    const priceImarsiz = document.getElementById('priceImarsiz');
    const regionScore = document.getElementById('regionScore');
    const regionDesc = document.getElementById('regionDescription');

    // Uzman Notu: Gerçekte bu veriler de bir API'den çekilebilir. 
    // Şu an vizyoner bir etki için algoritma ile simüle edilmektedir.
    let multipliers = { k: 1, t: 1, a: 1 };
    
    if(ilceAdi.includes("Muratpaşa")) { multipliers = { k: 30000, t: 55000, a: 20000 }; regionScore.innerText = "A+"; regionScore.style.background = "#198754"; regionDesc.innerText = "Ticari ve lüks konut sirkülasyonu en yüksek bölge. Hazır yatırım."; }
    else if(ilceAdi.includes("Kepez")) { multipliers = { k: 18000, t: 25000, a: 12000 }; regionScore.innerText = "B+"; regionScore.style.background = "#0d6efd"; regionDesc.innerText = "Gelişmekte olan sınır. Arsa yatırımları için orta/uzun vadeli potansiyel."; }
    else if(ilceAdi.includes("Konyaaltı")) { multipliers = { k: 45000, t: 60000, a: 35000 }; regionScore.innerText = "A++"; regionScore.style.background = "#6f42c1"; regionDesc.innerText = "Premium turizm ve yaşam bölgesi. Yüksek değerleme ve kira getirisi."; }
    else { multipliers = { k: 15000, t: 20000, a: 8000 }; regionScore.innerText = "C"; regionScore.style.background = "#ffc107"; regionDesc.innerText = "Uzun vadeli arazi toplama stratejisine uygun gelişen bölge."; }

    priceKonut.innerText = multipliers.k.toLocaleString('tr-TR') + " ₺";
    priceTicari.innerText = multipliers.t.toLocaleString('tr-TR') + " ₺";
    priceImarli.innerText = multipliers.a.toLocaleString('tr-TR') + " ₺";
    priceImarsiz.innerText = Math.round(multipliers.a * 0.25).toLocaleString('tr-TR') + " ₺";
}

// ------------------------------------------------------------------
// 5. DRONE (3D UÇUŞ) MODU
// ------------------------------------------------------------------
let isDroneModeActive = false;
let droneAnimationId;
const btnDrone = document.getElementById('btnDroneMode');

btnDrone.addEventListener('click', () => {
    isDroneModeActive = !isDroneModeActive;
    
    if (isDroneModeActive) {
        btnDrone.classList.add('btn-active');
        btnDrone.innerHTML = '<i class="fas fa-stop"></i> <span class="btn-text">Durdur</span>';
        
        const currentCenter = map.getCenter();
        
        map.flyTo({
            center: currentCenter,
            zoom: 17.5,
            pitch: 65,
            speed: 1,
            essential: true
        });

        map.once('moveend', () => {
            function rotateCamera(timestamp) {
                if (!isDroneModeActive) return;
                // Kamera açısını sürekli döndür
                map.rotateTo((timestamp / 100) % 360, { duration: 0 });
                droneAnimationId = requestAnimationFrame(rotateCamera);
            }
            rotateCamera(0);
        });

    } else {
        btnDrone.classList.remove('btn-active');
        btnDrone.innerHTML = '<i class="fas fa-helicopter"></i> <span class="btn-text">Drone</span>';
        cancelAnimationFrame(droneAnimationId);
        map.flyTo({ pitch: 0, bearing: 0 }); // Görünümü düzelt
    }
});

// ------------------------------------------------------------------
// 6. PARSEL ÇİZİM ANİMASYONU (Bağımsız Şov Aracı)
// ------------------------------------------------------------------
const btnAnimate = document.getElementById('btnAnimateParcel');

btnAnimate.addEventListener('click', () => {
    // Temsili Koordinatlar (Bulunulan merkeze göre bir kare çizer)
    const center = map.getCenter();
    const offset = 0.002;
    const coords = [
        [center.lng - offset, center.lat - offset],
        [center.lng + offset, center.lat - offset],
        [center.lng + offset, center.lat + offset],
        [center.lng - offset, center.lat + offset],
        [center.lng - offset, center.lat - offset] // Kapanış
    ];

    if (map.getSource('anim-source')) {
        map.removeLayer('anim-line');
        map.removeSource('anim-source');
    }

    map.addSource('anim-source', {
        'type': 'geojson',
        'data': { 'type': 'Feature', 'geometry': { 'type': 'LineString', 'coordinates': [] } }
    });

    map.addLayer({
        'id': 'anim-line',
        'type': 'line',
        'source': 'anim-source',
        'layout': { 'line-join': 'round', 'line-cap': 'round' },
        'paint': { 'line-color': '#ffc107', 'line-width': 5 }
    });

    // Animasyon Mantığı
    let step = 0;
    const animCoords = [];
    btnAnimate.disabled = true;

    const interval = setInterval(() => {
        if (step >= coords.length) {
            clearInterval(interval);
            btnAnimate.disabled = false;
            
            // Çizim bitince ortasına pin at
            new mapboxgl.Marker({ color: "#dc3545" })
                .setLngLat(center)
                .setPopup(new mapboxgl.Popup().setHTML("<h4>Yatırım Alanı</h4><p>Potansiyel Proje Sahası</p>"))
                .addTo(map)
                .togglePopup();
            return;
        }
        
        animCoords.push(coords[step]);
        map.getSource('anim-source').setData({
            'type': 'Feature',
            'geometry': { 'type': 'LineString', 'coordinates': animCoords }
        });
        step++;
    }, 400); // 400ms aralıklarla çizgiyi ilerlet
});

// ------------------------------------------------------------------
// 7. DEMO TUR (BÖLGESEL UÇUŞ)
// ------------------------------------------------------------------
const btnDemo = document.getElementById('btnDemoMode');
const demoLocations = [
    { name: "Lara Yalıları", coords: [30.7490, 36.8520], zoom: 16, pitch: 60 },
    { name: "Konyaaltı Sahili", coords: [30.6380, 36.8620], zoom: 15, pitch: 45 },
    { name: "Kaleiçi", coords: [30.7065, 36.8845], zoom: 17, pitch: 65 }
];

let isDemoRunning = false;

btnDemo.addEventListener('click', async () => {
    if (isDemoRunning) return;
    isDemoRunning = true;
    
    btnDemo.classList.add('btn-active');
    btnDemo.innerHTML = '<i class="fas fa-spinner fa-spin"></i> <span class="btn-text">Turda...</span>';

    for (const loc of demoLocations) {
        if(!isDemoRunning) break; // Tur iptal edilirse çık
        
        await new Promise(resolve => {
            // Sağ üstte bilgi kutucuğu göster
            const popup = new mapboxgl.Popup({ closeButton: false, closeOnClick: false })
                .setLngLat(loc.coords)
                .setHTML(`<h3 style="color:var(--accent-color); margin:0;">${loc.name}</h3>`)
                .addTo(map);

            map.flyTo({
                center: loc.coords,
                zoom: loc.zoom,
                pitch: loc.pitch,
                bearing: Math.random() * 90, // Rastgele bir açı
                speed: 0.8,
                curve: 1.2
            });

            map.once('moveend', () => {
                setTimeout(() => { popup.remove(); resolve(); }, 3000); // Bölgede 3 saniye durakla
            });
        });
    }

    isDemoRunning = false;
    btnDemo.classList.remove('btn-active');
    btnDemo.innerHTML = '<i class="fas fa-play-circle"></i> <span class="btn-text">Demo Tur</span>';
});

// ------------------------------------------------------------------
// 8. EKRAN GÖRÜNTÜSÜ İNDİRME (11. Madde)
// ------------------------------------------------------------------
const btnDownload = document.getElementById('btnDownloadView');

btnDownload.addEventListener('click', () => {
    // 1. Önce Butona animasyon ver
    btnDownload.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    
    // 2. HTML2Canvas ile tüm ekranı (UI panelleri + Harita) yakalamaya çalış
    // html2canvas(document.body, { allowTaint: true, useCORS: true }).then(...) 
    // Ancak Mapbox WebGL context kullandığı için en güvenli yol direkt canvas verisini almaktır:
    
    try {
        const canvas = map.getCanvas();
        const dataURL = canvas.toDataURL("image/png"); // preserveDrawingBuffer: true olduğu için çalışır
        
        const a = document.createElement('a');
        a.href = dataURL;
        a.download = `Gayrimenkul_Analiz_Raporu_${new Date().toLocaleDateString('tr-TR')}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    } catch (e) {
        alert("Görüntü alınamadı. Lütfen tarayıcı izinlerini kontrol edin.");
        console.error("İndirme Hatası:", e);
    } finally {
        // İkonu geri yükle
        setTimeout(() => {
            btnDownload.innerHTML = '<i class="fas fa-camera"></i>';
        }, 1000);
    }
});
