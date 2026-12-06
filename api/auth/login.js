// 5단계: POST /api/auth/login — 브라우저 대신 서버가 Supabase에 로그인합니다.
// 공개 키는 서버 환경변수에서만 읽고, 브라우저에는 접근 토큰만 돌려줍니다.
import { sendJson } from '../../lib/server.mjs';

export default async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    sendJson(response, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) { sendJson(response, 500, { error: 'SERVER_NOT_CONFIGURED' }); return; }

  const { email, password } = request.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string'
      || !email || !password || email.length > 254 || password.length > 200) {
    sendJson(response, 400, { error: 'INVALID_LOGIN', message: '이메일과 비밀번호가 필요합니다.' });
    return;
  }

  let upstream;
  try {
    upstream = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
  } catch {
    sendJson(response, 502, { error: 'LOGIN_UNAVAILABLE' });
    return;
  }
  const data = await upstream.json().catch(() => null);
  if (!upstream.ok || typeof data?.access_token !== 'string') {
    const status = upstream.status === 429 ? 429 : 401;
    sendJson(response, status, { error: 'LOGIN_FAILED', code: data?.error_code ?? 'invalid_credentials' });
    return;
  }
  sendJson(response, 200, {
    access_token: data.access_token,
    expires_in: Number.isFinite(data.expires_in) ? data.expires_in : 3600,
    email: data.user?.email ?? email,
  });
}
