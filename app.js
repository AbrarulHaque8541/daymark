(() => {
  'use strict';

  const STORAGE_KEY = 'daymark.tasks.v1';
  const BACKUP_KEY = 'daymark.tasks.v1.backup';
  const THEME_KEY = 'daymark.theme';
  const PRIORITIES = ['low', 'medium', 'high'];
  const THEMES = ['auto', 'light', 'dark'];
  const RING_LENGTH = 326.726;

  const logic = window.DaymarkLogic;

  const state = {
    tasks: [],
    filter: 'all',
    query: '',
    tagFilter: null,
    theme: 'auto',
    toastTimer: null,
    toastAction: null,
    currentDay: null,
    dayTimer: null,
    expanded: new Set(),
    justCompleted: null
  };

  const $ = (selector) => document.querySelector(selector);
  const taskList = $('#task-list');
  const suggestionList = $('#suggestion-list');

  /* ---------------------------------------------------------------- icons */
  const ICON_PATHS = {
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/>',
    check: '<path d="m4 12 5 5L20 6"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'
  };

  function icon(name) {
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function makeId() {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') return globalThis.crypto.randomUUID();
    return `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 11)}`;
  }

  /* -------------------------------------------------------------- storage */
  function setStorageStatus(message, unavailable = false) {
    const status = $('#storage-status');
    if (!status) return;
    const label = status.querySelector('span');
    if (label) label.textContent = message;
    status.classList.toggle('is-warning', unavailable);
  }

  function backUpRawPayload(raw) {
    try {
      localStorage.setItem(BACKUP_KEY, raw);
      return true;
    } catch (backupError) {
      console.warn('Could not keep a backup of raw Daymark tasks:', backupError);
      return false;
    }
  }

  function clearRecoveryBackup() {
    try {
      localStorage.removeItem(BACKUP_KEY);
    } catch (error) {
      console.warn('Could not clear the Daymark recovery backup:', error);
    }
  }

  function loadTasks() {
    let saved = null;
    try {
      saved = localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      console.warn('Could not read Daymark storage:', error);
      setStorageStatus('Storage unavailable', true);
      showToast('Browser storage is unavailable. You can still use this page for now.');
      return [];
    }
    if (!saved) {
      setStorageStatus('Local storage ready');
      return [];
    }
    try {
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) throw new Error('Saved task data is not a list.');
      const validated = logic.validateStoredTasks(parsed);
      if (validated.rejectedCount > 0) {
        // Some records failed validation and are about to be dropped. Keep the
        // original payload in a recovery backup so nothing is silently lost,
        // mirroring the protection used for a completely unreadable payload.
        setStorageStatus(backUpRawPayload(saved)
          ? 'Some saved tasks were ignored; the originals were kept in a backup'
          : 'Some saved tasks were ignored', true);
      } else {
        setStorageStatus('Saved on this device');
        // The main store is healthy again, so a recovery backup left over from an
        // earlier unreadable payload is now stale and should not linger as if it
        // were current data.
        clearRecoveryBackup();
      }
      return validated.tasks;
    } catch (error) {
      console.warn('Could not load saved Daymark tasks:', error);
      setStorageStatus('Saved data could not be read', true);
      // Preserve the unreadable payload instead of silently discarding it, so a
      // future fix or manual recovery can still reach the original data.
      const backupSaved = backUpRawPayload(saved);
      showToast(backupSaved
        ? 'Saved tasks could not be read. The original data was kept in a browser backup.'
        : 'Saved tasks could not be read. Browser storage could not create a recovery backup; the original entry was left unchanged.');
      return [];
    }
  }

  function persistTasks() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.tasks));
      setStorageStatus('Saved on this device');
      // A successful full save makes any earlier recovery backup stale.
      clearRecoveryBackup();
      return true;
    } catch (error) {
      console.warn('Could not save Daymark tasks:', error);
      setStorageStatus('Storage unavailable', true);
      return false;
    }
  }

  function showSaveResult(saved, successMessage) {
    showToast(saved ? successMessage : 'Could not save to this browser. Changes may be lost when you leave.');
  }

  /* ---------------------------------------------------------------- theme */
  function systemPrefersDark() {
    try {
      return Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    } catch (error) {
      return false;
    }
  }

  function readTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem(THEME_KEY);
    } catch (error) {
      saved = null;
    }
    return THEMES.includes(saved) ? saved : 'auto';
  }

  function applyTheme() {
    const dark = state.theme === 'dark' || (state.theme === 'auto' && systemPrefersDark());
    const root = document.documentElement;
    if (root && typeof root.setAttribute === 'function') {
      if (dark) root.setAttribute('data-theme', 'dark');
      else root.removeAttribute('data-theme');
    }
    const label = $('#theme-label');
    if (label) {
      label.textContent = state.theme === 'auto' ? 'Auto' : state.theme === 'light' ? 'Light' : 'Dark';
    }
  }

  function cycleTheme() {
    const next = THEMES[(THEMES.indexOf(state.theme) + 1) % THEMES.length];
    state.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch (error) {
      console.warn('Could not remember the Daymark theme:', error);
    }
    applyTheme();
  }

  /* ------------------------------------------------------------- motion/power */
  function updateMotionState() {
    const root = document.documentElement;
    if (root && root.classList) root.classList.toggle('is-paused', Boolean(document.hidden));
  }

  /* ---------------------------------------------------------------- format */
  function readPriority(input) {
    // Guard against unexpected select values so every stored task stays valid
    // and reloadable by validateStoredTasks on the next visit.
    return PRIORITIES.includes(input.value) ? input.value : 'medium';
  }

  function formatDate(dateString) {
    if (!logic.isDateOnly(dateString)) return '';
    const [year, month, day] = dateString.split('-').map(Number);
    return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(year, month - 1, day));
  }

  function formatTime(timeString) {
    if (!logic.isTimeOnly(timeString)) return '';
    const [hour, minute] = timeString.split(':').map(Number);
    return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(2020, 0, 1, hour, minute));
  }

  function getDueText(task, today) {
    const time = formatTime(task.dueTime);
    const suffix = time ? ` · ${time}` : '';
    if (!task.dueDate) return 'No due date';
    if (task.dueDate < today) return `Overdue · ${formatDate(task.dueDate)}${suffix}`;
    if (task.dueDate === today) return `Today${suffix}`;
    return `Due ${formatDate(task.dueDate)}${suffix}`;
  }

  function getDueClass(task, today) {
    if (!task.dueDate) return '';
    if (task.dueDate < today) return 'is-overdue';
    if (task.dueDate === today) return 'is-today';
    return '';
  }

  /* ------------------------------------------------------------- rendering */
  function subtaskMarkup(subtask) {
    const label = subtask.done ? 'Mark step incomplete' : 'Mark step complete';
    return `<li class="subtask-item${subtask.done ? ' is-done' : ''}" data-subtask-id="${escapeHTML(subtask.id)}">
      <button class="subtask-check" type="button" data-action="toggle-subtask" aria-pressed="${subtask.done}" aria-label="${label}: ${escapeHTML(subtask.title)}">${icon('check')}</button>
      <span class="subtask-title">${escapeHTML(subtask.title)}</span>
      <button class="subtask-remove" type="button" data-action="remove-subtask" aria-label="Remove step: ${escapeHTML(subtask.title)}">×</button>
    </li>`;
  }

  function detailMarkup(task) {
    const notes = typeof task.notes === 'string' ? task.notes.trim() : '';
    const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
    const parts = [];
    if (notes) parts.push(`<p class="task-notes">${escapeHTML(notes)}</p>`);
    if (subtasks.length) {
      const progress = logic.subtaskProgress(subtasks);
      parts.push(`<div class="subtask-progress"><span style="width:${progress.percent}%"></span></div>`);
      parts.push(`<ul class="subtask-list">${subtasks.map(subtaskMarkup).join('')}</ul>`);
    } else {
      parts.push('<p class="detail-none">Break this down into steps to keep momentum.</p>');
    }
    parts.push(`<div class="subtask-add">
      <input type="text" maxlength="${logic.MAX_SUBTASK_TITLE}" placeholder="Add a step…" data-subtask-input aria-label="New step for ${escapeHTML(task.title)}">
      <button type="button" data-action="add-subtask">Add step</button>
    </div>`);
    return `<div class="task-detail"><div class="task-detail-inner"><div class="task-detail-body">${parts.join('')}</div></div></div>`;
  }

  function taskMarkup(task, today) {
    const expanded = state.expanded.has(task.id);
    const completionLabel = task.completed ? `Mark “${escapeHTML(task.title)}” incomplete` : `Complete “${escapeHTML(task.title)}”`;
    const tags = Array.isArray(task.tags) ? task.tags : [];
    const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
    const progress = logic.subtaskProgress(subtasks);
    const meta = [
      `<span class="due-label ${getDueClass(task, today)}">${icon('calendar')} ${escapeHTML(getDueText(task, today))}</span>`,
      `<span class="priority-pill priority-${task.priority}">${task.priority.toUpperCase()}</span>`,
      tags.map((tag) => `<span class="task-tag">#${escapeHTML(tag)}</span>`).join(''),
      subtasks.length ? `<span class="subtask-badge">${icon('list')} ${progress.done}/${progress.total}</span>` : ''
    ].join('');
    const animation = state.justCompleted === task.id ? ' just-completed' : '';
    return `<article class="task-row${task.completed ? ' is-complete' : ''}${expanded ? ' is-expanded' : ''}${animation}" data-task-id="${escapeHTML(task.id)}">
      <div class="task-row-main">
        <button class="complete-button" type="button" data-action="toggle" aria-label="${completionLabel}" aria-pressed="${task.completed}">${icon('check')}</button>
        <div class="task-main"><span class="task-title" title="${escapeHTML(task.title)}">${escapeHTML(task.title)}</span><div class="task-meta">${meta}</div></div>
        <div class="task-actions">
          <button class="icon-button chevron" type="button" data-action="expand" aria-expanded="${expanded}" aria-label="Show details for ${escapeHTML(task.title)}">${icon('chevron')}</button>
          <button class="icon-button" type="button" data-action="edit" aria-label="Edit ${escapeHTML(task.title)}">${icon('edit')}</button>
          <button class="icon-button delete-button" type="button" data-action="delete" aria-label="Delete ${escapeHTML(task.title)}">${icon('trash')}</button>
        </div>
      </div>
      ${detailMarkup(task)}
    </article>`;
  }

  function renderTagFilterSummary() {
    const tags = logic.tagCounts(state.tasks);
    if (state.tagFilter && !tags.some((entry) => entry.tag === state.tagFilter)) state.tagFilter = null;
    const target = $('#tag-filter');
    if (!target) return;
    target.innerHTML = tags.map(({ tag, count }) => {
      const active = state.tagFilter === tag;
      return `<button type="button" class="tag-chip${active ? ' is-active' : ''}" data-tag="${escapeHTML(tag)}" aria-pressed="${active}">#${escapeHTML(tag)} <em>${count}</em></button>`;
    }).join('');
  }

  function renderEmptyState(hasQuery, isEmpty) {
    const empty = $('#empty-state');
    const list = $('#task-list');
    if (!empty || !list) return;
    empty.hidden = !isEmpty;
    list.hidden = isEmpty;
    const clearButton = $('#empty-clear-search');
    if (clearButton) clearButton.hidden = !isEmpty || !hasQuery;
    if (!isEmpty) return;
    const title = $('#empty-title');
    const copy = $('#empty-copy');
    if (!title || !copy) return;
    if (hasQuery) {
      title.textContent = 'No matching tasks';
      copy.textContent = 'Try another word or clear your search to see the full list.';
    } else if (state.tagFilter) {
      title.textContent = 'Nothing with this tag';
      copy.textContent = 'Pick another tag or clear the tag filter to see everything again.';
    } else if (state.filter === 'completed') {
      title.textContent = 'Nothing completed yet';
      copy.textContent = 'Finished tasks will be collected here for an easy review.';
    } else if (state.tasks.length > 0) {
      const labels = {
        all: ['All caught up', 'Nothing on your list just now. Add a task whenever something comes to mind.'],
        today: ['Nothing due today', 'A little breathing room. Switch filters or add something new.'],
        upcoming: ['Nothing coming up', 'No future-dated tasks yet. Add a due date to plan ahead.']
      };
      const [headline, body] = labels[state.filter] || labels.all;
      title.textContent = headline;
      copy.textContent = body;
    } else {
      title.textContent = 'A clear start';
      copy.textContent = 'Add your first task above. Small steps count.';
    }
  }

  function render() {
    const today = logic.localDateString();
    state.currentDay = today;
    const filteredTasks = logic.getFilteredTasks(state.tasks, state.filter, state.query, today, state.tagFilter);
    const hasQuery = Boolean(state.query.trim());
    const summary = logic.summarize(state.tasks, today);
    const todayCount = state.tasks.filter((task) => task.dueDate === today).length;
    const upcomingCount = state.tasks.filter((task) => task.dueDate !== null && task.dueDate > today).length;
    const completedCount = state.tasks.filter((task) => task.completed).length;

    $('#open-count').textContent = String(summary.open);
    $('#due-today-count').textContent = String(summary.dueToday);
    $('#overdue-count').textContent = String(summary.overdue);
    $('#count-all').textContent = String(state.tasks.length);
    $('#count-today').textContent = String(todayCount);
    $('#count-upcoming').textContent = String(upcomingCount);
    $('#count-completed').textContent = String(completedCount);
    $('#visible-count').textContent = hasQuery
      ? `${filteredTasks.length} matching ${filteredTasks.length === 1 ? 'task' : 'tasks'}`
      : `${filteredTasks.length} ${filteredTasks.length === 1 ? 'task' : 'tasks'}`;
    $('#today-label').textContent = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date()).toUpperCase();

    const ring = $('#progress-ring');
    if (ring) {
      const offset = RING_LENGTH * (1 - summary.percent / 100);
      if (ring.style) ring.style.strokeDashoffset = String(offset);
      else if (typeof ring.setAttribute === 'function') ring.setAttribute('stroke-dashoffset', String(offset));
    }
    const percentLabel = $('#progress-percent');
    if (percentLabel) percentLabel.textContent = `${summary.percent}%`;
    const ringWrap = document.querySelector('.hero-ring');
    if (ringWrap && typeof ringWrap.setAttribute === 'function') {
      ringWrap.setAttribute('aria-label', `${summary.percent}% of tasks complete`);
    }

    document.querySelectorAll('.filter-button').forEach((button) => {
      const active = button.dataset.filter === state.filter;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });

    renderTagFilterSummary();
    taskList.innerHTML = filteredTasks.map((task) => taskMarkup(task, today)).join('');
    renderEmptyState(hasQuery, filteredTasks.length === 0);

    const suggestions = logic.getSuggestions(state.tasks, today, formatDate);
    suggestionList.innerHTML = suggestions.length
      ? suggestions.map(({ task, reason }, index) => `<div class="suggestion-item"><span class="suggestion-number">${index + 1}</span><div><p class="suggestion-task-title">${escapeHTML(task.title)}</p><p class="suggestion-reason">${escapeHTML(reason)}</p></div></div>`).join('')
      : '<div class="suggestion-empty">Your open-task suggestions will show up here when you add a task.</div>';
  }

  /* ---------------------------------------------------------------- toasts */
  function dismissToast() {
    clearTimeout(state.toastTimer);
    state.toastTimer = null;
    state.toastAction = null;
    const stack = $('#toast-stack');
    if (stack) stack.classList.remove('is-visible');
    const actionButton = $('#toast-action');
    if (actionButton) actionButton.hidden = true;
  }

  function showToast(message, action = null) {
    const toast = $('#toast');
    if (!toast) return;
    toast.textContent = message;
    const actionButton = $('#toast-action');
    if (actionButton) {
      actionButton.hidden = !action;
      actionButton.textContent = action?.label || '';
    }
    state.toastAction = action;
    const stack = $('#toast-stack');
    if (stack) stack.classList.add('is-visible');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(dismissToast, action ? 7000 : 2600);
  }

  function runToastAction() {
    const action = state.toastAction;
    if (!action) return;
    dismissToast();
    action.run();
  }

  /* ------------------------------------------------------------ day refresh */
  function scheduleNextDayRefresh() {
    clearTimeout(state.dayTimer);
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 250);
    state.dayTimer = setTimeout(() => {
      if (logic.localDateString() !== state.currentDay) render();
      scheduleNextDayRefresh();
    }, Math.max(1000, nextMidnight.getTime() - now.getTime()));
  }

  function refreshIfLocalDayChanged() {
    if (logic.localDateString() === state.currentDay) return;
    render();
    scheduleNextDayRefresh();
  }

  function clearSearch() {
    state.query = '';
    const search = $('#task-search');
    if (search) search.value = '';
    render();
    if (search) search.focus();
  }

  /* ------------------------------------------------------------- mutations */
  function parseTags(raw) {
    const parts = String(raw || '').split(',').map((part) => part.trim()).filter(Boolean);
    if (!parts.length) return [];
    return logic.normalizeTags(parts);
  }

  function touch(task) {
    task.updatedAt = new Date().toISOString();
    const saved = persistTasks();
    render();
    return saved;
  }

  function addTask(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const titleInput = $('#new-title');
    const title = titleInput.value.trim();
    const error = $('#add-error');
    if (!title) {
      error.hidden = false;
      error.textContent = 'Please enter a task title.';
      titleInput.setAttribute('aria-invalid', 'true');
      titleInput.focus();
      return;
    }
    let tags;
    try {
      tags = parseTags($('#new-tags')?.value);
    } catch (tagError) {
      error.hidden = false;
      error.textContent = tagError.message;
      $('#new-tags').setAttribute('aria-invalid', 'true');
      $('#new-tags').focus();
      return;
    }
    error.hidden = true;
    titleInput.removeAttribute('aria-invalid');
    $('#new-tags')?.removeAttribute('aria-invalid');
    const now = new Date().toISOString();
    const dueDateValue = $('#new-due-date').value;
    const dueTimeValue = $('#new-due-time')?.value;
    const hasDate = logic.isDateOnly(dueDateValue);
    state.tasks.push({
      id: makeId(),
      title,
      dueDate: hasDate ? dueDateValue : null,
      dueTime: hasDate && logic.isTimeOnly(dueTimeValue) ? dueTimeValue : null,
      priority: readPriority($('#new-priority')),
      completed: false,
      notes: '',
      subtasks: [],
      tags,
      createdAt: now,
      updatedAt: now
    });
    const saved = persistTasks();
    form.reset();
    $('#new-priority').value = 'medium';
    state.filter = 'all';
    state.query = '';
    state.tagFilter = null;
    $('#task-search').value = '';
    render();
    titleInput.focus();
    showSaveResult(saved, 'Task added to your list.');
  }

  function openEditor(task) {
    $('#edit-id').value = task.id;
    $('#edit-title').value = task.title;
    $('#edit-due-date').value = task.dueDate || '';
    if ($('#edit-due-time')) $('#edit-due-time').value = logic.isTimeOnly(task.dueTime) ? task.dueTime : '';
    $('#edit-priority').value = task.priority;
    if ($('#edit-tags')) $('#edit-tags').value = Array.isArray(task.tags) ? task.tags.join(', ') : '';
    if ($('#edit-notes')) $('#edit-notes').value = typeof task.notes === 'string' ? task.notes : '';
    $('#edit-error').hidden = true;
    const dialog = $('#edit-dialog');
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    $('#edit-title').focus();
  }

  function closeEditor() {
    const dialog = $('#edit-dialog');
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    else dialog.removeAttribute('open');
  }

  function saveEdit(event) {
    event.preventDefault();
    const titleInput = $('#edit-title');
    const title = titleInput.value.trim();
    if (!title) {
      $('#edit-error').hidden = false;
      $('#edit-error').textContent = 'Please enter a task title.';
      titleInput.setAttribute('aria-invalid', 'true');
      titleInput.focus();
      return;
    }
    let tags;
    try {
      tags = parseTags($('#edit-tags')?.value);
    } catch (tagError) {
      $('#edit-error').hidden = false;
      $('#edit-error').textContent = tagError.message;
      return;
    }
    titleInput.removeAttribute('aria-invalid');
    const task = state.tasks.find((item) => item.id === $('#edit-id').value);
    if (!task) return closeEditor();
    task.title = title;
    const dueDateValue = $('#edit-due-date').value;
    const hasDate = logic.isDateOnly(dueDateValue);
    task.dueDate = hasDate ? dueDateValue : null;
    const dueTimeValue = $('#edit-due-time')?.value;
    task.dueTime = hasDate && logic.isTimeOnly(dueTimeValue) ? dueTimeValue : null;
    task.priority = readPriority($('#edit-priority'));
    task.tags = tags;
    if ($('#edit-notes')) task.notes = $('#edit-notes').value.slice(0, logic.MAX_NOTES_CHARS);
    task.updatedAt = new Date().toISOString();
    const saved = persistTasks();
    render();
    closeEditor();
    showSaveResult(saved, 'Task updated.');
  }

  function deleteTask(task) {
    const deletedIndex = state.tasks.findIndex((item) => item.id === task.id);
    const [deletedTask] = state.tasks.splice(deletedIndex, 1);
    state.expanded.delete(task.id);
    const saved = persistTasks();
    render();
    showToast(saved ? 'Task deleted.' : 'Task deleted for this session. Saving failed.', {
      label: 'Undo',
      run: () => {
        if (state.tasks.some((item) => item.id === deletedTask.id)) {
          showToast('That task is already back on your list.');
          return;
        }
        state.tasks.splice(Math.min(deletedIndex, state.tasks.length), 0, deletedTask);
        const restored = persistTasks();
        render();
        showSaveResult(restored, 'Task restored.');
      }
    });
  }

  function addSubtask(task, title) {
    const value = String(title || '').trim();
    if (!value || value.length > logic.MAX_SUBTASK_TITLE) return false;
    if (!Array.isArray(task.subtasks)) task.subtasks = [];
    if (task.subtasks.length >= logic.MAX_SUBTASKS) return false;
    task.subtasks.push({ id: makeId(), title: value, done: false });
    return true;
  }

  function toggleExpand(row, button, task) {
    const open = !state.expanded.has(task.id);
    if (open) state.expanded.add(task.id);
    else state.expanded.delete(task.id);
    if (row && row.classList) row.classList.toggle('is-expanded', open);
    if (button && typeof button.setAttribute === 'function') button.setAttribute('aria-expanded', String(open));
  }

  function handleTaskAction(event) {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const row = button.closest('[data-task-id]');
    const task = state.tasks.find((item) => item.id === row?.dataset.taskId);
    if (!task) return;
    const action = button.dataset.action;

    if (action === 'toggle') {
      task.completed = !task.completed;
      state.justCompleted = task.completed ? task.id : null;
      const saved = touch(task);
      state.justCompleted = null;
      showSaveResult(saved, task.completed ? 'Task completed.' : 'Task reopened.');
    } else if (action === 'edit') {
      openEditor(task);
    } else if (action === 'delete') {
      deleteTask(task);
    } else if (action === 'expand') {
      toggleExpand(row, button, task);
    } else if (action === 'toggle-subtask') {
      const item = button.closest('[data-subtask-id]');
      const subtask = (task.subtasks || []).find((entry) => entry.id === item?.dataset.subtaskId);
      if (!subtask) return;
      subtask.done = !subtask.done;
      const saved = touch(task);
      showSaveResult(saved, subtask.done ? 'Step completed.' : 'Step reopened.');
    } else if (action === 'remove-subtask') {
      const item = button.closest('[data-subtask-id]');
      const subtaskId = item?.dataset.subtaskId;
      if (!Array.isArray(task.subtasks)) return;
      task.subtasks = task.subtasks.filter((entry) => entry.id !== subtaskId);
      const saved = touch(task);
      showSaveResult(saved, 'Step removed.');
    } else if (action === 'add-subtask') {
      const input = row && row.querySelector('[data-subtask-input]');
      if (!input) return;
      if (!addSubtask(task, input.value)) {
        if (input.value.trim()) showToast('Steps need a short title and there is a limit of 20.');
        return;
      }
      const saved = touch(task);
      showSaveResult(saved, 'Step added.');
    }
  }

  function handleTaskKeydown(event) {
    const input = event.target && event.target.closest ? event.target.closest('[data-subtask-input]') : null;
    if (!input || event.key !== 'Enter') return;
    event.preventDefault();
    const row = input.closest('[data-task-id]');
    const task = state.tasks.find((item) => item.id === row?.dataset.taskId);
    if (!task) return;
    if (!addSubtask(task, input.value)) return;
    const saved = touch(task);
    showSaveResult(saved, 'Step added.');
  }

  /* ------------------------------------------------------------- shortcuts */
  function isTypingTarget(target) {
    if (!target) return false;
    if (target.isContentEditable) return true;
    const tag = String(target.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select';
  }

  function handleShortcut(event) {
    if (event.key === 'Escape') {
      const dialog = $('#edit-dialog');
      if (dialog && dialog.open) {
        closeEditor();
        return;
      }
      if (state.query) clearSearch();
      return;
    }
    if (isTypingTarget(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'n' || event.key === 'N') {
      event.preventDefault();
      $('#new-title').focus();
    } else if (event.key === '/') {
      event.preventDefault();
      $('#task-search').focus();
    }
  }

  /* ---------------------------------------------------------------- set up */
  function setUp() {
    state.theme = readTheme();
    applyTheme();
    updateMotionState();
    state.tasks = loadTasks();
    render();

    $('#add-form').addEventListener('submit', addTask);
    $('#new-title').addEventListener('input', () => {
      $('#add-error').hidden = true;
      $('#new-title').removeAttribute('aria-invalid');
    });
    $('#new-tags')?.addEventListener('input', () => {
      $('#add-error').hidden = true;
      $('#new-tags').removeAttribute('aria-invalid');
    });
    $('#theme-toggle')?.addEventListener('click', cycleTheme);
    $('#task-search').addEventListener('input', (event) => {
      state.query = event.currentTarget.value;
      render();
    });
    $('#clear-search').addEventListener('click', clearSearch);
    $('#empty-clear-search').addEventListener('click', clearSearch);
    document.querySelectorAll('.filter-button').forEach((button) => button.addEventListener('click', () => {
      state.filter = button.dataset.filter;
      render();
    }));
    $('#tag-filter')?.addEventListener('click', (event) => {
      const chip = event.target.closest('.tag-chip');
      if (!chip) return;
      state.tagFilter = state.tagFilter === chip.dataset.tag ? null : chip.dataset.tag;
      render();
    });
    taskList.addEventListener('click', handleTaskAction);
    taskList.addEventListener('keydown', handleTaskKeydown);
    $('#edit-form').addEventListener('submit', saveEdit);
    $('#edit-title').addEventListener('input', () => {
      $('#edit-error').hidden = true;
      $('#edit-title').removeAttribute('aria-invalid');
    });
    document.querySelector('.close-dialog').addEventListener('click', closeEditor);
    document.querySelector('.cancel-edit').addEventListener('click', closeEditor);
    $('#toast-action').addEventListener('click', runToastAction);
    $('#edit-dialog').addEventListener('click', (event) => {
      if (event.target === $('#edit-dialog')) closeEditor();
    });
    const media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    if (media && typeof media.addEventListener === 'function') {
      media.addEventListener('change', () => {
        if (state.theme === 'auto') applyTheme();
      });
    }
    window.addEventListener('storage', (event) => {
      if (event.key === STORAGE_KEY || event.key === null) {
        state.tasks = loadTasks();
        render();
      }
    });
    window.addEventListener('focus', refreshIfLocalDayChanged);
    document.addEventListener('visibilitychange', () => {
      updateMotionState();
      if (!document.hidden) refreshIfLocalDayChanged();
    });
    document.addEventListener('keydown', handleShortcut);
    scheduleNextDayRefresh();
  }

  setUp();
})();
