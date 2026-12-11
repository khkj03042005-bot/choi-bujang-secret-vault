// 10단계: POST /api/recovery/memo — 정해진 가상 메모 한 건만 비공개 사본(notes_backup)에서 되살립니다.
// 그 메모의 주인(시험 계정 B)만 실행할 수 있고, 요청 본문은 읽지 않습니다. 본문 내용은 응답·로그에 남기지 않습니다.
import { createHash } from 'node:crypto';
import { logDenied } from '../../lib/notices.mjs';
import { database, dbFailed, requireUser, sendJson } from '../../lib/server.mjs';

export const TARGET_NOTE_ID = '5a0e10b0-0000-4000-8000-00000000000b';
const hashOf = (title, content) => createHash('sha256').update(`${title}\n${content}`, 'utf8').digest('hex');

export default async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    sendJson(response, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }
  const user = await requireUser(request, response);
  if (!user) return;

  let db;
  try { db = database(); } catch { sendJson(response, 500, { error: 'SERVER_NOT_CONFIGURED' }); return; }

  const saved = await db.from('notes_backup')
    .select('owner_id, title, content, sha256').eq('uid', TARGET_NOTE_ID).maybeSingle();
  if (saved.error) { dbFailed(response, '사본 조회', saved.error); return; }
  if (!saved.data) { sendJson(response, 503, { error: 'BACKUP_MISSING' }); return; }
  const backup = saved.data;
  if (backup.owner_id !== user.userId) {
    logDenied('not_backup_owner', request.method, `note:${TARGET_NOTE_ID}`);
    sendJson(response, 404, { error: 'NOT_FOUND' });
    return;
  }
  if (hashOf(backup.title, backup.content) !== backup.sha256) {
    sendJson(response, 409, { error: 'BACKUP_HASH_MISMATCH' });
    return;
  }

  // 감사 기록을 남길 수 없으면 되살리지 않습니다.
  const record = result => db.from('notes_audit').insert({ action: 'restore', note_uid: TARGET_NOTE_ID, result });
  const started = await record('started');
  if (started.error) { dbFailed(response, '감사 기록', started.error); return; }

  const written = await db.from('notes').upsert({ uid: TARGET_NOTE_ID, owner_id: backup.owner_id,
    title: backup.title, content: backup.content }, { onConflict: 'uid' });
  if (written.error) { await record('failed'); dbFailed(response, '복원', written.error); return; }

  const check = await db.from('notes')
    .select('uid, owner_id, title, content').eq('uid', TARGET_NOTE_ID).maybeSingle();
  const matches = !check.error && check.data?.uid === TARGET_NOTE_ID && check.data.owner_id === backup.owner_id
    && hashOf(check.data.title, check.data.content) === backup.sha256;
  await record(matches ? 'verified' : 'mismatch');
  if (!matches) { sendJson(response, 502, { error: 'RESTORE_NOT_VERIFIED' }); return; }
  sendJson(response, 200, { id: TARGET_NOTE_ID, restored: true, sha256: backup.sha256 });
}
