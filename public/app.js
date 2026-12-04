// 3단계 화면: Supabase Auth 공식 SDK로 로그인·로그아웃하고,
// 받은 접근 토큰을 Authorization 헤더에 실어 서버 API를 부릅니다.
// 비밀번호나 토큰을 직접 만들거나 저장·출력하지 않습니다. 서버 전용 키는 여기에 없습니다.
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
  let editingId = null;

  const config = window.APP_CONFIG ?? {};
  if (!window.supabase?.createClient || !config.supabaseUrl || !config.publishableKey
      || config.publishableKey.startsWith('REPLACE')) {
    loginError.textContent = '로그인 설정을 불러오지 못했습니다. app-config.js의 Project URL과 publishable key를 확인하세요.';
    return;
  }
  const auth = window.supabase.createClient(config.supabaseUrl, config.publishableKey).auth;

  const loginMessages = {
    invalid_credentials: '이메일 또는 비밀번호가 맞지 않습니다.',
    email_not_confirmed: '이메일 인증이 끝나지 않은 계정입니다.',
    over_request_rate_limit: '시도가 너무 많습니다. 잠시 뒤 다시 해 주세요.',
  };

  async function token() {
    const { data } = await auth.getSession();
    return data.session?.access_token ?? null;
  }

  async function api(path, options = {}) {
    const access = await token();
    const response = await fetch(path, {
      ...options,
      cache: 'no-store',
      headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(access ? { Authorization: `Bearer ${access}` } : {}) },
    });
    let data = null;
    try { data = await response.json(); } catch { data = null; }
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
      $('#who').textContent = session.user?.email ?? '로그인 사용자';
      await loadNotes();
    } else {
      list.replaceChildren();
      resetForm();
    }
  }

  $('#login-form').addEventListener('submit', async event => {
    event.preventDefault();
    loginError.textContent = '';
    const { data, error } = await auth.signInWithPassword({
      email: $('#email').value.trim(), password: $('#password').value,
    });
    $('#password').value = '';
    if (error) {
      loginError.textContent = `로그인 실패: ${loginMessages[error.code] ?? error.message}`;
      return;
    }
    await showState(data.session);
  });

  $('#logout').addEventListener('click', async () => {
    await auth.signOut();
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

  auth.getSession().then(({ data }) => showState(data.session));
})();
