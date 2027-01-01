const statusBadge = document.getElementById('status-badge');
const versionBadge = document.getElementById('version-badge');
const envInfo = document.getElementById('env-info');
const form = document.getElementById('task-form');
const input = document.getElementById('task-input');
const list = document.getElementById('task-list');
const emptyState = document.getElementById('empty-state');
const errorMsg = document.getElementById('error-msg');

function showError(message) {
  errorMsg.textContent = message;
  errorMsg.classList.remove('hidden');
}

function clearError() {
  errorMsg.textContent = '';
  errorMsg.classList.add('hidden');
}

async function fetchStatus() {
  try {
    const [readyRes, infoRes] = await Promise.all([fetch('/readyz'), fetch('/api/info')]);
    if (readyRes.ok) {
      statusBadge.textContent = 'ready (db ok)';
      statusBadge.className = 'badge badge-ok';
    } else {
      statusBadge.textContent = 'degraded (db down)';
      statusBadge.className = 'badge badge-err';
    }
    if (infoRes.ok) {
      const info = await infoRes.json();
      versionBadge.textContent = `v${info.version}`;
      envInfo.textContent = `env: ${info.environment} | sha: ${info.gitSha}`;
    }
  } catch {
    statusBadge.textContent = 'offline';
    statusBadge.className = 'badge badge-err';
  }
}

function renderTasks(tasks) {
  list.replaceChildren();
  emptyState.classList.toggle('hidden', tasks.length > 0);

  for (const task of tasks) {
    const li = document.createElement('li');
    li.className = 'task-item';

    const label = document.createElement('label');
    label.className = 'task-label';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = task.done;
    checkbox.addEventListener('change', () => toggleTask(task.id, checkbox.checked));

    const span = document.createElement('span');
    span.textContent = task.title;
    if (task.done) span.className = 'task-done';

    label.append(checkbox, span);

    const delBtn = document.createElement('button');
    delBtn.className = 'delete-btn';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', () => deleteTask(task.id));

    li.append(label, delBtn);
    list.append(li);
  }
}

async function loadTasks() {
  const res = await fetch('/api/tasks');
  if (!res.ok) throw new Error('Failed to load tasks');
  const data = await res.json();
  renderTasks(data.tasks);
}

async function toggleTask(id, done) {
  clearError();
  const res = await fetch(`/api/tasks/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ done }),
  });
  if (!res.ok) {
    showError('Could not update task.');
    return;
  }
  await loadTasks();
}

async function deleteTask(id) {
  clearError();
  const res = await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
  if (!res.ok) {
    showError('Could not delete task.');
    return;
  }
  await loadTasks();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearError();
  const title = input.value.trim();
  if (!title) return;

  const res = await fetch('/api/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    showError(body.error || 'Could not create task.');
    return;
  }
  input.value = '';
  await loadTasks();
});

async function init() {
  await fetchStatus();
  try {
    await loadTasks();
  } catch {
    showError('API/database unavailable — check /readyz.');
  }
}

init();
