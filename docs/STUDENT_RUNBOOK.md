# 케셰브 실행 설명서 (학생 작성)

이 문서는 처음 보는 사람이 케셰브를 자기 PC에서 켜고, 무엇이 되고 무엇이 확인되지 않았는지 알 수 있게 쓴 것입니다.
케셰브는 직원이 자기 로그인 상태, 업무 앱 접속 판정, 접속 기록과 보안 경보, AI 설명, 설치 패키지 조회 결과를 보는 로컬 보안 앱입니다.

앱 코드는 저장소의 `on-client` 폴더에 있습니다. 저장소 최상위의 `public/`, `api/`, `src/`는 1~12단계 「탈환 작전실」 코드이며 이 문서의 범위가 아닙니다.

## 1. 필요 프로그램과 버전

| 항목 | 확인한 버전 | 비고 |
|---|---|---|
| Windows | Windows 11 Pro (빌드 26300) | 다른 운영체제는 확인하지 않았습니다. |
| PowerShell | Windows PowerShell 5.1 | 실행 도구 `tools/start-alekov.ps1`이 사용합니다. |
| Node.js | v24.19.0 (수업 기준) | 실행 도구는 22~24만 허용합니다. v26.13.0에서는 실행을 거부하는 것을 확인했습니다. 22·23은 확인하지 않았습니다. |
| Git | 버전 기록 없음 | 저장소를 받을 때 사용합니다. |
| 외부 npm 패키지 | 없음 | `on-client/package.json`에 의존성이 없어 `npm install`이 필요 없습니다. |

## 2. 저장소 받기

이미 받은 폴더가 있으면 이 단계는 건너뜁니다. PowerShell에서 실행합니다.

```powershell
git clone -b stage13/identity-view https://github.com/khkj03042005-bot/choi-bujang-secret-vault
```

## 3. 폴더 구조

```text
choi-bujang-secret-vault/          Git 저장소 최상위 (커밋·제출 기준)
├─ docs/STUDENT_RUNBOOK.md         이 문서 (학생)
└─ on-client/                      앱 폴더 (실행 위치)
   ├─ package.json                 시작 틀 0.2.22
   ├─ .env.example                 비밀 없는 설정 견본 (제공)
   ├─ tools/start-alekov.ps1       실행 도구 (제공)
   ├─ student/extension.mjs        학생이 구현한 화면 함수
   ├─ student/engine-adapter.mjs   엔진 연결 어댑터 (제공 견본, 수정 안 함)
   ├─ public/                      제공 화면 (app.js, index.html 등)
   ├─ src/server.mjs               로컬 앱 서버 (제공)
   ├─ src/connection/              계정 연결 (제공)
   ├─ src/ai/                      AI 앱 승인·점검·설명 (제공)
   ├─ src/engine/                  접근 제어·XDR 시스템 연결 (제공)
   ├─ src/actions/                 보안 조치 (제공)
   ├─ src/vulnerabilities/         OSV 조회 (제공)
   └─ docs/                        제공 문서 (수정 안 함)
```

## 4. 실행 순서

### 4.1 PowerShell 열기

파일 탐색기에서 `choi-bujang-secret-vault\on-client` 폴더를 열고, 주소 표시줄에 `powershell`을 입력한 뒤 Enter를 누릅니다.

### 4.2 Node.js 버전 확인

```powershell
node -v
```

`v24.19.0`이면 4.3으로 갑니다. 25 이상이면, 설치된 Node.js를 지우지 않고 이 PowerShell 창에서만 v24.19.0을 쓸 수 있습니다. 아래 세 줄을 차례로 실행합니다.

```powershell
curl.exe -L -o "$HOME\Downloads\node-v24.19.0-win-x64.zip" https://nodejs.org/dist/v24.19.0/node-v24.19.0-win-x64.zip
```

```powershell
Expand-Archive "$HOME\Downloads\node-v24.19.0-win-x64.zip" -DestinationPath "$HOME"
```

```powershell
$env:Path = "$HOME\node-v24.19.0-win-x64;$env:Path"
```

셋째 줄은 창을 새로 열 때마다 다시 입력합니다.

### 4.3 앱 켜기

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\start-alekov.ps1
```

`-ExecutionPolicy Bypass`는 이 실행 한 번에만 적용됩니다.

**정상 시작 신호** — 창에 다음 문구가 보입니다.

- `계정 연결 준비가 끝났습니다. 앱에서 확인 번호로 로그인·승인을 진행하세요.`
- `케셰브가 켜졌습니다. 브라우저에서 http://127.0.0.1:5189/ 을 여세요.`

