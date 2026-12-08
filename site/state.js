import {orderSessions,visibleOn} from '../schedule/program.js';
import {arrange,restorePlan} from '../schedule/itinerary.js';

export function createState(initial,rawPlan) {
  let active = {
    days:[...initial.days],
    version:initial.version,
    rows:initial.rows.filter(row => visibleOn(row,initial.day)),
    loaded:new Set([initial.day]),
    view:initial.day,
  };
  let plan = restorePlan(rawPlan);
  let recent = [];
  const callbacks = new Set();

  function announce(action) {
    for (const callback of callbacks) callback(action);
  }

  function shown(row) {
    return active.days.some(day => active.loaded.has(day) && visibleOn(row,day));
  }

  function receive(event) {
    if (event.version <= active.version) return 'duplicate';
    if (event.version !== active.version + 1) return 'gap';
    const index = active.rows.findIndex(row => row.id === event.session.id);
    if (shown(event.previous) !== (index !== -1)) return 'gap';
    const keep = shown(event.session);
    let rows = active.rows;
    if (index !== -1 && keep) {
      rows = active.rows.map(row => row.id === event.session.id ? event.session : row);
    } else if (index !== -1) {
      rows = active.rows.filter(row => row.id !== event.session.id);
    } else if (keep) {
      rows = [...active.rows,event.session];
    }
    active = {...active,version:event.version,rows:orderSessions(rows)};
    recent = [event,...recent].slice(0,6);
    announce('schedule');
    return 'accepted';
  }

  function replace(next) {
    if (!next || !Array.isArray(next.days) || next.days.join(',') !== active.days.join(',') ||
        !Number.isInteger(next.version) || next.version < active.version || !Array.isArray(next.rows)) {
      return false;
    }
    active = {...active,version:next.version,rows:[...next.rows],loaded:new Set(active.days)};
    recent = recent.filter(event => event.version <= next.version);
    announce('schedule');
    return true;
  }

  function mergeDay(day,payload) {
    if (!active.days.includes(day) || active.loaded.has(day) || !payload ||
        payload.version !== active.version || !Array.isArray(payload.rows) ||
        !Array.isArray(payload.days) || payload.days.join(',') !== active.days.join(',')) {
      return false;
    }
    const known = new Set(active.rows.map(row => row.id));
    active = {...active,
      rows:orderSessions([...active.rows,...payload.rows.filter(row => !known.has(row.id))]),
      loaded:new Set([...active.loaded,day])};
    announce('schedule');
    return true;
  }

  function viewDay(day) {
    if (!active.loaded.has(day) || active.view === day) return false;
    active = {...active,view:day};
    announce('schedule');
    return true;
  }

  function choose(id) {
    if (plan.ids.includes(id)) {
      plan = {...plan,ids:plan.ids.filter(value => value !== id)};
    } else {
      if (!active.rows.some(row => row.id === id && row.state === 'scheduled') || plan.ids.length === 24) {
        return false;
      }
      plan = {...plan,ids:[...plan.ids,id]};
    }
    announce('plan');
    return true;
  }

  return {
    receive,replace,choose,mergeDay,viewDay,
    subscribe(callback) {
      callbacks.add(callback);
      return () => callbacks.delete(callback);
    },
    setStepFree(stepFree) {
      plan = {...plan,stepFree:Boolean(stepFree)};
      announce('plan');
    },
    get() {
      return {...active,loaded:[...active.loaded],ids:[...plan.ids],stepFree:plan.stepFree,recent:[...recent]};
    },
    itinerary() {
      return arrange(active.rows,plan.ids,plan.stepFree);
    },
    save() {
      return JSON.stringify(plan);
    },
  };
}
