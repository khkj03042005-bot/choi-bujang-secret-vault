// 3단계 서버 공용 도구: 로그인 검사, 학습용 DB 연결, JSON 응답.
// 서버 전용 키(SUPABASE_SECRET_KEY)는 Vercel 환경변수에서만 읽고 어디에도 출력하지 않습니다.
// lib/ 는 api/ 밖에 있으므로 Vercel이 공개 주소로 만들지 않습니다.
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { createLoginVerifier } from '../src/verify-login.mjs';
import { checkSignature } from './device.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
export const isUuid = value => typeof value === 'string' && UUID.test(value);

let config;
let verifier;
let db;

function loadConfig() {
  config ??= JSON.parse(readFileSync(join(process.cwd(), 'aleph.config.json'), 'utf8'));
  return config;
}

// 응답마다 요청 ID를 붙입니다. 거부 기록에도 같은 값을 남겨 화면의 표와 대조합니다.
export function sendJson(response, status, body, requestId = randomUUID()) {
  response.setHeader('X-Request-Id', requestId);
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.status(status).json(body);
}

function secretKey() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (typeof key !== 'string' || !key.trim()) throw new Error('SERVER_NOT_CONFIGURED');
  return key.trim();
}

// 요청 헤더 Authorization: Bearer <토큰>을 틀의 src/verify-login.mjs로 검사합니다.
// 브라우저가 보낸 userId·role 같은 값은 믿지 않고, 검사가 돌려준 userId만 씁니다.
export async function requireLogin(request, response) {
  try {
    verifier ??= createLoginVerifier({ config: loadConfig(), supabaseSecretKey: secretKey() });
  } catch (error) {
    console.error('login verifier: 설정 오류', error?.message === 'SERVER_NOT_CONFIGURED'
      ? 'SUPABASE_SECRET_KEY 없음' : (error?.message ?? 'unknown'));
    sendJson(response, 500, { error: 'SERVER_NOT_CONFIGURED' });
    return null;
  }
  const header = request.headers?.authorization;
  const user = await verifier(typeof header === 'string' ? header : undefined);
  if (!user) {
    response.setHeader('WWW-Authenticate', 'Bearer');
    const requestId = randomUUID();
    console.warn(`access denied: UNAUTHORIZED ${request.method} ${requestId}`);
    sendJson(response, 401, { error: 'UNAUTHORIZED', message: '로그인이 필요합니다.' }, requestId);
    return null;
  }
  return user;
}

export const appOrigin = () => new URL(loadConfig().publicAppUrl).origin;

// 11단계: 자료 요청은 로그인에 더해 승인된 기기의 서명이 있어야 합니다.
export async function requireUser(request, response) {
  const user = await requireLogin(request, response);
  if (!user) return null;
  const refuse = reason => {
    const requestId = randomUUID();
    console.warn(`access denied: ${reason} ${request.method} ${requestId}`);
    sendJson(response, 403, { error: reason, message: '승인된 기기에서 확인해 주세요.' }, requestId);
    return null;
  };
  const proof = checkSignature(request, user.userId);
  if (proof.reason) return refuse(proof.reason);
  // 승인을 취소하면 남은 증표가 있어도 바로 거부됩니다.
  const { data, error } = await database().from('device_credentials')
    .select('approved').eq('id', proof.credentialId).eq('owner_id', user.userId).maybeSingle();
  if (error) { dbFailed(response, '기기 승인 조회', error); return null; }
  if (data?.approved !== true) return refuse('DEVICE_NOT_APPROVED');
  return user;
}

export function database() {
  const url = process.env.SUPABASE_URL;
  if (!url) throw new Error('SERVER_NOT_CONFIGURED');
  db ??= createClient(url, secretKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return db;
}

// 요청 본문에서 title·body만 꺼내 검사합니다. 다른 항목(owner_id 등)은 무시합니다.
export function noteInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { title, body: text } = body;
  if (typeof title !== 'string' || !title.trim() || title.length > 200) return null;
  if (typeof text !== 'string' || text.length > 5000) return null;
  return { title: title.trim(), content: text };
}

export const toNote = row => ({ id: row.uid, title: row.title, body: row.content });

export function dbFailed(response, where, error) {
  console.error(`notes api: ${where} 실패`, error?.code ?? error?.message ?? 'unknown');
  sendJson(response, 502, { error: 'NOTES_DB_FAILED' });
}
