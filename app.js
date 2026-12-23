/* All calendar data stays in this browser. No requests to external services. */
(function () {
  'use strict';
  const { STAMPS, dateKey, validDate, parseTimeInput, timeRangeError, validateEvent, createStampEvent, parseBackup, monthDays, sortEvents } = CalendarCore;
  const { nameForDate: holidayFor, hasYear: hasHolidayYear, firstYear, lastYear, checkedAt } = CalendarHolidays;
  const $ = id => document.getElementById(id);
  const STORE = 'petatto-calendar-v1';
  const now = new Date();
  const today = dateKey(now);
  let selectedDate = today;
  let month = new Date(now.getFullYear(), now.getMonth(), 1);
  let events = [];
  let editingId = null;
  let stampId = 'work';
  let lockedStorage = false;
  let toastTimer;
  const dialog = $('event-dialog');
  const weekdays = ['日曜日', '月曜日', '火曜日', '水曜日', '木曜日', '金曜日', '土曜日'];
  const months = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
  const stampFor = id => STAMPS.find(s => s.id === id) || STAMPS[0];
  const titleFor = event => event.title || stampFor(event.stamp).label;
  const newEventId = () => globalThis.crypto?.randomUUID ? crypto.randomUUID() : `event-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const fromKey = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
  const timeLabel = event => event.time ? event.time + (event.endTime ? ` 〜 ${event.endTime}` : '') : '時間指定なし';
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function colors(node, stamp) {
    node.style.setProperty('--stamp-color', stamp.color);
    node.style.setProperty('--stamp-ink', stamp.ink);
  }
  function notify(message) {
    clearTimeout(toastTimer);
    $('toast').textContent = message;
    $('toast').classList.add('visible');
    toastTimer = setTimeout(() => $('toast').classList.remove('visible'), 4500);
  }
  function storageWarning(message) {
    $('storage-warning').hidden = false;
    $('storage-warning').textContent = message;
    $('save-status').textContent = '保存状態を確認してください';
  }
  try {
    const stored = localStorage.getItem(STORE);
    if (stored) events = parseBackup(stored);
  } catch (error) {
    lockedStorage = true;
    storageWarning('保存データを開けませんでした。既存データを保護するため変更を停止しています。「バックアップ」でデータを取り出し、別のブラウザーで読み込めます。');
  }
  function persist(next) {
    if (lockedStorage) { notify('保存データを読み込めないため変更できません。先にバックアップしてください。'); return false; }
    if (next.length > 20000) { notify('保存できる予定は最大20,000件です。'); return false; }
    try {
      localStorage.setItem(STORE, JSON.stringify({ version: 1, events: next }));
      events = next;
      $('storage-warning').hidden = true;
      $('save-status').replaceChildren(el('i'), document.createTextNode(' この端末に自動保存'));
      return true;
    } catch (error) {
      storageWarning('端末への保存に失敗しました。空き容量やブラウザーの保存設定をご確認ください。今回の変更は保存されていません。');
      return false;
    }
  }
  function buildPalettes() {
    for (const stamp of STAMPS) {
      const button = el('button', 'palette-stamp');
      button.type = 'button';
      button.draggable = true;
      button.title = `${stamp.label}の予定を追加`;
      button.setAttribute('aria-label', button.title);
      colors(button, stamp);
      button.append(el('span', 'stamp-icon', stamp.emoji), el('span', '', stamp.label));
      button.addEventListener('click', () => addStamp(selectedDate, stamp.id));
      button.addEventListener('dragstart', event => {
        event.dataTransfer.setData('application/x-petatto-stamp', stamp.id);
        event.dataTransfer.effectAllowed = 'copy';
      });
      $('stamp-palette').append(button);
      const choice = el('button', 'stamp-choice', stamp.emoji);
      choice.type = 'button';
      choice.title = stamp.label;
      choice.dataset.stamp = stamp.id;
      choice.setAttribute('aria-label', stamp.label);
      colors(choice, stamp);
      choice.addEventListener('click', () => { stampId = stamp.id; renderStampSelection(); renderPreview(); });
      $('form-stamps').append(choice);
    }
  }
  function placeStampCollection() {
    if (!window.matchMedia) return;
    const phone = window.matchMedia('(max-width: 620px)');
    const collection = $('stamp-collection');
    const move = () => {
      const target = phone.matches ? $('calendar-stamp-dock') : $('desktop-stamp-slot');
      target.append(collection);
    };
    move();
    phone.addEventListener('change', move);
  }
  function renderCalendar() {
    const year = month.getFullYear();
    const monthNum = month.getMonth();
    const prefix = dateKey(month).slice(0, 7);
    const search = $('search').value.trim().toLocaleLowerCase('ja');
    const monthEvents = events.filter(e => e.date.startsWith(prefix));
    const matching = events.filter(e => !search || [e.title, e.place, e.notes, stampFor(e.stamp).label, e.time].some(v => v.toLocaleLowerCase('ja').includes(search)));
    const byDay = new Map();
    for (const event of sortEvents(matching)) {
      if (!byDay.has(event.date)) byDay.set(event.date, []);
      byDay.get(event.date).push(event);
    }
    $('month-label').textContent = `${year}年 ${monthNum + 1}月`;
    const stampDate = fromKey(selectedDate);
    $('stamp-target').textContent = `${stampDate.getMonth() + 1}月${stampDate.getDate()}日に追加`;
    $('month-english').textContent = months[monthNum];
    $('month-count').textContent = search ? `${monthEvents.filter(e => matching.includes(e)).length}件の予定が見つかりました` : `今月の予定 ${monthEvents.length}件`;
    $('holiday-status').hidden = hasHolidayYear(year);
    $('holiday-status').textContent = hasHolidayYear(year) ? '' : `${year}年の祝日データは未収録です（収録：${firstYear}〜${lastYear}年）。`;
    $('prev-month').disabled = year === 1900 && monthNum === 0;
    $('next-month').disabled = year === 2100 && monthNum === 11;
    $('calendar-grid').replaceChildren();
    for (const date of monthDays(year, monthNum)) {
      const key = dateKey(date);
      const activeMonth = date.getMonth() === monthNum;
      const isValid = validDate(key);
      const dayEvents = byDay.get(key) || [];
      const holiday = holidayFor(key);
      const cell = el('div', 'day-cell');
      cell.dataset.date = key;
      cell.classList.toggle('is-outside', !activeMonth);
      cell.classList.toggle('is-selected', selectedDate === key);
      cell.classList.toggle('is-today', today === key);
      cell.classList.toggle('is-sunday', date.getDay() === 0);
      cell.classList.toggle('is-saturday', date.getDay() === 6);
      cell.classList.toggle('is-holiday', Boolean(holiday));
      const heading = el('div', 'day-heading');
      const day = el('button', 'day-number', date.getDate());
      day.type = 'button';
      day.disabled = !isValid;
      day.setAttribute('aria-label', `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${weekdays[date.getDay()]}${holiday ? `・${holiday}` : ''}、予定${dayEvents.length}件`);
      if (today === key) day.setAttribute('aria-current', 'date');
      day.setAttribute('aria-pressed', String(selectedDate === key));
      heading.append(day);
      if (isValid) {
        const add = el('button', 'day-add', '+');
        add.type = 'button';
        add.setAttribute('aria-label', `${date.getMonth() + 1}月${date.getDate()}日に予定を追加`);
        add.addEventListener('click', event => { event.stopPropagation(); openEditor(null, key); });
        heading.append(add);
      }
      cell.append(heading);
      if (holiday) {
        const label = el('div', 'holiday-name', holiday);
        label.title = holiday;
        cell.append(label);
      }
      dayEvents.slice(0, 2).forEach(event => {
        const stamp = stampFor(event.stamp);
        const button = el('button', 'calendar-event');
        button.type = 'button';
        colors(button, stamp);
        button.title = `${stamp.emoji} ${timeLabel(event)} ${titleFor(event)}`;
        button.setAttribute('aria-label', `${date.getMonth() + 1}月${date.getDate()}日 ${button.title}、詳細を開く`);
        const text = el('span', 'event-text');
        text.append(el('time', '', event.time || '時間なし'), el('strong', '', titleFor(event)));
        button.append(el('span', '', stamp.emoji), text);
        button.addEventListener('click', click => { click.stopPropagation(); openEditor(event); });
        cell.append(button);
      });
      if (dayEvents.length > 2) {
        const remaining = dayEvents.length - 2;
        const more = el('button', 'more-events', `+${remaining}`);
        more.type = 'button';
        more.setAttribute('aria-label', `${date.getMonth() + 1}月${date.getDate()}日のほか${remaining}件を表示`);
        more.addEventListener('click', click => {
          click.stopPropagation();
          selectDay(key);
          $('selected-date').focus();
        });
        cell.append(more);
      }
      cell.addEventListener('click', () => { if (isValid) selectDay(key); });
      cell.addEventListener('dragover', event => {
        if (isValid && event.dataTransfer.types.includes('application/x-petatto-stamp')) {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
          cell.classList.add('drop-target');
        }
      });
      cell.addEventListener('dragleave', event => { if (!cell.contains(event.relatedTarget)) cell.classList.remove('drop-target'); });
      cell.addEventListener('drop', event => {
        event.preventDefault();
        event.stopPropagation();
        cell.classList.remove('drop-target');
        const id = event.dataTransfer.getData('application/x-petatto-stamp');
        if (isValid && STAMPS.some(s => s.id === id)) addStamp(key, id);
      });
      $('calendar-grid').append(cell);
    }
  }
  function selectDay(key) {
    selectedDate = key;
    const date = fromKey(key);
    month = new Date(date.getFullYear(), date.getMonth(), 1);
    render();
  }
  function addStamp(date, stamp) {
    try {
      const entry = createStampEvent(stamp, date, newEventId());
      if (!persist(events.concat(entry))) return;
      $('search').value = '';
      selectDay(date);
      notify('スタンプを保存しました。押すと詳細を設定できます');
    } catch (error) { notify(error.message); }
  }
  function renderDay() {
    const date = fromKey(selectedDate);
    const list = sortEvents(events.filter(e => e.date === selectedDate));
    $('selected-date').textContent = `${date.getMonth() + 1}月${date.getDate()}日`;
    $('selected-weekday').textContent = `${date.getFullYear()}年 ${weekdays[date.getDay()]}${selectedDate === today ? ' ・ 今日' : ''}`;
    const holiday = holidayFor(selectedDate);
    $('selected-holiday').hidden = !holiday;
    $('selected-holiday').textContent = holiday ? `🎌 ${holiday}` : '';
    $('day-count').textContent = `${list.length}件の予定`;
    const container = $('day-events');
    container.replaceChildren();
    if (!list.length) {
      const empty = el('div', 'empty-day');
      const art = el('div', 'empty-illustration');
      art.setAttribute('aria-hidden', 'true');
      art.append(el('span', 'empty-paper', '🌷'), el('span', 'empty-spark', '✧'));
      const text = el('div');
      text.append(el('strong', '', 'まだ、まっさらな一日。'));
      const message = el('p');
      message.append(document.createTextNode('スタンプを選んで、'), el('br'), document.createTextNode('はじめの予定を置いてみよう。'));
      text.append(message);
      empty.append(art, text);
      container.append(empty);
    }
    list.forEach(event => {
      const stamp = stampFor(event.stamp);
      const button = el('button', 'agenda-event');
      button.type = 'button';
      button.title = '予定の詳細・編集';
      colors(button, stamp);
      const content = el('span', 'agenda-content');
      content.append(el('time', '', timeLabel(event)), el('strong', '', titleFor(event)));
      if (event.place) content.append(el('p', 'agenda-place', `⌖ ${event.place}`));
      if (event.notes) content.append(el('p', 'agenda-notes', event.notes));
      button.append(el('span', 'agenda-emoji', stamp.emoji), content, el('span', 'agenda-edit', '↗'));
      button.addEventListener('click', () => openEditor(event));
      container.append(button);
    });
  }
  function render() { renderCalendar(); renderDay(); }
  function renderStampSelection() {
    for (const choice of $('form-stamps').children) {
      const active = choice.dataset.stamp === stampId;
      choice.classList.toggle('active', active);
      choice.setAttribute('aria-pressed', String(active));
    }
    $('chosen-stamp-label').textContent = `${stampFor(stampId).emoji} ${stampFor(stampId).label}`;
  }
  const timeFields = { time: $('event-time'), endTime: $('event-end') };
  function readTimes() {
    return { time: parseTimeInput(timeFields.time.value), endTime: parseTimeInput(timeFields.endTime.value) };
  }
  function showTimeError(error) {
    for (const field of Object.values(timeFields)) field.removeAttribute('aria-invalid');
    if (error) timeFields[error.field].setAttribute('aria-invalid', 'true');
    $('time-hint').hidden = Boolean(error);
    $('time-error').textContent = error ? error.message : '';
  }
  for (const field of Object.values(timeFields)) {
    field.addEventListener('focus', () => field.select());
    field.addEventListener('input', () => {
      showTimeError(null);
      renderPreview();
    });
    field.addEventListener('blur', () => {
      const formatted = parseTimeInput(field.value);
      if (formatted !== null) field.value = formatted;
      const { time, endTime } = readTimes();
      showTimeError(timeRangeError(time, endTime));
    });
    field.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      if (field === timeFields.time) timeFields.endTime.focus();
      else field.blur();
    });
  }
  function renderPreview() {
    const stamp = stampFor(stampId);
    const preview = $('event-preview');
    colors(preview, stamp);
    const details = el('div');
    const date = validDate($('event-date').value) ? fromKey($('event-date').value) : null;
    const times = readTimes();
    const label = timeRangeError(times.time, times.endTime) ? '時間を確認してください' : timeLabel(times);
    details.append(el('small', '', `${date ? `${date.getMonth() + 1}月${date.getDate()}日` : '日付未選択'} ・ ${label}`));
    details.append(el('strong', '', $('event-title').value.trim() || stamp.label));
    preview.replaceChildren(el('span', '', stamp.emoji), details);
  }
  function openEditor(event, date = selectedDate, stamp = 'work') {
    if (lockedStorage) { notify('保存データを保護するため変更を停止しています。バックアップで取り出してください。'); return; }
    editingId = event ? event.id : null;
    stampId = event ? event.stamp : stamp;
    $('event-form').reset();
    showTimeError(null);
    $('form-error').textContent = '';
    $('dialog-title').textContent = event ? '予定の詳細・編集' : '予定を追加';
    $('delete-event').hidden = !event;
    $('event-title').value = event ? event.title : '';
    $('event-date').value = event ? event.date : date;
    $('event-time').value = event ? event.time : '';
    $('event-end').value = event ? event.endTime : '';
    $('event-place').value = event ? event.place : '';
    $('event-notes').value = event ? event.notes : '';
    renderStampSelection();
    renderPreview();
    dialog.showModal();
    $('event-title').focus();
  }
  $('event-form').addEventListener('submit', event => {
    event.preventDefault();
    const { time, endTime } = readTimes();
    const error = timeRangeError(time, endTime);
    if (error) {
      showTimeError(error);
      timeFields[error.field].focus();
      return;
    }
    try {
      const entry = validateEvent({
        id: editingId || newEventId(),
        stamp: stampId, title: $('event-title').value, date: $('event-date').value,
        time, endTime, place: $('event-place').value.trim(), notes: $('event-notes').value.trim()
      });
      const next = events.filter(e => e.id !== entry.id).concat(entry);
      if (!persist(next)) { $('form-error').textContent = '保存できませんでした。端末の保存設定や空き容量をご確認ください。'; return; }
      dialog.close();
      $('search').value = '';
      selectDay(entry.date);
      notify(editingId ? '予定を更新しました' : '予定をぺたっと、追加しました');
    } catch (error) { $('form-error').textContent = error.message; }
  });
  document.querySelectorAll('.close-dialog').forEach(button => button.addEventListener('click', () => dialog.close()));
  ['event-title', 'event-date'].forEach(id => $(id).addEventListener('input', renderPreview));
  $('add-event').addEventListener('click', () => openEditor(null));
  $('add-day-event').addEventListener('click', () => openEditor(null));
  function moveMonth(offset) {
    const candidate = new Date(month.getFullYear(), month.getMonth() + offset, 1);
    if (candidate.getFullYear() < 1900 || candidate.getFullYear() > 2100) return false;
    month = candidate;
    selectedDate = dateKey(month);
    $('search').value = '';
    render();
    return true;
  }
  function setupMonthSwipe() {
    const grid = $('calendar-grid');
    const surface = grid.closest('.calendar-scroll');
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let gesture = null;
    let suppressClick = false;
    let animation;
    function finishSwipe(offset = 0) {
      const shift = grid.style.transform;
      grid.style.transform = '';
      gesture = null;
      const changed = offset && moveMonth(offset);
      if (reduceMotion.matches || !grid.animate || (!shift && !changed)) return;
      animation = grid.animate([
        { transform: changed ? `translateX(${offset * 44}px)` : shift, opacity: changed ? .6 : 1 },
        { transform: 'translateX(0)', opacity: 1 }
      ], { duration: 170, easing: 'ease-out' });
    }
    // Keep vertical scrolling and pinch zoom native. Never start a swipe in the stamp tray.
    window.addEventListener('pointerdown', event => {
      if (gesture) finishSwipe();
      if (!event.isPrimary || event.button !== 0 || !surface.contains(event.target)) return;
      animation?.cancel();
      suppressClick = false;
      gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, horizontal: false };
    }, true);
    window.addEventListener('pointermove', event => {
      if (event.pointerId !== gesture?.id) return;
      if (!event.buttons) return finishSwipe();
      const dx = event.clientX - gesture.x;
      const dy = event.clientY - gesture.y;
      if (!gesture.horizontal) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return;
        if (Math.abs(dx) <= Math.abs(dy)) return finishSwipe();
        gesture.horizontal = true;
        suppressClick = true;
        surface.setPointerCapture(event.pointerId);
      }
      if (!reduceMotion.matches) grid.style.transform = `translateX(${Math.max(-48, Math.min(48, dx * .4))}px)`;
    });
    window.addEventListener('pointerup', event => {
      if (event.pointerId !== gesture?.id) return;
      const dx = event.clientX - gesture.x;
      const dy = event.clientY - gesture.y;
      const threshold = Math.max(42, Math.min(76, surface.clientWidth * .14));
      const swipe = Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(dy) * 1.4;
      if (swipe) suppressClick = true;
      finishSwipe(swipe ? -Math.sign(dx) : 0);
    });
    window.addEventListener('pointercancel', event => {
      if (event.pointerId === gesture?.id) finishSwipe();
    });
    window.addEventListener('blur', () => { if (gesture) finishSwipe(); });
    surface.addEventListener('click', event => {
      if (!suppressClick || event.detail === 0) return;
      event.preventDefault();
      event.stopPropagation();
    }, true);
  }
  setupMonthSwipe();
  $('prev-month').addEventListener('click', () => moveMonth(-1));
  $('next-month').addEventListener('click', () => moveMonth(1));
  const goToday = () => { $('search').value = ''; selectDay(dateKey(new Date())); };
  $('today-btn').addEventListener('click', goToday);
  $('calendar-home').addEventListener('click', goToday);
  $('search').addEventListener('input', renderCalendar);
  $('delete-event').addEventListener('click', () => {
    const event = events.find(e => e.id === editingId);
    if (!event) return;
    $('delete-description').textContent = `${titleFor(event)}（${event.date}）を削除します。この操作は元に戻せません。`;
    $('delete-dialog').showModal();
    $('cancel-delete').focus();
  });
  $('cancel-delete').addEventListener('click', () => $('delete-dialog').close());
  $('confirm-delete').addEventListener('click', () => {
    if (persist(events.filter(e => e.id !== editingId))) {
      $('delete-dialog').close();
      dialog.close();
      render();
      notify('予定を削除しました');
    }
  });
  function exportBackup() {
    let content;
    try { content = lockedStorage ? localStorage.getItem(STORE) : JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), events }, null, 2); }
    catch (error) { notify('保存データにアクセスできません。ブラウザーの保存設定をご確認ください。'); return; }
    if (!content) { notify('バックアップできる保存データがありません。'); return; }
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json;charset=utf-8' }));
    const link = el('a');
    link.href = url;
    link.download = `petatto-backup-${dateKey(new Date())}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    notify('バックアップを書き出しました');
  }
  const openImport = () => { if (lockedStorage) { notify('既存データを保護するため、別のブラウザーで読み込んでください。'); return; } $('import-file').click(); };
  $('export-btn').addEventListener('click', exportBackup);
  $('import-btn').addEventListener('click', openImport);
  $('import-file').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error('20MB以下のバックアップファイルを選んでください。');
      const imported = parseBackup(await file.text());
      const existing = new Set(events.map(e => e.id));
      const additions = imported.filter(e => !existing.has(e.id));
      if (persist(events.concat(additions))) { render(); notify(`${additions.length}件の予定を読み込みました。重複するIDの予定は追加しません。`); }
    } catch (error) { notify(error instanceof SyntaxError ? 'JSONファイルを読み込めませんでした。バックアップファイルをご確認ください。' : error.message); }
    finally { event.target.value = ''; }
  });
  // Keep backup actions available on small screens as well.
  const mobileBackup = el('div', 'mobile-backup');
  mobileBackup.hidden = true;
  const mobileExport = el('button', '', '↓ バックアップ');
  const mobileImport = el('button', '', '↑ 読み込む');
  mobileExport.addEventListener('click', exportBackup);
  mobileImport.addEventListener('click', openImport);
  mobileBackup.append(mobileExport, mobileImport);
  document.querySelector('main').append(mobileBackup);
  window.addEventListener('storage', event => {
    if (event.key !== STORE && event.key !== null) return;
    try {
      const stored = localStorage.getItem(STORE);
      events = stored ? parseBackup(stored) : [];
      lockedStorage = false;
      render();
      if (dialog.open) { dialog.close(); notify('別のタブで予定が変更されました。最新の予定を開き直してください。'); }
    } catch (error) { lockedStorage = true; storageWarning('別のタブで保存データが変更されましたが、読み込めませんでした。バックアップを確認してください。'); }
  });
  buildPalettes();
  placeStampCollection();
  $('holiday-coverage').textContent = `${firstYear}〜${lastYear}年収録 ・ ${checkedAt}確認`;
  render();
})();
