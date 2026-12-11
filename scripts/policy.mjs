// 10단계: 안전 정책(판정기 규칙, allowedRoutes, DB 접근 정책)의 사본·비교·복원 연습.
// 바꾸고 되돌리는 대상은 artifacts/policy-drill/ 의 시험 사본뿐이며 실제 운영 파일은 건드리지 않습니다.
//   npm run policy -- snapshot        검증할 사본과 해시를 만듭니다(이미 있으면 덮어쓰지 않음)
//   npm run policy -- drill           시험 사본을 만들고 규칙 한 줄을 일부러 바꿉니다
//   npm run policy -- diff            사본과 시험 정책의 차이만 보여 줍니다
//   npm run policy -- restore         바뀔 항목을 보여 주기만 합니다
//   npm run policy -- restore --apply 보여 준 항목만 사본 내용으로 되돌립니다
import { createHash, randomUUID } from 'node:crypto';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fixtureRequests } from './fixture-7.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const NAMES = ['decider.mjs', 'allowed-routes.json', 'db-access.sql'];
const DRILL_FROM = 'request?.deviceRegistered !== true';
const DRILL_TO = 'request?.deviceRegistered === undefined';

const lf = text => text.replace(/\r\n/g, '\n');
const sha256 = text => createHash('sha256').update(text).digest('hex');
const read = async path => lf(await readFile(path, 'utf8'));

export const snapshotDir = (root = ROOT) => join(root, 'backup', 'policy');
export const drillDir = (root = ROOT) => join(root, 'artifacts', 'policy-drill');

async function currentPolicy(root) {
  const config = JSON.parse(await read(join(root, 'aleph.config.json')));
  const sql = await Promise.all(['step3-notes-api.sql', 'step10-backup.sql']
    .map(name => read(join(root, 'supabase', name))));
  return {
    'decider.mjs': await read(join(root, 'src', 'decider.mjs')),
    'allowed-routes.json': `${JSON.stringify(config.allowedRoutes, null, 2)}\n`,
    'db-access.sql': sql.join('\n'),
  };
}

export async function snapshot(root = ROOT) {
  const dir = snapshotDir(root);
  await mkdir(dir, { recursive: true });
  const files = await currentPolicy(root);
  const hashes = {};
  for (const name of NAMES) {
    await writeFile(join(dir, name), files[name], { flag: 'wx' });
    hashes[name] = sha256(files[name]);
  }
  await writeFile(join(dir, 'manifest.json'),
    `${JSON.stringify({ createdAt: new Date().toISOString(), sha256: hashes }, null, 2)}\n`, { flag: 'wx' });
  return hashes;
}

// 사본이 없거나 해시가 다르면 아무것도 하지 않고 중단합니다.
export async function verifiedSnapshot(root = ROOT) {
  const dir = snapshotDir(root);
  let manifest;
  try { manifest = JSON.parse(await read(join(dir, 'manifest.json'))); } catch { throw new Error('중단: 검증할 사본이 없습니다.'); }
  const files = {};
  for (const name of NAMES) {
    try { files[name] = await read(join(dir, name)); } catch { throw new Error(`중단: 사본 파일이 없습니다 (${name}).`); }
    if (sha256(files[name]) !== manifest.sha256?.[name]) throw new Error(`중단: 사본 해시가 맞지 않습니다 (${name}).`);
  }
  return { files, hashes: manifest.sha256, createdAt: manifest.createdAt };
}

async function audit(root, line) {
  await appendFile(join(drillDir(root), 'audit.log'), `${new Date().toISOString()} ${line}\n`);
}

export async function drill(root = ROOT) {
  const { files } = await verifiedSnapshot(root);
  if (files['decider.mjs'].split(DRILL_FROM).length !== 2) throw new Error('중단: 바꿀 규칙 줄을 찾지 못했습니다.');
  await mkdir(drillDir(root), { recursive: true });
  for (const name of NAMES) {
    const text = name === 'decider.mjs' ? files[name].replace(DRILL_FROM, DRILL_TO) : files[name];
    await writeFile(join(drillDir(root), name), text);
  }
  await audit(root, 'drill: 시험 사본의 기기 규칙 한 줄 변경');
}

export async function differences(root = ROOT) {
  const { files, createdAt } = await verifiedSnapshot(root);
  const changes = [];
  for (const name of NAMES) {
    let test;
    try { test = await read(join(drillDir(root), name)); } catch { throw new Error('중단: 시험 사본이 없습니다. 먼저 drill을 실행하세요.'); }
    const safe = files[name].split('\n');
    const now = test.split('\n');
    for (let index = 0; index < Math.max(safe.length, now.length); index += 1) {
      if (safe[index] !== now[index]) {
        changes.push({ name, line: index + 1, safe: safe[index] ?? '(없음)', test: now[index] ?? '(없음)' });
      }
    }
  }
  return { createdAt, changes };
}

// 시험 정책의 판정기에 정상 요청과 금지 요청을 보냅니다.
export async function checkTestPolicy(root = ROOT) {
  const url = pathToFileURL(join(drillDir(root), 'decider.mjs'));
  const { decide } = await import(`${url.href}?v=${randomUUID()}`);
  const { normal } = fixtureRequests();
  return {
    normal: (await decide(normal)).decision,
    unregistered: (await decide({ ...normal, deviceRegistered: false })).decision,
    list: (await decide({ ...normal, path: '/notes', route: 'GET /notes' })).decision,
  };
}

// 바꾸기 직전에 사본을 다시 읽어 해시를 검증하고, preview 로 버전과 바뀔 항목을 먼저 보여 줍니다.
export async function restore(root = ROOT, { apply = false, preview = () => {} } = {}) {
  const report = await differences(root);
  preview(report);
  if (!apply) return { ...report, applied: [] };
  const { files } = await verifiedSnapshot(root);
  const applied = [...new Set(report.changes.map(change => change.name))];
  for (const name of applied) await writeFile(join(drillDir(root), name), files[name]);
  await audit(root, `restore: ${applied.join(',') || '바뀐 항목 없음'}`);
  return { ...report, applied };
}

function show({ createdAt, changes }) {
  console.log(`복원 기준 사본: ${createdAt}`);
  if (!changes.length) console.log('차이 없음');
  for (const change of changes) {
    console.log(`${change.name}:${change.line}\n  사본(복원될 값): ${change.safe.trim()}\n  시험 정책(현재): ${change.test.trim()}`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, flag] = process.argv.slice(2);
  try {
    if (command === 'snapshot') {
      for (const [name, hash] of Object.entries(await snapshot())) console.log(`${name} ${hash.slice(0, 16)}`);
    } else if (command === 'drill') {
      await drill();
      console.log('시험 사본의 규칙 한 줄을 바꿨습니다.', await checkTestPolicy());
    } else if (command === 'diff') {
      show(await differences());
    } else if (command === 'restore') {
      const result = await restore(ROOT, { apply: flag === '--apply', preview: show });
      if (flag !== '--apply') console.log('아직 바꾸지 않았습니다. 적용: npm run policy -- restore --apply');
      else console.log('복원한 파일:', result.applied.join(', ') || '없음', '\n복원 뒤 판정:', await checkTestPolicy());
    } else {
      throw new Error('snapshot | drill | diff | restore [--apply]');
    }
  } catch (error) {
    console.error(error.code === 'EEXIST' ? '중단: 이미 만든 사본은 덮어쓰지 않습니다.' : error.message);
    process.exitCode = 1;
  }
}
