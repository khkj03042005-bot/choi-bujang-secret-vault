// ALEPH SDP 엔진이 확인한 요청만 받는 학생 판정기입니다.
// 6단계부터 규칙을 하나씩 추가합니다.
// 요청 본문의 userId, role, 기기 키, 토큰을 별도로 믿거나 저장하지 마세요.
export const RULE_IDS = Object.freeze(['device_registered', 'step_up_required']);

// 7단계 기준값. 계약에 값 목록이 없어 연습 사건(scripts/fixture-7.mjs)의 값만 씁니다.
const TRUSTED_SIGNAL_SOURCES = ['judge_fixture'];
const BULK_COUNT = 20;
const BULK_WINDOW_SECONDS = 600;
const REAUTH_MAX_AGE_SECONDS = 900;
const SIGNALS_NEEDED = 2;

const decision = (request, result, reasonCode, ruleIds) => ({
  schema: 'aleph.decision.v1',
  requestId: request?.requestId,
  decision: result,
  reasonCode,
  ruleIds,
});

// 접속 정보는 request.signals에서 출처가 확인된 것만 읽습니다.
// 출처가 불명확하거나 값이 없으면 정상값으로 채우지 않고 판단 근거에서 뺍니다.
function trustedSignals(request) {
  const signals = request?.signals;
  return signals && TRUSTED_SIGNAL_SOURCES.includes(signals.source) ? signals : null;
}

// 엔진이 제공한 최근 사건의 건수를 최근 10분 범위에서 더합니다.
function recentCount(request) {
  const events = Array.isArray(request?.recentEvents) ? request.recentEvents : [];
  return events.reduce((sum, event) => (Number.isFinite(event?.count) && event.count > 0
    && Number.isFinite(event.ageSeconds) && event.ageSeconds >= 0
    && event.ageSeconds <= BULK_WINDOW_SECONDS ? sum + event.count : sum), 0);
}

function unusualSignalCount(request) {
  const signals = trustedSignals(request);
  return [
    signals?.region === 'foreign',
    signals?.network === 'unusual',
    Number.isInteger(signals?.hour) && signals.hour >= 0 && signals.hour < 6,
    recentCount(request) >= BULK_COUNT,
  ].filter(Boolean).length;
}

function reauthenticated(request) {
  const stepUp = request?.stepUp;
  return stepUp?.verified === true && Number.isFinite(stepUp.authAgeSeconds)
    && stepUp.authAgeSeconds >= 0 && stepUp.authAgeSeconds <= REAUTH_MAX_AGE_SECONDS;
}

export async function decide(request) {
  // 6단계: 등록 기기(true)만 통과합니다. 값이 없거나 true가 아니면 거부합니다.
  if (request?.deviceRegistered !== true) {
    return decision(request, 'deny', 'device_not_registered', ['device_registered']);
  }
  // 7단계: 이상 신호가 두 가지 이상 겹치면 다시 로그인을 요청합니다. 한 가지(지역 등)만으로는 막지 않습니다.
  if (unusualSignalCount(request) >= SIGNALS_NEEDED && !reauthenticated(request)) {
    return decision(request, 'step_up', 'step_up_required', ['step_up_required']);
  }
  return decision(request, 'allow', 'approved', ['device_registered']);
}
