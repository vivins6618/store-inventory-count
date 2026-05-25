import { STORAGE_KEY } from './constants.js';

export function loadRecords() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveRecords(records) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

export function findRecord(records, date, store, shift) {
  return records.find(
    (r) => r.date === date && r.store === store && r.shift === shift
  );
}

export function upsertRecord(records, record) {
  const idx = records.findIndex(
    (r) => r.date === record.date && r.store === record.store && r.shift === record.shift
  );
  if (idx >= 0) {
    records[idx] = record;
  } else {
    records.push(record);
  }
  saveRecords(records);
  return records;
}

export function getPreviousConfirmedTotal(records, date, store) {
  const confirmed = records
    .filter((r) => r.store === store && r.status === 'confirmed' && r.date < date)
    .sort((a, b) => b.date.localeCompare(a.date));
  if (confirmed.length === 0) return null;
  return confirmed[0].actualTotal ?? sumAreas(confirmed[0].areas);
}

function sumAreas(areas) {
  return Object.values(areas || {}).reduce((s, v) => s + (Number(v) || 0), 0);
}

export function generateId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
