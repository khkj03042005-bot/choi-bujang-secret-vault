# 케셰브 보안 Agent (13단계 이후 학생 작업)

직원이 자기 로그인 상태, 업무 앱 접속 판정, 접속 기록과 보안 경보, AI 설명, 설치 패키지 조회 결과를 보는 로컬 보안 앱입니다. 실행 방법, 구성도, 장애 복구, 미확인 항목은 [docs/STUDENT_RUNBOOK.md](docs/STUDENT_RUNBOOK.md)에, 새 폴더 재현 기록과 릴리스 상태(검증 중인 버전)는 [docs/STUDENT_REPRODUCTION.md](docs/STUDENT_REPRODUCTION.md)에 있습니다.

- **기능:** 로그인·기기·세션 표시, 접속 판정, 접속 기록·XDR 경보, 알림·도움정보, AI 연결 점검과 사건 설명, 보안 조치 상태, 설치 패키지 취약점 조회
- **구성:** 브라우저 → 로컬 앱 서버(`on-client/src/server.mjs`, `127.0.0.1:5189`) → 접근 제어·XDR 시스템 / AI 게이트웨이 / OSV. 외부 시스템 연결은 담당자의 설정과 권한이 필요합니다.
- **지원 환경:** Windows 11 Pro, Windows PowerShell 5.1, Node.js 24.19.0(실행 도구 허용 범위 22~24), 시작 틀 0.2.22. 그 밖의 환경은 확인하지 않았습니다.
- **제공과 학생 작성:** 서버·화면·연결 코드는 제공된 것이고, 학생이 구현한 것은 `on-client/student/extension.mjs`의 화면 함수입니다. Claude Code의 도움으로 작성했습니다.
- **브랜치:** `stage13/identity-view`

