// Speaks the creatures' words with the browser's own voices. Nothing leaves this computer
// as long as the chosen voice is a local one, which are preferred here.
// Voices belong to a place on the island (0 to 3), so a new name keeps its voice.
const GENDER = ['female', 'male', 'female', 'male'];
const NAMES = {
  female: /\b(zira|aria|jenny|michelle|ava|emma|hazel|susan|libby|sonia|samantha|catherine|linda|heera|female)\b/i,
  male: /\b(david|mark|guy|christopher|eric|roger|steffan|andrew|brian|george|ryan|james|richard|ravi|male)\b/i,
};
export const setSex = (who, sex) => { if (sex) GENDER[who] = sex; };
const synth = window.speechSynthesis;
const saved = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } return v; };

export const voices = () => (synth?.getVoices() || []).filter((v) => v.lang.startsWith('en'));
export const chosen = (who) => {
  const all = [...voices()].sort((a, b) => b.localService - a.localService);
  return all.find((v) => v.name === saved(`voice-${who}`)) || all.find((v) => NAMES[GENDER[who]].test(v.name)) || all[0] || null;
};
export const choose = (who, name) => saved(`voice-${who}`, name);
export const isOn = () => saved('sound') !== 'off';
export function setOn(on) { saved('sound', on ? 'on' : 'off'); if (!on) hush(); }
export const available = () => !!synth;

const waiting = new Map(); // at most one line per creature, so speech never lags far behind
const last = {};
let speaking = false;
// Some embedded browsers accept speech and drop it: it "ends" at once without starting.
let mute = false;
export const isMute = () => mute;
export function hush() { waiting.clear(); speaking = false; synth?.cancel(); }
function next() {
  const [who] = waiting.keys();
  if (who === undefined || speaking) return;
  const text = waiting.get(who);
  waiting.delete(who);
  const u = new SpeechSynthesisUtterance(text);
  const voice = chosen(who);
  if (voice) { u.voice = voice; u.lang = voice.lang; }
  // Two creatures may share a gender or a voice; pitch keeps them apart.
  const fits = voice && NAMES[GENDER[who]].test(voice.name);
  u.pitch = fits ? [1.1, 0.9, 1.35, 0.7][who] : GENDER[who] === 'female' ? 1.5 : 0.6;
  u.rate = 1.05;
  const asked = performance.now();
  let started = false;
  u.onstart = () => { started = true; mute = false; };
  const done = (e) => {
    if (e.type === 'end' && !started && performance.now() - asked < 150) mute = true;
    if (speaking === u) { speaking = false; next(); }
    dispatchEvent(new Event('voicechange'));
  };
  u.onend = u.onerror = done;
  speaking = u;
  synth.speak(u);
}
export function speak(who, text, force = false) {
  if (!synth || (!force && (!isOn() || last[who] === text))) return; // a repeated line is shown, not spoken again
  last[who] = text;
  waiting.delete(who);
  waiting.set(who, text);
  next();
}
synth?.getVoices(); // starts loading the list
