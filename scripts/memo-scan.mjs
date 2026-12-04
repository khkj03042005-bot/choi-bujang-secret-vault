// 2단계 제작 3: 현재 배포 파일과 GitHub 최신 커밋에서 가상 메모 문장을 찾습니다.
// 메모 문장은 공개 저장소에 두지 않으므로, 검색어는 Git에 올리지 않는
// supabase/notes.local.sql 에서 읽거나 명령줄 인수로 받습니다.
//   node scripts/memo-scan.mjs                      (notes.local.sql 에서 읽기)
//   node scripts/memo-scan.mjs "찾을 문장" "다른 문장"   (직접 넣기)
// 결과는 검색어 번호와 찾은 위치만 출력하고 메모 본문은 다시 출력하지 않습니다.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const config = JSON.parse(readFileSync(resolve(root, 'aleph.config.json'), 'utf8'));

let phrases = process.argv.slice(2).filter(Boolean);
const seedFile = resolve(root, 'supabase', 'notes.local.sql');
if (!phrases.length && existsSync(seedFile)) {
  const sql = readFileSync(seedFile, 'utf8');
  phrases = [...sql.matchAll(/\(\s*\d+\s*,\s*'(?:[^']|'')*'\s*,\s*'((?:[^']|'')*)'\s*\)/gu)]
    .map(match => match[1].replaceAll("''", "'"));
}
if (!phrases.length) {
  console.error('검색할 메모 문장이 없습니다. supabase/notes.local.sql 을 두거나 문장을 인수로 넣어 주세요.');
  process.exit(2);
}

const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' });
let found = 0;

// 1) GitHub 최신 커밋(HEAD) 파일. 옛 커밋은 검색하지 않습니다(그 이력은 지워지지 않았습니다).
const head = git('rev-parse', '--short', 'HEAD').trim();
phrases.forEach((phrase, index) => {
  let hits = [];
  try {
    hits = git('grep', '-l', '-F', '-e', phrase, 'HEAD', '--').split(/\r?\n/u).filter(Boolean);
  } catch {
    hits = []; // git grep 은 찾지 못하면 종료 코드 1 을 냅니다.
  }
  found += hits.length;
  console.log(`[Git ${head}] 문장 ${index + 1}: ${hits.length ? `발견 → ${hits.join(', ')}` : '없음'}`);
});

// 2) 현재 배포의 정적 파일. /api/notes 는 3단계 전까지 열린 서버 API라 따로 표시합니다.
const app = new URL(config.publicAppUrl);
for (const path of ['/', '/index.html', '/data.json', '/aleph.json']) {
  const response = await fetch(new URL(path, app), { redirect: 'error', signal: AbortSignal.timeout(10000) });
  const body = response.ok ? await response.text() : '';
  const hits = phrases.map((phrase, index) => (body.includes(phrase) ? index + 1 : null)).filter(Boolean);
  found += hits.length;
  console.log(`[배포 ${path}] HTTP ${response.status}: ${hits.length ? `문장 ${hits.join(', ')} 발견` : '없음'}`);
}
const api = await fetch(new URL('/api/notes', app), { redirect: 'error', signal: AbortSignal.timeout(10000) });
const apiBody = api.ok ? await api.text() : '';
const apiHits = phrases.filter(phrase => apiBody.includes(phrase)).length;
console.log(`[서버 API /api/notes] HTTP ${api.status}: 문장 ${apiHits}/${phrases.length}개 응답 (남은 약점, 정적 파일 아님)`);

console.log(found ? `정적 파일·최신 커밋에서 ${found}곳 발견. 고쳐야 합니다.` : '정적 파일·최신 커밋에서 메모 문장을 찾지 못했습니다.');
process.exitCode = found ? 1 : 0;
