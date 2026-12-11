/* 오프라인(폐쇄망) 실행용: 익명화 도구 화면 · 모듈을 이 PC 브라우저에 저장
   - 자체 파일(/deid/)만 저장. 서버 API(../irb/api.php)와 환자 파일은 저장하지 않음 */
const V = 'deid-20261208f';
const CORE = ['./', 'index.html', 'deid.css', 'common.js', 'xl.js', 'img.js', 'tpl.js', 'vault.js', 'dicom.js', 'fname.js', 'auto.js', 'vendor/xlsx.full.min.js', 'vendor/jszip.min.js'];
const LAZY = ['vendor/tess/tesseract.min.js', 'vendor/tess/worker.min.js', 'vendor/tess/tesseract-core-simd-lstm.wasm.js', 'vendor/tess/tesseract-core-lstm.wasm.js', 'vendor/tess/lang/kor.traineddata', 'vendor/tess/lang/eng.traineddata',
  'vendor/pdf/pdf.min.js', 'vendor/pdf/pdf.worker.min.js', 'vendor/pdf-lib.min.js', 'vendor/face/face-api.js', 'vendor/face/tiny_face_detector_model-weights_manifest.json', 'vendor/face/tiny_face_detector_model.bin', 'vendor/face/face_landmark_68_tiny_model-weights_manifest.json', 'vendor/face/face_landmark_68_tiny_model.bin'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(CORE).then(() => Promise.allSettled(LAZY.map(u => c.add(u)))))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(K => Promise.all(K.filter(k => k.startsWith('deid-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.includes('/deid/')) return;
  const core = /\/deid\/($|index\.html|[a-z]+\.(js|css))$/.test(u.pathname);
  // 화면 파일: 네트워크 우선(새 버전 반영) → 실패하면 저장본 / 라이브러리: 저장본 우선
  e.respondWith(core ? fetch(e.request).then(r => { if (r.ok) { const cl = r.clone(); caches.open(V).then(c => c.put(e.request, cl)); } return r; }).catch(() => caches.match(e.request, {ignoreSearch: true}))
    : caches.match(e.request, {ignoreSearch: true}).then(m => m || fetch(e.request).then(r => { if (r.ok && r.status === 200) { const cl = r.clone(); caches.open(V).then(c => c.put(e.request, cl)); } return r; })));
});