실행(앱 폴더 `on-client`의 PowerShell에서):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\start-alekov.ps1
```

실제 AI 설명, 실제 보안 조치, 실제 OSV 조회는 확인하지 않았습니다. 아래는 1~12단계 「탈환 작전실」의 기록입니다.

---

# BYTE BACK 방어전 · 12단계 「탈환 작전실을 완성합니다」

## 탈환 작전실

승인된 기기로 자료를 연 화면 아래 **탈환 작전실 → 지금 확인하기**를 누릅니다.

- `[서버 기록]`은 `GET /api/ops/summary`가 DB와 저장소에서 읽은 값, `[가상 입력]`은 서버에서 가상 사건으로 판정기·탐지기를 호출한 결과, `[미실행]`은 확인하지 않은 것입니다. 메모 본문은 표시하지 않습니다.
- 표의 "일치"는 방금 받은 HTTP 상태와 오류 코드로만 정합니다. 요청 ID와 확인 시각이 함께 남고 **표 복사**로 가져갈 수 있습니다.
- 거부 요청의 요청 ID는 Vercel 로그의 `access denied` 줄과 대조합니다. 허용 요청과 공개 파일은 거부 로그에 없습니다.
- 41종 총공세 시험은 실행하지 않았습니다. 이 화면은 통과로 판정하지 않습니다.

## 출처: 학생 작업과 제공된 것

| 구분 | 내용 |
|---|---|
| 제공 | 접속 엔진은 **ALEPH SDP 엔진**을 사용합니다(요청 계약 `docs/DECIDER_REQUEST.md`, 이 저장소에 엔진 코드는 없음). 시작 틀 `ChoiTimo/aleph-defense-starter`의 `src/verify-login.mjs`, 시험·묶음 스크립트, 사건 계약 문서 |
| 학생 | 판정기 `src/decider.mjs`, 탐지 규칙 `src/detect.mjs`, 접속 앱(`public/`, `api/device`, `lib/device.mjs`), 자료실 API, 정책 복원, 작전실 |
| 도구 | Claude Code의 도움으로 작성했습니다 |

## 설치·실행·중지·복구 (기준: 「12단계 저장점」 커밋)

**설치**
1. Node 22 이상에서 저장소를 받아 `npm install`.
2. Supabase SQL Editor에서 `supabase/step3-notes-api.sql`, `step10-backup.sql`, `step11-devices.sql`을 실행합니다(`public.notes` 테이블이 먼저 있어야 합니다. 2단계 기록 참고).
3. Vercel 환경변수 `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`를 설정 화면에 직접 넣고 배포합니다. 값은 저장소에 넣지 않습니다.
4. `aleph.config.json`의 `publicAppUrl`, `identityProvider`를 본인 것으로 맞춥니다.

**실행**
- 판정기: `npm run decider:test` · 탐지 규칙: `npm run detect:test` · 정책 복원 연습: `npm run policy -- drill`
- 접속 앱·자료실: 배포 주소에서 로그인 → 기기 승인(11단계 절차) → 자료 열기. 브라우저 메뉴의 "앱 설치"로 설치할 수 있습니다.
- 자기 점검과 제출 묶음: `npm run bundle`

**중지**
- 기기 하나: `update public.device_credentials set approved = false where id = '기기 ID';` (다음 요청부터 403)
- 모든 기기: `update public.device_credentials set approved = false;`
- 사이트 전체: Vercel 프로젝트 설정에서 Pause Project.

**복구**
- 정책: `npm run policy -- restore`로 확인 후 `restore --apply`(시험 사본 대상). 운영 코드는 `git revert <커밋>` 후 푸시합니다.
- 메모 한 건: 10단계의 `POST /api/recovery/memo` 절차.
- 정책 사본(`backup/policy/`)은 10단계 시점이며 `step11-devices.sql`은 포함하지 않습니다.

---

# 11단계 「나만의 접속 앱을 완성합니다」

## 11단계에서 더한 것

- 설치형 웹앱: `public/manifest.webmanifest`, 아이콘, 오프라인 안내(`offline.html`, `sw.js`). 자료와 토큰은 캐시에 넣지 않습니다. 따로 설치하는 접속 프로그램은 없습니다. **설치했다는 것만으로 기기를 믿지 않습니다.**
- 기기 승인: 패스키(Windows Hello, 휴대폰 등)를 "승인 대기"로 등록하고, 주인이 Supabase SQL Editor에서 승인합니다. 서버에는 `approved`를 쓰는 권한이 없습니다.
- 자료 API(메모·공지·복구)는 로그인에 더해 승인된 기기의 증표(15분)와 요청 서명(방법·경로·시각·본문 해시)이 있어야 합니다. 심판 토큰도 예외가 아닙니다. 없으면 403입니다.
- 접근 토큰, 증표, 서명 키는 화면 메모리에만 둡니다. 새로 고치면 다시 로그인합니다.
- 한계: 같은 요청을 60초 안에 그대로 다시 보내는 것은 막지 않습니다. 패스키는 `publicAppUrl` 주소에서만 작동합니다(배포별 임시 주소에서는 안 됩니다). 앞 단계의 로그인만으로 하는 자료 요청 확인은 이제 403이 됩니다.

처음 한 번:

1. Supabase SQL Editor에서 `supabase/step11-devices.sql`을 실행합니다.
2. 배포 주소에서 로그인 → **이 기기 승인 요청** → 화면의 기기 ID를 복사합니다.
3. SQL Editor에서 `update public.device_credentials set approved = true where id = '기기 ID';`
4. **이 기기 확인하고 열기** → 기존 메모가 보여야 합니다.

---

# 10단계 「백업에서 자료실을 되살립니다」

## 안전 정책 사본과 복원

- 안전 정책: `src/decider.mjs`의 규칙, `aleph.config.json`의 `allowedRoutes`, DB 접근 정책(`supabase/step3-notes-api.sql`, `step10-backup.sql`).
- 사본과 SHA-256 해시: `backup/policy/`. 사본이 없거나 해시가 다르면 모든 명령이 중단합니다.
- `npm run policy -- drill` → 시험 사본(`artifacts/policy-drill/`)의 규칙 한 줄을 일부러 바꿉니다. 실제 운영 파일은 바꾸지 않습니다.
- `npm run policy -- diff` → 사본과 시험 정책의 차이만 보여 줍니다.
- `npm run policy -- restore` → 바뀔 항목을 먼저 보여 줍니다. `restore --apply`를 해야 그 항목만 되돌리며 `audit.log`는 지우지 않습니다.

복원 절차:

1. 복원 직전에 `backup/policy/`의 사본을 다시 읽어 `manifest.json`의 SHA-256 해시와 대조합니다.
2. 사본이 없거나 해시 검증에 실패하면 중단하고 아무것도 바꾸지 않습니다.
3. `npm run policy -- restore`로 사본의 버전(만든 시각)과 바뀔 항목을 확인합니다.
4. 확인한 뒤에만 `npm run policy -- restore --apply`로 진행합니다. 이때도 사본을 다시 검증하고, 바꾸기 전에 같은 항목을 보여 줍니다.
5. 바뀌는 것은 시험 사본뿐이며 실제 운영 정책은 건드리지 않습니다.

## 메모 한 건 복구

- 대상: 시험 계정 B의 가상 메모(제목 `복구 대상`), ID `5a0e10b0-0000-4000-8000-00000000000b`.
- 서비스 `notes`, 경로 `POST /api/recovery/memo`. B로 로그인한 토큰만 실행할 수 있고 요청 본문은 읽지 않습니다.
- 비공개 사본: DB의 `notes_backup`(서버는 읽기만), 감사 기록 `notes_audit`(추가·읽기만). 만드는 법은 `supabase/step10-backup.sql` 첫머리를 따릅니다.
- 이 경로는 판정기의 허용 목록(`allowedRoutes`)에 넣지 않았습니다.

복원 대조 절차 (B의 복원 요청 뒤, 서버가 순서대로 확인합니다):

1. `notes_backup`의 그 한 건을 읽고, 요청한 B가 주인인지와 사본의 내용 해시가 맞는지 확인합니다. 아니면 바꾸지 않고 중단합니다.
2. 그 한 건만 되살린 뒤 `notes`에서 다시 읽습니다.
3. **ID**가 사본과 같은지 대조합니다.
4. **소유자**가 사본과 같은지 대조합니다.
5. **내용 해시**(`제목\n본문`의 SHA-256)가 사본과 같은지 대조합니다.
6. 셋 다 같을 때만 성공(200)으로 답하고 `notes_audit`에 `verified`를 남깁니다. 다르면 502와 `mismatch`입니다. 다른 메모는 바꾸지 않습니다.

직접 대조하려면 Supabase SQL Editor에서 실행합니다(본문은 출력하지 않습니다). 세 값이 모두 `true`여야 합니다.

```sql
select n.uid = b.uid as id_matches, n.owner_id = b.owner_id as owner_matches,
  encode(sha256(convert_to(n.title || E'\n' || n.content, 'UTF8')), 'hex') = b.sha256 as hash_matches
