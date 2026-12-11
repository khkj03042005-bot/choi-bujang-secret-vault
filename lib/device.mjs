// 11단계: 승인된 패스키로 확인한 기기의 짧은 접속 증표와 요청 서명 검사.
// 증표와 서명 키는 브라우저 메모리에만 두며, 서버는 따로 저장하지 않고 다시 계산해 확인합니다.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const SESSION_SECONDS = 15 * 60;
const CLOCK_SECONDS = 60;

const mac = (key, value) => createHmac('sha256', key).update(value).digest('base64url');
const rootKey = () => mac(process.env.SUPABASE_SECRET_KEY.trim(), 'device-session-v1');
const equal = (left, right) => {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  return a.length === b.length && timingSafeEqual(a, b);
};

export function issueSession(userId, credentialId, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ u: userId, c: credentialId,
    e: Math.floor(now / 1000) + SESSION_SECONDS })).toString('base64url');
  const session = `${payload}.${mac(rootKey(), payload)}`;
  return { session, signKey: mac(rootKey(), `sign:${session}`), expiresIn: SESSION_SECONDS };
}

// 서명 대상: 방법, 경로, 시각, 본문 해시. 브라우저(public/app.js)와 같은 모양입니다.
export const signedText = (method, path, time, body) =>
  `${method}\n${path}\n${time}\n${createHash('sha256').update(body).digest('hex')}`;

// 통과하면 { credentialId }, 아니면 { reason } 을 돌려줍니다.
export function checkSignature(request, userId, now = Date.now()) {
  const header = name => (typeof request.headers?.[name] === 'string' ? request.headers[name] : '');
  const session = header('x-device-session');
  const time = header('x-device-time');
  const signature = header('x-device-signature');
  if (!session || !time || !signature) return { reason: 'DEVICE_REQUIRED' };
  const [payload, tag, ...rest] = session.split('.');
  if (rest.length || !tag || !equal(tag, mac(rootKey(), payload))) return { reason: 'DEVICE_SESSION_INVALID' };
  const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  const seconds = Math.floor(now / 1000);
  if (data.u !== userId || data.e <= seconds) return { reason: 'DEVICE_SESSION_INVALID' };
  if (!/^\d{1,12}$/u.test(time) || Math.abs(seconds - Number(time)) > CLOCK_SECONDS) return { reason: 'DEVICE_SIGNATURE_INVALID' };
  const body = request.body && typeof request.body === 'object' ? JSON.stringify(request.body) : String(request.body ?? '');
  const path = new URL(request.url, 'http://local').pathname;
  const expected = mac(mac(rootKey(), `sign:${session}`), signedText(request.method, path, time, body));
  if (!equal(signature, expected)) return { reason: 'DEVICE_SIGNATURE_INVALID' };
  return { credentialId: data.c };
}
