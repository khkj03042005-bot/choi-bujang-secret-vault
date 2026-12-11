// ALEPH SDP 엔진이 확인한 요청만 받는 학생 판정기입니다.
// 6단계부터 규칙을 하나씩 추가합니다.
// 요청 본문의 userId, role, 기기 키, 토큰을 별도로 믿거나 저장하지 마세요.
export const RULE_IDS = Object.freeze(['device_registered']);

const decision = (request, result, reasonCode) => ({
  schema: 'aleph.decision.v1',
  requestId: request.requestId,
  decision: result,
  reasonCode,
  ruleIds: ['device_registered'],
});

export async function decide(request) {
  // 6단계: 등록 기기(true)만 통과합니다. 값이 없거나 true가 아니면 거부합니다.
  if (request.deviceRegistered !== true) {
    return decision(request, 'deny', 'device_not_registered');
  }
  return decision(request, 'allow', 'approved');
}
