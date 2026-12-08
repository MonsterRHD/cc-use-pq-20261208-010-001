import {arrange} from './itinerary.js';
import {days,findStage} from './program.js';
import {ScheduleError} from './board.js';

const tzid = 'Asia/Shanghai';
const offset = 8 * 3_600_000;

function escapeText(value) {
  return String(value).replaceAll('\\','\\\\').replace(/\r?\n/g,'\\n')
    .replaceAll(',','\\,').replaceAll(';','\\;');
}

function zulu(instant) {
  return new Date(instant).toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');
}

function localStamp(date,minutes) {
  return zulu(Date.parse(date + 'T00:00:00+08:00') + minutes * 60_000 + offset).slice(0,-1);
}

export function fold(text) {
  const output = [];
  let line = '';
  let bytes = 0;
  for (const char of text) {
    const count = Buffer.byteLength(char,'utf8');
    if (bytes + count > 75) {
      output.push(line);
      line = ' ';
      bytes = 1;
    }
    line += char;
    bytes += count;
  }
  output.push(line);
  return output.join('\r\n');
}

export function calendar(snapshot,selection) {
  if (!selection || selection.version !== snapshot.version) throw new ScheduleError(409,'请按最新赛程重新确认计划');
  if (!Array.isArray(selection.ids) || !selection.ids.length ||
      selection.ids.length > 24 || selection.ids.some(id => typeof id !== 'string') ||
      typeof selection.stepFree !== 'boolean') throw new ScheduleError(400,'需要可导出的场次');
  const current = arrange(snapshot.rows,selection.ids,selection.stepFree);
  if (!current.possible) throw new ScheduleError(422,'有场次无法赶到，调整后再导出');
  const head = [
    'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Festival Schedule//Local Edition//ZH',
    'CALSCALE:GREGORIAN','METHOD:PUBLISH',
    'BEGIN:VTIMEZONE','TZID:' + tzid,'BEGIN:STANDARD','DTSTART:19700101T000000',
    'TZOFFSETFROM:+0800','TZOFFSETTO:+0800','TZNAME:CST','END:STANDARD','END:VTIMEZONE',
  ];
  for (const row of current.ordered) {
    head.push('BEGIN:VEVENT','UID:' + days[0] + '.' + row.id + '@festival.local','SEQUENCE:' + snapshot.version,
      'DTSTAMP:' + zulu(Date.parse(days[0] + 'T00:00:00+08:00')),
      'DTSTART;TZID=' + tzid + ':' + localStamp(row.date,row.start),
      'DTEND;TZID=' + tzid + ':' + localStamp(row.date,row.end),
      'SUMMARY:' + escapeText(row.title),'LOCATION:' + escapeText(findStage(row.stage).name),
      'DESCRIPTION:' + escapeText('本地演示赛程 · 版本 ' + snapshot.version),'END:VEVENT');
  }
  head.push('END:VCALENDAR');
  return head.map(fold).join('\r\n') + '\r\n';
}
