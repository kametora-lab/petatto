(function (root) {
  'use strict';
  const STAMPS = [
    { id: 'work', emoji: '💼', label: 'バイト・仕事', color: '#eef0fb', ink: '#65699b' },
    { id: 'study', emoji: '📚', label: '勉強・学校', color: '#edf3fb', ink: '#577a9e' },
    { id: 'meal', emoji: '🍴', label: 'ごはん', color: '#fcf0e2', ink: '#a9793f' },
    { id: 'cafe', emoji: '☕', label: 'カフェ', color: '#f3eae4', ink: '#94725f' },
    { id: 'shopping', emoji: '🛍️', label: 'お買いもの', color: '#f8eaf0', ink: '#ad728c' },
    { id: 'friends', emoji: '🌷', label: 'おでかけ', color: '#f9e9e7', ink: '#b77570' },
    { id: 'health', emoji: '💊', label: '病院・健康', color: '#e7f3ed', ink: '#5d8e75' },
    { id: 'beauty', emoji: '✂️', label: '美容・ケア', color: '#f2eafb', ink: '#9172ae' },
    { id: 'exercise', emoji: '👟', label: '運動', color: '#edf4df', ink: '#7b9056' },
    { id: 'travel', emoji: '🚃', label: '旅行・移動', color: '#e6f2f4', ink: '#5c8f99' },
    { id: 'birthday', emoji: '🎂', label: 'お祝い', color: '#fcf0d8', ink: '#a78a45' },
    { id: 'rest', emoji: '🏠', label: 'おうち・休み', color: '#ecefe6', ink: '#7e8d68' },
    { id: 'movie', emoji: '🎬', label: '映画・趣味', color: '#eaeef1', ink: '#73838f' },
    { id: 'pet', emoji: '🐾', label: 'ペット', color: '#f4ece0', ink: '#9e835b' },
    { id: 'important', emoji: '⭐', label: '大切な予定', color: '#fcf4dc', ink: '#a18b41' },
    { id: 'other', emoji: '📝', label: 'その他', color: '#f0efec', ink: '#8b887e' }
  ];
  const pad = n => String(n).padStart(2, '0');
  const dateKey = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [y, m, d] = value.split('-').map(Number);
    return y >= 1900 && y <= 2100 && dateKey(new Date(y, m - 1, d)) === value;
  }
  const validTime = value => typeof value === 'string' && (value === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(value));
  // Only the editor accepts shortcuts. Saved schedules always use HH:mm or ''.
  function parseTimeInput(value) {
    const input = value.normalize('NFKC').trim();
    if (!input) return '';
    const match = /^(\d{1,2})(?::?(\d{2}))?$/.exec(input);
    if (!match) return null;
    const time = `${match[1].padStart(2, '0')}:${match[2] || '00'}`;
    return validTime(time) ? time : null;
  }
  function timeRangeError(time, endTime) {
    if (!validTime(time)) return { field: 'time', message: '開始時間を確認してください（例 930）' };
    if (!validTime(endTime)) return { field: 'endTime', message: '終了時間を確認してください（例 1430）' };
    if (endTime && !time) return { field: 'time', message: '開始時間も入力してください。' };
    if (endTime && endTime <= time) return { field: 'endTime', message: '終了は開始より後にしてください。' };
    return null;
  }
  function validateEvent(event) {
    if (!event || typeof event !== 'object' || Array.isArray(event)) throw new Error('予定の形式が正しくありません。');
    if (typeof event.id !== 'string' || !event.id || event.id.length > 100) throw new Error('予定のIDが正しくありません。');
    if (!STAMPS.some(s => s.id === event.stamp)) throw new Error('スタンプの種類が正しくありません。');
    if (typeof event.title !== 'string' || event.title.length > 120) throw new Error('予定の名前は120文字以内で入力してください（空欄でも保存できます）。');
    if (!validDate(event.date)) throw new Error('日付は1900年から2100年までの有効な日付を選んでください。');
    const timeError = timeRangeError(event.time, event.endTime);
    if (timeError) throw new Error(timeError.message);
    if (typeof event.place !== 'string' || event.place.length > 200 || typeof event.notes !== 'string' || event.notes.length > 4000) throw new Error('場所またはメモの形式が正しくありません。');
    return { id: event.id, stamp: event.stamp, title: event.title.trim(), date: event.date, time: event.time, endTime: event.endTime, place: event.place, notes: event.notes };
  }
  function parseBackup(text) {
    const data = JSON.parse(text);
    if (!data || data.version !== 1 || !Array.isArray(data.events) || data.events.length > 20000) throw new Error('ぺたっとのバックアップファイルを選んでください（最大20,000件）。');
    const events = data.events.map(validateEvent);
    if (new Set(events.map(e => e.id)).size !== events.length) throw new Error('予定のIDが重複しています。');
    return events;
  }
  function createStampEvent(stamp, date, id) {
    return validateEvent({ id, stamp, date, title: '', time: '', endTime: '', place: '', notes: '' });
  }
  function monthDays(year, month) {
    const start = new Date(year, month, 1);
    const length = Math.ceil((start.getDay() + new Date(year, month + 1, 0).getDate()) / 7) * 7;
    return Array.from({ length }, (_, i) => new Date(year, month, 1 - start.getDay() + i));
  }
  const sortEvents = events => [...events].sort((a, b) => a.date.localeCompare(b.date) || (a.time || '00:00').localeCompare(b.time || '00:00') || a.title.localeCompare(b.title, 'ja'));
  const api = { STAMPS, dateKey, validDate, parseTimeInput, timeRangeError, validateEvent, createStampEvent, parseBackup, monthDays, sortEvents };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CalendarCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
