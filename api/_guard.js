// api/_guard.js — 외부에서 우리 서버(API)를 마음대로 쓰지 못하게 막는 공통 보안 장치
// 1) 우리 사이트에서 온 요청만 받는다 (다른 사이트·프로그램이 우리 AI 키를 대신 쓰는 것 방지)
// 2) 같은 사람(IP)이 짧은 시간에 너무 많이 보내면 잠시 막는다 (무료 사용량이 바닥나는 것 방지)
// ※ 속도 제한은 서버 인스턴스마다 따로 세기 때문에 완벽하진 않지만, 단순 반복 공격은 충분히 막는다.

const ALLOWED_ORIGINS = new Set([
  'https://drink-water-five-drab.vercel.app',
  'http://localhost:3000',
  'http://localhost:5173',
  'http://127.0.0.1:3000',
]);
// Vercel 미리보기 배포 주소(drink-water-로 시작하는 vercel.app)도 허용
const PREVIEW_RE = /^https:\/\/drink-water-[a-z0-9-]+\.vercel\.app$/;

export function isAllowedOrigin(origin) {
  return typeof origin === 'string' && (ALLOWED_ORIGINS.has(origin) || PREVIEW_RE.test(origin));
}

// 허용된 출처일 때만 CORS 헤더를 붙인다. (예전처럼 '*'로 모두 허용하지 않음)
export function applyCors(req, res, methods) {
  const origin = req.headers.origin;
  if (isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

export function clientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff) return xff.split(',')[0].trim();
  return req.headers['x-real-ip'] || (req.socket && req.socket.remoteAddress) || 'unknown';
}

// 간단한 속도 제한: key마다 [분당 최대, 시간당 최대]
const buckets = new Map();
export function rateLimited(key, perMinute, perHour) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b) { b = []; buckets.set(key, b); }
  while (b.length && now - b[0] > 3600 * 1000) b.shift();
  const lastMinute = b.filter((t) => now - t < 60 * 1000).length;
  if (lastMinute >= perMinute || b.length >= perHour) return true;
  b.push(now);
  if (buckets.size > 5000) { // 메모리가 계속 커지지 않게 오래된 기록 정리
    for (const [k, v] of buckets) if (!v.length || now - v[v.length - 1] > 3600 * 1000) buckets.delete(k);
  }
  return false;
}
