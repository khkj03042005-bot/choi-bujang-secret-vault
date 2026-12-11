// 화면: 로그인은 서버 함수(/api/auth/login)가 대신 하고, 승인된 패스키로 기기를 확인한 뒤 자료를 엽니다.
// 접근 토큰, 기기 접속 증표, 서명 키는 이 화면의 메모리에만 둡니다. 새로 고치면 다시 로그인합니다.
(() => {
  const $ = selector => document.querySelector(selector);
  const loginView = $('#login-view');
  const appView = $('#app-view');
  const loginError = $('#login-error');
  const appError = $('#app-error');
  const list = $('#notes');
  const form = $('#note-form');
  const titleInput = $('#note-title');
  const bodyInput = $('#note-body');
  const submit = $('#note-submit');
  const cancel = $('#note-cancel');
  const deviceView = $('#device-view');
  const deviceStatus = $('#device-status');
  const deviceId = $('#device-id');
  const deviceError = $('#device-error');
  let account = null;
  let device = null;
  let editingId = null;

  const loginMessages = {
    invalid_credentials: '이메일 또는 비밀번호가 맞지 않습니다.',
    email_not_confirmed: '이메일 인증이 끝나지 않은 계정입니다.',
    over_request_rate_limit: '시도가 너무 많습니다. 잠시 뒤 다시 해 주세요.',
  };

  const bytes = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const base64url = buffer => btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const hex = buffer => [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, '0')).join('');

  // 방법·경로·시각·본문 해시에 서명합니다(lib/device.mjs 와 같은 모양).
  async function deviceHeaders(path, method, body) {
    if (!device) return {};
    const encoder = new TextEncoder();
    const time = String(Math.floor(Date.now() / 1000));
    const digest = hex(await crypto.subtle.digest('SHA-256', encoder.encode(body)));
    const signature = await crypto.subtle.sign('HMAC', device.key,
      encoder.encode(`${method}\n${path}\n${time}\n${digest}`));
    return { 'X-Device-Session': device.session, 'X-Device-Time': time,
      'X-Device-Signature': base64url(signature) };
  }

  async function api(path, options = {}) {
    if (account && Date.now() >= account.expires) await showState(null, '로그인이 만료되었습니다. 다시 로그인해 주세요.');
    const method = options.method ?? 'GET';
    const response = await fetch(path, {
      ...options,
      cache: 'no-store',
      headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(account ? { Authorization: `Bearer ${account.token}` } : {}),
        ...(await deviceHeaders(path, method, options.body ?? '')) },
    });
    let data = null;
    try { data = await response.json(); } catch { data = null; }
    if (response.status === 401 && account) await showState(null, '로그인이 만료되었습니다. 다시 로그인해 주세요.');
    if (!response.ok) {
      if (device && String(data?.error).startsWith('DEVICE_')) {
        showDevice('다시 확인 필요', '기기 확인이 끝났습니다. 다시 확인해 주세요.');
      }
      throw Object.assign(new Error(data?.message ?? data?.error ?? `요청 실패 (HTTP ${response.status})`),
        { code: data?.error, deviceId: data?.deviceId });
    }
    return data;
  }

  // 작전실용 확인 요청: 상태와 요청 ID만 돌려주며 로그아웃·화면 전환은 하지 않습니다.
  async function probe(path, { method = 'GET', body = '', token = 'mine', proof = 'valid', signedPath, signedBody } = {}) {
    const part = value => base64url(new TextEncoder().encode(JSON.stringify(value)));
    const forged = `${part({ alg: 'ES256', typ: 'JWT' })}.${part({ role: 'authenticated', exp: 4102444800 })}.${'A'.repeat(86)}`;
    const bearer = token === 'mine' ? account?.token : token === 'forged' ? forged : null;
    const response = await fetch(path, { method, cache: 'no-store', ...(body ? { body } : {}),
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
        ...(proof === 'valid' ? await deviceHeaders(signedPath ?? path, method, signedBody ?? body) : {}) } });
    const data = await response.json().catch(() => null);
    return { status: response.status, error: data?.error ?? null, data,
      requestId: response.headers.get('x-request-id') ?? response.headers.get('x-vercel-id') };
  }

  function clearWarRoom() {
    $('#war-summary').replaceChildren();
    $('#war-rows').replaceChildren();
  }

  $('#war-run').addEventListener('click', async () => {
    const button = $('#war-run');
    button.disabled = true;
    try { await window.warRoom.run(probe, $('#war-summary'), $('#war-rows')); }
    catch (error) { appError.textContent = `작전실 확인 실패: ${error.message}`; }
    button.disabled = false;
  });
  $('#war-copy').addEventListener('click', () => navigator.clipboard.writeText(window.warRoom.markdown()));

  function showDevice(status, message = '') {
    clearWarRoom();
    device = null;
    list.replaceChildren();
    resetForm();
    loginView.hidden = true;
    appView.hidden = true;
    deviceView.hidden = false;
    deviceStatus.textContent = status;
    deviceError.textContent = message;
  }

  const deviceMessages = {
    DEVICE_NOT_REGISTERED: '등록한 기기가 없습니다. 먼저 승인을 요청해 주세요.',
    DEVICE_PROOF_FAILED: '기기 확인에 실패했습니다.',
    TOO_MANY_DEVICES: '등록한 기기가 너무 많습니다.',
  };

  function showPending(id) {
    deviceStatus.textContent = '승인 대기';
    deviceId.textContent = `기기 ID: ${id}`;
    deviceError.textContent = '아직 승인 전이라 자료를 보여 주지 않습니다.';
  }

  async function askDevice(step) {
    deviceError.textContent = '';
    try {
      const options = await api(`/api/device/${step}-options`, { method: 'POST' });
      const credential = step === 'register'
        ? await navigator.credentials.create({ publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options) })
        : await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options) });
      const result = await api(`/api/device/${step}`, { method: 'POST',
        body: JSON.stringify({ response: credential.toJSON() }) });
      if (step === 'register') { showPending(result.deviceId); return; }
      device = { session: result.session, key: await crypto.subtle.importKey('raw',
        new TextEncoder().encode(result.signKey), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']) };
      deviceStatus.textContent = '승인됨';
      deviceId.textContent = '';
      deviceView.hidden = true;
      appView.hidden = false;
      $('#who').textContent = account.email ?? '로그인 사용자';
      await loadNotes();
    } catch (error) {
      if (error.code === 'DEVICE_PENDING') { showPending(error.deviceId); return; }
      deviceError.textContent = deviceMessages[error.code] ?? `기기 확인을 마치지 못했습니다: ${error.message}`;
    }
  }

  $('#device-open').addEventListener('click', () => askDevice('assert'));
  $('#device-register').addEventListener('click', () => askDevice('register'));
  $('#device-logout').addEventListener('click', () => showState(null));

  function resetForm() {
    editingId = null;
    form.reset();
    submit.textContent = '추가';
    cancel.hidden = true;
  }

  function render(notes) {
    if (!notes.length) {
      const empty = document.createElement('li');
      empty.textContent = '아직 내 메모가 없습니다. 위에서 가상 메모를 추가해 보세요.';
      list.replaceChildren(empty);
      return;
    }
    list.replaceChildren(...notes.map(note => {
      const item = document.createElement('li');
      const title = document.createElement('strong');
      const body = document.createElement('span');
      title.textContent = note.title;
      body.textContent = note.body;
      const actions = document.createElement('div');
      actions.className = 'row';
      const edit = document.createElement('button');
      edit.type = 'button'; edit.className = 'ghost'; edit.textContent = '수정';
      edit.addEventListener('click', () => {
        editingId = note.id;
        titleInput.value = note.title;
        bodyInput.value = note.body;
        submit.textContent = '수정 저장';
        cancel.hidden = false;
        titleInput.focus();
      });
      const remove = document.createElement('button');
      remove.type = 'button'; remove.className = 'danger'; remove.textContent = '삭제';
      remove.addEventListener('click', async () => {
        appError.textContent = '';
        try {
          await api(`/api/notes/${encodeURIComponent(note.id)}`, { method: 'DELETE' });
          if (editingId === note.id) resetForm();
          await loadNotes();
        } catch (error) { appError.textContent = `삭제 실패: ${error.message}`; }
      });
      actions.append(edit, remove);
      item.append(title, body, actions);
      return item;
    }));
  }

  async function loadNotes() {
    appError.textContent = '';
    try {
      render(await api('/api/notes'));
    } catch (error) {
      list.replaceChildren();
      appError.textContent = `메모를 불러오지 못했습니다: ${error.message}`;
    }
  }

  async function showState(session, message = '') {
    account = session;
    device = null;
    clearWarRoom();
    list.replaceChildren();
    resetForm();
    deviceId.textContent = '';
    appView.hidden = true;
    loginView.hidden = Boolean(session);
    deviceView.hidden = !session;
    deviceStatus.textContent = '확인 전';
    deviceError.textContent = '';
    loginError.textContent = message;
  }

  $('#login-form').addEventListener('submit', async event => {
    event.preventDefault();
    loginError.textContent = '';
    let response;
    let data = null;
    try {
      response = await fetch('/api/auth/login', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: $('#email').value.trim(), password: $('#password').value }),
      });
      data = await response.json().catch(() => null);
    } catch {
      loginError.textContent = '로그인 실패: 서버에 연결하지 못했습니다.';
      return;
    }
    $('#password').value = '';
    if (!response.ok || !data?.access_token) {
      loginError.textContent = `로그인 실패: ${loginMessages[data?.code] ?? data?.message ?? '다시 시도해 주세요.'}`;
      return;
    }
    await showState({
      token: data.access_token,
      email: data.email,
      expires: Date.now() + (data.expires_in - 10) * 1000,
    });
  });

  $('#logout').addEventListener('click', () => showState(null));

  cancel.addEventListener('click', resetForm);

  form.addEventListener('submit', async event => {
    event.preventDefault();
    appError.textContent = '';
    const payload = JSON.stringify({ title: titleInput.value, body: bodyInput.value });
    try {
      if (editingId) {
        await api(`/api/notes/${encodeURIComponent(editingId)}`, { method: 'PUT', body: payload });
      } else {
        await api('/api/notes', { method: 'POST', body: payload });
      }
      resetForm();
      await loadNotes();
    } catch (error) { appError.textContent = `저장 실패: ${error.message}`; }
  });

  // 예전 화면이 남긴 토큰은 지웁니다.
  sessionStorage.removeItem('vault-session');
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  showState(null);
})();
