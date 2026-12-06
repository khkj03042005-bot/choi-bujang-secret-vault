// 5단계 화면: 로그인은 서버 함수(/api/auth/login)가 대신 하고, 브라우저에는 공개 키가 없습니다.
// 받은 접근 토큰은 이 탭의 sessionStorage에만 두고 Authorization 헤더로 서버 API를 부릅니다.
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
  const STORE = 'vault-session';
  let editingId = null;

  const loginMessages = {
    invalid_credentials: '이메일 또는 비밀번호가 맞지 않습니다.',
    email_not_confirmed: '이메일 인증이 끝나지 않은 계정입니다.',
    over_request_rate_limit: '시도가 너무 많습니다. 잠시 뒤 다시 해 주세요.',
  };

  function readSession() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORE) ?? 'null');
      if (saved && typeof saved.token === 'string' && Date.now() < saved.expires) return saved;
    } catch { /* 깨진 값은 지웁니다 */ }
    sessionStorage.removeItem(STORE);
    return null;
  }

  async function api(path, options = {}) {
    const session = readSession();
    const response = await fetch(path, {
      ...options,
      cache: 'no-store',
      headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(session ? { Authorization: `Bearer ${session.token}` } : {}) },
    });
    let data = null;
    try { data = await response.json(); } catch { data = null; }
    if (response.status === 401 && session) {
      sessionStorage.removeItem(STORE);
      await showState(null);
      loginError.textContent = '로그인이 만료되었습니다. 다시 로그인해 주세요.';
    }
    if (!response.ok) {
      throw new Error(data?.message ?? data?.error ?? `요청 실패 (HTTP ${response.status})`);
    }
    return data;
  }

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

  async function showState(session) {
    const signedIn = Boolean(session);
    loginView.hidden = signedIn;
    appView.hidden = !signedIn;
    if (signedIn) {
      $('#who').textContent = session.email ?? '로그인 사용자';
      await loadNotes();
    } else {
      list.replaceChildren();
      resetForm();
    }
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
    sessionStorage.setItem(STORE, JSON.stringify({
      token: data.access_token,
      email: data.email,
      expires: Date.now() + (data.expires_in - 10) * 1000,
    }));
    await showState(readSession());
  });

  $('#logout').addEventListener('click', async () => {
    sessionStorage.removeItem(STORE);
    await showState(null);
  });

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

  showState(readSession());
})();