`npm start`로 켜지 않습니다. 계정 연결 준비가 되지 않아 `NATIVE_HOST_DISABLED`가 나옵니다.

### 4.4 브라우저에서 열기

`http://127.0.0.1:5189/`를 엽니다. 「보호 현황」, 「업무 앱」, 「보안 기록」 메뉴가 보이면 화면이 열린 것입니다.
엔진이 연결되지 않은 PC에서는 상단에 「연결 없음」이 표시됩니다. 이 상태는 실제 연결 성공이 아닙니다.

### 4.5 종료와 재실행

- **종료:** 앱을 켠 창에서 `Ctrl+C`를 누릅니다. 주소가 더 이상 열리지 않으면 종료된 것입니다.
- **재실행:** 같은 창에서 4.3의 명령을 다시 실행합니다. 새 창이면 4.2부터 합니다.

### 4.6 선택 실행

| 목적 | 명령 | 주의 |
|---|---|---|
| 예제 자료로 화면 보기 | `powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\start-alekov.ps1 -Demo` | 예제 기록이며 실제 연결이 아닙니다. 계정 연결 설정을 만들지 않습니다. |
| 다른 포트 | 4.3 명령 끝에 ` -Port 5190` | 브라우저 주소도 `:5190`으로 바꿉니다. |
| 학생 코드 문법 검사 | `npm run check` | 문법만 검사합니다. 동작 검사가 아닙니다. |

### 4.7 AI 연결 (선택, 담당자의 계정·권한 준비 필요)

1. 「계정 연결 시작」 → 「계정 확인 페이지 열기」에서 확인 번호 입력 → 「로그인 확인 완료」
2. 「AI 연결 시작」 → 「승인 페이지 열기」에서 승인 → 「승인했으며 연결 확인」
3. 「현재 API 연결 점검」 또는 「AI 연결 점검」

확인 번호는 문서·캡처·채팅에 남기지 않습니다. 키나 주소를 직접 입력하는 칸은 없습니다.

## 5. 구성도

```mermaid
flowchart LR
  subgraph PC["내 PC"]
    B["브라우저<br/>public/app.js + student/extension.mjs"]
    S["로컬 앱 서버<br/>src/server.mjs<br/>127.0.0.1:5189"]
  end
  E["접근 제어·XDR 시스템"]
  P["ALEPH 포털·Workbench 승인 화면"]
  G["AI 게이트웨이"]
  O["OSV<br/>api.osv.dev/v1/querybatch"]

  B -->|"/api/*"| S
  B -->|"계정 확인·앱 승인 (새 탭)"| P
  S -->|"src/engine, student/engine-adapter.mjs<br/>담당자 SDP 설정이 있을 때만"| E
  S -->|"src/connection 계정 연결"| P
  S -->|"src/ai 점검·설명"| G
  S -->|"src/vulnerabilities<br/>담당자 설정이 있을 때만"| O
```

같은 내용을 글로 적으면 다음과 같습니다.

| 출발 | 도착 | 하는 일 | 담당 파일 | 조건 |
|---|---|---|---|---|
| 브라우저 | 로컬 앱 서버 | 화면이 `/api/*`를 요청합니다. 브라우저는 외부 시스템에 직접 자료를 요청하지 않습니다. | `public/app.js` → `src/server.mjs` | 앱 실행 |
| 브라우저 | 포털·승인 화면 | 사용자가 직접 로그인·승인합니다. | `public/ai-connect.mjs` | 사용자 조작 |
| 앱 서버 | 접근 제어·XDR 시스템 | 로그인 정보, 업무 앱, 접속 판정, 보안 기록 | `src/engine/`, `student/engine-adapter.mjs` | 담당자 SDP 설정. 없으면 `ENGINE_NOT_CONNECTED` |
| 앱 서버 | 포털 | 계정 연결 확인 | `src/connection/` | 계정 연결 준비 |
| 앱 서버 | AI 게이트웨이 | 모델 목록 점검, 사건 설명 | `src/ai/` | 계정 연결과 앱 승인 |
| 앱 서버 | OSV | 승인된 공개 패키지의 정확한 버전 조회 | `src/vulnerabilities/` | 담당자가 `ON_PROJECT_DIRECTORY`, `ON_APPROVED_PUBLIC_PACKAGES` 설정 |

화면 표시 흐름: `public/app.js`가 응답을 검사한 뒤 `student/extension.mjs`의 함수에 값을 넘기고, 함수가 돌려준 DOM을 「학생」 칸에 표시합니다. 학생 함수는 AI 열쇠와 조치 확인 티켓을 받지 않습니다.

