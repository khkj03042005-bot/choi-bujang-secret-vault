// 3단계: GET /api/notes (내 메모 목록), POST /api/notes (메모 추가).
// 로그인 토큰이 없거나 검사에 실패하면 401 JSON으로 거부합니다.
import { randomUUID } from 'node:crypto';
import { database, dbFailed, isUuid, noteInput, requireUser, sendJson, toNote } from '../../lib/server.mjs';

export default async function handler(request, response) {
  if (request.method !== 'GET' && request.method !== 'POST') {
    response.setHeader('Allow', 'GET, POST');
    sendJson(response, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }
  const user = await requireUser(request, response);
  if (!user) return;

  let db;
  try { db = database(); } catch { sendJson(response, 500, { error: 'SERVER_NOT_CONFIGURED' }); return; }

  if (request.method === 'GET') {
    // 목록은 서버가 확인한 사용자 ID의 메모만 돌려줍니다.
    const { data, error } = await db.from('notes')
      .select('uid, title, content').eq('owner_id', user.userId)
      .order('id', { ascending: true }).limit(100);
    if (error) { dbFailed(response, '목록 조회', error); return; }
    sendJson(response, 200, (data ?? []).map(toNote));
    return;
  }

  const input = noteInput(request.body);
  if (!input) { sendJson(response, 400, { error: 'INVALID_NOTE', message: 'title(1~200자)과 body(5000자 이하) 문자열이 필요합니다.' }); return; }
  const requested = request.body?.id;
  if (requested !== undefined && !isUuid(requested)) {
    sendJson(response, 400, { error: 'INVALID_ID', message: 'id는 UUID여야 합니다.' });
    return;
  }
  const uid = requested ?? randomUUID();
  const { error } = await db.from('notes')
    .insert({ uid, owner_id: user.userId, title: input.title, content: input.content });
  if (error) {
    if (error.code === '23505') { sendJson(response, 409, { error: 'ID_ALREADY_EXISTS' }); return; }
    dbFailed(response, '추가', error);
    return;
  }
  sendJson(response, 201, { id: uid });
}
