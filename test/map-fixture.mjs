import {initialSettings} from '../shared/rules.mjs';
import {applySettings} from '../shared/modes.mjs';

// Exercise every map even when some are excluded from live rotation.
export function enableAllMaps(t){
  const config=structuredClone(initialSettings);
  for(const name of Object.keys(config.Карты))config.Карты[name]=true;
  if(applySettings(config))t.after(()=>applySettings(initialSettings));
}