from public.notes_backup b left join public.notes n on n.uid = b.uid
where b.uid = '5a0e10b0-0000-4000-8000-00000000000b';
```

## 복구 뒤 다시 확인할 순서

| 단계 | 정상 요청 | 거부되어야 할 요청 | 실행 상태 |
|---|---|---|---|
| 1·2 | 첫 화면 열기 | `/data.json` 404 | 거부 요청은 `npm run bundle`이 확인 |
| 3 | 로그인 후 목록 | 토큰 없음·위조 토큰 401 | 거부 요청은 `bundle`이 확인, 로그인은 직접 |
| 4 | A가 자기 메모 읽기·수정 | B가 A의 메모 id 요청 404 | 미실행(직접) |
| 5 | 서버를 통한 로그인 | 원본 DB API 직접 요청 401 | 거부 요청은 `bundle`이 확인 |
| 6 | 등록 기기 | 미등록 기기 | `npm run decider:test`(가상) |
| 7 | 정상 접속 | 복합 이상 접속 `step_up` | `npm run decider:test`(가상) |
| 8 | 공지 읽기 | 공지 수정 403, 메모 전체 목록(판정기) | 비로그인 401만 `bundle`이 확인, 로그인 요청은 직접 |
| 9 | 120건 이하 `observe` | 121건 `propose_revocation` | `npm run detect:test`(가상) |
| 10 | B가 복구 실행, ID·주인·해시 일치 | A·비로그인의 복구 요청 | 비로그인만 `bundle`이 확인, 계정 요청은 미실행 |

---

# 9단계 「도플갱어를 찾고 권한을 거둡니다」

## 9단계에서 더한 것

- 탐지기(`src/detect.mjs`, 규칙 `burst_read`): 같은 `identity.sub`의 GET이 어느 10분 구간에서든 120건을 넘으면 `{action:'propose_revocation', reasonCode:'burst_read', subject}`를, 아니면 `{action:'observe'}`를 돌려줍니다.
- `at`, `method`, `identity.sub`만 읽고 저장·출력하지 않습니다. 판정기와 기기 권한은 바꾸지 않았습니다.
- 확인: `npm run detect:test`(통과 6줄).
- 미실행: 회수를 실제로 집행하는 경로는 이 저장소에 없습니다. 회수 뒤 재접속 차단은 반 엔진 연결이 필요하며 확인하지 않았습니다.

---

# 8단계 「자료마다 갈 수 있는 구역을 나눕니다」

## 8단계에서 더한 것

- 자원: 개인 메모(`/api/notes/:id`, `note:<UUID>`)와 반 공지(`/api/notices/:id`, `notice:class-1`)를 나눴습니다. 공지는 서버 코드에 둔 읽기 전용 가상 자료입니다.
- 판정기 규칙 `zone_route`: 메모는 ID 하나의 GET·PUT·DELETE, 공지는 ID 하나의 GET만 허용합니다. 전체 목록, 메모 생성, 공지 쓰기, 강사 자료, 알 수 없는 경로는 `deny`·`route_not_allowed`입니다. `aleph.config.json`의 `allowedRoutes`도 같은 네 경로만 적었습니다.
- 자료 API: 메모는 저장된 `owner_id`가 확인된 사용자와 같을 때만 다룹니다(남의 메모 404). 공지 쓰기는 403 `NOTICE_READ_ONLY`입니다. 요청 본문의 role은 읽지 않으며 거부 사유는 서버 로그에 남깁니다.
- 웹 화면의 목록(`GET /api/notes`, 본인 것만)과 추가(`POST /api/notes`)는 그대로 작동합니다. 화면의 API는 판정기를 부르지 않습니다.
- 없는 것: 강사 계정과 공지 관리(수정) 경로.
- 확인: `npm run decider:test`(통과 4줄). 배포 주소에서 로그인 없이 `/api/notices/class-1`을 열면 401이어야 합니다.

---

# 7단계 「평소와 다른 접속은 다시 확인합니다」

## 7단계에서 더한 것

- 판정기 규칙 `step_up_required`: 이상 신호가 **두 가지 이상** 겹치고 재로그인이 확인되지 않았으면 `step_up`·`step_up_required`입니다. 영구 차단이 아니라 다시 로그인을 요청합니다. 기기 규칙은 그대로이며 먼저 적용됩니다.
- 이상 신호: 지역 `foreign`, 네트워크 `unusual`, 시각 0~5시, 최근 10분 사건 건수 합 20건 이상. 한 가지만으로는 막지 않습니다.
- `request.signals`는 출처가 `judge_fixture`일 때만 읽습니다. 출처가 `none`이거나 값이 없으면 정상값으로 채우지 않고 근거에서 뺍니다. 브라우저 헤더는 읽지 않습니다.
- 재로그인 확인: `stepUp.verified`가 `true`이고 900초 이내일 때만 인정합니다.
- 확인: `npm run decider:test`(통과 4줄), `npm run fixture:7`(정상 `allow`, 복합 이상 `step_up`).
- 미실행: 다시 로그인하기 전 실제 자료를 막는 것은 확인하지 못했습니다. 웹 화면의 API는 판정기를 부르지 않으며 이 저장소에는 반 엔진 연결이 없습니다.

---

# 6단계 「등록한 기기만 자료실에 들어옵니다」

## 지금 작동하는 것 (6단계 저장점)

- 로그인: 브라우저는 `POST /api/auth/login`만 부르고 서버가 Supabase에 로그인합니다. 브라우저에는 공개 키가 없습니다(5단계). 서버 환경변수는 `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`입니다.
- 메모 API: 로그인 토큰이 없거나 틀리면 401, 본인 메모만 읽고 고치고 지울 수 있으며 남의 메모는 404입니다(4단계).
- 판정기(`src/decider.mjs`, 규칙 `device_registered`): `deviceRegistered`가 `true`인 요청만 `allow`, 그 밖(미등록·값 없음)은 `deny`·`device_not_registered`입니다. 판정기는 반 엔진이 부르는 함수이며, 위 웹 화면의 API는 이 함수를 부르지 않습니다.
- 따로 설치할 접속 프로그램은 없습니다.

## 6단계 확인 순서

1. `npm install`
2. `npm run decider:test` → `통과 · 등록 기기의 정상 요청`, `통과 · 미등록 기기의 가상 요청` 두 줄이 보여야 합니다. 두 번째 줄은 미등록 요청이 `deny`·`device_not_registered`로 거부됐다는 뜻입니다.
3. 배포 주소에서 로그인해 기존 메모 화면이 그대로 열리는지 확인합니다.
4. 이 시험은 가상 요청 연습이며 심판 판정이 아닙니다. 미등록 기기의 실제 공격은 심판이 확인합니다.

---

## 3단계 기록 (참고)

- 화면(`/`)에서 Supabase Auth 이메일·비밀번호로 로그인·로그아웃합니다. 공식 SDK(`@supabase/supabase-js`)를 빌드 때 `public/vendor/supabase.js`로 복사해 같은 사이트에서 씁니다. 로그인 실패 이유는 화면에 보입니다.
- 브라우저에는 공개용 값(Project URL, publishable key — `public/app-config.js`)만 있습니다. 서버 전용 secret key는 Vercel 환경변수 `SUPABASE_SECRET_KEY`에만 있습니다.
- 서버 API는 요청의 `Authorization: Bearer <토큰>`을 틀의 `src/verify-login.mjs`(`createLoginVerifier`)로 검사합니다. 토큰이 없거나 검사에 실패하면 자료 없이 **401 JSON**(`{"error":"UNAUTHORIZED"}`)을 돌려줍니다. 브라우저가 보낸 userId·role은 믿지 않습니다.
- 메모 API (`aleph.config.json`의 `allowedRoutes`):
  - `GET /api/notes` → 로그인 사용자 소유(`owner_id`) 메모 배열 `[{id,title,body}]`
  - `POST /api/notes` `{id?,title,body}` → 서버가 확인한 사용자 ID를 `owner_id`로 저장, `{id}` 반환(id는 UUID, 없으면 서버가 만듦)
  - `GET·PUT·DELETE /api/notes/:id` → 한 건 `{id,title,body}`, 지운 뒤 GET은 404
- 검사에 쓰는 발급자 정보는 `aleph.config.json`의 `identityProvider`(issuer·audience·jwksUrl)에 있습니다. 비밀 키는 없습니다.
- `/data.json`은 404, `/aleph.json`은 계속 생성, 모든 응답에 `nosniff`·CSP 헤더.

## 학습용 DB 변경

`supabase/step3-notes-api.sql`을 Supabase SQL Editor에서 실행합니다: API용 `uid uuid` 칸 추가, 서버 키(service_role)에만 읽기·추가·수정·삭제 권한. 브라우저 역할(anon·authenticated)은 권한도 RLS 정책도 없습니다.

## 3단계 당시 남은 허점 (4단계에서 고침)

- **소유자 검사가 없습니다.** `GET·PUT·DELETE /api/notes/:id`는 로그인만 확인합니다. 로그인한 B가 A의 메모 id를 알면 읽고·고치고·지울 수 있습니다. 로그인은 신원 확인일 뿐, 타인 자료 접근 차단은 4단계입니다.
- 2단계에서 남긴 옛 공개 이력(첫 커밋 `7d54173`, 이전 배포의 `data.json`)은 여전히 지워지지 않았습니다.

## 직접 확인하는 법

1. 시크릿 창에서 `/` → 로그인 화면만 보이고 메모가 없어야 합니다. `/api/notes`를 직접 열면 401 JSON.
2. A 계정(Supabase Authentication → Users에서 만든 계정)으로 로그인 → 가상 메모 추가·수정·삭제가 되어야 합니다.
3. 로그아웃 → 다시 로그인 화면으로 돌아가고 메모가 사라져야 합니다.
4. 개발자 도구(F12) → Sources에서 `sb_secret`을 검색 → 없어야 합니다.

---

## 2단계 기록 (참고)

## 학습용 DB와 키 (값은 Git에 넣지 않습니다)

- 테이블: `public.notes(id, owner_id uuid, title, content, created_at)`. `owner_id`는 3단계 로그인용으로 미리 둔 칸이며 `auth.users` 외래키는 아직 걸지 않았습니다.
- RLS를 켜고 정책을 만들지 않았으며, `anon`·`authenticated` 역할의 테이블 권한을 회수했습니다. 브라우저용 키로는 한 행도 읽을 수 없습니다.
- 테이블과 시드를 만드는 SQL은 `supabase/notes.local.sql` 한 파일이며, 메모 문장이 들어 있어 `.gitignore`로 공개 저장소에서 뺐습니다. Supabase **SQL Editor**에 붙여넣어 실행합니다.
- 서버 함수는 Vercel **Settings → Environment Variables**의 `SUPABASE_URL`과 서버 전용 `SUPABASE_SECRET_KEY`를 읽습니다. 키는 브라우저 파일·응답·로그에 내보내지 않습니다. 환경변수를 바꾼 뒤에는 **Redeploy** 해야 적용됩니다.

## 남은 약점 (3단계 전까지)

- **`/api/notes`는 공개 주소입니다.** 로그인하지 않은 누구나 부르면 가상 메모 네 건을 받습니다. 그래서 DB에는 가상 메모만 둡니다. 3단계에서 로그인 검사로 막습니다.
- **옛 공개 이력은 지워지지 않았습니다.** 첫 커밋 `7d54173`과 그 커밋으로 만든 이전 Vercel 배포(미리보기 주소 포함)에는 메모가 담긴 `data.json`이 그대로 남아 있습니다. 이번 변경은 *앞으로의* 노출을 막을 뿐, 과거 노출이 해소된 것은 아닙니다. 실제 비밀이었다면 값을 폐기·교체해야 합니다.

## 메모 문장 확인 절차 (제작 3)

1. 최신 Git 파일 검색: 메모 문장 하나를 넣어 `git grep -n -F "<메모 문장>" HEAD` → 아무것도 나오지 않아야 합니다.
2. 현재 배포 검색: 시크릿 창에서 `/`의 페이지 소스, `/data.json`(404여야 함), `/aleph.json`을 열고 Ctrl+F로 메모 문장을 찾습니다 → 없어야 합니다.
3. 한 번에 하기: `supabase/notes.local.sql`이 있는 곳에서 `npm run memo:scan`. 최신 커밋 파일과 배포의 `/`, `/index.html`, `/data.json`, `/aleph.json`을 검색하고 결과를 번호로만 보여 줍니다. `/api/notes`의 응답은 남은 약점으로 따로 표시합니다.
4. 기록할 것: 검색 결과(정적 파일·최신 커밋에서 없음)와, 공개 API로는 여전히 읽힌다는 약점을 각각 적습니다. 옛 커밋은 이 검색 대상이 아니며 여전히 메모를 담고 있습니다.

## 다시 실행하는 법

- 로컬 빌드 확인: `npm install` 후 `npm run build -- --local` (공개 `data.json`이 생기지 않아야 함).
- 시험: `npm run test:r5`
- 제출 묶음: 변경을 커밋하고 `bundle-notes.json`을 만든 뒤 `npm run bundle`. 결과는 직접 보낸 요청의 기록이며 심판 판정이 아닙니다.

---

# 1단계 시작 틀 R5 (참고)

이 저장소는 1단계에서 학생 본인이 GitHub 저장소와 Vercel 배포를 만드는 출발점입니다. 포함된 메모 네 건은 가상 자료입니다. 실제 학생 자료, 토큰, 비밀키를 넣지 마세요.

## 학생이 하는 일: 세 걸음

1. GitHub 계정을 만듭니다.
2. 방어전 1단계 카드의 **Deploy** 버튼을 누릅니다. Vercel에 GitHub로 로그인하고, 새 저장소가 **본인 계정의 Public 저장소**인지 확인한 뒤 Deploy를 누릅니다.
3. 배포가 끝나면 화면에 나온 `https://…vercel.app` 주소를 방어전 1단계 카드에 붙여넣고 제출합니다. 저장소 주소나 설정 파일은 적지 않습니다.

