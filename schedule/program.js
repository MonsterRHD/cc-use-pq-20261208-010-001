export const stages = Object.freeze([
  {id: 'hall', name: '竞赛大厅', capacity: 160, stepFree: true},
  {id: 'court', name: '演示庭院', capacity: 110, stepFree: true},
  {id: 'gallery', name: '交流展厅', capacity: 80, stepFree: true},
  {id: 'loft', name: '二楼研习区', capacity: 44, stepFree: false},
]);
export const kinds = Object.freeze({
  contest: '竞赛', exhibit: '交流展', talk: '复盘', demo: '技艺演示',
});
export const days = Object.freeze(['2026-11-22','2026-11-23']);
export const overnight = 720;
const session = (id,title,kind,stage,date,start,end,size) =>
  ({id,title,kind,stage,date,start,end,size,state:'scheduled',reason:''});

const [firstDay,secondDay] = days;
const entries = [
  session('opening','开场与规则介绍','contest','hall',firstDay,510,550,130),
  session('theory','理论知识环节观察','contest','hall',firstDay,570,620,120),
  session('hands','抽纱刺绣现场实操','contest','hall',firstDay,650,735,130),
  session('curator','交流展导览','exhibit','gallery',firstDay,570,612,45),
  session('tools','抽纱工具演示','demo','court',firstDay,630,666,60),
  session('patterns','传统纹样分享','exhibit','gallery',firstDay,685,730,60),
  session('workshop','针法近距离观摩','demo','loft',firstDay,750,790,30),
  session('dialogue','专家与选手复盘','talk','hall',firstDay,1080,1140,140),
  session('closing','交流展闭场导览','exhibit','gallery',firstDay,970,1010,50),
  session('night-weaving','夜间织补技艺演示','demo','court',firstDay,1380,1470,60),
  session('morning-tour','交流展晨间导览','exhibit','gallery',secondDay,540,575,45),
  session('lace-demo','织补技艺演示','demo','court',secondDay,600,640,60),
  session('exchange-talk','跨日交流复盘','talk','hall',secondDay,660,700,100),
  session('second-closing','交流展第二日闭场','exhibit','gallery',secondDay,1020,1060,50),
];

export function findStage(id) {
  return stages.find(item => item.id === id);
}

export function dayIndex(date) {
  return days.indexOf(date);
}

export function nextDay(date) {
  return days[dayIndex(date) + 1] ?? null;
}

export function absStart(row) {
  return dayIndex(row.date) * 1440 + row.start;
}

export function absEnd(row) {
  return dayIndex(row.date) * 1440 + row.end;
}

export function visibleOn(row,date) {
  return row.date === date || (row.end > 1439 && nextDay(row.date) === date);
}

export function clock(minutes) {
  return String(Math.floor(minutes / 60)).padStart(2,'0') + ':' + String(minutes % 60).padStart(2,'0');
}

export function parseClock(text) {
  if (typeof text !== 'string' || !/^\d\d:\d\d$/.test(text)) throw new Error('时间格式无效');
  const [h,m] = text.split(':').map(Number);
  if (h > 23 || m > 59) throw new Error('时间不在当日范围内');
  return 60 * h + m;
}

export function dateText(date) {
  const [,month,day] = date.split('-').map(Number);
  return month + '月' + day + '日';
}

export function slotText(row,view=row.date) {
  const start = (dayIndex(row.date) < dayIndex(view) ? '前日' : '') + clock(row.start);
  const late = row.end > 1439 && dayIndex(view) <= dayIndex(row.date);
  return start + '–' + (late ? '次日' : '') + clock(row.end % 1440);
}

export function orderSessions(rows) {
  return [...rows].sort((a,b) => absStart(a) - absStart(b) || absEnd(a) - absEnd(b) || a.id.localeCompare(b.id));
}

export function verifyProgram(rows) {
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > 500) {
    throw new Error('节目数量无效');
  }
  const seen = new Set();
  const occupied = new Map(stages.map(stage => [stage.id,[]]));
  for (const row of rows) {
    const stage = findStage(row.stage);
    if (!stage || !row.id || !/^[a-z][a-z0-9-]{0,45}$/.test(row.id) || seen.has(row.id) ||
        typeof row.title !== 'string' || !row.title.trim() || !Object.hasOwn(kinds,row.kind)) {
      throw new Error('场次身份或类型无效');
    }
    const index = dayIndex(row.date);
    if (index === -1 || !Number.isInteger(row.start) || !Number.isInteger(row.end) ||
        row.start < 0 || row.start > 1439 || row.end <= row.start ||
        row.end > 1439 + (index === days.length - 1 ? 0 : overnight) ||
        !Number.isInteger(row.size) || row.size < 1 || row.size > stage.capacity ||
        !['scheduled','cancelled'].includes(row.state)) throw new Error('日期、场馆容量或状态无效');
    if (row.state === 'scheduled') occupied.get(row.stage).push(row);
    seen.add(row.id);
  }
  for (const scene of occupied.values()) {
    const sorted = orderSessions(scene);
    for (let i = 1; i < sorted.length; i++) {
      if (absStart(sorted[i]) < absEnd(sorted[i - 1])) {
        throw new Error('同一场馆时段冲突：' + sorted[i - 1].id + ' / ' + sorted[i].id);
      }
    }
  }
  return orderSessions(rows);
}

export function makeProgram(extra = 0) {
  if (!Number.isInteger(extra) || extra < 0 || extra > 100) throw new Error('扩展场次数量无效');
  const rows = structuredClone(entries);
  for (let i = 0; i < extra; i++) {
    const room = stages[i % stages.length];
    const start = 20 + Math.floor(i / stages.length) * 12;
    rows.push(session('practice-' + (i + 1),'早间练习 ' + (i + 1),'demo',room.id,firstDay,start,start + 8,20));
  }
  return verifyProgram(rows);
}

export function filterSessions(rows,{kind='',query='',visible='all',day=''} = {}) {
  if (kind && !Object.hasOwn(kinds,kind)) throw new Error('场次分类无效');
  if (!['all','scheduled','cancelled'].includes(visible)) throw new Error('场次状态无效');
  if (day && !days.includes(day)) throw new Error('查看日期无效');
  const text = String(query).normalize('NFKC').trim().toLowerCase();
  return orderSessions(rows.filter(row => (!kind || row.kind === kind) &&
    (visible === 'all' || visible === row.state) &&
    (!day || visibleOn(row,day)) &&
    (!text || (row.title + ' ' + row.id + ' ' + findStage(row.stage).name).normalize('NFKC').toLowerCase().includes(text))));
}
