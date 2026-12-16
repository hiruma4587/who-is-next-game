// localStorage 战绩记录（隐私模式 / file:// 下自动降级为空记录）

const KEY = 'who_is_next_records_v1';

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { runs: [], muted: false };
    const data = JSON.parse(raw);
    return { runs: Array.isArray(data.runs) ? data.runs : [], muted: !!data.muted };
  } catch {
    return { runs: [], muted: false };
  }
}

function write(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* 忽略写入失败 */
  }
}

export function loadRecords() {
  return read().runs;
}

export function saveRun(run) {
  const data = read();
  data.runs.unshift({ ...run, at: Date.now() });
  data.runs = data.runs.slice(0, 20);
  write(data);
  return data.runs;
}

export function clearRecords() {
  const data = read();
  data.runs = [];
  write(data);
}

export function loadMuted() {
  return read().muted;
}

export function saveMuted(muted) {
  const data = read();
  data.muted = !!muted;
  write(data);
}
