// 11단계: POST /api/device/{register-options|register|assert-options|assert}
// 로그인한 사용자의 패스키를 "승인 대기"로 등록하고, 승인된 패스키만 접속 증표를 받습니다.
// 승인(approved=true)은 서버에 권한이 없어 Supabase SQL Editor에서 주인이 직접 합니다.
import { generateAuthenticationOptions, generateRegistrationOptions,
  verifyAuthenticationResponse, verifyRegistrationResponse } from '@simplewebauthn/server';
import { issueSession } from '../../lib/device.mjs';
import { appOrigin, database, dbFailed, requireLogin, sendJson } from '../../lib/server.mjs';

const MAX_DEVICES = 5;
const CHALLENGE_MS = 5 * 60 * 1000;

export default async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    sendJson(response, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }
  const user = await requireLogin(request, response);
  if (!user) return;

  let db;
  try { db = database(); } catch { sendJson(response, 500, { error: 'SERVER_NOT_CONFIGURED' }); return; }
  const origin = appOrigin();
  const rpID = new URL(origin).hostname;
  const action = request.query?.action;

  const devices = await db.from('device_credentials')
    .select('id, public_key, sign_count, approved').eq('owner_id', user.userId);
  if (devices.error) { dbFailed(response, '기기 조회', devices.error); return; }

  const saveChallenge = (challenge, purpose) => db.from('device_challenges').insert({ challenge,
    owner_id: user.userId, purpose, expires_at: new Date(Date.now() + CHALLENGE_MS).toISOString() });
  // 한 번 쓴 확인 값은 지워 다시 쓰지 못하게 합니다.
  const takeChallenge = purpose => async challenge => {
    const taken = await db.from('device_challenges').delete().eq('challenge', challenge)
      .eq('owner_id', user.userId).eq('purpose', purpose)
      .gt('expires_at', new Date().toISOString()).select('challenge').maybeSingle();
    return Boolean(!taken.error && taken.data);
  };

  if (action === 'register-options' || action === 'assert-options') {
    const register = action === 'register-options';
    if (register && devices.data.length >= MAX_DEVICES) { sendJson(response, 409, { error: 'TOO_MANY_DEVICES' }); return; }
    const ids = devices.data.map(device => ({ id: device.id }));
    const options = register
      ? await generateRegistrationOptions({ rpName: 'BYTE BACK 자료실', rpID, userName: 'vault-user',
        userID: new TextEncoder().encode(user.userId), attestationType: 'none', excludeCredentials: ids,
        authenticatorSelection: { userVerification: 'required', residentKey: 'preferred' } })
      : await generateAuthenticationOptions({ rpID, userVerification: 'required', allowCredentials: ids });
    if (!register && !ids.length) { sendJson(response, 404, { error: 'DEVICE_NOT_REGISTERED' }); return; }
    const saved = await saveChallenge(options.challenge, register ? 'register' : 'assert');
    if (saved.error) { dbFailed(response, '확인 값 저장', saved.error); return; }
    sendJson(response, 200, options);
    return;
  }

  const answer = request.body?.response;
  try {
    if (action === 'register') {
      const result = await verifyRegistrationResponse({ response: answer, expectedOrigin: origin,
        expectedRPID: rpID, expectedChallenge: takeChallenge('register'), requireUserVerification: true });
      if (!result.verified) { sendJson(response, 400, { error: 'DEVICE_PROOF_FAILED' }); return; }
      const { id, publicKey, counter } = result.registrationInfo.credential;
      const added = await db.from('device_credentials').insert({ id, owner_id: user.userId,
        public_key: Buffer.from(publicKey).toString('base64url'), sign_count: counter });
      if (added.error) { dbFailed(response, '기기 등록', added.error); return; }
      sendJson(response, 201, { deviceId: id, approved: false });
      return;
    }
    if (action === 'assert') {
      const device = devices.data.find(item => item.id === answer?.id);
      if (!device) { sendJson(response, 404, { error: 'DEVICE_NOT_REGISTERED' }); return; }
      const result = await verifyAuthenticationResponse({ response: answer, expectedOrigin: origin,
        expectedRPID: rpID, expectedChallenge: takeChallenge('assert'), requireUserVerification: true,
        credential: { id: device.id, publicKey: Buffer.from(device.public_key, 'base64url'),
          counter: Number(device.sign_count) } });
      if (!result.verified) { sendJson(response, 400, { error: 'DEVICE_PROOF_FAILED' }); return; }
      const counted = await db.from('device_credentials')
        .update({ sign_count: result.authenticationInfo.newCounter }).eq('id', device.id);
      if (counted.error) { dbFailed(response, '기기 기록', counted.error); return; }
      if (device.approved !== true) {
        sendJson(response, 403, { error: 'DEVICE_PENDING', deviceId: device.id });
        return;
      }
      sendJson(response, 200, issueSession(user.userId, device.id));
      return;
    }
  } catch {
    sendJson(response, 400, { error: 'DEVICE_PROOF_FAILED' });
    return;
  }
  sendJson(response, 404, { error: 'NOT_FOUND' });
}