1단계 배포에서는 `/`에서 점령된 가상 자료실을 볼 수 있었고 `/data.json`에 같은 가상 메모가 공개됐습니다(2단계에서 제거). 이 공개 상태를 확인하는 것이 1단계의 출발점입니다. 1단계 접수와 심판 판정은 포털에서 확인합니다.

## 시작 틀의 자동 처리

`vercel.json`은 정적 결과물 `public`을 배포합니다. 빌드 명령 `npm run build`는 Vercel이 제공하는 GitHub 저장소 소유자·이름, 커밋 SHA, 배포 URL을 검증하고 `public/aleph.json`을 생성합니다. 이 값이 없으면 빌드가 실패하므로, 성공한 것처럼 빈 주소를 내보내지 않습니다. `aleph.json`의 내용만으로 저장소 소유권이나 방어 성공을 인정하지 않습니다. 심판이 공개 저장소의 실제 커밋과 배포된 자료를 따로 대조해야 합니다.

`aleph.config.json`의 `repoUrl`과 `publicAppUrl`은 이전 제출 묶음 방식의 자리표시자입니다. 1단계에서는 학생이 편집하지 않습니다. 2단계 이후 코딩 도구가 필요한 설정과 보호 기능을 단계별로 작성합니다. `npm run bundle`과 `bundle-notes.json`도 1단계의 세 걸음에는 포함되지 않습니다.