### 서버가 읽는 설정 이름

기본 실행에는 아무 설정도 필요 없습니다. 값은 이 문서와 Git에 적지 않습니다.

| 환경변수 | 용도 | 설정하는 사람 |
|---|---|---|
| `ON_PORT` | 서버 포트(기본 5189). 실행 도구는 `-Port` 값으로 지정합니다. | 실행하는 사람 |
| `ON_ENGINE_ADAPTER` | 엔진 연결 어댑터 파일 경로 | 담당자 |
| `ON_PROJECT_DIRECTORY` | 패키지를 조회할 프로젝트 폴더 | 담당자 |
| `ON_APPROVED_PUBLIC_PACKAGES` | 조회를 허용한 공개 패키지 이름(JSON 배열) | 담당자 |

설정 견본은 `on-client/.env.example`입니다. 앱은 `.env` 파일을 자동으로 읽지 않습니다. 저장소의 `.gitignore`는 `.env`와 `.env.*`를 커밋에서 제외합니다. 실행 도구는 `ON_AI_`로 시작하거나 이름에 `TOKEN`·`SECRET` 등이 들어간 환경변수를 서버에 넘기지 않습니다.

## 6. 제공 코드와 학생 구현

학생이 구현한 것은 `on-client/student/extension.mjs`의 화면 함수입니다. 서버, 제공 화면, 계정 연결, AI 호출, OSV 조회, 조치 집행은 제공 코드입니다.

「실제 화면」은 사람이 브라우저에서 본 것, 「모의 데이터」는 만든 입력으로 함수를 호출해 본 것입니다.

| 함수 | 단계 | 표시 내용 | 실제 화면 확인 | 모의 데이터 확인 | 미확인 |
|---|---|---|---|---|---|
| `renderIdentity` | 13 | 사용자·기기·세션 | 예제 자료 표시 (예제 모드) | 점검 안 함 | 실제 로그인 정보 |
| `renderDecision` | 14 | 접속 판정 | `deny` (예제 모드) | 점검 안 함 | `allow`·`challenge` 화면, 실제 판정 |
| `renderEvents` | 15 | 접속 기록·XDR 경보 | 연결 없음 오류, 예제 기록 목록·상세 | 점검 안 함 | 필터 조작, 실제 기록 |
| `renderStatus` | 16 | 기기·세션·알림·도움정보 | 예제 상태·알림·도움정보 (예제 모드) | 점검 안 함 | 도움정보 복사 동작 |
| `renderAiConnection` | 17 | AI 연결 점검 상태·오류 | 계정 연결 전, 권한 준비 중, `verified`, 취소, 계정 재연결 때 초기화 | 상태·오류 코드 분류 | `test` 연결의 실제 화면 |
| `renderExplanation` | 17·18 | 근거·규칙·상태가 붙은 AI 설명 | 요청 전, 설명 실패, 다시 불러오기 때 초기화 (예제 모드) | 성공 화면, 근거 불일치 차단 | 실제 AI 설명 성공 |
| `renderAction` | 19 | 조치 요청 상태와 효과 | `idle` | 11가지 상태, 다른 사건 결과 차단 | 실제 조치 처리 |
| `renderVulnerabilities` | 20 | 패키지 버전·취약점 조회 | `not_configured`, 다시 조회 때 교체 | 전체 상태 5가지, 일부 실패 | 실제 OSV 조회, 버전 대조, 조회 취소 |

## 7. 장애 확인과 복구

| 화면·창의 표시 | 확인할 것 | 복구 방법 |
|---|---|---|
| `지금 Node.js 는 vXX 입니다` | `node -v` | 4.2를 따라 v24.19.0을 지정합니다. |
| `포트 5189 를 다른 프로그램이 쓰고 있습니다` | 이전에 켠 앱 창이 남았는지 확인 | 그 창에서 `Ctrl+C`, 또는 ` -Port 5190` |
| `앱 폴더가 아닙니다` | 현재 폴더 | `on-client` 폴더에서 실행합니다. |
| `NATIVE_HOST_DISABLED` | `npm start`로 켰는지 | 종료하고 4.3 명령으로 켭니다. |
| `NATIVE_HOST_BUSY` | 이전 계정 연결 요청이 남음 | 「계정 연결 취소」 후 「계정 연결 시작」 |
| `ON_AI_LOGIN_REQUIRED` | 계정 연결 전 | 4.7의 1번을 진행합니다. |
| `ON_AI_PROVISIONING_PENDING` | 앱 승인 여부, 운영 권한 | 4.7의 2번을 진행합니다. 계속되면 담당자에게 문의합니다. |
| `ALEKOV_CONNECT_OUTCOME_UNKNOWN` | 승인 기한이 지났는지 | 「상태 다시 확인」과 「AI 연결 점검」으로 결과를 먼저 봅니다. 열쇠가 저장되지 않았으면 기한 안에 한 번만 다시 시작합니다. |
| 「연결 없음」, `ENGINE_NOT_CONNECTED` | 엔진 설정 | 담당자의 SDP 설정이 없으면 정상입니다. 학생이 만들지 않습니다. |
| `PROJECT_NOT_CONFIGURED`, `NO_APPROVED_PACKAGES` | 조회 대상 설정 | 담당자가 설정합니다. 의존성 버전을 임의로 바꾸지 않습니다. |
| `CANCELLED` | 사용자가 취소함 | 필요하면 버튼을 직접 다시 누릅니다. 앱은 자동으로 다시 시도하지 않습니다. |

