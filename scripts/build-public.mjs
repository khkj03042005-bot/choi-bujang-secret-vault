import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { deploymentIdentity } from './deployment-identity.mjs';

// 2단계부터는 메모를 정적 파일로 내보내지 않습니다.
// 화면은 서버 함수 /api/notes 로 학습용 DB의 가상 메모를 읽습니다.
const root = resolve(import.meta.dirname, '..');
const config = JSON.parse(await readFile(resolve(root, 'aleph.config.json'), 'utf8'));
if (!Number.isInteger(config.step) || config.step < 2) {
  throw new Error('2단계 이후 빌드입니다. aleph.config.json의 step을 확인하세요.');
}
await mkdir(resolve(root, 'public'), { recursive: true });
// 예전 로컬 빌드가 남긴 공개 메모 파일이 배포 결과물에 섞이지 않게 지웁니다.
await rm(resolve(root, 'public', 'data.json'), { force: true });
console.log('공개 data.json은 만들지 않습니다. 메모는 /api/notes 서버 함수가 읽습니다.');
// 3단계: 로그인 화면이 쓰는 Supabase 공식 SDK를 같은 사이트에서 내보냅니다(CSP 'self').
await mkdir(resolve(root, 'public', 'vendor'), { recursive: true });
await copyFile(resolve(root, 'node_modules', '@supabase', 'supabase-js', 'dist', 'umd', 'supabase.js'),
  resolve(root, 'public', 'vendor', 'supabase.js'));
console.log('Supabase SDK를 public/vendor/supabase.js에 복사했습니다.');
if (!process.argv.includes('--local')) {
  const identity = deploymentIdentity(process.env, config);
  await writeFile(resolve(root, 'public', 'aleph.json'),
    `${JSON.stringify(identity, null, 2)}\n`, 'utf8');
  console.log('배포 저장소·커밋·주소를 public/aleph.json에 기록했습니다.');
}
