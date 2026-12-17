(() => {
  const DB_KEY = 'gymlog.v1';
  const DRAFT_KEY = 'gymlog.draft';
  const REST_KEY = 'gymlog.rest';

  const $app = document.getElementById('app');
  const $title = document.getElementById('title');
  const $nav = document.getElementById('nav');
  const $right = document.getElementById('right');

  // ---------- Utilidades ----------
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtDate = (iso) => new Date(iso).toLocaleDateString('es-CL', {
    weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
  });
  const fmtNum = (v) => Math.round(v).toLocaleString('es-CL');
  const go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };
  const setPage = (title, back, right = '') => {
    $title.textContent = title;
    $nav.innerHTML = back ? `<a class="back" href="${back}" aria-label="Volver">‹</a>` : '';
    $right.innerHTML = right;
  };

  // ---------- Almacenamiento ----------
  const load = () => {
    try { return JSON.parse(localStorage.getItem(DB_KEY)) || { routines: [], sessions: [] }; }
    catch { return { routines: [], sessions: [] }; }
  };
  const save = (db) => localStorage.setItem(DB_KEY, JSON.stringify(db));
  const getDraft = () => { try { return JSON.parse(localStorage.getItem(DRAFT_KEY)); } catch { return null; } };
  const setDraft = (d) => localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
  const clearDraft = () => localStorage.removeItem(DRAFT_KEY);

  const sessionSummary = (s) => {
    const sets = s.exercises.reduce((a, e) => a + e.sets.length, 0);
    return `${s.exercises.length} ejercicio(s) · ${sets} serie(s)`;
  };
  const fmtSets = (sets) => sets.map((x) => `${x.weight ?? '–'} kg × ${x.reps ?? '–'}`).join(' · ');
  // Últimas series registradas de un ejercicio (para saber con cuánto peso se hizo la vez anterior)
  const lastSets = (db, name) => {
    const key = name.trim().toLowerCase();
    for (let i = db.sessions.length - 1; i >= 0; i--) {
      const ex = db.sessions[i].exercises.find((e) => e.name.trim().toLowerCase() === key);
      if (ex) return ex.sets;
    }
    return null;
  };
  const focusField = (ei, si, field) =>
    $app.querySelector(`[data-ei="${ei}"][data-si="${si}"][data-field="${field}"]`)?.focus();

  // ---------- Temporizador de descanso ----------
  // Se inicia solo al completar una serie. El tiempo por defecto es 1:00 y es configurable.
  const rest = {
    seconds: Number(localStorage.getItem(REST_KEY)) || 60,
    remaining: 0,
    running: false,
    timer: null,
  };
  rest.remaining = rest.seconds;
  const restClock = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

  function restPaint() {
    const c = document.getElementById('rest-clock');
    if (c) c.textContent = restClock(rest.remaining);
    const s = document.getElementById('rest-status');
    if (s) s.textContent = rest.running ? 'Descansando' : 'Listo';
  }
  function restStart(reset) {
    if (rest.running && !reset) return;
    if (reset || rest.remaining <= 0) rest.remaining = rest.seconds;
    clearInterval(rest.timer);
    rest.running = true;
    rest.timer = setInterval(restTick, 1000);
    restPaint();
  }
  function restTick() {
    rest.remaining -= 1;
    if (rest.remaining <= 0) {
      restStop();
      navigator.vibrate?.([200, 100, 200]);
      return;
    }
    restPaint();
  }
  function restStop() {
    clearInterval(rest.timer);
    rest.running = false;
    rest.remaining = rest.seconds;
    restPaint();
  }
  function restAdjust(delta) {
    rest.seconds = Math.min(300, Math.max(15, rest.seconds + delta));
    localStorage.setItem(REST_KEY, String(rest.seconds));
    if (!rest.running) rest.remaining = rest.seconds;
    restPaint();
  }
  function restCard() {
    return `
      <section class="card rest-card">
        <div class="row">
          <div>
            <div class="muted">Descanso entre series · <span id="rest-status">${rest.running ? 'Descansando' : 'Listo'}</span></div>
            <div class="rest-clock" id="rest-clock">${restClock(rest.remaining)}</div>
          </div>
          <div class="actions">
            <button class="step" data-act="rest-dec" aria-label="Restar 15 segundos">−15s</button>
            <button class="step" data-act="rest-inc" aria-label="Sumar 15 segundos">+15s</button>
          </div>
        </div>
        <div class="actions rest-buttons">
          <button class="primary" data-act="rest-start">Iniciar</button>
          <button class="stop" data-act="rest-stop">Detener</button>
        </div>
      </section>`;
  }

  // ---------- Vistas ----------
  function renderHome(db) {
    setPage('Gym Log');
    const draft = getDraft();
    const sessions = db.sessions.slice().reverse();
    $app.innerHTML = `
      ${draft ? `
      <section class="card row draft-banner">
        <div><b>Entrenamiento en curso</b><p class="muted">${esc(draft.routineName)}</p></div>
        <a class="btn primary" href="#/entrenar/${draft.routineId}">Continuar</a>
      </section>` : ''}

      <section class="card">
        <div class="row">
          <h2>Mis rutinas</h2>
          <a class="btn" href="#/rutina/nueva">+ Nueva</a>
        </div>
        ${db.routines.length ? `
        <ul class="list">
          ${db.routines.map((r) => `
          <li>
            <div><b>${esc(r.name)}</b><p class="muted">${r.exercises.length} ejercicio(s)</p></div>
            <div class="actions">
              <a class="btn" href="#/rutina/${r.id}">Editar</a>
              <a class="btn primary" href="#/entrenar/${r.id}">Entrenar</a>
            </div>
          </li>`).join('')}
        </ul>` : '<p class="muted">Aún no tienes rutinas. Crea una con sus ejercicios.</p>'}
      </section>

      <section class="card">
        <h2>Historial</h2>
        ${sessions.length ? `
        <ul class="list">
          ${sessions.slice(0, 20).map((s) => `
          <li>
            <a class="session-link" href="#/sesion/${s.id}">
              <b>${esc(s.routineName)}</b>
              <p class="muted">${fmtDate(s.date)} · ${sessionSummary(s)}</p>
            </a>
          </li>`).join('')}
        </ul>` : '<p class="muted">Todavía no hay entrenamientos registrados.</p>'}
      </section>`;
  }

  // Editor de rutinas
  let editing = null;
  let editKey = null;
  function renderRoutine(db, id) {
    const existing = db.routines.find((r) => r.id === id);
    if (id !== 'nueva' && !existing) return go('#/');
    if (editKey !== id || !editing) {
      editKey = id;
      editing = existing
        ? JSON.parse(JSON.stringify(existing))
        : { id: uid(), name: '', exercises: [{ id: uid(), name: '' }] };
    }
    setPage(existing ? 'Editar rutina' : 'Nueva rutina', '#/');
    $app.innerHTML = `
      <section class="card">
        <label>Nombre de la rutina
          <input id="rname" value="${esc(editing.name)}" placeholder="Ej: Empuje A">
        </label>
        <h3>Ejercicios</h3>
        <ol class="ex-list">
          ${editing.exercises.map((e, i) => `
          <li>
            <input data-ex="${i}" value="${esc(e.name)}" placeholder="Nombre del ejercicio">
            <button class="icon" data-act="rm-ex" data-i="${i}" aria-label="Quitar ejercicio">✕</button>
          </li>`).join('')}
        </ol>
        <button class="ghost" data-act="add-ex">+ Agregar ejercicio</button>
      </section>
      <div class="actions">
        ${existing ? '<button class="danger" data-act="del-routine">Eliminar rutina</button>' : ''}
        <button class="primary" data-act="save-routine">Guardar rutina</button>
      </div>`;
  }

  // Entrenamiento en curso
  function renderTrain(db, routineId) {
    const routine = db.routines.find((r) => r.id === routineId);
    const draft = getDraft();

    if (draft && draft.routineId !== routineId) {
      setPage('Entrenamiento', '#/');
      $app.innerHTML = `
        <section class="card">
          <p>Ya tienes un entrenamiento en curso (<b>${esc(draft.routineName)}</b>).
          Termínalo o descártalo antes de empezar otro.</p>
          <a class="btn primary" href="#/entrenar/${draft.routineId}">Ir a ese entrenamiento</a>
        </section>`;
      return;
    }

    let d = draft;
    if (!d) {
      if (!routine) return go('#/');
      d = {
        routineId,
        routineName: routine.name,
        startedAt: new Date().toISOString(),
        exercises: routine.exercises.map((e) => ({
          name: e.name,
          sets: [{ reps: null, weight: null, done: false }],
        })),
      };
      setDraft(d);
    }

    setPage(d.routineName, '#/', '<span class="live">En curso</span>');
    $app.innerHTML = `
      <p class="muted subtitle">Iniciado ${fmtDate(d.startedAt)}</p>
      ${d.exercises.map((e, ei) => {
        const prev = lastSets(db, e.name);
        const hint = prev ? `Última vez: ${fmtSets(prev)}` : 'Primera vez con este ejercicio';
        const doneCount = e.sets.filter((s) => s.done).length;
        return `
        <section class="card">
          <div class="row">
            <h3>${esc(e.name)}</h3>
            <span class="muted progress">${doneCount} / ${e.sets.length} series</span>
          </div>
          <p class="hint">${esc(hint)}</p>
          <div class="set-head"><span>Serie</span><span>Peso (kg)</span><span>Reps</span><span>Lista</span><span></span></div>
          ${e.sets.map((s, si) => `
          <div class="set-row">
            <span class="num">${si + 1}</span>
            <input inputmode="decimal" data-ei="${ei}" data-si="${si}" data-field="weight"
                   value="${s.weight ?? ''}" placeholder="0">
            <input inputmode="numeric" data-ei="${ei}" data-si="${si}" data-field="reps"
                   value="${s.reps ?? ''}" placeholder="0">
            <button class="check${s.done ? ' done' : ''}" data-act="toggle-done" data-ei="${ei}" data-si="${si}"
                    aria-pressed="${s.done ? 'true' : 'false'}" aria-label="Marcar serie ${si + 1} como completada">✓</button>
            <button class="icon" data-act="rm-set" data-ei="${ei}" data-si="${si}" aria-label="Quitar serie">✕</button>
          </div>`).join('')}
          <button class="ghost" data-act="add-set" data-ei="${ei}">+ Serie</button>
        </section>`;
      }).join('')}
      ${restCard()}
      <div class="actions bottom-actions">
        <button class="danger" data-act="cancel-train">Descartar</button>
        <button class="primary" data-act="finish-train">Terminar entrenamiento</button>
      </div>`;
  }

  function renderSession(db, id) {
    const s = db.sessions.find((x) => x.id === id);
    if (!s) return go('#/');
    setPage(s.routineName, '#/');
    $app.innerHTML = `
      <section class="card"><p class="muted">${fmtDate(s.date)} · ${sessionSummary(s)}</p></section>
      ${s.exercises.map((e) => {
        const vol = e.sets.reduce((a, x) => a + (x.weight || 0) * (x.reps || 0), 0);
        return `
        <section class="card">
          <div class="row"><h3>${esc(e.name)}</h3><span class="muted">Volumen ${fmtNum(vol)} kg</span></div>
          <table>
            <thead><tr><th>Serie</th><th>Peso (kg)</th><th>Reps</th></tr></thead>
            <tbody>
              ${e.sets.map((x, i) => `<tr><td>${i + 1}</td><td>${x.weight ?? '–'}</td><td>${x.reps ?? '–'}</td></tr>`).join('')}
            </tbody>
          </table>
        </section>`;
      }).join('')}
      <div class="actions">
        <button class="danger" data-act="del-session" data-id="${s.id}">Eliminar entrenamiento</button>
      </div>`;
  }

  // ---------- Enrutador ----------
  function route() {
    const [page = '', id = ''] = location.hash.replace(/^#\/?/, '').split('/');
    const db = load();
    window.scrollTo(0, 0);
    if (page === 'rutina') return renderRoutine(db, id);
    if (page === 'entrenar') return renderTrain(db, id);
    if (page === 'sesion') return renderSession(db, id);
    return renderHome(db);
  }

  // ---------- Acciones (clics) ----------
  const ACT = {
    'add-ex': () => {
      editing.exercises.push({ id: uid(), name: '' });
      route();
      const inputs = $app.querySelectorAll('[data-ex]');
      inputs[inputs.length - 1]?.focus();
    },
    'rm-ex': (b) => {
      editing.exercises.splice(+b.dataset.i, 1);
      route();
    },
    'save-routine': () => {
      const name = editing.name.trim();
      const exercises = editing.exercises
        .map((x) => ({ id: x.id, name: x.name.trim() }))
        .filter((x) => x.name);
      if (!name) return alert('Ponle un nombre a la rutina.');
      if (!exercises.length) return alert('Agrega al menos un ejercicio.');
      const db = load();
      const routine = { id: editing.id, name, exercises };
      const i = db.routines.findIndex((r) => r.id === editing.id);
      if (i >= 0) db.routines[i] = routine;
      else db.routines.push(routine);
      save(db);
      editing = null;
      editKey = null;
      go('#/');
    },
    'del-routine': () => {
      if (!confirm('¿Eliminar esta rutina? Tus entrenamientos anteriores se mantienen.')) return;
      const db = load();
      db.routines = db.routines.filter((r) => r.id !== editing.id);
      save(db);
      editing = null;
      editKey = null;
      go('#/');
    },

    'add-set': (b) => {
      const d = getDraft();
      const ei = +b.dataset.ei;
      const ex = d.exercises[ei];
      const last = ex.sets[ex.sets.length - 1] || {};
      ex.sets.push({ reps: last.reps ?? null, weight: last.weight ?? null, done: false }); // copia la serie anterior
      setDraft(d);
      route();
      focusField(ei, ex.sets.length - 1, 'weight');
    },
    'rm-set': (b) => {
      const d = getDraft();
      d.exercises[+b.dataset.ei].sets.splice(+b.dataset.si, 1);
      setDraft(d);
      route();
    },
    'toggle-done': (b) => {
      const d = getDraft();
      const s = d.exercises[+b.dataset.ei].sets[+b.dataset.si];
      s.done = !s.done;
      setDraft(d);
      if (s.done) restStart(true); // completar una serie inicia el descanso
      route();
    },

    'rest-start': () => restStart(false),
    'rest-stop': () => restStop(),
    'rest-inc': () => restAdjust(15),
    'rest-dec': () => restAdjust(-15),

    'finish-train': () => {
      const d = getDraft();
      if (!d) return go('#/');
      const exercises = d.exercises
        .map((e) => ({ name: e.name, sets: e.sets.filter((x) => x.reps != null || x.weight != null) }))
        .filter((e) => e.sets.length);
      if (!exercises.length) return alert('Registra al menos una serie antes de terminar.');
      const db = load();
      const session = {
        id: uid(),
        routineId: d.routineId,
        routineName: d.routineName,
        date: new Date().toISOString(),
        exercises,
      };
      db.sessions.push(session);
      save(db);
      clearDraft();
      restStop();
      go(`#/sesion/${session.id}`);
    },
    'cancel-train': () => {
      if (!confirm('¿Descartar este entrenamiento? No se guardará.')) return;
      clearDraft();
      restStop();
      go('#/');
    },
    'del-session': (b) => {
      if (!confirm('¿Eliminar este entrenamiento del historial?')) return;
      const db = load();
      db.sessions = db.sessions.filter((x) => x.id !== b.dataset.id);
      save(db);
      go('#/');
    },
  };

  $app.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (b && ACT[b.dataset.act]) ACT[b.dataset.act](b);
  });

  $app.addEventListener('input', (e) => {
    const el = e.target;
    if (el.id === 'rname' && editing) { editing.name = el.value; return; }
    if (el.dataset.ex !== undefined && editing) { editing.exercises[+el.dataset.ex].name = el.value; return; }
    if (el.dataset.field) {
      const d = getDraft();
      if (!d) return;
      const s = d.exercises[+el.dataset.ei].sets[+el.dataset.si];
      const n = el.value.trim() === '' ? null : Number(el.value.replace(',', '.'));
      s[el.dataset.field] = Number.isFinite(n) ? n : null;
      setDraft(d);
    }
  });

  window.addEventListener('hashchange', route);
  route();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