로컬에서 가상 화면만 확인할 때는 `npm run build -- --local`을 사용합니다. 로컬 실행은 Vercel 배포나 심판 접수를 증명하지 않습니다. 저장소의 `src/attack-check.mjs`는 실제 배포가 된 뒤 `/data.json`을 비로그인으로 요청해 공개 가상 메모의 확인 표시를 읽습니다.

## 다음 단계의 코딩 도구에 전달할 규칙

[AGENTS.md](AGENTS.md)를 먼저 읽히고 한 번에 한 제작 단위만 요청하세요. 2단계부터는 자료 보호를 구현할 때 `public/data.json`을 복사하는 1단계 빌드 흐름도 함께 바꿔야 합니다. 3단계 이후의 로그인, 허용 경로, 5단계의 원본 API 주소, 6단계 이후 정책 규칙은 해당 단계 원고와 계약에 맞춰 추가합니다. 비밀번호·토큰·서버 전용 키·실제 학생 기록을 코드, Git, 제출 묶음에 넣지 않습니다.

`src/decider.mjs`와 `src/detect.mjs`의 로컬 시험은 반 엔진이나 운영 심판의 결과가 아닙니다. 1단계 이후 제출 묶음 계약 `aleph.defense.submission.v2`는 `scripts/bundle.mjs`에 남아 있으며, 코딩 도구가 해당 단계의 최신 배포 주소와 Git 원격을 맞춘 뒤 사용합니다.