상태를 담당자에게 보낼 때는 「도움정보 불러오기」 → 내용 확인 → 「확인했으며 복사합니다」를 사용합니다. AI 연결 문제는 「연결 도움정보 보기」를 사용합니다.

## 8. 확인하지 않은 것

- 접근 제어·XDR 시스템의 실제 연결과 실제 보안 기록
- 실제 AI 사건 설명 성공
- 보안 조치의 실제 준비·집행·효과 확인
- 실제 OSV 조회와 `package-lock.json` 버전 대조
- Windows 11 이외의 운영체제, Node.js 22·23
- 저장소를 새로 받은 다른 PC에서의 재현
- 안내 없이 이 문서만 보고 하는 실행

## 9. 데이터 보존·백업·복원

| 데이터 | 저장 위치 | 백업 | 복원 |
|---|---|---|---|
| 학생 코드와 문서 | Git 저장소 | 커밋하고 `origin`에 푸시합니다. | 새 빈 폴더에 `git clone` 합니다. 원래 폴더는 지우지 않습니다. |
| 계정 연결 설정과 AI 앱 열쇠 | `%USERPROFILE%\.aleph-keshev-<프로젝트 경로 해시>` (Git 밖) | 복사해 백업하지 않습니다. 열쇠는 Windows 사용자 계정으로 암호화됩니다(DPAPI). | 다른 폴더·PC에서는 4.7의 계정 연결과 앱 승인을 다시 합니다. |
| 화면에 보이는 점검·조회 결과 | 브라우저와 앱 서버의 메모리 | 보관하지 않습니다. | 다시 조회합니다. |

제한:

- 앱 폴더의 경로가 바뀌면 설정 폴더 이름의 해시가 달라져 계정 연결을 다시 해야 합니다.
- 설정 폴더와 열쇠는 Git, 캡처, 제출 묶음에 넣지 않습니다.
- 보안 조치 기록 저장(`src/actions/store.mjs`)은 조치 설정을 준 경우에만 쓰며, 이 문서의 실행에서는 사용하지 않았습니다.
- 위 백업·복원 절차 중 `git clone` 외의 항목은 코드를 읽고 정리한 것이며 시험하지 않았습니다.
- 1~12단계 「탈환 작전실」의 DB 백업·복원은 루트 `README.md`의 10단계 절을 따릅니다.

## 10. 재현 기록

커밋을 새 폴더에 받아 실행한 기록과 단계별 결과는 [STUDENT_REPRODUCTION.md](STUDENT_REPRODUCTION.md)에 있습니다. 아래는 그 전에 작업 폴더에서 확인한 것입니다.

| 확인 | 방법 | 결과 |
|---|---|---|
| 앱 실행과 화면 열기 (2026-12-30) | 4.2~4.4 | 작업 PC에서 화면이 열렸습니다. |
| 예제 모드 실행 (2026-12-30) | 4.6 | 예제 기록이 표시됐습니다. |
| 실행 도구 점검 (2026-12-30, Claude Code가 실행) | `-Demo -Port 5197 -Background`, Node.js v24.19.0 | 시작 문구 출력, 화면 요청 HTTP 200. 점검 뒤 종료했습니다. |
| 새 PowerShell 창에서 실행 절차 따라 하기 (2026-12-30) | 4.1~4.4, Node.js 경로 지정 포함 | 시작 문구 2개를 확인했고 「보호 현황」 화면이 열렸습니다. Claude Code의 안내를 받으며 진행했습니다. |
| Node.js 내려받기부터 다시 하기, 4.5 종료·재실행 | 4.2, 4.5 | 이번 확인에서는 하지 않았습니다. |
