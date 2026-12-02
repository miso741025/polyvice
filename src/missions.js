import * as THREE from 'three';
import { CITY, STORY_KEY, near, clamp, bounds, SHORE, groundAt, pushOut, colliders, nodeX, nodeZ, NX, NZ } from './grid.js';
import { HEAT, HEAT_BIOS } from './heat.js';
import { NEXUS_STORY } from './nexus.js';
import { BLADE_STORY } from './bladerunner.js';
import { makeLook, makeHuman, randomPedLook, Car, Ped, roam, nearestNode, paintLook } from './entities.js';

// The story is written as plain async functions: each `await` waits on the game loop
// (a line of dialogue, the player reaching a marker, a fade), so a mission reads top to bottom.
// The episodes follow the plots of the show's first two; every line of dialogue is written for the game.

const TONY = 'Nico', MELFI = 'Dr. Vos', CHRIS = 'Enzo', DEBTOR = 'Doyle', CARMELA = 'Gina', AJ = 'Benny';
const JUNIOR = 'Uncle Sergio', RITA = 'Rita', ARTIE = 'Gus', SILVIO = 'Frankie', PUSSY = 'Big Mo', HESH = 'Morty', BRANDT = 'Pieter Brandt';
const PAULIE = 'Augie', BRENDAN = 'Duffy', JACKIE = 'Leo Marchetti', GEORGIE = 'Petey', MILLER = 'Mr. Pruitt';
const ROSALIE = 'Connie', MEADOW = 'Lucia', HUNTER = 'Kayla', MIKEY = 'Joey Finelli', SHLOMO = 'Avi', ARIEL = 'Eli', PHIL = 'Father Tom', CHARMAINE = 'Dolores';
const FEBBY = 'Stan';
const MAKAZIAN = 'Gil Halvorsen', RANDALL = 'Curtis', PRINCIPAL = 'Mrs. Albright', PIOCOSTA = 'Mr. Navarro', JEREMY = 'Tyler', ADRIANA = 'Bianca';
export const NORTH = Math.PI, SOUTH = 0, EAST = Math.PI / 2, WEST = -Math.PI / 2;

// ---------- Saving: the number of the next mission, and the money ----------

const SAVE = CITY === 'la' ? 'heat-la.save' : CITY === 'nexus' ? (STORY_KEY === '2019' ? 'br-2019.save' : 'br-nexus.save') : 'cannoli-coast.save';
// Port Paloma's save had an older name; a save written under it (by an old copy of the game, or the studio's test bot) is moved across when read.
const LEGACY = CITY === 'vice' ? 'sopranos-vice.save' : null;
const readSave = () => {
  try {
    const old = LEGACY && localStorage.getItem(LEGACY);
    if (old) { localStorage.setItem(SAVE, old); localStorage.removeItem(LEGACY); }
    return JSON.parse(localStorage.getItem(SAVE)) || {};
  } catch { return {}; }
};
export const savedMission = () => readSave().mission || 0;
export function clearSave() { try { localStorage.removeItem(SAVE); } catch { /* storage unavailable: nothing to clear */ } }
// For the settings menu: every chapter with its mission titles, and a way to put the save at any one of them.
export const storyList = () => (CITY === 'la' ? HEAT : CITY === 'nexus' ? (STORY_KEY === '2019' ? BLADE_STORY : NEXUS_STORY) : EPISODES).map(e => ({ name: e.name, title: e.title, titles: e.titles }));
export function jumpTo(n, cash) { save(n, cash); }
function save(mission, cash, more = {}) { try { localStorage.setItem(SAVE, JSON.stringify({ ...readSave(), mission, cash, ...more })); } catch { /* play on without saving */ } }
// Everything beside the mission number: each character's pockets, what each mission paid, who has been introduced.
const keep = g => ({ chars: g.profilesOut?.(), earned: g.ledger || {}, met: [...(g.met || [])], stakes: g.stakes?.out(), dates: g.dates?.out(), medals: g.medals || {}, choices: g.choices || {} });
// The best medal won on each mission (the save's mission number), and whether its bonus goal was ever done: for Settings > Missions.
export const bestMedals = g => g.medals || readSave().medals || {};

// ---------- Who is who ----------
// A line for each person, shown the first time they speak and kept on the People page. Written for the game.
const BIOS = {
  'Nico': 'In the hauling business, he says. Runs a crew, father of two', 'Dr. Vos': 'Psychiatrist. Thursdays at four', 'Enzo': "Nico's nephew. Wants his name in the book",
  'Gina': "Nico's wife", 'Benny': "Nico's son. Thirteen", 'Lucia': "Nico's daughter. College next year", 'Uncle Sergio': "Nico's uncle. Thinks it is his turn",
  'Rita': "Nico's mother. Nobody visits", 'Gus': 'Chef. Owns Il Gabbiano. A friend since school', 'Dolores': "Gus's wife. Wants no favours", 'Frankie': "Runs the Pink Pelican. Nico's right hand",
  'Big Mo': 'Soldier. A body shop on the side', 'Augie': 'Soldier. Takes everything personally', 'Morty': "Lends money. Advised Nico's father", 'Pieter Brandt': 'Brandt Brothers Sanitation',
  'Duffy': "Enzo's friend. Takes trucks he should leave alone", 'Leo Marchetti': 'Acting boss of the family. Ill', 'Petey': 'Tends bar at the Pelican', 'Mr. Pruitt': "Benny's science teacher",
  'Connie': "Leo's wife", 'Kayla': "Lucia's friend", 'Joey Finelli': "Sergio's driver, and his right hand", 'Father Tom': 'Parish priest. Likes a baked ziti',
  'Stan': 'Once a made man. Now a travel agent with another name', 'Gil Halvorsen': 'Detective. Owes Nico money', 'Mrs. Albright': 'Principal of Our Lady of the Bay', 'Bianca': "Enzo's girlfriend",
  'Sonny Gallo': 'Captain. His card game is at the motor lodge', 'Ernie Boots': 'Captain', 'Walter Pino': 'Captain. The quiet one', 'Dom Sasso': "Deals Sonny's card game", 'Dusty Kilbane': 'Sells by the pond in the park',
  'Aldo Ferro': 'Underboss, across the river', 'Agent Pembrook': 'F.B.I. Polite about it', 'Coach Brody': 'Coaches the girls at Our Lady of the Bay. A university wants him', 'Big Gino': "Nico's father, in 1967", 'Nicholas': 'Nico, at eleven',
  'Rudy Vance': 'Takes pictures for money. Weddings, mostly', 'Lyle Teague': "Collects for Aldo Ferro. Counts for himself first",
  'Rosa Kemp': 'Owns two thirds of Bean Scene', 'Cal Dunleavy': 'Used to do gutters. The big one', 'Ozzie Dunleavy': 'Used to do gutters. The one who thinks',
  'Desmond Pike': 'Claims adjuster. Takes a third of everything',
  'Otis Fennimore': 'Roasts the beans for every coffee bar in Port Paloma', 'Lonnie Vask': 'Drinks at the bar. Thinks a thing on a table is anybody\'s',
  'Marguerite Pell': 'Runs the diner. Buys her beans by the sack', 'Wes Odum': 'Keeps the motor lodge office, and the coffee on all night',
  'Ambrose Teel': 'Skipper of the Merry Gull. Fishes, when he has a minute', 'Pip Garrow': 'Deckhand on the Merry Gull. Nails up the bills',
  ...HEAT_BIOS,
};
const introduce = (g, who) => {
  const name = who.replace(/ \((phone|radio)\)$/, '');
  if (!BIOS[name] || (g.met ??= new Set()).has(name)) return;
  g.met.add(name);
  g.hud.intro?.(name, BIOS[name]);
};
// Everybody met so far, for the People page.
export const people = g => [...(g.met || [])].map(name => ({ name, role: BIOS[name] }));

// ---------- Building blocks for scenes ----------

export async function say(g, who, text, dur = Math.max(2.4, text.length * 0.065)) {
  if (who) introduce(g, who);
  g.hud.subtitle(who, text);
  const t0 = g.time;
  await g.until(() => g.time - t0 >= dur || (g.time - t0 > 0.3 && g.consume('Enter')));
  g.hud.subtitle();
}

// Before a scene plays, a look through the lens: people standing in each other are moved apart, and if
// someone hides someone else from a fixed camera, the camera is walked round (or lifted) until everyone shows.
function direct(g, cast, withPlayer) {
  const p = g.player, all = cast.map(a => ({ a, pos: a.group.position, seated: a.state === 'sit' || a.state === 'down' }));
  if (withPlayer && !p.hidden && !p.car) all.push({ a: p, pos: p.pos, seated: p.pose === 'sit', player: true });
  for (let pass = 0; pass < 3; pass++) for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const A = all[i], B = all[j], dx = B.pos.x - A.pos.x, dz = B.pos.z - A.pos.z, d = Math.hypot(dx, dz);
    if (d >= 0.72 || (A.seated && B.seated)) continue;
    const move = B.seated ? A : B, sgn = B.seated ? -1 : 1, nx = d > 0.01 ? dx / d : 1, nz = d > 0.01 ? dz / d : 0;
    move.pos.x += sgn * nx * (0.74 - d); move.pos.z += sgn * nz * (0.74 - d);
    if (!move.player) pushOut(move.pos, 0.3);
  }
  const fixed = g.cam.fixed;
  if (!fixed) { audit(g, all, 0); return; }
  const hidden = (cx, cy, cz) => { // how many people are behind somebody else, seen from there
    let n = 0;
    for (const T of all) for (const O of all) {
      if (O === T) continue;
      const tx = T.pos.x - cx, tz = T.pos.z - cz, tl = Math.hypot(tx, tz) || 1, ox = O.pos.x - cx, oz = O.pos.z - cz;
      const along = (ox * tx + oz * tz) / tl, off = Math.abs(ox * tz - oz * tx) / tl;
      if (along > 0.3 && along < tl - 0.25 && off < 0.42 && cy < 2.4) { n++; break; }
    }
    return n;
  };
  const c0 = fixed.pos, L = fixed.look, r = Math.hypot(c0.x - L.x, c0.z - L.z), a0 = Math.atan2(c0.x - L.x, c0.z - L.z);
  if (!hidden(c0.x, c0.y, c0.z)) { audit(g, all, 0); return; }
  let best = null;
  for (const lift of [0, 0.5, 1.1]) for (const turn of [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.4, -1.4]) {
    if (!lift && !turn) continue;
    const x = L.x + Math.sin(a0 + turn) * r, z = L.z + Math.cos(a0 + turn) * r, y = c0.y + lift;
    if (blocked(x, z) || all.some(o => Math.hypot(o.pos.x - x, o.pos.z - z) < 0.9)) continue;
    const score = hidden(x, y, z) * 10 + Math.abs(turn) + lift * 1.5;
    if (!best || score < best.score) best = { x, y, z, score };
  }
  if (best && best.score < hidden(c0.x, c0.y, c0.z) * 10) fixed.pos.set(best.x, best.y, best.z);
  audit(g, all, hidden(fixed.pos.x, fixed.pos.y, fixed.pos.z));
}
// A note of anything still wrong with a scene's staging, for whoever is checking them (window.game.audit).
function audit(g, all, hiddenCount) {
  const issues = [];
  if (hiddenCount) issues.push(`${hiddenCount} hidden from the camera`);
  for (let i = 0; i < all.length; i++) {
    const A = all[i];
    if (!A.seated && !A.player && blocked(A.pos.x, A.pos.z) && !colliders.some(c => c.thin && Math.abs(A.pos.x - (c.minX + c.maxX) / 2) < 1)) issues.push('someone stands inside something');
    if (!A.seated && !A.player && Math.abs(A.pos.y - groundAt(A.pos.x, A.pos.z)) > 0.07) issues.push(`feet ${(A.pos.y - groundAt(A.pos.x, A.pos.z)).toFixed(2)} off the ground`);
    for (let j = i + 1; j < all.length; j++) if (Math.hypot(all[j].pos.x - A.pos.x, all[j].pos.z - A.pos.z) < 0.55 && !(A.seated && all[j].seated)) issues.push('two people overlap');
  }
  const f = g.cam.fixed;
  if (f && blocked(f.pos.x, f.pos.z) && f.pos.y < 3) issues.push('camera inside a wall');
  if (issues.length) (g.audit ??= []).push(`${g.progress?.mission || '?'}: ${[...new Set(issues)].join('; ')}`);
}

// A run of dialogue: [speaker, text, who gestures]. The third entry is an actor, or g.player for the player.
// The speaker gestures (talking, pointing, calming hands, or talking from a chair), the others turn to face
// them, and a fixed camera eases toward whoever is speaking.
export async function talk(g, lines) {
  const p = g.player, cast = [...new Set(lines.map(l => l[2]).filter(a => a && a !== p))];
  const fixed = g.cam.fixed, look0 = fixed && fixed.look.clone();
  let target = null, talking = true;
  if (fixed) g.updaters.push(dt => { if (!talking || g.cam.fixed !== fixed) return false; if (target) fixed.look.lerp(target, 1 - Math.exp(-2.5 * dt)); return true; });
  const posOf = a => (a === p ? p.pos : a.group.position);
  direct(g, cast, lines.some(l => l[2] === p));
  const standing = a => ['idle', 'talk', 'guard'].includes(a.state) && !a.busy;
  const free = a => (standing(a) || a.state === 'sit') && !a.topOnce;
  for (const [who, text, a] of lines) {
    const was = a && a !== p ? a.state : null;
    const loud = /!/.test(text), ask = /\?/.test(text), r = Math.random();
    // The hands: a finger for a raised voice, open palms for a question, a beating hand otherwise; sometimes just the mouth.
    const gesture = text.length < 14 ? null : loud ? (r < 0.5 ? 'say3' : 'say1') : ask ? (r < 0.55 ? 'say2' : null) : r < 0.4 ? 'say1' : r < 0.6 ? 'say2' : null;
    if (a) {
      const at = posOf(a);
      if (fixed) target = look0.clone().lerp(new THREE.Vector3(at.x, (at.y ?? groundAt(at.x, at.z)) + 1.45, at.z), 0.4);
      for (const o of cast) if (o !== a && standing(o) && near(o.group.position, at, 7)) o.group.rotation.y = toward(o.group.position, at);
    }
    let talked = false;
    const pose0 = p.pose; // a player who is seated stays seated and talks with the hands
    if (a === p) { if (gesture || pose0) p.topPose = gesture || 'say1'; else p.pose = 'talk'; }
    else if (a && free(a)) {
      if (gesture) a.layer(gesture);
      else if (standing(a)) { a.set('talk'); talked = true; }
    }
    const mouth = a === p ? p.human : a; // whoever has the line moves their mouth while it is up
    if (mouth) mouth.speaking = true;
    try { await say(g, who, text); } finally { if (mouth) mouth.speaking = false; }
    if (a === p) { p.pose = pose0; p.topPose = null; }
    else if (a) { if (!a.topOnce) a.layer(null); if (talked && a.state === 'talk') a.set(was === 'talk' ? 'talk' : 'idle'); }
    // Someone listening nods, now and then.
    if (!ask && Math.random() < 0.3) { const others = cast.filter(c => c !== a && free(c)), o = others[Math.floor(Math.random() * others.length)]; if (o) o.layer(/^No\b|n't/.test(text) && Math.random() < 0.3 ? 'no' : 'nod', { once: true }); }
  }
  talking = false;
}
// A telephone call. It rings, he takes the phone out and holds it to his ear (walking or standing; in a car it
// cannot be seen), and puts it away a few seconds after the last thing said.
export const phone = (g, who, text) => {
  const p = g.player;
  if (!(g.time < (g.hangUp ?? -1))) g.sfx?.phone(); // it rings once, when the call comes in: not again before every line of it
  if (!p.car && !p.hidden) {
    if (!p.onPhone) {
      const who0 = p.human;
      p.onPhone = true; p.topPose = 'phone'; who0.arm('phone');
      g.updaters.push(() => {
        if (p.human === who0 && !p.car && !p.hidden && g.time < g.hangUp) { if (!p.topPose) p.topPose = 'phone'; return true; }
        p.onPhone = false;
        if (p.topPose === 'phone') p.topPose = null;
        who0.arm(false);
        if (p.human === who0) g.setWeapon(p.weapon, true); // whatever he was holding, back in his hand
        return false;
      });
    }
    g.hangUp = g.time + Math.max(2.4, text.length * 0.065) + 3.6;
  }
  return say(g, who + ' (phone)', text);
};

export async function fade(g, to, seconds) {
  g.hud.fade(to, seconds);
  await g.wait(seconds + 0.05);
}

// Fade out, rearrange the world, fade back in.
export async function cut(g, arrange, seconds = 0.8) {
  await fade(g, 1, seconds);
  await arrange();
  await fade(g, 0, seconds);
  g.setCheckpoint?.();
}

export async function titleCard(g, title, sub) {
  g.hud.card(title, sub);
  const t0 = g.time;
  await g.until(() => g.time - t0 >= 3.2 || (g.time - t0 > 0.4 && g.consume('Enter'))); // (Enter, or Skip on a phone, cuts it short)
  g.hud.card();
}

// A mission is done. It always pays: `money` if the mission names a sum, otherwise a fee that grows as the story goes on.
// What it paid is written in the ledger (Settings > Earnings), so it can be looked up after the banner has gone.
export async function passed(g, reward, money = 0) {
  const pr = g.progress || {}, n = pr.n || 1, pay = money || Math.round((700 + n * 110) / 50) * 50;
  const sum = '$' + pay.toLocaleString('en-US'), label = /^(Respect|Street cred)/.test(reward) || /^\$/.test(reward) ? sum : `${reward}  ·  ${sum}`;
  (g.ledger ??= {})[n] = { t: pr.mission || '', m: pay };
  g.hud.passed(label, pr.mission, Object.values(g.ledger).reduce((a, r) => a + r.m, 0), award(g));
  g.sfx?.passed();
  g.addMoney(pay);
  await g.wait(6);
  g.hud.passed();
}

// Say plainly whose shoes the player is in, whenever it is not the hero's.
export async function playing(g, name, role) { g.hud.card(name, role); await g.wait(2.8); g.hud.card(); }
// A lens on somebody: the view narrows on them, and a click (or E, or Enter) takes the picture.
export async function photograph(g, who, name, from, { fov: narrow = 14, lift = 1.45, height = 1.7 } = {}) {
  const at = who.group.position, fov = g.camera.fov;
  g.cam.fixed = { pos: new THREE.Vector3(from.x, groundAt(from.x, from.z) + height, from.z), look: new THREE.Vector3(at.x, at.y + lift, at.z) };
  g.camera.fov = narrow; g.camera.updateProjectionMatrix();
  g.hud.objective(`<b>Photograph</b> ${name}: click, or press E.`);
  await g.until(() => !g.keys.Mouse0 && !g.keys.KeyE);
  await g.until(() => g.keys.Mouse0 || g.keys.KeyE || g.consume('Enter'));
  g.sfx?.click(); g.hud.flash('#ffffff', 0.18);
  g.hud.objective();
  await g.wait(0.6);
  g.camera.fov = fov; g.camera.updateProjectionMatrix();
}

// Put a character in the world for the length of a scene.
export function actor(g, look, at, heading = 0, state = 'idle') {
  const a = makeLook(look);
  a.group.position.set(at.x, at.y ?? groundAt(at.x, at.z), at.z); // interior sets give their own height
  a.group.rotation.y = heading;
  a.set(state);
  a.group.userData.human = a; // so a set can find the people standing on it
  g.track(a.group);
  return a;
}
export const dismiss = (g, ...actors) => { for (const a of actors) { g.untrack(a.group); g.removeNpc?.(a); } };
export const spot = (at, dx = 0, dz = 0) => ({ x: at.x + dx, z: at.z + dz });
export const toward = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

// Stand the player somewhere, out of any car. The car, if `park` is given, is left there.
// Out of whatever room he was standing in: a scene is about to put him somewhere else.
export function outdoors(g) {
  const p = g.player;
  if (!p.inside) return;
  for (const h of p.inside.hide || []) h.group.visible = true;
  p.inside = null;
}
// Where he is, for the purpose of "is he already there": the street door of the room he is in, if he is in one.
export const whereabouts = g => g.player.inside?.outside || g.player.pos;
export function place(g, at, heading, park) {
  const p = g.player, car = p.car;
  if (!(at.x > 2500)) outdoors(g);                       // (the rooms are out past x = 2600: a spot in one of them is not the street)
  if (car) {
    g.leaveCar(at);
    car.speed = 0;
    if (park) { car.pos.set(park.x, 0, park.z); car.heading = park.h ?? car.heading; }
  }
  p.pos.set(at.x, 0, at.z);
  p.heading = heading;
  g.cam.yaw = heading;
}

// Stand the player a couple of steps from someone, facing them, so a conversation can be framed.
export function approach(g, who, gap = 1.7) {
  const p = g.player, a = who.group.position;
  let dx = p.pos.x - a.x, dz = p.pos.z - a.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.2) { dx = -1; dz = 0; } else { dx /= d; dz /= d; }
  p.pos.set(a.x + dx * gap, 0, a.z + dz * gap);
  p.heading = toward(p.pos, a);
  who.group.rotation.y = toward(a, p.pos);
}
// A fixed camera at `from`, looking at `to` (both { x, z }), at the given heights above the ground.
export function shot(g, from, to, height = 1.7, lift = 1.3) {
  g.cam.fixed = { pos: new THREE.Vector3(from.x, groundAt(from.x, from.z) + height, from.z), look: new THREE.Vector3(to.x, groundAt(to.x, to.z) + lift, to.z) };
}

export const blocked = (x, z) => colliders.some(c => !c.thin && x > c.minX - 0.6 && x < c.maxX + 0.6 && z > c.minZ - 0.6 && z < c.maxZ + 0.6);
// Hold the camera on two people (or points) from the side, on whichever side is clear of walls.
export function frame(g, a, b, { dist = 4.8, height = 1.7, lift = 1.3, side = 1 } = {}) {
  const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
  let px = mx - dz / l * dist * side, pz = mz + dx / l * dist * side;
  if (blocked(px, pz)) { px = mx + dz / l * dist * side; pz = mz - dx / l * dist * side; }
  const y = groundAt(mx, mz);
  g.cam.fixed = { pos: new THREE.Vector3(px, y + height, pz), look: new THREE.Vector3(mx, y + lift, mz) };
}

// Wait until the player reaches a spot. `how` may be 'car' (must drive there) or 'foot' (must walk).
export async function reach(g, at, text, { r = 6, how, color } = {}) {
  { // He took the job standing at a yellow marker. If the first place it sends him is where he already is, he is not sent.
    const hub = g.hubAt, pl = g.player; g.hubAt = null;
    if (hub && near(hub, at, 45) && near(whereabouts(g), at, 55) && !(how === 'foot' && pl.car)) { // 45 m: the marker at home is at the door, and "drive home" means the road outside
      let there = true;
      if (how === 'car' && !pl.car) { // it wants him at the wheel: his car is at the kerb
        const car = g.tonyCar;
        if (car && !car.wreck && !pl.inside) { car.pos.set(at.x, 0, at.z); car.heading = at.h ?? car.heading; car.speed = 0; car.sync?.(); g.enterCar(car); } else there = false;
      }
      if (there) { g.setCheckpoint?.(); return; }
    }
  }
  g.hud.objective(text);
  const m = color ? g.addMarker(at.x, at.z, r, color) : g.addMarker(at.x, at.z, r), p = g.player;
  if (color) m.color = '#' + color.toString(16).padStart(6, '0');
  if (!p.locked) g.setCheckpoint?.();   // killed on the way: back to where the errand was given
  // A walk on foot, or a drive at the wheel, that gets no closer for 45 s (time he is free to move) makes the marker pulse,
  // flashes it on the radar and says so; after 90 s he is put there (the car with him).
  let best = Infinity, still = 0, last = g.time, hinted = false;
  const base = m.color, HINT = 'Lost? Follow the <b>flashing marker</b> on the radar.', sub = () => document.getElementById('subtitle');
  const stuck = () => {
    const dt = g.time - last; last = g.time;
    // (Shut in a shop or a room counts as stuck as well: the bot once walked into the diner on a drive and stood there half an hour.)
    if (how === 'foot' ? p.car : how === 'car' && !p.car && !p.inside) { m.color = base; return false; }
    if (p.locked || g.paused) return false;
    const d = Math.hypot(p.pos.x - m.x, p.pos.z - m.z);
    if (d < best - 2) { best = d; still = 0; } else still += dt;
    if (m.mesh) m.mesh.scale.setScalar(still > 45 ? 1 + Math.abs(Math.sin(g.time * 3)) * 0.6 : 1);
    m.color = still > 45 && Math.sin(g.time * 8) > 0 ? '#ffffff' : base;
    if ((still > 45) !== hinted) { hinted = !hinted; if (hinted) g.hud.subtitle('', HINT); else if (sub()?.innerHTML.includes('flashing marker')) g.hud.subtitle(); }
    if (still > 90) {
      if (!(m.x > 2500)) outdoors(g);   // (a marker in the street: out of whatever room he was stuck in)
      if (p.car) { p.car.pos.set(m.x, 0, m.z); p.car.heading = at.h ?? p.car.heading; p.car.speed = 0; p.car.sync?.(); }
      p.pos.set(m.x, 0, m.z); return true;
    }
    return false;
  };
  await g.until(() => (near(p.pos, m, r + 0.4) && (how === 'car' ? p.car && Math.abs(p.car.speed) < 6 : how === 'foot' ? !p.car : true)) || stuck());
  if (hinted && sub()?.innerHTML.includes('flashing marker')) g.hud.subtitle();
  g.removeMarker(m);
  g.hud.objective();
  g.setCheckpoint?.();                  // and from here on, back to here
}
// Get into one particular car: it is marked on the radar and has an arrow over it until he does.
export async function wantCar(g, car, text) {
  const p = g.player;
  g.hud.objective(text);
  if (p.car === car) { g.hud.objective(); return; }
  const blip = { x: car.pos.x, z: car.pos.z, color: '#49e0d0' };
  g.blips.push(blip);
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.75, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0x49e0d0, depthTest: false, transparent: true, opacity: 0.95 }));
  arrow.renderOrder = 6;
  g.track(arrow);
  let on = true;
  g.updaters.push(() => {
    if (!on) return false;
    blip.x = car.pos.x; blip.z = car.pos.z;
    const k = 1 + Math.hypot(car.pos.x - p.pos.x, car.pos.z - p.pos.z) * 0.05;
    arrow.scale.setScalar(k); arrow.position.set(car.pos.x, groundAt(car.pos.x, car.pos.z) + 2.6 + k * 0.4 + Math.sin(g.time * 5) * 0.12, car.pos.z); arrow.rotation.y = g.time * 2;
    return true;
  });
  try { await g.until(() => p.car === car); }
  finally { on = false; g.untrack(arrow); const i = g.blips.indexOf(blip); if (i >= 0) g.blips.splice(i, 1); }
  g.hud.objective();
}

// Someone who walks with the player (or behind `lead`, another follower) and rides along in the car.
export function follower(g, human, { lead, gap = 1.6, pace = 3.6, runs = true } = {}) {
  const f = { human, pos: human.group.position.clone(), on: true, stay: false, car: null };
  g.updaters.push(dt => {
    if (!f.on) return false;
    const p = g.player, group = human.group;
    if (f.stay) return true;
    if (p.car) { f.car = p.car; group.visible = false; f.pos.copy(p.car.pos); return true; }
    if (f.car) { // step out on the passenger side, one behind the other
      const c = f.car, back = lead ? 1.4 : 0;
      f.pos.set(c.pos.x - Math.cos(c.heading) * 2.1 - Math.sin(c.heading) * back, 0, c.pos.z + Math.sin(c.heading) * 2.1 - Math.cos(c.heading) * back);
      f.car = null; group.visible = true;
    }
    const target = lead ? lead.pos : p.pos, dx = target.x - f.pos.x, dz = target.z - f.pos.z, d = Math.hypot(dx, dz);
    if (d > 60 || (p.inside && d > 13)) { f.pos.set(target.x - 1.2, 0, target.z - 1.2); pushOut(f.pos, 0.4); } // the player went through a door (or took a lift, indoors): so did they
    // Caught on a rail or a wall (they walk straight at whoever they follow): after three seconds of getting no closer, they catch up.
    if (d > gap + 3) { if (d < (f.best ?? Infinity) - 0.5) { f.best = d; f.bestAt = g.time; } else if (g.time - (f.bestAt ?? g.time) > 3) { f.pos.set(target.x - dx / d * (gap + 0.6), 0, target.z - dz / d * (gap + 0.6)); pushOut(f.pos, 0.4); f.best = undefined; } }
    else f.best = undefined;
    if (d > gap + 0.25) {
      const speed = runs && d > 6 ? 7.2 : pace, step = Math.min(speed * dt, d - gap);
      f.pos.x += dx / d * step; f.pos.z += dz / d * step;
      pushOut(f.pos, 0.4);
      human.set(speed > 5 ? 'run' : 'walk', speed > 5 ? 1 : speed / 1.5);
      group.rotation.y = Math.atan2(dx, dz);
    } else human.set('idle');
    group.position.set(f.pos.x, groundAt(f.pos.x, f.pos.z), f.pos.z);
    return true;
  });
  return f;
}

// One character hits another, for a scene: a swing, a flinch, and the wait for both to settle.
export async function punch(g, from, to, down = false) {
  const swing = from === g.player ? from.human : from;
  // Step in first: a punch thrown from across the room hits nothing.
  const fp = from === g.player ? from.pos : from.group.position, tp = to.group.position, dx = fp.x - tp.x, dz = fp.z - tp.z, d = Math.hypot(dx, dz);
  if (d > 1.15 && swing.state !== 'sit') {
    fp.x = tp.x + dx / d * 1.05; fp.z = tp.z + dz / d * 1.05;
    if (from === g.player) from.heading = Math.atan2(-dx, -dz); else from.group.rotation.y = Math.atan2(-dx, -dz);
    await g.wait(0.15);
  }
  swing.play(Math.random() < 0.5 ? 'cross' : 'jab', 'idle', 1.3);
  await g.wait(0.3);
  if (down) { to.after = null; to.set('down'); if (to.floorY !== undefined) to.group.position.y = to.floorY; }
  else if (to.state === 'sit') to.layer('nod', { once: true, speed: 0.6 }); // seated: the head snaps, the rest of him stays in the chair
  else to.play('hitHead', 'idle');
  await g.wait(0.9);
}
// Someone to be run down: a blip on the radar and the map, and an arrow over his head that shows through walls,
// both following him until `stop()` is called.
export function quarry(g, npc) {
  const blip = { x: npc.pos.x, z: npc.pos.z, color: '#ffd23f' };
  g.blips.push(blip);
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.6, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xffd23f, depthTest: false, transparent: true, opacity: 0.95 }));
  arrow.renderOrder = 6;
  g.track(arrow);
  let on = true;
  g.updaters.push(() => {
    if (!on) return false;
    blip.x = npc.pos.x; blip.z = npc.pos.z;
    const far = Math.hypot(npc.pos.x - g.player.pos.x, npc.pos.z - g.player.pos.z), k = 1 + far * 0.07; // bigger the farther he is, so it can be seen across a block
    arrow.scale.setScalar(k);
    arrow.position.set(npc.pos.x, npc.pos.y + 2.3 + k * 0.4 + Math.sin(g.time * 5) * 0.12, npc.pos.z); arrow.rotation.y = g.time * 2;
    return true;
  });
  return () => { on = false; g.untrack(arrow); const i = g.blips.indexOf(blip); if (i >= 0) g.blips.splice(i, 1); };
}
// Only fists for a while: for beatings that must not end in a shooting.
export function fistsOnly(g, on) { g.fistsOnly(on); }
// Wait until every one of these fighters is down.
export const allDown = (g, npcs) => g.until(() => npcs.every(n => n.dead || n.human.state === 'down'));

// A session with Dr. Vos in the interior set. Leaves the screen black; the caller sets up what follows.
export async function therapy(g, lines) {
  const { office } = g.places, p = g.player, night = g.night, { tony, melfi } = office.cast, T = tony.group.position, M = melfi.group.position;
  p.locked = true;
  await fade(g, 1, 1);
  if (p.car) p.car.speed = 0;
  p.hidden = true;
  g.setNight(0);
  tony.group.visible = melfi.group.visible = true;
  // Three ways of looking at it: the two of them across the rug, and each over the other's shoulder.
  const v = (x, y, z) => new THREE.Vector3(x, T.y + y, z), cx = (T.x + M.x) / 2;
  const wide = { pos: office.cam.clone(), look: office.look.clone() };
  const onTony = { pos: v(M.x - 0.5, 1.42, M.z + 1.25), look: v(T.x, 1.12, T.z) }, onMelfi = { pos: v(T.x + 0.5, 1.42, T.z + 1.25), look: v(M.x, 1.12, M.z) };
  const low = { pos: v(cx + 0.2, 0.85, T.z + 3.1), look: v(cx, 1, T.z) };
  g.cam.fixed = wide;
  await fade(g, 0, 1);
  await g.wait(0.8);
  let last = null, n = 0;
  for (const [who, text] of lines) {
    const a = who === TONY ? tony : who === MELFI ? melfi : null, other = a === tony ? melfi : tony;
    n++;
    // A new speaker is a new shot; a long silence, or a line of narration, goes back to the room.
    if (!a) g.cam.fixed = n % 2 ? wide : low;
    else if (a !== last) g.cam.fixed = a === tony ? onTony : onMelfi;
    else if (text.length > 110) g.cam.fixed = wide;
    last = a;
    if (a) {
      const loud = /!/.test(text), ask = /\?/.test(text), r = Math.random();
      const gesture = text.length < 16 ? null : loud ? 'say3' : ask ? (r < 0.6 ? 'say2' : 'say1') : r < 0.55 ? 'say1' : r < 0.8 ? 'say2' : null;
      if (gesture) a.layer(gesture); else if (/^\.\.\./.test(text)) a.layer('no', { once: true, speed: 0.5 });
      other.layer(r < 0.5 ? 'listen' : null);
    }
    await say(g, who, text);
    if (a) { a.layer(null); other.layer(null); if (!/\?$/.test(text) && Math.random() < 0.4) other.layer('nod', { once: true }); }
  }
  g.cam.fixed = wide;
  await g.wait(0.6);
  await fade(g, 1, 1);
  tony.layer(null); melfi.layer(null);
  g.cam.fixed = null;
  p.hidden = false;
  g.setNight(night);
}

// The blurred, swaying onset of a panic attack. Returns a function that ends it.
function panic(g) {
  const t0 = g.time;
  let on = true;
  g.updaters.push(() => {
    const t = g.time - t0;
    if (on) { g.hud.panic(Math.min(1, t / 3)); g.cam.sway = Math.min(1, t / 2); }
    return on;
  });
  return () => { on = false; g.hud.panic(0); g.cam.sway = 0; };
}

// A fireball, flying debris and a column of smoke, then a fire that burns until stop() is called.
export function explode(g, at) {
  g.sfx?.explosion();
  const group = new THREE.Group(), t0 = g.time, rnd = (a, b) => a + Math.random() * (b - a);
  group.position.set(at.x, groundAt(at.x, at.z), at.z);
  g.track(group);
  const ballGeo = new THREE.SphereGeometry(1, 10, 8), boxGeo = new THREE.BoxGeometry(1, 1, 1), parts = [];
  const add = (geo, mat, kind, life) => {
    const m = new THREE.Mesh(geo, mat);
    m.userData = { kind, life, born: 0, v: new THREE.Vector3() };
    group.add(m); parts.push(m);
    return m;
  };
  const glowMat = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i < 16; i++) {
    const m = add(ballGeo, glowMat(i % 3 ? 0xff8a30 : 0xffe08a), 'fire', rnd(1.1, 2));
    m.position.set(rnd(-6, 6), rnd(1, 4), rnd(-6, 6)); m.userData.v.set(rnd(-3, 3), rnd(5, 13), rnd(-3, 3));
  }
  for (let i = 0; i < 40; i++) {
    const m = add(boxGeo, new THREE.MeshLambertMaterial({ color: i % 2 ? 0x2a2422 : 0x6a3a22 }), 'debris', rnd(2, 3.5));
    m.scale.set(rnd(0.2, 0.9), rnd(0.2, 0.6), rnd(0.2, 0.9)); m.position.set(rnd(-5, 5), rnd(1, 4), rnd(-5, 5));
    m.userData.v.set(rnd(-16, 16), rnd(8, 24), rnd(-16, 16));
  }
  for (let i = 0; i < 12; i++) {
    const m = add(ballGeo, new THREE.MeshBasicMaterial({ color: 0x241f24, transparent: true, opacity: 0.55, depthWrite: false }), 'smoke', 1e9);
    m.position.set(rnd(-5, 5), rnd(2, 6), rnd(-5, 5)); m.userData.born = -i * 1.3; m.userData.v.set(rnd(-0.4, 0.4), rnd(2.2, 3.4), rnd(-0.4, 0.4));
  }
  for (let i = 0; i < 7; i++) { // the fire that stays
    const m = add(ballGeo, glowMat(i % 2 ? 0xff7a20 : 0xffc040, 0.75), 'flame', 1e9);
    m.position.set(rnd(-7, 7), 0.8, rnd(-6, 6)); m.userData.seed = rnd(0, 9);
  }
  const light = new THREE.PointLight(0xff8a30, 0, 140);
  light.position.set(0, 7, 0);
  group.add(light);
  g.hud.flash('#fff3d0', 0.9);
  let on = true;
  g.updaters.push(dt => {
    if (!on) return false;
    const t = g.time - t0;
    light.intensity = t < 0.4 ? 2500 : 420 + Math.sin(g.time * 17) * 110 + Math.sin(g.time * 7.3) * 80;
    g.cam.sway = Math.max(0, 1.6 - t * 1.4);
    for (const m of parts) {
      const u = m.userData, age = t - u.born;
      if (u.kind === 'fire') {
        m.visible = age < u.life;
        m.position.addScaledVector(u.v, dt); m.scale.setScalar(1.5 + age * 5); m.material.opacity = Math.max(0, 1 - age / u.life);
      } else if (u.kind === 'debris') {
        m.visible = age < u.life;
        u.v.y -= 26 * dt; m.position.addScaledVector(u.v, dt); m.rotation.x += dt * 6; m.rotation.z += dt * 4;
        if (m.position.y < 0.2) { m.position.y = 0.2; u.v.set(0, 0, 0); }
      } else if (u.kind === 'smoke') {
        const a = ((age % 16) + 16) % 16; // each puff rises, thins out and starts again
        m.visible = age > 0;
        m.position.y = 3 + a * u.v.y; m.position.x += u.v.x * dt; m.scale.setScalar(2.5 + a * 0.9); m.material.opacity = 0.55 * (1 - a / 16);
      } else m.scale.set(2.1, 3.4 + Math.sin(g.time * 9 + u.seed) * 1.1 + Math.sin(g.time * 23 + u.seed) * 0.5, 2.1);
    }
    return true;
  });
  return { stop() { on = false; g.cam.sway = 0; g.untrack(group); } };
}

// A column of smoke from a spot, until stop() is called.
export function smoke(g, at, height = 4) {
  const group = new THREE.Group(), geo = new THREE.SphereGeometry(1, 8, 6), puffs = [];
  group.position.set(at.x, groundAt(at.x, at.z) + height, at.z);
  g.track(group);
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x3a3438, transparent: true, opacity: 0.5, depthWrite: false }));
    m.userData = { phase: i * 1.1, drift: Math.random() - 0.5 };
    group.add(m); puffs.push(m);
  }
  let on = true;
  g.updaters.push(() => {
    if (!on) return false;
    for (const m of puffs) {
      const a = (g.time + m.userData.phase) % 10;
      m.position.set(m.userData.drift * a, a * 1.6, a * 0.3); m.scale.setScalar(0.7 + a * 0.45); m.material.opacity = 0.5 * (1 - a / 10);
    }
    return true;
  });
  return { stop() { on = false; g.untrack(group); } };
}

// Driving something that must arrive in one piece: three hard crashes and `reset` puts things back.
export function careful(g, label, failText, reset) {
  const p = g.player;
  let hits = 0, last = 0, on = true;
  g.updaters.push(() => {
    if (!on) return false;
    const speed = p.car ? Math.abs(p.car.speed) : 0;
    if (last > 9 && speed < last * 0.5) { hits++; g.hud.flash('#ff3b4a', 0.3); }
    last = speed;
    return true;
  });
  const meter = () => ` &nbsp; ${label} <b>${'●'.repeat(3 - Math.min(3, hits))}${'○'.repeat(Math.min(3, hits))}</b>`;
  return {
    stop() { on = false; },
    // Drive to `at`; `car`, if given, is the one that has to get there.
    async to(at, text, car) {
      for (;;) {
        const m = g.addMarker(at.x, at.z, 6);
        g.hud.objective(text + meter());
        await g.until(() => { g.hud.objective(text + meter()); return hits >= 3 || (p.car && (!car || p.car === car) && near(p.pos, m, 6.5) && Math.abs(p.car.speed) < 6); });
        g.removeMarker(m);
        g.hud.objective();
        if (hits < 3) return;
        g.spills = (g.spills || 0) + 1; // (the 'cargo' bonus goal counts these)
        p.locked = true;
        await fade(g, 1, 0.8);
        await say(g, '', failText);
        reset();
        hits = 0; last = 0;
        await fade(g, 0, 0.8);
        p.locked = false;
      }
    },
  };
}

// Go into the Pelican for a scene: the player reaches the car park, is taken through the door, and has to find
// whoever is waiting inside. `setup(club)` places them (the screen is black); `club.door` is a spot on the
// floor by the bar that stands in for the door the outdoor scenes were written around.
async function intoBing(g, text, setup, find = 'They are <b>inside</b>, by the bar.') {
  const { bing, bingRoom } = g.places, p = g.player;
  await reach(g, bing.door, text, { r: 4 });
  p.locked = true;
  await fade(g, 1, 0.5);
  if (p.car) { const car = p.car; g.leaveCar(); car.speed = 0; car.pos.set(bing.park.x, 0, bing.park.z); car.heading = bing.park.h; }
  g.sfx?.door();
  const club = { door: { x: bingRoom.inside.x - 4.2, y: bingRoom.y, z: bingRoom.inside.z - 5.4 }, park: bing.park };
  p.inside = g.places.doors.find(d => d.inside === bingRoom.inside);
  p.pos.set(bingRoom.inside.x, 0, bingRoom.inside.z); p.heading = g.cam.yaw = bingRoom.inside.h;
  g.cam.fixed = null;
  const before = new Set(g.tracked);
  setup(club);
  // Whoever is waiting sits at the bar, turned on a stool to face the room; a man with a gun out stays on his feet.
  let n = 0;
  for (const obj of g.tracked) {
    const who = obj.userData?.human;
    if (before.has(obj) || !who || !['idle', 'talk'].includes(who.state)) continue;
    const st = bingRoom.stools[n++];
    if (!st) break;
    who.group.position.set(st.x, st.y, st.z); who.group.rotation.y = SOUTH; who.floorY = bingRoom.y; who.set('sit');
  }
  await fade(g, 0, 0.5);
  p.locked = false;
  await reach(g, club.door, find, { r: 2.6, how: 'foot' });
  p.locked = true;
  return club;
}

// A scene inside the Pink Pelican. `arrange(room)` places the cast and returns them; `cam` names one of the room's cameras.
async function bingRoom(g, cam, arrange, play) {
  const room = g.places.bingRoom, p = g.player, night = g.night;
  p.locked = true;
  await fade(g, 1, 1);
  if (p.car) p.car.speed = 0;
  p.hidden = true;
  g.setNight(1);
  for (const a of room.ambient) a.group.visible = false;
  const cast = arrange(room);
  g.cam.fixed = room[cam];
  await fade(g, 0, 1);
  try { await play(cast); } finally { for (const a of room.ambient) a.group.visible = true; }
  await fade(g, 1, 1);
  dismiss(g, ...Object.values(cast));
  g.cam.fixed = null;
  p.hidden = false;
  g.setNight(night);
}

// A walk from here to there, through these points, at this pace; it resolves when he has arrived.
export function walkTo(g, who, pts, pace = 1.3) {
  return new Promise((resolve, reject) => {
    const pos = who.group.position, mine = who.walking = {}; let k = 0, last = g.time;   // a new walk (or `who.walking = null`) ends the one before it
    who.set('walk', pace / 1.4);
    g.until(() => {
      if (who.walking !== mine) return true;
      const to = pts[k], dx = to.x - pos.x, dz = to.z - pos.z, d = Math.hypot(dx, dz), dt = Math.min(0.1, g.time - last);
      last = g.time;
      if (d < 0.12) { k++; return k >= pts.length; }
      const step = Math.min(pace * dt, d);
      pos.x += dx / d * step; pos.z += dz / d * step; who.group.rotation.y = Math.atan2(dx, dz);
      return false;
    }).then(() => { if (who.walking === mine) { who.walking = null; who.set('idle'); } resolve(); }, reject);
  });
}
// The ways of looking at the bed in Leo's room: the room from the door, the man in the bed, whoever is standing over
// him, his wife in her chair, and the door from the bed.
const wardCams = g => {
  const w = g.places.wardRoom, b = w.bed, y = b.y - 0.95, v = (x, yy, z) => new THREE.Vector3(x, y + yy, z);
  return { wide: w.cam, jackie: { pos: v(b.x + 1.6, 1.35, b.z + 1.5), look: v(b.x - 0.7, 1, b.z) }, tony: { pos: v(b.x - 1.6, 1.2, b.z - 0.1), look: v(b.x + 0.5, 1.5, b.z + 1.5) },
    rosalie: { pos: v(b.x + 1.4, 1.4, b.z + 0.7), look: v(w.chair.x, 1.15, w.chair.z) }, door: { pos: v(b.x + 0.4, 1.7, b.z - 1.6), look: v(w.inside.x, 1.25, w.inside.z + 0.6) }, floor: y };
};
// Up to Leo's room on foot: in at the front of the hospital, the desk (if `ask` gives the exchange to have there), the
// lift, the corridor, his door. It ends with the player standing in the room, ready for the scene to begin.
async function intoWard(g, ask, text = 'Go <b>in</b>.') {
  const p = g.player, { wardRoom } = g.places, LOBBY = g.places.rooms.HOSPITAL, HALL = g.places.rooms.WARDHALL, door = g.places.doors.find(d => d.inside === LOBBY.inside);
  const inHall = () => Math.abs(p.pos.z - HALL.Z) < 4, inHis = () => Math.abs(p.pos.z - (wardRoom.inside.z - 3.2)) < 5.5;
  const hop = async (words, from, to, done) => { // a marker at a lift or a door; F there does it too
    g.hud.objective(words);
    const m = g.addMarker(from.x, from.z, 1.3);
    await g.until(() => near(p.pos, from, 1.4) || done());
    g.removeMarker(m); g.hud.objective();
    if (!done()) { p.locked = true; await fade(g, 1, 0.35); g.sfx?.door(); p.pos.set(to.x, 0, to.z); p.heading = g.cam.yaw = to.h; await fade(g, 0, 0.35); p.locked = false; }
  };
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  await reach(g, door.outside, text, { r: 1.8, how: 'foot' });
  await enter(g, LOBBY);
  if (ask) {
    await reach(g, LOBBY.desk, 'Find the <b>information desk</b>.', { r: 1.4, how: 'foot' });
    p.locked = true; p.heading = NORTH;
    g.cam.fixed = inRoom(LOBBY, [3.2, 0.8], [-0.9, -3.2], 1.6, 1.3).cam;
    await talk(g, ask(LOBBY.clerk));
    g.cam.fixed = null; p.locked = false;
  }
  await hop('Find the <b>lifts</b>: the blue line leads to them.', LOBBY.lifts, HALL.lift, () => inHall() || inHis());
  if (!inHis()) await hop('Find <b>room 412</b>, at the far end of the corridor.', HALL.his, { x: wardRoom.inside.x, z: wardRoom.inside.z + 0.6, h: Math.PI }, inHis);
}
// Down again: he is standing by the lifts in the lobby (the screen should be black), and walks out when he likes.
function downToLobby(g) {
  const p = g.player, LOBBY = g.places.rooms.HOSPITAL;
  p.inside = g.places.doors.find(d => d.inside === LOBBY.inside);
  p.pos.set(LOBBY.lifts.x, 0, LOBBY.lifts.z + 0.6); p.heading = g.cam.yaw = SOUTH; g.cam.pitch = 0.2;
  g.cam.fixed = null;
  return LOBBY;
}
// Or straight out to the pavement, for a scene that is waiting there.
function outOfHospital(g) {
  const p = g.player, door = p.inside;
  for (const h of door?.hide || []) h.group.visible = true;
  p.inside = null;
}
// ----- An evening out (a side job, offered at the pink ring between missions). She is waiting at her door; he takes
// her somewhere, they walk and talk, he drives her home. It costs what an evening costs, and he feels better for it.
// `k` is how many evenings there have been: the place and the talk go round. Every line is written for the game. -----
const IRINA = 'Katya';
export async function evening(g, her, home, k) {
  const p = g.player, { pier, rideland, cafe } = g.places, COST = 150, VIOLET = 0x9b6bff, tag = '<span style="color:#b79bff">Side job · Katya</span> &nbsp; ';
  const plans = [
    { name: 'the <b>pier</b>', drive: pier.start, walk: pier.end, card: 'The pier', lines: [
      [IRINA, 'When I was small I thought the sea was the same sea everywhere. One sea. You could walk in at home and walk out here.', her],
      [TONY, 'You would have been walking a long time.', p],
      [IRINA, 'I had time. Now I have a man who looks at his watch on a pier.', her],
      [TONY, 'I am not looking at it. ...I am not looking at it now.', p]] },
    { name: '<b>Funland</b>', drive: rideland.kerb, walk: spot(rideland.wheel, -6, -4), card: 'Funland', lines: [
      [IRINA, 'You will not go on the wheel. A man like you, and the wheel is too much.', her],
      [TONY, 'I went on it when I was nine. It stopped at the top for twenty minutes. I have been on it.', p],
      [IRINA, 'Then win me the bear. The big one, with the stupid face.', her],
      [TONY, 'The big one is nailed down. I know the man who nails it.', p]] },
    { name: '<b>Bean Scene</b>', drive: cafe.kerb, walk: spot(cafe.door, 0, 1.2), card: 'Bean Scene', lines: [
      [IRINA, 'Four dollars for this. In my country four dollars is the coffee, the cup, and the woman who washes it.', her],
      [TONY, 'You sound like Augie.', p],
      [IRINA, 'Who is Augie? You never tell me who anybody is.', her],
      [TONY, 'That is the nicest thing I do for you.', p]] },
  ], plan = plans[k % plans.length];
  let f = null;
  p.locked = true;
  her.group.rotation.y = toward(her.group.position, p.pos); p.heading = toward(p.pos, her.group.position);
  frame(g, p.pos, her.group.position, { dist: 4 });
  try {
    if (g.cash < COST) {
      await talk(g, [[IRINA, 'You come to my door with empty pockets? Go and be a big man somewhere first. Then come.', her]]);
      return false;
    }
    await talk(g, [
      [IRINA, ['You said seven. It is a quarter to eight. I counted.', 'So he remembers where I live.', 'I put the dress on an hour ago. Look at it, at least.'][k % 3], her],
      [TONY, ['I am here now. Where do you want to go?', 'I remember. Get your coat.', 'I am looking. Come on, I have the car.'][k % 3], p],
    ]);
    g.cam.fixed = null; p.locked = false;
    g.addMoney(-COST);
    f = follower(g, her, { pace: 3.2 });
    g.hud.card('An evening out', plan.card); g.wait(3).then(() => g.hud.card()).catch(() => {});
    if (!p.car) { g.hud.objective(tag + 'Get in the <b>car</b> with her.'); await g.until(() => p.car); }
    await reach(g, plan.drive, `${tag}Take her to ${plan.name}.`, { how: 'car', r: 7, color: VIOLET });
    await reach(g, plan.walk, tag + 'Walk with her.', { r: 2.6, how: 'foot', color: VIOLET });
    p.locked = true;
    f.stay = true;
    const side = spot(p.pos, 1.3, 0.3);
    her.group.position.set(side.x, groundAt(side.x, side.z), side.z); her.group.rotation.y = toward(side, p.pos); her.set('idle'); f.pos.set(side.x, 0, side.z);
    p.heading = toward(p.pos, side);
    frame(g, p.pos, side, { dist: 4.2, side: -1 });
    await talk(g, plan.lines);
    g.cam.fixed = null; p.locked = false; f.stay = false;
    await reach(g, home, tag + 'Drive her <b>home</b>.', { how: 'car', r: 7, color: VIOLET });
    p.locked = true;
    if (p.car) { p.car.speed = 0; g.leaveCar(); }
    await g.wait(0.8);
    frame(g, p.pos, her.group.position, { dist: 4 });
    await talk(g, [
      [IRINA, ['Next time, seven means seven.', 'It was a good night. Do not look so surprised.', 'Call me. Before the week is out, not after.'][k % 3], her],
      [TONY, ['Seven.', 'I am not surprised. I am tired.', 'I will call.'][k % 3], p],
    ]);
    p.health = 100; g.hud.health(100);
    await say(g, '', 'For an hour or two nobody had asked him for anything. He felt it in his shoulders all the way home.', 4.2);
    return true;
  } finally { if (f) f.on = false; g.cam.fixed = null; p.locked = false; g.hud.objective(); g.hud.card(); }
}

// To the office on his own wheels and in at the door: a session is somewhere he goes, not somewhere he finds himself.
async function toMelfi(g, text = "Thursday. Drive to <b>Dr. Vos's office</b>.") {
  const { melfi } = g.places, p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");
  p.locked = false; g.cam.fixed = null;
  await reach(g, melfi.kerb, text, { r: 8 }); // (the kerb, a car's width wide: in at the wheel or up on foot, either one ends the drive)
  await reach(g, office.outside, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });
}
// After a scene in the Pelican he is still in the Pelican: on his feet by the crew's table, the car outside where he left it.
function stayInBing(g, park) {
  const { bingRoom } = g.places, p = g.player;
  if (p.car) { const car = p.car; g.leaveCar(); car.speed = 0; if (park) { car.pos.set(park.x, 0, park.z); car.heading = park.h ?? car.heading; } }
  p.inside = g.places.doors.find(d => d.inside === bingRoom.inside);
  p.pos.set(bingRoom.table.x + 2.9, 0, bingRoom.table.z - 1.3); p.heading = g.cam.yaw = WEST; g.cam.pitch = 0.2;
  g.cam.fixed = null;
}
// A scene in a room other than the Pelican (the hospital ward): the room gives its own camera.
export async function roomScene(g, room, arrange, play, { night: dark = 0 } = {}) {
  const p = g.player, night = g.night;
  p.locked = true;
  await fade(g, 1, 1);
  if (p.car) p.car.speed = 0;
  p.hidden = true;
  g.setNight(dark);
  for (const a of room.ambient || []) a.group.visible = false; // whoever lives there steps out for the scene
  const cast = arrange(room);
  g.cam.fixed = room.cam;
  await fade(g, 0, 1);
  try { await play(cast); } finally { for (const a of room.ambient || []) a.group.visible = true; }
  await fade(g, 1, 1);
  dismiss(g, ...Object.values(cast));
  g.cam.fixed = null;
  p.hidden = false;
  g.setNight(night);
}
// Through a door on foot, and free to walk about inside: the room's own people are there, and whoever the mission adds.
export async function enter(g, room, by = null) { // (by: a particular door of a room with two, such as the back door at home)
  const p = g.player;
  p.locked = true;
  await fade(g, 1, 0.45);
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  g.sfx?.door();
  const door = by || g.places.doors.filter(d => d.inside === room.inside).sort((a, b) => Math.hypot(a.outside.x - p.pos.x, a.outside.z - p.pos.z) - Math.hypot(b.outside.x - p.pos.x, b.outside.z - p.pos.z))[0]
    || { inside: room.inside, outside: { x: p.pos.x, z: p.pos.z, h: p.heading + Math.PI }, name: 'the house' }; // a house of somebody's own: its door is wherever he came in // several shops share a room: the door he is standing at
  for (const h of door.hide || []) h.group.visible = false;
  p.inside = door;
  const at = by ? by.inside : room.inside;
  p.pos.set(at.x, 0, at.z); p.heading = g.cam.yaw = at.h;
  g.cam.fixed = null;
  await fade(g, 0, 0.45);
  p.locked = false;
  return door;
}
// And out again, onto the step outside (unless the player has already walked out by himself).
export async function leave(g, by = null) {
  const p = g.player, door = p.inside, out = (by || door)?.outside;
  if (!door) return;
  p.locked = true;
  await fade(g, 1, 0.45);
  g.sfx?.door();
  for (const h of door.hide || []) h.group.visible = true;
  p.inside = null;
  p.pos.set(out.x, 0, out.z); p.heading = g.cam.yaw = out.h;
  await fade(g, 0, 0.45);
  p.locked = false;
}
// One of the rooms behind the shop doors, with a camera: `from` and `to` are [x, z] in room coordinates.
export function inRoom(q, from, to, height = 1.6, lift = 1.1) {
  return { ...q, cam: { pos: new THREE.Vector3(q.X + from[0], q.Y + height, q.Z + from[1]), look: new THREE.Vector3(q.X + to[0], q.Y + lift, q.Z + to[1]) } };
}
// A spot inside such a room, with the room's floor height.
export const roomSpot = (q, x, z) => ({ x: q.X + x, y: q.Y, z: q.Z + z });
// Someone lying in a bed: the fall of the death clip, played through to its last frame.
export function lying(g, look, at, heading) {
  const a = actor(g, look, at, heading, 'down');
  a.mixer.update(4);
  return a;
}

// Put Nico back at home in his own body, by day, with his car in the drive. The screen should be black.
function homeAsTony(g, tony) {
  const { home } = g.places, p = g.player;
  if (p.car) g.leaveCar();
  outdoors(g);
  if (tony && p.human !== tony) { const other = p.human; g.setPlayer(tony); g.scene.remove(other.group); }
  g.tonyCar.pos.set(home.car.x, 0, home.car.z); g.tonyCar.heading = home.car.h; g.tonyCar.speed = 0;
  g.setNight(0);
  p.pos.set(home.wake.x, 0, home.wake.z);
  g.cam.fixed = null; g.cam.yaw = p.heading = 0;
}

// ========== Episode Six: Pax Soprana ==========
// Sergio is boss, and squeezes. Nico has to make him generous without being seen to. Follows the plot of the
// sixth episode; every line is written for the game.

const JIMMY = 'Sonny Gallo', LARRY = 'Ernie Boots', RAYMOND = 'Walter Pino', SAMMY = 'Dom Sasso', RUSTY = 'Dusty Kilbane', JOHNNY = 'Aldo Ferro';
// Step into somebody else's shoes for a mission.
function asOther(g, look, at, heading) {
  const p = g.player;
  if (p.car) g.leaveCar();
  const who = makeLook(look);
  g.setPlayer(who);
  place(g, at, heading);
  return who;
}
// A passer-by with a part in it.
function extraAt(g, at, heading, state = 'idle', look = randomPedLook()) {
  const who = makeHuman(look);
  who.group.position.set(at.x, at.y ?? groundAt(at.x, at.z), at.z); who.group.rotation.y = heading; who.set(state);
  g.track(who.group);
  return who;
}
// A mission's crowd arrives all at once. Their skins go first, six a second, so a game jumped straight to it does not paint them all in one frame,
// or in a row of long frames (the dips in 8-9).
async function paintCast(g, looks, gap = 0.16) { for (const look of looks) if (paintLook(look)) await g.wait(gap); }
// A car a mission puts somewhere; it is cleared away with the mission.
function propCar(g, at, heading, color, kind = 'sedan') {
  // Whatever is already standing in that space (his own car, left there by an earlier job) is rolled into the next one.
  for (const o of g.cars) if (!o.nav && o !== g.player.car && Math.hypot(o.pos.x - at.x, o.pos.z - at.z) < 4) { o.pos.x += Math.cos(heading) * 3.4; o.pos.z -= Math.sin(heading) * 3.4; o.speed = 0; o.sync?.(); }
  const car = g.spawnCar(at.x, at.z, heading, color, kind);
  car.driverless = true; car.mission = true; car.speed = 0;
  return car;
}
const between = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
// Walk out of the room the player is in: a marker at its door, and then the street.
export async function walkOut(g, room, text, by = null) {
  const p = g.player, at = by ? by.inside : room.inside;
  g.hud.objective(text);
  const m = g.addMarker(at.x, at.z, 1.5);
  await g.until(() => !p.inside || near(p.pos, at, 1.9));
  g.removeMarker(m);
  g.hud.objective();
  await leave(g, by);
}

// ---------- 1. Starter Motor ----------
// Dr. Vos's car will not start. Nico knows a man.

async function starterMotor(g) {
  const { melfi, bodyshop } = g.places, p = g.player, SHOP = g.places.rooms.BODYSHOP;
  const office = g.places.doors.find(d => d.name === "Dr. Vos's office"), space = { x: melfi.park.x - 14, z: melfi.park.z - 3 };

  await g.wait(1);
  g.hud.card('Starter Motor', "Dr. Vos's office");
  await say(g, '', "Thursday, four o'clock. Nico had begun to look forward to Thursdays, which was the part that worried him.");
  g.hud.card();
  const hers = propCar(g, space, EAST, 0x8a1c2a); // it is in its space when he arrives
  await reach(g, melfi.kerb, "Drive to <b>Dr. Vos's office</b>.");
  await reach(g, office.outside, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });
  await therapy(g, [
    [MELFI, 'You are quiet today.'],
    [TONY, 'The pills work. I do not fall down. I also do not feel like doing anything else. With my wife. You follow me.'],
    [MELFI, 'That is a known effect. We can look at the dose.'],
    [TONY, 'My uncle is the boss now. I made him the boss. He is sixty-nine and he is taxing everybody like it is his last week on earth.'],
    [MELFI, 'And you cannot tell him to stop.'],
    [TONY, 'I can tell him. He has to think he thought of it. That is the whole job, with him. With everybody.'],
    [MELFI, 'Who does that for you?'],
    [TONY, '...You, I guess. Thursdays.'],
  ]);
  // Outside, afterwards: the car park, and a starter that only clicks.
  if (p.car) g.leaveCar();
  place(g, spot(space, 1.2, -3.4), SOUTH);
  const doc = actor(g, 'melfi', spot(space, 3.2, -1.9), WEST);
  shot(g, spot(space, 7.4, -5.2), spot(space, 2, -2.2), 1.6, 1.2);
  await fade(g, 0, 1);
  for (let n = 0; n < 3; n++) { g.sfx?.click(); await g.wait(0.6); }
  await talk(g, [
    [MELFI, 'Come on. Not tonight.', doc],
    [TONY, 'That is your starter. Hear it? It clicks, it does not turn.', p],
    [MELFI, 'Thank you. I will call the auto club.', doc],
    [TONY, 'I know a guy. It would be done by morning.', p],
    [MELFI, 'I am sure you do. Good night, Nicholas.', doc],
  ]);
  await fade(g, 1, 1);
  dismiss(g, doc);
  g.setNight(1);
  await say(g, '', 'The auto club said two hours. She took a taxi, and left the car where it was. Nico sat in his own until the street was empty.');
  await phone(g, PUSSY, 'A starter for a German sedan, tonight? Bring it round. I do not ask whose.');
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await wantCar(g, hers, "Get in <b>Dr. Vos's car</b>, the dark red sedan.");
  hers.driverless = false;
  g.hud.objective();
  await say(g, '', 'It caught on the fourth try.', 2.2);
  const back = at => () => { if (p.car) g.leaveCar(); hers.pos.set(at.x, 0, at.z); hers.heading = at.h ?? EAST; hers.speed = 0; g.enterCar(hers); };
  const out = careful(g, 'Her car', 'She would see a dent before she noticed that it started. He took it back and began again.', back(space));
  await out.to(bodyshop.kerb, '<b>Drive</b> it to the body shop. Not a mark on it.', hers);
  out.stop();
  const pussy = actor(g, 'pussy', roomSpot(SHOP, -0.2, -1.2), EAST);
  await reach(g, g.places.doors.find(d => d.inside === SHOP.inside).outside, 'Go <b>in</b>. Mo is waiting.', { r: 1.8, how: 'foot' });
  await enter(g, SHOP);
  await reach(g, roomSpot(SHOP, 1.7, -1.2), 'Find <b>Mo</b>, by the lift.', { r: 1.5, how: 'foot' });
  p.locked = true;
  p.pos.set(SHOP.X + 1.7, 0, SHOP.Z - 1.2); p.heading = WEST;
  g.cam.fixed = inRoom(SHOP, [1.2, 2.6], [0.7, -1.2], 1.6, 1.25).cam;
  await talk(g, [
    [PUSSY, "A doctor's car. What happened, you ran her over and feel bad?", pussy],
    [TONY, 'She is a friend. The starter is gone. A new one, tonight, and it goes back where it was before she is up.', p],
    [PUSSY, 'And the bill goes to who?', pussy],
    [TONY, 'There is no bill. There is no you. It was the fairies.', p],
    [PUSSY, 'The fairies do nice work. Go and get a coffee. Two hours.', pussy],
  ]);
  await fade(g, 1, 1);
  await say(g, '', 'By four in the morning it turned over like the day it was built.');
  dismiss(g, pussy);
  g.cam.fixed = null;
  await leave(g);
  await wantCar(g, hers, "Get in <b>Dr. Vos's car</b>.");
  const home = careful(g, 'Her car', 'A scrape down the door would take some explaining. He went back to Mo and they did it again.', back(bodyshop.kerb));
  await home.to(space, '<b>Drive</b> it back and put it in her space. Exactly as it was.', hers);
  home.stop();
  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'In the morning it started on the first turn. On the passenger seat was the old starter, in a paper bag, and no note. She sat for a while with her hands on the wheel.');
  g.removeCar(hers);
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. Sergio's Week ----------
// Played as Joey Finelli. A card game that never paid, and a dealer who sold to the wrong boy.

async function juniorsWeek(g) {
  const { diner, motel, park, bridge } = g.places, p = g.player, tony = p.human, DINER = g.places.rooms.DINER, ROOM = g.places.rooms.CARDROOM;

  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'Sergio Bellacosta had been boss for nine days, and he wanted it noticed.');
  asOther(g, 'mikey', between(diner.kerb, diner.door, 0.4), toward(diner.kerb, diner.door));
  await playing(g, 'Joey Finelli', "Sergio's driver. You play him in this one");
  const car = propCar(g, diner.kerb, diner.kerb.h, 0x16161c);
  g.cam.fixed = null;
  g.hud.fade(0, 1.2);
  await titleCard(g, "Sergio's Week", 'The luncheonette');
  p.locked = false;
  await reach(g, diner.door, 'Go <b>in</b>. Mr. Bellacosta does not like to wait.', { r: 1.8, how: 'foot' });
  await roomScene(g, inRoom(DINER, [2.9, 4.5], [5.3, 1.5], 1.5, 1.1), q => ({
    junior: actor(g, 'junior', roomSpot(q, 5.1, 1.3), SOUTH, 'sit'),
    mikey: actor(g, 'mikey', roomSpot(q, 3.7, 2.5), EAST),
  }), async cast => {
    await talk(g, [
      [JUNIOR, 'Two things. I want them done so that people talk about it.', cast.junior],
      [JUNIOR, "Dom Sasso has a card game at the motor lodge, room six. It is Sonny Gallo's game. Four years, and not one envelope has come to this table.", cast.junior],
      [MIKEY, 'Leo let it go. He liked Sonny.', cast.mikey],
      [JUNIOR, "Leo is dead. Go and take tonight's pot, and break something on your way out.", cast.junior],
      [JUNIOR, 'The second. My tailor. Forty years that man has done my trousers. His grandson bought something off a mutt called Dusty Kilbane and went off the bridge. Fourteen years old.', cast.junior],
      [MIKEY, 'You want Dusty spoken to.', cast.mikey],
      [JUNIOR, 'I want Dusty to see what the boy saw. Same bridge.', cast.junior],
    ]);
    await say(g, '', 'He waited for dark, because card games do.');
  });
  g.setNight(1);
  place(g, diner.door, toward(diner.door, diner.kerb));
  // Room six: five at the table, the mattresses against the wall.
  const sammy = actor(g, 'sammy', ROOM.seats[2], ROOM.seats[2].h, 'sit');
  const players = [0, 1, 3, 4].map(n => extraAt(g, ROOM.seats[n], ROOM.seats[n].h, 'sit', { ...randomPedLook(), body: 'male' }));
  await fade(g, 0, 1);
  p.locked = false;
  g.hud.objective('Get in the <b>car</b>.');
  await g.until(() => p.car);
  await reach(g, motel.kerb, '<b>Drive</b> to the motor lodge.', { how: 'car', r: 7 });
  await reach(g, motel.room, 'Room six, the middle door. <b>Go in.</b>', { r: 1.6, how: 'foot' });
  await enter(g, ROOM);
  p.locked = true;
  g.cam.fixed = inRoom(ROOM, [3.2, 2.9], [-0.4, -0.6], 1.9, 0.9).cam;
  await talk(g, [
    [SAMMY, 'Private game, pal. Whoever you are looking for is in another room.', sammy],
    [MIKEY, 'I am looking for four years of envelopes. Mr. Bellacosta sends his regards, and asks why he had to send them.', p],
    [SAMMY, "This is Sonny's game. You go and talk to Sonny.", sammy],
    [MIKEY, 'I am talking to the table.', p],
  ]);
  g.cam.fixed = null;
  g.noHeat = true;
  fistsOnly(g, true);
  for (const h of [sammy, players[0], players[3]]) { h.after = null; h.set('crouch'); }
  const foes = [players[1], players[2]].map(h => { h.set('idle'); return g.makeEnemy(h, { health: 60, damage: 7, cash: 0 }); });
  p.locked = false;
  g.hud.objective('Two of them get up. <b>Put them down.</b>');
  await g.until(() => foes.every(n => n.dead));
  await reach(g, ROOM.pot, 'Scoop up the <b>pot</b>.', { r: 1.3, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, ROOM.table);
  p.human.play('pickup', 'idle');
  await g.wait(1);
  g.sfx?.cash();
  await talk(g, [
    [MIKEY, 'Tell Sonny the game is still his. It has a partner now.', p],
    [SAMMY, 'He is going to go to Nico with this.', sammy],
    [MIKEY, 'Good. Let him.', p],
  ]);
  fistsOnly(g, false);
  p.locked = false;
  await walkOut(g, ROOM, 'Eleven thousand and change. <b>Go.</b>');
  dismiss(g, sammy, ...players);

  // Dusty Kilbane, by the pond in the park.
  const lair = spot(park.pond, 4, 2.5), rusty = actor(g, 'rusty', lair, WEST, 'talk'), buyer = extraAt(g, spot(lair, -1.4, 0.2), EAST);
  g.hud.objective('Get in the <b>car</b>.');
  await g.until(() => p.car);
  g.hud.objective('<b>Drive</b> to the park. Dusty Kilbane sells by the pond.');
  const mk = g.addMarker(park.kerb.x, park.kerb.z, 6);
  await g.until(() => near(p.pos, lair, 38) || near(p.pos, park.kerb, 8));
  g.removeMarker(mk);
  const runner = g.addNpc(rusty, { health: 400, ai: 'flee', cash: 0, stays: true });
  runner.threat = p.pos.clone();
  const found = quarry(g, runner);
  fistsOnly(g, true);
  say(g, '', 'He knew the car. He was running before it stopped.', 3).catch(() => {});
  g.hud.objective('He has seen the car. <b>Chase down</b> Dusty Kilbane: follow the <b>yellow arrow</b>.');
  await g.until(() => runner.health < 400 || runner.dead || (p.car && near(p.pos, runner.pos, 2.6) && Math.abs(p.car.speed) > 3));
  found();
  g.hud.objective();
  g.removeNpc(rusty);
  fistsOnly(g, false);
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  rusty.after = null; rusty.set('idle');
  approach(g, rusty, 1.6);
  frame(g, p.pos, rusty.group.position, { dist: 4 });
  await talk(g, [
    [RUSTY, 'I got money! Eleven hundred, in my sock! Take it!', rusty],
    [MIKEY, 'Keep it. You are going for a drive.', p],
  ]);
  await fade(g, 1, 0.8);
  rusty.group.visible = false;
  dismiss(g, buyer);
  car.pos.set(p.pos.x + 2.4, 0, p.pos.z); car.speed = 0;
  g.enterCar(car);
  g.cam.fixed = null;
  await say(g, '', 'He went in the trunk, which was not what Dusty had hoped a drive would mean.');
  await fade(g, 0, 0.8);
  p.locked = false;
  await reach(g, bridge.mid, '<b>Drive</b> to the middle of the bridge.', { how: 'car', r: 7 });
  p.locked = true;
  const m = bridge.mid, rail = { x: m.x - 4, z: m.rail };
  await cut(g, () => {
    car.speed = 0; g.leaveCar();
    car.pos.set(m.x, 0, m.z); car.heading = WEST; car.sync?.();
    place(g, { x: rail.x - 1.5, z: rail.z - 0.3 }, EAST);
    rusty.group.position.set(rail.x, m.y, rail.z); rusty.group.rotation.y = WEST; rusty.group.visible = true; rusty.set('idle');
    shot(g, { x: rail.x - 5.5, z: rail.z - 3.4 }, { x: rail.x - 0.6, z: rail.z }, 1.6, 1.3);
  });
  await talk(g, [
    [RUSTY, 'It was a dime bag! I never knew the kid. I never even saw his face!', rusty],
    [MIKEY, "Mr. Bellacosta's tailor saw it. He measured the boy for his confirmation suit.", p],
    [RUSTY, 'Tell him I am sorry. Tell him I will pay. Whatever he wants, I...', rusty],
  ]);
  p.human.play('cross', 'idle', 1.2);
  await g.wait(0.3);
  g.sfx?.scream();
  const t0 = g.time, side = Math.sign(m.rail - m.z) || 1;
  g.updaters.push(() => {
    const t = g.time - t0, at = rusty.group.position;
    at.z = rail.z + side * Math.min(2.6, t * 3.2);
    at.y = m.y + 1.5 * Math.min(1, t * 2.4) - Math.max(0, t - 0.4) ** 2 * 9;
    rusty.group.rotation.x = -t * 2.2;
    if (at.y > -1.5) return true;
    rusty.group.visible = false;
    return false;
  });
  await g.wait(1.8);
  await say(g, '', 'It is a long way down from the middle of the bridge. Joey counted to four, and then went to find a sandwich.');
  await fade(g, 1, 1);
  dismiss(g, rusty);
  g.removeCar(car);
  g.noHeat = false;
  g.pardon();
  homeAsTony(g, tony);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Sergio is pleased');
}

// ---------- 3. Complaints ----------
// Three captains at the bar, a napkin with a number on it, and a man from New York at the end of the pier.

async function complaints(g) {
  const { bing, bingRoom: club, hesh, pier } = g.places, p = g.player, FNOTE = g.places.rooms.FNOTE;
  let jimmy, larry, ray;

  await g.wait(1);
  g.hud.card('Complaints', 'The Pink Pelican');
  await phone(g, SILVIO, 'You should come in. I have three captains at my bar and not one of them is drinking.');
  g.hud.card();
  const room = await intoBing(g, 'Drive to the <b>Pink Pelican</b>.', c => {
    jimmy = actor(g, 'jimmy', spot(c.door, 2.2, -1.2), WEST); larry = actor(g, 'larry', spot(c.door, 0.8, -2.2), SOUTH); ray = actor(g, 'raymond', spot(c.door, -0.8, -2.2), SOUTH);
  });
  await cut(g, () => {
    place(g, room.door, NORTH, bing.park);
    frame(g, p.pos, larry.group.position, { dist: 5 });
  }, 0.4);
  await talk(g, [
    [JIMMY, 'Joey Finelli walked into my card game last night and walked out with the table. Four years I have had that game.', jimmy],
    [LARRY, 'And he put a kid off the bridge. A dealer, fine, nobody cries. But in front of God and the traffic?', larry],
    [RAYMOND, "Leo never reached into a man's pocket. Your uncle has both hands in mine.", ray],
    [TONY, 'He is the boss. You all said yes. I stood there and watched you say it.', p],
    [JIMMY, 'We said yes because you said to.', jimmy],
    [TONY, '...I will talk to him. Nobody does anything. Nobody says a word outside this room.', p],
  ]);
  g.cam.fixed = null;
  p.locked = false;
  await phone(g, HESH, 'Nicholas. Your uncle sent a boy to my house with a number written on a napkin. Come and look at the napkin.');
  await walkOut(g, club, 'Go out to the <b>car</b>.');
  dismiss(g, jimmy, larry, ray);

  const hs = actor(g, 'hesh', roomSpot(FNOTE, -4.5, 2.6), SOUTH, 'sit');
  await reach(g, hesh.kerb, 'Drive to <b>Low Tide Records</b>.');
  await reach(g, g.places.doors.find(d => d.inside === FNOTE.inside).outside, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });
  await enter(g, FNOTE);
  await reach(g, roomSpot(FNOTE, -4.5, 4.1), 'Find <b>Morty</b>. He is on the sofa.', { r: 1.4, how: 'foot' });
  p.locked = true;
  p.pos.set(FNOTE.X - 4.5, 0, FNOTE.Z + 4.15); p.heading = NORTH;
  g.cam.fixed = inRoom(FNOTE, [-0.9, 3.4], [-4.5, 3.2], 1.5, 1.05).cam;
  await talk(g, [
    [HESH, 'Five hundred thousand, back tax. And two points a week on everything I lend, from now until one of us is dead. He is seventy, so he likes his odds.', hs],
    [TONY, "You were my father's friend. You never paid Leo a dime.", p],
    [HESH, 'I paid your father in advice. He thought it was cheap at the price. I can pay this. That is not the point. If I pay it, next year there is another napkin.', hs],
    [TONY, 'If I go at him, he digs in. Somebody he looks up to has to say it over lunch, like it is nothing.', p],
    [HESH, 'New York.', hs],
    [TONY, 'New York.', p],
  ]);
  g.cam.fixed = null;
  p.locked = false;
  await walkOut(g, FNOTE, 'Go back out to the <b>car</b>.');
  dismiss(g, hs);
  await phone(g, JOHNNY, 'Nicholas. The fishing pier, the far end of it. One hour. And come by yourself: I mean by yourself.');
  g.hud.objective('Get in the <b>car</b>.');
  await g.until(() => p.car);
  // Two men in a grey sedan who do not talk to each other.
  const mine = p.car, unit = propCar(g, { x: mine.pos.x - Math.sin(mine.heading) * 34, z: mine.pos.z - Math.cos(mine.heading) * 34 }, mine.heading, 0x8d8a8e);
  dispatch(g, unit, unit.pos, p.pos, 15); unit.nav.goal = p.pos;
  const blip = { x: unit.pos.x, z: unit.pos.z, color: '#ff3b4a' }; g.blips.push(blip);
  let clear = 0;
  g.updaters.push(dt => {
    if (!g.blips.includes(blip)) return false;
    blip.x = unit.pos.x; blip.z = unit.pos.z;
    clear = Math.hypot(unit.pos.x - p.pos.x, unit.pos.z - p.pos.z) > 150 ? clear + dt : 0;
    return true;
  });
  await say(g, TONY, 'Grey sedan. Two men who do not talk to each other. Federal.', 3);
  g.hud.objective('<b>Drive.</b> Lose the grey sedan before you go anywhere near the pier.');
  await g.until(() => clear > 2.5);
  g.blips.splice(g.blips.indexOf(blip), 1);
  g.removeCar(unit);
  const john = actor(g, 'johnnysack', spot(pier.end, 0, 0.9), NORTH);
  await reach(g, pier.start, '<b>Drive</b> to the pier.', { how: 'car', r: 7 });
  await reach(g, pier.end, 'Walk out to <b>Aldo Ferro</b>, at the far end.', { r: 3, how: 'foot' });
  p.locked = true;
  p.pos.set(pier.end.x, 0, pier.end.z - 0.9); p.heading = SOUTH;
  shot(g, spot(pier.end, -4.6, 0), spot(pier.end, 0.4, 0), 1.6, 1.35);
  await talk(g, [
    [JOHNNY, 'You were followed.', john],
    [TONY, 'I was. I am not now.', p],
    [JOHNNY, 'So. Your uncle. Nine days, and I am hearing about him on my side of the river.', john],
    [TONY, 'He taxed Morty. He took a game off his own captain. He is not wrong that it is his to take. He is wrong to take all of it.', p],
    [JOHNNY, 'The city does not tell the coast how to cut its bread.', john],
    [TONY, 'No. But a friend, over lunch, could remember out loud how the old men got to be old. They left something on the table.', p],
    [JOHNNY, 'I am having lunch with Sergio on Friday. It may come up. It will not have come from you.', john],
    [TONY, 'I was never here.', p],
  ]);
  await cut(g, () => { dismiss(g, john); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. Pax Soprana ----------
// Nico drives his uncle to a sit-down and tells him about a Roman.

async function paxSoprana(g) {
  const { diner, hesh } = g.places, p = g.player, FNOTE = g.places.rooms.FNOTE, fdoor = g.places.doors.find(d => d.inside === FNOTE.inside).outside;
  const wait = between(diner.kerb, diner.door, 0.55), facing = toward(diner.door, diner.kerb);

  await g.wait(1);
  g.hud.card('The Peace Plan', 'The luncheonette');
  await phone(g, JUNIOR, 'Aldo Ferro bought me a lunch and talked about generosity for an hour. I know a message when I eat one. Come and get me. We are going to see Morty.');
  g.hud.card();
  const junior = actor(g, 'junior', wait, facing), mikey = actor(g, 'mikey', spot(wait, 1.5, 0.4), facing);
  await reach(g, diner.kerb, 'Pick up <b>Uncle Sergio</b> at the luncheonette.', { how: 'car', r: 7 });
  p.locked = true;
  await cut(g, () => {
    const at = between(diner.kerb, diner.door, 0.2);
    place(g, at, toward(at, wait), diner.kerb);
    frame(g, p.pos, junior.group.position, { dist: 4.6 });
  });
  await talk(g, [
    [JUNIOR, 'You drive. Joey stays. I do not want Morty to feel outnumbered. I want him to feel generous.', junior],
    [MIKEY, 'I could follow in the other car.', mikey],
    [JUNIOR, 'You could stay here and finish my eggs.', junior],
    [TONY, 'Get in, Uncle Serge.', p],
  ]);
  g.cam.fixed = null;
  let ride = follower(g, junior, { pace: 2.4, runs: false });
  p.locked = false;
  g.hud.objective('Get in the <b>car</b>.');
  await g.until(() => p.car);
  const nerves = careful(g, "Sergio's nerves", "At the third bump he got out, said a word about Nico's mother, and waved down a taxi. Nico went round the block and started again.", () => {
    const c = p.car || g.tonyCar; g.enterCar(c); c.pos.set(diner.kerb.x, 0, diner.kerb.z); c.heading = diner.kerb.h; c.speed = 0;
  });
  await nerves.to(hesh.kerb, '<b>Drive</b> Uncle Sergio to Low Tide Records. He is seventy: drive like it.');
  nerves.stop();
  await reach(g, fdoor, 'Take him <b>in</b>.', { r: 1.8, how: 'foot' });
  ride.on = false; junior.group.visible = false;
  // Through reception and into Morty's office (owner: the three of them on the reception couch made no sense). Morty is behind
  // his desk; Sergio takes the guest chair nearest him; Nico sits in the other, a little back, and does the talking.
  const OFFICE = g.places.rooms.HESH;
  await enter(g, FNOTE);
  junior.group.visible = true; junior.group.position.set(FNOTE.inside.x - 1.1, FNOTE.Y, FNOTE.inside.z + 0.3); junior.set('idle');
  ride = follower(g, junior, { gap: 1.6, runs: false, pace: 2.2 }); ride.pos.copy(junior.group.position);
  p.locked = true; p.heading = NORTH;
  g.cam.fixed = inRoom(FNOTE, [2.7, 0.6], [0, -3], 1.6, 1.3).cam;
  await talk(g, [['Receptionist', 'Mr. Bellacosta. Mr. Feld said to bring your uncle straight through.', FNOTE.clerk], [JUNIOR, 'He said my name? He said "the uncle"?', junior], [TONY, 'Uncle Serge. The door.', p]]);
  g.cam.fixed = null; p.locked = false;
  { const at = roomSpot(FNOTE, -5.4, -3.7), inOffice = () => p.pos.z < FNOTE.Z - 6;
    g.hud.objective('Take him through the door marked <b>H. FELD</b>.');
    const m = g.addMarker(at.x, at.z, 1.2);
    await g.until(() => near(p.pos, at, 1.3) || inOffice());
    g.removeMarker(m); g.hud.objective();
    if (!inOffice()) { p.locked = true; await fade(g, 1, 0.35); g.sfx?.door(); p.pos.set(OFFICE.inside.x, 0, OFFICE.inside.z + 1); p.heading = g.cam.yaw = NORTH; await fade(g, 0, 0.35); p.locked = false; } }
  ride.on = false;
  await reach(g, roomSpot(OFFICE, 0.5, 0.6), 'Morty is at his <b>desk</b>. Sit your uncle down.', { r: 1.3, how: 'foot' });
  p.locked = true;
  await cut(g, () => {
    junior.group.position.set(OFFICE.guests[0].x, OFFICE.guests[0].y, OFFICE.guests[0].z); junior.group.rotation.y = OFFICE.guests[0].h; junior.set('sit');
    p.pos.set(OFFICE.guests[1].x, 0, OFFICE.guests[1].z + 0.25); p.heading = OFFICE.guests[1].h; p.pose = 'sit';
    g.cam.fixed = inRoom(OFFICE, [-3.6, 1.6], [0.8, -2.2], 1.55, 1.05).cam; // from the couch side: Morty at his desk, the two chairs before it
  }, 0.5);
  const heshA = actor(g, 'hesh', OFFICE.chair, OFFICE.chair.h, 'sit');
  await talk(g, [
    [JUNIOR, "Twenty years you earned under this family's roof, and the roof never saw a dollar.", junior],
    [HESH, 'I paid your brother in friendship, Sergio. He never sent it back.', heshA],
    [JUNIOR, 'My brother is dead. I am not sentimental. Five hundred, and two points.', junior],
    [TONY, 'There was a Roman. Augustus. He ran that thing longer than anybody before him or after. You know how? He did not squeeze. Everybody under him ate, so nobody under him wanted him gone. They called it a peace.', p],
    [JUNIOR, 'A year and a half of college, and this is what I get for it.', junior],
    [TONY, 'Aldo Ferro says the same thing, with fewer words.', p],
    [JUNIOR, '...Three hundred. A point and a half.', junior],
    [HESH, 'Three hundred I can live with. The point and a half I will complain about every week, as is my right.', heshA],
    [JUNIOR, 'And the three hundred I cut five ways, with my captains. Let them see who feeds them.', junior],
    [TONY, 'That is a boss talking.', p],
  ]);
  await cut(g, () => { g.cam.fixed = { pos: new THREE.Vector3(OFFICE.X + 3.2, OFFICE.Y + 1.5, OFFICE.Z - 3.4), look: new THREE.Vector3(OFFICE.X + 0.2, OFFICE.Y + 1.05, OFFICE.Z - 0.6) }; }, 0.4);   // over Morty's shoulder: the two of them in his chairs
  await say(g, '', 'Nico had put every word of it in his mouth, and his uncle would remember all of it as his own. That was the peace.');
  await fade(g, 1, 1);
  dismiss(g, heshA);
  p.pose = null; outdoors(g);
  place(g, fdoor, toward(fdoor, hesh.kerb));
  junior.group.position.set(fdoor.x + 1.3, groundAt(fdoor.x + 1.3, fdoor.z), fdoor.z); junior.group.visible = true; junior.set('idle');
  ride = follower(g, junior, { pace: 2.4, runs: false });
  ride.pos.copy(junior.group.position);
  await fade(g, 0, 1);
  p.locked = false;
  g.hud.objective('Get in the <b>car</b>.');
  await g.until(() => p.car);
  await reach(g, diner.kerb, '<b>Drive</b> Uncle Sergio back to the luncheonette.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, JUNIOR, 'You were always a good boy. Mouthy. But good.', 3);
  await fade(g, 1, 0.8);
  ride.on = false;
  dismiss(g, junior, mikey);
  await fade(g, 0, 0.8);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. Anniversary ----------
// Gina goes to see a priest about a doctor. Nico remembers what day it is with an hour to spare.

async function anniversary(g) {
  const { home, church, pawn, houseRoom } = g.places, p = g.player, tony = p.human, CHURCH = g.places.rooms.CHURCH, PAWN = g.places.rooms.PAWN;
  const R = { X: houseRoom.inside.x - 2, Y: -0.1, Z: houseRoom.inside.z - 3.2, ambient: houseRoom.ambient }, front = g.places.doors.find(d => d.name === 'home').outside;

  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'Saturday would be eighteen years. Gina had bought a dress for it. On Thursday she went to see a priest.');
  const carm = asOther(g, 'carmela', spot(home.guest, -3, -3), EAST);
  await playing(g, 'Gina Bellacosta', 'You play her in this one');
  const wagon = propCar(g, home.guest, home.guest.h, 0xb9a58a, 'suv');
  g.setNight(0);
  g.cam.fixed = null;
  g.hud.fade(0, 1.2);
  await titleCard(g, 'Anniversary', 'North Shore');
  p.locked = false;
  await wantCar(g, wagon, 'Get in the <b>station wagon</b>.');
  wagon.driverless = false;
  await reach(g, church.kerb, '<b>Drive</b> to the church.', { how: 'car', r: 7 });
  await reach(g, church.door, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });
  await enter(g, CHURCH);
  const phil = CHURCH.clerk;
  await reach(g, CHURCH.till, 'Find <b>Father Tom</b>, at the altar.', { r: 1.7, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, phil.group.position);
  phil.group.rotation.y = toward(phil.group.position, p.pos);
  g.cam.fixed = inRoom(CHURCH, [4, -5.4], [0.8, -8.4], 1.7, 1.4).cam;
  await talk(g, [
    [PHIL, 'Gina. There is no mass until five.', phil],
    [CARMELA, 'I did not come for mass. I am jealous, Father. Of a woman I have never met.', p],
    [PHIL, 'His doctor.', phil],
    [CARMELA, 'He tells her things. He comes home empty. Eighteen years I waited for him to talk, and now he pays someone else to listen.', p],
    [PHIL, 'Is it the woman you resent, or that the help did not come from you?', phil],
    [CARMELA, '...I wanted to be the one. That is a sin, I suppose. Wanting the credit.', p],
    [PHIL, 'It is a very ordinary one. Go home. Let him be helped, by whoever.', phil],
  ]);
  await fade(g, 1, 1);
  phil.group.rotation.y = NORTH;
  g.cam.fixed = null;
  for (const h of p.inside?.hide || []) h.group.visible = true;
  p.inside = null;
  g.removeCar(wagon);
  await say(g, '', "Saturday, five o'clock. Nico was in the driveway with a hose in his hand when it came to him what day it was.");
  homeAsTony(g, tony);
  void carm;
  await fade(g, 0, 1);
  await say(g, TONY, 'Eighteen years. ...Today. It is today.', 2.6);
  p.locked = false;
  // The pawnbroker shuts at six.
  const LIMIT = 150, t0 = g.time, mk = g.addMarker(pawn.kerb.x, pawn.kerb.z, 6);
  const left = () => Math.max(0, Math.ceil(LIMIT - (g.time - t0)));
  await g.until(() => { g.hud.objective(`<b>Drive</b> to the pawnbroker before he shuts. &nbsp; <b>${Math.floor(left() / 60)}:${String(left() % 60).padStart(2, '0')}</b>`); return p.car && near(p.pos, mk, 6.5) && Math.abs(p.car.speed) < 6; });
  const late = left() === 0;
  g.removeMarker(mk);
  await reach(g, pawn.door, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });
  await enter(g, PAWN);
  await reach(g, PAWN.till, 'Talk to the <b>pawnbroker</b>.', { r: 1.6, how: 'foot' });
  p.locked = true;
  const broker = PAWN.clerk;
  p.heading = toward(p.pos, broker.group.position);
  { const b = broker.group.position; g.cam.fixed = { pos: new THREE.Vector3(b.x + 2.6, PAWN.Y + 2.05, b.z + 3.4), look: new THREE.Vector3(b.x + 0.2, PAWN.Y + 1.45, b.z + 0.6) }; } // over the glass case, so the man behind it can be seen
  await talk(g, [
    ['Pawnbroker', late ? 'I was closed. You leaned on that bell like a man with a problem.' : 'Five minutes to six. You have the look of a man who forgot something.', broker],
    [TONY, 'Eighteen years married. Show me what a woman forgives a man for.', p],
    ['Pawnbroker', 'A sapphire, the size of a regret. A widow in Ocean Heights. She cried when she sold it, if that helps.', broker],
    [TONY, 'It does not. Wrap it.', p],
  ]);
  g.cam.fixed = null;
  p.locked = false;
  await walkOut(g, PAWN, 'Go back out to the <b>car</b>.');
  await reach(g, home.road, 'Drive <b>home</b>.');
  await reach(g, front, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });
  await roomScene(g, inRoom(R, [-3.6, 2.6], [-4, -1.5], 1.6, 1.15), q => ({ // across the kitchen island
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'You remembered.', cast.carmela],
      [TONY, 'Eighteen years. I had it in the car all week.', cast.tony],
      [CARMELA, 'The box says Ocean Heights Loan and Pawn, Nico.', cast.carmela],
      [TONY, '...It is a good stone.', cast.tony],
      [CARMELA, 'It is. I went to see Father Tom. I told him I was jealous of your doctor.', cast.carmela],
      [TONY, 'Of Vos? Gina. She is a mechanic. Something is broken, she fixes it.', cast.tony],
      [CARMELA, 'I wanted to be the one who fixed it.', cast.carmela],
      [TONY, 'You are the reason there is anything to fix. Put the dress on. I got us a table.', cast.tony],
    ]);
    await say(g, '', 'They went to dinner. He was charming for three hours, and she let him be.');
  });
  place(g, home.drive, EAST, home.car);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. The Board ----------
// Nico says a thing he cannot take back. Then a dinner for the new boss, and a waiter who is not one.

async function theBoard(g) {
  const { melfi, manor } = g.places, p = g.player, tony = p.human, HALL = g.places.rooms.BANQUET;
  const office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.hud.card('The Board', "Dr. Vos's office");
  await say(g, '', 'Thursday again.', 2);
  g.hud.card();
  await reach(g, melfi.kerb, "Drive to <b>Dr. Vos's office</b>.");
  await reach(g, office.outside, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });
  await therapy(g, [
    [MELFI, 'My car was taken in the night and came back repaired. There was a starter motor in a paper bag on the seat.'],
    [TONY, 'You are welcome.'],
    [MELFI, 'I did not thank you. You had someone go into my car. You know where it sleeps. That is not a kindness, Nicholas. It is a liberty.'],
    [TONY, 'It was broken. I fixed it. That is what I do for people I...'],
    [MELFI, 'For people you what?'],
    [TONY, 'I dream about you. I think about Thursday on a Monday. I am in love with you. There. It is said.'],
    [MELFI, 'What you feel is real. It is also the treatment. You talk in this room and nothing bad happens, and that feels like love because so little else does. It has a name.'],
    [TONY, 'Do not give it a name.'],
    ['', 'He got up, crossed the rug in two steps and kissed her. She did not move. Then she did, backward.'],
    [MELFI, 'Sit down, or leave. Those are the two things that can happen now.'],
    [TONY, '...Same time Thursday?'],
    [MELFI, 'Same time Thursday.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.setNight(1);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await phone(g, JUNIOR, "Tonight. The Manor, eight o'clock. Every captain. I have envelopes for them and I want to watch them not open them. Wear a tie.");
  await reach(g, manor.kerb, 'Drive to <b>the Manor</b>, at the south end of Seaview Drive.', { how: 'car', r: 7 });
  await reach(g, manor.door, 'Go <b>in</b>.', { r: 2, how: 'foot' });

  // The other side of the tray.
  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'Twenty-two tables. The caterer had taken on extra waiters for the night, and three of them had never carried a tray before.');
  const agent = makeLook('waiter');
  g.setPlayer(agent);
  p.inside = g.places.doors.find(d => d.inside === HALL.inside);
  p.pos.set(HALL.inside.x, 0, HALL.inside.z); p.heading = g.cam.yaw = NORTH;
  const names = ['mikey', 'larry', 'junior', 'tony', 'jimmy', 'raymond'], seated = names.map((n, k) => actor(g, n, HALL.head[k], SOUTH, 'sit'));
  const [mk, la, ju, to, ji, ra] = seated;
  const guests = HALL.rounds.flatMap((t, n) => [n % 4, (n + 2) % 4].map(k => extraAt(g, t.seats[k], t.seats[k].h, 'sit')));
  await playing(g, 'Special Agent Delgado', 'F.B.I., dressed as a waiter. You play him in this one');
  // The owner's own song for this scene, if a file with "paparazzi" in its name is in the music/ folder (nothing is downloaded
  // for him); and while it plays, other people's cameras go off round the hall. (Owner, 2026-10-08.)
  const song = g.sfx?.cue?.('paparazzi', 0.5);
  if (song) g.hud.radio?.(song);
  let flashing = true;
  g.updaters.push(() => { if (!flashing) return false; if (Math.random() < 0.012) { g.hud.flash('#ffffff', 0.07); g.sfx?.click?.(); } return true; });
  g.cam.fixed = inRoom(HALL, [0, 1.6], [0, -6.8], 1.8, 1.2).cam;
  await fade(g, 0, 1);
  await talk(g, [
    [JUNIOR, 'Sit, sit. I am no good at speeches, so I had my nephew tell me what I think.', ju],
    [JUNIOR, 'A boss who eats alone dies alone. There is an envelope under every plate at this table. Open it at home.', ju],
    [TONY, 'Salute, Uncle Serge.', to],
  ]);
  g.cam.fixed = null;
  p.locked = false;
  const order = [[2, JUNIOR, 'Sergio Bellacosta. Seventy. He looked straight into the buttonhole and asked for more ice.'], [3, 'Nico Bellacosta', 'Nicholas Bellacosta. He put his hand over his glass, and looked at the waiter a moment longer than a man looks at a waiter.'],
    [0, MIKEY, 'Joseph Finelli, who did not look up.'], [4, JIMMY, 'Santino Gallo, counting the thickness of an envelope with his thumb.'], [1, LARRY, 'Ernesto Boscolo, laughing at something nobody had said.'], [5, RAYMOND, 'Walter Pino, who thanked him for the wine.']];
  for (const [k, name, note] of order) {
    await reach(g, HALL.serve[k], `Pour the wine. Carry the tray to <b>${name}</b>.`, { r: 1, how: 'foot' });
    p.locked = true; p.hidden = true;
    await photograph(g, seated[k], name, HALL.serve[k], { fov: 40, lift: 1.1, height: 1.45 });
    await say(g, '', note, 3.4);
    g.cam.fixed = null;
    p.hidden = false; p.locked = false;
  }
  p.locked = true;
  flashing = false; g.sfx?.cue?.(null);
  await fade(g, 1, 1.2);
  await say(g, '', 'By midnight the film was at the federal building.');
  await say(g, '', "A man with his sleeves rolled took one photograph off the cork board, pinned it at the top, and wrote BOSS under it with a marker. It was Sergio Bellacosta's.");
  await say(g, '', "Nicholas's stayed where it was, one row down. Nobody in that office thought it meant he had less to say. Nobody at the Manor thought so either, except one old man.");
  dismiss(g, ...seated, ...guests);
  void mk; void la; void ji; void ra;
  p.inside = null;
  g.setPlayer(tony); g.scene.remove(agent.group);
  homeAsTony(g, tony);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode six complete', 5000);
}

// ========== Episode Seven: Down Neck ==========
// Benny gets into the altar wine, a school psychologist says a word about how he is made, and Nico goes back to 1967
// to see how he was. Follows the plot of the seventh episode; every line is written for the game.

const BOY = 'Nicholas', DAD = 'Big Gino', COACH = 'Coach', SHRINK = 'School psychologist';
// Somebody walking a beat round `loop` for ever, red on the radar. `seen` goes true once the player comes within `r` of him on foot.
function beat(g, human, loop, { speed = 1.7, r = 7, start = 0 } = {}) {
  const at = human.group.position, b = { on: true, leg: start, seen: false, r };
  const blip = { x: at.x, z: at.z, color: '#ff3b4a', r }; // (r: how near is too near, for the pilot)
  g.blips.push(blip);
  g.updaters.push(dt => {
    if (!b.on) { const k = g.blips.indexOf(blip); if (k >= 0) g.blips.splice(k, 1); return false; }
    const to = loop[(b.leg + 1) % loop.length], dx = to.x - at.x, dz = to.z - at.z, d = Math.hypot(dx, dz), p = g.player;
    if (d < 0.5) b.leg = (b.leg + 1) % loop.length;
    else if (!p.locked) { at.x += dx / d * speed * dt; at.z += dz / d * speed * dt; at.y = groundAt(at.x, at.z); human.group.rotation.y = Math.atan2(dx, dz); human.set('walk'); }
    blip.x = at.x; blip.z = at.z;
    if (!p.locked && !p.car && near(at, p.pos, b.r)) b.seen = true;
    return true;
  });
  b.reset = () => { const s = loop[start]; at.set(s.x, groundAt(s.x, s.z), s.z); b.leg = start; b.seen = false; };
  return b;
}
// A drive (or a run) against a clock shown in the objective. Resolves true if the player got there in time.
async function against(g, at, text, seconds, { r = 6, how = 'car' } = {}) {
  const p = g.player, t0 = g.time, mk = g.addMarker(at.x, at.z, r);
  const left = () => Math.max(0, Math.ceil(seconds - (g.time - t0)));
  await g.until(() => { g.hud.objective(`${text} &nbsp; <b>${Math.floor(left() / 60)}:${String(left() % 60).padStart(2, '0')}</b>`); return left() === 0 || (near(p.pos, mk, r + 0.5) && (how === 'car' ? p.car && Math.abs(p.car.speed) < 6 : !p.car)); });
  g.removeMarker(mk);
  g.hud.objective();
  return left() > 0;
}
// The Bellacostas' kitchen, for scenes across the island.
const kitchen = g => { const h = g.places.houseRoom; return { X: h.inside.x - 2, Y: -0.1, Z: h.inside.z - 3.2, ambient: h.ambient }; };

// ---------- 1. Sacramental Wine ----------
// Played as Benny. Three boys, a sacristy, and a physical education class.

async function sacramentalWine(g) {
  const { school } = g.places, p = g.player, tony = p.human, c = { x: school.door.x, z: school.door.z + 8.4 }, start = spot(school.lot, -6, 2);

  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'Our Lady of the Bay, second period. Three boys had a plan, which is two more boys than a plan needs.');
  g.setNight(0);
  asOther(g, 'aj', start, NORTH);
  await playing(g, 'Benny Bellacosta', 'Thirteen years old. You play him in this one');
  const k1 = actor(g, 'kida', spot(start, 1.5, -1.3), toward(spot(start, 1.5, -1.3), start)), k2 = actor(g, 'kidb', spot(start, -1.3, -1.5), toward(spot(start, -1.3, -1.5), start));
  frame(g, p.pos, k1.group.position, { dist: 4, height: 1.3, lift: 1 });
  g.hud.fade(0, 1.2);
  await titleCard(g, 'Altar Wine', 'Our Lady of the Bay School');
  await talk(g, [
    ['Kevin', 'The sacristy door is round the back. He locks the cupboard, he never locks the door.', k1],
    [AJ, 'What if Father Moss is in there?', p],
    ['Ryan', 'He walks round the whole building all second period with his hands behind him. Like a flamingo.', k2],
    [AJ, 'Do not talk about flamingos.', p],
    ['Kevin', 'You are the fastest. We will keep watch. From here.', k1],
  ]);
  g.cam.fixed = null;
  const loop = [[-24.6, -28.3], [24.6, -28.3], [24.6, -7.2], [-24.6, -7.2]].map(([x, z]) => ({ x: c.x + x, z: c.z + z }));
  const father = actor(g, 'priest', loop[2], WEST, 'walk'), walk = beat(g, father, loop, { start: 2, r: 8 }), back = { x: c.x - 9, z: c.z - 27.9 };
  p.locked = false;
  for (;;) {
    walk.seen = false;
    let m = g.addMarker(back.x, back.z, 1.5);
    g.hud.objective('Sneak round to the <b>sacristy door</b> behind the school. Keep away from <b>Father Moss</b>: he is red on the radar.');
    await g.until(() => walk.seen || (near(p.pos, back, 1.9) && !p.car));
    g.removeMarker(m);
    if (!walk.seen) {
      p.locked = true;
      p.heading = SOUTH;
      p.human.play('kneel', 'idle');
      await say(g, '', 'Three bottles, under a folded surplice. They clinked all the way out.', 3);
      p.locked = false;
      m = g.addMarker(start.x, start.z, 1.6);
      g.hud.objective('Back to the <b>others</b>. Do not walk into him now.');
      await g.until(() => walk.seen || near(p.pos, start, 2));
      g.removeMarker(m);
      if (!walk.seen) break;
    }
    p.locked = true;
    await say(g, 'Father Moss', 'Mr. Bellacosta. The lavatories are in the other direction.', 3);
    await fade(g, 1, 0.8);
    await say(g, '', 'He was walked back to class by the ear. They tried again at the next bell.');
    place(g, start, NORTH);
    walk.reset();
    await fade(g, 0, 0.8);
    p.locked = false;
  }
  walk.on = false;
  // Third period.
  p.locked = true;
  g.hud.objective();
  await fade(g, 1, 1);
  await say(g, '', 'They drank it behind the equipment shed in eleven minutes. Third period was gym.');
  dismiss(g, father);
  const lot = school.lot, coach = actor(g, 'coach', spot(lot, 5, -3), WEST);
  k1.group.position.set(lot.x - 4, groundAt(lot.x - 4, lot.z - 4), lot.z - 4); k1.after = null; k1.set('crouch');
  k2.group.position.set(lot.x - 5.6, groundAt(lot.x - 5.6, lot.z - 3), lot.z - 3); k2.after = null; k2.set('down');
  place(g, spot(lot, 2, -2), EAST);
  g.hud.panic(0.24); g.cam.sway = 0.85;
  shot(g, spot(lot, -1.5, 2.5), spot(lot, 4, -3), 1.4, 1.3);
  await fade(g, 0, 1);
  await say(g, COACH, 'Bellacosta! Two laps. What is the matter with your legs?', 3);
  g.cam.fixed = null;
  p.locked = false;
  for (const at of [spot(lot, 11, 5), spot(lot, -9, 6), spot(lot, 10, -5), spot(lot, 1, 1)]) await reach(g, at, 'Two laps. <b>Run.</b> The ground will not keep still.', { r: 2.2, how: 'foot' });
  p.locked = true;
  p.human.play('kneel', 'idle');
  await say(g, '', 'On the free-throw line he was sick. It was purple, and it smelled of church.');
  await say(g, COACH, '...Nobody move. Nobody touch it. I am getting Mrs. Albright.', 3.2);
  await fade(g, 1, 1);
  g.hud.panic(0); g.cam.sway = 0;
  dismiss(g, k1, k2, coach);
  await say(g, '', 'The school telephoned his mother. His mother telephoned his father.');
  homeAsTony(g, tony);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Detention');
}

// ---------- 2. The Principal's Office ----------
// A word nobody in the family has heard before, and a sentence.

async function principalsOffice(g) {
  const { school, home } = g.places, p = g.player, SCHOOL = g.places.rooms.SCHOOL, front = g.places.doors.find(d => d.name === 'home').outside;

  await g.wait(1);
  g.hud.card("The Principal's Office", 'Our Lady of the Bay School');
  await phone(g, CARMELA, "Your son is in the principal's office. Drunk. At eleven in the morning, on communion wine. I am already here. Come now.");
  g.hud.card();
  await reach(g, school.gate, 'Drive to the <b>school</b>.');
  await reach(g, school.door, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });
  await roomScene(g, inRoom(SCHOOL, [3.8, 2.7], [-0.6, -1]), q => ({
    principal: actor(g, 'principal', roomSpot(q, -1.9, -2.2), SOUTH),
    shrink: actor(g, 'psychologist', roomSpot(q, -3.3, -1.5), EAST),
    aj: actor(g, 'aj', roomSpot(q, -0.3, -1), SOUTH),
    carmela: actor(g, 'carmela', roomSpot(q, 1.5, -0.2), WEST),
    tony: actor(g, 'tony', roomSpot(q, 0, 1.5), NORTH),
  }), async cast => {
    await talk(g, [
      [PRINCIPAL, 'Three boys, three bottles of altar wine, and a physical education class. I will spare you the free-throw line.', cast.principal],
      [TONY, 'He will pay for the wine. He will wash the floor.', cast.tony],
      [SHRINK, 'Mr. Bellacosta, this is not his first visit to this office. He fidgets, he drifts, he is two years behind in reading. I would like to test him for an attention deficit.', cast.shrink],
      [TONY, 'He stole wine. When I was a kid that already had a name. It was called being thirteen.', cast.tony],
      [CARMELA, 'Nico. Let her finish.', cast.carmela],
      [SHRINK, 'It may be how he is made, not how he is raised. That is good news, if we know it.', cast.shrink],
      [TONY, '...How he is made.', cast.tony],
      [AJ, 'Can I go home? My head hurts.', cast.aj],
    ]);
  });
  place(g, school.door, SOUTH);
  const aj = actor(g, 'aj', spot(school.door, 1.3, 1.2), SOUTH), ride = follower(g, aj, { pace: 3 });
  await fade(g, 0, 1);
  p.locked = false;
  g.hud.objective('Get in the <b>car</b> with Benny.');
  await g.until(() => p.car);
  await reach(g, home.road, 'Drive Benny <b>home</b>.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, AJ, 'Dad. Were you ever in trouble? At school?', 3);
  await say(g, TONY, 'I was a good kid.', 2);
  await say(g, AJ, 'Grandma says you were a holy terror.', 2.6);
  await say(g, TONY, 'Your grandmother says a lot of things.', 2.6);
  p.locked = false;
  await reach(g, front, 'Take him <b>in</b>.', { r: 1.8, how: 'foot' });
  ride.on = false; aj.group.visible = false;
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    aj: actor(g, 'aj', roomSpot(q, -4, 0.6), NORTH),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'No television. No video games. No skateboard. Three weeks.', cast.carmela],
      [AJ, 'Three weeks!', cast.aj],
      [TONY, 'And Sundays you go and see your grandmother at Seabreeze Manor. Every Sunday.', cast.tony],
      [AJ, 'That is not a punishment, that is... okay, it is a punishment.', cast.aj],
      [TONY, 'Go to your room. Drink some water.', cast.tony],
    ]);
    cast.aj.group.visible = false;
    await talk(g, [
      [CARMELA, 'She wants him tested, Nico. Maybe she is right. Maybe it is something he was born with.', cast.carmela],
      [TONY, 'Born with from who?', cast.tony],
      [CARMELA, 'I did not say that.', cast.carmela],
      [TONY, 'No. You did not.', cast.tony],
    ]);
  });
  dismiss(g, aj);
  place(g, home.drive, EAST, home.car);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. 1967 ----------
// Thursday, and then a Saturday thirty years earlier, played as a boy of eleven.

async function nineteenSixtySeven(g) {
  const { melfi, livia, satriale } = g.places, p = g.player, tony = p.human, office = g.places.doors.find(d => d.name === "Dr. Vos's office");
  const yard = spot(livia.path, -2.6, 0.6);

  await g.wait(1);
  g.hud.card('1967', "Dr. Vos's office");
  await say(g, '', 'Born with from who. He took the question to Thursday.');
  g.hud.card();
  await reach(g, melfi.kerb, "Drive to <b>Dr. Vos's office</b>.");
  await reach(g, office.outside, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });
  await therapy(g, [
    [MELFI, 'You say your son may have inherited something. From whom?'],
    [TONY, 'My father was a great guy. Everybody loved him. He had the whole neighbourhood.'],
    [MELFI, 'What did he do?'],
    [TONY, 'He had interests. Retail meat. Some other things.'],
    [MELFI, 'When did you first understand what the other things were?'],
    [TONY, '...I was eleven. It was a Saturday. I was supposed to stay in the yard.'],
  ]);
  // The same streets, the colour of a photograph.
  if (p.car) g.leaveCar();
  g.hud.era(true);
  g.setNight(0);
  asOther(g, 'tonyboy', yard, EAST);
  await playing(g, 'Nicky Bellacosta, 1967', 'Eleven years old. You play him in this one');
  const car = propCar(g, livia.kerb, livia.kerb.h, 0x1f6b4a);
  let dad = actor(g, 'johnnyboy', spot(livia.path, 0.4, 3.4), SOUTH), jun = actor(g, 'junior67', spot(livia.kerb, -2.4, -3), EAST);
  const ma = actor(g, 'livia67', livia.porch, SOUTH);
  shot(g, spot(livia.kerb, 6, -1.5), livia.path, 1.5, 1.3);
  await fade(g, 0, 1);
  await talk(g, [
    [RITA, 'Nicholas! You stay in that yard. Your father has business.', ma],
    [DAD, 'Listen to your mother. I am back by supper.', dad],
    [JUNIOR, 'Come on, Gino. Dino is not going to wait in for us.', jun],
  ]);
  g.cam.fixed = null;
  dismiss(g, dad, jun);
  p.locked = false;
  for (;;) {
    dispatch(g, car, livia.kerb, satriale.kerb, 6);
    const blip = { x: car.pos.x, z: car.pos.z, color: '#ffffff' }; g.blips.push(blip);
    g.hud.objective("Keep your father's <b>green car</b> in sight, on foot. Not too close: he has a mirror.");
    let lost = 0, res = null;
    g.updaters.push(dt => {
      if (res !== null) return false;
      blip.x = car.pos.x; blip.z = car.pos.z;
      const d = Math.hypot(car.pos.x - p.pos.x, car.pos.z - p.pos.z);
      if (near(car.pos, satriale.kerb, 20)) res = 'there';
      else if (d < 7.5) res = 'seen';
      else if (d > 85) { lost += dt; if (lost > 6) res = 'lost'; } else lost = 0;
      if (car.nav) car.nav.cruise = 6; // a boy at a run keeps up; at a walk he does not
      return true;
    });
    await g.until(() => res !== null);
    g.blips.splice(g.blips.indexOf(blip), 1);
    g.hud.objective();
    car.nav = null; car.speed = 0;
    if (res === 'there') break;
    p.locked = true;
    await say(g, '', res === 'seen' ? 'His father saw him in the mirror, stopped the car, and pointed at the house without a word. He went back to the yard and tried again.' : 'He lost them at a corner, and for another thirty years would have gone on thinking his father sold meat. He tried again.');
    await cut(g, () => { place(g, yard, EAST); car.pos.set(livia.kerb.x, 0, livia.kerb.z); car.heading = livia.kerb.h; car.sync?.(); });
    p.locked = false;
  }
  // Outside the pork store.
  p.locked = true;
  const front = satriale.table, watch = spot(front, -9, 6);
  let rocco;
  await cut(g, () => {
    car.pos.set(satriale.kerb.x, 0, satriale.kerb.z); car.heading = satriale.kerb.h; car.sync?.();
    place(g, watch, toward(watch, front));
    rocco = actor(g, 'rocco', spot(front, 0, 0.4), WEST);
    dad = actor(g, 'johnnyboy', spot(front, -1.5, 0.4), EAST); jun = actor(g, 'junior67', spot(front, 1.4, 1.2), WEST);
    shot(g, spot(watch, -1.6, 1.8), front, 1.2, 1.2);
  });
  await talk(g, [
    [DAD, 'Dino. You bought a new car.', dad],
    ['Dino', 'Gino, I was coming by Friday, I swear on my mother, I...', rocco],
  ]);
  await punch(g, dad, rocco);
  await punch(g, dad, rocco, true);
  await say(g, '', 'His father hit the man the way he did everything, without hurrying. His uncle held the hat.');
  await say(g, '', 'Nicholas was not frightened. That was the part he would have to explain thirty years later. He was proud.');
  dad.group.rotation.y = toward(dad.group.position, p.pos);
  await say(g, DAD, '...Is that my kid?', 2.4);
  g.cam.fixed = null;
  for (;;) {
    p.locked = false;
    if (await against(g, livia.path, '<b>Run</b> home before he gets there.', 75, { r: 2.2, how: 'foot' })) break;
    p.locked = true;
    await say(g, '', 'The green car was in the drive when he came round the corner. That is not how it happened. Again.');
    await cut(g, () => place(g, watch, toward(watch, livia.path)));
  }
  p.locked = true;
  p.heading = toward(p.pos, livia.porch);
  frame(g, p.pos, livia.porch, { dist: 4.4, height: 1.4, lift: 1.2 });
  await talk(g, [
    [RITA, 'Where were you? I called, and called.', ma],
    [BOY, 'In the yard.', p],
    [RITA, 'You are a liar, like him. Wash your hands. If your father asks, you were in the yard.', ma],
  ]);
  await fade(g, 1, 1);
  g.hud.era(false);
  await say(g, '', "He told Dr. Vos all of it but the last word. He said 'scared'. She wrote something down.");
  dismiss(g, dad, jun, ma, rocco);
  g.removeCar(car);
  g.cam.fixed = null;
  homeAsTony(g, tony);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. Funland ----------
// Played as the boy again. Sundays his father took Teresa to the rides.

async function ridelandSunday(g) {
  const { rideland: R } = g.places, p = g.player, tony = p.human, LIVIA_ROOM = g.places.rooms.RITA;

  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'Sundays his father took Teresa to Funland, on the beach, and never once took him. One Sunday he got on the bus.');
  if (p.car) g.leaveCar();
  g.hud.era(true);
  g.setNight(0);
  asOther(g, 'tonyboy', R.stop, EAST);
  await playing(g, 'Nicky Bellacosta, 1967', 'You play him in this one');
  const back = spot(R.carousel, 6, 2), dad = actor(g, 'johnnyboy', back, WEST, 'talk');
  const men = [extraAt(g, spot(back, -1.4, 0.5), EAST, 'idle', { jacket: 0x4a4038, shirt: 0xf4f4f4, pants: 0x4a4038, hat: 'fedora', bulk: 1.15 }), extraAt(g, spot(back, -0.4, -1.4), SOUTH, 'talk', { jacket: 0x55585f, shirt: 0xcfe8ff, pants: 0x55585f, hair: 0x9a9690, bulk: 1.25, age: 0.7 })];
  const janice = actor(g, 'janice', R.horses[5], R.horses[5].h, 'sit');
  const crowd = [1, 3, 6].map(k => extraAt(g, R.horses[k], R.horses[k].h, 'sit', { body: 'female', shirt: [0x9fd0f5, 0xffe066, 0xf7a8c4][k % 3], tee: true, pants: 0xf5f0e6, hair: 0x4a3324, hairMesh: 'long', height: 0.82, head: 1.15 }));
  g.cam.fixed = null;
  g.hud.fade(0, 1.2);
  await titleCard(g, 'Funland', 'A Sunday in 1967');
  p.locked = false;
  await reach(g, R.gate, 'Go in under the <b>arch</b>.', { r: 2.2, how: 'foot' });
  await reach(g, R.hide, 'Hide behind the <b>ticket booth</b>, where he will not see you.', { r: 1.5, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, back);
  shot(g, spot(R.hide, -1.2, 1.8), spot(R.carousel, 3, 0.5), 1.2, 1.4);
  await say(g, '', 'It was not for the rides. The fathers stood behind the carousel and handed each other envelopes while their daughters went round and round.');
  await say(g, '', 'A man with a little girl on his shoulders is a man nobody stops.');
  g.sfx?.horn?.(0.8, 0.04);
  const cops = [actor(g, 'cop', spot(back, -2.4, 1.6), EAST), actor(g, 'cop', spot(back, 1.6, 1.8), WEST)];
  dad.set('idle');
  for (const m of men) { m.after = null; m.set('idle'); }
  await say(g, '', 'Then there were policemen, walking fast and not running, which is worse.');
  await talk(g, [
    [DAD, 'Not in front of my daughter. I am coming. Just not in front of her.', dad],
  ]);
  janice.set('idle');
  await say(g, '', 'Teresa screamed for a long time. Nobody on the carousel got off.');
  g.cam.fixed = null;
  dismiss(g, dad, ...men);
  // Out again, past the uniforms.
  const walks = [beat(g, cops[0], [spot(R.gate, 3, -5), spot(R.gate, 3, 5), spot(R.gate, 9, 5), spot(R.gate, 9, -5)], { r: 5, speed: 2 }), beat(g, cops[1], [spot(R.gate, -4, 7), spot(R.gate, -4, -7)], { r: 5, speed: 1.6 })];
  for (;;) {
    for (const w of walks) w.seen = false;
    p.locked = false;
    const m = g.addMarker(R.stop.x, R.stop.z, 2);
    g.hud.objective('Policemen at the arch, red on the radar. <b>Slip out</b> to the bus stop without being stopped.');
    await g.until(() => walks.some(w => w.seen) || near(p.pos, R.stop, 2.4));
    g.removeMarker(m);
    g.hud.objective();
    if (!walks.some(w => w.seen)) break;
    p.locked = true;
    await say(g, 'Officer', 'You lost, son? Where is your mother?', 2.8);
    await fade(g, 1, 0.8);
    await say(g, '', 'That is not how it went. Nobody stopped him. Nobody ever looked at him at all. Again.');
    place(g, R.hide, WEST);
    for (const w of walks) w.reset();
    await fade(g, 0, 0.8);
  }
  for (const w of walks) w.on = false;
  // That night, at the table.
  await roomScene(g, inRoom(LIVIA_ROOM, [5, -1.4], [2.5, -3.7], 1.5, 1.05), q => ({
    ma: actor(g, 'livia67', roomSpot(q, 2.5, -4.6), SOUTH, 'sit'),
    boy: actor(g, 'tonyboy', roomSpot(q, 2.4, -2.2), NORTH),
  }), async cast => {
    await talk(g, [
      [RITA, 'Your father has to be away a few days. Business.', cast.ma],
      [BOY, 'I saw the policemen.', cast.boy],
      [RITA, 'You saw nothing. You were in the yard. You are always in the yard.', cast.ma],
      [BOY, 'He takes Teresa. He never takes me.', cast.boy],
      [RITA, 'Be glad. ...He wants to take us out west, to the desert, with that Dino. I told him what I would do to you children before I let that happen. He did not ask twice.', cast.ma],
      [BOY, 'What would you do?', cast.boy],
      [RITA, 'Eat your supper.', cast.ma],
    ]);
  });
  g.hud.era(false);
  dismiss(g, janice, ...crowd, ...cops);
  await say(g, '', 'He had not thought about Funland in thirty years. Nor about the desert.');
  homeAsTony(g, tony);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. Loose Lips ----------
// Benny's first Sunday at Seabreeze Manor, and what he says there.

async function looseLips(g) {
  const { home, grove, diner } = g.places, p = g.player, GROVE = g.places.rooms.GROVE;
  const two = (q, other) => ({
    livia: actor(g, 'livia', roomSpot(q, -4.68, -2), EAST, 'sit'),   // on the front of the cushion, feet on the floor
    [other]: actor(g, other, roomSpot(q, -2.32, -2), WEST, 'sit'),
    tony: actor(g, 'tony', roomSpot(q, -3.5, -3.6), SOUTH),
  });
  const camEast = inRoom(GROVE, [-0.9, 0.7], [-4, -2.3], 1.5, 1.1), camWest = inRoom(GROVE, [-6.1, 0.7], [-3, -2.3], 1.5, 1.1); // over one armchair at the face in the other

  await g.wait(1);
  g.hud.card('Loose Lips', 'The first Sunday');
  await say(g, '', 'Benny served the first Sunday of his sentence in a clean shirt.');
  g.hud.card();
  let aj = actor(g, 'aj', spot(home.drive, 2, 0), WEST), ride = follower(g, aj, { pace: 3 });
  g.hud.objective('Get in the <b>car</b> with Benny.');
  await g.until(() => p.car);
  await reach(g, grove.kerb, 'Drive Benny to <b>Seabreeze Manor</b>.', { how: 'car', r: 7 });
  await reach(g, grove.door, 'Take him <b>in</b>.', { r: 1.8, how: 'foot' });
  ride.on = false; aj.group.visible = false;
  await roomScene(g, camEast, q => two(q, 'aj'), async cast => {
    await talk(g, [
      [RITA, 'So. They made you come.', cast.livia],
      [AJ, 'I got in trouble. They think there is something wrong with my brain. Dad says it is nothing, and he would know, he goes to a psychiatrist.', cast.aj],
      [TONY, 'Benny. Go and get a soda.', cast.tony],
      [RITA, 'A psychiatrist.', cast.livia],
      [TONY, 'It is for the fainting, Ma.', cast.tony],
      [RITA, 'He goes to a stranger to complain about his mother. That is what they do there. I watch television. I know.', cast.livia],
      [TONY, 'Nobody talks about you.', cast.tony],
      [RITA, 'Everybody talks about me. Now I know to who.', cast.livia],
    ]);
  });
  place(g, grove.door, toward(grove.door, grove.kerb));
  aj.group.position.set(grove.door.x + 1.3, groundAt(grove.door.x + 1.3, grove.door.z), grove.door.z + 1); aj.group.visible = true; aj.set('idle');
  ride = follower(g, aj, { pace: 3 }); ride.pos.copy(aj.group.position);
  await fade(g, 0, 1);
  p.locked = false;
  g.hud.objective('Get in the <b>car</b> with Benny.');
  await g.until(() => p.car);
  await reach(g, home.road, 'Drive Benny <b>home</b>.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, AJ, 'Was I not supposed to say that?', 2.6);
  await say(g, TONY, 'Go inside.', 1.8);
  ride.on = false;
  dismiss(g, aj);
  await phone(g, SILVIO, 'Just so you know. Your uncle left the luncheonette a minute ago with a box of pastry. Sunday. He is going to see your mother.');
  await say(g, TONY, '...And today she has something to tell him.', 2.6);
  // Get there first.
  let his = null;
  for (;;) {
    if (his) g.removeCar(his);
    his = propCar(g, diner.kerb, diner.kerb.h, 0x55525a);
    dispatch(g, his, diner.kerb, grove.kerb, 10.5);
    const blip = { x: his.pos.x, z: his.pos.z, color: '#ffffff' }; g.blips.push(blip);
    const mk = g.addMarker(grove.kerb.x, grove.kerb.z, 7);
    g.hud.objective('<b>Drive</b> back to Seabreeze Manor before Uncle Sergio gets there. He is white on the radar.');
    p.locked = false;
    let won = null;
    await g.until(() => { blip.x = his.pos.x; blip.z = his.pos.z; if (his.nav) his.nav.cruise = 10.5; if (near(his.pos, grove.kerb, 18)) won = false; else if (p.car && near(p.pos, mk, 7.5) && Math.abs(p.car.speed) < 6) won = true; return won !== null; });
    g.blips.splice(g.blips.indexOf(blip), 1);
    g.removeMarker(mk);
    g.hud.objective();
    if (won) break;
    p.locked = true;
    await fade(g, 1, 0.8);
    await say(g, '', 'He got there second. By then she had said it, slowly, and watched it land. That is the version he drove back to stop.');
    const mine = p.car || g.tonyCar; g.enterCar(mine); mine.pos.set(home.road.x, 0, home.road.z); mine.speed = 0;
    await fade(g, 0, 0.8);
  }
  his.nav = null; his.speed = 0;
  await reach(g, grove.door, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });
  await roomScene(g, camWest, q => two(q, 'junior'), async cast => {
    await talk(g, [
      [JUNIOR, 'Nicholas. Twice in one day. Your mother will think she is dying.', cast.junior],
      [RITA, 'My son has a great deal on his mind. He needs people to talk to.', cast.livia],
      [TONY, 'Ma.', cast.tony],
      [RITA, 'I am only saying. Some people cannot talk to their own family. They have to pay.', cast.livia],
      [JUNIOR, 'Pay who? What is she talking about?', cast.junior],
      [TONY, 'The cable company. She wants the premium channels.', cast.tony],
      [RITA, '...I do not want anything. I am an old woman. Who listens.', cast.livia],
    ]);
    await say(g, '', 'She let it go, the way a cat lets a thing go. For now.');
  });
  g.removeCar(his);
  place(g, grove.door, toward(grove.door, grove.kerb));
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. Sundaes ----------
// What a man gets from his father, and what he does not have to.

async function sundaes(g) {
  const { melfi, home, gas } = g.places, p = g.player, KIOSK = g.places.rooms.KIOSK, office = g.places.doors.find(d => d.name === "Dr. Vos's office");
  const front = g.places.doors.find(d => d.name === 'home').outside;
  const store = g.places.doors.filter(d => d.inside === KIOSK.inside).sort((a, b) => Math.hypot(a.outside.x - gas.kerb.x, a.outside.z - gas.kerb.z) - Math.hypot(b.outside.x - gas.kerb.x, b.outside.z - gas.kerb.z))[0];

  await g.wait(1);
  g.hud.card('Sundaes', "Dr. Vos's office");
  await say(g, '', 'Thursday.', 1.8);
  g.hud.card();
  await reach(g, melfi.kerb, "Drive to <b>Dr. Vos's office</b>.");
  await reach(g, office.outside, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });
  await therapy(g, [
    [TONY, 'So that is my father. And that is me. And now a woman with a clipboard tells me my son is wired wrong.'],
    [MELFI, 'You think he inherited it. Whatever it is.'],
    [TONY, 'I think my father was who he was, and I am who I am, and the kid looks at me the way I looked at him from behind that car.'],
    [MELFI, 'How did you look at him?'],
    [TONY, '...Proud. I was proud. That is what scares me.'],
    [MELFI, 'Nobody showed you there was a choice. You can show him. Not everything comes down in the blood.'],
    [TONY, 'You believe that?'],
    [MELFI, 'It is the only reason to sit in this chair.'],
  ]);
  if (p.car) g.leaveCar();
  g.setNight(1);
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  const aj = actor(g, 'aj', spot(front, 1.2, 1.6), SOUTH);
  await reach(g, home.road, 'Drive <b>home</b>.', { how: 'car', r: 7 });
  await reach(g, spot(front, 0, 2.4), 'Benny is sitting on the <b>front step</b>.', { r: 1.6, how: 'foot' });
  p.locked = true;
  approach(g, aj, 1.6);
  frame(g, p.pos, aj.group.position, { dist: 3.8, height: 1.4, lift: 1.1 });
  await talk(g, [
    [AJ, 'I cannot sleep. I am grounded from everything. Even sleeping.', aj],
    [TONY, 'Get your jacket. We are out of ice cream.', p],
    [AJ, 'It is eleven at night.', aj],
    [TONY, 'So it will not melt.', p],
  ]);
  g.cam.fixed = null;
  const ride = follower(g, aj, { pace: 3.2 });
  p.locked = false;
  g.hud.objective('Get in the <b>car</b> with Benny.');
  await g.until(() => p.car);
  await reach(g, gas.kerb, 'Drive to the <b>gas station</b>.', { how: 'car', r: 7 });
  await reach(g, store.outside, 'Go <b>in</b> to the shop.', { r: 1.8, how: 'foot' });
  await enter(g, KIOSK);
  await reach(g, KIOSK.till, 'Buy <b>ice cream</b>. And everything that goes on it.', { r: 1.6, how: 'foot' });
  p.locked = true;
  const clerk = KIOSK.clerk;
  p.heading = toward(p.pos, clerk.group.position);
  { const b = clerk.group.position; g.cam.fixed = { pos: new THREE.Vector3(b.x + 2.6, KIOSK.Y + 1.7, b.z + 2.8), look: new THREE.Vector3(b.x + 0.2, KIOSK.Y + 1.3, b.z + 0.9) }; }
  await talk(g, [
    ['Clerk', 'Vanilla, chocolate, or the one with the swirl.', clerk],
    [TONY, 'All three. The can of whipped cream. Nuts.', p],
    [AJ, 'And sprinkles.', aj],
    [TONY, 'And sprinkles. He is in training.', p],
  ]);
  g.sfx?.cash();
  g.cam.fixed = null;
  p.locked = false;
  await walkOut(g, KIOSK, 'Back out to the <b>car</b>.');
  await reach(g, home.road, 'Drive <b>home</b> before it melts.', { how: 'car', r: 7 });
  await reach(g, front, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });
  ride.on = false; aj.group.visible = false;
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    aj: actor(g, 'aj', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [AJ, 'Dad. Am I in trouble for the rest of my life?', cast.aj],
      [TONY, 'Till a week from Friday.', cast.tony],
      [AJ, 'Grandma was mad I said about the doctor.', cast.aj],
      [TONY, 'Your grandmother was born mad.', cast.tony],
      [AJ, 'Is it true what the school lady said? That it is how I am made?', cast.aj],
      [TONY, 'You are made fine. You are made like me. That is not the same as having to be me. Pass the whipped cream.', cast.tony],
    ]);
    await say(g, '', 'They ate standing up at the counter at midnight, like two men who had got away with something.');
  }, { night: 1 });
  dismiss(g, aj);
  g.setNight(0);
  place(g, home.drive, EAST, home.car);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode seven complete', 5000);
}

// ========== Episode Eight: The Legend of Tennessee Ricci ==========
// Word comes that a grand jury has finished its work. Everybody cleans house. Enzo, who is in nobody's
// newspaper, cannot sleep. Follows the plot of the eighth episode; every line is written for the game.

const LARRYB = 'Ernie Boots', AGENT = 'Agent Pembrook';
// A house some way from a place: the suburbs are full of them.
const aHouse = (g, to, want) => g.places.flats.filter(f => f.door !== g.places.chris?.door).sort((a, b) => Math.abs(Math.hypot(a.kerb.x - to.x, a.kerb.z - to.z) - want) - Math.abs(Math.hypot(b.kerb.x - to.x, b.kerb.z - to.z) - want))[0];
// Indoors at the Bellacostas': the player walks about the kitchen and the den.
function intoHome(g) {
  const p = g.player, door = g.places.doors.find(d => d.name === 'home');
  for (const h of door.hide || []) h.group.visible = false;
  p.inside = door;
  p.pos.set(door.inside.x, 0, door.inside.z); p.heading = g.cam.yaw = door.inside.h;
  g.cam.fixed = null;
  return door;
}

// ---------- 1. The Wedding ----------
// A reception at the Manor, a telephone call, and eleven empty tables.

async function theWedding(g) {
  const { manor, home } = g.places, p = g.player, HALL = g.places.rooms.BANQUET, T = HALL.rounds[4], T2 = HALL.rounds[5];

  await g.wait(1);
  g.hud.card('The Wedding', 'The Manor');
  await phone(g, CARMELA, "Ernie Boots's daughter is getting married in forty minutes and you are not dressed. The Manor. I am leaving without you.");
  g.hud.card();
  const larry = actor(g, 'larry', T.seats[0], T.seats[0].h, 'sit'), jimmy = actor(g, 'jimmy', T.seats[1], T.seats[1].h, 'sit'), pussy = actor(g, 'pussy', T.seats[3], T.seats[3].h, 'sit');
  const wife = actor(g, 'carmela', T2.seats[0], T2.seats[0].h, 'sit'), guests = HALL.rounds.slice(0, 4).flatMap(t => [0, 2].map(k => extraAt(g, t.seats[k], t.seats[k].h, 'sit')));
  await reach(g, manor.kerb, 'Drive to <b>the Manor</b>.', { how: 'car', r: 7 });
  await reach(g, manor.door, 'Go <b>in</b>.', { r: 2, how: 'foot' });
  await enter(g, HALL);
  const stand = { x: T.x + 0.2, y: HALL.Y, z: T.z + 2.5 };
  await reach(g, stand, 'Find <b>Ernie Boots</b>. He is at a round table, not eating.', { r: 1.5, how: 'foot' });
  p.locked = true;
  p.pos.set(stand.x, 0, stand.z); p.heading = NORTH;
  g.cam.fixed = { pos: new THREE.Vector3(T.x + 4.2, HALL.Y + 1.7, T.z + 3.6), look: new THREE.Vector3(T.x, HALL.Y + 1.1, T.z) };
  await talk(g, [
    [LARRYB, 'Sit. Smile. My girl is cutting a cake over there. ...I got a call an hour ago. The grand jury is finished.', larry],
    [TONY, 'Finished on who?', p],
    [JIMMY, 'Nobody knows on who. That is the beauty of it. It could be every man at this table by Friday.', jimmy],
    [PUSSY, "I have a guy in the clerk's office. He says boxes. They have ordered boxes.", pussy],
    [TONY, 'Then by tonight nobody has anything in the house. Not a gun, not a receipt, not a matchbook. Kiss the bride and go home.', p],
    [LARRYB, 'I paid for two hundred dinners.', larry],
    [TONY, 'Then they are going to be very good dinners for the hundred and sixty who stay.', p],
  ]);
  g.cam.fixed = null;
  p.locked = false;
  await walkOut(g, HALL, 'Go. <b>Home</b>, before a man with a warrant gets there first.');
  dismiss(g, larry, jimmy, pussy, wife, ...guests);
  for (;;) {
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    if (await against(g, home.road, '<b>Drive</b> home.', 110, { r: 7 })) break;
    p.locked = true;
    await fade(g, 1, 0.8);
    await say(g, '', 'There were two grey sedans in the drive when he got there. That is the version he was driving to avoid. Again.');
    const c = p.car || g.tonyCar; g.enterCar(c); c.pos.set(manor.kerb.x, 0, manor.kerb.z); c.heading = manor.kerb.h; c.speed = 0;
    await fade(g, 0, 0.8);
    p.locked = false;
  }
  // Twenty years of things a man keeps.
  const spots = [spot(home.drive, 0, -31), home.grill, home.pool], notes = [
    'Behind the paint cans in the garage: two shoe boxes, heavier than shoes.',
    'Under the gas grill, in an oven glove: a pistol he had forgotten he owned.',
    'In the housing of the pool filter: the jewellery Gina pretended not to know the price of.'];
  await rounds(g, spots, 'Go round the house. <b>Get everything out.</b>', async k => {
    p.locked = true;
    p.human.play('pickup', 'idle');
    await say(g, '', notes[k]);
    p.locked = false;
  }, { r: 2.6 });
  await reach(g, home.car, 'Put it all in the <b>car</b>.', { r: 3 });
  await say(g, TONY, 'It cannot stay in the car. And it cannot go to anybody who has ever been fingerprinted.', 3.6);
  await passed(g, 'Street cred +');
}

// ---------- 2. Spring Cleaning ----------
// Everybody is burning something. Nico's goes on a shelf above his mother's good coat.

async function springCleaning(g) {
  const { bing, satriale, bodyshop, grove } = g.places, p = g.player, GROVE = g.places.rooms.GROVE;

  await g.wait(1);
  g.hud.card('Spring Cleaning', 'Thursday');
  await phone(g, SILVIO, 'Everybody is asking me what to do. I am telling them to do what you are doing. What are you doing?');
  await say(g, TONY, 'Going round to see that they do it.', 2.6);
  g.hud.card();
  const lines = [
    [SILVIO, 'The books are in the dumpster and the dumpster is on fire. Petey is toasting a roll on it.'],
    [PAULIE, 'I am cutting up my credit cards. I do not know why. It feels right.'],
    [PUSSY, 'I have three cars in here with no papers. By tonight I will have one car, and a lot of spare parts.'],
  ];
  const fire = [];
  await rounds(g, [bing.park, satriale.kerb, bodyshop.kerb], '<b>Drive</b> round the crew. See that every one of them is cleaning house.', async k => {
    if (k === 0) fire.push(smoke(g, spot(bing.park, 6, -6), 2));
    await say(g, lines[k][0], lines[k][1]);
  });
  await say(g, TONY, 'And now mine. ...There is one closet in this state no federal judge will sign for.', 3.6);
  await shake(g, '<b>Drive.</b> Two antennas on a grey sedan. Lose it before you go anywhere near Seabreeze Manor.', { color: 0x8d8a8e });
  const ma = actor(g, 'livia', roomSpot(GROVE, -4.68, -2), EAST, 'sit');
  await reach(g, grove.kerb, 'Drive to <b>Seabreeze Manor</b>.', { how: 'car', r: 7 });
  await reach(g, grove.door, 'Carry the box <b>in</b>.', { r: 1.8, how: 'foot' });
  await enter(g, GROVE);
  await reach(g, roomSpot(GROVE, -3.4, -0.9), 'Find <b>your mother</b>.', { r: 1.6, how: 'foot' });
  p.locked = true;
  p.pos.set(GROVE.X - 3.2, 0, GROVE.Z - 1.2); p.heading = toward(p.pos, ma.group.position);
  g.cam.fixed = inRoom(GROVE, [-0.9, 0.7], [-4, -2.3], 1.5, 1.1).cam;
  await talk(g, [
    [TONY, 'Ma. I need to leave a few things in your closet. Winter clothes.', p],
    [RITA, 'In May.', ma],
    [TONY, "They are Gina's. She has no room.", p],
    [RITA, 'Put them where you like. Nobody asks me. What is in the box?', ma],
    [TONY, 'Shoes.', p],
    [RITA, 'It is very heavy, for shoes.', ma],
  ]);
  await say(g, '', 'He put forty thousand dollars and a pistol on the shelf above her good coat, and kissed her on the top of the head.');
  g.cam.fixed = null;
  p.locked = false;
  await walkOut(g, GROVE, 'Go back out to the <b>car</b>.');
  dismiss(g, ma);
  for (const f of fire) f?.stop?.();
  await passed(g, 'Street cred +');
}

// ---------- 3. Bad Dreams ----------
// Played as Enzo. A man he buried in the winter keeps coming back to say where the bullet is.

async function badDreams(g) {
  const { satriale, bing, marsh } = g.places, p = g.player, tony = p.human;
  const lane = { x: nodeX(0), z: marsh.z }, north = { x: nodeX(NX) + 3.6, z: bounds.minZ + 34 }, sand = g.places.chop;

  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'Enzo had not slept through a night in a week.');
  if (p.car) g.leaveCar();
  g.setNight(1);
  // The dream is in the store, where it happened.
  const store = g.places.shopRoom, dx = store.inside.x, dz = store.inside.z - 3.2;
  asOther(g, 'christopher', { x: dx + 0.2, z: dz - 0.2 }, NORTH);
  for (const a of store.ambient) a.group.visible = false;
  const emil = actor(g, 'kolar', { x: dx - 1.3, y: -0.1, z: dz - 2 }, SOUTH);
  g.hud.panic(0.35); g.cam.sway = 0.5;
  g.cam.fixed = { pos: new THREE.Vector3(dx + 3.4, 1.5, dz + 2), look: new THREE.Vector3(dx - 0.6, 1.1, dz - 1.4) };
  await fade(g, 0, 1.2);
  await talk(g, [
    ['Pieter Brandt', 'You left one in the table, Enzo. A bullet. They will dig it out of the wood, and it will have your name on it.', emil],
    [CHRIS, 'You are dead. I did it myself.', p],
    ['Pieter Brandt', 'So come and look.', emil],
  ]);
  await fade(g, 1, 0.8);
  g.hud.panic(0); g.cam.sway = 0;
  dismiss(g, emil);
  for (const a of store.ambient) a.group.visible = true;
  g.cam.fixed = null;
  // Awake, at the Pelican, at two in the morning.
  place(g, spot(bing.door, 0, 1.6), SOUTH);
  const car = propCar(g, bing.park, bing.park.h, 0x8a1c2a, 'coupe'), georgie = actor(g, 'georgie', spot(bing.door, 1.6, 2.4), WEST);
  frame(g, p.pos, georgie.group.position, { dist: 4.2 });
  await playing(g, 'Enzo Ricci', "Nico's nephew. You play him in this one");
  g.hud.fade(0, 1.2);
  await titleCard(g, 'Bad Dreams', 'The Pink Pelican, 2 a.m.');
  await talk(g, [
    [CHRIS, 'Petey. Get a shovel. Get two shovels.', p],
    [GEORGIE, 'For what?', georgie],
    [CHRIS, 'We planted something in the marsh in the winter. I want to see that it is still planted.', p],
    [GEORGIE, 'Now? It is two in the morning.', georgie],
    [CHRIS, 'When did you want to do it, lunch?', p],
  ]);
  g.cam.fixed = null;
  const with_ = follower(g, georgie);
  p.locked = false;
  await wantCar(g, car, 'Get in the <b>red coupe</b>.');
  car.driverless = false;
  await reach(g, lane, '<b>Drive</b> out to the marsh road.', { how: 'car', r: 7 });
  await reach(g, marsh, 'Walk out into the <b>reeds</b>.', { r: 2.6, how: 'foot' });
  // Digging, and a pair of headlamps.
  const dig = async (n, of) => { g.hud.objective(`Dig. &nbsp; <b>${n} of ${of}</b>`); p.locked = true; p.human.play('kneel', 'idle'); await g.wait(2.3); g.sfx?.punch?.(false); p.locked = false; };
  await dig(1, 3);
  await dig(2, 3);
  const patrol = propCar(g, { x: lane.x + 3.6, z: lane.z - 120 }, SOUTH, 0xf4f4f0, 'police');
  for (;;) {
    patrol.pos.set(lane.x + 3.6, 0, lane.z - 120); patrol.speed = 0;
    let moved = false, gone = false;
    g.hud.objective('Headlamps on the marsh road. <b>Keep still</b> until they have gone by.');
    g.updaters.push(dt => { if (gone) return false; patrol.pos.z += 13 * dt; patrol.sync?.(); if (patrol.pos.z > lane.z + 130) gone = true; return true; });
    await g.wait(1.2);
    await g.until(() => { if (p.motion !== 'idle' || p.car) moved = true; return gone || moved; });
    g.hud.objective();
    if (!moved) break;
    gone = true;
    p.locked = true;
    await fade(g, 1, 0.8);
    await say(g, '', 'The car slowed. A torch came over the reeds. They lay in six inches of water for ten minutes, and then started again.');
    await fade(g, 0, 0.8);
    p.locked = false;
  }
  g.removeCar(patrol);
  await dig(3, 3);
  p.locked = true;
  await talk(g, [
    [GEORGIE, 'Oh, Madonna. He has still got his watch on.', georgie],
    [CHRIS, 'Take the feet.', p],
  ]);
  p.locked = false;
  await wantCar(g, car, 'Carry him to the <b>car</b>.');
  const trunk = careful(g, 'The trunk', 'The trunk came up at a bump. They stopped under a street lamp to shut it, which is not where anybody wants to shut a trunk. Again.', () => { if (p.car) g.leaveCar(); car.pos.set(lane.x, 0, lane.z); car.heading = NORTH; car.speed = 0; g.enterCar(car); });
  await trunk.to(north, '<b>Drive</b> to the north end of the beach. Nothing that makes anybody look.', car);
  trunk.stop();
  await reach(g, sand, 'Out on the <b>sand</b>, past the last lamp.', { r: 2.6, how: 'foot' });
  await dig(1, 2);
  await dig(2, 2);
  p.locked = true;
  with_.on = false;
  shot(g, spot(sand, -4, 3), sand, 1.5, 1);
  await talk(g, [
    [CHRIS, 'Now nobody knows where he is but us.', p],
    [GEORGIE, 'And him.', georgie],
    [CHRIS, '...Do not say things like that to me this week.', p],
  ]);
  await fade(g, 1, 1);
  dismiss(g, georgie);
  g.removeCar(car);
  g.cam.fixed = null;
  homeAsTony(g, tony);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. The Bakery ----------
// Played as Enzo. Nico sends him for pastry. There is a line.

async function theBakery(g) {
  const { cafe, bing } = g.places, p = g.player, tony = p.human, SHOP = g.places.rooms.BEAN, clerk = SHOP.clerk;

  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'Nico sent him for pastry. It was that kind of week.');
  if (p.car) g.leaveCar();
  g.setNight(0);
  asOther(g, 'christopher', between(cafe.kerb, cafe.door, 0.4), toward(cafe.kerb, cafe.door));
  await playing(g, 'Enzo Ricci', 'You play him in this one');
  const car = propCar(g, cafe.kerb, cafe.kerb.h, 0x8a1c2a, 'coupe');
  const line = [extraAt(g, { x: SHOP.till.x, y: SHOP.Y, z: SHOP.till.z + 0.2 }, NORTH), extraAt(g, { x: SHOP.till.x + 0.2, y: SHOP.Y, z: SHOP.till.z + 1.5 }, NORTH)];
  g.cam.fixed = null;
  g.hud.fade(0, 1.2);
  await titleCard(g, 'The Bakery', 'A box of sfogliatelle, for the Pelican');
  p.locked = false;
  await reach(g, cafe.door, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });
  await enter(g, SHOP);
  const queue = { x: SHOP.till.x - 0.1, y: SHOP.Y, z: SHOP.till.z + 2.9 };
  await reach(g, queue, 'There is a line. <b>Stand in it.</b>', { r: 1.2, how: 'foot' });
  p.locked = true;
  p.pos.set(queue.x, 0, queue.z); p.heading = NORTH;
  clerk.group.rotation.y = SOUTH;
  g.cam.fixed = { pos: new THREE.Vector3(SHOP.till.x + 3.4, SHOP.Y + 1.9, SHOP.till.z + 3.4), look: new THREE.Vector3(SHOP.till.x, SHOP.Y + 1.3, SHOP.till.z - 0.4) };
  await say(g, '', 'Four minutes. Six. A woman who had come in after him was served a loaf.');
  await talk(g, [
    ['Clerk', 'Thirty-four.', clerk],
    [CHRIS, 'I have been standing here ten minutes.', p],
    ['Clerk', 'You have to take a number, sir. Thirty-four?', clerk],
    [CHRIS, 'Do you know who I am?', p],
    ['Clerk', 'A man with no number.', clerk],
    [CHRIS, '...Enzo Ricci. Remember it. You will want to write it on a cake.', p],
  ]);
  g.cam.fixed = null;
  dismiss(g, ...line);
  g.noHeat = true;
  g.giveWeapon('pistol');
  const mark = g.addNpc(clerk, { health: 600, cash: 0, stays: true });
  p.locked = false;
  g.hud.objective('<b>Do it.</b> One, in the floor, by his foot.');
  await g.until(() => mark.health < 600);
  g.hud.objective();
  g.removeNpc(clerk);
  p.locked = true;
  g.sfx?.scream();
  clerk.after = null; clerk.set('crouch');
  await talk(g, [
    ['Clerk', 'My foot! You shot me in the foot!', clerk],
    [CHRIS, 'It will heal. A box of the sfogliatelle. And the cannoli, the ones at the back you were keeping.', p],
  ]);
  g.sfx?.cash();
  p.locked = false;
  await walkOut(g, SHOP, 'Take the box and <b>go</b>.');
  clerk.set('idle'); clerk.group.rotation.y = SOUTH;
  await loseHeat(g, 2, 'Somebody has telephoned. <b>Lose the police</b> before you go near the Pelican.');
  await reach(g, bing.park, '<b>Drive</b> the box to the Pink Pelican.', { how: 'car', r: 7 });
  p.locked = true;
  let boss;
  await cut(g, () => {
    boss = actor(g, 'tony', spot(bing.door, 0, 1.4), SOUTH);
    place(g, spot(bing.door, 0.4, 3.4), NORTH, bing.park);
    frame(g, p.pos, boss.group.position, { dist: 4.2 });
  });
  await talk(g, [
    [TONY, 'Forty minutes, for pastry.', boss],
    [CHRIS, 'There was a line.', p],
    [TONY, 'Why is there a hole in the box?', boss],
  ]);
  await fade(g, 1, 1);
  dismiss(g, boss);
  g.removeCar(car);
  g.noHeat = false;
  g.pardon();
  g.cam.fixed = null;
  homeAsTony(g, tony);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. The Raid ----------
// Played as an agent with a warrant, in a house where there is nothing left to find.

async function theRaid(g) {
  const { home } = g.places, p = g.player, tony = p.human, R = kitchen(g), front = g.places.doors.find(d => d.name === 'home');

  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'Thursday, six in the evening. The Bellacostas were sitting down to eat when the bell went.');
  if (p.car) g.leaveCar();
  g.setNight(0);
  asOther(g, 'agent', spot(front.outside, 0.9, 1.6), NORTH);
  await playing(g, 'Agent Delgado', 'F.B.I. You play him in this one');
  const cars = [propCar(g, home.road, EAST, 0x8d8a8e), propCar(g, spot(home.road, 9, 0), EAST, 0x23232b)];
  const harris = actor(g, 'agent', spot(front.outside, -0.6, 0.9), NORTH), wife = actor(g, 'carmela', spot(front.outside, 0, -0.9), SOUTH);
  shot(g, spot(front.outside, 4, 4.6), spot(front.outside, 0, 0), 1.6, 1.4);
  g.hud.fade(0, 1.2);
  await titleCard(g, 'The Raid', 'North Shore, 6:04 p.m.');
  await talk(g, [
    [AGENT, 'Mrs. Bellacosta. We have a warrant for the house and the garage. We will try not to be long.', harris],
    [CARMELA, 'You have a warrant, you wipe your feet.', wife],
  ]);
  await fade(g, 1, 0.6);
  dismiss(g, harris, wife);
  intoHome(g);
  const at = (x, z) => roomSpot(R, x, z);
  const fam = { tony: actor(g, 'tony', at(-1.7, -1.5), WEST), carmela: actor(g, 'carmela', at(-6.2, -1.5), EAST), aj: actor(g, 'aj', at(-5.4, 0.9), EAST), meadow: actor(g, 'meadow', at(-2.6, 0.9), WEST) };
  const boss = actor(g, 'agent', at(-0.4, 2.4), WEST);
  await fade(g, 0, 0.6);
  p.locked = false;
  const finds = [
    'The kitchen drawers: takeaway menus, batteries, a rosary, and the instructions for a bread machine.',
    'The freezer: steaks. Forty pounds of steaks, and nothing under them.',
    'The den: a computer. It goes in a box. It will turn out to be full of homework.',
    'The hall cupboard. A bowl comes off the shelf with the coats, and breaks on the tile.'];
  await rounds(g, [at(-4, -3.6), at(-6.1, 1.4), at(3, -1.6), at(-3.4, 3.4)], 'Search the house. <b>Everything.</b>', async k => {
    p.locked = true;
    p.human.play('pickup', 'idle');
    if (k === 3) g.sfx?.crash?.(0.4);
    await say(g, '', finds[k]);
    p.locked = false;
  }, { r: 1.5 });
  p.locked = true;
  g.cam.fixed = inRoom(R, [-3.6, 3.4], [-3.2, -0.6], 1.6, 1.2).cam;
  await talk(g, [
    [TONY, "That was my mother-in-law's.", fam.tony],
    [AGENT, 'Delgado. Pick it up.', boss],
  ]);
  p.human.play('pickup', 'idle');
  await say(g, '', 'Agent Delgado picked up the pieces of a bowl while a gangster watched him do it. It was the only thing the Bureau took out of that house all week that it was sorry about.');
  await fade(g, 1, 1);
  dismiss(g, boss, ...Object.values(fam));
  for (const h of p.inside?.hide || []) h.group.visible = true;
  p.inside = null;
  for (const c of cars) g.removeCar(c);
  g.cam.fixed = null;
  homeAsTony(g, tony);
  // Afterwards, at the table.
  await roomScene(g, inRoom(R, [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    aj: actor(g, 'aj', roomSpot(q, -4.6, 0.7), NORTH),
    meadow: actor(g, 'meadow', roomSpot(q, -3.2, 0.7), NORTH),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [AJ, 'Why do they hate us?', cast.aj],
      [TONY, 'They do not hate us. It is a job. They get a pension out of it.', cast.tony],
      [MEADOW, 'One of them was Italian. Delgado.', cast.meadow],
      [TONY, 'He was. And somewhere his mother tells the neighbours he is in insurance.', cast.tony],
      [CARMELA, 'Eat. It has been in and out of the oven twice.', cast.carmela],
    ]);
  });
  place(g, home.drive, EAST, home.car);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. In the Paper ----------
// A man wants his name known. Then it is.

async function inThePaper(g) {
  const { bing, cafe, diner, gas } = g.places, p = g.player, tony = p.human, his = g.places.flat || aHouse(g, bing.door, 260);

  await g.wait(1);
  g.hud.card('In the Paper', "Enzo's place");
  await phone(g, ADRIANA, 'He will not get off the couch. He says he has no arc. I do not know what that is, and I do not think he does.');
  g.hud.card();
  const chris = actor(g, 'christopher', spot(his.door, 0.2, 1.3), SOUTH);
  await reach(g, his.kerb, "Drive to <b>Enzo's place</b>.");
  await reach(g, spot(his.door, 0.2, 3.2), 'He is on the <b>step</b>.', { r: 1.5, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, chris.group.position);
  frame(g, p.pos, chris.group.position, { dist: 4 });
  await talk(g, [
    [TONY, 'You shot a man in a bakery.', p],
    [CHRIS, 'In the foot.', chris],
    [TONY, 'What is the matter with you?', p],
    [CHRIS, 'Duffy is dead, and he is in the newspaper. A soldier, they called him. I am alive and I am nobody. Where is my name?', chris],
    [TONY, 'Your name. The whole point of the thing is that nobody knows your name.', p],
    [CHRIS, 'I dream about a man I put in the ground. I think I have the cancer.', chris],
    [TONY, 'You have self-pity. There is a lot of it going round. Go to work.', p],
  ]);
  await fade(g, 1, 1);
  dismiss(g, chris);
  g.cam.fixed = null;
  // The next morning.
  await say(g, '', 'At seven the next morning his mother telephoned. She had seen the newspaper.');
  asOther(g, 'christopher', spot(his.door, 0.2, 1.6), SOUTH);
  await playing(g, 'Enzo Ricci', 'You play him in this one');
  const car = propCar(g, his.kerb, his.kerb.h, 0x8a1c2a, 'coupe');
  await fade(g, 0, 1);
  p.locked = false;
  await wantCar(g, car, 'Get in the <b>red coupe</b>.');
  car.driverless = false;
  const said = ['Page eleven, under the furniture sale. He read it standing in the road.', '"Enzo Ricci, reputed associate of the Bellacosta crew." Spelled right.', 'He took every copy in the box, and left the quarter.'];
  await rounds(g, [cafe.kerb, (diner || gas).kerb, bing.park], '<b>Drive</b> round the newspaper boxes. Take every copy.', async k => { p.human.play?.('pickup', 'idle'); await say(g, '', said[k]); });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  const passer = extraAt(g, spot(p.pos, 2, 1.2), toward(spot(p.pos, 2, 1.2), p.pos));
  frame(g, p.pos, passer.group.position, { dist: 4 });
  await talk(g, [
    [CHRIS, 'Hey. You. That is me. Ricci. With an S in the middle.', p],
    ['Passer-by', 'Congratulations?', passer],
  ]);
  await fade(g, 1, 1);
  g.untrack(passer.group);
  g.removeCar(car);
  g.cam.fixed = null;
  await say(g, '', 'At Seabreeze Manor that afternoon Rita Bellacosta mentioned to her brother-in-law, in passing, the way one mentions the weather, that her son was seeing a psychiatrist.');
  homeAsTony(g, tony);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode eight complete', 5000);
}

// ========== Episode Nine: Away Game ==========
// A soccer coach who is leaving, fathers who would rather he stayed, and then something that changes what they
// want. And a walk in the park with Uncle Sergio. Follows the plot of the ninth episode; every line is written for the game.

const HAUSER = 'Coach Brody';

// ---------- 1. The Coach ----------
// The semi-final, and an announcement on the touchline.

async function theCoach(g) {
  const { home, school } = g.places, p = g.player, lot = school.lot, line = spot(lot, -9, 5);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('The Coach', 'Saturday morning');
  const meadow = actor(g, 'meadow', spot(home.drive, 2, 0.5), WEST), ride = follower(g, meadow, { pace: 3.2 });
  await say(g, MEADOW, 'Dad! Kick-off is at ten. If I am late Coach benches me, and it is the semi-final.', 3.6);
  g.hud.card();
  // The field is there before they are: the coach, the girls, two fathers on the line.
  const coach = actor(g, 'hauser', spot(lot, 1, -7), SOUTH), artie = actor(g, 'artie', spot(line, 1.6, -0.4), NORTH), sil = actor(g, 'silvio', spot(line, 3.2, 0), NORTH);
  const girl = k => ({ body: 'female', shirt: 0x2f56c8, tee: true, pants: 0xf4f4f0, shoes: 0xf2efe8, hair: [0x2a1a14, 0xd9b25a, 0x7a3b1a, 0x111111][k % 4], hairMesh: 'long', height: 0.88, head: 1.1 });
  const team = [[-5, -3], [3, -2], [7, 1], [-2, 2], [5, 5]].map(([x, z], k) => extraAt(g, spot(lot, x, z), k % 2 ? EAST : WEST, k % 2 ? 'run' : 'idle', girl(k)));
  for (;;) {
    g.hud.objective('Get in the <b>car</b> with Lucia.');
    await g.until(() => p.car);
    const hush = banter(g, [[MEADOW, 'Coach Brody says I read the game better than anybody he has had.'], [TONY, 'You get that from me.'], [MEADOW, 'He says a scout from a university is coming in the spring.'], [TONY, 'For you?'], [MEADOW, 'For him.']]);
    const ok = await against(g, school.gate, '<b>Drive</b> Lucia to the match.', 100, { r: 7 });
    hush();
    if (ok) break;
    p.locked = true;
    await fade(g, 1, 0.8);
    await say(g, '', 'They came through the gate at ten past. She did not speak to him again until Tuesday. He drove it again.');
    const c = p.car || g.tonyCar; g.enterCar(c); c.pos.set(home.road.x, 0, home.road.z); c.speed = 0;
    await fade(g, 0, 0.8);
    p.locked = false;
  }
  await reach(g, line, 'Stand on the <b>touchline</b> with the other fathers.', { r: 2, how: 'foot' });
  p.locked = true;
  ride.on = false;
  meadow.group.position.set(lot.x + 0.5, groundAt(lot.x, lot.z), lot.z + 0.5); meadow.group.visible = true; meadow.set('run');
  p.pos.set(line.x, 0, line.z); p.heading = NORTH;
  shot(g, spot(line, -3.4, 2.6), spot(line, 2.4, -1), 1.6, 1.3);
  await talk(g, [
    [ARTIE, 'Your girl is the best one out there, Nico. Mine runs like she is late for a bus.', artie],
    [SILVIO, 'It is the coach. Three years ago this school could not beat a convent.', sil],
  ]);
  await say(g, '', 'Our Lady of the Bay won four to one. Lucia made two of them and scored the last.');
  for (const t of team) t.set('idle');
  meadow.set('idle');
  coach.group.position.set(line.x + 1.2, groundAt(line.x, line.z), line.z - 2.6); coach.group.rotation.y = SOUTH;
  await talk(g, [
    [HAUSER, 'Gentlemen. I wanted the fathers to hear it from me, and not in a letter. I have taken a job at a university, upstate. This is my last season.', coach],
    [TONY, 'In the middle of a winning streak.', p],
    [HAUSER, 'It is a very good job, Mr. Bellacosta.', coach],
  ]);
  coach.group.visible = false;
  await talk(g, [
    [ARTIE, 'So that is that.', artie],
    [TONY, 'Nothing is ever that. A man can be shown he is appreciated.', p],
    [SILVIO, 'A television. Everybody likes a television.', sil],
    [TONY, 'A big one.', p],
  ]);
  await cut(g, () => { dismiss(g, coach, artie, sil, meadow, ...team); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. A Gift ----------
// Played as Augie. Fifty inches, a pickup, and a man who will not take it.

async function aGift(g) {
  const { bing, pawn, school } = g.places, p = g.player, tony = p.human, his = aHouse(g, school.gate, 300), dh = his.door.h ?? SOUTH, step = spot(his.door, 0, Math.cos(dh) * 2.6);

  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'Showing appreciation fell to Augie Pellegrino, who had opinions about it.');
  if (p.car) g.leaveCar();
  g.setNight(0);
  asOther(g, 'paulie', spot(bing.door, 0, 1.6), SOUTH);
  await playing(g, 'Augie', 'Soldier. You play him in this one');
  const truck = propCar(g, bing.park, bing.park.h, 0x3b4a66, 'pickup'), chris = actor(g, 'christopher', spot(bing.door, 1.6, 2.6), WEST);
  const coach = actor(g, 'hauser', spot(his.door, 0, Math.cos(dh) * 1.1), dh);
  frame(g, p.pos, chris.group.position, { dist: 4.2 });
  g.hud.fade(0, 1.2);
  await titleCard(g, 'A Gift', 'From the fathers');
  await talk(g, [
    [CHRIS, 'Fifty inches. It is in the back room at the pawnbroker. He is expecting you.', chris],
    [PAULIE, 'I am a made man, and I am delivering a television.', p],
    [CHRIS, 'With a remote.', chris],
  ]);
  g.cam.fixed = null;
  dismiss(g, chris);
  p.locked = false;
  await wantCar(g, truck, 'Get in the <b>pickup</b>.');
  truck.driverless = false;
  await reach(g, pawn.kerb, "<b>Drive</b> to the pawnbroker's.", { how: 'car', r: 7 });
  p.locked = true;
  truck.speed = 0;
  await say(g, '', 'It took two men and a blanket, and Augie supervised.');
  p.locked = false;
  // Three knocks cost a stop by the kerb, not the whole drive again (the likely cause of a 448 s bot clear).
  const load = careful(g, 'The screen', 'Something inside the box went "tink". Augie pulled over, listened to it for a while, and drove on slower.', () => { if (p.car !== truck) { if (p.car) g.leaveCar(); g.enterCar(truck); } truck.speed = 0; });
  await load.to(his.kerb, "<b>Drive</b> it to the coach's house. Glass side up.", truck);
  load.stop();
  await reach(g, step, 'Carry it to the <b>door</b>.', { r: 1.5, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, coach.group.position);
  frame(g, p.pos, coach.group.position, { dist: 4 });
  await talk(g, [
    [HAUSER, 'What is this?', coach],
    [PAULIE, 'A token. From the fathers. So you know how the team feels about you staying.', p],
    [HAUSER, 'I cannot accept that. Please thank Mr. Bellacosta for me. But I am going, and it is not about a television.', coach],
    [PAULIE, 'It has a picture inside the picture. You can watch two games.', p],
    [HAUSER, 'Good night.', coach],
  ]);
  await say(g, '', 'Augie left it on the lawn, on the principle that a gift cannot be handed back if nobody is holding it.');
  g.cam.fixed = null;
  dismiss(g, coach);
  p.locked = false;
  await wantCar(g, truck, 'Get in the <b>pickup</b>.');
  const hush = banter(g, [[PAULIE, 'A university. What does a university want with soccer.'], [PAULIE, 'In my day you gave a man a television, he stayed where he was.']]);
  await reach(g, bing.park, '<b>Drive</b> back to the Pelican.', { how: 'car', r: 7 });
  hush();
  p.locked = true;
  await fade(g, 1, 1);
  g.removeCar(truck);
  homeAsTony(g, tony);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Away Game ----------
// A walk round the pond with Uncle Sergio, who is back from Florida with something he does not want known.

async function boca(g) {
  const { park } = g.places, p = g.player, bench = park.bench, pond = park.pond;

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Away Game', 'The park');
  await phone(g, JUNIOR, 'I am back from Florida. Come and walk with me. The doctor says I should walk, and I will not do it alone, like a widow.');
  g.hud.card();
  const junior = actor(g, 'junior', spot(bench, 0, 0.2), SOUTH, 'sit'), mikey = actor(g, 'mikey', spot(park.kerb, -2, -2.4), WEST), car = propCar(g, spot(park.kerb, 0, -9), park.kerb.h, 0x55525a);
  await reach(g, park.kerb, 'Drive to the <b>park</b>.');
  await reach(g, spot(bench, 1.8, 1.6), 'He is on the <b>bench</b>.', { r: 1.6, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, junior.group.position);
  shot(g, spot(bench, 0.6, 5), spot(bench, 0.4, 0.6), 1.6, 1.1);
  await talk(g, [
    [JUNIOR, 'Florida. Seventy-eight degrees, and everybody is dying. I loved it.', junior],
    [TONY, 'I hear you had company.', p],
    [JUNIOR, 'A friend. Sixteen years. It is nobody else\'s business. Help me up.', junior],
  ]);
  g.cam.fixed = null;
  junior.set('idle');
  junior.group.position.set(bench.x + 0.6, groundAt(bench.x, bench.z), bench.z + 1.4);
  const walk = follower(g, junior, { gap: 1.5, pace: 2.6, runs: false });
  walk.pos.copy(junior.group.position);
  p.locked = false;
  // Three stretches of path, and what gets said on each.
  const legs = [
    [spot(pond, 11.5, 4), [[TONY, 'Gina hears things at the nail place. About the away games. About how attentive you are.'], [JUNIOR, 'Who said that? Who is saying that?'], [TONY, 'It is a compliment, Uncle Serge. In some circles.']]],
    [spot(pond, 2, 12), [[JUNIOR, 'You think it is funny. A man of my age, in my position. If that goes round, they will make jokes at the table.'], [TONY, 'I would never.'], [JUNIOR, 'You are doing it now.']]],
    [spot(pond, -11.5, 3), [[JUNIOR, 'At least I can talk to a woman without paying her by the hour. With a diploma on her wall.'], [TONY, '...What did you say?'], [JUNIOR, 'I said what I said. You walk on. My hip hurts.']]],
  ];
  for (const [at, lines] of legs) {
    await reach(g, at, 'Walk round the <b>pond</b> with him. He does not hurry.', { r: 2.2, how: 'foot' });
    for (const [who, text] of lines) await say(g, who, text);
  }
  p.locked = true;
  walk.stay = true;
  junior.group.rotation.y = toward(junior.group.position, p.pos);
  frame(g, p.pos, junior.group.position, { dist: 4.4 });
  await say(g, '', 'He ran through who knew, on the way back to the car. It was a short list, and he did not like one name on it.');
  await say(g, '', 'That night Sergio Bellacosta ended sixteen years with one telephone call, so that there would be nothing left for anybody to laugh at.');
  await cut(g, () => { walk.on = false; dismiss(g, junior, mikey); g.removeCar(car); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. What Lucia Said ----------
// Something the team knows and the school does not. Then two men in a parked car, played as Frankie.

async function whatMeadowSaid(g) {
  const { home, bing, bingRoom: club, school } = g.places, p = g.player, tony = p.human, front = g.places.doors.find(d => d.name === 'home').outside, his = aHouse(g, school.gate, 300);
  let sil, paulie, chris;

  await g.wait(1);
  g.hud.card('What Lucia Said', 'North Shore');
  await say(g, '', 'On Monday Lucia came home from practice and did not go to her room.');
  g.hud.card();
  await reach(g, home.road, 'Drive <b>home</b>.');
  await reach(g, front, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    meadow: actor(g, 'meadow', roomSpot(q, -4, 0.7), NORTH),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [MEADOW, 'Ally is in the hospital. She took something. They say she is going to be all right.', cast.meadow],
      [CARMELA, 'Ally? Why would a girl like that...', cast.carmela],
      [MEADOW, 'Because of Coach Brody. He has been seeing her. Since the autumn. She is fifteen, Mom.', cast.meadow],
      [TONY, '...Who else knows this?', cast.tony],
      [MEADOW, 'The team. Not the school. She made every one of us swear.', cast.meadow],
      [TONY, 'Go upstairs.', cast.tony],
    ]);
    await say(g, '', 'He stood in the kitchen for a while with one hand flat on the counter. Gina knew the look, and did not ask what it meant.');
  });
  place(g, home.drive, EAST, home.car);
  await fade(g, 0, 1);
  p.locked = false;
  const room = await intoBing(g, 'Drive to the <b>Pink Pelican</b>.', c => {
    sil = actor(g, 'silvio', spot(c.door, 2.2, -1.2), WEST); paulie = actor(g, 'paulie', spot(c.door, 0.8, -2.2), SOUTH); chris = actor(g, 'christopher', spot(c.door, -0.8, -2.2), SOUTH);
  });
  await cut(g, () => { place(g, room.door, NORTH, bing.park); frame(g, p.pos, paulie.group.position, { dist: 5 }); }, 0.4);
  await talk(g, [
    [TONY, 'The coach. He does not get as far as the university.', p],
    [PAULIE, 'The television man? I carried a television up his path.', paulie],
    [TONY, 'He has been at one of the girls. A child. She is in the hospital.', p],
    [SILVIO, '...Say when.', sil],
    [TONY, 'Find out where he is at night. Then you wait until I say.', p],
  ]);
  g.cam.fixed = null;
  p.locked = false;
  await walkOut(g, club, 'Go out to the <b>car</b>.');
  dismiss(g, sil, paulie, chris);
  // Frankie, that night, outside the school.
  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'Evening practice finished at eight.');
  g.setNight(1);
  asOther(g, 'silvio', spot(school.gate, -14, 3), EAST);
  await playing(g, 'Frankie Fresco', "Nico's right hand. You play him in this one");
  const mine = propCar(g, spot(school.gate, -14, 0), EAST, 0x23232b), wagon = propCar(g, school.gate, EAST, 0xb9a58a, 'suv');
  const kid = actor(g, 'christopher', spot(school.gate, -12.4, 3.6), WEST), with_ = follower(g, kid);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await wantCar(g, mine, 'Get in the <b>black sedan</b>.');
  mine.driverless = false;
  for (;;) {
    dispatch(g, wagon, school.gate, his.kerb, 9);
    if (await tail(g, wagon, his.kerb, "<b>Follow the</b> coach's wagon home. Stay back.")) break;
    p.locked = true;
    await say(g, CHRIS, 'We lost him. Go round. He will come out of the school gate again, he forgot his whistle.', 3.4);
    await cut(g, () => { g.enterCar(mine); mine.pos.set(school.gate.x - 14, 0, school.gate.z); mine.heading = EAST; mine.speed = 0; wagon.pos.set(school.gate.x, 0, school.gate.z); wagon.sync?.(); });
    p.locked = false;
  }
  p.locked = true;
  if (p.car) p.car.speed = 0;
  with_.on = false;
  await say(g, '', 'They parked under a tree with the engine off. Enzo ate sunflower seeds. The telephone did not ring.');
  await fade(g, 1, 1);
  dismiss(g, kid);
  g.removeCar(mine); g.removeCar(wagon);
  homeAsTony(g, tony);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. Hesitation ----------
// A friend at the door, a doctor's question, and a car under a tree with its telephone switched off.

async function hesitation(g) {
  const { melfi, school } = g.places, p = g.player, front = g.places.doors.find(d => d.name === 'home').outside, his = aHouse(g, school.gate, 300), dh = his.door.h ?? SOUTH;
  const office = g.places.doors.find(d => d.name === "Dr. Vos's office"), along = { x: Math.sin(his.kerb.h), z: Math.cos(his.kerb.h) };

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Second Thoughts', 'North Shore, nine at night');
  const artie = actor(g, 'artie', spot(front, 0.3, 1.4), SOUTH);
  await say(g, '', 'Gus Amato came to the house that night, and would not come in.');
  g.hud.card();
  await reach(g, spot(front, 0.3, 3.4), 'Gus is at the <b>door</b>.', { r: 1.6, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, artie.group.position);
  frame(g, p.pos, artie.group.position, { dist: 4 });
  await talk(g, [
    [ARTIE, 'Dolores heard, from one of the mothers. And then I heard what you mean to do about it.', artie],
    [TONY, 'You heard nothing.', p],
    [ARTIE, 'I wanted to do it myself, Nico. I stood in my kitchen holding a knife. And then what am I? What do I tell my girl I am?', artie],
    [TONY, 'You tell her nothing. That is how it is done.', p],
    [ARTIE, 'There are police. It is what they are for. Just this one time, let it be them.', artie],
    [TONY, 'Go home, Gus.', p],
  ]);
  await cut(g, () => { dismiss(g, artie); g.cam.fixed = null; });
  p.locked = false;
  await reach(g, melfi.kerb, "Drive to <b>Dr. Vos's office</b>. She is seeing him late.");
  await reach(g, office.outside, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });
  await therapy(g, [
    [TONY, 'A man hurt a child. Everybody knows it. And I am supposed to wait for twelve people and a judge.'],
    [MELFI, 'Why does it fall to you?'],
    [TONY, 'Because I can. Because nobody else will.'],
    [MELFI, 'Somebody else will. There is a whole machinery for it. It is slow, and it is often stupid, and it is not you.'],
    [TONY, 'You want me to do nothing.'],
    [MELFI, 'I want to know why doing nothing is the one thing you cannot bear.'],
    [TONY, '...I have to make a telephone call.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.setNight(1);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await say(g, TONY, 'Frankie. Pick up. ...Pick up.', 2.8);
  await say(g, '', 'The telephone in the car under the tree had been switched off, the way he had taught them.');
  // Get there before they stop waiting.
  const sil = actor(g, 'silvio', { x: his.kerb.x - along.x * 9 + along.z * 2, z: his.kerb.z - along.z * 9 - along.x * 2 }, his.kerb.h), kid = actor(g, 'christopher', { x: his.kerb.x - along.x * 10.6 + along.z * 2.4, z: his.kerb.z - along.z * 10.6 - along.x * 2.4 }, his.kerb.h);
  const theirs = propCar(g, { x: his.kerb.x - along.x * 12, z: his.kerb.z - along.z * 12 }, his.kerb.h, 0x23232b), coach = actor(g, 'hauser', spot(his.door, 0, Math.cos(dh) * 1.1), dh);
  coach.group.visible = false;
  for (;;) {
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    if (await against(g, his.kerb, "<b>Drive</b> to the coach's street before they stop waiting.", 105, { r: 7 })) break;
    p.locked = true;
    await fade(g, 1, 0.8);
    await say(g, '', 'He was two minutes late. He was always going to be two minutes late, unless he drove it again.');
    const c = p.car || g.tonyCar; g.enterCar(c); c.pos.set(melfi.kerb.x, 0, melfi.kerb.z); c.heading = melfi.kerb.h; c.speed = 0;
    await fade(g, 0, 0.8);
    p.locked = false;
  }
  p.locked = true;
  await cut(g, () => {
    const at = { x: his.kerb.x - along.x * 7 + along.z * 2.2, z: his.kerb.z - along.z * 7 - along.x * 2.2 };
    place(g, at, toward(at, sil.group.position), his.kerb);
    sil.group.rotation.y = kid.group.rotation.y = toward(sil.group.position, at);
    frame(g, p.pos, sil.group.position, { dist: 4.6 });
  });
  await talk(g, [
    [TONY, 'Go home.', p],
    [SILVIO, 'Tone?', sil],
    [CHRIS, 'We have been sitting here four hours.', kid],
    [TONY, 'Somebody is going to telephone a detective tonight. Nobody will ever know who. Go home.', p],
  ]);
  // And then the other machinery.
  const cars = [propCar(g, { x: his.kerb.x + along.x * 60, z: his.kerb.z + along.z * 60 }, his.kerb.h + Math.PI, 0xf4f4f0, 'police'), propCar(g, { x: his.kerb.x + along.x * 72, z: his.kerb.z + along.z * 72 }, his.kerb.h + Math.PI, 0xf4f4f0, 'police')];
  let rolling = true;
  g.updaters.push(dt => { if (!rolling) return false; for (const [k, c] of cars.entries()) { const stop = 6 + k * 8, d = (c.pos.x - his.kerb.x) * along.x + (c.pos.z - his.kerb.z) * along.z; if (d > stop) { c.pos.x -= along.x * 11 * dt; c.pos.z -= along.z * 11 * dt; c.sync?.(); } } return true; });
  shot(g, between(his.kerb, his.door, -0.6), his.door, 1.5, 1.4);
  await say(g, '', 'Twenty minutes later two cars came up the street with their lamps off, and stopped at the right house.');
  coach.group.visible = true;
  const cops = [actor(g, 'cop', spot(his.door, -0.9, Math.cos(dh) * 2.2), dh + Math.PI), actor(g, 'cop', spot(his.door, 0.9, Math.cos(dh) * 2.4), dh + Math.PI)];
  await say(g, '', 'He came to the door in his socks. He did not ask them what it was about.');
  await fade(g, 1, 1);
  rolling = false;
  dismiss(g, sil, kid, coach, ...cops);
  for (const c of [theirs, ...cars]) g.removeCar(c);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. I Didn't Hurt Nobody ----------
// The one time he did nothing. He celebrates it badly.

async function didntHurtNobody(g) {
  const { home, bing, bingRoom: club } = g.places, p = g.player, front = g.places.doors.find(d => d.name === 'home').outside;
  let sil;

  await g.wait(1);
  g.setNight(1);
  g.hud.card("No Harm Done", 'The Pink Pelican');
  await say(g, '', 'It was on the eleven o\'clock news. Nico watched it from a bar stool.');
  g.hud.card();
  const room = await intoBing(g, 'Go to the <b>Pink Pelican</b>.', c => { sil = actor(g, 'silvio', spot(c.door, 2.2, -1.2), WEST); });
  await cut(g, () => { place(g, room.door, NORTH, bing.park); frame(g, p.pos, sil.group.position, { dist: 4.4 }); }, 0.4);
  await talk(g, [
    [SILVIO, 'That is four.', sil],
    [TONY, 'I did not hurt nobody, Frankie.', p],
    [SILVIO, 'I know. I was there for it.', sil],
    [TONY, 'Pour one for the machinery.', p],
  ]);
  g.cam.fixed = null;
  p.locked = false;
  await walkOut(g, club, 'Go out to the <b>car</b>. Carefully.');
  dismiss(g, sil);
  g.hud.panic(0.22); g.cam.sway = 1;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  const mine = p.car;
  const weave = careful(g, 'The car', 'He put it into a hedge. Somebody very kind backed it out for him and pointed him at the road again.', () => { g.enterCar(mine); mine.pos.set(bing.park.x, 0, bing.park.z); mine.heading = bing.park.h; mine.speed = 0; });
  await weave.to(home.road, '<b>Drive</b> home. The road will not hold still.');
  weave.stop();
  await reach(g, front, 'Find the <b>front door</b>.', { r: 1.8, how: 'foot' });
  g.hud.panic(0.12);
  // In the living room, by the couch he will not get as far as by himself.
  await roomScene(g, inRoom(kitchen(g), [14.6, 2.6], [11.8, -1], 1.5, 0.9), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, 13, -0.2), toward(roomSpot(q, 13, -0.2), roomSpot(q, 11.6, -0.9))),
    tony: actor(g, 'tony', roomSpot(q, 11.6, -0.9), EAST, 'crouch'),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'Nico? It was on the news. They arrested the coach from Our Lady of the Bay.', cast.carmela],
      [TONY, 'I did not hurt nobody.', cast.tony],
      [CARMELA, 'What are you talking about? Get up off my floor.', cast.carmela],
      [TONY, 'I did not hurt nobody, Gina. I got it right. One time.', cast.tony],
    ]);
    await say(g, '', 'She got him as far as the couch.');
  }, { night: 1 });
  g.hud.panic(0); g.cam.sway = 0;
  await say(g, '', 'In a house across town Sergio Bellacosta sat with the lamps off, thinking about a nephew who told his troubles to a doctor, and what else a man like that might tell.');
  g.setNight(0);
  place(g, home.drive, EAST, home.car);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode nine complete', 5000);
}

// ========== Episode Ten: The Waiting Room ==========
// Sergio has started to wonder what a nephew tells a doctor on Thursdays, and has a car parked outside to find out.
// Nico has to keep her door out of it. Every line is written for the game.

const RUDY = 'Rudy Vance', GREY = 0x8d8a8e;
// A choice in a conversation (#menu). Enter, a tap, or 30 s without an answer takes the first, which is always the safe one.
function choose(g, title, labels) {
  return new Promise(resolve => g.hud.menu(title, labels.map((label, k) => ({ label, key: 'Digit' + (k + 1) })), code => resolve(Number(code.slice(5)) - 1), { choice: true }));
}
// Along the street from a kerb: `d` metres one way or the other, and `out` metres further from the shop (less is nearer it).
const kerbWay = (kerb, door) => {
  const a = { x: Math.sin(kerb.h), z: Math.cos(kerb.h) }, o = { x: kerb.x - door.x, z: kerb.z - door.z }, l = Math.hypot(o.x, o.z) || 1;
  return (d, out = 0) => ({ x: kerb.x + a.x * d + o.x / l * out, z: kerb.z + a.z * d + o.z / l * out, h: kerb.h });
};
// His own car, at a kerb, with him at the wheel.
function atWheel(g, at) {
  const p = g.player, car = g.tonyCar && !g.tonyCar.wreck ? g.tonyCar : p.car;
  if (!car) return;
  if (p.car && p.car !== car) g.leaveCar();
  outdoors(g);
  car.pos.set(at.x, 0, at.z); car.heading = at.h ?? car.heading; car.speed = 0; car.sync?.();
  if (p.car !== car) g.enterCar(car);
}

// ---------- 1. Parked Outside ----------
// A grey sedan across from Dr. Vos's door, on a Thursday. Nico watches the watcher, and follows him to whoever sent him.

async function parkedOutside(g) {
  const { melfi, diner } = g.places, p = g.player, way = kerbWay(melfi.kerb, melfi.door);

  p.locked = true;
  await fade(g, 1, 1);
  atWheel(g, way(0));
  g.setNight(0);
  const sedan = propCar(g, way(-26), melfi.kerb.h, GREY), jp = way(-26, -2.4), joey = actor(g, 'mikey', jp, toward(jp, way(0)));
  g.cam.fixed = null;
  g.hud.fade(0, 1.2);
  await titleCard(g, 'Parked Outside', "Dr. Vos's street, ten to four");
  await say(g, '', 'A grey sedan had been parked up the street since three, with a man beside it reading the same page of a newspaper.', 4.2);
  await say(g, TONY, '...I know that car.', 2.2);
  p.locked = false;
  // Sit and watch, out of his eye line. Driving up to him starts it again.
  const blip = { x: jp.x, z: jp.z, color: '#ff3b4a', r: 16 };
  g.blips.push(blip);
  for (let tries = 0; ; tries++) {
    let t = 0, last = g.time, seen = false;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last), d = Math.hypot(p.pos.x - jp.x, p.pos.z - jp.z);
      last = g.time;
      if (!p.locked && !g.paused) t += dt;
      seen = d < 16;
      g.eavesdrop = { near: d < 30, seen, radius: 16, meter: Math.min(1, t / 20) };
      g.hud.objective(`Stake-out. <b>Sit tight</b> and keep away from the <b>grey sedan</b>: don't let him see you. <b>0:${String(Math.max(0, Math.ceil(20 - t))).padStart(2, '0')}</b>`);
      return seen || t >= 20;
    });
    g.hud.objective();
    if (!seen || tries >= 2) break;
    p.locked = true;
    await fade(g, 1, 0.6);
    await say(g, '', 'The newspaper came down an inch. Nico went round the block and parked where he had been.', 3.4);
    atWheel(g, way(0));
    await fade(g, 0, 0.6);
    p.locked = false;
  }
  g.eavesdrop = null;
  g.blips.splice(g.blips.indexOf(blip), 1);
  // A picture, for when it comes to it: there is a camera in the glove box from Benny's birthday.
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', "There was a camera in the glove box, left over from Benny's birthday.", 2.8);
  await photograph(g, joey, 'the man by the grey sedan', spot(p.pos, 0, 0));
  g.cam.fixed = null;
  await say(g, TONY, "Joey Finelli. My uncle's driver. Outside my doctor's.", 3);
  // He folds the paper and goes. Where he goes is who sent him.
  joey.group.visible = false;
  sedan.driverless = true;
  p.locked = false;
  for (let tries = 0; ; tries++) {
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    dispatch(g, sedan, sedan.pos, diner.kerb, 9);
    if (await tail(g, sedan, diner.kerb, '<b>Follow</b> the grey sedan, and don\'t lose it. Not too close.')) break;
    if (tries >= 1) { await say(g, TONY, 'Never mind. I know where he eats.', 2.4); break; }
    p.locked = true;
    await say(g, '', 'Gone. Nico went back round, and there it was at the lights, the way a man drives when he has nowhere to be.', 3.8);
    await cut(g, () => { atWheel(g, way(0)); sedan.nav = null; sedan.pos.set(way(-26).x, 0, way(-26).z); sedan.heading = melfi.kerb.h; sedan.speed = 0; sedan.sync?.(); });
    p.locked = false;
  }
  p.locked = true;
  if (p.car) p.car.speed = 0;
  const dway = kerbWay(diner.kerb, diner.door), seat = between(diner.kerb, diner.door, 0.7), junior = actor(g, 'junior', seat, toward(seat, diner.kerb));
  await cut(g, () => {
    sedan.nav = null; sedan.pos.set(dway(-6).x, 0, dway(-6).z); sedan.heading = diner.kerb.h; sedan.speed = 0; sedan.sync?.();
    joey.group.visible = true; joey.group.position.set(seat.x + 1.2, groundAt(seat.x + 1.2, seat.z), seat.z); joey.group.rotation.y = toward(joey.group.position, seat);
    shot(g, dway(30, 1), seat, 1.5, 1.3);
  });
  await say(g, '', 'At the luncheonette Joey Finelli leaned down to the table in the window, and Uncle Sergio listened without putting down his fork.', 4.6);
  await say(g, TONY, 'Fifty minutes a week. That is all I get that is mine.', 3);
  await say(g, '', 'He missed his four o\'clock for the first time in a year.', 2.8);
  await cut(g, () => { dismiss(g, joey, junior); g.removeCar(sedan); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. Fifty Minutes ----------
// The next Thursday. Whether to tell her somebody is watching her door, and what that changes.

async function fiftyMinutes(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Fifty Minutes', 'Thursday, four o\'clock');
  await say(g, '', 'A week later the street outside her office was empty. He drove round it twice to be sure.');
  g.hud.card();
  await toMelfi(g, "Thursday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [MELFI, 'You missed last week. You have never missed.'],
    [TONY, 'Something came up. Somebody was parked outside. Watching your door.'],
    [MELFI, 'Watching for you?'],
    [TONY, 'For me. Family. He wants to know what I say in here.'],
    [MELFI, 'And what would you like to do about that?'],
  ]);
  const told = await choose(g, 'Does he tell her who sent the car?', ['Tell her the truth: it is his uncle, and she should know (recommended)', 'Say nothing. Handle it himself']) === 0;
  (g.choices ??= {}).vos = told ? 'told' : 'quiet';
  await therapy(g, told ? [
    [TONY, 'It is my uncle. He is old, and he is scared of what I might say to a doctor. You should know that, coming in and out of here.'],
    [MELFI, 'Thank you for telling me. That cannot have been easy.'],
    [MELFI, 'People need a reason a man goes to a doctor every week. Give them a dull one. My colleague downstairs treats backs.'],
    [MELFI, 'Here is his card. He is real. He will even see you, if you ask nicely.'],
    [TONY, 'A back doctor. ...My uncle has a bad back. He will believe a back.'],
  ] : [
    [TONY, 'I will take care of it.'],
    [MELFI, 'That is what worries me.'],
    [TONY, 'Nobody gets hurt. I just need a reason I come here that a man like my uncle understands.'],
    [MELFI, 'Most people would say a bad back.'],
    [TONY, 'Morty sees a back man. Every week, he never shuts up about it. ...I will get his card.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. The Card ----------
// Joey has to report something. Better that he finds it himself: a back doctor's card on the seat of his own car.

async function theCard(g) {
  const { diner, hesh } = g.places, p = g.player, told = g.choices?.vos !== 'quiet', way = kerbWay(diner.kerb, diner.door);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('The Card', 'The luncheonette');
  await say(g, '', 'Joey Finelli ate at the luncheonette at one every day, and smoked on the pavement after, and never locked his car.');
  g.hud.card();
  if (!told) { // he said nothing to her, so the card has to come from somewhere else
    const morty = actor(g, 'hesh', spot(hesh.door, 0, -1.4), NORTH);
    await reach(g, hesh.kerb, "Drive to <b>Low Tide Records</b>. Morty has a back man's card.", { r: 8 });
    await reach(g, spot(hesh.door, 0, -3.2), 'Morty is at the <b>door</b>.', { r: 1.6, how: 'foot' });
    p.locked = true;
    p.heading = toward(p.pos, morty.group.position);
    frame(g, p.pos, morty.group.position, { dist: 4 });
    await talk(g, [
      [HESH, 'Dr. Lindqvist. A genius. He found a disc in me nobody else could find. Why?', morty],
      [TONY, 'My back.', p],
      [HESH, 'Your back. Since when do you have a back?', morty],
    ]);
    await handover(g, morty);
    g.cam.fixed = null;
    dismiss(g, morty);
    p.locked = false;
  }
  // Joey's car up the street, Joey pacing the other way with a cigarette. Nico parks beyond the car, away from him.
  const car = propCar(g, way(12), diner.kerb.h, GREY), slot = way(12, 1.8), loop = [way(-3, -4.2), way(-15, -4.2)];
  const joey = actor(g, 'mikey', loop[0], WEST);
  await reach(g, way(28), '<b>Drive</b> to the luncheonette. Park up the street, past the grey sedan.', { r: 7 });
  const walk = beat(g, joey, loop, { speed: 1.3, r: 7 });
  let out = false; // the last try: Joey goes in to pay, and the pavement is empty
  for (let tries = 0; ; tries++) {
    walk.seen = false;
    const m = g.addMarker(slot.x, slot.z, 1.2);
    g.hud.objective(out ? 'Joey went in to pay. Slip the card into his car <b>now</b>.' : "Slip the card into Joey's car <b>without being seen</b>. Keep away from <b>Joey</b>: he is red on the radar.");
    await g.until(() => {
      const jp = joey.group.position, d = Math.hypot(p.pos.x - jp.x, p.pos.z - jp.z);
      g.eavesdrop = out ? null : { near: d < 14, seen: walk.seen, radius: 7, meter: clamp(1 - d / 14, 0, 1) };
      return (!out && walk.seen) || (near(p.pos, slot, 1.6) && !p.car);
    });
    g.removeMarker(m);
    g.hud.objective();
    g.eavesdrop = null;
    if (out || !walk.seen) break;
    p.locked = true;
    await say(g, MIKEY, 'Nico? You eat here now?', 2.2);
    await fade(g, 1, 0.8);
    await say(g, '', 'Nico said something about the eggs, and walked on, and came back round when Joey had lit another one.', 3.6);
    place(g, way(28, -4.5), toward(way(28), way(12)));
    walk.reset();
    if (tries >= 1) { out = true; walk.on = false; joey.group.visible = false; }
    await fade(g, 0, 0.8);
    p.locked = false;
  }
  walk.on = false;
  p.locked = true;
  p.heading = toward(p.pos, car.pos);
  p.human.play('interact', 'idle');
  await say(g, '', 'The door was open. The card went on the driver\'s seat, face up, where a man would sit on it.', 3.4);
  await fade(g, 1, 0.8);
  joey.group.visible = true; joey.set('idle');
  joey.group.position.set(slot.x, groundAt(slot.x, slot.z), slot.z); joey.group.rotation.y = toward(slot, car.pos);
  shot(g, way(4, 2.4), slot, 1.5, 1.2);
  await fade(g, 0, 0.8);
  await say(g, '', 'At ten past two Joey Finelli found it, and read it, and turned it over, and read it again.', 3.6);
  await say(g, MIKEY + ' (phone)', 'Mr. B. It is his back. A back doctor. I have the card here. ...No, the lower back.', 4);
  await cut(g, () => { dismiss(g, joey); g.removeCar(car); g.cam.fixed = null; place(g, way(28, -4.5), toward(way(28), way(12))); });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. Camera Shy ----------
// A back is not enough for Sergio. He wants a picture of the door, and pays a man with a long lens to take it.

async function cameraShy(g) {
  const { melfi } = g.places, p = g.player, start = { x: melfi.door.x - 7.5, z: between(melfi.door, melfi.kerb, 0.75).z };

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Camera Shy', 'Thursday again');
  await say(g, '', 'Sergio believed in the back for three days. Then he wanted a picture of the door it went through.');
  g.hud.card();
  const rudy = actor(g, 'rocco', start, toward(start, melfi.kerb));
  await reach(g, melfi.kerb, "Drive to <b>Dr. Vos's office</b>.", { r: 8 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  rudy.group.rotation.y = toward(rudy.group.position, p.pos);
  g.sfx?.click(); g.hud.flash('#ffffff', 0.18);
  shot(g, spot(p.pos, 2.5, 1.5), rudy.group.position, 1.6, 1.4);
  await say(g, '', 'A flash, from the hedge by her door. A man in a plaid shirt lowered a camera with a lens as long as his arm, and ran.', 4);
  g.cam.fixed = null;
  // He runs. Catch him and the film is Nico's; if he outruns him for long enough, he goes over a kerb.
  const runner = g.addNpc(rudy, { health: 500, ai: 'flee', cash: 0, stays: true });
  runner.threat = p.pos.clone();
  g.noHeat = true;
  fistsOnly(g, true);
  const found = quarry(g, runner);
  p.locked = false;
  g.hud.objective('<b>Chase down</b> the man with the camera: follow the <b>yellow arrow</b>.');
  let ran = 0, last = g.time;
  await g.until(() => { const dt = Math.min(0.1, g.time - last); last = g.time; if (!p.locked && !g.paused) ran += dt; return runner.health < 500 || ran > 75; });
  g.hud.objective();
  found();
  g.removeNpc(rudy);
  fistsOnly(g, false);
  p.locked = true;
  rudy.after = null; rudy.set('crouch');
  approach(g, rudy, 1.3);
  frame(g, p.pos, rudy.group.position, { dist: 4.2, height: 1.4, lift: 0.8 });
  await talk(g, [
    [RUDY, 'Okay! Okay. Weddings. I do weddings. A man in a nice tie gave me fifty dollars to get a picture of you going in a door.', rudy],
    [TONY, 'The film.', p],
    [RUDY, 'It is a good camera. It is the only good thing I own.', rudy],
    [TONY, 'Then you keep the camera.', p],
  ]);
  await handover(g, rudy, { hex: 0x2a2a30, sound: false });
  await say(g, '', 'He pulled the film out of its can in a long brown ribbon, all of it, into the light.', 3.2);
  await say(g, TONY, 'Tell the man in the tie it did not come out.', 2.6);
  await cut(g, () => { dismiss(g, rudy); g.cam.fixed = null; });
  g.noHeat = false;
  g.pardon();
  await say(g, '', 'He went in four minutes late, and did not tell her why.', 2.6);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. Lunch ----------
// Sergio asks to his face, over eggs. Nico answers carefully. Joey follows him anyway.

async function lunch(g) {
  const { diner } = g.places, p = g.player, wait = between(diner.kerb, diner.door, 0.55), facing = toward(diner.door, diner.kerb);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Lunch', 'The luncheonette');
  await phone(g, JUNIOR, 'Come and eat with me. Just you. I am buying, so do not get the steak.');
  g.hud.card();
  const junior = actor(g, 'junior', wait, facing), joey = actor(g, 'mikey', spot(wait, 1.5, 0.4), facing);
  await reach(g, diner.kerb, 'Drive to the <b>luncheonette</b>. Uncle Sergio is buying.', { r: 7 });
  p.locked = true;
  await cut(g, () => {
    const at = between(diner.kerb, diner.door, 0.2);
    place(g, at, toward(at, wait), diner.kerb);
    frame(g, p.pos, junior.group.position, { dist: 4.6 });
  });
  await talk(g, [
    [JUNIOR, 'Thursdays. Every Thursday, four o\'clock, my nephew is nowhere. Where is he?', junior],
  ]);
  const a = await choose(g, 'Uncle Sergio wants to know about Thursdays', ['Calm: "My back, Uncle Serge. The lower back. You want his number?" (recommended)', 'Angry: "Ask Joey. He has been parked outside."']);
  await talk(g, a === 0 ? [
    [TONY, 'My back. The lower back. I have been seeing a man for it. You want his number?', p],
    [JUNIOR, 'I have my own man. He is a butcher, but he is mine.', junior],
  ] : [
    [TONY, 'Ask Joey. He has been parked outside it.', p],
    [JUNIOR, 'Joey goes where I send him. That is what Joey is for. Do not shout in a restaurant.', junior],
  ]);
  const b = await choose(g, 'Sergio says a man who talks to doctors talks to anybody', ['Respect: ask his advice, the way a nephew should (recommended)', 'Remind him who earns for the family']);
  await talk(g, b === 0 ? [
    [TONY, 'You have been in this longer than anybody. What would you do, with a back like mine?', p],
    [JUNIOR, 'Suffer. Quietly. Like a man. ...But I appreciate being asked.', junior],
  ] : [
    [TONY, 'Half of what is on this table, I paid for.', p],
    [JUNIOR, 'And the other half you owe me for. Sit down.', junior],
  ]);
  const c = await choose(g, 'One more thing before the bill', ['Deal: give him a bigger piece of the vending machines (recommended)', 'Get up and leave him the bill']);
  await talk(g, c === 0 ? [
    [TONY, 'The machines on the boardwalk. Take another point. For your back.', p],
    [JUNIOR, 'For my back. ...You were always a thoughtful boy.', junior],
  ] : [
    [TONY, 'You are buying. I remember.', p],
    [JUNIOR, 'Go. Go to your back man.', junior],
  ]);
  await say(g, '', 'Sergio wiped his mouth, and smiled, and when Nico had gone he nodded once at Joey, who went out to his car.', 4);
  await cut(g, () => { dismiss(g, junior, joey); g.cam.fixed = null; });
  p.locked = false;
  await shake(g, "<b>Lose</b> the grey sedan before you go anywhere near Dr. Vos's.", { color: GREY });
  await say(g, TONY, 'Lunch. Every word of it was for the car behind me.', 2.8);
  await passed(g, 'Street cred +');
}

// ---------- 6. Four O'Clock ----------
// He keeps the appointment that started it. Sergio decides what he would rather believe.

async function fourOClock(g) {
  const { home, melfi } = g.places, p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card("Four O'Clock", 'Thursday');
  await say(g, '', 'Twenty to four, and Nico was still at home with the telephone, listening to Augie explain a parking ticket.');
  g.hud.card();
  for (let tries = 0; ; tries++) {
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    if (await against(g, melfi.kerb, "<b>Drive</b> to Dr. Vos's office. She starts at four, with you or without you.", 150, { r: 8 })) break;
    p.locked = true;
    await fade(g, 1, 0.8);
    if (tries >= 1) { // the second time she waits: the story does not hang on a clock
      await say(g, '', 'Six minutes late. She had left the door open for him.', 2.8);
      atWheel(g, melfi.kerb);
      await fade(g, 0, 0.8);
      p.locked = false;
      break;
    }
    await say(g, '', 'Ten past. The door was shut. He sat outside until five, and came back the next week and drove it again.', 3.8);
    atWheel(g, { ...home.road, h: g.tonyCar?.heading });
    await fade(g, 0, 0.8);
    p.locked = false;
  }
  await reach(g, office.outside, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });
  await therapy(g, [
    [MELFI, 'You came. I was not sure you would, with everything.'],
    [TONY, 'A man with a camera, a man in a car, a card on a seat. All so I can sit in this chair for fifty minutes.'],
    [MELFI, 'Is it worth it?'],
    [TONY, '...It is the only place nobody is waiting for me to say the wrong thing.'],
    [MELFI, 'Then let us not waste it. Where would you like to start?'],
  ]);
  // That night, at the luncheonette.
  g.setNight(1);
  const { diner } = g.places, seat = between(diner.kerb, diner.door, 0.6), junior = actor(g, 'junior', seat, toward(seat, diner.kerb)), joey = actor(g, 'mikey', spot(seat, 1.4, 0.3), toward(spot(seat, 1.4, 0.3), seat));
  shot(g, between(diner.kerb, diner.door, -0.3), seat, 1.5, 1.3);
  await fade(g, 0, 1.2);
  await talk(g, [
    [MIKEY, 'He went again today. Four o\'clock. Same as always.', joey],
    [JUNIOR, 'To the back man.', junior],
    [MIKEY, 'You want me to keep on it?', joey],
    [JUNIOR, 'No. Let him think it worked. A man who thinks he fooled you relaxes. Then you see him.', junior],
  ]);
  await fade(g, 1, 1.2);
  dismiss(g, junior, joey);
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode ten complete', 5000);
}

// ========== Episode Eleven: A Name in the Book ==========
// Sergio stops asking about Thursdays and starts being kind to Enzo, who wants his name in the book. The price is a job
// against Aldo Ferro's boardwalk money, and what Nico tells his doctor. Every line is written for the game.

const TEAGUE = 'Lyle Teague', RED = 0x8a1c2a, BLUE = 0x2f56c8;

// ---------- 1. New Suit ----------
// A new suit, a short envelope and a lunch. Nico follows his nephew to it, and hears the price from up the street.

async function newSuit(g) {
  const { diner } = g.places, his = g.places.chris, p = g.player, way = kerbWay(his.kerb, his.door), dway = kerbWay(diner.kerb, diner.door);
  const start = way(-24), parked = dway(26), jp = dway(-6, -2.4), seat = between(diner.kerb, diner.door, 0.7);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('New Suit', 'A Tuesday');
  await phone(g, SILVIO, 'Your nephew came in wearing a new suit, with a short envelope. He says he has a lunch. Since when does he have a lunch?');
  g.hud.card();
  const coupe = propCar(g, way(0), his.kerb.h, RED, 'coupe'), enzo = actor(g, 'christopher', way(0, -2.4), toward(way(0, -2.4), way(0)));
  await reach(g, start, "Drive to <b>Enzo's place</b>. Park up the street from the red coupe.", { r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'Enzo came down his steps doing up a jacket that had cost more than the car.', 3);
  enzo.group.visible = false;
  p.locked = false;
  for (let tries = 0; ; tries++) {
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    dispatch(g, coupe, coupe.pos, diner.kerb, 9);
    if (await tail(g, coupe, diner.kerb, '<b>Follow</b> the red coupe, and don\'t lose it. Not too close.')) break;
    if (tries >= 1) { await say(g, TONY, 'Never mind. There is only one lunch he could be late for.', 3); break; }
    p.locked = true;
    await say(g, '', 'Gone. Nico went back to the house and waited. The boy had forgotten his cigarettes.', 3.4);
    await cut(g, () => { atWheel(g, start); coupe.nav = null; coupe.pos.set(way(0).x, 0, way(0).z); coupe.heading = his.kerb.h; coupe.speed = 0; coupe.sync?.(); });
    p.locked = false;
  }
  // Sergio has been going deaf for ten years, and the whole street gets his half of any conversation.
  p.locked = true;
  if (p.car) p.car.speed = 0;
  const junior = actor(g, 'junior', seat, toward(seat, diner.kerb)), joey = actor(g, 'mikey', jp, toward(jp, parked));
  await cut(g, () => {
    coupe.nav = null; coupe.pos.set(dway(-16).x, 0, dway(-16).z); coupe.heading = diner.kerb.h; coupe.speed = 0; coupe.sync?.();
    enzo.group.visible = true; enzo.group.position.set(seat.x + 1.2, groundAt(seat.x + 1.2, seat.z), seat.z); enzo.group.rotation.y = toward(enzo.group.position, seat);
    atWheel(g, parked);
    g.cam.fixed = null;
  });
  await say(g, '', 'Uncle Sergio had been going deaf for ten years. The whole street got his half of any conversation.', 3.8);
  p.locked = false;
  const blip = { x: jp.x, z: jp.z, color: '#ff3b4a', r: 12 }, heard = [
    [JUNIOR, 'Sit. Eat. That is a nice suit. Who paid for it? I did, is who.'],
    [JUNIOR, 'You want your name in the book. Your uncle Nico has been telling you next year for six years.'],
    [JUNIOR, "There is a drawer at Funland with Aldo Ferro's boardwalk money in it. Bring it to me."],
    [JUNIOR, 'And Thursdays. You find out what he tells that doctor. Then we open the book.'],
  ];
  g.blips.push(blip);
  for (let tries = 0; ; tries++) {
    let t = 0, last = g.time, seen = false, line = -1;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last), d = Math.hypot(p.pos.x - jp.x, p.pos.z - jp.z), k = Math.floor(t / 6);
      last = g.time;
      if (!p.locked && !g.paused) t += dt;
      seen = d < 12;
      if (k !== line && heard[k]) { line = k; g.hud.subtitle(heard[k][0], heard[k][1]); }
      g.eavesdrop = { near: d < 30, seen, radius: 12, meter: Math.min(1, t / 24) };
      g.hud.objective(`Stake-out. <b>Sit tight</b> and keep away from <b>Joey</b>: don't let him see you. <b>0:${String(Math.max(0, Math.ceil(24 - t))).padStart(2, '0')}</b>`);
      return seen || t >= 24;
    });
    g.hud.objective();
    g.hud.subtitle();
    if (!seen || tries >= 2) break;
    p.locked = true;
    await fade(g, 1, 0.6);
    await say(g, '', 'Joey looked up from his shoes. Nico went round the block and came back to the same spot.', 3.4);
    atWheel(g, parked);
    await fade(g, 0, 0.6);
    p.locked = false;
  }
  g.eavesdrop = null;
  g.blips.splice(g.blips.indexOf(blip), 1);
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, TONY, 'Six years I told him next year. So he went and found this year.', 3);
  await cut(g, () => { dismiss(g, enzo, junior, joey); g.removeCar(coupe); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. Overtime ----------
// Why he has held the boy's name back all these years. What he decides here is how the job at Funland goes.

async function overtime(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Overtime', "Thursday, four o'clock");
  await say(g, '', 'He had a choice of things not to tell her. He picked the truth by accident.');
  g.hud.card();
  await toMelfi(g, "Thursday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [TONY, 'My nephew wants something I have been keeping from him for six years. Now somebody else is offering it.'],
    [MELFI, 'Why have you kept it from him?'],
    [TONY, 'Because once he has it he can never give it back.'],
    [MELFI, 'Is that the reason, or the reason you tell him?'],
    [TONY, '...When he has it, he does not need me. There. You can have that one for free.'],
    [MELFI, 'What do you want to do?'],
  ]);
  const watch = await choose(g, 'What does he do about Enzo?', ['Let him do the job, and watch his back (recommended)', 'Have it out with him first']) === 0;
  (g.choices ??= {}).enzo = watch ? 'watch' : 'stop';
  await therapy(g, watch ? [
    [TONY, 'I let him try. And I am there when it goes wrong, and he never knows I was.'],
    [MELFI, 'That sounds like something a father would do. Or a man who wants to be needed.'],
    [TONY, 'Can it not be both? I pay you a lot of money for it not to be both.'],
  ] : [
    [TONY, 'I go to his door and I tell him to his face that he is being played.'],
    [MELFI, 'And if he does not want to hear it from you?'],
    [TONY, 'Then he hears it anyway. That is the whole job, being an uncle.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Closed for the Season ----------
// Funland at night, and the drawer in the ticket booth. The boy freezes. Nico does the job, and gives him the credit.

async function closedForTheSeason(g) {
  const { rideland: R } = g.places, his = g.places.chris, p = g.player, watched = g.choices?.enzo !== 'stop';

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Closed for the Season', 'Funland, after midnight');
  await say(g, '', 'Aldo Ferro had the machines on the boardwalk, and a week of quarters sat in the ticket booth until a man came for them on Friday. It was Wednesday.');
  g.hud.card();
  if (!watched) { // he said he would have it out with him, and he does: it costs him the boy's help at the fence
    const chris = actor(g, 'christopher', spot(his.door, 0.2, 1.3), SOUTH);
    await reach(g, his.kerb, "Drive to <b>Enzo's place</b>. Have it out with him.");
    await reach(g, spot(his.door, 0.2, 3.2), 'He is on the <b>step</b>.', { r: 1.5, how: 'foot' });
    p.locked = true;
    p.heading = toward(p.pos, chris.group.position);
    frame(g, p.pos, chris.group.position, { dist: 4 });
    await talk(g, [
      [TONY, 'Whatever he offered you, he is using you to get at me.', p],
      [CHRIS, 'At least he offered.', chris],
      [TONY, 'Enzo.', p],
      [CHRIS, 'Six years, Nico. I am going to Funland. Do what you want.', chris],
    ]);
    await cut(g, () => { dismiss(g, chris); g.cam.fixed = null; });
    p.locked = false;
  }
  const enzo = actor(g, 'christopher', spot(R.hide, 0.9, 0.7), toward(spot(R.hide, 0.9, 0.7), R.booth), 'crouch');
  // (The first man's beat stays between the arch and the carousel, 7.6 m from the booth: nearer than that, the only way in was round him.)
  const men = [actor(g, 'trucker', spot(R.gate, 2, -10), SOUTH)];
  if (!watched) men.push(actor(g, 'trucker', spot(R.gate, -4, 7), NORTH));
  // The drive out from home was half the mission and nothing happened on it: he starts on Seaview Drive, a block short of it.
  p.locked = true;
  await cut(g, () => atWheel(g, { x: R.kerb.x, z: R.kerb.z - 90, h: R.kerb.h }));
  await say(g, '', 'Half past one. He came down Seaview Drive with his lamps off.', 2.6);
  p.locked = false;
  await reach(g, R.kerb, 'Drive to <b>Funland</b>. Park by the road.', { r: 8 });
  const walks = [beat(g, men[0], [spot(R.gate, 2, -10), spot(R.gate, 2, 0), spot(R.gate, 5, 0), spot(R.gate, 5, -10)], { r: 5, speed: 2 })];
  if (!watched) walks.push(beat(g, men[1], [spot(R.gate, -4, 7), spot(R.gate, -4, -7)], { r: 5, speed: 1.6 }));
  if (watched) await say(g, '', 'Somewhere past the carousel a bottle broke. Enzo had thought of that much: the second watchman went to look.', 3.6);
  const from = { x: p.pos.x, z: p.pos.z };
  let out = false; // the last try: the watchmen go for coffee, and the path is empty
  const coffee = () => { out = true; for (const w of walks) w.on = false; for (const w of men) w.group.visible = false; };
  for (let tries = 0; !out; tries++) {
    for (const w of walks) w.seen = false;
    p.locked = false;
    const m = g.addMarker(R.hide.x, R.hide.z, 1.5);
    g.hud.objective('Get to the <b>ticket booth</b> without being seen. Keep away from the <b>watchman</b>: he is red on the radar.');
    // (No g.eavesdrop on this step: to the pilot it means "stop and listen", so it walked up to the watchman and stood there.)
    let best = Infinity, still = 0, last = g.time, hinted = false;
    await g.until(() => {
      const d = Math.hypot(p.pos.x - R.hide.x, p.pos.z - R.hide.z), dt = Math.min(0.1, g.time - last);
      last = g.time;
      if (d < best - 1) { best = d; still = 0; if (hinted) { hinted = false; g.hud.subtitle(); } }
      else if (!p.locked && !g.paused) still += dt;
      if (still > 30 && !hinted) { hinted = true; g.hud.subtitle('', "Stay out of the watchman's view (red on radar) and walk to the booth."); }
      return still > 90 || walks.some(w => w.seen) || (near(p.pos, R.hide, 1.9) && !p.car);
    });
    g.removeMarker(m);
    g.hud.objective();
    if (hinted) g.hud.subtitle();
    const seen = walks.some(w => w.seen);
    if (!seen && still <= 90) break;
    if (!seen) { await cut(g, coffee); break; } // ninety seconds getting no nearer: the step stops being the thing in his way
    p.locked = true;
    await say(g, 'Watchman', 'Hey! We are closed! Who is that?', 2.2);
    await fade(g, 1, 0.8);
    await say(g, '', 'Nico said he was looking for his dog. Then he went back to the road and waited for the man to sit down.', 3.6);
    place(g, from, toward(from, R.gate));
    for (const w of walks) w.reset();
    if (tries >= 1) coffee();
    await fade(g, 0, 0.8);
  }
  if (out) {
    p.locked = false;
    await reach(g, R.hide, 'The watchmen went for coffee. Get to the <b>ticket booth</b> now.', { r: 1.5, how: 'foot' });
  }
  for (const w of walks) w.on = false;
  p.locked = true;
  p.heading = toward(p.pos, enzo.group.position);
  frame(g, p.pos, enzo.group.position, { dist: 3.6, height: 1.2, lift: 0.8 });
  await talk(g, [
    [CHRIS, 'Nico? I had it. I was just about to have it. My hands will not do anything.', enzo],
    [TONY, 'Move over.', p],
  ]);
  g.cam.fixed = null;
  p.human.play('interact', 'idle');
  { let held = 0, last = g.time;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last); last = g.time;
      held = g.keys.KeyF ? held + dt : Math.max(0, held - dt * 0.35);
      if (g.consume('KeyF')) held += 0.5;
      const pips = Math.min(8, Math.floor(held / 2.4 * 8));
      g.hud.objective(`Force the <b>cash drawer</b>: press <b>F</b> and hold it. &nbsp; <b>${'▮'.repeat(pips)}${'▯'.repeat(8 - pips)}</b>`);
      return held >= 2.4;
    });
    g.hud.objective(); }
  g.sfx?.cash();
  frame(g, p.pos, enzo.group.position, { dist: 3.6, height: 1.2, lift: 0.8 });
  enzo.set('idle');
  await talk(g, [
    [TONY, 'Here. You took this. By yourself, tonight, with nobody. Say it back.', p],
    [CHRIS, watched ? 'I took it by myself. ...Why are you doing this?' : 'I took it by myself. ...You came anyway.', enzo],
    [TONY, 'Over the back fence. Go.', p],
  ]);
  await cut(g, () => { dismiss(g, enzo, ...men); g.cam.fixed = null; }, 0.5);
  p.locked = false;
  await say(g, '', 'A car started up behind the ticket office. Somebody on Aldo Ferro\'s side of things was not as asleep as advertised.', 3.6);
  await shake(g, '<b>Lose</b> the blue sedan.', { color: BLUE });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, TONY, 'Thirty years in this, and I am still the one with the crowbar.', 3);
  await cut(g, () => g.setNight(0), 0.6);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. Company ----------
// The bill for Funland goes to the door of the one person who did nothing. Nico fetches her, and Gina asks the question.

async function company(g) {
  const { home } = g.places, his = g.places.chris, p = g.player, front = g.places.doors.find(d => d.name === 'home').outside, way = kerbWay(his.kerb, his.door);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Company', "Enzo's place");
  await phone(g, ADRIANA, 'There is a man in a car outside. He has been there since breakfast. Enzo is not answering. Nico, he waved at me.');
  g.hud.card();
  const sedan = propCar(g, way(-22), his.kerb.h, BLUE), lp = way(-22, -2.4), lyle = actor(g, 'eddie', lp, toward(lp, way(0))), bianca = actor(g, 'adriana', spot(his.door, 0.2, 1.3), SOUTH);
  for (let tries = 0; ; tries++) {
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    if (await against(g, his.kerb, "<b>Drive</b> to Enzo's place. He waved at her.", 150, { r: 8 })) break;
    p.locked = true;
    await fade(g, 1, 0.8);
    if (tries >= 1) { // the second time he is there anyway: the story does not hang on a clock
      await say(g, '', 'She had locked the door and put a chair against it. She moved the chair when she heard his voice.', 3.4);
      atWheel(g, his.kerb);
      await fade(g, 0, 0.8);
      p.locked = false;
      break;
    }
    await say(g, '', 'Too slow. She rang again, and this time she was whispering. He turned round and did it properly.', 3.6);
    atWheel(g, { ...home.road, h: g.tonyCar?.heading });
    await fade(g, 0, 0.8);
    p.locked = false;
  }
  await reach(g, spot(his.door, 0.2, 3.2), 'She is on the <b>step</b>.', { r: 1.5, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, bianca.group.position);
  frame(g, p.pos, bianca.group.position, { dist: 4 });
  await talk(g, [
    [ADRIANA, 'Who is that man? He asked if I liked the suit.', bianca],
    [TONY, 'Get your coat. You are having dinner with Gina.', p],
    [ADRIANA, 'For how long?', bianca],
    [TONY, 'It is a long dinner.', p],
  ]);
  g.cam.fixed = null;
  await say(g, TEAGUE, 'Tell the boy Lyle Teague says hello. And I will just finish this coffee, Mr. Bellacosta. No hurry.', 3.8);
  const ride = follower(g, bianca, { pace: 3 });
  p.locked = false;
  g.hud.objective('Get in the <b>car</b> with Bianca.');
  await g.until(() => p.car);
  const hush = banter(g, [
    [ADRIANA, 'He bought the suit himself. He told me. With his own money.'],
    [TONY, 'Did he.'],
    [ADRIANA, 'He is going to be somebody, Nico. Is that not what you all want?'],
  ]);
  if (!await against(g, home.road, 'Drive Bianca to <b>your house</b> before he finishes his coffee.', 120, { r: 7 })) await say(g, TONY, 'He was never behind us. He only needed us to think so.', 2.8);
  hush();
  await reach(g, front, 'Take her <b>in</b>.', { r: 1.8, how: 'foot' });
  ride.on = false; bianca.group.visible = false;
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    adriana: actor(g, 'adriana', roomSpot(q, -4, 0.6), NORTH),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'Bianca, go up and lie down. The blue room, the one with the good towels.', cast.carmela],
    ]);
    cast.adriana.group.visible = false;
    await talk(g, [
      [CARMELA, 'A girl does not bring an overnight bag to dinner. Who is she hiding from?', cast.carmela],
      [TONY, 'Nobody. A misunderstanding. A man about a suit.', cast.tony],
      [CARMELA, 'Twenty-two years I have been told about misunderstandings. I can tell them apart by the shoes now.', cast.carmela],
      [TONY, 'Gina.', cast.tony],
      [CARMELA, 'That boy has your walk, Nico. Have you noticed? Whatever is coming for him, I want to know you are not the one who taught him to walk into it.', cast.carmela],
    ]);
  });
  dismiss(g, bianca, lyle);
  g.removeCar(sedan);
  place(g, home.drive, EAST, home.car);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. The Far End ----------
// Aldo wants an answer for his money, and gets a careful one. The drawer was light before Enzo touched it.

async function farEnd(g) {
  const { pier } = g.places, p = g.player;

  await g.wait(1);
  g.setNight(0);
  g.hud.card('The Far End', 'The fishing pier');
  await phone(g, JOHNNY, 'Nicholas. The far end of the pier. I understand you have a nephew who has come into some quarters.');
  g.hud.card();
  const john = actor(g, 'johnnysack', spot(pier.end, 0, 0.9), NORTH);
  await reach(g, pier.start, '<b>Drive</b> to the pier.', { how: 'car', r: 7 });
  await reach(g, pier.end, 'Walk out to <b>Aldo Ferro</b>, at the far end.', { r: 3, how: 'foot' });
  p.locked = true;
  p.pos.set(pier.end.x, 0, pier.end.z - 0.9); p.heading = SOUTH;
  shot(g, spot(pier.end, -4.6, 0), spot(pier.end, 0.4, 0), 1.6, 1.35);
  await talk(g, [
    [JOHNNY, 'A week of my quarters walked out of a ticket booth. Then a young man in a very new suit paid for dinner in rolls of them.', john],
  ]);
  const a = await choose(g, 'Aldo wants to know who took his money', ['Calm: "A kid made a mistake. I am here to fix it." (recommended)', 'Angry: "Ask my uncle. It was his idea."']);
  await talk(g, a === 0 ? [
    [TONY, 'A kid made a mistake on my side of the river. I am here to fix it.', p],
    [JOHNNY, 'Good. I dislike a man who starts with an excuse.', john],
  ] : [
    [TONY, 'Ask my uncle. It was his idea.', p],
    [JOHNNY, 'I do not ask your uncle anything. It takes all afternoon, and he shouts.', john],
  ]);
  const b = await choose(g, 'Aldo says the boy should go in the bay', ['Respect: ask what he would take instead (recommended)', 'Tell him the boy is off limits']);
  await talk(g, b === 0 ? [
    [TONY, 'You have been fair with me. Tell me what would make this right, and it will be right.', p],
    [JOHNNY, 'You see? That is how it is done. Nobody teaches it any more.', john],
  ] : [
    [TONY, 'Nobody touches him. That is not a request.', p],
    [JOHNNY, 'It never is, with you people. Lower your voice. There are fish.', john],
  ]);
  const c = await choose(g, 'One more thing before he goes', ['Deal: every quarter back, and a point on the boardwalk (recommended)', 'Offer him half']);
  await talk(g, c === 0 ? [
    [TONY, 'Every quarter back, and a point on my end of the boardwalk for a year.', p],
    [JOHNNY, 'Done. Now I will tell you something for nothing.', john],
  ] : [
    [TONY, 'Half. He spent the rest on a suit.', p],
    [JOHNNY, 'All of it. And I will tell you something for nothing.', john],
  ]);
  await talk(g, [
    [JOHNNY, 'That drawer was light before your nephew touched it. My man Teague has been counting for himself. As of this morning he is not answering, and he is in a blue sedan.', john],
    [TONY, 'You want me to find your collector.', p],
    [JOHNNY, 'I want you to want to.', john],
  ]);
  await cut(g, () => { dismiss(g, john); g.cam.fixed = null; atWheel(g, { ...pier.start, h: g.tonyCar?.heading }); });
  p.locked = false;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  const sedan = propCar(g, spot(p.pos, 26, 0), EAST, BLUE);
  await runDown(g, sedan, '<b>Stop the</b> blue sedan. Ram it until it gives up.', { speed: 13 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  const side = { x: sedan.pos.x + Math.cos(sedan.heading) * 1.9, z: sedan.pos.z - Math.sin(sedan.heading) * 1.9 }, lyle = actor(g, 'eddie', side, toward(side, p.pos));
  g.sfx?.carDoor();
  approach(g, lyle, 1.7);
  frame(g, p.pos, lyle.group.position, { dist: 4.2 });
  await talk(g, [
    [TEAGUE, 'All right! All right. It is in the door. Everything I took, and the rest I can get.', lyle],
    [TONY, 'How did you know which night?', p],
    [TEAGUE, 'A man told me. Paid me to leave the booth on the latch and to go and have a look after. A man in a nice tie.', lyle],
    [TONY, 'My uncle has one man with a nice tie.', p],
    [TEAGUE, 'He said it did not matter how it came out. If the kid got caught, you would owe Aldo. If he did not, the kid would owe your uncle.', lyle],
  ]);
  await handover(g, lyle);
  await say(g, TONY, 'He sold my nephew a suit, and I paid for it.', 2.8);
  await cut(g, () => { dismiss(g, lyle); g.removeCar(sedan); g.cam.fixed = null; });
  g.pardon();
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. A Name in the Book ----------
// A boss making his captain carry a cake is a message. Then the dinner, and what Sergio asks the boy when it is over.

async function nameInTheBook(g) {
  const { cafe, bing, diner } = g.places, p = g.player, watched = g.choices?.enzo !== 'stop';

  await g.wait(1);
  g.setNight(0);
  g.hud.card('A Name in the Book', 'Friday');
  await phone(g, JUNIOR, 'Your nephew goes in the book tonight. There will be a cake. It is paid for. You carry it yourself, so I know it got there.');
  g.hud.card();
  await reach(g, cafe.kerb, 'Drive to the <b>Bean Scene</b>. The cake is paid for.', { r: 8 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'It was the size of a car door, with roses, and a girl put it on the back seat as if it were a sleeping child.', 3.8);
  p.locked = false;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  // (Any car counts as the one with the cake: a spill puts him back in his own, which may not be the one he set off in.)
  const roses = careful(g, 'The cake', 'The roses went at the second corner. The girl at the Bean Scene looked at him for a long time, and made another.', () => atWheel(g, cafe.kerb));
  await roses.to(bing.door, '<b>Drive</b> the cake to the <b>Pink Pelican</b>. Gently.');
  roses.stop();
  await bingRoom(g, 'tableCam', room => {
    const sit = (look, n) => actor(g, look, room.seats[n], room.seats[n].h, 'sit');
    return { tony: sit('tony', 5), junior: sit('junior', 0), silvio: sit('silvio', 1), joey: sit('mikey', 2), chris: sit('christopher', 4) };
  }, async () => {
    await say(g, '', 'What was said in the back of the Pelican that night is not for telling. It took four minutes. Then there was cake.');
    await talk(g, [
      [JUNIOR, 'Eat. My nephew carried it himself. He did not even bend the roses.'],
      [SILVIO, 'Enzo Ricci. In the book. I have seen stranger things, but I forget where.'],
      [CHRIS, 'I just want to say. I did it myself. Nobody helped.'],
      [TONY, 'Nobody helped. Cut the cake.'],
    ]);
  });
  // Later, on the pavement outside the luncheonette, with the street to themselves.
  g.setNight(1);
  const seat = between(diner.kerb, diner.door, 0.6), junior = actor(g, 'junior', seat, toward(seat, diner.kerb)), chris = actor(g, 'christopher', spot(seat, 1.4, 0.3), toward(spot(seat, 1.4, 0.3), seat));
  shot(g, between(diner.kerb, diner.door, -0.3), seat, 1.5, 1.3);
  await fade(g, 0, 1.2);
  await talk(g, [
    [JUNIOR, 'So. You are a man now. Thursdays. What does he tell her?', junior],
    [CHRIS, watched ? 'His back, Uncle Serge. He goes on about his back for an hour. She has him doing stretches.' : 'He told me to mind my business, and then he told me about his back. That is all I got.', chris],
    [JUNIOR, 'His back.', junior],
    [CHRIS, 'The lower back.', chris],
  ]);
  await say(g, '', 'Sergio looked at the boy for some time, and patted his cheek.', 2.8);
  await talk(g, [
    [JUNIOR, 'He lies better than his uncle. Good. Now I have two of them to watch.', junior],
  ]);
  await fade(g, 1, 1.2);
  dismiss(g, junior, chris);
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode eleven complete', 5000);
}

// ========== Episode Twelve: The Nice Tie ==========
// The man in the nice tie who left the booth on the latch is Joey Finelli, Sergio's driver. Nico gets the proof onto his
// uncle's table before Enzo settles it with a gun, and drives Joey over the bridge himself. Every line is written for the game.

// ---------- 1. Second Half ----------
// Joey draws cash on a Monday. A man pays the second half when the job came out the way he wanted.

async function secondHalf(g) {
  const { diner, motel } = g.places, p = g.player, way = kerbWay(diner.kerb, diner.door), mway = kerbWay(motel.kerb, motel.office);
  const meet = spot(motel.kerb, -3, -6), lp = spot(meet, -1.3, -0.4);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Second Half', 'A Monday');
  await phone(g, SILVIO, 'Joey Finelli was in the bank this morning, in that tie. He took out cash on a Monday. Nobody takes out cash on a Monday.');
  g.hud.card();
  const sedan = propCar(g, way(-16), diner.kerb.h, GREY), jp = way(-16, -2.4), joey = actor(g, 'mikey', jp, toward(jp, way(0)));
  await reach(g, way(14), 'Drive to the <b>luncheonette</b>. Park up the street from the grey sedan.', { r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'Joey came out with a toothpick and an envelope, and got into his car without looking round.', 3.4);
  joey.group.visible = false;
  p.locked = false;
  for (let tries = 0; ; tries++) {
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    dispatch(g, sedan, sedan.pos, motel.kerb, 9);
    if (await tail(g, sedan, motel.kerb, '<b>Follow</b> the grey sedan, and don\'t lose it. Not too close.')) break;
    if (tries >= 1) { await say(g, TONY, 'Never mind. A man with an envelope and nowhere to be goes to the motor lodge.', 3.2); break; }
    p.locked = true;
    await say(g, '', 'Gone. Nico went back to the luncheonette, and so did Joey: he had left his cigarettes on the counter.', 3.6);
    await cut(g, () => { atWheel(g, way(14)); sedan.nav = null; sedan.pos.set(way(-16).x, 0, way(-16).z); sedan.heading = diner.kerb.h; sedan.speed = 0; sedan.sync?.(); });
    p.locked = false;
  }
  // The lot of the motor lodge, seen from up the road, and the camera from Benny's birthday still in the glove box.
  p.locked = true;
  if (p.car) p.car.speed = 0;
  const lyle = actor(g, 'eddie', lp, toward(lp, meet));
  await cut(g, () => {
    sedan.nav = null; sedan.pos.set(motel.kerb.x, 0, motel.kerb.z); sedan.heading = motel.kerb.h; sedan.speed = 0; sedan.sync?.();
    joey.group.visible = true; joey.group.position.set(meet.x, groundAt(meet.x, meet.z), meet.z); joey.group.rotation.y = toward(meet, lp);
    atWheel(g, mway(-26));
    g.cam.fixed = null;
  });
  await say(g, '', 'Lyle Teague came out of room four with his hat on, as if a hat made him somebody else.', 3.4);
  joey.play?.('interact', 'idle');
  await photograph(g, joey, 'Joey handing Lyle Teague the envelope', spot(p.pos, 0, 0));
  g.cam.fixed = null;
  await say(g, TONY, 'The second half. You pay the second half when the job came out the way you wanted.', 3.4);
  await cut(g, () => { dismiss(g, joey, lyle); g.removeCar(sedan); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. First Night ----------
// Three days in the book, and somebody tells Enzo who sold him. Nico has to get to the luncheonette before he does.

async function firstNight(g) {
  const { diner } = g.places, p = g.player, way = kerbWay(diner.kerb, diner.door), cp = way(-8, -2.4), seat = between(diner.kerb, diner.door, 0.7);

  await g.wait(1);
  g.setNight(1);
  g.hud.card('First Night', 'Three days in the book');
  await phone(g, ADRIANA, 'Nico, somebody told him. About Joey, and the booth. He took the gun out of the drawer and went to the luncheonette.');
  g.hud.card();
  const chris = actor(g, 'christopher', cp, toward(cp, seat));
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  if (!await against(g, diner.kerb, '<b>Drive</b> to the luncheonette before Enzo does something he cannot give back.', 120, { r: 8 })) {
    await say(g, '', 'He was still on the pavement, working up to it. Some things take a boy longer than he thinks.', 3.4);
    await reach(g, diner.kerb, 'Drive to the <b>luncheonette</b>.', { r: 8 });
  }
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  chris.group.rotation.y = toward(chris.group.position, p.pos);
  frame(g, p.pos, chris.group.position, { dist: 4.4 });
  await talk(g, [
    [TONY, 'Enzo. Walk with me.', p],
    [CHRIS, 'He sold me, Nico. Joey. He sold me to Aldo Ferro for the price of a hat.', chris],
    [TONY, 'Give me that.', p],
    [CHRIS, 'Three days I have been somebody. I am not going back to being nobody.', chris],
  ]);
  g.cam.fixed = null;
  // He runs. Fists only: he is family, and a shot here ends both of them.
  const runner = g.addNpc(chris, { health: 500, ai: 'flee', cash: 0, stays: true });
  runner.threat = p.pos.clone();
  g.noHeat = true;
  fistsOnly(g, true);
  const found = quarry(g, runner);
  p.locked = false;
  g.hud.objective('<b>Chase down</b> Enzo: follow the <b>yellow arrow</b>.');
  let ran = 0, last = g.time;
  await g.until(() => { const dt = Math.min(0.1, g.time - last); last = g.time; if (!p.locked && !g.paused) ran += dt; return runner.health < 500 || ran > 75; });
  g.hud.objective();
  found();
  g.removeNpc(chris);
  fistsOnly(g, false);
  p.locked = true;
  chris.after = null; chris.set('crouch');
  approach(g, chris, 1.3);
  frame(g, p.pos, chris.group.position, { dist: 4.2, height: 1.4, lift: 0.8 });
  await talk(g, [
    [CHRIS, 'You were never going to let me. Not once. Not for six years.', chris],
    [TONY, 'Your first night in the book, you shoot your boss\'s driver outside his breakfast. How long is your second night?', p],
    [CHRIS, '...So what do I do?', chris],
    [TONY, 'You go home to Bianca. I do the rest. Give it here.', p],
  ]);
  await handover(g, chris, { hex: 0x23232b, sound: false });
  await say(g, '', 'He drove the boy to Bianca\'s, and then himself home, with the gun in his coat.', 3.2);
  await cut(g, () => { dismiss(g, chris); g.cam.fixed = null; });
  g.noHeat = false;
  g.pardon();
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'There is a gun in your coat. You hung it in the hall, Nico. On the hook where Benny hangs his.', cast.carmela],
      [TONY, 'It is Enzo\'s. I took it off him.', cast.tony],
      [CARMELA, 'So tonight you are the one who takes the guns away. Which one of you comes home tomorrow?', cast.carmela],
      [TONY, 'The same one.', cast.tony],
      [CARMELA, 'That is what I am afraid of.', cast.carmela],
    ]);
  }, { night: 1 });
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Darkroom ----------
// No shop in town will print that picture without talk. Rudy Vance owes Nico a camera, and Joey is still on Nico's tail.

async function darkroom(g) {
  const { pawn } = g.places, p = g.player, PAWN = g.places.rooms.PAWN, way = kerbWay(pawn.kerb, pawn.door), loop = [way(-9, -4.2), way(-21, -4.2)];

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Darkroom', "The pawnbroker's");
  await say(g, '', "Rudy Vance rented the back room of the pawnbroker's, for the weddings. He still had his camera, and he knew who to thank for it.");
  g.hud.card();
  await reach(g, way(26), "<b>Drive</b> to the pawnbroker's. Park up the street.", { r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  const sedan = propCar(g, way(-14), pawn.kerb.h, GREY), joey = actor(g, 'mikey', loop[0], WEST);
  await say(g, '', 'A grey sedan pulled in three cars back. Joey got out to smoke, the way he always did when Sergio had him on somebody.', 3.8);
  p.locked = false;
  const walk = beat(g, joey, loop, { speed: 1.3, r: 7 });
  let out = false; // the last try: Joey goes back to his car for a light, and the pavement is empty
  for (let tries = 0; ; tries++) {
    walk.seen = false;
    const m = g.addMarker(pawn.door.x, pawn.door.z, 1.5);
    g.hud.objective(out ? 'Joey went back to his car for a light. Get to the <b>door</b> now.' : "Get the film to the pawnbroker's <b>door</b> without being seen. Keep away from <b>Joey</b>: he is red on the radar.");
    await g.until(() => (!out && walk.seen) || (near(p.pos, pawn.door, 1.9) && !p.car));
    g.removeMarker(m);
    g.hud.objective();
    if (out || !walk.seen) break;
    p.locked = true;
    await say(g, MIKEY, 'Nico! You buying or selling?', 2.2);
    await fade(g, 1, 0.8);
    await say(g, '', 'Nico said he was looking at watches, and walked on, and came back round when Joey had turned his back.', 3.6);
    place(g, way(26, -4.5), toward(way(26), way(0)));
    walk.reset();
    if (tries >= 1) { out = true; walk.on = false; joey.group.visible = false; }
    await fade(g, 0, 0.8);
    p.locked = false;
  }
  walk.on = false;
  await enter(g, PAWN);
  await reach(g, PAWN.till, 'Rudy is waiting by the <b>counter</b>.', { r: 1.6, how: 'foot' });
  p.locked = true;
  const side = [1.3, -1.3].find(dx => !blocked(p.pos.x + dx, p.pos.z)) ?? 1.3, rp = { x: p.pos.x + side, y: PAWN.Y, z: p.pos.z };
  const rudy = actor(g, 'rocco', rp, toward(rp, p.pos));
  p.heading = toward(p.pos, rp);
  { const b = PAWN.clerk.group.position; g.cam.fixed = { pos: new THREE.Vector3(b.x + 2.6, PAWN.Y + 2.05, b.z + 3.4), look: new THREE.Vector3(b.x + 0.2, PAWN.Y + 1.45, b.z + 0.6) }; }
  await talk(g, [
    [RUDY, 'Mr. Bellacosta. I still have the camera. I say thank you to it every morning.', rudy],
    [TONY, 'One roll. Nobody sees it but you, and you do not look.', p],
    [RUDY, 'I do weddings. I never look. In the back, under the red bulb. Mind the trays.', rudy],
  ]);
  g.cam.fixed = null;
  p.human.play('interact', 'idle');
  { let held = 0, last = g.time;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last); last = g.time;
      held = g.keys.KeyF ? held + dt : Math.max(0, held - dt * 0.35);
      if (g.consume('KeyF')) held += 0.5;
      const pips = Math.min(8, Math.floor(held / 2.4 * 8));
      g.hud.objective(`Rock the <b>developing tray</b>: press <b>F</b> and hold it. &nbsp; <b>${'▮'.repeat(pips)}${'▯'.repeat(8 - pips)}</b>`);
      return held >= 2.4;
    });
    g.hud.objective(); }
  await say(g, '', 'Out of nothing, at the bottom of the tray, came a man in a nice tie, handing over an envelope.', 3.4);
  await talk(g, [
    [RUDY, 'That is a good picture. Sharp. You could put that in a frame.', rudy],
    [TONY, 'I am going to put it on a table.', p],
  ]);
  await handover(g, rudy, { hex: 0xf4f4f0, sound: false });
  p.locked = false;
  await walkOut(g, PAWN, 'Go back out to the <b>car</b>.');
  p.locked = true;
  await say(g, '', 'Joey was in his car with the radio on. He waved. Nico waved back.', 2.8);
  await cut(g, () => { dismiss(g, joey, rudy); g.removeCar(sedan); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. The Picture ----------
// He has a picture that finishes a man. What he decides here is how his uncle gets to see it.

async function thePicture(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card('The Picture', "Thursday, four o'clock");
  await say(g, '', 'He had it in his inside pocket. He could feel it there all the way across town, like a second wallet.');
  g.hud.card();
  await toMelfi(g, "Thursday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [TONY, 'I have a picture of a man doing something he should not have done. I show it to the right person, and that man is finished.'],
    [MELFI, 'Finished how?'],
    [TONY, 'Let us say he moves somewhere warm. One way or another.'],
    [MELFI, 'And who is the right person?'],
    [TONY, 'The man he works for. If I show him in front of people, he has to do something. If I show him alone, he gets to choose.'],
    [MELFI, 'Which do you want? For him to choose, or for him to have to?'],
  ]);
  const alone = await choose(g, 'How does he show Sergio the picture?', ['Alone, at the luncheonette: let him choose (recommended)', 'At the Pelican, in front of the crew']) === 0;
  (g.choices ??= {}).picture = alone ? 'alone' : 'table';
  await therapy(g, alone ? [
    [TONY, 'Alone. He is an old man. Let him be the one who decides, even if I decided first.'],
    [MELFI, 'That is a kindness. Do you know who it is for?'],
    [TONY, 'For him. ...And a little for me. I have to sit across from him every Sunday.'],
  ] : [
    [TONY, 'In front of everybody. Let them all see what his man did, and let him try to wave it away.'],
    [MELFI, 'And when he cannot, what will he think of the man who made him look?'],
    [TONY, 'He already thinks it. This way at least he has a reason.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. Face Down ----------
// The picture goes on the table face down. Where, and who is watching, is what he chose on Thursday.

async function faceDown(g) {
  const { diner, bing } = g.places, p = g.player, alone = g.choices?.picture !== 'table';

  // The sit-down itself, the same three choices in either room. The safe answer always comes first.
  const sitDown = async (serge, nico, joey) => {
    await say(g, '', 'Nico put the picture on the table face down, and kept his hand on it.', 2.8);
    await talk(g, [[JUNIOR, 'What is that? You bring me a bill now?', serge]]);
    const a = await choose(g, 'Sergio wants to know what is under his hand', ['Calm: slide it over, and let him turn it himself (recommended)', 'Angry: "Your driver sold my nephew to Aldo Ferro."']);
    await talk(g, a === 0 ? [
      [TONY, 'Turn it over when you are ready, Uncle Serge. Take your time.', nico],
      [JUNIOR, '...That is a very nice tie. I bought him that tie.', serge],
    ] : [
      [TONY, 'Your driver sold my nephew to Aldo Ferro. That is him doing it.', nico],
      [JUNIOR, 'Do not tell me what I am looking at. I have eyes. ...I bought him that tie.', serge],
    ]);
    if (joey) await talk(g, [[MIKEY, 'Mr. B, that is not how it...', joey], [JUNIOR, 'Not a word. Not one.', serge]]);
    const b = await choose(g, alone ? 'Sergio is waiting to hear whose idea it was' : 'The whole table is waiting to hear whose idea it was', ['Respect: say Joey did this on his own (recommended)', 'Say it: Joey does nothing without you']);
    await talk(g, b === 0 ? [
      [TONY, 'He did this on his own. I know you would never sell family.', nico],
      [JUNIOR, 'Never. ...On his own. Yes. That is how it was.', serge],
    ] : [
      [TONY, 'Joey does not buy a sandwich without asking you first.', nico],
      [JUNIOR, 'Careful, Nicky. A man could hear that as something.', serge],
    ]);
    const c = await choose(g, 'What happens to Joey', ['Deal: he leaves Port Paloma tonight, and nobody touches him (recommended)', 'Ask for him in the bay']);
    await talk(g, c === 0 ? [
      [TONY, 'He goes tonight. Out of Port Paloma, and nobody lays a finger on him.', nico],
      [JUNIOR, 'Fourteen years he drove me. Tonight, then.', serge],
    ] : [
      [TONY, 'The bay. For what he did to the boy.', nico],
      [JUNIOR, 'The bay, for a tie? You watch too much television. He goes tonight.', serge],
    ]);
    await talk(g, [[JUNIOR, 'And you drive him. Yourself. Over the bridge. If he is on this side tomorrow, I never had a driver.', serge]]);
  };

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Face Down', alone ? 'The luncheonette' : 'The Pink Pelican');
  await phone(g, JUNIOR, alone ? 'You want to talk, we talk. The luncheonette. Just you. And I am not buying.' : 'The whole crew at the Pelican on a Tuesday? This had better be somebody\'s birthday.');
  g.hud.card();
  if (alone) {
    const wait = between(diner.kerb, diner.door, 0.55), facing = toward(diner.door, diner.kerb), junior = actor(g, 'junior', wait, facing);
    await reach(g, diner.kerb, 'Drive to the <b>luncheonette</b>. Bring the picture.', { r: 7 });
    p.locked = true;
    await cut(g, () => {
      const at = between(diner.kerb, diner.door, 0.2);
      place(g, at, toward(at, wait), diner.kerb);
      frame(g, p.pos, junior.group.position, { dist: 4.6 });
    });
    await sitDown(junior, p, null);
    await cut(g, () => { dismiss(g, junior); g.cam.fixed = null; });
  } else {
    await reach(g, bing.door, 'Drive to the <b>Pink Pelican</b>. Bring the picture.', { r: 4 });
    await bingRoom(g, 'tableCam', room => {
      const sit = (look, n) => actor(g, look, room.seats[n], room.seats[n].h, 'sit');
      return { tony: sit('tony', 5), junior: sit('junior', 0), silvio: sit('silvio', 1), joey: sit('mikey', 2), chris: sit('christopher', 4) };
    }, async cast => {
      await sitDown(cast.junior, cast.tony, cast.joey);
      await talk(g, [[SILVIO, 'I will get the car warmed up. Somebody has to.', cast.silvio]]);
    });
  }
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. Over the Bridge ----------
// Sergio's price: Nico drives Joey out himself. Enzo has heard which night it is.

async function overTheBridge(g) {
  const { motel, bridge, diner } = g.places, p = g.player, alone = g.choices?.picture !== 'table', jp = spot(motel.kerb, -3, -6);

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Over the Bridge', 'Eleven at night');
  await phone(g, JUNIOR, 'He is at the motor lodge with one suitcase. His cousin waits on the far side of the bridge at midnight. You take him. Yourself.');
  g.hud.card();
  const joey = actor(g, 'mikey', jp, toward(jp, motel.kerb));
  await reach(g, motel.kerb, '<b>Drive</b> to the motor lodge. Joey is waiting with a suitcase.', { r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, MIKEY, 'Nico. I want you to know it was never personal. It was a job. Mr. B said...', 3.2);
  await say(g, TONY, 'Do not tell me what Mr. B said. Get in.', 2.4);
  const ride = follower(g, joey, { pace: 3 });
  p.locked = false;
  if (!p.car) { g.hud.objective('Get in the <b>car</b> with Joey.'); await g.until(() => p.car); }
  await say(g, '', 'At the first lights a red coupe came up behind them, and stayed there.', 2.8);
  await say(g, MIKEY, 'That is the kid. That is the kid\'s car. Nico, he is going to shoot me at a red light.', 3.2);
  await shake(g, '<b>Lose</b> the red coupe. Enzo heard which night it is.', { color: RED, kind: 'coupe' });
  const hush = banter(g, [
    [MIKEY, 'Florida. What do I know about Florida? I burn. I burn in the shade.'],
    [TONY, 'Buy a hat. You like nice things.'],
    [MIKEY, 'It was the money, Nico. Everybody thinks it was the tie. It was only ever the money.'],
  ]);
  if (!await against(g, bridge.mid, '<b>Drive</b> Joey to the middle of the bridge before midnight.', 150, { r: 8 })) {
    await say(g, MIKEY, 'Ten past. He waits. He is my cousin, he always waits. He complains, but he waits.', 3.4);
    await reach(g, bridge.mid, '<b>Drive</b> to the middle of the bridge.', { how: 'car', r: 7 });
  }
  hush();
  p.locked = true;
  ride.on = false;
  const m = bridge.mid, rail = { x: m.x - 4, z: m.rail };
  await cut(g, () => {
    const car = p.car;
    if (car) { car.speed = 0; g.leaveCar(); car.pos.set(m.x, 0, m.z); car.heading = WEST; car.sync?.(); }
    place(g, { x: rail.x - 1.5, z: rail.z - 0.3 }, EAST);
    joey.group.position.set(rail.x, m.y, rail.z); joey.group.rotation.y = WEST; joey.group.visible = true; joey.set('idle');
    shot(g, { x: rail.x - 5.5, z: rail.z - 3.4 }, { x: rail.x - 0.6, z: rail.z }, 1.6, 1.3);
  });
  await talk(g, [
    [MIKEY, 'There. The headlamps, on the far side. That is him. ...Did Mr. B say anything about me? At the end?', joey],
    [TONY, alone ? 'He said he never had a driver. He said it quiet, so it would only hurt the once.' : 'He said it in front of everybody. He said he never had a driver.', p],
    [MIKEY, 'Fourteen years I drove him.', joey],
    [TONY, 'Then you know the way. Walk.', p],
  ]);
  walkTo(g, joey, [{ x: bridge.far.x, z: bridge.far.z }], 1.3).catch(() => {});
  await g.wait(3);
  await fade(g, 1, 1);
  joey.walking = null;
  dismiss(g, joey);
  // Later that night, outside the luncheonette: the man who has no driver, and the boy who will be one.
  const seat = between(diner.kerb, diner.door, 0.6), junior = actor(g, 'junior', seat, toward(seat, diner.kerb)), chris = actor(g, 'christopher', spot(seat, 1.4, 0.3), toward(spot(seat, 1.4, 0.3), seat));
  shot(g, between(diner.kerb, diner.door, -0.3), seat, 1.5, 1.3);
  await fade(g, 0, 1.2);
  await talk(g, [
    [JUNIOR, 'You went after my driver with a gun. Three days in the book.', junior],
    [CHRIS, 'He sold me, Uncle Serge.', chris],
    [JUNIOR, 'He did. And your uncle Nico drove him over the bridge himself, so you would not be the man who did something about it. Remember that, when you decide which of us to love.', junior],
    [CHRIS, 'So who drives you now?', chris],
    [JUNIOR, 'You do. Starting tomorrow. Do not touch the radio.', junior],
  ]);
  await fade(g, 1, 1.2);
  dismiss(g, junior, chris);
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode twelve complete', 5000);
}

// ========== Episode Thirteen: The Return Address ==========
// Joey Finelli was driven over the bridge to stay there. Two weeks later he is back, Agent Pembrook is buying him coffee,
// and what he came back for is under the seat of the car Enzo drives now. Every line is written for the game.

const BROWN = 0x6b4a2f;

// ---------- 1. Local Postmark ----------
// A postcard from Florida with a Port Paloma postmark. Nico asks round Joey's old stops before his uncle hears.

async function localPostmark(g) {
  const { cafe, hesh, bodyshop } = g.places, p = g.player, ways = [cafe, hesh, bodyshop].map(s => kerbWay(s.kerb, s.door));
  // Who he asks at each stop, and what they tell him. A line with no third entry is Nico's, from the car window.
  const stops = [
    ['rocco', [
      [RUDY, 'Joey Finelli bought me a coffee on Saturday. Fourteen years, he never bought anybody a coffee.', 1],
      [TONY, 'What did he want for it?'],
      [RUDY, 'To know if I still had the camera. He had a motel key in his hand the whole time, with a big green tag. He kept turning it over.', 1],
    ]],
    ['hesh', [
      [HESH, 'Joey was here Monday. He wanted two hundred dollars. I said what for, he said lunch.', 1],
      [TONY, 'Two hundred is a lot of lunch.'],
      [HESH, 'That is what I said. He said not to worry, on Tuesdays somebody else buys. I gave him fifty. I am sentimental.', 1],
    ]],
    ['pussy', [
      [PUSSY, 'Joey came by. He wanted to know where the grey sedan is. Who has it, who drives it, does it still pull to the left.', 1],
      [TONY, 'What did you tell him?'],
      [PUSSY, 'That the kid drives it now, and it pulls to the left because the kid drives it. He laughed. Then he did not.', 1],
    ]],
  ];

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Local Postmark', 'Two weeks later');
  await phone(g, SILVIO, 'A postcard came to the Pelican. Palm trees, wish you were here, signed J. Nico, it has a Port Paloma postmark.');
  g.hud.card();
  await say(g, TONY, 'If he is on this side, nobody hears it from anybody but me. Least of all my uncle.', 3.2);
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  await rounds(g, ways.map(w => w(0)), "<b>Drive</b> round Joey's old stops and ask, quietly: <b>Bean Scene</b>, <b>Low Tide Records</b>, Mo's <b>body shop</b>.", async k => {
    const [look, lines] = stops[k], at = ways[k](3, -2.4), who = actor(g, look, at, toward(at, p.pos));
    p.locked = true;
    if (p.car) p.car.speed = 0;
    frame(g, p.pos, at, { dist: 4.6 });
    await talk(g, lines.map(([name, text, them]) => [name, text, them ? who : null]));
    g.cam.fixed = null;
    dismiss(g, who);
    p.locked = false;
  }, { r: 6 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, TONY, 'A green tag is the Rosen Motor Lodge. On Tuesdays somebody buys him lunch. And he wants his old car back.', 3.8);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. Tuesday Visitor ----------
// A brown sedan visits the motor lodge on Tuesdays. Who is in it, and where he goes after, is what Joey is worth to him.

async function tuesdayVisitor(g) {
  const { motel, diner } = g.places, p = g.player, mway = kerbWay(motel.kerb, motel.office), park = mway(-26), home = mway(8);
  const meet = spot(motel.kerb, -3, -6), ap = spot(meet, -1.3, -0.4);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Tuesday Visitor', 'The Rosen Motor Lodge');
  await say(g, '', 'Room two at the Rosen Motor Lodge had been paid a month ahead, in cash, by a man who signed himself J. Florida.');
  g.hud.card();
  const sedan = propCar(g, home, motel.kerb.h, BROWN), joey = actor(g, 'mikey', meet, toward(meet, ap)), agent = actor(g, 'agent', ap, toward(ap, meet));
  await reach(g, park, '<b>Drive</b> to the motor lodge. Park up the road, well back from the <b>brown sedan</b>.', { r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'Joey was in the lot in his shirtsleeves. The man from the brown sedan had a paper bag with two coffees in it.', 3.6);
  p.locked = false;
  // Sit and watch from up the road. Getting close starts it again.
  const blip = { x: meet.x, z: meet.z, color: '#ff3b4a', r: 16 }, seenLines = [
    ['', 'The man in the raincoat gave Joey the bigger coffee, and did most of the listening.'],
    ['', 'Joey did the talking, and kept looking at the road as if it might do something.'],
    ['', 'Once Joey laughed. The man in the raincoat wrote something down, and did not.'],
  ];
  g.blips.push(blip);
  for (let tries = 0; ; tries++) {
    let t = 0, last = g.time, seen = false, line = -1;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last), d = Math.hypot(p.pos.x - meet.x, p.pos.z - meet.z), k = Math.floor(t / 7);
      last = g.time;
      if (!p.locked && !g.paused) t += dt;
      seen = d < 16;
      if (k !== line && seenLines[k]) { line = k; g.hud.subtitle(...seenLines[k]); }
      g.eavesdrop = { near: d < 30, seen, radius: 16, meter: Math.min(1, t / 20) };
      g.hud.objective(`Stake-out. <b>Sit tight</b> and keep away from the <b>brown sedan</b>: don't let them see you. <b>0:${String(Math.max(0, Math.ceil(20 - t))).padStart(2, '0')}</b>`);
      return seen || t >= 20;
    });
    g.hud.objective();
    g.hud.subtitle();
    if (!seen || tries >= 2) break;
    p.locked = true;
    await fade(g, 1, 0.6);
    await say(g, '', 'Joey looked up from his coffee. Nico went round the block and came back to where he had been.', 3.4);
    atWheel(g, park);
    await fade(g, 0, 0.6);
    p.locked = false;
  }
  g.eavesdrop = null;
  g.blips.splice(g.blips.indexOf(blip), 1);
  p.locked = true;
  if (p.car) p.car.speed = 0;
  agent.play?.('interact', 'idle');
  await photograph(g, agent, 'Joey with the man from the brown sedan', spot(p.pos, 0, 0));
  g.cam.fixed = null;
  await say(g, TONY, 'Agent Pembrook. The polite one. He buys the coffee and he wipes his feet.', 3);
  await say(g, '', 'Joey went back into room two. The agent finished his coffee in the car, and pulled out.', 3);
  joey.group.visible = agent.group.visible = false;
  p.locked = false;
  for (let tries = 0; ; tries++) {
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    dispatch(g, sedan, sedan.pos, diner.kerb, 9);
    if (await tail(g, sedan, diner.kerb, '<b>Follow</b> the brown sedan, and don\'t lose it. Not too close.')) break;
    if (tries >= 1) { await say(g, TONY, 'Never mind. A man who wants my uncle goes where my uncle eats.', 3); break; }
    p.locked = true;
    await say(g, '', 'Gone. Nico went back to the motor lodge, and so did the agent: he had left his hat on the coffee bag.', 3.6);
    await cut(g, () => { atWheel(g, park); sedan.nav = null; sedan.pos.set(home.x, 0, home.z); sedan.heading = motel.kerb.h; sedan.speed = 0; sedan.sync?.(); });
    p.locked = false;
  }
  // Across the street from the luncheonette, where Uncle Sergio has his eggs in the window.
  p.locked = true;
  if (p.car) p.car.speed = 0;
  const dway = kerbWay(diner.kerb, diner.door), seat = between(diner.kerb, diner.door, 0.7), junior = actor(g, 'junior', seat, toward(seat, diner.kerb));
  await cut(g, () => {
    sedan.nav = null; sedan.pos.set(dway(-10).x, 0, dway(-10).z); sedan.heading = diner.kerb.h; sedan.speed = 0; sedan.sync?.();
    shot(g, dway(30, 1), seat, 1.5, 1.3);
  });
  await say(g, '', 'Agent Pembrook parked across from the luncheonette, where Uncle Sergio was eating his eggs in the window, and drank the second coffee.', 4.4);
  await say(g, TONY, 'It is not Joey he wants. Joey is just the bus.', 2.6);
  await cut(g, () => { dismiss(g, joey, agent, junior); g.removeCar(sedan); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Fourteen Years ----------
// The man he drove out came back. What he decides here is whether the boy is there when Joey sees them coming.

async function fourteenYears(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Fourteen Years', "Thursday, four o'clock");
  await say(g, '', 'He meant to talk about his back. He had been meaning to talk about his back for a year.');
  g.hud.card();
  await toMelfi(g, "Thursday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [TONY, 'I did a man a kindness. I drove him out of town so nobody would have to do anything worse. Now he is back.'],
    [MELFI, 'Why did he come back?'],
    [TONY, 'He left something behind. And there is a man from the government buying him coffee.'],
    [MELFI, 'You are afraid of what he might say.'],
    [TONY, 'I am afraid of what my nephew does when he hears. The boy drives for my uncle now. He would do it to be noticed.'],
    [MELFI, 'Then who are you protecting? The man who came back, or the boy?'],
  ]);
  const alone = await choose(g, 'How does he go to Joey?', ['Alone: hear it from Joey first, and keep the boy out of it (recommended)', 'Bring Enzo, so the boy sees it done right']) === 0;
  (g.choices ??= {}).joey = alone ? 'alone' : 'enzo';
  await therapy(g, alone ? [
    [TONY, 'Alone. The boy has had enough lessons this month. Some things you learn by not being there.'],
    [MELFI, 'You kept him away from a bridge. Now from a car park. Where does it stop?'],
    [TONY, 'When he is old enough to keep himself away. I am still waiting.'],
  ] : [
    [TONY, 'I bring him. Let him see a man handled with words. Somebody has to show him there is another way.'],
    [MELFI, 'And if the man you are handling sees him first?'],
    [TONY, 'Then I suppose I find out how fast Joey can run.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. Room Two ----------
// Nico has it out with Joey in the lot of the motor lodge. With Enzo along, Joey sees the boy first, and runs.

async function roomTwo(g) {
  const { motel } = g.places, p = g.player, alone = g.choices?.joey !== 'enzo', meet = spot(motel.kerb, -3, -6);

  // The talk, the same three choices with or without the boy. The safe answer always comes first.
  const sitDown = async (joey, enzo) => {
    await talk(g, [[MIKEY, 'Nico. You got my postcard. I knew it would be you.', joey]]);
    const a = await choose(g, 'Joey wants to know if Nico came to hurt him', ['Calm: ask what the man with the coffee wanted (recommended)', 'Angry: take him by the tie']);
    await talk(g, a === 0 ? [
      [TONY, 'Nobody is hurting anybody in a car park. What did the man with the coffee want?', p],
      [MIKEY, 'A notebook. He knows I kept one. Fourteen years of every door I drove Mr. B to, and how long he was inside.', joey],
    ] : [
      [TONY, 'You were told. Not this side. Not ever.', p],
      [MIKEY, 'Let go of the tie, Nico, it is the only one I have left. ...He wants my notebook. Fourteen years of every door I drove Mr. B to.', joey],
    ]);
    if (enzo) await talk(g, [[CHRIS, 'A notebook. You wrote my uncle down in a notebook?', enzo], [MIKEY, 'I wrote everybody down, kid. You are in there too. Under "the nephew".', joey]]);
    const b = await choose(g, 'Joey swears he has told the agent nothing', ['Respect: believe him, for now (recommended)', 'Tell him nobody believes a man who came back']);
    await talk(g, b === 0 ? [
      [TONY, 'I believe you. A man who had talked would not need a notebook.', p],
      [MIKEY, 'That is what I keep telling him. He keeps buying the coffee anyway.', joey],
    ] : [
      [TONY, 'You came back over a bridge you were told never to cross. Nobody believes a word you say now.', p],
      [MIKEY, 'Then believe this. If I had talked, I would be in a hotel, not in room two with a radiator that knocks.', joey],
    ]);
    const c = await choose(g, 'Where is the notebook?', ['Deal: Nico gets the notebook, Joey gets the night truck out (recommended)', 'Offer him money for it']);
    await talk(g, c === 0 ? [
      [TONY, 'You tell me where it is. I get it. You go out on the night truck, and nobody ever has to know you crossed.', p],
      [MIKEY, 'Under the driver\'s seat of the grey sedan, taped up in the springs. I never had the chance to take it, the night you drove me.', joey],
    ] : [
      [TONY, 'Name a number.', p],
      [MIKEY, 'I do not want money. I want to not be nobody. ...It is under the driver\'s seat of the grey sedan, taped in the springs.', joey],
    ]);
    await talk(g, [[MIKEY, 'Mr. B\'s car. The kid drives it now. Every night it sits outside the luncheonette, with him beside it.', joey]]);
    if (enzo) await talk(g, [[CHRIS, 'My car. It was under me the whole time.', enzo], [TONY, 'And tomorrow night you stand where you always stand, and you do not look round.', p]]);
  };

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Room Two', 'The Rosen Motor Lodge');
  const joey = actor(g, 'mikey', meet, toward(meet, motel.kerb)), cast = [joey];
  if (alone) {
    await say(g, '', 'He went on his own, and told nobody, and parked where a man parks who is only there for a room.');
    g.hud.card();
    await reach(g, motel.kerb, '<b>Drive</b> to the motor lodge. Joey is in room two.', { r: 7 });
    await reach(g, meet, 'Joey is in the <b>lot</b>, by room two. Walk over.', { r: 2.2, how: 'foot' });
    p.locked = true;
    approach(g, joey, 1.7);
    frame(g, p.pos, joey.group.position, { dist: 4.4 });
    await sitDown(joey, null);
    g.cam.fixed = null;
  } else {
    await phone(g, CHRIS, 'I am outside. You said wear a tie. I am wearing a tie. Where are we going?');
    g.hud.card();
    const at = spot(p.pos, 1.6, 1.2), enzo = actor(g, 'christopher', at, toward(at, p.pos)), ride = follower(g, enzo, { pace: 3.2 });
    if (!p.car) { g.hud.objective('Get in the <b>car</b> with Enzo.'); await g.until(() => p.car); }
    const hush = banter(g, [
      [CHRIS, 'So who is it? Somebody owes? I can do owes.'],
      [TONY, 'You can do sitting in the car, and listening.'],
    ]);
    await reach(g, motel.kerb, '<b>Drive</b> to the motor lodge, with Enzo.', { how: 'car', r: 7 });
    hush();
    p.locked = true;
    if (p.car) { p.car.speed = 0; g.leaveCar(); }
    await g.wait(0.6);
    ride.on = false;
    { const e = spot(p.pos, 1.2, 1.2); enzo.group.position.set(e.x, groundAt(e.x, e.z), e.z); enzo.group.rotation.y = toward(e, meet); enzo.group.visible = true; enzo.set('idle'); }
    cast.push(enzo);
    shot(g, spot(p.pos, 2.5, 1.5), meet, 1.6, 1.3);
    await say(g, '', 'Joey saw the boy get out of the car, in his tie, and dropped his coffee, and ran.', 3.2);
    g.cam.fixed = null;
    // He runs. Fists only: a shot in a motel car park is a story in the paper.
    const runner = g.addNpc(joey, { health: 500, ai: 'flee', cash: 0, stays: true });
    runner.threat = p.pos.clone();
    g.noHeat = true;
    fistsOnly(g, true);
    const found = quarry(g, runner);
    p.locked = false;
    g.hud.objective('<b>Chase down</b> Joey: follow the <b>yellow arrow</b>.');
    let ran = 0, last = g.time;
    await g.until(() => { const dt = Math.min(0.1, g.time - last); last = g.time; if (!p.locked && !g.paused) ran += dt; return runner.health < 500 || ran > 75; });
    g.hud.objective();
    found();
    g.removeNpc(joey);
    fistsOnly(g, false);
    p.locked = true;
    joey.after = null; joey.set('idle');
    approach(g, joey, 1.7);
    { const e = spot(p.pos, 1.1, 1.1); enzo.group.position.set(e.x, groundAt(e.x, e.z), e.z); enzo.group.rotation.y = toward(e, joey.group.position); enzo.set('idle'); }
    frame(g, p.pos, joey.group.position, { dist: 4.6 });
    await say(g, MIKEY, 'Not the kid, Nico! Not with the kid here. I did not come back for anybody.', 2.8);
    await sitDown(joey, enzo);
    g.cam.fixed = null;
    g.noHeat = false;
    g.pardon();
  }
  await say(g, TONY, 'The grey sedan. Fourteen years of my uncle, under the boy\'s backside.', 3);
  await cut(g, () => { dismiss(g, ...cast); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. Under the Seat ----------
// The notebook is in the car Enzo drives now, and Enzo is standing beside it. Getting it out under his nose keeps him clean of it.

async function underTheSeat(g) {
  const { diner } = g.places, p = g.player, way = kerbWay(diner.kerb, diner.door), told = g.choices?.joey === 'enzo';
  // (slot: a step out in the road from the driver's door. The pilot keeps 2.2 m + 0.45 m off a parked car, so a spot nearer than that is one it never reaches.)
  const car = propCar(g, way(12), diner.kerb.h, GREY), slot = way(12, 3.4), loop = [way(-3, -4.2), way(-15, -4.2)];

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Under the Seat', 'The luncheonette, after ten');
  await say(g, '', 'Uncle Sergio ate late on Wednesdays, and his new driver waited on the pavement by the grey sedan, the way the old one had.');
  g.hud.card();
  const enzo = actor(g, 'christopher', loop[0], WEST);
  await reach(g, way(28), '<b>Drive</b> to the luncheonette. Park up the street, past the grey sedan.', { r: 7 });
  const walk = beat(g, enzo, loop, { speed: 1.3, r: 7 });
  let out = false; // the last try: Enzo goes in to pay for the eggs, and the pavement is empty
  for (let tries = 0; ; tries++) {
    walk.seen = false;
    const m = g.addMarker(slot.x, slot.z, 1.2);
    g.hud.objective(out ? 'Enzo went in to pay. Get to the <b>grey sedan</b> now.' : 'Get to the <b>grey sedan</b> without being seen. Keep away from <b>Enzo</b>: he is red on the radar.');
    // (No g.eavesdrop on this step: to the pilot it means "stop and listen", and he would walk up to Enzo and stand there.)
    await g.until(() => (!out && walk.seen) || (near(p.pos, slot, 2.2) && !p.car));
    g.removeMarker(m);
    g.hud.objective();
    if (out || !walk.seen) break;
    p.locked = true;
    await say(g, CHRIS, told ? 'Nico! You said do not look round. I looked round.' : 'Nico? What are you doing here? He is still on his eggs.', 2.4);
    await fade(g, 1, 0.8);
    await say(g, '', 'Nico said he was passing, and asked after Bianca, and walked on round the block until the boy had turned his back.', 3.6);
    place(g, way(28, -4.5), toward(way(28), way(12)));
    walk.reset();
    if (tries >= 1) { out = true; walk.on = false; enzo.group.visible = false; }
    await fade(g, 0, 0.8);
    p.locked = false;
  }
  walk.on = false;
  p.locked = true;
  p.heading = toward(p.pos, car.pos);
  p.human.play('interact', 'idle');
  await say(g, '', 'The door was open. Nico got down on one knee in the road and put his hand up under the driver\'s seat, into the springs.', 3.6);
  { let held = 0, last = g.time;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last); last = g.time;
      held = g.keys.KeyF ? held + dt : Math.max(0, held - dt * 0.35);
      if (g.consume('KeyF')) held += 0.5;
      const pips = Math.min(8, Math.floor(held / 2.4 * 8));
      g.hud.objective(`Work the <b>notebook</b> loose from the springs: press <b>F</b> and hold it. &nbsp; <b>${'▮'.repeat(pips)}${'▯'.repeat(8 - pips)}</b>`);
      return held >= 2.4;
    });
    g.hud.objective(); }
  await say(g, '', 'It came away with the tape still on it: a fat brown notebook with a rubber band round it, fourteen years thick.', 3.4);
  await say(g, '', 'Across the street, a pair of headlamps came on in a brown sedan.', 2.6);
  p.locked = false;
  await shake(g, '<b>Lose</b> the brown sedan. The notebook stays with you.', { color: BROWN });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, TONY, 'Fourteen years in one book. My uncle cannot remember half of it, and the government wants all of it.', 3.4);
  await cut(g, () => { dismiss(g, enzo); if (p.car !== car) g.removeCar(car); g.cam.fixed = null; g.setNight(0); }, 0.6);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. The Night Truck ----------
// Joey leaves the way he was meant to the first time, without the notebook. At home there is a card in the mailbox.

async function nightTruck(g) {
  const { motel, comley } = g.places, p = g.player, alone = g.choices?.joey !== 'enzo', jp = spot(motel.kerb, -3, -6);

  await g.wait(1);
  g.setNight(1);
  g.hud.card('The Night Truck', 'Half past eleven');
  await phone(g, SILVIO, 'The night truck out of Haskell goes south at midnight. The driver owes me. One passenger, no questions, and he does not wait.');
  g.hud.card();
  const joey = actor(g, 'mikey', jp, toward(jp, motel.kerb));
  await reach(g, motel.kerb, '<b>Drive</b> to the motor lodge. Joey is waiting with his suitcase.', { r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, MIKEY, 'You got it? ...You got it. Can I see it? Just to see it.', 2.8);
  await say(g, TONY, 'No. Get in.', 2);
  const ride = follower(g, joey, { pace: 3 });
  p.locked = false;
  if (!p.car) { g.hud.objective('Get in the <b>car</b> with Joey.'); await g.until(() => p.car); }
  const hush = banter(g, [
    [MIKEY, 'South. Everybody says south like it is a place. It is just more road.'],
    [TONY, 'Then you will feel at home. You always liked a road.'],
    [MIKEY, 'You know who asked me how I was, Nico? In fourteen years? The F.B.I. Every Tuesday, with a coffee.'],
  ]);
  if (!await against(g, comley.gate, '<b>Drive</b> Joey to <b>Haskell Trucking</b> before the night truck leaves.', 150, { r: 8 })) {
    await say(g, MIKEY, 'He waited. He said he would not wait, and he waited. Frankie must have something on him.', 3.2);
    await reach(g, comley.gate, '<b>Drive</b> to <b>Haskell Trucking</b>.', { how: 'car', r: 8 });
  }
  hush();
  p.locked = true;
  ride.on = false;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  { const at = spot(p.pos, 1.4, 0.8); joey.group.position.set(at.x, groundAt(at.x, at.z), at.z); joey.group.rotation.y = toward(at, p.pos); joey.group.visible = true; joey.set('idle'); }
  frame(g, p.pos, joey.group.position, { dist: 4.4 });
  await talk(g, [
    [MIKEY, alone ? 'The kid never knew I was back?' : 'Tell the kid the car pulls to the left because of the tracking. Not because of him.', joey],
    [TONY, alone ? 'He never knew. Nobody did. Keep it that way, and send nobody any postcards.' : 'I will tell him. He will not believe me either.', p],
    [MIKEY, 'Fourteen years I drove him. Twice I have been driven out. Once by you, and once by you.', joey],
    [TONY, 'Then you know the way. Walk.', p],
  ]);
  g.cam.fixed = null;
  walkTo(g, joey, [{ x: comley.dock.x, z: comley.dock.z }], 1.3).catch(() => {});
  await g.wait(3);
  await fade(g, 1, 1);
  joey.walking = null;
  dismiss(g, joey);
  // Home, after midnight. Gina is at the kitchen table with something from the mailbox.
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'This was in the mailbox. A business card. Agent Pembrook, Federal Bureau of Investigation. On the back he wrote "Anytime."', cast.carmela],
      [TONY, 'They leave those everywhere. Like menus.', cast.tony],
      [CARMELA, 'They left it here, Nico. In our mailbox. Under Benny\'s science magazine.', cast.carmela],
    ]);
    await say(g, '', 'He put a fat brown notebook in the sink, and lit it, and they watched it burn without either of them asking what it was.', 4);
    await talk(g, [
      [CARMELA, 'Was that ours?', cast.carmela],
      [TONY, 'Not any more. Not anybody\'s. Give me the card.', cast.tony],
      [CARMELA, 'No. I think I will keep this one.', cast.carmela],
    ]);
  }, { night: 1 });
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode thirteen complete', 5000);
}

// ========== Episode Fourteen: Anytime ==========
// Gina kept the agent's card. Agent Pembrook knew about Wednesday and the night truck, so somebody close is talking,
// and Enzo has heard the man who finds the rat gets his button. It is not a man. Every line is written for the game.

const NADINE = 'Nadine Ochoa';

// ---------- 1. Who Knew ----------
// Who knew about Wednesday and the night truck? Nico asks round, and every answer ends at the same telephone.

async function whoKnew(g) {
  const { satriale, bodyshop, diner } = g.places, p = g.player, ways = [satriale, bodyshop, diner].map(s => kerbWay(s.kerb, s.door));
  // Who he asks at each stop, and what they tell him. A line with no third entry is Nico's, from the car window.
  const stops = [
    ['paulie', [
      [PAULIE, 'Wednesday? Everybody knows Wednesday. Your uncle has had eggs in that window every Wednesday since they put a man on the moon.', 1],
      [TONY, 'And the night truck?'],
      [PAULIE, 'Frankie rang me about it at the Pelican. Petey held the receiver for me, because I had sausage on my hands.', 1],
    ]],
    ['pussy', [
      [PUSSY, 'I told nobody nothing. I rang the Pelican to say the kid\'s car still pulls to the left. To Petey, on the phone. That is all.', 1],
      [TONY, 'Why tell Petey about a car?'],
      [PUSSY, 'Because Petey answers the phone now. Everybody tells Petey everything. He writes it on a napkin.', 1],
    ]],
    ['junior', [
      [JUNIOR, 'Who talks? Everybody talks. My new driver talks. He says whoever finds the rat should get his button, and he looks at me when he says it.', 1],
      [TONY, 'Who did you tell about Wednesday?'],
      [JUNIOR, 'Nobody. I rang the Pelican to say I would be late for my eggs. Petey said he would pass it on. Petey passes everything on.', 1],
    ]],
  ];

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Who Knew', 'A week later');
  await say(g, '', 'The card was on the fridge, under the lemon magnet, where everybody who wanted milk had to look at it.', 3.6);
  g.hud.card();
  await say(g, TONY, 'He knew Wednesday. He knew the night truck. Somebody close to me is talking.', 3.2);
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  await rounds(g, ways.map(w => w(0)), "<b>Drive</b> round and ask who knew, quietly: <b>Mancuso's</b>, Mo's <b>body shop</b>, the <b>luncheonette</b>.", async k => {
    const [look, lines] = stops[k], at = ways[k](3, -2.4), who = actor(g, look, at, toward(at, p.pos));
    p.locked = true;
    if (p.car) p.car.speed = 0;
    frame(g, p.pos, at, { dist: 4.6 });
    await talk(g, lines.map(([name, text, them]) => [name, text, them ? who : null]));
    g.cam.fixed = null;
    dismiss(g, who);
    p.locked = false;
  }, { r: 6 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, TONY, 'Three men, one telephone, and Petey on the end of it with a napkin.', 3.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. After Hours ----------
// Petey takes the messages, and Petey goes somewhere in a hurry every night after closing. Nico wants an easy answer.

async function afterHours(g) {
  const { bing, hospital } = g.places, p = g.player, hway = kerbWay(hospital.kerb, hospital.door);
  const lot = spot(bing.park, 9, 6), meet = hospital.bay, np = spot(meet, 1.3, 0.4);

  await g.wait(1);
  g.setNight(1);
  g.hud.card('After Hours', 'The Pink Pelican, two in the morning');
  await say(g, '', 'Petey closed up at a quarter to two every night, and every night he was gone by two, in a hurry, with a paper bag.');
  g.hud.card();
  const car = propCar(g, lot, EAST, 0x2f7d46);
  await reach(g, bing.park, '<b>Drive</b> to the <b>Pink Pelican</b> and wait in the car park.', { r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'Petey came out with the paper bag held in both hands, like a man carrying a bird, and got into his green sedan.', 3.4);
  p.locked = false;
  for (let tries = 0; ; tries++) {
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    dispatch(g, car, car.pos, hospital.kerb, 9);
    if (await tail(g, car, hospital.kerb, '<b>Follow</b> Petey\'s green sedan, and don\'t lose it. Not too close.')) break;
    if (tries >= 1) { await say(g, TONY, 'Never mind. A man in a hurry at two in the morning goes to one place. The hospital.', 3.2); break; }
    p.locked = true;
    await say(g, '', 'Gone. Nico went back to the Pelican, and so did Petey: he had forgotten the mustard.', 3);
    await cut(g, () => { atWheel(g, bing.park); car.nav = null; car.pos.set(lot.x, 0, lot.z); car.heading = EAST; car.speed = 0; car.sync?.(); });
    p.locked = false;
  }
  // The ambulance bay at Paloma General, seen from up the street.
  p.locked = true;
  if (p.car) p.car.speed = 0;
  const petey = actor(g, 'georgie', meet, toward(meet, np)), nurse = actor(g, 'perrilyn', np, toward(np, meet));
  await cut(g, () => {
    car.nav = null; car.pos.set(hospital.kerb.x, 0, hospital.kerb.z); car.heading = hospital.kerb.h; car.speed = 0; car.sync?.();
    atWheel(g, hway(-24));
    g.cam.fixed = null;
  });
  await say(g, '', 'At the ambulance bay a night nurse was waiting for him. He gave her the paper bag. She gave him a look that Nico had not seen on anybody in years.', 4.2);
  petey.play?.('interact', 'idle');
  await photograph(g, petey, 'Petey and the night nurse', spot(p.pos, 0, 0));
  g.cam.fixed = null;
  await say(g, NADINE, 'Ham again? Petey, you angel. Same time tomorrow?', 2.6);
  await say(g, TONY, 'A ham sandwich, every night, for a month. That is not a rat. That is worse. That is love.', 3.4);
  await cut(g, () => { dismiss(g, petey, nurse); g.removeCar(car); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Anything at All ----------
// He wanted it to be Petey. What he decides here is whether he looks for a man or a wire, and whether the boy comes.

async function anythingAtAll(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Anything at All', "Thursday, four o'clock");
  await say(g, '', 'He watched her telephone for the whole fifty minutes, as if it might be the first to say something.');
  g.hud.card();
  await toMelfi(g, "Thursday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [TONY, 'Somebody close to me talks to people they should not. I thought it was the man who answers the phone. It is not him. He has a nurse.'],
    [MELFI, 'You sound disappointed.'],
    [TONY, 'With a rat, you know where you are. You know what to do with a rat.'],
    [MELFI, 'And if it is not a person? What would you do then?'],
    [TONY, 'Then it is the walls. You cannot have a word with a wall.'],
    [MELFI, 'Last week you mentioned a card on your refrigerator. Is that a wall too?'],
    [TONY, '...My nephew wants to find the rat himself. He thinks it gets him somewhere.'],
  ]);
  const wire = await choose(g, 'What is he looking for?', ['A wire, not a man: search the Pelican himself, quietly (recommended)', 'A man: let Enzo find the rat, and earn his place']) === 0;
  (g.choices ??= {}).rat = wire ? 'wire' : 'enzo';
  await therapy(g, wire ? [
    [TONY, 'I look for a wire. A wire does not have a mother, or a nurse. Nobody gets hurt finding a wire.'],
    [MELFI, 'And your nephew?'],
    [TONY, 'He gets told after. When there is nothing left to do about it.'],
  ] : [
    [TONY, 'I let the boy look. He wants it so bad. Maybe it is time he got something he wanted.'],
    [MELFI, 'What happens to the man he finds?'],
    [TONY, '...That is the part I did not think about until you asked.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. Last Orders ----------
// The Pelican, at last orders. If Enzo went looking for a man, he found Petey, and Nico has to stop the red coupe first.

async function lastOrders(g) {
  const { bing } = g.places, p = g.player, wire = g.choices?.rat !== 'enzo', room = g.places.bingRoom, bdoor = g.places.doors.find(d => d.inside === room.inside);
  let enzo = null, coupe = null;

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Last Orders', 'The Pink Pelican');
  if (wire) {
    await say(g, '', 'He told nobody what he was looking for. A man looking for a wire does not say "wire" out loud.');
    g.hud.card();
    await reach(g, bing.door, '<b>Drive</b> to the <b>Pink Pelican</b>. Frankie is calling last orders.', { r: 4 });
  } else {
    await phone(g, SILVIO, 'Nico, the kid has Petey in the back of the red coupe. He says Petey is the rat and they are going to the marsh to talk about it. They are pulling out of my lot.');
    g.hud.card();
    coupe = propCar(g, spot(bing.park, 9, 6), EAST, RED, 'coupe');
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    await runDown(g, coupe, '<b>Stop the</b> red coupe: ram it, or block its way.');
    p.locked = true;
    if (p.car) { p.car.speed = 0; g.leaveCar(); }
    const ep = spot(p.pos, 1.6, 1.2), pp = spot(p.pos, -1.6, 1.2);
    enzo = actor(g, 'christopher', ep, toward(ep, p.pos));
    const petey = actor(g, 'georgie', pp, toward(pp, p.pos));
    frame(g, p.pos, between(ep, pp, 0.5), { dist: 4.8 });
    await talk(g, [
      [CHRIS, 'Nico! He is the rat! Everybody tells Petey everything, he writes it on napkins, and then the F.B.I. knows it!', enzo],
      [GEORGIE, 'I write it on napkins so I do not forget! All I do is answer the phone! Frankie says take a message, I take a message!', petey],
      [TONY, 'Enzo. Give him his coat back.', p],
      [TONY, '...Petey. Which phone?', p],
      [GEORGIE, 'The phone. The one on the bar. The one you showed me how to work.', petey],
    ]);
    g.cam.fixed = null;
    dismiss(g, petey);
    g.pardon();
  }
  // In the club: Frankie on his stool, Petey behind the bar, the boy (if he came) by the door.
  p.locked = true;
  await fade(g, 1, 0.5);
  const mine = p.car || g.tonyCar;
  if (p.car) g.leaveCar();
  if (mine && !mine.wreck) { mine.speed = 0; mine.pos.set(bing.park.x, 0, bing.park.z); mine.heading = bing.park.h; mine.sync?.(); }
  if (coupe) g.removeCar(coupe);
  g.sfx?.door();
  p.inside = bdoor;
  p.pos.set(room.inside.x, 0, room.inside.z); p.heading = g.cam.yaw = room.inside.h; g.cam.pitch = 0.2;
  const sil = actor(g, 'silvio', room.stools[0], WEST, 'sit');
  sil.floorY = room.y;
  if (enzo) { enzo.group.position.set(room.inside.x - 0.6, room.y, room.inside.z + 1.4); enzo.group.rotation.y = room.inside.h; enzo.set('idle'); }
  g.cam.fixed = null;
  await fade(g, 0, 0.5);
  await say(g, SILVIO, wire ? 'Last orders, Nico. You look like a man who lost something.' : 'You brought them both back. Good. Petey still owes me a shift.', 2.8);
  p.locked = false;
  // Three places a wire could be. It is in whichever he looks in last.
  const stops = [{ x: room.tender.x - 0.3, z: room.bar.z - 0.45 }, { x: room.table.x + 2.9, z: room.table.z - 1.3 }, { x: room.front.x, z: room.front.z }];
  const where = ['in the bar telephone, behind the mouthpiece', "taped under the crew's table, by the envelopes", 'in the speaker by the stage, behind the grille'];
  const empty = [
    'The bar telephone. Nico weighed the receiver in his hand. It weighed what a receiver weighs.',
    "The crew's table. Underneath it: gum, a betting slip from 1981, and Augie's lighter.",
    'The speaker by the stage. Nothing behind the grille but dust and a guitar pick.',
  ];
  let found = 0, looked = 0;
  await rounds(g, stops, "Search the club for a <b>wire</b>, quietly: the <b>bar telephone</b>, the <b>crew's table</b>, the <b>speaker</b> by the stage.", async k => {
    if (++looked === stops.length) { found = k; return; }
    p.locked = true;
    await say(g, '', empty[k], 3.2);
    p.locked = false;
  }, { r: 1.2 });
  p.locked = true;
  const s = stops[found];
  p.heading = toward(p.pos, s); p.human.play('interact', 'idle');
  g.cam.fixed = { pos: new THREE.Vector3(s.x - 2.9, room.y + 1.9, s.z + 1.9), look: new THREE.Vector3(s.x, room.y + 1.1, s.z) };
  await say(g, GEORGIE, 'It is always in the last place you look, Nico. My mother says that.', 2.8);
  { let held = 0, last = g.time;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last); last = g.time;
      held = g.keys.KeyF ? held + dt : Math.max(0, held - dt * 0.35);
      if (g.consume('KeyF')) held += 0.5;
      const pips = Math.min(8, Math.floor(held / 2.4 * 8));
      g.hud.objective(`Get it out without breaking it: press <b>F</b> and hold it. &nbsp; <b>${'▮'.repeat(pips)}${'▯'.repeat(8 - pips)}</b>`);
      return held >= 2.4;
    });
    g.hud.objective(); }
  const bug = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.018, 10), new THREE.MeshLambertMaterial({ color: 0x8d8a8e }));
  bug.position.set(s.x, room.y + 1.05, s.z); g.track(bug);
  await say(g, '', `There it was, ${where[found]}: a little grey button with a wire for a tail, no bigger than a cough drop.`, 3.8);
  await talk(g, [
    [SILVIO, 'So nobody talked.', sil],
    [TONY, 'Nobody talked. Everybody talked to a telephone.', p],
    ...(enzo ? [[CHRIS, 'So who do I hurt?', enzo], [TONY, 'Nobody. You say sorry to Petey, and you buy him a sandwich.', p]] : []),
    [SILVIO, 'You want me to throw it in the sea?', sil],
    [TONY, 'No. Put it back exactly where it was. If they want to listen, we give them something to listen to.', p],
  ]);
  g.untrack(bug);
  g.cam.fixed = null;
  p.locked = false;
  await walkOut(g, room, 'Go out to the <b>street</b>: the green EXIT.');
  dismiss(g, sil, ...(enzo ? [enzo] : []));
  await passed(g, 'Street cred +');
}

// ---------- 5. Party Line ----------
// A boss cannot pull a wire without telling them he found it. He can give them a package to collect.

async function partyLine(g) {
  const { satriale, pier } = g.places, p = g.player, sway = kerbWay(satriale.kerb, satriale.door), ap = sway(3, -2.4);

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Party Line', 'The Pink Pelican, Thursday night');
  await g.wait(2);
  g.hud.card();
  await bingRoom(g, 'barCam', room => ({
    sil: actor(g, 'silvio', room.stool, WEST),
    tony: actor(g, 'tony', spot(room.bar, 2.4, 0.9), NORTH),
  }), async cast => {
    await say(g, '', 'The telephone was back on the bar with the button back inside it. Nico dialled Mancuso\'s slowly, so that everybody could keep up.', 4);
    await talk(g, [[TONY, 'Augie. Tonight, eleven o\'clock, the end of the pier. The package. You know the one.', cast.tony]]);
    await phone(g, PAULIE, 'The package? Nico, I do not have any pack... oh. Oh! That package. Sure. The big one. Very serious.');
    await talk(g, [
      [TONY, 'Two dozen. Ricotta. Do not let anybody see you.', cast.tony],
      [SILVIO, 'Somewhere a man in a raincoat just wrote down "ricotta" and underlined it twice.', cast.sil],
    ]);
  });
  g.setNight(1);
  const augie = actor(g, 'paulie', ap, toward(ap, sway(0)));
  await reach(g, sway(0), "<b>Drive</b> to <b>Mancuso's</b>. Augie has the package.", { r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  frame(g, p.pos, ap, { dist: 4.4 });
  await talk(g, [
    [PAULIE, 'Two dozen, ricotta, from my cousin\'s. I tied the string myself. Do not tip it, Nico, the sugar goes everywhere.', augie],
    [TONY, 'It is evidence, Augie. I will treat it like evidence.', p],
  ]);
  await handover(g, augie, { hex: 0xf4f4f0 });
  g.cam.fixed = null;
  dismiss(g, augie);
  p.locked = false;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  const box = careful(g, 'Cannoli', 'The box went over at the lights. Nico went back to Mancuso\'s, and Augie tied up another two dozen, and said nothing, loudly.', () => atWheel(g, sway(0)));
  await box.to(pier.start, '<b>Drive</b> the cannoli to the <b>pier</b>. Gently.');
  box.stop();
  await reach(g, pier.end, 'Walk the box out to the <b>end of the pier</b>, and leave it on the bench.', { r: 3, how: 'foot' });
  p.locked = true;
  const bench = spot(pier.end, 3.6, 0), cake = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.32), new THREE.MeshLambertMaterial({ color: 0xf4f4f0 }));
  cake.position.set(bench.x, groundAt(bench.x, bench.z) + 0.52, bench.z); g.track(cake);
  p.heading = toward(p.pos, bench); p.human.play('pickup', 'idle');
  await g.wait(0.8);
  await say(g, '', 'He left it on the bench at the end of the pier, with a bow on it, because Augie had insisted.', 3.2);
  p.locked = false;
  await reach(g, pier.start, 'Walk back to the <b>foot of the pier</b>, and watch from there.', { r: 4, how: 'foot' });
  // Eleven o'clock. A man in a raincoat, at the far end. Getting close starts the wait again.
  p.locked = true;
  const at = spot(bench, -1.4, 0.6), agent = actor(g, 'agent', at, toward(at, bench));
  await fade(g, 1, 0.8);
  await say(g, '', 'At five to eleven a brown sedan parked on the sand, and a man in a raincoat walked out along the pier looking at nothing, very carefully.', 4);
  await fade(g, 0, 0.8);
  p.locked = false;
  // (No g.eavesdrop here: to the pilot it means "go up close and listen", and this one is "stay where you are".)
  const blip = { x: at.x, z: at.z, color: '#ff3b4a', r: 16 };
  g.blips.push(blip);
  for (let tries = 0; ; tries++) {
    let t = 0, last = g.time, seen = false;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last), d = Math.hypot(p.pos.x - at.x, p.pos.z - at.z);
      last = g.time;
      if (!p.locked && !g.paused) t += dt;
      seen = d < 16;
      g.hud.objective(`Stake-out. <b>Sit tight</b> at the foot of the pier and keep away from the man in the raincoat: don't let him see you. <b>0:${String(Math.max(0, Math.ceil(20 - t))).padStart(2, '0')}</b>`);
      return seen || t >= 20;
    });
    g.hud.objective();
    if (!seen || tries >= 2) break;
    p.locked = true;
    await fade(g, 1, 0.6);
    await say(g, '', 'The man in the raincoat turned round. Nico was suddenly very interested in the sea, and walked back to the sand.', 3.4);
    place(g, pier.start, toward(pier.start, pier.end));
    await fade(g, 0, 0.6);
    p.locked = false;
  }
  g.blips.splice(g.blips.indexOf(blip), 1);
  p.locked = true;
  agent.play?.('interact', 'idle');
  await say(g, '', 'He untied the string. He looked in the box for a long time. Then he took one out, and looked at that, and ate it.', 3.6);
  await photograph(g, agent, 'Agent Pembrook with a cannoli', spot(bench, -20, 0));
  g.cam.fixed = null;
  await say(g, TONY, 'Now I know whose telephone it is. And all they know is where Augie\'s cousin buys his ricotta.', 3.4);
  await cut(g, () => { dismiss(g, agent); g.untrack(cake); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. Anytime ----------
// Gina takes the card off the fridge and goes to give it back. Nico gets there in time to hear it, and not to stop it.

async function anytime(g) {
  const { cafe } = g.places, p = g.player, way = kerbWay(cafe.kerb, cafe.door), gp = way(2, -3), ap = way(3.4, -3), wait = way(-22);
  const overheard = [
    [CARMELA, 'You put this in my mailbox. Under my son\'s science magazine.'],
    [AGENT, 'I wanted you to know there is somebody to call, Mrs. Bellacosta. Anytime.'],
    [CARMELA, 'I have people to call. A priest, a sister, a husband. You are not on the list.'],
  ];

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Anytime', 'Saturday morning');
  await phone(g, AJ, 'Dad? Mom took the card off the fridge and put her good coat on. She said she was meeting a man at Bean Scene. Is that normal?');
  g.hud.card();
  await say(g, TONY, 'Stay home, Benny. Eat something.', 2.4);
  const gina = actor(g, 'carmela', gp, toward(gp, ap)), agent = actor(g, 'agent', ap, toward(ap, gp));
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  if (!await against(g, wait, '<b>Drive</b> to <b>Bean Scene</b> before she says something she cannot take back.', 120, { r: 7 })) {
    await say(g, '', 'She was still there. Gina never said anything important before the coffee had gone cold.', 3.2);
    await reach(g, wait, 'Drive to <b>Bean Scene</b>.', { how: 'car', r: 7 });
  }
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'She was at a table outside in her good coat, across from Agent Pembrook. He had bought her a coffee. She had not touched it.', 3.6);
  p.locked = false;
  // Close enough to hear, not so close she sees him. Gina is red on the radar; her radius is how near is too near.
  const blip = { x: gp.x, z: gp.z, color: '#ff3b4a', r: 4 };
  g.blips.push(blip);
  for (let tries = 0; ; tries++) {
    let heard = 0, free = 0, last = g.time, seen = false, line = -1;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last), d = Math.hypot(p.pos.x - gp.x, p.pos.z - gp.z), close = !p.car && d < 10;
      last = g.time;
      if (!p.locked && !g.paused) { free += dt; if (close) heard += dt; }
      seen = !p.car && d < 4;
      const k = Math.floor(heard / 4);
      if (close && k !== line && overheard[k]) { line = k; g.hud.subtitle(...overheard[k]); }
      g.eavesdrop = { near: close, seen, radius: 10, meter: Math.min(1, heard / 12) };
      const pips = Math.round(Math.min(1, heard / 12) * 8);
      g.hud.objective(`<b>Walk</b> close enough to hear Gina, on foot, but keep away from her table: don't let her see you. &nbsp; <b>${'▮'.repeat(pips)}${'▯'.repeat(8 - pips)}</b>`);
      return seen || heard >= 12 || free > 90; // (90 s and he has heard enough: the bot is not left standing in the street)
    });
    g.hud.objective();
    g.hud.subtitle();
    if (!seen || tries >= 2) break;
    p.locked = true;
    await fade(g, 1, 0.6);
    await say(g, '', 'Gina looked up. Nico found he needed a newspaper very badly, and bought one, and went back up the street to read it.', 3.4);
    place(g, way(-16, -1.2), toward(way(-16, -1.2), gp));
    await fade(g, 0, 0.6);
    p.locked = false;
  }
  g.eavesdrop = null;
  g.blips.splice(g.blips.indexOf(blip), 1);
  p.locked = true;
  if (p.car) p.car.speed = 0;
  frame(g, gp, ap, { dist: 4.6 });
  await talk(g, [
    [CARMELA, 'Here is your card. "Anytime." I wrote on the back of it too. Turn it over.', gina],
    [AGENT, '..."Never." Mrs. Bellacosta, that is not how this works.', agent],
    [CARMELA, 'It is how it works in my house. Thank you for the coffee. I did not drink it.', gina],
  ]);
  g.cam.fixed = null;
  walkTo(g, gina, [way(-30, -2)], 1.4).catch(() => {});
  await g.wait(3);
  await fade(g, 1, 1);
  gina.walking = null;
  dismiss(g, gina, agent);
  // Home, that night. She knew he was there.
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [[CARMELA, 'You were across the street. Behind a newspaper. You have never bought a newspaper in your life, Nico.', cast.carmela]]);
    const a = await choose(g, 'Gina knew he was there', ['Calm: thank her for what she did (recommended)', 'Ask her why she went at all']);
    await talk(g, a === 0 ? [
      [TONY, 'Thank you. For the card. For all of it.', cast.tony],
      [CARMELA, 'I did not do it for you. I did it so nobody puts things in my mailbox. This is a house, not a post office.', cast.carmela],
    ] : [
      [TONY, 'Why go at all? You could have thrown it out.', cast.tony],
      [CARMELA, 'Because then it is in the trash, and he is still out there thinking I might call. I wanted him to hear it from me.', cast.carmela],
    ]);
    const b = await choose(g, 'Is there anything else in this house that listens?', ['Respect: tell her about the telephone at the Pelican (recommended)', 'Tell her it is nothing']);
    await talk(g, b === 0 ? [
      [TONY, 'There was a telephone at the Pelican. It listened. It is listening to Augie order cannoli now.', cast.tony],
      [CARMELA, 'Then check ours. Tonight. I am not saying goodnight to the F.B.I.', cast.carmela],
    ] : [
      [TONY, 'Nothing. Nobody. It is just a house.', cast.tony],
      [CARMELA, 'You looked at the telephone when you said that. Check it tonight, Nico.', cast.carmela],
    ]);
    await talk(g, [[CARMELA, 'And the lemon magnet stays. I like it there with nothing under it.', cast.carmela]]);
  }, { night: 1 });
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode fourteen complete', 5000);
}

// ========== Episode Fifteen: The Button ==========
// The books are open for one name. Enzo is sure it is his; Aldo Ferro puts up his sister's boy, who is already collecting
// on Nico's streets. Nico has to decide if the boy is ready, and win it for him. Every line is written for the game.

const MARCO = 'Marco Pellegrini';

// ---------- 1. Open Books ----------
// Sergio's news on the bench, and then the rounds: everybody Nico asks has already had a visit from the same nice shoes.

async function openBooks(g) {
  const { park, pawn, bodyshop, bar } = g.places, p = g.player, bench = park.bench, ways = [pawn, bodyshop, bar].map(s => kerbWay(s.kerb, s.door));
  // Who he asks at each stop, and what they tell him. A look of null is a passer-by; a line with no third entry is Nico's.
  const stops = [
    [null, 'Pawnbroker', [
      ['Pawnbroker', 'Your nephew came Tuesday. No, not your nephew. The other one, with the nice shoes. Marco. He said the rate went up.', 1],
      [TONY, 'Up from what? You pay me.'],
      ['Pawnbroker', 'That is what I told him. He said, "Not any more, grandpa." I am fifty-one.', 1],
    ]],
    ['pussy', PUSSY, [
      [PUSSY, 'Marco Pellegrini. Aldo Ferro\'s sister\'s boy. He came in, he looked at my lifts, he said he likes my lifts. He said it twice.', 1],
      [TONY, 'Did you pay him?'],
      [PUSSY, 'I gave him a tyre. A tyre is not paying. A tyre is manners.', 1],
    ]],
    [null, 'Barman', [
      ['Barman', 'The kid in the shoes? He sat right there and told everybody the book has his name in it already. Then he put his drinks on your tab.', 1],
      [TONY, 'My tab.'],
      ['Barman', 'He said you were practically family now.', 1],
    ]],
  ];

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Open Books', 'The park');
  await phone(g, JUNIOR, 'Come to the park. Bring the boy. I have news, and I want to see his face when he hears it.');
  g.hud.card();
  const junior = actor(g, 'junior', spot(bench, 0, 0.2), SOUTH, 'sit'), enzo = actor(g, 'christopher', spot(bench, -2.4, 1.2), EAST);
  await reach(g, park.kerb, 'Drive to the <b>park</b>.');
  await reach(g, spot(bench, 1.8, 1.6), 'Uncle Sergio is on the <b>bench</b>.', { r: 1.6, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, junior.group.position);
  shot(g, spot(bench, 0.6, 5), spot(bench, 0.4, 0.6), 1.6, 1.1);
  await talk(g, [
    [JUNIOR, 'The books are open. One name this year. One. Like a raffle, except nobody wins a ham.', junior],
    [CHRIS, 'One name. Uncle Serge, I already bought the suit. I did not find a rat, I bought Petey a sandwich like Nico said. That has to count.', enzo],
    [JUNIOR, 'Aldo Ferro has a name too. His sister\'s boy, Marco. And Marco is out on your streets, Nico, collecting, so everybody can see what a good earner he is.', junior],
    [TONY, 'On my streets.', p],
    [JUNIOR, 'Go and look. Then tell me whose name I put forward.', junior],
    [CHRIS, 'Mine. Obviously mine. Right, Nico?', enzo],
    [TONY, 'Go home, Enzo. Hang the suit up. I will do the looking.', p],
  ]);
  await cut(g, () => { dismiss(g, junior, enzo); g.cam.fixed = null; });
  p.locked = false;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  await rounds(g, ways.map(w => w(0)), "<b>Drive</b> round and ask who Marco has been collecting from: the <b>pawnbroker</b>, Mo's <b>body shop</b>, the <b>bar</b>.", async k => {
    const [look, , lines] = stops[k], at = ways[k](3, -2.4), who = look ? actor(g, look, at, toward(at, p.pos)) : extraAt(g, at, toward(at, p.pos));
    p.locked = true;
    if (p.car) p.car.speed = 0;
    frame(g, p.pos, at, { dist: 4.6 });
    await talk(g, lines.map(([name, text, them]) => [name, text, them ? who : null]));
    g.cam.fixed = null;
    dismiss(g, who);
    p.locked = false;
  }, { r: 6 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, TONY, 'Three stops, the same shoes every time. The kid is not collecting. He is campaigning.', 3.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. Somebody Else's Street ----------
// Marco at Bean Scene, telling the waitress he is going to be made. Nico puts him down in front of Enzo, with fists,
// because there is a sit-down coming, and he will not let the boy finish it.

async function somebodyElses(g) {
  const { cafe } = g.places, p = g.player, way = kerbWay(cafe.kerb, cafe.door);
  const mp = way(2, -3), f1 = way(3.6, -2), f2 = way(0.4, -2), ep = way(-6, -1.6), stand = way(-1.2, -1.6);

  await g.wait(1);
  g.setNight(0);
  g.hud.card("Somebody Else's Street", 'Bean Scene');
  await phone(g, CHRIS, 'Nico, he is at Bean Scene right now, at a table outside, telling the waitress he is going to be made. I am across the street. Can I...');
  await phone(g, TONY, 'You can wait. Do not move until I get there.');
  g.hud.card();
  const marco = actor(g, 'dealer', mp, toward(mp, stand)), pals = [actor(g, 'trucker', f1, toward(f1, stand)), actor(g, 'kolar', f2, toward(f2, stand))];
  const enzo = actor(g, 'christopher', ep, toward(ep, mp));
  await reach(g, way(-14), '<b>Drive</b> to <b>Bean Scene</b>. Marco is at a table outside.', { r: 7 });
  await reach(g, stand, 'Walk up to his <b>table</b>.', { r: 1.8, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, mp);
  frame(g, p.pos, mp, { dist: 4.8 });
  await talk(g, [
    [MARCO, 'Nico Bellacosta. My uncle says you are a reasonable man. Sit down, I will buy you a coffee. On your tab.', marco],
    [TONY, 'The pawnbroker. Mo. The bar. Those are mine, and they have been mine since you were in short trousers.', p],
    [MARCO, 'Things change. One name goes in the book this year. Everybody likes a man who brings money in.', marco],
    [CHRIS, 'Nico, let me...', enzo],
    [TONY, 'Stay there. Watch. No guns, nobody dies on a café terrace.', p],
  ]);
  g.cam.fixed = null;
  // His two friends stand up first. Fists only, and they stay down once they are down.
  const foes = pals.map(h => {
    const foe = g.makeEnemy(h, { health: 70, damage: 7, cash: 20 });
    foe.die = () => { foe.health = 1; foe.dead = true; foe.ai = null; h.after = null; h.set('down'); };
    return foe;
  });
  fistsOnly(g, true);
  g.noHeat = true;
  p.locked = false;
  g.hud.objective("Marco's friends stand up. <b>Deal with</b> them. Fists only.");
  await allDown(g, foes);
  g.hud.objective();
  // And Marco runs.
  await say(g, MARCO, 'Hey, hey, this is a new jacket!', 1.8);
  const runner = g.addNpc(marco, { health: 500, ai: 'flee', cash: 0, stays: true });
  runner.threat = p.pos.clone();
  const found = quarry(g, runner);
  g.hud.objective('<b>Chase down</b> Marco: he ran. Follow the <b>yellow arrow</b>.');
  await g.until(() => runner.health < 500);
  found();
  g.hud.objective();
  g.removeNpc(marco);
  fistsOnly(g, false);
  p.locked = true;
  approach(g, marco, 1.2);
  enzo.group.position.set(marco.group.position.x + 1.6, marco.group.position.y, marco.group.position.z + 1.2);
  enzo.group.rotation.y = toward(enzo.group.position, marco.group.position);
  frame(g, p.pos, marco.group.position, { dist: 4.2, height: 1.3, lift: 0.5 });
  await talk(g, [
    [MARCO, 'Okay! Okay. You made your point. Not the face, I have a sit-down coming.', marco],
    [TONY, 'So do I. Tell your uncle my streets are not a job interview.', p],
    [CHRIS, 'Give me one minute with him, Nico. One.', enzo],
    [TONY, 'No. You do not win the book by hitting a man who is already on the ground. You win it by being the one who did not have to.', p],
  ]);
  await cut(g, () => { dismiss(g, marco, enzo, ...pals); g.cam.fixed = null; });
  g.noHeat = false;
  g.pardon();
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Sponsor ----------
// He wants the boy to have it, and to never have it. What he decides here is whether Enzo comes along on the next job.

async function sponsor(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Sponsor', "Thursday, four o'clock");
  await say(g, '', 'He had a speech ready about his nephew. He gave it to the steering wheel twice on the way, and it got worse both times.');
  g.hud.card();
  await toMelfi(g, "Thursday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [TONY, 'My nephew wants something. A promotion, you could say. My uncle can put one name forward, and there is another kid, with nice shoes, who wants it too.'],
    [MELFI, 'And what do you want?'],
    [TONY, 'I want him to have it. I also want him to never have it. Both at once, in the same chest.'],
    [MELFI, 'Last week you told me he went looking for someone to hurt, because he thought it would earn him something.'],
    [TONY, 'He found the man who answers our phone. The man has a nurse. It was a whole thing.'],
    [MELFI, 'Then perhaps the question is not whether he wants it. It is whether he is ready, and who decides that.'],
  ]);
  const along = await choose(g, 'Enzo and the book', ['Take him along on the next job, and watch how he does (recommended)', 'Let him do it alone, and prove it to everybody']) === 0;
  (g.choices ??= {}).button = along ? 'along' : 'alone';
  await therapy(g, along ? [
    [TONY, 'I take him with me. He watches. He keeps his mouth shut. If he can do that, he can do anything.'],
    [MELFI, 'And if he cannot?'],
    [TONY, 'Then I find out before anybody else does.'],
  ] : [
    [TONY, 'I let him do it alone. A man has to show them he can stand up by himself.'],
    [MELFI, 'Is that what someone did for you?'],
    [TONY, '...Nobody ever let me do anything alone. Maybe that is why I want it for him.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. Night Shift ----------
// Marco's friends parked a stolen Haskell pickup in the Pelican's own car park, and Haskell pays Nico. With Enzo beside
// him, they follow it. If Enzo went alone, he was seen, and Nico has to stop the car that is chasing him.

async function nightShift(g) {
  const { bing, motel } = g.places, p = g.player, along = g.choices?.button !== 'alone', mway = kerbWay(motel.kerb, motel.office);
  const lot = spot(bing.park, 9, 6), stop = mway(10), mp = mway(4, -3), watch = mway(-26);
  let van;

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Night Shift', 'The Pink Pelican, midnight');
  await phone(g, SILVIO, 'Nico, there is a Haskell pickup in my car park. Forty cases of olive oil under a tarp, and Haskell\'s name on the door. Marco\'s friends are at my bar buying rounds.');
  g.hud.card();
  if (along) {
    van = propCar(g, lot, EAST, 0xf2f0ea, 'pickup');
    await phone(g, TONY, 'Enzo. Get your coat. Tonight you watch, and you keep your mouth shut.');
    await reach(g, bing.park, '<b>Drive</b> to the <b>Pink Pelican</b> and wait in the car park.', { r: 7 });
    p.locked = true;
    if (p.car) p.car.speed = 0;
    await say(g, '', 'Enzo got in beside him with two coffees. At closing two of Marco\'s friends came out and drove the pickup away like men who had paid for it.', 4);
    p.locked = false;
    const hush = banter(g, [
      [CHRIS, 'We could just take it off them at the lights. Two of them, two of us.'],
      [TONY, 'And then what? Then we know nothing. Hang back. Let them show us.'],
      [CHRIS, 'Hanging back. I am hanging back. This is me hanging back.'],
    ]);
    for (let tries = 0; ; tries++) {
      if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
      dispatch(g, van, van.pos, motel.kerb, 9);
      if (await tail(g, van, motel.kerb, '<b>Follow</b> the Haskell pickup, and don\'t lose it. Not too close.')) break;
      if (tries >= 1) { await say(g, CHRIS, 'I know where they went. Marco\'s cousin keeps a room at the motor lodge. I asked around. Quietly!', 3.4); break; }
      p.locked = true;
      await say(g, '', 'Gone. They went back to the Pelican for the friend who had been in the bathroom.', 3);
      await cut(g, () => { atWheel(g, bing.park); van.nav = null; van.pos.set(lot.x, 0, lot.z); van.heading = EAST; van.speed = 0; van.sync?.(); });
      p.locked = false;
    }
    hush();
  } else {
    const sedan = propCar(g, lot, EAST, GREY);
    await phone(g, CHRIS, 'Nico! I followed the pickup by myself, like you said I could. They saw me. There is a grey sedan on my bumper and they are not slowing down!');
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    await runDown(g, sedan, '<b>Stop the</b> grey sedan before it puts Enzo in the canal: ram it, or block its way.');
    p.locked = true;
    if (p.car) p.car.speed = 0;
    await say(g, '', 'Two of Marco\'s friends got out of the grey sedan and ran in two different directions, which was the smartest thing they did all night.', 3.6);
    await phone(g, CHRIS, 'Thank you. I am fine. I am totally fine. They took the pickup to the motor lodge. I saw the sign before they saw me. Mostly before.');
    await cut(g, () => { g.removeCar(sedan); g.pardon(); });
    p.locked = false;
  }
  // The motor lodge, from up the street: the pickup at the kerb, and Marco beside it, admiring it.
  if (!van) van = propCar(g, stop, motel.kerb.h, 0xf2f0ea, 'pickup');
  const marco = actor(g, 'dealer', mp, toward(mp, stop));
  if (along) {
    p.locked = true;
    await cut(g, () => { van.nav = null; van.pos.set(stop.x, 0, stop.z); van.heading = motel.kerb.h; van.speed = 0; van.sync?.(); atWheel(g, watch); g.cam.fixed = null; });
    p.locked = false;
  } else await reach(g, watch, '<b>Drive</b> to the <b>motor lodge</b>. Park up the street.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'Marco came out of room four to look at the pickup the way other men look at a new car. He walked round it twice.', 3.4);
  p.locked = false;
  // (No g.eavesdrop here: this one is "stay where you are", like the pier in Party Line.)
  const blip = { x: mp.x, z: mp.z, color: '#ff3b4a', r: 14 };
  g.blips.push(blip);
  for (let tries = 0; ; tries++) {
    let t = 0, last = g.time, seen = false;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last), d = Math.hypot(p.pos.x - mp.x, p.pos.z - mp.z);
      last = g.time;
      if (!p.locked && !g.paused) t += dt;
      seen = d < 14;
      g.hud.objective(`Stake-out. <b>Sit tight</b> up the street and keep away from Marco: don't let him see you. <b>0:${String(Math.max(0, Math.ceil(20 - t))).padStart(2, '0')}</b>`);
      return seen || t >= 20;
    });
    g.hud.objective();
    if (!seen || tries >= 2) break;
    p.locked = true;
    await fade(g, 1, 0.6);
    await say(g, '', 'Marco looked up the street. Nico turned the radio on and became a man waiting for his wife.', 3);
    atWheel(g, watch);
    await fade(g, 0, 0.6);
    p.locked = false;
  }
  g.blips.splice(g.blips.indexOf(blip), 1);
  p.locked = true;
  marco.play?.('interact', 'idle');
  await photograph(g, marco, 'Marco with the Haskell pickup', spot(p.pos, 0, 0));
  g.cam.fixed = null;
  await say(g, TONY, along ? 'Good. You hung back. Tomorrow night we take it back, when his lookout is half asleep.' : 'Tomorrow night I take it back. And this time the boy stays home.', 3.4);
  await cut(g, () => { dismiss(g, marco); g.removeCar(van); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. Load Out ----------
// Three in the morning. The pickup goes back to Haskell from under the lookout's nose, whole: that is the point of it.

async function loadOut(g) {
  const { motel, comley } = g.places, p = g.player, along = g.choices?.button !== 'alone', mway = kerbWay(motel.kerb, motel.office);
  const stop = mway(10), door = mway(10, -3.6), park = mway(32), lp = mway(-7, -3), turn = mway(-1, -3);

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Load Out', 'The motor lodge, three in the morning');
  await say(g, '', along ? 'Enzo had worked out where the lookout liked to stand, and how often he looked at his watch. It was a start.' : 'Enzo was at home with his suit, sulking. Nico had the address and the patience, which was most of it.');
  g.hud.card();
  const van = propCar(g, stop, motel.kerb.h, 0xf2f0ea, 'pickup'), look = actor(g, 'trucker', lp, toward(lp, turn));
  await reach(g, park, '<b>Drive</b> to the <b>motor lodge</b>. Park up the street from the pickup.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  await say(g, '', 'One lookout, walking up and down in front of the office with a coffee, the way a man walks when he is paid by the hour.', 3.4);
  // He walks the pavement in front of the office. The cab door is on his side of the pickup, past the end of his walk
  // (11 m past it: the pilot will not step within 9.5 m of a watcher, so a shorter gap only ever ended in the coffee fallback).
  const walk = beat(g, look, [lp, turn], { r: 5, speed: 1.3 });
  const from = { x: p.pos.x, z: p.pos.z };
  let out = false; // the last try: the lookout goes in for more coffee, and the pavement is empty
  const coffee = () => { out = true; walk.on = false; look.group.visible = false; };
  for (let tries = 0; !out; tries++) {
    walk.seen = false;
    p.locked = false;
    const m = g.addMarker(door.x, door.z, 1.5);
    g.hud.objective('Get to the <b>pickup</b> on foot without being seen. Keep away from the <b>lookout</b>: he is red on the radar.');
    let best = Infinity, still = 0, last = g.time;
    await g.until(() => {
      const d = Math.hypot(p.pos.x - door.x, p.pos.z - door.z), dt = Math.min(0.1, g.time - last);
      last = g.time;
      if (d < best - 1) { best = d; still = 0; } else if (!p.locked && !g.paused) still += dt;
      return still > 90 || walk.seen || (near(p.pos, door, 1.9) && !p.car);
    });
    g.removeMarker(m);
    g.hud.objective();
    if (!walk.seen && still <= 90) break;
    if (!walk.seen) { await cut(g, coffee); break; } // ninety seconds getting no nearer: the step stops being the thing in his way
    p.locked = true;
    await say(g, 'Lookout', 'Hey. Hey! Who is that? We are full!', 2.2);
    await fade(g, 1, 0.8);
    await say(g, '', 'Nico asked him the way to the highway, walked back up the street the long way round, and waited.', 3.4);
    place(g, from, toward(from, stop));
    walk.reset();
    if (tries >= 1) coffee();
    await fade(g, 0, 0.8);
  }
  if (out) {
    p.locked = false;
    await reach(g, door, 'The lookout went in for more coffee. Get to the <b>pickup</b> now.', { r: 1.5, how: 'foot' });
  }
  walk.on = false;
  p.locked = true;
  await cut(g, () => { van.driverless = false; g.enterCar(van); });
  await say(g, '', along ? 'The keys were under the sun visor. Enzo had bet him five dollars they would be, and Enzo was right.' : 'The keys were under the sun visor. They always are.', 3.2);
  look.group.visible = true;
  p.locked = false;
  await say(g, 'Lookout', 'Marco! MARCO! The oil!', 1.8);
  await shake(g, '<b>Lose the</b> grey sedan before you take the pickup anywhere near Haskell.', { color: GREY });
  const at = { x: van.pos.x, z: van.pos.z, h: van.heading };
  const load = careful(g, 'The oil', 'A case went over the tailgate on a corner, and the street smelled like a salad for a block. He stacked it again and started over.', () => { if (p.car) g.leaveCar(); van.pos.set(at.x, 0, at.z); van.heading = at.h; van.speed = 0; g.enterCar(van); });
  await load.to(comley.gate, '<b>Drive</b> the pickup back to <b>Haskell Trucking</b>. Gently.', van);
  load.stop();
  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'He left it at the dock with the keys under the sun visor, and forty cases of olive oil without a crack in one of them.');
  await say(g, '', 'In the morning old Haskell sent a case of it to the house, which Gina said was the first useful thing anybody had ever sent there.', 3.6);
  dismiss(g, look);
  g.removeCar(van);
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, '$2,000', 2000);
}

// ---------- 6. The Button ----------
// The sit-down, with the telephone under a tea towel. Whoever walks in second is the one asking. Then Gina.

async function theButton(g) {
  const { bing } = g.places, p = g.player, along = g.choices?.button !== 'alone';

  await g.wait(1);
  g.setNight(1);
  g.hud.card('The Button', 'Friday night');
  await phone(g, JUNIOR, 'Aldo wants a sit-down about his sister\'s boy and the oil. Tonight, the Pelican. Be there first. The man who walks in second is the man who is asking.');
  g.hud.card();
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  const first = await against(g, bing.park, '<b>Drive</b> to the <b>Pink Pelican</b> before Aldo Ferro does.', 90, { r: 7 });
  if (!first) {
    await say(g, '', 'Aldo\'s car was already outside, which he would mention. Twice.', 3);
    await reach(g, bing.park, 'Drive to the <b>Pink Pelican</b>.', { how: 'car', r: 7 });
  }
  await bingRoom(g, 'tableCam', room => {
    const sit = (look, n) => actor(g, look, room.seats[n], room.seats[n].h, 'sit');
    return { tony: sit('tony', 5), junior: sit('junior', 0), aldo: sit('johnnysack', 1), marco: sit('dealer', 2), chris: sit('christopher', 4) };
  }, async cast => {
    await say(g, '', 'Frankie had moved the telephone to the far end of the bar and put a tea towel over it, like a birdcage.', 3.6);
    await talk(g, [
      [JOHNNY, first ? 'Nico. You were here first. Good. Then you can tell me why my nephew\'s oil is back at Haskell.' : 'Nico. I was beginning to think you were not coming. Why is my nephew\'s oil back at Haskell?', cast.aldo],
      [TONY, 'Because it was never his oil. Haskell has paid me since before he could drive.', cast.tony],
      [MARCO, 'I found that pickup. Nobody can prove where.', cast.marco],
    ]);
    const a = await choose(g, 'How does Nico answer?', ['Respect: let Aldo finish, then show him the photograph (recommended)', 'Put the photograph on the table now']);
    await talk(g, a === 0 ? [
      [TONY, 'Go on, Aldo. Say the rest.', cast.tony],
      [JOHNNY, '...The rest is that he is young, and he wants to be seen. Like yours.', cast.aldo],
      [TONY, 'Then here he is, being seen. Outside the motor lodge, with Haskell\'s name on the door behind him.', cast.tony],
      [JOHNNY, 'You let me finish first. That I will remember.', cast.aldo],
    ] : [
      [TONY, 'Here. Your nephew, the pickup, Haskell\'s name on the door. Taken from up the street, with a long lens.', cast.tony],
      [JOHNNY, 'You put a picture of my sister\'s boy on the table before I finished my sentence. That I will remember.', cast.aldo],
    ]);
    const b = await choose(g, 'The deal', ["Deal: Marco keeps off your streets, and the name is Enzo's (recommended)", "Ask for Marco's bar tab back as well"]);
    await talk(g, b === 0 ? [
      [TONY, 'Marco stays off my streets. The pawnbroker, Mo, the bar. And this year the name is mine to give.', cast.tony],
      [JOHNNY, 'Fine. Next year, Marco. If he learns to hang back.', cast.aldo],
    ] : [
      [TONY, 'And the tab. Every drink he put on it, back in an envelope.', cast.tony],
      [JOHNNY, 'The name, yes. The tab, Nico, is beneath both of us. But fine. Marco, pay the man.', cast.aldo],
      [MARCO, 'Eleven dollars. You did all this for eleven dollars.', cast.marco],
    ]);
    await talk(g, [
      [JUNIOR, 'Then the name I put forward this year is Enzo Ricci. Sit up straight, it is your name.', cast.junior],
      ...(along ? [
        [CHRIS, 'Thank you, Uncle Serge. Nico. I will not let you down.', cast.chris],
      ] : [
        [CHRIS, 'I knew it! I said so! I said it at the park!', cast.chris],
        [TONY, 'Sit down, Enzo.', cast.tony],
      ]),
    ]);
  });
  // Home, late. Enzo has been round already.
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'Enzo was here. He would not sit down. He kept saying "it is done, it is done", like a boy who won a goldfish.', cast.carmela],
      [CARMELA, 'Is that what you wanted for him, Nico? To be you?', cast.carmela],
    ]);
    const c = await choose(g, 'Gina is waiting for an answer', ['Calm: tell her he earned it, and you will keep him close (recommended)', 'Tell her you nearly said no']);
    await talk(g, c === 0 ? [
      [TONY, 'He earned it. He hung back when I told him to. I will keep him close.', cast.tony],
      [CARMELA, 'Close. Closer than you keep the rest of it, I hope.', cast.carmela],
    ] : [
      [TONY, 'I nearly said no. Twice. Once to a doctor and once to a steering wheel.', cast.tony],
      [CARMELA, 'Next time, say it to him. He might listen to you. Nobody else in this family does.', cast.carmela],
    ]);
    await talk(g, [[CARMELA, 'And the olive oil is very good. Tell Haskell thank you. Not you. Haskell.', cast.carmela]]);
  }, { night: 1 });
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode fifteen complete', 5000);
}

// ========== Episode Sixteen: The Brown Sedan ==========
// Two days before Enzo's button, Marco has photographs of the boy getting out of a fed's car. Is he talking? Nico finds
// out the fed has been squeezing him over the Haskell oil, and that the boy has said no every Thursday. Every line is written for the game.

const HASKELL = 'Mr. Haskell';

// ---------- 1. Copies ----------
// Aldo rings first, as a courtesy. The pictures are the danger, and the man who printed them is selling a lens.

async function copies(g) {
  const { pawn } = g.places, p = g.player, way = kerbWay(pawn.kerb, pawn.door), rp = way(2, -3), stand = way(-1.2, -1.6);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Copies', 'Friday morning');
  await phone(g, JOHNNY, 'Nico. A courtesy. My nephew has photographs of your nephew getting out of a brown sedan at the pier. A government sedan. I tell you first, because Sunday is Sunday.');
  await phone(g, TONY, 'Who took them?');
  await phone(g, JOHNNY, 'A wedding man. Vance. He is at the pawnbroker\'s this morning, selling a lens. Marco paid him with my money, so you could say I am buying them back.');
  g.hud.card();
  const rudy = actor(g, 'rocco', rp, toward(rp, stand));
  await reach(g, way(-14), '<b>Drive</b> to the <b>pawnbroker\'s</b>. Rudy Vance is selling a lens.', { r: 7 });
  await reach(g, stand, 'Walk up to <b>Rudy</b> at the door.', { r: 1.8, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, rp);
  frame(g, p.pos, rp, { dist: 4.6 });
  await talk(g, [
    [RUDY, 'Mr. Bellacosta. You look well. I am just leaving. I have a christening.', rudy],
    [TONY, 'On a Friday?', p],
    [RUDY, 'It is a very impatient baby.', rudy],
  ]);
  g.cam.fixed = null;
  fistsOnly(g, true);
  g.noHeat = true;
  const runner = g.addNpc(rudy, { health: 500, ai: 'flee', cash: 0, stays: true });
  runner.threat = p.pos.clone();
  const found = quarry(g, runner);
  p.locked = false;
  g.hud.objective('<b>Chase down</b> Rudy: he ran with the negatives. Follow the <b>yellow arrow</b>.');
  await g.until(() => runner.health < 500);
  found();
  g.hud.objective();
  g.removeNpc(rudy);
  fistsOnly(g, false);
  p.locked = true;
  approach(g, rudy, 1.2);
  frame(g, p.pos, rudy.group.position, { dist: 4.2, height: 1.3, lift: 0.5 });
  await talk(g, [
    [RUDY, 'Okay! Here. Negatives, prints, all of it. Fifty dollars, Mr. Bellacosta. The boy in the shoes paid me fifty dollars to follow your nephew for a week.', rudy],
    [TONY, 'Where were they taken?', p],
    [RUDY, 'The pier. Thursday night, both Thursdays. Your nephew gets out of a brown sedan, and he looks like a man who has been to the dentist.', rudy],
    [TONY, 'Any more copies?', p],
    [RUDY, 'One. The boy in the shoes has it. I am sorry. I do weddings. I should only do weddings.', rudy],
  ]);
  await handover(g, rudy, { hex: 0xd9c7a0 });
  g.cam.fixed = null;
  await say(g, TONY, 'Thursdays. Thursdays I am at the doctor\'s. Everybody in this family has an appointment.', 3.4);
  await cut(g, () => { dismiss(g, rudy); g.cam.fixed = null; });
  g.noHeat = false;
  g.pardon();
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. Thursday Nights ----------
// He cannot ask the boy without telling him he is suspected, two days before his button. So he listens, from along the pier.

async function thursdayNights(g) {
  const { pier } = g.places, p = g.player;
  const ep = between(pier.start, pier.end, 0.6), ap = spot(ep, 1.4, 0);
  const overheard = [
    [AGENT, 'Same answer as last week, Enzo? A stolen pickup, forty cases, a motor lodge. That is a felony with your name on it.'],
    [CHRIS, 'I do not know anything about olive oil. I do not even like olive oil.'],
    [AGENT, 'Sunday they make you. Monday you could be talking to me instead of to a judge. Think about it.'],
    [CHRIS, 'I think about it every Thursday. Then I come here and I say no again. No. See? Same as last week.'],
  ];

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Thursday Nights', 'The pier, after dark');
  await say(g, '', 'He left Dr. Vos at five, ate a sandwich in the car, and drove to the sea, which he had never once done for pleasure.');
  g.hud.card();
  const enzo = actor(g, 'christopher', ep, toward(ep, ap)), agent = actor(g, 'agent', ap, toward(ap, ep));
  await reach(g, pier.start, '<b>Drive</b> to the <b>pier</b>. Park at the foot of it.', { r: 7 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  await say(g, '', 'Halfway along the pier: Enzo, with his hands in his pockets, and Agent Pembrook in his raincoat, looking at the sea as if it owed him a statement.', 4);
  p.locked = false;
  // Close enough to hear, not so close the boy turns round. Enzo is red on the radar; his radius is how near is too near.
  const blip = { x: ep.x, z: ep.z, color: '#ff3b4a', r: 4 };
  g.blips.push(blip);
  for (let tries = 0; ; tries++) {
    let heard = 0, free = 0, last = g.time, seen = false, line = -1;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last), d = Math.hypot(p.pos.x - ep.x, p.pos.z - ep.z), close = !p.car && d < 12; // (12 m: the pilot keeps 9.5 m from a watcher)
      last = g.time;
      if (!p.locked && !g.paused) { free += dt; if (close) heard += dt; }
      seen = !p.car && d < 4;
      const k = Math.floor(heard / 4);
      if (close && k !== line && overheard[k]) { line = k; g.hud.subtitle(...overheard[k]); }
      g.eavesdrop = { near: close, seen, radius: 12, meter: Math.min(1, heard / 16) };
      const pips = Math.round(Math.min(1, heard / 16) * 8);
      g.hud.objective(`<b>Walk</b> along the pier close enough to hear them, on foot, but keep away from Enzo: don't let him see you. &nbsp; <b>${'▮'.repeat(pips)}${'▯'.repeat(8 - pips)}</b>`);
      return seen || heard >= 16 || free > 90; // (90 s and he has heard enough: the bot is not left standing on the pier)
    });
    g.hud.objective();
    g.hud.subtitle();
    if (!seen || tries >= 2) break;
    p.locked = true;
    await fade(g, 1, 0.6);
    await say(g, '', 'Enzo started to turn round. Nico became a man looking for his reading glasses, and walked back to the sand to look for them.', 3.4);
    place(g, pier.start, toward(pier.start, pier.end));
    await fade(g, 0, 0.6);
    p.locked = false;
  }
  g.eavesdrop = null;
  g.blips.splice(g.blips.indexOf(blip), 1);
  p.locked = true;
  frame(g, ep, ap, { dist: 4.6 });
  await talk(g, [
    [AGENT, 'Next Thursday, then. Same time. Bring a coat, it gets cold out here.', agent],
    [CHRIS, 'Next Thursday I am made. Next Thursday you can bring your own coat.', enzo],
  ]);
  g.cam.fixed = null;
  walkTo(g, agent, [pier.start], 1.4).catch(() => {});
  await g.wait(2.5);
  await fade(g, 1, 1);
  agent.walking = null;
  dismiss(g, agent, enzo);
  await say(g, TONY, 'He said no. Twice, at least. So why did he not tell me?', 3);
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Benefit of the Doubt ----------
// He heard the boy say no. He still does not know what he is not being told. Asking, or testing, is decided here.

async function benefitOfDoubt(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Benefit of the Doubt', 'Saturday, an extra hour');
  await say(g, '', 'He rang her on a Saturday, which he had never done. She said she had an hour, which she had never said.');
  g.hud.card();
  await toMelfi(g, "Saturday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [TONY, 'My nephew has a Thursday appointment too. Not with a doctor. With a man in a raincoat who wants him to talk.'],
    [MELFI, 'Does he talk?'],
    [TONY, 'He says no. I heard him say no. From along a pier, behind a bait stall.'],
    [MELFI, 'You listened from along a pier. Last week you read your wife from across a street, behind a newspaper.'],
    [TONY, 'It is a good way to hear the truth.'],
    [MELFI, 'It is a good way to hear it without anybody seeing your face while you do. What would happen if you simply asked him?'],
  ]);
  const ask = await choose(g, 'Enzo and the brown sedan', ['Ask him straight, man to man, tonight (recommended)', 'Test him first: give him an envelope, and see where he takes it']) === 0;
  (g.choices ??= {}).ride = ask ? 'ask' : 'test';
  await therapy(g, ask ? [
    [TONY, 'I ask him. Tonight. At the table, with nobody else there.'],
    [MELFI, 'And if he lies to you?'],
    [TONY, 'Then at least I gave him the chance not to.'],
  ] : [
    [TONY, 'I test him. An envelope, a place to take it, and me three cars behind.'],
    [MELFI, 'And if he passes, will he ever know he was tested?'],
    [TONY, '...He will know. He always knows. He is my sister\'s boy.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. Straight Answer ----------
// Asked, the boy tells it at the crew's table. Tested, he drives the envelope straight to Sergio, and then he tells it anyway.

async function straightAnswer(g) {
  const { bing, diner } = g.places, p = g.player, ask = g.choices?.ride !== 'test', dway = kerbWay(diner.kerb, diner.door);
  const story = [
    [CHRIS, 'After the oil. He pulled me over on the bridge, nice as anything, and showed me a picture of the pickup at the motor lodge. With me in it, in the window.'],
    [CHRIS, 'He said felony. He said every Thursday until I talk, or the picture goes to a judge.'],
    [TONY, 'And you did not tell me.'],
    [CHRIS, 'If I tell you, you tell Uncle Serge, and there is no Sunday. A made man does not get pulled over on bridges.'],
  ];

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Straight Answer', 'Saturday night');
  await phone(g, TONY, ask ? 'Enzo. The Pelican, the crew\'s table, tonight. Just you and me.' : 'Enzo. I have an errand. Meet me in the Pelican car park.');
  g.hud.card();
  await reach(g, bing.park, '<b>Drive</b> to the <b>Pink Pelican</b>.', { r: 7 });
  if (ask) {
    await bingRoom(g, 'tableCam', room => ({
      tony: actor(g, 'tony', room.seats[5], room.seats[5].h, 'sit'),
      chris: actor(g, 'christopher', room.seats[4], room.seats[4].h, 'sit'),
    }), async cast => {
      await talk(g, [
        [CHRIS, 'Just you and me. Is this a good just you and me, or the other kind?', cast.chris],
      ]);
      const a = await choose(g, 'How does Nico begin?', ['Calm: ask him about Thursdays, and let him tell it (recommended)', 'Tell him you were on the pier']);
      await talk(g, a === 0 ? [
        [TONY, 'Tell me about Thursdays, Enzo. All of it. I will not say a word until you are done.', cast.tony],
        [CHRIS, '...You know. Of course you know. Okay.', cast.chris],
      ] : [
        [TONY, 'I was on the pier on Thursday. Behind the bait stall. I heard you.', cast.tony],
        [CHRIS, 'You were behind the bait stall? The whole time? I could smell something.', cast.chris],
      ]);
      await talk(g, story.map(([who, text]) => [who, text, who === TONY ? cast.tony : cast.chris]));
      await talk(g, [
        [TONY, 'You said no. Every week. That is the only part Sergio needs to hear, and he will not hear it from me.', cast.tony],
        [TONY, 'The pickup is his hook. A pickup is only stolen if somebody says it was stolen.', cast.tony],
      ]);
    });
  } else {
    // The envelope says "for Sergio". It has a menu from Il Gabbiano in it, folded twice.
    const lot = spot(bing.park, 9, 6), coupe = propCar(g, lot, EAST, RED, 'coupe');
    p.locked = true;
    if (p.car) p.car.speed = 0;
    await say(g, '', 'He gave Enzo an envelope for Sergio, at the luncheonette, nobody else. Inside it was a menu from Il Gabbiano, folded twice.', 3.8);
    await say(g, CHRIS, 'Straight there. Nobody else. Got it.', 2.2);
    p.locked = false;
    for (let tries = 0; ; tries++) {
      if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
      dispatch(g, coupe, coupe.pos, diner.kerb, 9);
      if (await tail(g, coupe, diner.kerb, '<b>Follow</b> Enzo\'s red coupe, and don\'t lose it. Not too close: he knows your car.')) break;
      if (tries >= 1) { await say(g, TONY, 'Lost him. It does not matter. There is only one luncheonette.', 3); break; }
      p.locked = true;
      await say(g, '', 'Gone. Nico went back to the Pelican, and so did Enzo: he had left the envelope on the roof of the car.', 3);
      await cut(g, () => { atWheel(g, bing.park); coupe.nav = null; coupe.pos.set(lot.x, 0, lot.z); coupe.heading = EAST; coupe.speed = 0; coupe.sync?.(); });
      p.locked = false;
    }
    p.locked = true;
    const ep = dway(2, -2.4), enzo = actor(g, 'christopher', ep, toward(ep, dway(-6)));
    await cut(g, () => {
      coupe.nav = null; coupe.pos.set(diner.kerb.x, 0, diner.kerb.z); coupe.heading = diner.kerb.h; coupe.speed = 0; coupe.sync?.();
      atWheel(g, dway(-8));
      if (p.car) g.leaveCar();
      place(g, dway(-1.6, -2.4), toward(dway(-1.6, -2.4), ep));
    });
    frame(g, p.pos, ep, { dist: 4.6 });
    await talk(g, [
      [CHRIS, 'He was not there. The man said Uncle Serge went home at six. So I waited. Then I saw your car, three behind me, all the way from the Pelican.', enzo],
      [CHRIS, 'It was a test. The envelope is a menu. You tested me.', enzo],
      [TONY, 'I tested you. You passed. Now tell me about Thursdays.', p],
    ]);
    await talk(g, story.map(([who, text]) => [who, text, who === TONY ? p : enzo]));
    await talk(g, [
      [TONY, 'The pickup is his hook. A pickup is only stolen if somebody says it was stolen.', p],
      [CHRIS, 'Next time you want to know something, Nico, just ask me. I would have told you. Probably.', enzo],
    ]);
    g.cam.fixed = null;
    await cut(g, () => { dismiss(g, enzo); g.removeCar(coupe); g.cam.fixed = null; });
  }
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. On Loan ----------
// The fed wants his answer at noon. If the man who owns the pickup says he lent it, nobody stole anything.

async function onLoan(g) {
  const { comley, cafe } = g.places, p = g.player, asked = g.choices?.ride !== 'test', way = kerbWay(cafe.kerb, cafe.door);
  const hp = spot(comley.gate, 3, -5), ap = way(2, -3), ep = way(3.4, -3), seat = way(0.6, -2.4), stand = way(-1.2, -1.8);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('On Loan', 'Sunday morning');
  await phone(g, CHRIS, 'Nico. He rang. Bean Scene, twelve o\'clock, he wants an answer before tonight. I am going, right? I am going and I am saying no?');
  await phone(g, TONY, 'You are going, and you are saying nothing. Somebody else is going to do the talking.');
  g.hud.card();
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  if (!await against(g, comley.gate, '<b>Drive</b> to <b>Haskell Trucking</b> before noon.', 90, { r: 8 })) {
    await say(g, '', 'The fed had said noon. Feds say noon and mean a quarter past. Nico was counting on it.', 3);
    await reach(g, comley.gate, '<b>Drive</b> to <b>Haskell Trucking</b>.', { how: 'car', r: 8 });
  }
  const look = randomPedLook(), old = extraAt(g, hp, toward(hp, p.pos), 'idle', look);
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  frame(g, p.pos, hp, { dist: 4.6 });
  await talk(g, [
    [HASKELL, 'Nico. The oil was lovely. My wife put it on everything, even the cat.', old],
    [TONY, 'A man from the government says somebody stole that pickup. He is about to ruin my nephew\'s week with it.', p],
    [HASKELL, 'Stole it? I lent it. To your nephew. For a wedding. I remember it very clearly, from about one minute ago.', old],
    [TONY, 'Would you say that to him? At noon, at Bean Scene?', p],
    [HASKELL, 'I will say it to anybody. Drive gently, though. My back is sixty-eight years old, and the rest of me is older.', old],
  ]);
  g.cam.fixed = null;
  const f = follower(g, old);
  p.locked = false;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>. Mr. Haskell will follow.'); await g.until(() => p.car); }
  const ride = careful(g, "Mr. Haskell's back", 'Mr. Haskell said "ow" in a way that meant the whole trip. Nico drove him back to the yard, let him lie down on the loading dock for a minute, and started again.', () => atWheel(g, comley.gate));
  await ride.to(way(-12), '<b>Drive</b> Mr. Haskell to <b>Bean Scene</b>. Gently.');
  ride.stop();
  // At the table outside: the fed, Enzo across from him, and an old man who owns trucks.
  p.locked = true;
  if (p.car) p.car.speed = 0;
  const agent = actor(g, 'agent', ap, toward(ap, ep)), enzo = actor(g, 'christopher', ep, toward(ep, ap));
  await cut(g, () => {
    f.on = false;
    if (p.car) g.leaveCar();
    place(g, stand, toward(stand, ap));
    old.group.visible = true; old.group.position.set(seat.x, groundAt(seat.x, seat.z), seat.z); old.group.rotation.y = toward(seat, ap); old.set('idle');
  });
  frame(g, seat, ap, { dist: 4.8 });
  await talk(g, [
    [AGENT, 'Mr. Bellacosta. This is a private conversation between me and your nephew.', agent],
    [TONY, 'It was. Now it is a conversation about a pickup. This is the man who owns it.', p],
    [HASKELL, 'I lent that pickup to this young man. For a wedding. A big wedding, forty cases of oil. Italians.', old],
    [AGENT, 'You reported it stolen, Mr. Haskell.', agent],
    [HASKELL, 'I report a lot of things. Last year I reported my own car stolen, and it was in the garage. I am sixty-eight.', old],
    [AGENT, '...So there is no theft.', agent],
    [HASKELL, 'There is a wedding. I hope they were very happy.', old],
    ...(asked ? [
      [CHRIS, 'Thank you for the coffee, Agent Pembrook. Same answer as every week.', enzo],
    ] : [
      [CHRIS, 'I would like to say no again, if that is all right. I have been practising.', enzo],
    ]),
    [AGENT, 'Enjoy your Sunday, Enzo. I will be around.', agent],
  ]);
  g.cam.fixed = null;
  walkTo(g, agent, [way(-30, -2)], 1.4).catch(() => {});
  await g.wait(2.5);
  await fade(g, 1, 1);
  agent.walking = null;
  dismiss(g, agent, enzo, old);
  await say(g, '', 'Nico bought Mr. Haskell a cannoli, and drove him home at twelve miles an hour, and the old man slept the whole way.', 3.6);
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. Sunday Best ----------
// The fed said he would be around. He is, at the end of the drive. Then the back room, and then Gina.

async function sundayBest(g) {
  const { bing } = g.places, p = g.player, asked = g.choices?.ride !== 'test';

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Sunday Best', 'Sunday night');
  await phone(g, JUNIOR, 'The back room. Ten o\'clock. Come alone, come on time, and do not bring anybody from the government.');
  g.hud.card();
  await say(g, '', 'A brown sedan was parked across the end of the drive with its lights off, the way a cat sits outside a mouse hole.', 3.6);
  await shake(g, '<b>Lose the</b> brown sedan before you go anywhere near the Pelican.', { color: BROWN });
  await reach(g, bing.park, '<b>Drive</b> to the <b>Pink Pelican</b>.', { how: 'car', r: 7 });
  await bingRoom(g, 'tableCam', room => {
    const sit = (look, n) => actor(g, look, room.seats[n], room.seats[n].h, 'sit');
    return { tony: sit('tony', 5), junior: sit('junior', 0), sil: sit('silvio', 1), augie: sit('paulie', 2), chris: sit('christopher', 4) };
  }, async cast => {
    await say(g, '', 'Frankie had locked the front door, unplugged the telephone, and put the jukebox on, quietly, in case the walls were still interested.', 3.8);
    await talk(g, [
      [JUNIOR, 'I am not making a speech. Nico makes speeches. I make lists, and your name is on mine, Enzo Ricci.', cast.junior],
      [JUNIOR, 'I also hear a man from the government took you to the seaside on Thursdays.', cast.junior],
      [CHRIS, 'He did, Uncle Serge. And every Thursday I said no.', cast.chris],
      [PAULIE, 'Every Thursday? In a raincoat, on the pier? I would have said yes just to go home.', cast.augie],
      [JUNIOR, 'Then today you get the thing you said no for. Hold out your hand. This part stays in this room.', cast.junior],
    ]);
    await say(g, '', 'What was said after that stayed in the room, as it was meant to. It took four minutes. Enzo did not blink once.', 3.8);
    const a = await choose(g, 'Sergio looks at Nico', ['Respect: tell him he earned it by saying no (recommended)', 'Tell him it is not too late to walk out of that door']);
    await talk(g, a === 0 ? [
      [TONY, 'He earned it on a pier, in the cold, by saying one word every Thursday. I could not have done it at his age.', cast.tony],
      [JUNIOR, 'You could not have done it at any age. You would have hit the man.', cast.junior],
    ] : [
      [TONY, 'Enzo. That door is still there. Nobody in this room would think less of you.', cast.tony],
      [CHRIS, 'I would, Nico. Sit down, Uncle. Please.', cast.chris],
    ]);
    await talk(g, [
      [SILVIO, 'Drinks are on the house. Not on the tab. There is no tab any more. Marco closed it.', cast.sil],
      [CHRIS, asked ? 'Thank you, Nico. For asking me. Nobody ever asks me anything.' : 'Thank you, Nico. Next time, just ask me.', cast.chris],
    ]);
  });
  // Home, late. She waited up.
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'So it is done. He is one of you now.', cast.carmela],
      [CARMELA, 'A man from the government sat at the end of our drive this morning. Is he going to sit there every Sunday now?', cast.carmela],
    ]);
    const c = await choose(g, 'Gina is waiting for an answer', ['Calm: tell her the boy said no to him, every week (recommended)', 'Tell her the man will get bored']);
    await talk(g, c === 0 ? [
      [TONY, 'The boy said no to him. Every Thursday. In the cold. He never even told me.', cast.tony],
      [CARMELA, 'He said no to a policeman, and you gave him a prize for it. How many more times will he have to say it, Nico?', cast.carmela],
    ] : [
      [TONY, 'They get bored. They always get bored. Then they get a new car and a new nephew.', cast.tony],
      [CARMELA, 'Benny asked me why the man waved at him. I said he was lost. I am getting very good at saying people are lost.', cast.carmela],
    ]);
    await talk(g, [[CARMELA, 'Go to bed. And tell Enzo his mother wants a photograph of him in the suit. A nice one. Not from a pier.', cast.carmela]]);
  }, { night: 1 });
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode sixteen complete', 5000);
}

// ========== Episode Seventeen: A Nice One ==========
// Rudy said Marco kept one print of the pier photograph. A week after the button, copies of it are turning up all over
// Nico's crew. He collects them, takes the original, and wins the table. Then Gina gets the picture she asked for.
// Every line is written for the game.

const WES = 'Wes Corrigan', WHITE = 0xf2f0ea;

// ---------- 1. Envelopes ----------
// One print is a secret. Six prints in six envelopes is a campaign. They come back before anybody opens one.

async function envelopes(g) {
  const { satriale, diner, bodyshop } = g.places, p = g.player, ways = [satriale, diner, bodyshop].map(s => kerbWay(s.kerb, s.door));
  // Who hands him an envelope at each stop. A look of null is a passer-by.
  const stops = [
    ['paulie', PAULIE, [
      [PAULIE, 'Under my wiper, Nico. Like a parking ticket. I looked at it for one second, then I stopped looking.', 1],
      [TONY, 'Who else got one?'],
      [PAULIE, 'I did not ask. You ask a question like that, people start wondering why.', 1],
    ]],
    [null, 'Counterman', [
      ['Counterman', 'Somebody left it by the register with "for Mr. Sergio" on it. I kept it under the pie. Nobody looks under the pie.', 1],
      [TONY, 'Good man. Nobody looks under the pie.'],
    ]],
    ['pussy', PUSSY, [
      [PUSSY, 'In my mail slot. Brown envelope, no stamp. I can count, Nico. That is your nephew and that is a government car.', 1],
      [TONY, 'And on Sunday he got his button for saying no to that car. Every Thursday.'],
      [PUSSY, 'Then somebody wants us to think the opposite. Whoever it was, he is still out there with his envelopes.', 1],
    ]],
  ];

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Envelopes', 'Monday morning');
  await phone(g, PAULIE, 'Nico. There was an envelope on my windscreen. A picture of Enzo getting out of a brown sedan on the pier. You should come and get it.');
  await phone(g, TONY, 'Rudy said there was one more print. One. Hold on to it, and do not show anybody.');
  g.hud.card();
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  let seen = 0, wes = null, wp = null;
  await rounds(g, ways.map(w => w(0)), "<b>Drive</b> round and collect the envelopes before anybody opens them: <b>Mancuso's</b>, the <b>luncheonette</b>, Mo's <b>body shop</b>.", async k => {
    const [look, , lines] = stops[k], at = ways[k](3, -2.4), who = look ? actor(g, look, at, toward(at, p.pos)) : extraAt(g, at, toward(at, p.pos));
    p.locked = true;
    if (p.car) p.car.speed = 0;
    frame(g, p.pos, at, { dist: 4.6 });
    await talk(g, lines.map(([name, text, them]) => [name, text, them ? who : null]));
    who.play?.('interact', 'idle');
    g.cam.fixed = null;
    dismiss(g, who);
    // At the last stop, the man delivering them is still on the pavement with the rest.
    if (++seen === stops.length) { wp = ways[k](-5, -2.4); wes = actor(g, 'trucker', wp, toward(wp, p.pos)); }
    p.locked = false;
  }, { r: 6 });
  p.locked = true;
  await say(g, '', 'A man in a windcheater was coming along the pavement with a brown envelope in each hand. It was the lookout from the motor lodge, the one with the coffee.', 3.8);
  await say(g, WES, 'Oh no. Not you. Marco said you never get up before ten.', 2.4);
  g.cam.fixed = null;
  fistsOnly(g, true);
  g.noHeat = true;
  const runner = g.addNpc(wes, { health: 500, ai: 'flee', cash: 0, stays: true });
  runner.threat = p.pos.clone();
  const found = quarry(g, runner);
  p.locked = false;
  g.hud.objective('<b>Chase down</b> Wes: he ran with the envelopes. Follow the <b>yellow arrow</b>.');
  await g.until(() => runner.health < 500);
  found();
  g.hud.objective();
  g.removeNpc(wes);
  fistsOnly(g, false);
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  approach(g, wes, 1.2);
  frame(g, p.pos, wes.group.position, { dist: 4.2, height: 1.3, lift: 0.5 });
  await talk(g, [
    [WES, 'Okay! Okay. Here. That is the last three. Six altogether, from the drugstore machine, ten cents a go.', wes],
    [TONY, 'And the one they were copied from?', p],
    [WES, 'Marco keeps that. Him and the strip of negatives. Where he sleeps.', wes],
    [TONY, 'Where does he sleep?', p],
    [WES, 'Nobody knows any more. Not since you took the pickup back. He says a man who gets robbed once moves house. He has coffee at Bean Scene every morning, though. Every morning.', wes],
  ]);
  await handover(g, wes, { hex: 0xb08a5a });
  g.cam.fixed = null;
  await say(g, TONY, 'Six copies. Ten cents a go. My nephew\'s whole life for sixty cents.', 3.2);
  await cut(g, () => { dismiss(g, wes); g.cam.fixed = null; });
  g.noHeat = false;
  g.pardon();
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. Table for One ----------
// Nobody knows where Marco sleeps since the pickup went back. He has coffee every morning, and then he goes home.

async function tableForOne(g) {
  const { cafe, motel } = g.places, p = g.player, way = kerbWay(cafe.kerb, cafe.door), mway = kerbWay(motel.kerb, motel.office);
  const lot = way(6), watch = way(-14), stop = mway(10), door = mway(10, -3.6), park = mway(32);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Table for One', 'Bean Scene, Tuesday morning');
  await say(g, '', 'Nico had never once in his life had breakfast in a car. He had it in a car for three days, and on the third day Marco sat down.');
  g.hud.card();
  const coupe = propCar(g, lot, cafe.kerb.h, WHITE, 'coupe');
  await reach(g, watch, '<b>Drive</b> to <b>Bean Scene</b>. Park up the street from the white coupe.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'Marco read the sports page, sent back his eggs, tipped like a man with a lot of uncles, and got into the white coupe.', 3.6);
  p.locked = false;
  for (let tries = 0; ; tries++) {
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    dispatch(g, coupe, coupe.pos, motel.kerb, 9);
    if (await tail(g, coupe, motel.kerb, '<b>Follow</b> Marco\'s white coupe, and don\'t lose it. Not too close: he has seen your car.')) break;
    if (tries >= 1) { await say(g, TONY, 'Lost him. Fine. A man who gets robbed once at a motor lodge moves house... to another room at the same motor lodge.', 3.6); break; }
    p.locked = true;
    await say(g, '', 'Gone. Nico went back for a coffee he did not want, and so did Marco: he had left his sunglasses on the table.', 3.2);
    await cut(g, () => { atWheel(g, watch); coupe.nav = null; coupe.pos.set(lot.x, 0, lot.z); coupe.heading = cafe.kerb.h; coupe.speed = 0; coupe.sync?.(); });
    p.locked = false;
  }
  p.locked = true;
  const marco = actor(g, 'dealer', door, toward(door, park));
  await cut(g, () => { coupe.nav = null; coupe.pos.set(stop.x, 0, stop.z); coupe.heading = motel.kerb.h; coupe.speed = 0; coupe.sync?.(); atWheel(g, park); g.cam.fixed = null; });
  await say(g, '', 'The motor lodge. Not room four, where the pickup was. Room four was too obvious. Marco went into room four.', 3.6);
  marco.play?.('interact', 'idle');
  await photograph(g, marco, 'Marco at the door of room four', spot(p.pos, 0, 0));
  g.cam.fixed = null;
  await say(g, TONY, 'He moved house to the same room. That is either very stupid or very clever, and it is never very clever.', 3.4);
  await cut(g, () => { dismiss(g, marco); g.removeCar(coupe); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Negatives ----------
// A picture that tells the truth and a lie at the same time. Burning it, or showing it, is decided here.

async function negatives(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Negatives', "Thursday, four o'clock");
  await say(g, '', 'It was the first Thursday in two months that his nephew had nowhere to be. Nico still did.');
  g.hud.card();
  await toMelfi(g, "Thursday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [TONY, 'There is a photograph. Of somebody I love, getting out of the wrong car. Everything in it is true, and it still lies.'],
    [MELFI, 'How can a photograph lie?'],
    [TONY, 'It shows where he was. It does not show what he said when he got there. He said no.'],
    [MELFI, 'And who has it now?'],
    [TONY, 'A young man with nice shoes. Tonight, me.'],
    [MELFI, 'Then the question is what you do with something true that could be used to hurt him. Some people hide it. Some people put it on the table first.'],
  ]);
  const burn = await choose(g, 'The pier photograph', ['Burn it quietly, tonight, and the negatives with it (recommended)', 'Show it to Uncle Sergio first, before Marco can']) === 0;
  (g.choices ??= {}).copy = burn ? 'burn' : 'show';
  await therapy(g, burn ? [
    [TONY, 'I burn it. All of it. Then there was never a picture.'],
    [MELFI, 'And the Thursdays?'],
    [TONY, 'The Thursdays happened. Nobody needs a picture of them. I heard them myself.'],
  ] : [
    [TONY, 'I show my uncle. He hears it from me before he hears it from the wrong uncle.'],
    [MELFI, 'That is a lot of trust to put in a man you describe as difficult.'],
    [TONY, 'He is difficult. He is also the one who put the boy\'s name in the book.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. Room Four ----------
// The original and the negatives, out from under Marco's mattress, past his new lookout. Then the sea, or Sergio.

async function roomFour(g) {
  const { motel, pier, diner } = g.places, p = g.player, burn = g.choices?.copy !== 'show', mway = kerbWay(motel.kerb, motel.office), dway = kerbWay(diner.kerb, diner.door);
  const stop = mway(10), door = mway(10, -3.6), park = mway(32), lp = mway(-7, -3), turn = mway(-1, -3);

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Room Four', 'The motor lodge, two in the morning');
  await say(g, '', 'Marco went to the Pelican every night at eleven to tell people about his uncle. He left his coupe, his lookout, and his door.');
  g.hud.card();
  const coupe = propCar(g, stop, motel.kerb.h, WHITE, 'coupe'), look = actor(g, 'kolar', lp, toward(lp, turn));
  await reach(g, park, '<b>Drive</b> to the <b>motor lodge</b>. Park up the street from the white coupe.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  await say(g, '', 'A new lookout, younger than the last, walking up and down in front of the office as if the pavement owed him money.', 3.4);
  // The same beat as Load Out: room four's door is 11 m past the end of his walk (the pilot keeps 9.5 m from a watcher).
  const walk = beat(g, look, [lp, turn], { r: 5, speed: 1.3 });
  const from = { x: p.pos.x, z: p.pos.z };
  let out = false; // the last try: the lookout goes round the back for a cigarette, and the pavement is empty
  const smoke = () => { out = true; walk.on = false; look.group.visible = false; };
  for (let tries = 0; !out; tries++) {
    walk.seen = false;
    p.locked = false;
    const m = g.addMarker(door.x, door.z, 1.5);
    g.hud.objective('Get to <b>room four</b> on foot without being seen. Keep away from the <b>lookout</b>: he is red on the radar.');
    let best = Infinity, still = 0, last = g.time;
    await g.until(() => {
      const d = Math.hypot(p.pos.x - door.x, p.pos.z - door.z), dt = Math.min(0.1, g.time - last);
      last = g.time;
      if (d < best - 1) { best = d; still = 0; } else if (!p.locked && !g.paused) still += dt;
      return still > 90 || walk.seen || (near(p.pos, door, 1.9) && !p.car);
    });
    g.removeMarker(m);
    g.hud.objective();
    if (!walk.seen && still <= 90) break;
    if (!walk.seen) { await cut(g, smoke); break; } // ninety seconds getting no nearer: the lookout goes for his cigarette
    p.locked = true;
    await say(g, 'Lookout', 'Hey! You! The office is shut, pal!', 2.2);
    await fade(g, 1, 0.8);
    await say(g, '', 'Nico asked him if they had a room with a view of the sea. They did not. He walked back up the street and waited.', 3.4);
    place(g, from, toward(from, stop));
    walk.reset();
    if (tries >= 1) smoke();
    await fade(g, 0, 0.8);
  }
  if (out) {
    p.locked = false;
    await reach(g, door, 'The lookout went round the back for a cigarette. Get to <b>room four</b> now.', { r: 1.5, how: 'foot' });
  }
  walk.on = false;
  p.locked = true;
  p.heading = toward(p.pos, mway(10, -6));
  p.human.play('interact', 'idle');
  await say(g, '', 'A motor lodge lock. It had been put on by a man who was paid by the lock, not by the hour.', 2.8);
  { let held = 0, last = g.time;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last); last = g.time;
      held = g.keys.KeyF ? held + dt : Math.max(0, held - dt * 0.35);
      if (g.consume('KeyF')) held += 0.5;
      const pips = Math.min(8, Math.floor(held / 2.4 * 8));
      g.hud.objective(`Open the door quietly: press <b>F</b> and hold it. &nbsp; <b>${'▮'.repeat(pips)}${'▯'.repeat(8 - pips)}</b>`);
      return held >= 2.4;
    });
    g.hud.objective(); }
  await fade(g, 1, 0.8);
  g.sfx?.door();
  await say(g, '', 'Under the mattress, in a hotel envelope: one print, and a strip of negatives in a sleeve. Beside it, a list of names with Enzo\'s at the top and a question mark after it.', 4.2);
  await fade(g, 0, 0.8);
  await handover(g, null, { from: { x: door.x, z: door.z }, hex: 0xe9e2cf });
  look.group.visible = true;
  p.locked = false;
  await say(g, 'Lookout', 'Marco! MARCO! Somebody was in your room!', 1.8);
  await shake(g, '<b>Lose the</b> grey sedan before you go anywhere with the negatives.', { color: GREY });
  dismiss(g, look);
  g.removeCar(coupe);
  if (burn) {
    await reach(g, pier.start, '<b>Drive</b> to the <b>pier</b>.', { how: 'car', r: 7 });
    await reach(g, pier.end, '<b>Walk</b> to the end of the pier.', { r: 2, how: 'foot' });
    p.locked = true;
    p.heading = toward(pier.start, pier.end);
    p.human.play('interact', 'idle');
    await say(g, '', 'He lit the print with the car lighter he had brought for it, and held the negatives in the flame until they curled. Then he gave all of it to the sea.', 4.2);
    await say(g, TONY, 'There. Now it is a Thursday like any other Thursday.', 2.8);
  } else {
    const jp = dway(2, -2.4), junior = actor(g, 'junior', jp, toward(jp, dway(-6)));
    await reach(g, dway(-6), '<b>Drive</b> to the <b>luncheonette</b>. Uncle Sergio is waiting up.', { how: 'car', r: 7 });
    p.locked = true;
    await cut(g, () => { if (p.car) g.leaveCar(); place(g, dway(-1.6, -2.4), toward(dway(-1.6, -2.4), jp)); });
    frame(g, p.pos, jp, { dist: 4.6 });
    p.human.play('interact', 'idle');
    await talk(g, [
      [JUNIOR, 'Three in the morning. Either somebody died, or somebody is about to.', junior],
      [TONY, 'Neither. Look at this. Then I will tell you what he said when he got out of that car.', p],
      [JUNIOR, '...I know what he said. I put his name in the book. You think I did not ask around about Thursdays?', junior],
      [JUNIOR, 'But you brought it to me first. At three in the morning. That I like. Keep it. Let the boy in the shoes come and ask for it.', junior],
    ]);
    g.cam.fixed = null;
    await cut(g, () => { dismiss(g, junior); g.cam.fixed = null; });
  }
  g.pardon();
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. The Table ----------
// Aldo asked for it, so it is a sit-down, not a fight. Marco reaches for his proof, and finds out what he has left.

async function theTable(g) {
  const { bing } = g.places, p = g.player, burn = g.choices?.copy !== 'show';

  await g.wait(1);
  g.setNight(1);
  g.hud.card('The Table', 'Friday night');
  await phone(g, JUNIOR, 'Aldo wants to sit down about my new made man. His nephew says the boy rides around with the government. The Pelican, tonight. Bring Enzo, and bring your manners.');
  g.hud.card();
  await reach(g, bing.park, '<b>Drive</b> to the <b>Pink Pelican</b>.', { r: 7 });
  await bingRoom(g, 'tableCam', room => {
    const sit = (look, n) => actor(g, look, room.seats[n], room.seats[n].h, 'sit');
    return { tony: sit('tony', 5), junior: sit('junior', 0), aldo: sit('johnnysack', 1), marco: sit('dealer', 2), chris: sit('christopher', 4) };
  }, async cast => {
    await say(g, '', 'Frankie put out the good glasses, which meant he expected somebody to throw one.', 3);
    await talk(g, [
      [JOHNNY, 'Sergio. Nico. I am not here to make trouble. My nephew is here to make trouble. I am here to listen to it.', cast.aldo],
      [MARCO, 'Your new made man gets out of a government car on the pier. Thursdays. I have a picture.', cast.marco],
      [CHRIS, 'I got out of it because he let me out of it. I said no to him. Every week.', cast.chris],
    ]);
    const a = await choose(g, 'How does Nico answer?', ['Calm: ask Marco to show everybody his picture (recommended)', 'Tell Aldo his nephew is a photographer now']);
    await talk(g, a === 0 ? [
      [TONY, 'Go on, Marco. Show the table.', cast.tony],
    ] : [
      [TONY, 'Aldo, I did not know your nephew had gone into weddings. Show us your work, Marco.', cast.tony],
      [JOHNNY, 'Be nice, Nico. He is sensitive about his work.', cast.aldo],
    ]);
    await talk(g, burn ? [
      [MARCO, 'It is... it was right here. I had six. I had six and the one.', cast.marco],
      [TONY, 'Six from the drugstore machine, ten cents a go, and one under a mattress in room four. I can count too.', cast.tony],
      [JOHNNY, 'Marco. You came to a sit-down about a picture without the picture.', cast.aldo],
    ] : [
      [JUNIOR, 'You mean this one? Nico brought it to me last night, at three in the morning. With the boy\'s side of it.', cast.junior],
      [JUNIOR, 'A man who brings me the bad news himself is a man I keep. A man who leaves it under windscreen wipers is a man I remember.', cast.junior],
      [JOHNNY, 'Marco. Your proof is in Sergio\'s pocket.', cast.aldo],
    ]);
    const b = await choose(g, 'What does Nico ask for?', ["Deal: Thursdays are never mentioned again, by anybody (recommended)", 'Ask for Marco to pay back the drugstore money, all sixty cents']);
    await talk(g, b === 0 ? [
      [TONY, 'Nobody at this table, or any table, says the word Thursday about my nephew again. That is all.', cast.tony],
      [JOHNNY, 'Agreed. And my nephew finds another hobby.', cast.aldo],
    ] : [
      [TONY, 'Sixty cents, Marco. Ten cents a copy. In an envelope. You like envelopes.', cast.tony],
      [MARCO, '...Here. Seventy-five. Keep the change.', cast.marco],
      [JOHNNY, 'And nobody says Thursday again. Agreed, before this gets any smaller.', cast.aldo],
    ]);
    await say(g, '', 'Marco held his hand out across the table to Enzo. He held it there for what felt like a long time.', 3.2);
    const c = await choose(g, 'Enzo looks at Nico', ['Respect: nod, and let him shake it (recommended)', 'Let it hang there']);
    await talk(g, c === 0 ? [
      [CHRIS, 'No hard feelings. Mostly no hard feelings.', cast.chris],
      [JOHNNY, 'You see? Young men. They shake hands and forget. We shake hands and remember.', cast.aldo],
    ] : [
      [JUNIOR, 'Enzo. Shake the man\'s hand. You are made now. Made men shake hands with people they would like to drown.', cast.junior],
      [CHRIS, '...No hard feelings, Marco.', cast.chris],
    ]);
  });
  p.locked = false;
  await passed(g, 'Respect +');
}

// ---------- 6. A Nice One ----------
// "A photograph of him in the suit. A nice one. Not from a pier." Before the light goes. Then Gina, and the album.

async function aNiceOne(g) {
  const { bing, park } = g.places, p = g.player, burn = g.choices?.copy !== 'show', bench = park.bench;
  const from = spot(bench, 0, 6), ep = spot(bench, 0, 1.2), gp = spot(bench, -2.4, 3);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('A Nice One', 'Saturday afternoon');
  await phone(g, CARMELA, 'Nico. Enzo is at the Pelican in the suit. His mother is waiting for her picture. The light by the pond goes at five, so do not stop for a sandwich.');
  await phone(g, TONY, 'Who is taking it?');
  await phone(g, CARMELA, 'You are. I put the camera from Benny\'s birthday in your glove box. Point it at him, not at a car.');
  g.hud.card();
  await reach(g, bing.park, '<b>Drive</b> to the <b>Pink Pelican</b> and pick up Enzo.', { r: 7 });
  const enzo = actor(g, 'christopher', spot(bing.park, 3, 0), toward(spot(bing.park, 3, 0), bing.park)), f = follower(g, enzo);
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'Enzo got in holding the trousers up off the seat, so they would not crease. He had been ready since ten.', 3.4);
  p.locked = false;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>. Enzo will follow.'); await g.until(() => p.car); }
  if (!await against(g, park.kerb, '<b>Drive</b> Enzo to the <b>park</b> before the light goes.', 100, { r: 8 })) {
    await say(g, CHRIS, 'It is fine. It is fine. My mother says I look better in the evening anyway. Less forehead.', 3.2);
    await reach(g, park.kerb, '<b>Drive</b> to the <b>park</b>.', { how: 'car', r: 8 });
  }
  p.locked = true;
  if (p.car) p.car.speed = 0;
  const gina = actor(g, 'carmela', gp, toward(gp, ep));
  await cut(g, () => {
    f.on = false;
    if (p.car) g.leaveCar();
    place(g, from, toward(from, ep));
    enzo.group.visible = true; enzo.group.position.set(ep.x, groundAt(ep.x, ep.z), ep.z); enzo.group.rotation.y = toward(ep, from); enzo.set('idle');
  });
  frame(g, from, ep, { dist: 4.6 });
  await talk(g, [
    [CARMELA, 'Stand by the bench. No, the other way, the pond behind you. And take your hands out of your pockets, you look like you are waiting for somebody.', gina],
    [CHRIS, 'I am not waiting for anybody. I am done waiting. That is the whole point of the suit.', enzo],
    [CARMELA, 'Then smile like it. Nico, the camera.', gina],
  ]);
  g.cam.fixed = null;
  await photograph(g, enzo, 'Enzo in his suit', from, { fov: 24 });
  await talk(g, [
    [CHRIS, 'Was that a nice one? Was I smiling? I felt like I was smiling.', enzo],
    [TONY, 'You were smiling. It is a nice one. It is the nicest one anybody has ever taken of you.', p],
  ]);
  g.cam.fixed = null;
  await cut(g, () => { dismiss(g, enzo, gina); g.cam.fixed = null; });
  // Home, late. The print is on the kitchen table, still curling at the corners from the chemist's.
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'His mother cried. A good cry. She is going to have it framed, and then she is going to tell everybody the frame cost too much.', cast.carmela],
      [CARMELA, burn ? 'There was another picture of him, wasn\'t there? The one from the pier. Where is it now?' : 'There was another picture of him, wasn\'t there? From the pier. Your uncle has it, I hear. In his pocket.', cast.carmela],
    ]);
    const c = await choose(g, 'Gina is waiting for an answer', ['Calm: tell her the only picture of him now is this one (recommended)', 'Tell her some pictures you keep, so nobody else can']);
    await talk(g, c === 0 ? [
      [TONY, burn ? 'Gone. In the sea. The only picture of that boy in this world now is the one his mother is framing.' : 'My uncle has the old one, and my uncle never looks at anything twice. This is the one that counts.', cast.tony],
      [CARMELA, 'Good. Then I want one for our album too. And one day I want one of you, by a pond, smiling like you are done waiting.', cast.carmela],
    ] : [
      [TONY, 'Some pictures you keep, so nobody else can keep them for you.', cast.tony],
      [CARMELA, 'That is a very sad thing to say about photographs, Nico. Photographs are for remembering, not for winning.', cast.carmela],
    ]);
    await talk(g, [[CARMELA, 'Go to bed. And Nico: next time somebody in this family gets their picture taken, I want to know about it before your uncle does.', cast.carmela]]);
  }, { night: 1 });
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode seventeen complete', 5000);
}

// ========== Episode Eighteen: Question Marks ==========
// Under Marco's mattress, beside the negatives, there was a list: names from Nico's crew with question marks, and a
// telephone number at the bottom. The number is Agent Pembrook's. The man who called Enzo a rat was ringing the fed himself.
// Every line is written for the game.

// ---------- 1. Question Marks ----------
// The list is a list of questions already asked. Ask the men he asked, before any of them wonders why he is on a list.

async function questionMarks(g) {
  const { satriale, bodyshop, diner } = g.places, p = g.player, ways = [satriale, bodyshop, diner].map(s => kerbWay(s.kerb, s.door));
  const stops = [
    ['paulie', PAULIE, [
      [TONY, 'Augie. Did Marco ever ask you anything? Anything at all.'],
      [PAULIE, 'He asked what day the Haskell money comes in. I said what money. He wrote "what money" down. In a little book.', 1],
    ]],
    ['pussy', PUSSY, [
      [PUSSY, 'Marco? He wanted the plates of every car the crew drives. For his insurance, he said. I said whose insurance. He said it is complicated.', 1],
      [TONY, 'Did you give them to him?'],
      [PUSSY, 'I gave him the plates of my mother-in-law\'s car. She has had three parking tickets this week from nowhere.', 1],
    ]],
    ['junior', JUNIOR, [
      [JUNIOR, 'He asked me what time I go to bed. Nobody asks an old man that, Nico, unless he wants to know when the old man is not looking.', 1],
      [TONY, 'What did you tell him?'],
      [JUNIOR, 'I told him I never sleep. Which is very nearly true.', 1],
    ]],
  ];

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Question Marks', 'Monday morning');
  await say(g, '', 'Under the mattress in room four there had been a third thing, under the print and the negatives: a list. Augie, Big Mo, Uncle Sergio. A question mark after each. A telephone number at the bottom.', 4.4);
  await say(g, TONY, 'A man does not write question marks about people he is only angry with.', 3);
  g.hud.card();
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  await rounds(g, ways.map(w => w(0)), "<b>Drive</b> round and ask the men on Marco's list what he asked them: <b>Mancuso's</b>, Mo's <b>body shop</b>, the <b>luncheonette</b>.", async k => {
    const [look, , lines] = stops[k], at = ways[k](3, -2.4), who = actor(g, look, at, toward(at, p.pos));
    p.locked = true;
    if (p.car) p.car.speed = 0;
    frame(g, p.pos, at, { dist: 4.6 });
    await talk(g, lines.map(([name, text, them]) => [name, text, them ? who : null]));
    who.play?.('interact', 'idle');
    g.cam.fixed = null;
    dismiss(g, who);
    p.locked = false;
  }, { r: 6 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'What day the money comes. What cars the crew drives. When the old man sleeps. Nico found a telephone box and dialled the number at the bottom of the list.', 4);
  await phone(g, 'Switchboard', 'Federal building, fourth floor. Agent Pembrook\'s line. He is out on Thursdays. Can I say who called?');
  await phone(g, TONY, '...Wrong number. Sorry. Wrong number.');
  await say(g, TONY, 'He called my nephew a rat at the table. With the fed\'s number in his own pocket. The nerve on this kid.', 3.6);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. Long Lens ----------
// Enzo's Thursdays at the pier are free now. A man like Pembrook fills the slot. A picture is the only proof Aldo's side would take.

async function longLens(g) {
  const { pier } = g.places, p = g.player;
  const ep = between(pier.start, pier.end, 0.6), ap = spot(ep, 1.4, 0), NEED = 40;

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Long Lens', 'Thursday, after dark');
  await say(g, '', 'He took the camera from Benny\'s birthday out of the glove box, and a flask of coffee Gina had made without asking what for.');
  g.hud.card();
  await reach(g, pier.start, '<b>Drive</b> to the <b>pier</b>. Park at the foot of it, where you can see the end.', { how: 'car', r: 8 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'Lights off. Engine off. A stake-out is nine parts sitting still and one part hoping you did not drink the coffee too early.', 3.6);
  p.locked = false;
  // The stake-out: the clock runs only while he is at the wheel at the foot of the pier, and still.
  { const m = g.addMarker(pier.start.x, pier.start.z, 8);
    let sat = 0, free = 0, last = g.time;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last);
      last = g.time;
      if (p.locked || g.paused) return false;
      free += dt;
      const still = p.car && Math.abs(p.car.speed) < 1 && near(p.pos, pier.start, 12);
      if (still) sat += dt;
      const left = clock(Math.max(0, Math.ceil(NEED - sat)));
      g.hud.objective(still ? `Stake out the pier: stay in the car and keep still. &nbsp; <b>${left}</b>` : `Get in the <b>car</b> at the foot of the pier, and keep still. &nbsp; <b>${left}</b>`);
      return sat >= NEED || free > 120; // (two minutes of free play and the meeting comes anyway: the bot is never left waiting)
    });
    g.removeMarker(m);
    g.hud.objective(); }
  p.locked = true;
  if (p.car) p.car.speed = 0;
  const marco = actor(g, 'dealer', ep, toward(ep, ap)), agent = actor(g, 'agent', ap, toward(ap, ep));
  await say(g, '', 'A brown sedan, lights off, on the sand road. Two men walked out along the pier: a raincoat, and a very nice pair of shoes.', 3.8);
  await photograph(g, marco, 'Marco and the man in the raincoat', spot(p.pos, 0, 0));
  g.cam.fixed = null;
  await say(g, '', 'The camera from Benny\'s birthday had a flash. Nobody had told Nico. Everybody on the pier knew now.', 3.4);
  await say(g, AGENT, 'Hey! You in the car!', 1.8);
  await cut(g, () => { dismiss(g, marco, agent); g.cam.fixed = null; });
  p.locked = false;
  await shake(g, '<b>Lose the</b> brown sedan before it gets a look at your plates.', { color: BROWN });
  await say(g, TONY, 'One picture. That is all it ever takes in this town. Ask my nephew.', 3);
  await passed(g, 'Street cred +');
}

// ---------- 3. Two Uncles ----------
// Whose job is it to punish a rat who is somebody else's nephew? Respect, or business, is decided here.

async function twoUncles(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Two Uncles', "Friday, four o'clock");
  await say(g, '', 'The photograph was in his inside pocket. He kept touching it, the way some men touch a wallet on a crowded train.');
  g.hud.card();
  await toMelfi(g, "Friday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [TONY, 'A young man stood up in front of everybody and said my nephew was doing something terrible. Turns out he was the one doing it.'],
    [MELFI, 'People often accuse others of the thing they are most afraid of being caught at.'],
    [TONY, 'There is a word for that.'],
    [MELFI, 'There is. You have used it about yourself, in this room.'],
    [TONY, '...The young man has an uncle. A serious man. If I show him, it is his family\'s business. If I do not, the young man is useful to me.'],
    [MELFI, 'Useful how? And what does it cost you to keep a secret you are not supposed to have?'],
  ]);
  const aldo = await choose(g, "Marco and the fed's number", ["Respect: show Aldo, and let him see it with his own eyes (recommended)", 'Deal: keep it, and feed Marco a story for his friend in the raincoat']) === 0;
  (g.choices ??= {}).marco = aldo ? 'aldo' : 'feed';
  await therapy(g, aldo ? [
    [TONY, 'I show his uncle. A man should hear about his own family from somebody who respects him.'],
    [MELFI, 'Even if the uncle does nothing?'],
    [TONY, 'He will do something. He is a serious man. That is the whole problem with serious men.'],
  ] : [
    [TONY, 'I keep it. He gets a story to tell his friend, and his friend goes somewhere I am not.'],
    [MELFI, 'You are describing a lie told on purpose, to a man whose job is to catch lies.'],
    [TONY, 'It is not a lie. It is a story with a very bad ending for the people who believe it.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. Bait ----------
// Aldo: "A photograph lies. You told my whole table so." He wants to see it himself, Thursday at nine. Or: a note about a
// truck that does not exist, on the seat of the white coupe, where Marco will find it and ring it in.

async function bait(g) {
  const { pier, cafe, motel } = g.places, p = g.player, aldo = g.choices?.marco !== 'feed';

  await g.wait(1);
  if (aldo) {
    const way = kerbWay(cafe.kerb, cafe.door), jp = way(2, -2.4), ep = between(pier.start, pier.end, 0.6), ap = spot(ep, 1.4, 0);
    g.setNight(1);
    g.hud.card('Bait', 'The next Thursday');
    await phone(g, JOHNNY, 'A photograph, Nico. A week ago you sat at my table and told everybody a photograph lies. So I would like to see this one with my own eyes.');
    await phone(g, JOHNNY, 'Bean Scene. Then wherever my nephew goes on Thursdays. You drive. I do not want my car seen there.');
    g.hud.card();
    const john = actor(g, 'johnnysack', jp, toward(jp, way(-6)));
    await reach(g, way(-6), '<b>Drive</b> to <b>Bean Scene</b> and pick up Aldo Ferro.', { how: 'car', r: 7 });
    p.locked = true;
    if (p.car) p.car.speed = 0;
    await say(g, JOHNNY, 'Nine o\'clock, you said. It is twenty to. Drive like you mean it, but do not drive like a nephew.', 3.4);
    const f = follower(g, john);
    p.locked = false;
    if (!p.car) { g.hud.objective('Get in the <b>car</b>. Aldo will follow.'); await g.until(() => p.car); }
    if (!await against(g, pier.start, '<b>Drive</b> Aldo to the <b>pier</b> before nine.', 100, { r: 8 })) {
      await say(g, JOHNNY, 'Late. It does not matter. A man like my nephew is never early and never finished talking.', 3.2);
      await reach(g, pier.start, '<b>Drive</b> to the <b>pier</b>.', { how: 'car', r: 8 });
    }
    p.locked = true;
    if (p.car) p.car.speed = 0;
    f.on = false;
    const marco = actor(g, 'dealer', ep, toward(ep, ap)), agent = actor(g, 'agent', ap, toward(ap, ep));
    frame(g, ep, ap, { dist: 4.6 });
    await talk(g, [
      [MARCO, 'Augie says the Haskell money comes in on a day nobody will tell me. That is suspicious all by itself.', marco],
      [AGENT, 'You told me the nephew was the one. He turned out to be the only one of them who never said a word.', agent],
      [MARCO, 'Give me another month. I am family. Well. I am nearly family.', marco],
    ]);
    g.cam.fixed = null;
    await say(g, JOHNNY, 'Every week at my table he says "rat, rat, rat", like a parrot. Now I know where the parrot learned the word.', 3.8);
    await say(g, JOHNNY, 'Take me home, Nico. Then leave the rest of it to me. I will do it the way my sister would want. Mostly.', 3.6);
    await cut(g, () => { dismiss(g, marco, agent, john); g.cam.fixed = null; });
  } else {
    const mway = kerbWay(motel.kerb, motel.office), stop = mway(10), park = mway(32), lp = mway(-7, -3), turn = mway(-1, -3), seat = mway(10, -2.2);
    g.setNight(1);
    g.hud.card('Bait', 'The motor lodge, two in the morning');
    await say(g, '', 'Augie wrote the note, because Augie\'s handwriting was famous and Augie\'s spelling was worse: "Haskell truck. Tuesday. North beach. The big one."');
    g.hud.card();
    const coupe = propCar(g, stop, motel.kerb.h, WHITE, 'coupe'), look = actor(g, 'kolar', lp, toward(lp, turn));
    await reach(g, park, '<b>Drive</b> to the <b>motor lodge</b>. Park up the street from the white coupe.', { how: 'car', r: 7 });
    p.locked = true;
    if (p.car) { p.car.speed = 0; g.leaveCar(); }
    await say(g, '', 'The same lookout, walking the same pavement, a little more slowly now that nobody had robbed the place for a week.', 3.4);
    // The coupe's door is 11 m past the end of his walk (the pilot keeps 9.5 m from a watcher), as at room four.
    const walk = beat(g, look, [lp, turn], { r: 5, speed: 1.3 });
    const from = { x: p.pos.x, z: p.pos.z };
    let out = false; // the last try: the lookout goes round the back for a cigarette, and the pavement is empty
    const smoke = () => { out = true; walk.on = false; look.group.visible = false; };
    for (let tries = 0; !out; tries++) {
      walk.seen = false;
      p.locked = false;
      const m = g.addMarker(seat.x, seat.z, 1.5);
      g.hud.objective('Get to the <b>white coupe</b> on foot without being seen. Keep away from the <b>lookout</b>: he is red on the radar.');
      let best = Infinity, still = 0, last = g.time;
      await g.until(() => {
        const d = Math.hypot(p.pos.x - seat.x, p.pos.z - seat.z), dt = Math.min(0.1, g.time - last);
        last = g.time;
        if (d < best - 1) { best = d; still = 0; } else if (!p.locked && !g.paused) still += dt;
        return still > 90 || walk.seen || (near(p.pos, seat, 1.9) && !p.car);
      });
      g.removeMarker(m);
      g.hud.objective();
      if (!walk.seen && still <= 90) break;
      if (!walk.seen) { await cut(g, smoke); break; } // ninety seconds getting no nearer: the lookout goes for his cigarette
      p.locked = true;
      await say(g, 'Lookout', 'Hey! That is Mr. Pellegrini\'s car, pal!', 2.2);
      await fade(g, 1, 0.8);
      await say(g, '', 'Nico said he was admiring the paintwork. The lookout said everybody did. Nico walked back up the street and waited.', 3.4);
      place(g, from, toward(from, stop));
      walk.reset();
      if (tries >= 1) smoke();
      await fade(g, 0, 0.8);
    }
    if (out) {
      p.locked = false;
      await reach(g, seat, 'The lookout went round the back for a cigarette. Get to the <b>white coupe</b> now.', { r: 1.5, how: 'foot' });
    }
    walk.on = false;
    p.locked = true;
    p.heading = toward(p.pos, stop);
    p.human.play('interact', 'idle');
    { let held = 0, last = g.time;
      await g.until(() => {
        const dt = Math.min(0.1, g.time - last); last = g.time;
        held = g.keys.KeyF ? held + dt : Math.max(0, held - dt * 0.35);
        if (g.consume('KeyF')) held += 0.5;
        const pips = Math.min(8, Math.floor(held / 2.4 * 8));
        g.hud.objective(`Open the door quietly: press <b>F</b> and hold it. &nbsp; <b>${'▮'.repeat(pips)}${'▯'.repeat(8 - pips)}</b>`);
        return held >= 2.4;
      });
      g.hud.objective(); }
    g.sfx?.carDoor();
    await say(g, '', 'The note went on the driver\'s seat, folded once, the way a man folds a thing he did not mean to drop.', 3.2);
    p.locked = false;
    await reach(g, park, '<b>Walk</b> back to your car, quietly.', { r: 3, how: 'foot' });
    p.locked = true;
    await fade(g, 1, 1);
    dismiss(g, look);
    g.removeCar(coupe);
    await say(g, '', 'At seven the next morning Marco rang a number from the box outside the motor lodge, and read something off a folded note. Nico watched him do it over a coffee.', 4.2);
    await fade(g, 0, 1);
  }
  g.pardon();
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. Last Ride ----------
// Found out, a rat runs to the only man who might hide him. Aldo wants him back in one piece; the car he does not care about.

async function lastRide(g) {
  const { motel, bing } = g.places, p = g.player, aldo = g.choices?.marco !== 'feed', mway = kerbWay(motel.kerb, motel.office), stop = mway(10), park = mway(32);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Last Ride', 'Wednesday morning');
  await phone(g, JOHNNY, aldo
    ? 'Nico. I told my nephew last night what I saw on the pier. He said he needed to think. This morning he is packing a suitcase.'
    : 'Nico. Your friends in raincoats stood on the north beach all Tuesday night beside an empty truck. This morning they do not return my nephew\'s calls. He is packing a suitcase.');
  await phone(g, JOHNNY, 'He is going to the bridge, and then to the government. Bring him to the Pelican. In one piece. The car, I do not care about.');
  g.hud.card();
  const coupe = propCar(g, stop, motel.kerb.h, WHITE, 'coupe');
  await reach(g, park, '<b>Drive</b> to the <b>motor lodge</b> before Marco leaves.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'Marco saw the car, threw a suitcase on the back seat of the coupe, and drove off with the door still swinging.', 3.4);
  p.locked = false;
  g.noHeat = true;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  await runDown(g, coupe, '<b>Stop the</b> white coupe: ram it, or block its way. Aldo wants him in one piece.', { speed: 13 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  const side = { x: coupe.pos.x + Math.cos(coupe.heading) * 1.9, z: coupe.pos.z - Math.sin(coupe.heading) * 1.9 }, marco = actor(g, 'dealer', side, toward(side, p.pos));
  g.sfx?.carDoor();
  approach(g, marco, 1.7);
  frame(g, p.pos, marco.group.position, { dist: 4.2 });
  await talk(g, [
    [MARCO, 'My shoes. Look at my shoes. There is glass in my shoes.', marco],
    [TONY, 'Your uncle wants to see you. He was very clear about the one piece.', p],
    [MARCO, aldo ? 'He saw me on the pier. My own uncle, sitting in your car. You brought my uncle to a stake-out.' : 'It was a note. On my seat. "The big one." I rang it in like an idiot and they stood on a beach all night.', marco],
    [TONY, 'You put envelopes on windscreens, Marco. Paper is a dangerous business.', p],
  ]);
  g.cam.fixed = null;
  const f = follower(g, marco);
  g.noHeat = false;
  g.pardon();
  p.locked = false;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>. Marco will follow.'); await g.until(() => p.car); }
  await reach(g, bing.park, '<b>Drive</b> Marco to the <b>Pink Pelican</b>. Aldo is waiting.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'Marco did not say a word the whole way. Twice he started to, and twice he looked at the glove box, where the camera was, and stopped.', 3.8);
  await cut(g, () => { f.on = false; dismiss(g, marco); g.removeCar(coupe); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. First to Know ----------
// "Next time, I want to know before your uncle does." So Gina hears it first, over coffee. Then the table decides about Marco.

async function firstToKnow(g) {
  const { bing } = g.places, p = g.player, aldo = g.choices?.marco !== 'feed';

  await g.wait(1);
  g.setNight(0);
  g.hud.card('First to Know', 'Thursday morning');
  await say(g, '', 'Aldo had said the Pelican at noon. Nico got up at seven, which Gina noticed, and made the coffee, which Gina noticed a lot more.');
  g.hud.card();
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'You made coffee. You never make coffee. Somebody is dead, or somebody is about to be.', cast.carmela],
      [TONY, 'Nobody is dead. You said you wanted to know things before my uncle did. So. Sit down.', cast.tony],
    ]);
    const c = await choose(g, 'What does Nico tell her?', ['Calm: all of it, first, the way she asked (recommended)', 'Only that it is business, and it is over']);
    await talk(g, c === 0 ? [
      [TONY, 'The boy who called Enzo a rat was the rat. I have a picture of him with the fed. At noon his uncle decides what happens to him. Nobody is getting hurt.', cast.tony],
      [CARMELA, '...You told me. Before your uncle. Before the uncle. I do not know whether to kiss you or call a doctor.', cast.carmela],
    ] : [
      [TONY, 'It is business. It is over at noon. That is all.', cast.tony],
      [CARMELA, 'You made coffee to tell me nothing. Nico, I can get nothing from the radio, and the radio does not need a cup.', cast.carmela],
    ]);
    await talk(g, [[CARMELA, 'Go. And when you come home, I want to hear the end of it from you, and not from your sister at church.', cast.carmela]]);
  });
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await reach(g, bing.park, '<b>Drive</b> to the <b>Pink Pelican</b>. Aldo is waiting.', { r: 7 });
  await bingRoom(g, 'tableCam', room => {
    const sit = (look, n) => actor(g, look, room.seats[n], room.seats[n].h, 'sit');
    return { tony: sit('tony', 5), junior: sit('junior', 0), aldo: sit('johnnysack', 1), marco: sit('dealer', 2), chris: sit('christopher', 4) };
  }, async cast => {
    await say(g, '', 'Frankie put out the ordinary glasses this time. Nobody was going to throw one. Everybody already knew.', 3.2);
    await talk(g, [
      [JOHNNY, 'He is my sister\'s son. He did a thing that in our world has only one answer. I am asking this table for a second answer.', cast.aldo],
      [JUNIOR, aldo ? 'You saw it yourself, Aldo. On the pier. That was Nico\'s courtesy to you.' : 'Nico had him sending feds to empty beaches. That was Nico\'s courtesy to all of us.', cast.junior],
    ]);
    const a = await choose(g, 'What does Nico ask for?', ["Respect: it is Aldo's family, let Aldo say (recommended)", 'Deal: Marco keeps ringing his friend, and says what we tell him to']);
    await talk(g, a === 0 ? [
      [TONY, 'He is your family, Aldo. You say what happens. I only ask that he is never at a table I sit at again.', cast.tony],
      [JOHNNY, 'My cousin has a bakery up the coast. Four in the morning, every morning, flour in his nice shoes. He will learn what honest work smells like.', cast.aldo],
    ] : [
      [TONY, 'He keeps calling his friend. Once a week. And he says what we write down for him, word for word.', cast.tony],
      [JUNIOR, 'A rat on a string. I like it. Who holds the string?', cast.junior],
      [JOHNNY, 'I do. He is mine. And in a month, when the raincoat gets bored, my cousin\'s bakery up the coast. Four in the morning.', cast.aldo],
    ]);
    await say(g, '', 'Marco looked across the table at Enzo, as if Enzo might still be the one to save him.', 3);
    const b = await choose(g, 'Enzo looks at Nico', ['Calm: let Enzo say it his own way (recommended)', 'Say it for him']);
    await talk(g, b === 0 ? [
      [CHRIS, 'Every Thursday that man asked me for a name. I never said one. You wrote down all of them. With question marks.', cast.chris],
      [MARCO, '...They were only questions.', cast.marco],
    ] : [
      [TONY, 'My nephew said no in the cold every week. You said yes in a warm car. That is the difference between you, and it is the whole difference.', cast.tony],
      [CHRIS, 'What he said. But colder.', cast.chris],
    ]);
    const c = await choose(g, 'Uncle Sergio holds out his hand for the list', ['Agree: give it to him, and let him burn it (recommended)', 'Keep it, for now']);
    await talk(g, c === 0 ? [
      [JUNIOR, 'Question marks. In my day we did not ask, we knew. Frankie, a match.', cast.junior],
    ] : [
      [TONY, 'I will keep it a while. It reminds me who asks questions in this town.', cast.tony],
      [JUNIOR, 'Keep it in your pocket, then. Not under a mattress. We have all seen how that goes.', cast.junior],
    ]);
  });
  p.locked = false;
  await passed(g, 'Episode eighteen complete', 5000);
}

// ========== Episode Nineteen: Four in the Morning ==========
// Marco went up the coast to his uncle's cousin's bakery. Three weeks later the bakery's van brings bread into Port Paloma
// before dawn, with Marco at the wheel and a numbers book in the bread bags. Every line is written for the game.

const DARIO = 'Dario Venn', BREAD = 0xe8dcc0;

// ---------- 1. Fresh Bread ----------
// A man sent away to bake does not drive back into the town he was sent from unless he wants something in it.

async function freshBread(g) {
  const { cafe, motel } = g.places, p = g.player, way = kerbWay(cafe.kerb, cafe.door), mway = kerbWay(motel.kerb, motel.office);
  const lot = way(6), watch = way(-14), stop = mway(10), door = mway(10, -3.6), park = mway(32), NEED = 30;

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Fresh Bread', 'Tuesday, four in the morning');
  await phone(g, SILVIO, 'Nico. Sorry. I know what time it is. The bread for the bar just came, in a van. Guess who was driving the van.');
  await phone(g, TONY, 'Frankie, it is four in the morning. I am not guessing anything.');
  await phone(g, SILVIO, 'Marco. In a little white hat. He said Bean Scene is next, like I asked him for his whole route.');
  g.hud.card();
  const van = propCar(g, lot, cafe.kerb.h, BREAD, 'van');
  await reach(g, watch, '<b>Drive</b> to <b>Bean Scene</b>. Park up the street from the bread van.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'Lights off. A man in a little white hat, carrying trays of rolls into a coffee bar at a quarter past four. It was Marco.', 3.6);
  p.locked = false;
  // The stake-out, as at the pier: the clock runs only while he is at the wheel up the street, and still.
  { const m = g.addMarker(watch.x, watch.z, 8);
    let sat = 0, free = 0, last = g.time;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last);
      last = g.time;
      if (p.locked || g.paused) return false;
      free += dt;
      const still = p.car && Math.abs(p.car.speed) < 1 && near(p.pos, watch, 12);
      if (still) sat += dt;
      const left = clock(Math.max(0, Math.ceil(NEED - sat)));
      g.hud.objective(still ? `Stake out Bean Scene: stay in the car and keep still. &nbsp; <b>${left}</b>` : `Get in the <b>car</b> up the street from Bean Scene, and keep still. &nbsp; <b>${left}</b>`);
      return sat >= NEED || free > 120; // (two minutes of free play and the van leaves anyway: the bot is never left waiting)
    });
    g.removeMarker(m);
    g.hud.objective(); }
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'The trays went in full and came out empty. Then a small paper bag came out on its own, and went on the passenger seat as if it were made of glass.', 3.8);
  p.locked = false;
  for (let tries = 0; ; tries++) {
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    dispatch(g, van, van.pos, motel.kerb, 9);
    if (await tail(g, van, motel.kerb, '<b>Follow</b> the bread van, and don\'t lose it. Not too close: Marco knows your car.')) break;
    if (tries >= 1) { await say(g, TONY, 'Lost him. I lost a bread van. Fine. The motor lodge: they always go back to the motor lodge.', 3.4); break; }
    p.locked = true;
    await say(g, '', 'Gone. Nico went back to Bean Scene, and so did the van: Marco had forgotten a tray.', 3);
    await cut(g, () => { atWheel(g, watch); van.nav = null; van.pos.set(lot.x, 0, lot.z); van.heading = cafe.kerb.h; van.speed = 0; van.sync?.(); });
    p.locked = false;
  }
  p.locked = true;
  const marco = actor(g, 'dealer', door, toward(door, park));
  await cut(g, () => { van.nav = null; van.pos.set(stop.x, 0, stop.z); van.heading = motel.kerb.h; van.speed = 0; van.sync?.(); atWheel(g, park); g.cam.fixed = null; });
  await say(g, '', 'The motor lodge. Room four. Marco knocked twice, and a man in a windbreaker took the paper bag off him as if it were his breakfast.', 3.8);
  await say(g, TONY, 'A bakery up the coast, and he still keeps a room in my town. What kind of bread needs a motor lodge?', 3.4);
  await cut(g, () => { dismiss(g, marco); g.removeCar(van); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. Sesame ----------
// The slip turned up in his own son's lunch. The quickest way to know how far the book reaches is to ask the men who buy the bread.

async function sesame(g) {
  const { satriale, bodyshop, diner } = g.places, p = g.player, ways = [satriale, bodyshop, diner].map(s => kerbWay(s.kerb, s.door));
  // Who tells him what comes in the bread at each stop. A look of null is a passer-by.
  const stops = [
    ['paulie', PAULIE, [
      [PAULIE, 'Bread comes at five. Sesame rolls in a paper bag, on top. In the bag, a slip. You write a number, you put in two dollars, the bag goes back on the van.', 1],
      [TONY, 'And you play?'],
      [PAULIE, 'Only Thursdays. Thursdays I feel lucky. I thought it was your book, Nico. Who else would dare, on this street?', 1],
    ]],
    ['pussy', PUSSY, [
      [PUSSY, 'The boys in the shop love it. A roll for lunch, a number for the afternoon. The man who collects says it is all approved.', 1],
      [TONY, 'Approved by who?'],
      [PUSSY, 'He did not say. He had a very confident moustache. I assumed you.', 1],
    ]],
    [null, 'Counterman', [
      ['Counterman', 'I sell the rolls with the slips in. I keep ten cents in the dollar. On Fridays a man called Dario comes for the envelope, and I do not ask.', 1],
      [TONY, 'You sold one to a lady, for her son\'s lunch.'],
      ['Counterman', '...The lady with the earrings? Mr. Bellacosta, I did not know. I would like to send her a cake.', 1],
    ]],
  ];

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Sesame', 'Wednesday afternoon');
  await say(g, '', 'Benny came home from school with forty dollars, and Gina came into the kitchen holding a little slip of paper between two fingers.', 3.6);
  g.hud.card();
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'This was in the roll in Benny\'s lunch. From the luncheonette. "Sleepy Biscotti, fourth race, two dollars to win." He says the horse won.', cast.carmela],
      [CARMELA, 'Is this yours, Nico? Look at me. Is my son\'s lunch your business now?', cast.carmela],
      [TONY, 'It is not mine. On the kids. Which is why I am going to find out whose it is.', cast.tony],
      [CARMELA, 'Then go and find out. And he is not keeping the forty dollars.', cast.carmela],
    ]);
  });
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  await rounds(g, ways.map(w => w(0)), "<b>Drive</b> round and ask the men who buy the bread what comes in it: <b>Mancuso's</b>, Mo's <b>body shop</b>, the <b>luncheonette</b>.", async k => {
    const [look, , lines] = stops[k], at = ways[k](3, -2.4), who = look ? actor(g, look, at, toward(at, p.pos)) : extraAt(g, at, toward(at, p.pos));
    p.locked = true;
    if (p.car) p.car.speed = 0;
    frame(g, p.pos, at, { dist: 4.6 });
    await talk(g, lines.map(([name, text, them]) => [name, text, them ? who : null]));
    who.play?.('interact', 'idle');
    g.cam.fixed = null;
    dismiss(g, who);
    p.locked = false;
  }, { r: 6 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'Three shops, three bread baskets, one van. A numbers book on his own streets, delivered warm, by the man his own table had sent away to bake.', 3.8);
  await say(g, TONY, 'They did not send him to a bakery. They sent him to a bakery with a van.', 3);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Bread and Butter ----------
// He showed Aldo respect last time and got his streets taken for it. Proof for the table, or the van, is decided here.

async function breadAndButter(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Bread and Butter', "Thursday, four o'clock");
  await say(g, '', 'He had eaten two sesame rolls on the way, out of spite. Neither of them had anything in it but sesame.');
  g.hud.card();
  await toMelfi(g, "Thursday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [TONY, 'Three weeks ago I did a man a courtesy. I let his family deal with his family. Now he is selling my own bread back to me.'],
    [MELFI, 'Selling you bread?'],
    [TONY, 'It is a figure of speech. It is also actual bread. That part does not matter.'],
    [MELFI, 'It sounds as if you feel your courtesy was taken for weakness.'],
    [TONY, 'I could go to his uncle again, with proof, the polite way. Or I could just take away the thing he is using. A van, say.'],
    [MELFI, 'Which of those would you respect, if somebody did it to you?'],
  ]);
  const proof = await choose(g, 'The bread van', ["Respect: bring proof to Aldo's table, the polite way (recommended)", 'Deal: take the van, bread, book and all']) === 0;
  (g.choices ??= {}).van = proof ? 'proof' : 'take';
  await therapy(g, proof ? [
    [TONY, 'The polite way. I get his book, and I put it on the table in front of his uncle. Then nobody can say I started anything.'],
    [MELFI, 'You seem to care a great deal about who started it.'],
    [TONY, 'In my business, who started it is the whole business.'],
  ] : [
    [TONY, 'I take the van. A van does not need a sit-down. A van needs a driver.'],
    [MELFI, 'And his uncle?'],
    [TONY, 'His uncle can have it back. Empty. Smelling of rolls. That is a sentence too.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. The Back of the Van ----------
// Proof: the book is in the glove box while Marco has breakfast in room four, and Dario walks the pavement.
// Take: the van stands outside Bean Scene with the engine warm, while Marco carries the trays in.

async function backOfTheVan(g) {
  const { motel, cafe, satriale } = g.places, p = g.player, proof = g.choices?.van !== 'take';

  await g.wait(1);
  if (proof) {
    const mway = kerbWay(motel.kerb, motel.office), stop = mway(10), park = mway(32), lp = mway(-7, -3), turn = mway(-1, -3), seat = mway(10, -2.2);
    g.setNight(1);
    g.hud.card('The Back of the Van', 'The motor lodge, half past five');
    await say(g, '', 'After the round Marco had breakfast in room four, and the van sat outside with the book in the glove box. Every morning. Bakers are creatures of habit.', 3.8);
    g.hud.card();
    const van = propCar(g, stop, motel.kerb.h, BREAD, 'van'), look = actor(g, 'kolar', lp, toward(lp, turn));
    await reach(g, park, '<b>Drive</b> to the <b>motor lodge</b>. Park up the street from the bread van.', { how: 'car', r: 7 });
    p.locked = true;
    if (p.car) { p.car.speed = 0; g.leaveCar(); }
    await say(g, '', 'The man in the windbreaker walked up and down in front of the office eating a roll, with one eye on the van. Dario.', 3.4);
    // The same beat as Bait: the van's door is 11 m past the end of his walk (the pilot keeps 9.5 m from a watcher).
    const walk = beat(g, look, [lp, turn], { r: 5, speed: 1.3 });
    const from = { x: p.pos.x, z: p.pos.z };
    let out = false; // the last try: Dario goes in for a coffee, and the pavement is empty
    const coffee = () => { out = true; walk.on = false; look.group.visible = false; };
    for (let tries = 0; !out; tries++) {
      walk.seen = false;
      p.locked = false;
      const m = g.addMarker(seat.x, seat.z, 1.5);
      g.hud.objective('Get to the <b>bread van</b> on foot without being seen. Keep away from <b>Dario</b>: he is red on the radar.');
      let best = Infinity, still = 0, last = g.time;
      await g.until(() => {
        const d = Math.hypot(p.pos.x - seat.x, p.pos.z - seat.z), dt = Math.min(0.1, g.time - last);
        last = g.time;
        if (d < best - 1) { best = d; still = 0; } else if (!p.locked && !g.paused) still += dt;
        return still > 90 || walk.seen || (near(p.pos, seat, 1.9) && !p.car);
      });
      g.removeMarker(m);
      g.hud.objective();
      if (!walk.seen && still <= 90) break;
      if (!walk.seen) { await cut(g, coffee); break; } // ninety seconds getting no nearer: Dario goes in for his coffee
      p.locked = true;
      await say(g, DARIO, 'Hey! The bread is sold, pal! All of it!', 2.2);
      await fade(g, 1, 0.8);
      await say(g, '', 'Nico said he only wanted one roll. Dario said they were all spoken for. Nico walked back up the street and waited.', 3.4);
      place(g, from, toward(from, stop));
      walk.reset();
      if (tries >= 1) coffee();
      await fade(g, 0, 0.8);
    }
    if (out) {
      p.locked = false;
      await reach(g, seat, 'Dario went in for a coffee. Get to the <b>bread van</b> now.', { r: 1.5, how: 'foot' });
    }
    walk.on = false;
    p.locked = true;
    p.heading = toward(p.pos, stop);
    p.human.play('interact', 'idle');
    { let held = 0, last = g.time;
      await g.until(() => {
        const dt = Math.min(0.1, g.time - last); last = g.time;
        held = g.keys.KeyF ? held + dt : Math.max(0, held - dt * 0.35);
        if (g.consume('KeyF')) held += 0.5;
        const pips = Math.min(8, Math.floor(held / 2.4 * 8));
        g.hud.objective(`Open the van door quietly: press <b>F</b> and hold it. &nbsp; <b>${'▮'.repeat(pips)}${'▯'.repeat(8 - pips)}</b>`);
        return held >= 2.4;
      });
      g.hud.objective(); }
    g.sfx?.carDoor();
    await say(g, '', 'In the glove box, under a paper bag of rolls: a school exercise book. Mancuso\'s, the body shop, the luncheonette, and every two dollars since the first of the month.', 4);
    await handover(g, null, { from: { x: seat.x, z: seat.z }, hex: 0x2f56c8 });
    p.locked = false;
    await reach(g, park, '<b>Walk</b> back to your car, quietly.', { r: 3, how: 'foot' });
    p.locked = true;
    await fade(g, 1, 1);
    dismiss(g, look);
    g.removeCar(van);
    await say(g, '', 'He read it over a coffee. Marco had very neat handwriting, for a man who used to have people to write for him.', 3.4);
    await fade(g, 0, 1);
  } else {
    const way = kerbWay(cafe.kerb, cafe.door), sway = kerbWay(satriale.kerb, satriale.door), lot = way(6), watch = way(-14);
    g.setNight(1);
    g.hud.card('The Back of the Van', 'Bean Scene, a quarter past four');
    await say(g, '', 'Marco left the engine running while he carried the trays in. Every morning. Bakers are creatures of habit, and so are men who have never had a van taken off them.', 4);
    g.hud.card();
    const van = propCar(g, lot, cafe.kerb.h, BREAD, 'van');
    await reach(g, watch, '<b>Drive</b> to <b>Bean Scene</b>. Park up the street from the bread van.', { how: 'car', r: 7 });
    p.locked = true;
    if (p.car) { p.car.speed = 0; g.leaveCar(); }
    await say(g, '', 'Marco went in with the first tray. Ten trays, a minute a tray, and he stops to tell the girl at the counter about his uncle.', 3.4);
    p.locked = false;
    await wantCar(g, van, 'Get in the <b>bread van</b> while Marco is inside with the trays.');
    p.locked = true;
    van.speed = 0;
    await say(g, DARIO, 'Marco! MARCO! The van!', 1.8);
    p.locked = false;
    await shake(g, '<b>Lose the</b> grey sedan before you take the van anywhere near Mancuso\'s.', { color: GREY });
    const at = { x: van.pos.x, z: van.pos.z, h: van.heading };
    const load = careful(g, 'The bread', 'A rack of rolls went over on a corner, and the van smelled like a bakery after a fight. He stacked it again and started over.', () => { if (p.car) g.leaveCar(); van.pos.set(at.x, 0, at.z); van.heading = at.h; van.speed = 0; g.enterCar(van); });
    await load.to(sway(0), '<b>Drive</b> the van to <b>Mancuso\'s</b>. Gently: the bread is on open racks.', van);
    load.stop();
    p.locked = true;
    if (p.car) p.car.speed = 0;
    await fade(g, 1, 1);
    await say(g, '', 'Augie unloaded forty dozen rolls into the back of the shop, and found the book in the glove box: every two dollars since the first of the month, in very neat handwriting.', 4.2);
    await say(g, PAULIE, 'Free rolls for the whole street today, Nico. Sesame. And nothing inside but sesame.', 3);
    g.removeCar(van);
    homeAsTony(g, p.human);
    await fade(g, 0, 1);
  }
  g.pardon();
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. Rolling Pin ----------
// A book has a collector, and collectors come on Fridays. A chase, not a beating: Nico needs him talking.

async function rollingPin(g) {
  const { satriale } = g.places, p = g.player, proof = g.choices?.van !== 'take', sway = kerbWay(satriale.kerb, satriale.door);
  const ap = sway(3, -2.4), dp = sway(-5, -2.4);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Rolling Pin', 'Friday morning');
  await phone(g, PAULIE, proof
    ? 'Nico. It is Friday. The fella with the moustache is outside my shop for the bread money, like nothing happened. Do I give it to him?'
    : 'Nico. It is Friday. The fella with the moustache is outside my shop asking who took his van. He is being very loud about rolls.');
  await phone(g, TONY, 'Give him a coffee. Keep him talking. I am coming.');
  g.hud.card();
  const augie = actor(g, 'paulie', ap, toward(ap, dp)), dario = actor(g, 'kolar', dp, toward(dp, ap));
  await reach(g, sway(0), '<b>Drive</b> to <b>Mancuso\'s</b>. Augie is keeping Dario talking.', { r: 6 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  frame(g, p.pos, dp, { dist: 4.6 });
  await say(g, DARIO, 'That is his car. That is Bellacosta. Augie, you said he was in Florida!', 2.6);
  await say(g, PAULIE, 'I said he was in a car. I may have mumbled.', 2.2);
  g.cam.fixed = null;
  dismiss(g, augie);
  fistsOnly(g, true);
  g.noHeat = true;
  const runner = g.addNpc(dario, { health: 500, ai: 'flee', cash: 0, stays: true });
  runner.threat = p.pos.clone();
  const found = quarry(g, runner);
  p.locked = false;
  g.hud.objective('<b>Chase down</b> Dario: he ran with the bread money. Follow the <b>yellow arrow</b>.');
  // A baker is no sprinter: boxed in behind the shop, or out of breath, he gives up once Nico is on him.
  let mark = { x: runner.pos.x, z: runner.pos.z }, still = g.time;
  const t0 = g.time;
  await g.until(() => {
    const near = Math.hypot(runner.pos.x - p.pos.x, runner.pos.z - p.pos.z);
    if (Math.hypot(runner.pos.x - mark.x, runner.pos.z - mark.z) > 1.5) { mark = { x: runner.pos.x, z: runner.pos.z }; still = g.time; }
    return runner.health < 500 || (!p.car && near < 2.5) || (near < 12 && g.time - still > 5) || (near < 30 && g.time - t0 > 100);
  });
  found();
  g.hud.objective();
  g.removeNpc(dario);
  fistsOnly(g, false);
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  approach(g, dario, 1.2);
  frame(g, p.pos, dario.group.position, { dist: 4.2, height: 1.3, lift: 0.5 });
  await talk(g, [
    [DARIO, 'Okay! Okay! I bake! I am a baker! I only collect on Fridays!', dario],
    [TONY, 'Who is the book for, Dario? Aldo?', p],
    [DARIO, 'Aldo? Aldo does not know. If Aldo knew, I would be at the bottom of a flour sack. It is Marco\'s. All Marco\'s.', dario],
    [DARIO, proof
      ? 'He says when he has enough, he walks into his uncle\'s house with a suitcase of money, and his uncle has to take him back. A book of his own, he calls it.'
      : 'Without the van he cannot collect, and without the book he does not even know who owes. He sat in the bakery last night and cried into the dough.', dario],
    [TONY, 'And what are you?', p],
    [DARIO, 'Honestly? The guy who drives on the days Marco oversleeps.', dario],
  ]);
  await handover(g, dario, { hex: 0xb08a5a });
  g.cam.fixed = null;
  await say(g, TONY, 'A nephew with a book of his own, and his uncle has no idea. I know exactly how that dinner is going to go.', 3.4);
  await cut(g, () => { dismiss(g, dario); g.cam.fixed = null; });
  g.noHeat = false;
  g.pardon();
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. Four in the Morning ----------
// Family against business, answered twice: by Aldo at the table about his nephew, and by Gina at the kitchen table about her son.

async function fourInTheMorning(g) {
  const { bing } = g.places, p = g.player, proof = g.choices?.van !== 'take';

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Four in the Morning', 'Saturday night');
  await phone(g, JUNIOR, proof
    ? 'Nico. Aldo has read your exercise book. He went very quiet. The Pelican, tonight. He is bringing the baker.'
    : 'Nico. Aldo wants his cousin\'s van back, and he would like to know why it smells of sesame and money. The Pelican, tonight.');
  g.hud.card();
  await reach(g, bing.park, '<b>Drive</b> to the <b>Pink Pelican</b>. Aldo is bringing Marco.', { r: 7 });
  await bingRoom(g, 'tableCam', room => {
    const sit = (look, n) => actor(g, look, room.seats[n], room.seats[n].h, 'sit');
    return { tony: sit('tony', 5), junior: sit('junior', 0), aldo: sit('johnnysack', 1), marco: sit('dealer', 2), chris: sit('christopher', 4) };
  }, async cast => {
    await say(g, '', 'Frankie put a basket of rolls in the middle of the table. Nobody touched it. Aldo moved it to the floor.', 3.2);
    await talk(g, [
      [JOHNNY, 'Three weeks. I send my sister\'s son up the coast to learn honest work, and he comes back down the coast with a book.', cast.aldo],
      [MARCO, 'It was going to be a present, Uncle. A suitcase of money. You would have had to take me back.', cast.marco],
      [JUNIOR, proof ? 'Nico brought you the book himself, Aldo. He could have kept it. Remember that.' : 'Nico took the van off your nephew outside a coffee bar. He could have done it outside a newspaper. Remember that.', cast.junior],
    ]);
    const a = await choose(g, 'What does Nico ask for?', ['Respect: Aldo decides about his nephew; Nico asks only for his streets back (recommended)', 'Deal: the bread route stays, and it is Nico\'s now']);
    await talk(g, a === 0 ? [
      [TONY, 'He is your family, Aldo. You decide. I only want my streets back, and my son\'s lunch to be a sandwich.', cast.tony],
      [JOHNNY, 'Done. Every two dollars goes back to the shops, out of my pocket. And my nephew goes further up the coast. A bakery with no van. He can deliver on a bicycle.', cast.aldo],
    ] : [
      [TONY, 'The route is good. The bread is good. The van and the route are mine now, and Marco keeps his fingers out of both.', cast.tony],
      [JUNIOR, 'He is right, Aldo. It is a nice little business. It was only ever in the wrong hands.', cast.junior],
      [JOHNNY, 'Fine. The van is yours. My nephew goes further up the coast, to a bakery with no van. He can deliver on a bicycle.', cast.aldo],
    ]);
    await say(g, '', 'Enzo leaned across the table. He had been waiting all evening to say something, and everybody could see it.', 3);
    const b = await choose(g, 'Enzo wants to run the bread route', ['Calm: tell him a made man does not drive a bread van (recommended)', 'Let him have it, for one month']);
    await talk(g, b === 0 ? [
      [TONY, 'You are a made man, Enzo. Made men do not get up at four to carry rolls. Find somebody who needs the work.', cast.tony],
      [CHRIS, 'Okay. But I get the first sesame roll. Every day. For life.', cast.chris],
    ] : [
      [TONY, 'One month. Four in the morning. If you are late once, it goes to Augie.', cast.tony],
      [CHRIS, 'Four in the morning. Okay. What time is that, exactly?', cast.chris],
    ]);
    const c = await choose(g, 'Marco looks at Nico for the last time', ['Agree: shake his hand, and wish him luck with the bicycle (recommended)', 'Say nothing']);
    await talk(g, c === 0 ? [
      [MARCO, '...Thank you. I think. Nobody has wished me luck since I was nine.', cast.marco],
      [JOHNNY, 'You see, Marco? That is what a courtesy looks like. Learn it on the bicycle.', cast.aldo],
    ] : [
      [MARCO, 'You know the worst part? I was good at it. The bread, I mean. The bread was very good.', cast.marco],
      [JUNIOR, 'It was. That is the only thing anybody will say in your favour tonight.', cast.junior],
    ]);
  });
  // Home, late. She waited up, with the slip still on the table.
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'Well? Is my son\'s lunch your business?', cast.carmela],
      [TONY, 'Nobody\'s business. From Monday the bread is just bread again.', cast.tony],
      [CARMELA, 'And the forty dollars? He has already spent eleven of it on a model aeroplane.', cast.carmela],
    ]);
    const d = await choose(g, 'The forty dollars Benny won', ['Calm: it goes back, and Nico pays the eleven himself (recommended)', 'Let him keep it: he picked the horse']);
    await talk(g, d === 0 ? [
      [TONY, 'It goes back. All forty. I pay the eleven. He keeps the aeroplane, and the lesson.', cast.tony],
      [CARMELA, 'Thank you. For a minute I thought you were going to tell me he earned it.', cast.carmela],
    ] : [
      [TONY, 'He picked the horse, Gina. Nobody picks a horse called Sleepy Biscotti. The kid has an eye.', cast.tony],
      [CARMELA, 'That is exactly what I was afraid you would say. I married a man who thinks that is a compliment.', cast.carmela],
    ]);
    await talk(g, [[CARMELA, 'Go to bed. And tomorrow, buy the bread somewhere with a bell on the door, and no van.', cast.carmela]]);
  }, { night: 1 });
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode nineteen complete', 5000);
}

// ========== Episode Twenty: Sleepy Biscotti ==========
// Benny won forty dollars on a horse called Sleepy Biscotti, and somebody noticed. Two weeks later there is a book at
// Our Lady of the Bay, lunch money on horses, and Benny is the bookie. Every line is written for the game.

const HOLLIS = 'Hollis Grebe', WAGON = 0x4a6b3a;

// ---------- 1. Lunch Money ----------
// He follows instead of grabbing the boy: he has to know who the man in the wagon is before Benny knows he is known.

async function lunchMoney(g) {
  const { school, park } = g.places, p = g.player, wait = spot(school.gate, -16, 0), mp = spot(school.gate, -3, 3), bp = spot(school.gate, 1.5, 3.4);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Lunch Money', 'Monday, a quarter to three');
  await phone(g, PRINCIPAL, 'Mr. Bellacosta? Our Lady of the Bay. We found betting slips in eleven lunch boxes this morning. Horses. Every slip is initialled "B.B."');
  await phone(g, TONY, 'B.B. Could be anybody. Could be a Bobby.');
  await phone(g, PRINCIPAL, 'We have no Bobby. School is out at three. I would like a word at the gate before he goes home.');
  g.hud.card();
  const wagon = propCar(g, school.gate, EAST, WAGON, 'suv'), principal = actor(g, 'principal', mp, toward(mp, wait));
  await reach(g, wait, '<b>Drive</b> to <b>Our Lady of the Bay</b>. Park up the street from the gate.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  frame(g, p.pos, mp, { dist: 4.6 });
  await talk(g, [
    [PRINCIPAL, 'Two dollars to win, a dollar each way. Eleven children, the same three horses. The handwriting on the slips is beautiful. We have been trying to teach him that for years.', principal],
    [TONY, 'He is thirteen. Where does a thirteen-year-old get horses?'],
    [PRINCIPAL, 'I hoped you would tell me. And Mr. Bellacosta: that car by the gate is not anybody\'s mother.', principal],
  ]);
  const aj = actor(g, 'aj', bp, toward(bp, school.gate));
  g.cam.fixed = null;
  walkTo(g, aj, [school.gate], 1.4).catch(() => {});
  await say(g, '', 'Benny came out of the gate with his bag on one shoulder, looked both ways like a grown man, and got into the front of a green station wagon.', 3.8);
  await cut(g, () => { aj.walking = null; dismiss(g, aj, principal); g.cam.fixed = null; }, 0.5);
  p.locked = false;
  for (let tries = 0; ; tries++) {
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    dispatch(g, wagon, school.gate, park.kerb, 9);
    if (await tail(g, wagon, park.kerb, '<b>Follow</b> the green station wagon, and don\'t lose it. Not too close: Benny knows your car.')) break;
    if (tries >= 1) { await say(g, TONY, 'Gone. Fine. A man who gives children horses gives them in the park. They always go to the park.', 3.4); break; }
    p.locked = true;
    await say(g, '', 'Gone. Nico went back to the gate, and so did the wagon: Benny had left his lunch box on the wall.', 3);
    await cut(g, () => { atWheel(g, wait); wagon.nav = null; wagon.pos.set(school.gate.x, 0, school.gate.z); wagon.heading = EAST; wagon.speed = 0; wagon.sync?.(); });
    p.locked = false;
  }
  p.locked = true;
  if (p.car) p.car.speed = 0;
  wagon.nav = null; wagon.speed = 0;
  await say(g, '', 'The park. The man from the wagon walked Benny to the pond and gave him a newspaper folded open at the races, the way you give a boy a comic.', 4);
  await say(g, TONY, 'Thirteen. He is thirteen, and somebody is giving him a form guide.', 3);
  await cut(g, () => { g.removeCar(wagon); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. The Form Guide ----------
// A father cannot ask his son what he is doing without the son lying. He can listen. The picture is how Augie names the man.

async function formGuide(g) {
  const { park } = g.places, p = g.player, bench = park.bench, bp = spot(bench, 0, 1.2), hp = spot(bench, 1.4, 1.2);
  const overheard = [
    [HOLLIS, 'Tuesday at the coast track. Number four, Velvet Ankle. Mr. Kilbane says she cannot lose. Mr. Kilbane is never wrong.'],
    [AJ, 'He was wrong about the last three. Theo lost a whole week of lunches on Dutch Admiral.'],
    [HOLLIS, 'That is the game, kid. You write the slips, you bring me the money, the money goes in the tin. Ten cents in the dollar is yours.'],
    [AJ, 'My dad would say ten cents is an insult. My dad would say twenty.'],
  ];

  await g.wait(1);
  g.setNight(0);
  g.hud.card('The Form Guide', 'Tuesday, after school');
  await say(g, '', 'He told Gina he was going to the bank. He went to the park, and sat in the car with the engine off, like a man waiting for his own son.', 3.8);
  g.hud.card();
  const aj = actor(g, 'aj', bp, toward(bp, hp)), hollis = actor(g, 'trucker', hp, toward(hp, bp));
  await reach(g, park.kerb, '<b>Drive</b> to the <b>park</b>. Benny is on the bench by the pond.', { r: 8 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  await say(g, '', 'On the bench by the pond: Benny, and the man from the wagon, with a racing paper between them like a chessboard.', 3.6);
  p.locked = false;
  // Close enough to hear, not so close the boy looks round. Benny is red on the radar; his radius is how near is too near.
  const blip = { x: bp.x, z: bp.z, color: '#ff3b4a', r: 4 };
  g.blips.push(blip);
  for (let tries = 0; ; tries++) {
    let heard = 0, free = 0, last = g.time, seen = false, line = -1;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last), d = Math.hypot(p.pos.x - bp.x, p.pos.z - bp.z), close = !p.car && d < 12; // (12 m: the pilot keeps 9.5 m from a watcher)
      last = g.time;
      if (!p.locked && !g.paused) { free += dt; if (close) heard += dt; }
      seen = !p.car && d < 4;
      const k = Math.floor(heard / 4);
      if (close && k !== line && overheard[k]) { line = k; g.hud.subtitle(...overheard[k]); }
      g.eavesdrop = { near: close, seen, radius: 12, meter: Math.min(1, heard / 16) };
      const pips = Math.round(Math.min(1, heard / 16) * 8);
      g.hud.objective(`<b>Walk</b> close enough to hear them, on foot, but keep away from Benny: don't let him see you. &nbsp; <b>${'▮'.repeat(pips)}${'▯'.repeat(8 - pips)}</b>`);
      return seen || heard >= 16 || free > 90; // (90 s and he has heard enough: the bot is not left standing in the park)
    });
    g.hud.objective();
    g.hud.subtitle();
    if (!seen || tries >= 2) break;
    p.locked = true;
    await fade(g, 1, 0.6);
    await say(g, '', 'Benny started to look round. Nico became very interested in a duck, and followed the duck all the way back to the car.', 3.4);
    place(g, park.kerb, toward(park.kerb, bp));
    await fade(g, 0, 0.6);
    p.locked = false;
  }
  g.eavesdrop = null;
  g.blips.splice(g.blips.indexOf(blip), 1);
  p.locked = true;
  hollis.play?.('interact', 'idle');
  await say(g, '', 'Benny counted out a stack of dollar bills. The man put them in a biscuit tin with a little terrier on the lid.', 3.6);
  await photograph(g, hollis, 'the man with the form guide', spot(p.pos, 0, 0));
  g.cam.fixed = null;
  await cut(g, () => { dismiss(g, aj, hollis); g.cam.fixed = null; });
  await say(g, '', 'Augie looked at the picture for about a second.', 2.4);
  await phone(g, PAULIE, 'Hollis Grebe. He touts for Dusty Kilbane, who used to sell by that same pond. Kilbane went straight, he says. Horses are straight, he says.');
  await say(g, TONY, 'My son is working for Dusty Kilbane. For ten cents in the dollar.', 3);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Like Father ----------
// Benny copied Marco's scheme in miniature, and copied Nico. Family (talk to the boy) or business (the man) is decided here.

async function likeFather(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Like Father', "Wednesday, four o'clock");
  await say(g, '', 'He had the slips in his pocket. Eleven of them. He had read them all twice, and the handwriting was very good.');
  g.hud.card();
  await toMelfi(g, "Wednesday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [TONY, 'My son is running a book at his school. Lunch money. Horses. He keeps very neat records.'],
    [MELFI, 'How do you feel about that?'],
    [TONY, 'Proud. And then sick. And then proud again, which makes me sicker.'],
    [MELFI, 'Children copy what they admire. Sometimes the copy shows us the original more clearly than we would like.'],
    [TONY, 'There is a man who gives him the horses. I could talk to my son first. Or I could go and talk to the man, the way I talk to men.'],
    [MELFI, 'Which conversation are you more afraid of?'],
  ]);
  const son = await choose(g, 'Benny and the book', ['Calm: talk to Benny first, father to son (recommended)', 'Deal: go straight at the man with the biscuit tin']) === 0;
  (g.choices ??= {}).book = son ? 'son' : 'tout';
  await therapy(g, son ? [
    [TONY, 'The boy. In the car, on the way to school. Twenty minutes, nobody can walk out.'],
    [MELFI, 'You chose the place where he cannot leave.'],
    [TONY, 'It is where my father talked to me. It is the only place anybody in my family ever says anything.'],
  ] : [
    [TONY, 'The man. A grown man gives my kid a form guide, he answers to me, not my kid.'],
    [MELFI, 'And Benny?'],
    [TONY, 'Benny will hear about it. In this town everybody hears about it. That is a conversation too.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. Before the Bell ----------
// Calm: father and son in a car with a clock running, the only place Nico ever talks to Benny.
// Deal: a tout who runs is a tout who talks. Either way, the stakes are in a biscuit tin at the motor lodge.

async function beforeTheBell(g) {
  const { home, school, park } = g.places, p = g.player, son = g.choices?.book !== 'tout';

  await g.wait(1);
  g.setNight(0);
  if (son) {
    g.hud.card('Before the Bell', 'Thursday, twenty to nine');
    await say(g, '', 'Nico said he would drive Benny to school. Gina put the coffee pot down so slowly that it did not make a sound.', 3.6);
    g.hud.card();
    await reach(g, home.road, '<b>Drive</b> home. Benny is waiting by the drive.', { how: 'car', r: 7 });
    const aj = actor(g, 'aj', spot(home.drive, 2, 0), WEST), ride = follower(g, aj, { pace: 3 });
    if (!p.car) { g.hud.objective('Get in the <b>car</b> with Benny.'); await g.until(() => p.car); }
    p.locked = true;
    p.car.speed = 0;
    await say(g, '', 'Benny got in with his bag on his knees, and something flat inside his jacket, where a boy keeps a thing his mother must not find.', 3.8);
    await say(g, TONY, 'The bell is at nine. We have twenty minutes and one subject, and it is not the weather.', 3.2);
    p.locked = false;
    if (!await against(g, school.gate, '<b>Drive</b> Benny to <b>Our Lady of the Bay</b> before the bell.', 100, { r: 8 })) {
      await say(g, AJ, 'We are late. Mrs. Albright is going to look at me like a slip with bad handwriting.', 3.2);
      await reach(g, school.gate, '<b>Drive</b> to <b>Our Lady of the Bay</b>.', { how: 'car', r: 8 });
    }
    p.locked = true;
    ride.on = false;
    if (p.car) { p.car.speed = 0; g.leaveCar(); }
    const by = spot(p.pos, 1.6, 0);
    aj.group.position.set(by.x, groundAt(by.x, by.z), by.z); aj.group.visible = true; aj.set('idle');
    approach(g, aj, 1.7);
    frame(g, p.pos, aj.group.position, { dist: 4.2, height: 1.3, lift: 0.9 });
    await talk(g, [
      [AJ, 'Is this about the horses? It is about the horses. Mom found a slip. Mom finds everything.', aj],
      [TONY, 'Mrs. Albright found eleven. Where does a kid get a man with a station wagon, Benny?', p],
      [AJ, 'He found me. After Sleepy Biscotti. He said I had an eye. He said you would be proud.', aj],
      [TONY, '...Give me the book.', p],
      [AJ, 'The money is not in it. Mr. Grebe keeps it in a biscuit tin in the back of his wagon, at the motor lodge. Saturday it all goes on one race. Mr. Kilbane\'s man walks up and down next to it.', aj],
    ]);
    await handover(g, aj, { hex: 0x2f56c8 });
    await say(g, TONY, 'Go to class. And Benny: the handwriting is very nice. Do not tell your mother I said so.', 3.4);
    await cut(g, () => { dismiss(g, aj); g.cam.fixed = null; });
  } else {
    const hp = spot(park.bench, 1.4, 1.2);
    g.hud.card('Before the Bell', 'Thursday, a quarter to nine');
    await say(g, '', 'Hollis Grebe was at the pond before school, waiting for the boys who bring him the slips. Nico meant to get there before the boys did.', 3.8);
    g.hud.card();
    const hollis = actor(g, 'trucker', hp, toward(hp, park.kerb));
    await reach(g, park.kerb, '<b>Drive</b> to the <b>park</b> before the boys get there.', { r: 8 });
    p.locked = true;
    if (p.car) p.car.speed = 0;
    await say(g, HOLLIS, 'That car. That is the kid\'s father\'s car. Nobody said the father had a car!', 2.6);
    fistsOnly(g, true);
    g.noHeat = true;
    const runner = g.addNpc(hollis, { health: 500, ai: 'flee', cash: 0, stays: true });
    runner.threat = p.pos.clone();
    const found = quarry(g, runner);
    p.locked = false;
    g.hud.objective('<b>Chase down</b> Hollis Grebe: he ran with the form guide. Follow the <b>yellow arrow</b>.');
    // A tout is no sprinter: boxed in, or out of breath, he gives up once Nico is on him (as Dario did at Mancuso's).
    let mark = { x: runner.pos.x, z: runner.pos.z }, still = g.time;
    const t0 = g.time;
    await g.until(() => {
      const near = Math.hypot(runner.pos.x - p.pos.x, runner.pos.z - p.pos.z);
      if (Math.hypot(runner.pos.x - mark.x, runner.pos.z - mark.z) > 1.5) { mark = { x: runner.pos.x, z: runner.pos.z }; still = g.time; }
      return runner.health < 500 || (!p.car && near < 2.5) || (near < 12 && g.time - still > 5) || (near < 30 && g.time - t0 > 100);
    });
    found();
    g.hud.objective();
    g.removeNpc(hollis);
    fistsOnly(g, false);
    p.locked = true;
    if (p.car) { p.car.speed = 0; g.leaveCar(); }
    approach(g, hollis, 1.2);
    frame(g, p.pos, hollis.group.position, { dist: 4.2, height: 1.3, lift: 0.5 });
    await talk(g, [
      [HOLLIS, 'Okay! Okay! I am a tout, I am not a runner! Look at my shoes!', hollis],
      [TONY, 'You gave my son a form guide. He is thirteen.', p],
      [HOLLIS, 'He has an eye, Mr. Bellacosta! Sleepy Biscotti! Nobody picks Sleepy Biscotti! Mr. Kilbane said a kid with an eye like that brings in the whole school.', hollis],
      [TONY, 'Where is the money?', p],
      [HOLLIS, 'A biscuit tin, in the back of my wagon, at the motor lodge. Saturday it all goes on one race. Mr. Kilbane\'s man walks up and down next to it.', hollis],
    ]);
    await handover(g, hollis, { hex: 0xc8a23c });
    g.cam.fixed = null;
    await say(g, TONY, 'The key to the back of the wagon. Now go and tell Kilbane you lost it in the pond.', 3.2);
    await cut(g, () => { dismiss(g, hollis); g.cam.fixed = null; });
    g.noHeat = false;
    g.pardon();
  }
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. The Biscuit Tin ----------
// The money is the kids'. Taking it back quietly, before Saturday's race, leaves Kilbane nothing to bargain with.

async function biscuitTin(g) {
  const { motel } = g.places, p = g.player, mway = kerbWay(motel.kerb, motel.office);
  const stop = mway(10), park = mway(32), lp = mway(-7, -3), turn = mway(-1, -3), seat = mway(10, -2.2);

  await g.wait(1);
  g.setNight(1);
  g.hud.card('The Biscuit Tin', 'The motor lodge, Friday night');
  await say(g, '', 'The green wagon was parked outside the office with a blanket over something in the back. Kilbane\'s man walked the pavement with a sandwich, guarding eleven children\'s lunches.', 4);
  g.hud.card();
  const wagon = propCar(g, stop, motel.kerb.h, WAGON, 'suv'), look = extraAt(g, lp, toward(lp, turn));
  await reach(g, park, '<b>Drive</b> to the <b>motor lodge</b>. Park up the street from the green wagon.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  // The same beat as The Back of the Van: the wagon is 11 m past the end of his walk (the pilot keeps 9.5 m from a watcher).
  const walk = beat(g, look, [lp, turn], { r: 5, speed: 1.3 });
  const from = { x: p.pos.x, z: p.pos.z };
  let out = false; // the last try: he goes in for another sandwich, and the pavement is empty
  const lunch = () => { out = true; walk.on = false; look.group.visible = false; };
  for (let tries = 0; !out; tries++) {
    walk.seen = false;
    p.locked = false;
    const m = g.addMarker(seat.x, seat.z, 1.5);
    g.hud.objective('Get to the <b>green wagon</b> on foot without being seen. Keep away from <b>Kilbane\'s man</b>: he is red on the radar.');
    let best = Infinity, still = 0, last = g.time;
    await g.until(() => {
      const d = Math.hypot(p.pos.x - seat.x, p.pos.z - seat.z), dt = Math.min(0.1, g.time - last);
      last = g.time;
      if (d < best - 1) { best = d; still = 0; } else if (!p.locked && !g.paused) still += dt;
      return still > 90 || walk.seen || (near(p.pos, seat, 1.9) && !p.car);
    });
    g.removeMarker(m);
    g.hud.objective();
    if (!walk.seen && still <= 90) break;
    if (!walk.seen) { await cut(g, lunch); break; } // ninety seconds getting no nearer: he goes in for another sandwich
    p.locked = true;
    await say(g, 'Lookout', 'Hey! That wagon is spoken for, pal!', 2.2);
    await fade(g, 1, 0.8);
    await say(g, '', 'Nico said he thought it was his brother-in-law\'s. The lookout said everybody\'s brother-in-law has a green wagon. Nico walked back up the street and waited.', 3.6);
    place(g, from, toward(from, stop));
    walk.reset();
    if (tries >= 1) lunch();
    await fade(g, 0, 0.8);
  }
  if (out) {
    p.locked = false;
    await reach(g, seat, 'Kilbane\'s man went in for another sandwich. Get to the <b>green wagon</b> now.', { r: 1.5, how: 'foot' });
  }
  walk.on = false;
  p.locked = true;
  p.heading = toward(p.pos, stop);
  p.human.play('interact', 'idle');
  { let held = 0, last = g.time;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last); last = g.time;
      held = g.keys.KeyF ? held + dt : Math.max(0, held - dt * 0.35);
      if (g.consume('KeyF')) held += 0.5;
      const pips = Math.min(8, Math.floor(held / 2.4 * 8));
      g.hud.objective(`Open the back of the wagon quietly: press <b>F</b> and hold it. &nbsp; <b>${'▮'.repeat(pips)}${'▯'.repeat(8 - pips)}</b>`);
      return held >= 2.4;
    });
    g.hud.objective(); }
  g.sfx?.carDoor();
  await say(g, '', 'Under the blanket: a biscuit tin with a little terrier on the lid, heavy with dollar bills, and a list of eleven names in Benny\'s best handwriting.', 3.8);
  await handover(g, null, { from: { x: seat.x, z: seat.z }, hex: 0xc0c4c8 });
  p.locked = false;
  await reach(g, park, '<b>Walk</b> back to your car, quietly.', { r: 3, how: 'foot' });
  p.locked = true;
  await say(g, 'Lookout', 'Hey! The blanket! Where is the tin? MR. KILBANE!', 2.4);
  await cut(g, () => { dismiss(g, look); g.removeCar(wagon); }, 0.5);
  p.locked = false;
  await shake(g, '<b>Lose the</b> grey sedan before it follows you home with the tin.', { color: GREY });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, TONY, 'Eleven lunches, in a tin with a dog on it. The things I do for this family.', 3.2);
  g.pardon();
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. Sleepy Biscotti ----------
// The table settles the rival, which is business. The kitchen settles the son, which is family. Gina has the last word.

async function sleepyBiscotti(g) {
  const { bing } = g.places, p = g.player, son = g.choices?.book !== 'tout';

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Sleepy Biscotti', 'Saturday night');
  await phone(g, JUNIOR, 'Nico. Dusty Kilbane rang me. Me! Somebody took a biscuit tin off him, and he would like it back, with an apology. The Pelican, tonight. I said I would bring the biscuits.');
  g.hud.card();
  await reach(g, bing.park, '<b>Drive</b> to the <b>Pink Pelican</b>. Uncle Sergio is hearing Kilbane out.', { r: 7 });
  await bingRoom(g, 'tableCam', room => {
    const sit = (look, n) => actor(g, look, room.seats[n], room.seats[n].h, 'sit');
    return { tony: sit('tony', 5), junior: sit('junior', 0), rusty: sit('rusty', 1), hollis: sit('trucker', 2), augie: sit('paulie', 4) };
  }, async cast => {
    await say(g, '', 'The biscuit tin sat in the middle of the table with the terrier facing Kilbane. Augie had turned it that way on purpose.', 3.4);
    await talk(g, [
      [RUSTY, 'That money was bet, fair and square. Tonight it was going on a horse. If the horse wins, the kids win. That is business.', cast.rusty],
      [JUNIOR, 'Children\'s lunch money, Dusty. In my day we took it off grown men, like gentlemen.', cast.junior],
      [HOLLIS, son ? 'The kid gave his father the book. His own father. I never had a chance.' : 'He chased me round a pond. In front of the ducks. I had a reputation with those ducks.', cast.hollis],
    ]);
    const a = await choose(g, 'What does Nico ask for?', ['Respect: every dollar goes back to the kids, and Kilbane stays away from schools (recommended)', 'Deal: Kilbane keeps his horses, and pays Nico for the streets they run on']);
    await talk(g, a === 0 ? [
      [TONY, 'Every dollar goes back to the child it came from. You stay a mile from every school in Port Paloma. And you pay for the tin.', cast.tony],
      [RUSTY, 'Pay for the... it is my tin!', cast.rusty],
      [JUNIOR, 'It was your tin, Dusty. Tenses matter.', cast.junior],
    ] : [
      [TONY, 'The kids get their lunches back. I am not an animal. You keep your horses, and on the first of the month Augie comes round for my end of the streets they run on.', cast.tony],
      [RUSTY, 'That is... that is fair, actually. Why does fair feel worse?', cast.rusty],
      [JUNIOR, 'Because it is business, Dusty. Business always feels worse.', cast.junior],
    ]);
    const b = await choose(g, 'Hollis Grebe looks at Nico', ["Calm: he works the counter at Mancuso's, where Augie can see him (recommended)", 'Send him up the coast, to the bakery with the bicycle']);
    await talk(g, b === 0 ? [
      [TONY, 'Hollis works the counter at Mancuso\'s. Six in the morning, where Augie can see him.', cast.tony],
      [PAULIE, 'Can he slice?', cast.augie],
      [HOLLIS, 'I can learn to slice. I am very good with my hands. Tins, mostly.', cast.hollis],
    ] : [
      [TONY, 'There is a bakery up the coast with a bicycle and a vacancy. Tell them Nico sent you.', cast.tony],
      [HOLLIS, 'The one with the nephew? I heard about the nephew.', cast.hollis],
      [JUNIOR, 'Everybody heard about the nephew.', cast.junior],
    ]);
  });
  // Home, late. The tin is on the kitchen table, and so are eleven envelopes.
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    aj: actor(g, 'aj', roomSpot(q, -4, 0.6), NORTH),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'Eleven envelopes. I wrote the names on them myself. Theo, Wendell, the little Ortega girl...', cast.carmela],
      [AJ, 'I can give them back on Monday. I will say it was a mistake.', cast.aj],
      [CARMELA, 'It was not a mistake. A mistake is a wrong sum. This was a business.', cast.carmela],
    ]);
    const d = await choose(g, 'How does Benny give the money back?', ['Calm: Benny takes every envelope round himself, and says sorry at every door (recommended)', 'Nico gives it back for him, quietly, at the school gate']);
    await talk(g, d === 0 ? [
      [TONY, 'He takes them round himself. Every door. He says sorry to every mother, and he does not say the word "odds".', cast.tony],
      [AJ, 'Even the Ortegas? Mrs. Ortega yells.', cast.aj],
      [CARMELA, 'Especially the Ortegas.', cast.carmela],
    ] : [
      [TONY, 'I give it back at the gate on Monday. Quietly. Nobody needs a scene.', cast.tony],
      [CARMELA, 'Quietly. Everything in this house is quietly. Just once I would like one of my men to say sorry out loud.', cast.carmela],
    ]);
    await talk(g, [
      [AJ, 'Dad? Sleepy Biscotti ran today. It was on the radio. He came last. He stopped to eat a flower.', cast.aj],
      [TONY, 'Good. Remember that horse, Benny. That is the only tip I am ever giving you.', cast.tony],
    ]);
  }, { night: 1 });
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode twenty complete', 5000);
}

// ========== Episode 21: Each Way ==========
// Dusty Kilbane lost a biscuit tin at the Pelican table, and three weeks later he pays early, with a smile. Somebody new
// is looking after him, in a brown sedan. Every line is written for the game.

const MAROON = 0x6a2230;

// ---------- 1. Paid Early ----------
// A beaten man who pays early has found a new friend. Nico follows rather than asks: he has to know who the friend is first.

async function paidEarly(g) {
  const { satriale, motel } = g.places, p = g.player, sway = kerbWay(satriale.kerb, satriale.door), mway = kerbWay(motel.kerb, motel.office);
  const ap = sway(3, -2.4), dp = sway(0.5, -2.4), lot = sway(-8), watch = sway(-20), stop = mway(10), park = mway(32), kp = mway(6, -3), fp = mway(7.4, -3);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Paid Early', 'The twenty-ninth, a Monday');
  await phone(g, PAULIE, 'Nico. Dusty Kilbane just paid me. Everything he owes from the table, to the dollar.');
  await phone(g, TONY, 'So he paid. That is what paying is.');
  await phone(g, PAULIE, 'On the twenty-ninth, Nico. Two days early. And he smiled, and he said "give Nico my best". Nobody gives you their best. He is still outside, eating my olives.');
  g.hud.card();
  const coupe = propCar(g, lot, satriale.kerb.h, MAROON, 'coupe'), augie = actor(g, 'paulie', ap, toward(ap, dp)), dusty = actor(g, 'rusty', dp, toward(dp, ap));
  await reach(g, watch, '<b>Drive</b> to <b>Mancuso\'s</b>. Park up the street: Kilbane must not see you.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  frame(g, p.pos, dp, { dist: 4.6 });
  await talk(g, [
    [RUSTY, 'Lovely olives, Augie. Lovely shop. Lovely day. Tell Nico I said so.', dusty],
    [PAULIE, 'You told me. Twice.', augie],
    [RUSTY, 'Then tell him three times. A man likes to be thought of.', dusty],
  ]);
  g.cam.fixed = null;
  walkTo(g, dusty, [lot], 1.4).catch(() => {});
  await say(g, '', 'Kilbane walked to a maroon coupe, whistling. Three weeks ago at the Pelican he could not whistle. He could barely breathe.', 3.6);
  await cut(g, () => { dusty.walking = null; dismiss(g, dusty, augie); g.cam.fixed = null; }, 0.5);
  p.locked = false;
  for (let tries = 0; ; tries++) {
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    dispatch(g, coupe, coupe.pos, motel.kerb, 9);
    if (await tail(g, coupe, motel.kerb, '<b>Follow</b> the maroon coupe, and don\'t lose it. Not too close: Kilbane knows your car.')) break;
    if (tries >= 1) { await say(g, TONY, 'Gone. Fine. A man like Kilbane has one place to go in the afternoon: the motor lodge.', 3.4); break; }
    p.locked = true;
    await say(g, '', 'Gone. Nico went back to Mancuso\'s, and so did the coupe: Kilbane had forgotten his olives.', 3);
    await cut(g, () => { atWheel(g, watch); coupe.nav = null; coupe.pos.set(lot.x, 0, lot.z); coupe.heading = satriale.kerb.h; coupe.speed = 0; coupe.sync?.(); });
    p.locked = false;
  }
  p.locked = true;
  const sedan = propCar(g, mway(-6), motel.kerb.h, BROWN), kil = actor(g, 'rusty', kp, toward(kp, fp)), agent = actor(g, 'agent', fp, toward(fp, kp));
  await cut(g, () => { coupe.nav = null; coupe.pos.set(stop.x, 0, stop.z); coupe.heading = motel.kerb.h; coupe.speed = 0; coupe.sync?.(); atWheel(g, park); g.cam.fixed = null; });
  await say(g, '', 'The motor lodge. A brown sedan outside the office, and a man in a raincoat who got out of it to shake Kilbane\'s hand like an old friend.', 3.8);
  await photograph(g, kil, 'Kilbane and the man in the raincoat', spot(p.pos, 0, 0));
  g.cam.fixed = null;
  await say(g, TONY, 'A brown sedan. I know that brown sedan. Everybody in Port Paloma knows that brown sedan.', 3.2);
  await cut(g, () => { dismiss(g, kil, agent); g.removeCar(coupe); g.removeCar(sedan); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. Asking Around ----------
// The oldest fear in the business. Before he accuses anybody, Nico finds out what Kilbane wanted to know.

async function askingAround(g) {
  const { pawn, bodyshop, bar } = g.places, p = g.player, ways = [pawn, bodyshop, bar].map(s => kerbWay(s.kerb, s.door));
  // What Kilbane asked at each stop. A look of null is a passer-by; a line with no third entry is Nico's.
  const stops = [
    [null, 'Pawnbroker', [
      ['Pawnbroker', 'Kilbane? He came in to sell a watch, and then he did not sell the watch. He asked which nights you play cards.', 1],
      [TONY, 'And you said?'],
      ['Pawnbroker', 'I said you do not play cards, you win them. He wrote it down. Who writes that down?', 1],
    ]],
    ['pussy', PUSSY, [
      [PUSSY, 'He brought the coupe in for a tyre. While I was under it he asked where your uncle sits at the Pelican. Which chair.', 1],
      [TONY, 'Which chair.'],
      [PUSSY, 'I said the one with the cushion. I did not think. It is a famous cushion.', 1],
    ]],
    [null, 'Barman', [
      ['Barman', 'Dusty sat right there on Thursday with a little notebook, very polite. Who came in with who, and who left first.', 1],
      [TONY, 'Did he drink?'],
      ['Barman', 'Lemonade. Four lemonades. A man who drinks lemonade in a bar is working.', 1],
    ]],
  ];

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Asking Around', 'Tuesday');
  await phone(g, PAULIE, 'I showed the picture to a fella who knows. The raincoat is Pembrook. The government. The same one who used to meet the baker\'s nephew on the pier.');
  await phone(g, TONY, 'So Kilbane is talking.');
  await phone(g, PAULIE, 'Or he is buying the man a coffee. It is a free country. Mostly.');
  g.hud.card();
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  await rounds(g, ways.map(w => w(0)), '<b>Drive</b> round and ask what Kilbane has been asking about you: the <b>pawnbroker</b>, Mo\'s <b>body shop</b>, the <b>bar</b>.', async k => {
    const [look, , lines] = stops[k], at = ways[k](3, -2.4), who = look ? actor(g, look, at, toward(at, p.pos)) : extraAt(g, at, toward(at, p.pos));
    p.locked = true;
    if (p.car) p.car.speed = 0;
    frame(g, p.pos, at, { dist: 4.6 });
    await talk(g, lines.map(([name, text, them]) => [name, text, them ? who : null]));
    who.play?.('interact', 'idle');
    g.cam.fixed = null;
    dismiss(g, who);
    p.locked = false;
  }, { r: 6 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'Which nights. Which chair. Who leaves first. Not one question about horses. Kilbane was drawing a picture of the Pelican, and somebody had asked him to.', 4);
  await say(g, TONY, 'He lost a biscuit tin at that table. Now he wants to know where everybody sits at it.', 3);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Win or Place ----------
// Kilbane bets each way, on the fed and on Nico. Whether Nico asks him (family manners) or frightens him (business) is decided here.

async function winOrPlace(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Win or Place', "Wednesday, four o'clock");
  await say(g, '', 'In the waiting room he counted the chairs, and who would sit in which, and who would leave first. Then he stopped, because it was making him feel sick.');
  g.hud.card();
  await toMelfi(g, "Wednesday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [TONY, 'A man I beat at a table is having coffee with the government. He asks people which chair my uncle sits in.'],
    [MELFI, 'You beat him. How did that feel?'],
    [TONY, 'Good. For a week. Then he paid me early, and smiled, and now it feels like a bill.'],
    [MELFI, 'You think he is betting against you.'],
    [TONY, 'A man like that bets each way. Win or place. He is with me if I win, and with them if I do not.'],
    [MELFI, 'And which way will you bet on him? Will you ask him, or frighten him?'],
  ]);
  const ask = await choose(g, 'Dusty Kilbane and the raincoat', ['Calm: ask him straight, on a walk round the pond (recommended)', 'Deal: frighten him, and see which way he runs']) === 0;
  (g.choices ??= {}).dusty = ask ? 'ask' : 'scare';
  await therapy(g, ask ? [
    [TONY, 'I ask him. Slowly, walking. A man walking beside you cannot look you in the eye, so he cannot lie for long.'],
    [MELFI, 'That is a very particular theory of honesty.'],
    [TONY, 'It works on my uncle. It worked on my father. It works on ducks.'],
  ] : [
    [TONY, 'I frighten him. A frightened man runs, and where he runs to tells you who his friends are.'],
    [MELFI, 'And if he runs to the man in the raincoat?'],
    [TONY, 'Then I know. Knowing is cheaper than wondering. Wondering keeps me up.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. Round the Pond ----------
// Calm: a slow walk, the way old men talk business. Deal: a man who runs has something to say.
// Either way, Kilbane sells the fed a notebook at Bean Scene every Friday.

async function roundThePond(g) {
  const { park } = g.places, p = g.player, ask = g.choices?.dusty !== 'scare', bench = park.bench, pond = park.pond;

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Round the Pond', 'Thursday morning');
  if (ask) {
    await say(g, '', 'Kilbane still came to the pond every morning, to feed the ducks the crusts off his sandwiches. Nico brought crusts of his own.', 3.6);
    g.hud.card();
    const dusty = actor(g, 'rusty', spot(bench, 0, 0.2), SOUTH, 'sit');
    await reach(g, park.kerb, '<b>Drive</b> to the <b>park</b>.');
    await reach(g, spot(bench, 1.8, 1.6), 'Kilbane is on the <b>bench</b> by the pond.', { r: 1.6, how: 'foot' });
    p.locked = true;
    p.heading = toward(p.pos, dusty.group.position);
    frame(g, p.pos, dusty.group.position, { dist: 4.4 });
    await talk(g, [
      [RUSTY, 'Nico. Sit, sit. Or walk? You look like a man who wants to walk.', dusty],
      [TONY, 'Walk with me, Dusty. Bring the crusts.', p],
    ]);
    g.cam.fixed = null;
    dusty.set('idle');
    dusty.group.position.set(bench.x + 0.6, groundAt(bench.x, bench.z), bench.z + 1.4);
    const walk = follower(g, dusty, { gap: 1.5, pace: 2.6, runs: false });
    walk.pos.copy(dusty.group.position);
    p.locked = false;
    // Three stretches of path, and what gets said on each.
    const legs = [
      [spot(pond, 11.5, 4), [[TONY, 'You paid early. You asked Mo about my uncle\'s cushion. You drink lemonade in bars.'], [RUSTY, 'A man can like lemonade.'], [TONY, 'Not four.']]],
      [spot(pond, 2, 12), [[RUSTY, 'Okay. Okay. The raincoat. He came to me after the table. He said a man who loses a tin might want to talk.'], [TONY, 'And you talked.'], [RUSTY, 'I talked about weather! Chairs! He pays forty dollars a week for a notebook. I give him weather and chairs.']]],
      [spot(pond, -11.5, 3), [[TONY, 'Where is this notebook?'], [RUSTY, 'In the glove box of my coupe. Friday, at Bean Scene, the second cup of coffee. I swear on the ducks, Nico, it is nothing.'], [TONY, 'Then you will not mind if nothing changes.']]],
    ];
    for (const [at, lines] of legs) {
      await reach(g, at, '<b>Walk</b> round the <b>pond</b> with Kilbane. Let him talk.', { r: 2.2, how: 'foot' });
      for (const [who, text] of lines) await say(g, who, text);
    }
    p.locked = true;
    walk.stay = true;
    dusty.group.rotation.y = toward(dusty.group.position, p.pos);
    frame(g, p.pos, dusty.group.position, { dist: 4.4 });
    await say(g, '', 'Kilbane threw the last crust, and the ducks fought over it. He watched them as if they were the ones who might report him.', 3.6);
    await cut(g, () => { walk.on = false; dismiss(g, dusty); g.cam.fixed = null; });
  } else {
    const coupe = propCar(g, spot(park.kerb, 0, -9), park.kerb.h, MAROON, 'coupe');
    await say(g, '', 'Kilbane fed the ducks at the pond every morning, with his coupe at the kerb and the keys in it. Nico did not bring crusts.', 3.6);
    g.hud.card();
    await reach(g, park.kerb, '<b>Drive</b> to the <b>park</b>. Let Kilbane see you coming.', { how: 'car', r: 10 });
    p.locked = true;
    if (p.car) p.car.speed = 0;
    await say(g, '', 'Kilbane saw the car, dropped the bag of crusts, and ran for the coupe. The ducks had the best morning of their lives.', 3.6);
    p.locked = false;
    g.noHeat = true;
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    await runDown(g, coupe, '<b>Stop the</b> maroon coupe: ram it, or block its way.', { speed: 13 });
    p.locked = true;
    if (p.car) { p.car.speed = 0; g.leaveCar(); }
    const side = { x: coupe.pos.x + Math.cos(coupe.heading) * 1.9, z: coupe.pos.z - Math.sin(coupe.heading) * 1.9 }, dusty = actor(g, 'rusty', side, toward(side, p.pos));
    g.sfx?.carDoor();
    approach(g, dusty, 1.7);
    frame(g, p.pos, dusty.group.position, { dist: 4.2 });
    await talk(g, [
      [RUSTY, 'My coupe! I just had a tyre put on it! Mo did it!', dusty],
      [TONY, 'You ran, Dusty. Which way were you running? Who to?', p],
      [RUSTY, 'Away! From you! That is the only direction I had! Okay. The raincoat. He pays forty dollars a week for a notebook. Weather. Chairs. Nothing.', dusty],
      [TONY, 'Where is it?', p],
      [RUSTY, 'In the glove box. Friday, at Bean Scene, the second cup of coffee. Please do not ram me on a Friday.', dusty],
    ]);
    g.cam.fixed = null;
    await cut(g, () => { dismiss(g, dusty); g.removeCar(coupe); g.cam.fixed = null; });
    g.noHeat = false;
    g.pardon();
  }
  await say(g, TONY, 'Weather and chairs. Every Friday. I would like to read that weather report before the government does.', 3.4);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. Two Notebooks ----------
// Killing a talker brings more raincoats; changing what he says is quieter. The clock is Pembrook's coffee.

async function twoNotebooks(g) {
  const { cafe } = g.places, p = g.player, way = kerbWay(cafe.kerb, cafe.door);
  const tp = way(-2, -3), kp = way(-3.2, -3), stop = way(12), seat = way(12, -2.2), watch = way(34), NEED = 120;

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Two Notebooks', 'Friday, eight in the morning');
  await say(g, '', 'Augie had sat up half the night writing a notebook of his own, in a very fair copy of Kilbane\'s hand. Nico had it in his inside pocket.', 3.8);
  g.hud.card();
  const coupe = propCar(g, stop, cafe.kerb.h, MAROON, 'coupe'), agent = actor(g, 'agent', tp, toward(tp, kp)), dusty = actor(g, 'rusty', kp, toward(kp, tp));
  await reach(g, watch, '<b>Drive</b> to <b>Bean Scene</b>. Park up the street from the maroon coupe.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  await say(g, '', 'At the pavement counter: Kilbane and Pembrook, two coffees, and a plate of biscotti nobody had asked for. The notebook stays in the glove box until the second cup.', 4);
  // Pembrook is red on the radar at the counter; the coupe's door is 14 m from him (the pilot keeps 9.5 m from a watcher).
  const blip = { x: tp.x, z: tp.z, color: '#ff3b4a', r: 7 };
  g.blips.push(blip);
  const from = { x: p.pos.x, z: p.pos.z };
  for (let tries = 0; ; tries++) {
    p.locked = false;
    const m = g.addMarker(seat.x, seat.z, 1.5);
    let free = 0, last = g.time, seen = false;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last);
      last = g.time;
      if (!p.locked && !g.paused) free += dt;
      seen = !p.car && near(p.pos, tp, 7);
      g.hud.objective(`Get to the <b>maroon coupe</b> on foot without being seen, before Pembrook finishes his coffee. Keep away from <b>Pembrook</b>: he is red on the radar. &nbsp; <b>${clock(Math.max(0, Math.ceil(NEED - free)))}</b>`);
      return seen || free >= NEED || (near(p.pos, seat, 1.9) && !p.car);
    });
    g.removeMarker(m);
    g.hud.objective();
    if (!seen && free < NEED) break;
    p.locked = true;
    await fade(g, 1, 0.8);
    await say(g, '', seen
      ? 'Pembrook looked up from his biscotti. Nico became a man reading the menu in the window, read all of it, and walked back up the street.'
      : 'Pembrook finished his coffee, and Kilbane ordered two more, because he was paying with the government\'s forty dollars.', 3.6);
    place(g, from, toward(from, stop));
    const out = tries >= 1; // the last try: they go in to pay, and the pavement is empty
    if (out) { agent.group.visible = false; dusty.group.visible = false; g.blips.splice(g.blips.indexOf(blip), 1); }
    await fade(g, 0, 0.8);
    if (out) {
      p.locked = false;
      await reach(g, seat, 'They went in to pay. Get to the <b>maroon coupe</b> now.', { r: 1.5, how: 'foot' });
      break;
    }
  }
  if (g.blips.includes(blip)) g.blips.splice(g.blips.indexOf(blip), 1);
  p.locked = true;
  p.heading = toward(p.pos, stop);
  p.human.play('interact', 'idle');
  { let held = 0, last = g.time;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last); last = g.time;
      held = g.keys.KeyF ? held + dt : Math.max(0, held - dt * 0.35);
      if (g.consume('KeyF')) held += 0.5;
      const pips = Math.min(8, Math.floor(held / 2.4 * 8));
      g.hud.objective(`Swap the notebooks quietly: press <b>F</b> and hold it. &nbsp; <b>${'▮'.repeat(pips)}${'▯'.repeat(8 - pips)}</b>`);
      return held >= 2.4;
    });
    g.hud.objective(); }
  g.sfx?.carDoor();
  await say(g, '', 'Kilbane\'s notebook went into the inside pocket. Augie\'s went into the glove box, under the same rubber band.', 3.4);
  await handover(g, null, { from: { x: seat.x, z: seat.z }, hex: 0x8a1c1c });
  p.locked = false;
  await reach(g, from, '<b>Walk</b> back to your car, quietly.', { r: 3, how: 'foot' });
  p.locked = true;
  agent.group.visible = true; dusty.group.visible = true;
  await say(g, '', 'Second cup. Kilbane fetched the notebook from the coupe and handed it over. Pembrook read the first page, and then read it again.', 3.8);
  await say(g, AGENT, '"Monday: N.B. bought a fern. Tuesday: N.B. watered the fern." Dusty. What is this?', 3.2);
  await say(g, RUSTY, 'That is what he did, Agent Pembrook. It is all in there. He is a very big fern man.', 3);
  await cut(g, () => { dismiss(g, agent, dusty); g.removeCar(coupe); g.cam.fixed = null; });
  await say(g, '', 'In the car, Nico read the real one. Which nights. Which chair. Who leaves first. And on the last page, underlined: "Ask about the wife."', 3.8);
  await say(g, TONY, 'The wife. He wrote down the wife.', 2.4);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. Each Way ----------
// The table settles the talker, which is business. The kitchen settles the wife's doubts, which is family.

async function eachWay(g) {
  const { bing } = g.places, p = g.player, ask = g.choices?.dusty !== 'scare';

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Each Way', 'Saturday night');
  await phone(g, JUNIOR, 'Nico. Augie told me about the notebook. The Pelican, tonight. Bring Kilbane. And bring the notebook: I want to hear about my cushion.');
  g.hud.card();
  await reach(g, bing.park, '<b>Drive</b> to the <b>Pink Pelican</b>. Uncle Sergio wants Kilbane at the table.', { r: 7 });
  await bingRoom(g, 'tableCam', room => {
    const sit = (look, n) => actor(g, look, room.seats[n], room.seats[n].h, 'sit');
    return { tony: sit('tony', 5), junior: sit('junior', 0), rusty: sit('rusty', 1), augie: sit('paulie', 4) };
  }, async cast => {
    await say(g, '', 'Kilbane\'s notebook lay open in front of Uncle Sergio, who had put on reading glasses that nobody at that table had ever seen before.', 3.6);
    await talk(g, [
      [JUNIOR, '"Sergio B. sits in the chair with the cushion. Bad back. Worse temper." My temper is excellent!', cast.junior],
      [RUSTY, ask ? 'It is weather, Mr. Bellacosta. I told Nico at the pond. Weather and chairs. Forty dollars a week for weather.' : 'He rammed my coupe, Mr. Bellacosta. In front of the ducks. After that I told him everything. Weather and chairs.', cast.rusty],
      [PAULIE, 'And yesterday the government got a fern. I wrote the fern. I am very proud of the fern.', cast.augie],
    ]);
    const a = await choose(g, 'What does Nico do with Kilbane?', ["Respect: he keeps meeting the fed, and every Friday hands over Augie's notebook (recommended)", 'Deal: he tells the fed he is done, and pays the table for the fright']);
    await talk(g, a === 0 ? [
      [TONY, 'You keep your Fridays, Dusty. Same coffee, same biscotti. Augie writes the notebook, you hand it over, and you keep the forty dollars. The government pays you to work for me.', cast.tony],
      [RUSTY, 'Each way. I bet each way, and I still lose both.', cast.rusty],
      [JUNIOR, 'No, Dusty. Now you bet one way. That is the difference.', cast.junior],
    ] : [
      [TONY, 'Monday you tell the raincoat you are finished. You found God, or the horses, I do not care which. And the table gets the forty dollars, every week, until I stop feeling nervous.', cast.tony],
      [RUSTY, 'And when will that be?', cast.rusty],
      [JUNIOR, 'He is a very nervous man, Dusty. Ask his doctor.', cast.junior],
    ]);
    const b = await choose(g, 'The last page says "Ask about the wife"', ['Calm: Nico tears the page out, and keeps it (recommended)', 'Make Kilbane eat it']);
    await talk(g, b === 0 ? [
      [TONY, 'This page I keep. Nobody writes about my wife. Not you, not the raincoat, not the newspaper.', cast.tony],
      [RUSTY, 'He asked, Nico. I never answered. I did not know anything about her to write.', cast.rusty],
    ] : [
      [TONY, 'Eat it, Dusty. Slowly. It is your handwriting, you should know how it tastes.', cast.tony],
      [PAULIE, 'Get him a lemonade. He likes lemonade.', cast.augie],
    ]);
  });
  // Home, late. She is up, and she has heard the word "notebook" from somebody else first.
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'Augie\'s wife says Augie was up all night writing a diary. Augie. A diary. What is going on, Nico?', cast.carmela],
      [TONY, 'Business. A man was writing things down. Now he writes what we tell him.', cast.tony],
      [CARMELA, 'Writing things down for who? Is somebody writing about you? About us?', cast.carmela],
    ]);
    const d = await choose(g, 'Gina wants to know', ['Calm: tell her the truth: a man asked about her, and the page is in his pocket (recommended)', 'Say it is nothing, a man and his ferns']);
    await talk(g, d === 0 ? [
      [TONY, 'A man asked about you. Nobody answered him. The page he wrote it on is here, in my pocket, and it is staying there.', cast.tony],
      [CARMELA, '...Thank you for telling me. I hate it. But thank you. You never tell me the part I need to know.', cast.carmela],
    ] : [
      [TONY, 'It is nothing. A man and his ferns. Go to bed.', cast.tony],
      [CARMELA, 'A man and his ferns. Nineteen years of "it is nothing", Nico. One day it will be something, and I will hear it from Augie\'s wife.', cast.carmela],
    ]);
    await talk(g, [[CARMELA, 'And tell Augie the fern was funny. Do not tell him I said so.', cast.carmela]]);
  }, { night: 1 });
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode twenty-one complete', 5000);
}

// ========== Episode 22: The Fern Man ==========
// Agent Pembrook was handed a notebook about a fern, and now he wants to see the fern; then he asks Gina about Enzo,
// who has been telling the bar his name is going in the book. Every line is written for the game.

const FERN = 0x3f7a3a, YELLOW = 0xe0b020;

// ---------- 1. Fern Season ----------
// Augie's notebook only works if it is true: a fed who reads "N.B. watered the fern" drives past to look in the window.

async function fernSeason(g) {
  const { grove, home } = g.places, p = g.player, gp = spot(grove.gate, 0, 1.6);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Fern Season', 'Monday');
  await phone(g, PAULIE, 'Nico. I been thinking about the fern. A fed reads "N.B. watered the fern", what does a fed do? He drives past the house to look at the fern.');
  await phone(g, TONY, 'I do not have a fern, Augie.');
  await phone(g, PAULIE, 'That is what I been thinking about. The gardener up at Seabreeze Manor sells them out the back. Get a big one. A fern a man would write down.');
  g.hud.card();
  const gardener = extraAt(g, gp, toward(gp, grove.kerb));
  await reach(g, grove.kerb, '<b>Drive</b> to <b>Seabreeze Manor</b>. The gardener is at the gate.', { how: 'car', r: 8 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  frame(g, p.pos, gp, { dist: 4.6 });
  await talk(g, [
    ['Gardener', 'The big one? That fern is older than my van, sir. It wants shade, water twice a week, and no bumps.', gardener],
    [TONY, 'No bumps.'],
    ['Gardener', 'They feel it in the fronds. Drive like you have your mother in the back.', gardener],
  ]);
  await handover(g, gardener, { hex: FERN });
  g.cam.fixed = null;
  dismiss(g, gardener);
  p.locked = false;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  const back = () => { const c = p.car || g.tonyCar; if (!p.car) g.enterCar(c); c.pos.set(grove.kerb.x, 0, grove.kerb.z); c.heading = grove.kerb.h; c.speed = 0; c.sync?.(); };
  const fern = careful(g, 'The fern', 'A frond snapped at the third bump. Nico drove back to the Manor, paid for a second fern, and did not look at the gardener.', back);
  await fern.to(home.road, '<b>Drive</b> the fern <b>home</b>. No bumps: they feel it in the fronds.');
  fern.stop();
  const sedan = propCar(g, home.guest, home.guest.h, BROWN);
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'Across the road, where guests park: a brown sedan, and a man in a raincoat reading a newspaper he had not turned a page of.', 3.8);
  p.locked = false;
  await reach(g, home.spawn, '<b>Walk</b> the fern to the <b>front door</b>, where the raincoat can see it.', { r: 1.8, how: 'foot' });
  p.locked = true;
  p.human.play('pickup', 'idle');
  const gs = spot(home.spawn, 1.6, 0.8), gina = actor(g, 'carmela', gs, toward(gs, p.pos));
  p.heading = toward(p.pos, gs);
  frame(g, p.pos, gs, { dist: 4.2 });
  await talk(g, [
    [CARMELA, 'Since when do we have a fern?', gina],
    [TONY, 'Since today. I like ferns. I water them. Twice a week.', p],
    [CARMELA, 'Nico, you have never watered anything in your life. You let the gnomes fade.', gina],
    [TONY, 'Leave it in the window, Gina. Please. And do not ask me why it is in the window.', p],
  ]);
  await say(g, '', 'The brown sedan started up and went past very slowly. The man in the raincoat looked at the fern for a long time.', 3.6);
  await cut(g, () => { dismiss(g, gina); g.removeCar(sedan); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. Lemon Cake ----------
// "Ask about the wife": Pembrook does it himself now. Nico cannot walk up to his own wife's table while the fed is at it, so he listens.

async function lemonCake(g) {
  const { church } = g.places, p = g.player, gp = spot(church.lawn, -0.8, 0), ap = spot(church.lawn, 0.9, 0.6);
  const overheard = [
    [AGENT, 'The lemon one, please. My mother made a lemon cake. Too much lemon, on purpose, to keep my father humble.'],
    [CARMELA, 'Two dollars. It is for the church roof. You are not from this parish.'],
    [AGENT, 'From out of town, Mrs. Bellacosta. I hear your husband has a very fine fern. And a nephew, Enzo, who says a great deal in bars.'],
    [CARMELA, 'Enzo says a great deal everywhere. Two dollars, and the roof thanks you. Goodbye.'],
  ];

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Lemon Cake', 'Saturday, the church bake sale');
  await say(g, '', 'Gina had been baking for the church roof since six in the morning. Nico was to carry the tables out and then go away, which he was good at.', 3.8);
  g.hud.card();
  const gina = actor(g, 'carmela', gp, toward(gp, ap)), agent = actor(g, 'agent', ap, toward(ap, gp)), sedan = propCar(g, church.street, church.kerb.h, BROWN);
  await reach(g, church.kerb, '<b>Drive</b> to the <b>church</b>. The bake sale is on the lawn.', { r: 8 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  await say(g, '', 'At Gina\'s table, choosing between the lemon cake and the coffee cake as if they were evidence: the man in the raincoat.', 3.6);
  p.locked = false;
  // Close enough to hear, not so close the fed turns round. Pembrook is red on the radar; his radius is how near is too near.
  const blip = { x: ap.x, z: ap.z, color: '#ff3b4a', r: 4 };
  g.blips.push(blip);
  for (let tries = 0; ; tries++) {
    let heard = 0, free = 0, last = g.time, seen = false, line = -1;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last), d = Math.hypot(p.pos.x - ap.x, p.pos.z - ap.z), close = !p.car && d < 12; // (12 m: the pilot keeps 9.5 m from a watcher)
      last = g.time;
      if (!p.locked && !g.paused) { free += dt; if (close) heard += dt; }
      seen = !p.car && d < 4;
      const k = Math.floor(heard / 4);
      if (close && k !== line && overheard[k]) { line = k; g.hud.subtitle(...overheard[k]); }
      g.eavesdrop = { near: close, seen, radius: 12, meter: Math.min(1, heard / 16) };
      const pips = Math.round(Math.min(1, heard / 16) * 8);
      g.hud.objective(`<b>Walk</b> close enough to hear them, on foot, but keep away from Pembrook: don't let him see you. &nbsp; <b>${'▮'.repeat(pips)}${'▯'.repeat(8 - pips)}</b>`);
      return seen || heard >= 16 || free > 90; // (90 s and he has heard enough: the bot is not left standing on the lawn)
    });
    g.hud.objective();
    g.hud.subtitle();
    if (!seen || tries >= 2) break;
    p.locked = true;
    await fade(g, 1, 0.6);
    await say(g, '', 'Pembrook began to turn round. Nico picked up a tray of brownies and carried it, quickly, somewhere else.', 3.4);
    place(g, church.kerb, toward(church.kerb, ap));
    await fade(g, 0, 0.6);
    p.locked = false;
  }
  g.eavesdrop = null;
  g.blips.splice(g.blips.indexOf(blip), 1);
  p.locked = true;
  await say(g, '', 'Pembrook paid in exact change, touched his hat to Gina, and carried the cake to the brown sedan level in both hands, like a man carrying a confession.', 3.8);
  await say(g, TONY, 'He asked my wife about Enzo. Over a cake. On church grass.', 3);
  await cut(g, () => { dismiss(g, gina, agent); g.removeCar(sedan); atWheel(g, church.kerb); g.cam.fixed = null; });
  p.locked = false;
  await shake(g, '<b>Drive.</b> Lose the brown sedan: Pembrook wants to see where you go next.', { color: BROWN });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await phone(g, PAULIE, 'He followed you? With a cake on the seat? That is a man who has lost his sense of proportion, Nico.');
  await phone(g, TONY, 'He lost a fern. Now he wants a nephew.');
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Third Party ----------
// Gina is in it now, whether Nico likes it or not. Whether she is a partner (family trust) or a risk to put away (business) is decided here.

async function thirdParty(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Third Party', "Monday, four o'clock");
  await say(g, '', 'On the drive over he caught himself checking the mirror for brown, and then checking the window boxes he passed for ferns.');
  g.hud.card();
  await toMelfi(g, "Monday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [TONY, 'The government bought a lemon cake from my wife. Two dollars. For the church roof.'],
    [MELFI, 'How did that make you feel?'],
    [TONY, 'Like a man who has had a stranger in his kitchen. And the stranger was polite. I hate it when they are polite.'],
    [MELFI, 'Did Gina tell you about it, or did you find out some other way?'],
    [TONY, 'I was behind the brownies. ...She did not tell me yet. Maybe she does not know it is a thing to tell.'],
    [MELFI, 'Or maybe she is waiting to see whether you will tell her. What do you want her to be in this?'],
  ]);
  const trust = await choose(g, 'Gina and the man in the raincoat', ['Calm: tell her everything, and let her handle him her way (recommended)', "Deal: keep her out of it: send her to her sister's until it blows over"]) === 0;
  (g.choices ??= {}).gina = trust ? 'trust' : 'away';
  await therapy(g, trust ? [
    [TONY, 'I tell her. All of it, the fern too. She handles priests and my mother. She can handle a man with a cake.'],
    [MELFI, 'That sounds like respect.'],
    [TONY, 'It sounds like being scared of my wife. With her it is the same thing.'],
  ] : [
    [TONY, 'I send her to her sister Marisol, over the bridge. A week. Nobody buys cakes over there.'],
    [MELFI, 'And what will Gina think you are protecting her from?'],
    [TONY, 'Me, probably. She will think it is me. She is usually right.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. The Second Cup ----------
// Calm: she does it her way, and all he can do is watch. Deal: protecting her costs her a week and him a clock.
// Either way the fed's real interest comes out: Enzo's mouth.

async function secondCup(g) {
  const { cafe, home, bridge } = g.places, p = g.player, trust = g.choices?.gina !== 'away';

  await g.wait(1);
  g.setNight(0);
  if (trust) {
    const way = kerbWay(cafe.kerb, cafe.door), tp = way(-2, -3), cp = way(-3.2, -3), watch = way(30), NEED = 45;
    const seen = [
      'Pembrook took out a notebook. Gina put a biscotto on it.',
      'Gina laughed at something he said. Nico knew that laugh. It was the one she kept for his mother.',
      'Pembrook leaned in and said a name. Gina touched her left earring, which is what she said she would do if the name was Enzo.',
    ];
    g.hud.card('The Second Cup', 'Tuesday, eleven in the morning');
    await say(g, '', 'Gina called the number on Pembrook\'s card herself. Coffee, she said, at Bean Scene. She would tell him nothing, and be very nice about it.', 3.8);
    g.hud.card();
    const agent = actor(g, 'agent', tp, toward(tp, cp)), gina = actor(g, 'carmela', cp, toward(cp, tp));
    await reach(g, watch, '<b>Drive</b> to <b>Bean Scene</b>. Park up the street, where Gina told you to.', { how: 'car', r: 7 });
    // A stake-out: the clock runs only while he sits in the car at the marker. Pembrook is red on the radar.
    const blip = { x: tp.x, z: tp.z, color: '#ff3b4a', r: 7 }, m = g.addMarker(watch.x, watch.z, 5);
    g.blips.push(blip);
    let free = 0, watched = 0, last = g.time, line = -1;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last), on = p.car && near(p.pos, watch, 6.5);
      last = g.time;
      if (!p.locked && !g.paused) { free += dt; if (on) watched += dt; }
      const k = Math.floor(watched / 12);
      if (on && k !== line && seen[k]) { line = k; g.hud.subtitle('', seen[k]); }
      g.hud.objective(`Watch them from your car at the <b>marker</b>. Stay in the car: Pembrook is red on the radar. &nbsp; <b>${clock(Math.max(0, Math.ceil(NEED - watched)))}</b>`);
      return watched >= NEED || free > 90; // (90 s and the coffee is finished anyway)
    });
    g.removeMarker(m);
    g.blips.splice(g.blips.indexOf(blip), 1);
    g.hud.objective();
    g.hud.subtitle();
    p.locked = true;
    if (p.car) p.car.speed = 0;
    await cut(g, () => { dismiss(g, agent, gina); g.cam.fixed = null; });
    await say(g, '', 'Pembrook paid for both coffees and left. Two minutes later Gina got into the passenger seat as if she did it every day.', 3.6);
    await say(g, CARMELA, 'I told him the fern was a present from my mother. He wrote it down. He writes everything down, that man. He wrote down the biscotti.', 3.8);
  } else {
    g.hud.card('The Second Cup', 'Tuesday, five in the afternoon');
    await say(g, '', 'Gina packed for her sister Marisol\'s, over the bridge. She said it was for a week, in the voice she uses for "forever".', 3.8);
    g.hud.card();
    await reach(g, home.road, '<b>Drive</b> home. Gina is waiting by the drive with a suitcase.', { how: 'car', r: 7 });
    const gina = actor(g, 'carmela', spot(home.drive, 2, 0), WEST), ride = follower(g, gina, { pace: 3 });
    if (!p.car) { g.hud.objective('Get in the <b>car</b> with Gina.'); await g.until(() => p.car); }
    p.locked = true;
    p.car.speed = 0;
    await say(g, '', 'Marisol would meet them at the bridge at six, and Marisol did not wait for anybody. She had not waited at her own wedding.', 3.6);
    p.locked = false;
    if (!await against(g, bridge.start, '<b>Drive</b> Gina to the <b>bridge</b> before Marisol gives up on her.', 110, { r: 8 })) {
      await say(g, CARMELA, 'She will have gone round the block twice. I will hear about it for a year.', 3.2);
      await reach(g, bridge.start, '<b>Drive</b> to the <b>bridge</b>.', { how: 'car', r: 8 });
    }
    p.locked = true;
    ride.on = false;
    if (p.car) p.car.speed = 0;
    dismiss(g, gina);
    await say(g, '', 'Marisol\'s car was there, with Marisol leaning on the horn. Gina got out with her suitcase, and leaned back in at the window.', 3.6);
    await say(g, CARMELA, 'He called the house this morning. Pembrook. You did not know that. Now you know it, and I am going to my sister\'s anyway.', 3.8);
  }
  await say(g, CARMELA, 'Every question was Enzo. When did he start coming to the house. Who does he drive for. Does he talk about a book. Nico, what book?', 4);
  await say(g, TONY, 'The book is nothing. Enzo is the something.', 2.6);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. Big Talk ----------
// The nephew who wants to be made thinks hurting a fed is how you prove it. Nico stops him the family way: with a bumper.

async function bigTalk(g) {
  const { bar } = g.places, p = g.player, way = kerbWay(bar.kerb, bar.door), stop = way(8);

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Big Talk', 'Wednesday night');
  await phone(g, ADRIANA, 'Nico? It is Bianca. Enzo had four drinks at the bar, and now there is a baseball bat in his coupe. He says he is going to the motor lodge to explain things to the government.');
  await phone(g, TONY, 'Explain what things?');
  await phone(g, ADRIANA, 'He says a made man does not let a fed ask his aunt about him over a cake. He is not a made man, Nico. He is a man with a bat.');
  g.hud.card();
  const coupe = propCar(g, stop, bar.kerb.h, YELLOW, 'coupe');
  await reach(g, way(-20), '<b>Drive</b> to the <b>bar</b>. Enzo\'s yellow coupe is outside.', { how: 'car', r: 8 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'Enzo saw his uncle\'s car in the mirror, put his foot down, and went the wrong way round the block. Which was, at least, away from the motor lodge.', 3.8);
  p.locked = false;
  g.noHeat = true;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  await runDown(g, coupe, '<b>Stop the</b> yellow coupe: ram it, or block its way. Enzo is in it.', { speed: 13 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  const side = { x: coupe.pos.x + Math.cos(coupe.heading) * 1.9, z: coupe.pos.z - Math.sin(coupe.heading) * 1.9 }, enzo = actor(g, 'christopher', side, toward(side, p.pos));
  g.sfx?.carDoor();
  approach(g, enzo, 1.7);
  frame(g, p.pos, enzo.group.position, { dist: 4.2 });
  await talk(g, [
    [CHRIS, 'You hit my car! I just had it waxed! For tonight!', enzo],
    [TONY, 'You were going to hit a federal agent with a bat, Enzo. At a motor lodge. With your own face.', p],
    [CHRIS, 'He asked Aunt Gina about me! Over a cake! A made guy does something about that. Everybody at the bar says I am next.', enzo],
    [TONY, 'A made guy waits. That is the whole job: waiting, and not talking in bars. Tonight you failed at both.', p],
    [CHRIS, '...Is Uncle Sergio going to hear about this?', enzo],
    [TONY, 'Uncle Sergio hears about everything. Give me the bat.', p],
  ]);
  await handover(g, enzo, { hex: 0x8a6a3a, sound: false });
  g.cam.fixed = null;
  await say(g, TONY, 'Saturday, the Pelican. Wear a clean shirt, and bring no bat.', 3);
  await cut(g, () => { dismiss(g, enzo); g.removeCar(coupe); g.cam.fixed = null; });
  g.noHeat = false;
  g.pardon();
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. The Fern Man ----------
// The table settles Enzo, which is business. The kitchen settles the fern, which is family: the one honest thing in the house.

async function fernMan(g) {
  const { bing } = g.places, p = g.player, trust = g.choices?.gina !== 'away';
  let wait = true;

  await g.wait(1);
  g.setNight(1);
  g.hud.card('The Fern Man', 'Saturday night');
  await phone(g, JUNIOR, 'Nico. I heard about a bat. I heard about a cake. I heard about a fern. The Pelican, tonight. Bring the boy.');
  g.hud.card();
  await reach(g, bing.park, '<b>Drive</b> to the <b>Pink Pelican</b>. Uncle Sergio wants Enzo at the table.', { r: 7 });
  await bingRoom(g, 'tableCam', room => {
    const sit = (look, n) => actor(g, look, room.seats[n], room.seats[n].h, 'sit');
    return { tony: sit('tony', 5), junior: sit('junior', 0), chris: sit('christopher', 1), augie: sit('paulie', 4) };
  }, async cast => {
    await say(g, '', 'Enzo sat with his hands flat on the table, where everybody could see them, like a boy at his first communion.', 3.6);
    await talk(g, [
      [JUNIOR, 'A bat. For a federal agent. In my day a young man who wanted to impress his uncles brought them a cannoli.', cast.junior],
      [CHRIS, 'I was only going to talk to him, Uncle Sergio. With the bat nearby.', cast.chris],
      [PAULIE, 'The fed asked Gina about him, Sergio. Not about you, not about me. About him. Because he talks.', cast.augie],
    ]);
    wait = await choose(g, 'What does Nico do with Enzo?', ['Respect: he waits a year for the book, and keeps his mouth shut in bars (recommended)', "Deal: he sweeps floors at Mo's body shop until the fed forgets his name"]) === 0;
    await talk(g, wait ? [
      [TONY, 'A year, Enzo. No bar talk, no bats. You want your name in the book, learn to keep names out of other people\'s.', cast.tony],
      [CHRIS, 'A year. Okay. A year is nothing.', cast.chris],
      [JUNIOR, 'A year is everything. Ask the fed. He has been waiting for you for six months.', cast.junior],
    ] : [
      [TONY, 'Mo\'s. A broom. Floors. Until the raincoat forgets what you look like.', cast.tony],
      [CHRIS, 'Mo plays the radio while you sweep. Opera. All day!', cast.chris],
      [PAULIE, 'Good. Learn the words. It is the only singing you are allowed.', cast.augie],
    ]);
    const b = await choose(g, 'Pembrook will drive past the house again', ['Calm: let him look at the fern. A fern is not a crime (recommended)', "Have Augie park across from the fed's motel and read a newspaper"]);
    await talk(g, b === 0 ? [
      [TONY, 'Let him look. It is a very good fern. Twice a week, no bumps.', cast.tony],
      [JUNIOR, 'My nephew, a man of ferns. Your father would have laughed until he fell off this chair.', cast.junior],
    ] : [
      [PAULIE, 'I will take the paper with the crossword. I will not turn a page.', cast.augie],
      [TONY, 'Two can sit in a parked car, Agent Pembrook. That is all I am saying.', cast.tony],
    ]);
  });
  // Home, late. She has had the fed in her week, one way or another, and she has a view on the plant.
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, trust ? 'He called again. Pembrook. He wanted to know if the fern was really from my mother. I said my mother hates ferns. Now that is in his notebook too.' : 'Marisol sends her love, and asks why a man in a raincoat drove past her house on Thursday.', cast.carmela],
      [TONY, wait ? 'He is fishing, Gina. He is fishing for Enzo, and Enzo is going to be very quiet for a year.' : 'He is fishing, Gina. He is fishing for Enzo, and Enzo is in the back of Mo\'s with a broom.', cast.tony],
      [CARMELA, 'And the fern?', cast.carmela],
    ]);
    const d = await choose(g, 'Gina wants to know about the fern', ['Calm: the fern stays, and he waters it himself (recommended)', 'It goes out with the trash. It was business']);
    await talk(g, d === 0 ? [
      [TONY, 'The fern stays. It is the only thing in this house the government knows the truth about.', cast.tony],
      [CARMELA, 'Then you water it. Twice a week. I am not doing the housework for your alibi.', cast.carmela],
    ] : [
      [TONY, 'It goes out with the trash on Tuesday. It was business.', cast.tony],
      [CARMELA, 'You bought a plant for a policeman, and now you throw it away for him too? No. It stays. It is the first thing you ever brought home that did not fall off a truck.', cast.carmela],
    ]);
  }, { night: 1 });
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode twenty-two complete', 5000);
}

// ========== Episode 23: The Night Barman ==========
// Enzo has kept his mouth shut since the table, and still the fed knows on Wednesday what was said at the bar on Tuesday.
// The leak is Bianca's new night barman, who sells napkins. Every line is written for the game.

const WENDELL = 'Wendell', NIGHT_GREEN = 0x3f6a4a;
const BARMAN_LOOK = { shirt: 0xf4f4f0, sleeves: 'long', tucked: true, pants: 0x23232b, hair: 0xb07a3a, hairMesh: 'parted', bulk: 0.85, glasses: 'clear' };

// ---------- 1. Twenty a Napkin ----------
// If the nephew is quiet and the fed still knows, somebody else is talking. Nico follows before he accuses.

async function twentyNapkin(g) {
  const { bar, diner } = g.places, p = g.player, bway = kerbWay(bar.kerb, bar.door), dway = kerbWay(diner.kerb, diner.door);
  const wp = bway(3, -2.4), lot = bway(-10), watch = bway(-30), stop = dway(10), park = dway(32), kp = dway(6, -3), fp = dway(7.4, -3);

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Twenty a Napkin', 'Tuesday, closing time');
  await phone(g, ADRIANA, 'Nico, it is Bianca. Enzo has not said one word in my bar since Saturday. He drinks soda and looks at the wall. And still, whatever gets said here on a Tuesday, the raincoat knows on Wednesday.');
  await phone(g, TONY, 'Who is new?');
  await phone(g, ADRIANA, 'Wendell. The night barman. Polite, clean glasses, and he writes on the napkins when he thinks nobody is looking. He leaves at one, in a green pickup.');
  g.hud.card();
  const pickup = propCar(g, lot, bar.kerb.h, NIGHT_GREEN, 'pickup'), wendell = extraAt(g, wp, toward(wp, lot), 'idle', BARMAN_LOOK);
  await reach(g, watch, '<b>Drive</b> to the <b>bar</b>. Park up the street: Wendell must not see you.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  walkTo(g, wendell, [lot], 1.4).catch(() => {});
  await say(g, '', 'One o\'clock. Wendell locked the door, checked it twice, and walked to the green pickup with a stack of napkins under a rubber band.', 3.8);
  await cut(g, () => { wendell.walking = null; dismiss(g, wendell); g.cam.fixed = null; }, 0.5);
  p.locked = false;
  for (let tries = 0; ; tries++) {
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    dispatch(g, pickup, pickup.pos, diner.kerb, 9);
    if (await tail(g, pickup, diner.kerb, '<b>Follow</b> the green pickup, and don\'t lose it. Not too close: Wendell checks his mirrors.')) break;
    if (tries >= 1) { await say(g, TONY, 'Gone. Fine. There is one place open at this hour: the diner.', 3.2); break; }
    p.locked = true;
    await say(g, '', 'Gone. Nico went back to the bar, and so did the pickup: Wendell had come back to check the door a third time.', 3.4);
    await cut(g, () => { atWheel(g, watch); pickup.nav = null; pickup.pos.set(lot.x, 0, lot.z); pickup.heading = bar.kerb.h; pickup.speed = 0; pickup.sync?.(); });
    p.locked = false;
  }
  p.locked = true;
  const sedan = propCar(g, dway(-6), diner.kerb.h, BROWN), wen = extraAt(g, kp, toward(kp, fp), 'idle', BARMAN_LOOK), agent = actor(g, 'agent', fp, toward(fp, kp));
  await cut(g, () => { pickup.nav = null; pickup.pos.set(stop.x, 0, stop.z); pickup.heading = diner.kerb.h; pickup.speed = 0; pickup.sync?.(); atWheel(g, park); g.cam.fixed = null; });
  await say(g, '', 'The diner. A brown sedan, and a man in a raincoat counting napkins under the street lamp, and paying for them one at a time.', 3.8);
  await photograph(g, wen, 'Wendell selling napkins to the man in the raincoat', spot(p.pos, 0, 0));
  g.cam.fixed = null;
  await say(g, '', 'A twenty for every napkin. Wendell folded each one into his top pocket, and said thank you every time.', 3.4);
  await say(g, TONY, 'Twenty a napkin. I have been tipping that kid two dollars.', 3);
  await cut(g, () => { dismiss(g, wen, agent); g.removeCar(pickup); g.removeCar(sedan); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. The Glove Box ----------
// A photograph shows a meeting, not what was sold. The book in the glove box shows both, and where the next drop is.

async function gloveBox(g) {
  const { bar } = g.places, p = g.player, way = kerbWay(bar.kerb, bar.door);
  const wp = way(5, -2.4), stop = way(-14), seat = way(-14, -2.2), watch = way(-38), NEED = 100;

  await g.wait(1);
  g.setNight(1);
  g.hud.card('The Glove Box', 'Wednesday, closing time');
  await say(g, '', 'Bianca said Wendell kept a little book in the glove box, the way other men keep a gun. The napkins went in and out of it all night.', 3.8);
  g.hud.card();
  const pickup = propCar(g, stop, bar.kerb.h, NIGHT_GREEN, 'pickup'), wendell = extraAt(g, wp, toward(wp, way(5, 4)), 'idle', BARMAN_LOOK);
  await reach(g, watch, '<b>Drive</b> to the <b>bar</b>. Park up the street from the green pickup.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  await say(g, '', 'Wendell was out front with a broom, sweeping the same square of pavement over and over, and looking up at every car that went by.', 3.8);
  // Wendell is red on the radar by the door; the pickup's door is 19 m from him (the pilot keeps 9.5 m from a watcher).
  const blip = { x: wp.x, z: wp.z, color: '#ff3b4a', r: 7 };
  g.blips.push(blip);
  const from = { x: p.pos.x, z: p.pos.z };
  for (let tries = 0; ; tries++) {
    p.locked = false;
    const m = g.addMarker(seat.x, seat.z, 1.5);
    let free = 0, last = g.time, seen = false;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last);
      last = g.time;
      if (!p.locked && !g.paused) free += dt;
      seen = !p.car && near(p.pos, wp, 7);
      g.hud.objective(`Get to the <b>green pickup</b> on foot without being seen, before Wendell finishes sweeping. Keep away from <b>Wendell</b>: he is red on the radar. &nbsp; <b>${clock(Math.max(0, Math.ceil(NEED - free)))}</b>`);
      return seen || free >= NEED || (near(p.pos, seat, 1.9) && !p.car);
    });
    g.removeMarker(m);
    g.hud.objective();
    if (!seen && free < NEED) break;
    p.locked = true;
    await fade(g, 1, 0.8);
    await say(g, '', seen
      ? 'Wendell looked up from the broom. Nico became a man who had lost his keys, found them, and walked back up the street.'
      : 'Wendell finished the pavement, looked at it, and started again from the other end.', 3.6);
    place(g, from, toward(from, stop));
    const out = tries >= 1; // the last try: he goes in to empty the till, and the pavement is empty
    if (out) { wendell.group.visible = false; g.blips.splice(g.blips.indexOf(blip), 1); }
    await fade(g, 0, 0.8);
    if (out) {
      p.locked = false;
      await reach(g, seat, 'Wendell went in to empty the till. Get to the <b>green pickup</b> now.', { r: 1.5, how: 'foot' });
      break;
    }
  }
  if (g.blips.includes(blip)) g.blips.splice(g.blips.indexOf(blip), 1);
  p.locked = true;
  p.heading = toward(p.pos, stop);
  p.human.play('interact', 'idle');
  { let held = 0, last = g.time;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last); last = g.time;
      held = g.keys.KeyF ? held + dt : Math.max(0, held - dt * 0.35);
      if (g.consume('KeyF')) held += 0.5;
      const pips = Math.min(8, Math.floor(held / 2.4 * 8));
      g.hud.objective(`Search the glove box quietly: press <b>F</b> and hold it. &nbsp; <b>${'▮'.repeat(pips)}${'▯'.repeat(8 - pips)}</b>`);
      return held >= 2.4;
    });
    g.hud.objective(); }
  g.sfx?.carDoor();
  await say(g, '', 'A little red book with a pencil in the spine. Dates, and under every date, what was said at which table, and who said it.', 3.6);
  p.locked = false;
  await headlamps(g, way(-60, 3.6), way(60, 3.6),'Headlamps on the street: a patrol car. <b>Keep still</b> until it has gone by.',
    'The patrol car slowed. A torch found a man with his arm in a barman\'s glove box. That is not how it went. Again.');
  await reach(g, from, '<b>Walk</b> back to your car, quietly.', { r: 3, how: 'foot' });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await cut(g, () => { dismiss(g, wendell); g.removeCar(pickup); g.cam.fixed = null; });
  await say(g, '', 'In the car he read it. "Tuesday, the jukebox table. A. says the fern was his idea. Big Mo says the government cannot spell."', 3.8);
  await say(g, '', 'And on the inside of the cover, in capitals: "FRIDAYS. THE LIFEBUOY BOX, END OF THE PIER. TEN O\'CLOCK."', 3.6);
  await say(g, TONY, 'He writes down Augie. Nobody writes down Augie. Augie writes down Augie.', 3);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Small Print ----------
// The barman is not family, which makes him easy to hurt. Whether the nephew handles it with words (family) or the
// barman takes a bus (business) is decided here.

async function smallPrint(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Small Print', "Thursday, four o'clock");
  await say(g, '', 'In the waiting room there was a box of paper napkins beside the water jug. He moved it to the other table, and felt better.');
  g.hud.card();
  await toMelfi(g, "Thursday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [TONY, 'There is a kid who pours drinks. He listens to my family and writes it on napkins, and a man buys the napkins.'],
    [MELFI, 'How do you feel about him?'],
    [TONY, 'He is not family. He is not anybody. That should make it simple, and it does not, and I want to know why.'],
    [MELFI, 'Perhaps because he did what your nephew used to do: he talked. And you forgave your nephew.'],
    [TONY, 'My nephew wants to fix it himself. He says it is his mess. He is right, it is his mess. He is also Enzo.'],
    [MELFI, 'Then the question is not about the barman. Do you trust Enzo to use his words instead of his hands?'],
  ]);
  const talkIt = await choose(g, 'Wendell and the napkins', ['Calm: let Enzo talk to him, words only, with you beside him (recommended)', 'Deal: put Wendell on the last bus out of Port Paloma']) === 0;
  (g.choices ??= {}).barman = talkIt ? 'enzo' : 'bus';
  await therapy(g, talkIt ? [
    [TONY, 'Enzo talks to him. A sit-down. If he can sit down with a barman and say less than the barman, he is learning.'],
    [MELFI, 'And if he cannot?'],
    [TONY, 'Then I am sitting right there. I am always sitting right there. That is the job.'],
  ] : [
    [TONY, 'The kid takes a bus. One way. I buy the ticket, I buy him a sandwich. Nobody gets hurt, nobody gets a napkin.'],
    [MELFI, 'You make it sound kind.'],
    [TONY, 'It is kind. In my business, a bus is the kindest thing there is.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. A Word with Wendell ----------
// Calm: the nephew's first sit-down, where saying less wins. Deal: protecting the family the old way costs a barman his town.
// Either way Wendell gives up the drop.

async function wordWithWendell(g) {
  const p = g.player, talked = g.choices?.barman !== 'bus';

  await g.wait(1);
  if (talked) {
    const { bodyshop, cafe } = g.places, sway = kerbWay(bodyshop.kerb, bodyshop.door), cway = kerbWay(cafe.kerb, cafe.door);
    const ep = sway(2, -2.4), wp = cway(-2, -3), seat = cway(-0.4, -3), es = cway(-0.4, -4.4);
    g.setNight(0);
    g.hud.card('A Word with Wendell', 'Friday morning');
    await say(g, '', 'Wendell had agreed to a coffee at Bean Scene. He thought it was about his hours.', 3);
    g.hud.card();
    const enzo = actor(g, 'christopher', ep, toward(ep, bodyshop.kerb));
    await reach(g, bodyshop.kerb, '<b>Drive</b> to Mo\'s <b>body shop</b>. Pick up Enzo.', { how: 'car', r: 8 });
    p.locked = true;
    if (p.car) p.car.speed = 0;
    await say(g, CHRIS, 'My first sit-down, Uncle Nico. I wrote down what to say. On a napkin. ...I see the problem.', 3.6);
    const ride = follower(g, enzo, { pace: 3.2 });
    p.locked = false;
    if (!p.car) { g.hud.objective('Get in the <b>car</b> with Enzo.'); await g.until(() => p.car); }
    const wendell = extraAt(g, wp, toward(wp, seat), 'idle', BARMAN_LOOK);
    await reach(g, cway(-14), '<b>Drive</b> Enzo to <b>Bean Scene</b>. Wendell is at the pavement counter.', { how: 'car', r: 7 });
    await reach(g, seat, '<b>Walk</b> up to the <b>pavement counter</b>. Let Enzo do the talking.', { r: 1.8, how: 'foot' });
    p.locked = true;
    ride.stay = true;
    enzo.group.visible = true;
    enzo.group.position.set(es.x, groundAt(es.x, es.z), es.z);
    enzo.group.rotation.y = toward(es, wp);
    enzo.set('idle');
    p.heading = toward(p.pos, wp);
    frame(g, p.pos, wp, { dist: 4.6 });
    await talk(g, [
      [WENDELL, 'Mr. Bellacosta. And... Enzo. Bianca said this was about my hours.', wendell],
      [TONY, 'It is about your hours. Enzo?', p],
    ]);
    // A sit-down in three moves. The player picks what the nephew says; the first answer is always the quiet one.
    let quiet = 0;
    const a = await choose(g, 'How does Enzo open?', ['Calm: "Nobody is angry. We read your little book. Nice handwriting." (recommended)', '"You know who I am? I am next for the book."']);
    if (a === 0) quiet++;
    await talk(g, a === 0 ? [
      [CHRIS, 'Nobody is angry, Wendell. We read your little book. You have very nice handwriting.', enzo],
      [WENDELL, 'Thank you. I took a course.', wendell],
    ] : [
      [CHRIS, 'You know who I am? I am next for the book. The real book.', enzo],
      [WENDELL, 'I know. You say it every night. It is on page four. And page nine. And eleven.', wendell],
    ]);
    const b = await choose(g, 'Wendell says the man pays twenty a napkin', ['Deal: "Keep the twenty. From now on, we write the napkins." (recommended)', '"We pay forty. You write nothing."']);
    if (b === 0) quiet++;
    await talk(g, b === 0 ? [
      [CHRIS, 'Keep the twenty. Keep going on Fridays. Only from now on, we write the napkins.', enzo],
      [WENDELL, 'So I get paid twice for writing less. I have never had a job like that.', wendell],
    ] : [
      [CHRIS, 'We pay forty. You write nothing. Nothing at all.', enzo],
      [WENDELL, 'Then he stops paying, and he starts wondering why. He is a wondering kind of man.', wendell],
      [TONY, 'He is right, Enzo. Keep the man\'s Fridays the same. Change what is on the napkin.', p],
    ]);
    const c = await choose(g, 'Wendell asks what happens if he says no', ['Calm: say nothing. Let him look at Nico (recommended)', '"Then you meet my bat."']);
    if (c === 0) quiet++;
    await talk(g, c === 0 ? [
      [WENDELL, 'And if I say no?', wendell],
      [CHRIS, '...', enzo],
      [WENDELL, 'Right. No. I mean yes. I am saying yes.', wendell],
    ] : [
      [CHRIS, 'Then you meet my bat.', enzo],
      [TONY, 'He does not have a bat. I have his bat. Nobody is meeting anything, Wendell.', p],
      [WENDELL, 'Yes. I am saying yes. I would like to say it before anybody finds another bat.', wendell],
    ]);
    (g.choices ??= {}).enzoTalk = quiet >= 2 ? 'quiet' : 'loud';
    await talk(g, [
      [WENDELL, 'Fridays at ten he comes for them. The lifebuoy box, end of the pier. He reads them right there, with a torch.', wendell],
      [TONY, 'This Friday Augie writes it. Then you go home and you sleep, Wendell.', p],
    ]);
    await say(g, TONY, quiet >= 2 ? 'That was a sit-down, Enzo. You said less than the barman. I have waited six years to see that.' : 'You talked too much, and he still said yes. Next time, say half. Then half of that.', 3.6);
    await cut(g, () => { ride.on = false; dismiss(g, enzo, wendell); g.cam.fixed = null; });
  } else {
    const { bar, bridge } = g.places, way = kerbWay(bar.kerb, bar.door), wp = way(3, -2.4), stand = way(1, -1);
    g.setNight(1);
    g.hud.card('A Word with Wendell', 'Thursday night');
    await say(g, '', 'The last bus out of Port Paloma leaves from the bridge at midnight. Nico had bought Wendell a ticket, one way, and a sandwich.', 3.8);
    g.hud.card();
    const wendell = extraAt(g, wp, toward(wp, bar.kerb), 'idle', BARMAN_LOOK);
    await reach(g, way(-14), '<b>Drive</b> to the <b>bar</b>. Wendell is out front.', { r: 7 });
    await reach(g, stand, 'Walk up to <b>Wendell</b> at the door.', { r: 1.8, how: 'foot' });
    p.locked = true;
    p.heading = toward(p.pos, wp);
    frame(g, p.pos, wp, { dist: 4.6 });
    await talk(g, [
      [WENDELL, 'Mr. Bellacosta. I was just... is that a bus ticket?', wendell],
      [TONY, 'One way. And a sandwich. Ham.', p],
      [WENDELL, 'I do not eat ham!', wendell],
    ]);
    g.cam.fixed = null;
    fistsOnly(g, true);
    g.noHeat = true;
    const runner = g.addNpc(wendell, { health: 500, ai: 'flee', cash: 0, stays: true });
    runner.threat = p.pos.clone();
    const found = quarry(g, runner);
    p.locked = false;
    g.hud.objective('<b>Chase down</b> Wendell: he ran. Follow the <b>yellow arrow</b>.');
    // A barman is no sprinter: boxed in, or out of breath, he gives up once Nico is on him (the pilot loops on a cornered runner).
    let mark = { x: runner.pos.x, z: runner.pos.z }, still = g.time;
    const t0 = g.time;
    await g.until(() => {
      const d = Math.hypot(runner.pos.x - p.pos.x, runner.pos.z - p.pos.z);
      if (Math.hypot(runner.pos.x - mark.x, runner.pos.z - mark.z) > 1.5) { mark = { x: runner.pos.x, z: runner.pos.z }; still = g.time; }
      return runner.health < 500 || (!p.car && d < 2.5) || (d < 12 && g.time - still > 5) || (d < 30 && g.time - t0 > 100);
    });
    found();
    g.hud.objective();
    g.removeNpc(wendell);
    fistsOnly(g, false);
    p.locked = true;
    if (p.car) { p.car.speed = 0; g.leaveCar(); }
    approach(g, wendell, 1.2);
    frame(g, p.pos, wendell.group.position, { dist: 4.2, height: 1.3, lift: 0.5 });
    await talk(g, [
      [WENDELL, 'Okay! Twenty a napkin! Fridays at ten, the lifebuoy box at the end of the pier. I was saving for a car without rust.', wendell],
      [TONY, 'Now you are saving for a bus. Get up. I will hold the ham.', p],
    ]);
    g.cam.fixed = null;
    wendell.set('idle');
    const ride = follower(g, wendell, { pace: 3 });
    p.locked = false;
    if (!p.car) { g.hud.objective('Get in the <b>car</b>. Wendell will follow.'); await g.until(() => p.car); }
    if (!await against(g, bridge.start, '<b>Drive</b> Wendell to the <b>bridge</b> before the last bus.', 100, { r: 8 })) {
      await say(g, WENDELL, 'There it goes. I saw its lights. There is another at one. I will be the only man on it, with a ham sandwich.', 3.6);
      await reach(g, bridge.start, '<b>Drive</b> to the <b>bridge</b>.', { how: 'car', r: 8 });
    }
    p.locked = true;
    ride.on = false;
    if (p.car) p.car.speed = 0;
    dismiss(g, wendell);
    await say(g, '', 'Wendell got on the bus with his ticket and the sandwich. On the step he turned round.', 3);
    await say(g, WENDELL, 'He will still go to the box on Friday, Mr. Bellacosta. He goes every Friday. He is a very regular man.', 3.6);
    g.noHeat = false;
    g.pardon();
  }
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. The Lifebuoy ----------
// Killing a leak brings more raincoats; feeding it is quieter. Tonight the napkin says Enzo said nothing, and for once it is true.

async function lifebuoy(g) {
  const { satriale, pier } = g.places, p = g.player, sway = kerbWay(satriale.kerb, satriale.door), ap = sway(3, -2.4), bus = g.choices?.barman === 'bus';

  await g.wait(1);
  g.setNight(1);
  g.hud.card('The Lifebuoy', 'Friday, nine at night');
  await phone(g, PAULIE, 'Nico. It is written. It took me four napkins. A napkin is a very small piece of paper for a man with my thoughts.');
  await phone(g, TONY, 'Keep it boring, Augie.');
  await phone(g, PAULIE, 'It is the most boring thing I ever wrote. I am very proud of it.');
  g.hud.card();
  const augie = actor(g, 'paulie', ap, toward(ap, satriale.kerb));
  await reach(g, sway(-6), '<b>Drive</b> to <b>Mancuso\'s</b>. Augie has the napkin.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  frame(g, p.pos, ap, { dist: 4.6 });
  await talk(g, [
    [PAULIE, bus ? 'Wendell is on a bus, so the napkin goes in the box by your own hand. The raincoat comes at ten. He is never late. It is the only thing I like about him.' : 'Wendell lost his nerve at eight. He is sitting in the bar with a glass of milk. So the napkin goes in the box by your own hand. The raincoat comes at ten.', augie],
    [TONY, 'What does it say?'],
    [PAULIE, '"E. said nothing. E. has said nothing all week. N.B. watered the fern." Like a poem.', augie],
  ]);
  await handover(g, augie, { hex: 0xf4f4f0 });
  g.cam.fixed = null;
  dismiss(g, augie);
  p.locked = false;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  if (!await against(g, pier.start, '<b>Drive</b> the napkin to the <b>pier</b> before ten.', 75, { r: 8 })) {
    await say(g, TONY, 'Ten past. If he is there, I am a man who likes the sea at night.', 3);
    await reach(g, pier.start, '<b>Drive</b> to the <b>pier</b>.', { how: 'car', r: 8 });
    await say(g, '', 'No brown sedan. For the first time in his life, Pembrook was running late.', 3);
  }
  await reach(g, pier.end, '<b>Walk</b> out to the <b>lifebuoy box</b> at the end of the pier.', { r: 2.2, how: 'foot' });
  p.locked = true;
  p.human.play('interact', 'idle');
  { let held = 0, last = g.time;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last); last = g.time;
      held = g.keys.KeyF ? held + dt : Math.max(0, held - dt * 0.35);
      if (g.consume('KeyF')) held += 0.5;
      const pips = Math.min(8, Math.floor(held / 1.6 * 8));
      g.hud.objective(`Tuck the napkin behind the lifebuoy: press <b>F</b> and hold it. &nbsp; <b>${'▮'.repeat(pips)}${'▯'.repeat(8 - pips)}</b>`);
      return held >= 1.6;
    });
    g.hud.objective(); }
  await say(g, '', 'In it went, folded in two. Then, out on the sand road, a pair of headlamps went off, and a car door shut very quietly.', 3.6);
  p.locked = false;
  if (!await against(g, pier.start, '<b>Get clear</b> of the pier: back to your <b>car</b> before Pembrook walks out.', 45, { r: 10 })) {
    await say(g, '', 'Halfway along the pier Nico passed a man in a raincoat, and said "nice night", and the man said "very", and neither of them stopped.', 3.8);
    await reach(g, pier.start, 'Get in your <b>car</b> at the foot of the pier.', { how: 'car', r: 10 });
  }
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'Lights off, he watched a torch go out along the pier, stop at the box, and stay on one napkin for a long time.', 3.6);
  await say(g, '', 'The wind brought it back down the pier, very clearly: "Twenty dollars. For nothing."', 3.2);
  await say(g, TONY, 'Best twenty dollars the government ever spent. It bought my nephew a quiet week.', 3.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. The Night Barman ----------
// The table settles the barman and the nephew, which is business. The kitchen settles a napkin in a coat pocket, which is family.

async function nightBarman(g) {
  const { bing } = g.places, p = g.player, bus = g.choices?.barman === 'bus', quiet = g.choices?.enzoTalk !== 'loud';

  await g.wait(1);
  g.setNight(1);
  g.hud.card('The Night Barman', 'Saturday night');
  await phone(g, JUNIOR, 'Nico. A barman. Napkins. A lifebuoy. The Pelican, tonight, and bring the boy. I want to hear it from him in as few words as he can manage.');
  g.hud.card();
  await reach(g, bing.park, '<b>Drive</b> to the <b>Pink Pelican</b>. Uncle Sergio wants Enzo at the table.', { r: 7 });
  await bingRoom(g, 'tableCam', room => {
    const sit = (look, n) => actor(g, look, room.seats[n], room.seats[n].h, 'sit');
    return { tony: sit('tony', 5), junior: sit('junior', 0), chris: sit('christopher', 1), augie: sit('paulie', 4) };
  }, async cast => {
    await say(g, '', 'On the table in front of Uncle Sergio: a little red book, and a stack of paper napkins, which Augie kept moving away from his drink.', 3.6);
    await talk(g, [
      [JUNIOR, 'So. The barman. Tell me, Enzo. Short.', cast.junior],
      [CHRIS, bus ? 'He is on a bus, Uncle Sergio. With a sandwich.' : quiet ? 'We talked. He writes our napkins now.' : 'We talked. Mostly me. He writes our napkins now.', cast.chris],
      [PAULIE, 'And the fed paid twenty dollars on Friday to read that Enzo said nothing. I wrote it. It was art.', cast.augie],
    ]);
    const a = await choose(g, bus ? 'The lifebuoy box on Fridays' : 'What happens to Wendell?', bus
      ? ['Respect: keep it full. Augie writes the fed a napkin every Friday (recommended)', 'Deal: leave it empty, and let the fed wonder']
      : ['Respect: he keeps the bar, and every Friday Augie writes his napkin (recommended)', "Deal: Bianca lets him go, with a month's pay"]);
    await talk(g, a === 0 ? [
      [TONY, bus ? 'Augie writes one every Friday. Weather, ferns, nothing. The box stays full, and the man stays bored.' : 'Wendell pours drinks, Augie writes napkins, the fed pays twenty. Everybody keeps his Friday.', cast.tony],
      [PAULIE, 'A weekly column. My mother always said I should write.', cast.augie],
    ] : [
      [TONY, bus ? 'Nothing goes in the box. Let him stand on the pier with his torch and wonder what happened.' : 'Bianca lets him go. A month\'s pay, a nice letter. No more napkins in that bar.', cast.tony],
      [JUNIOR, 'A man who stops getting news starts looking for it. Watch your mirrors, nephew.', cast.junior],
    ]);
    const b = await choose(g, 'Uncle Sergio asks about Enzo', ['Calm: a week without talking counts for something (recommended)', 'He still talks too much: another month of soda']);
    await talk(g, b === 0 ? [
      [TONY, 'A whole week, and not one word on any napkin. For Enzo, that is a miracle. The church should hear about it.', cast.tony],
      [JUNIOR, 'One week. I will write it down. ...On a napkin.', cast.junior],
      [CHRIS, 'Is that a joke, Uncle Sergio? You do not make jokes.', cast.chris],
    ] : [
      [TONY, 'Another month of soda, Enzo. A week is a start. A month is a habit.', cast.tony],
      [CHRIS, 'Soda gives me hiccups.', cast.chris],
      [JUNIOR, 'Good. A man with hiccups cannot talk.', cast.junior],
    ]);
  });
  // Home, late. She has found a napkin with handwriting on it in his coat, and she has her own idea whose it is.
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'This was in your coat. A napkin, with writing on it. "E. said nothing. N.B. watered the fern." Whose writing is this, Nico?', cast.carmela],
      [TONY, 'That is one of the four drafts.', cast.tony],
      [CARMELA, 'Drafts. Of a napkin. Nico, who writes you napkins?', cast.carmela],
    ]);
    const d = await choose(g, 'Gina wants to know about the napkin', ["Calm: tell her the truth: it is Augie's, and it was for the man in the raincoat (recommended)", 'Say it is a phone number somebody gave you at the bar']);
    await talk(g, d === 0 ? [
      [TONY, 'Augie wrote it. For the man in the raincoat. So he would read that Enzo said nothing, and stop asking you about Enzo.', cast.tony],
      [CARMELA, '...Augie has very neat handwriting. I did not expect that.', cast.carmela],
      [CARMELA, 'Thank you for telling me. Next time tell me before I find it in your coat.', cast.carmela],
    ] : [
      [TONY, 'A phone number. Somebody at the bar. I do not even know who.', cast.tony],
      [CARMELA, 'A phone number that says "N.B. watered the fern". Nico, I know Augie\'s handwriting. He writes our Christmas cards. Go and water your fern.', cast.carmela],
    ]);
  }, { night: 1 });
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode twenty-three complete', 5000);
}

// ========== Episode 24: The Weekly Column ==========
// Augie has written the fed a boring napkin every Friday since the lifebuoy, and this Friday the fed wrote back.
// Every line is written for the game.

const HOBIE = 'Hobie Lusk';
const LUSK_LOOK = { jacket: 0x3b4a66, shirt: 0xd9c7a0, tee: true, pants: 0x23232b, hair: 0x8a5a2b, hairMesh: 'buzzed', bulk: 0.9, stubble: 0.4 };
// Hold F for `need` seconds (a tap helps too), with the pips in the objective.
async function holdF(g, text, need) {
  let held = 0, last = g.time;
  await g.until(() => {
    const dt = Math.min(0.1, g.time - last); last = g.time;
    held = g.keys.KeyF ? held + dt : Math.max(0, held - dt * 0.35);
    if (g.consume('KeyF')) held += 0.5;
    const pips = Math.min(8, Math.floor(held / need * 8));
    g.hud.objective(`${text}: press <b>F</b> and hold it. &nbsp; <b>${'▮'.repeat(pips)}${'▯'.repeat(8 - pips)}</b>`);
    return held >= need;
  });
  g.hud.objective();
}

// ---------- 1. Letters Page ----------
// Until now the box went one way. A reply means the fed is talking back, and the crew must read it first.

async function lettersPage(g) {
  const { pier } = g.places, p = g.player, s = pier.start, e = pier.end, l = Math.hypot(s.x - e.x, s.z - e.z) || 1;
  const ux = (s.x - e.x) / l, uz = (s.z - e.z) / l, road = (k, w) => ({ x: s.x + ux * k + uz * w, z: s.z + uz * k - ux * w });

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Letters Page', 'Friday, half past ten');
  await phone(g, PAULIE, 'Nico. I went by the pier to look at my work. You know, like a painter. He left something. In the box. For me.');
  await phone(g, TONY, 'Do not touch it.');
  await phone(g, PAULIE, 'I did not touch it. I looked at it very hard. And a patrol car does the sand road at eleven, so you want to be quick.');
  g.hud.card();
  if (!await against(g, s, '<b>Drive</b> to the <b>pier</b> before the patrol car\'s round.', 90, { r: 8 })) {
    await say(g, TONY, 'Eleven already. Fine. I am a man who likes the sea at night. Again.', 3);
    await reach(g, s, '<b>Drive</b> to the <b>pier</b>.', { how: 'car', r: 8 });
  }
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  await say(g, '', 'He had one foot on the boards when the headlamps came round the bend in the sand road.', 3.2);
  p.locked = false;
  await headlamps(g, road(10, 60), road(10, -60), 'Headlamps on the sand road: the patrol car. <b>Keep still</b> until it has gone by.',
    'The patrol car slowed, and a torch found a man on a pier at night. That is not how it went. Again.');
  await reach(g, e, '<b>Walk</b> out to the <b>lifebuoy box</b> at the end of the pier: the yellow marker.', { r: 2.2, how: 'foot' });
  p.locked = true;
  p.human.play('interact', 'idle');
  await holdF(g, 'Fish the napkin out from behind the lifebuoy', 1.6);
  g.sfx?.click();
  await say(g, '', 'A napkin from the diner, folded in four. Small, careful capitals, in blue ink.', 3);
  await say(g, '', '"VERY GOOD. MORE DETAIL PLEASE. WHO IS THE TALL ONE AT MANCUSO\'S? P."', 3.4);
  await say(g, TONY, 'He wants detail. He wants a tall one. There is no tall one. We are a short family.', 3.4);
  p.locked = false;
  await reach(g, s, '<b>Walk</b> back to your car, quietly.', { r: 4, how: 'foot' });
  p.locked = true;
  await say(g, '', 'He put it in his inside pocket, next to his heart, which was a place he did not want it.', 3.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. Fan Mail ----------
// A friend who enjoys writing to the fed this much is a worry. Nico follows before he accuses.

async function fanMail(g) {
  const { satriale, bar } = g.places, p = g.player, sway = kerbWay(satriale.kerb, satriale.door), bway = kerbWay(bar.kerb, bar.door);
  const lot = sway(12), watch = sway(-26), park = bway(-30), ap = bway(4, -2.4), bp = bway(5.4, -2.4);
  const overheard = [
    [PAULIE, 'Listen to this one, Bianca. "The fern is thriving. Big Mo had the soup." Is it too much? I think the soup is too much.'],
    [ADRIANA, 'Augie, it is a napkin for a policeman. It is not a poem.'],
    [PAULIE, 'Everything is a poem if you do it right. He said "very good". Nobody ever wrote me "very good". Not the nuns. Not my mother.'],
    [ADRIANA, 'So write him the tall one. Write him something tall and stupid, and then come inside, it is cold.'],
  ];

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Fan Mail', 'Saturday afternoon');
  await say(g, '', 'Augie had not stopped smiling since Friday. He smiled at the meat slicer. He smiled at a parking ticket.', 3.6);
  g.hud.card();
  const sedan = propCar(g, lot, satriale.kerb.h, MAROON);
  await reach(g, watch, '<b>Drive</b> to <b>Mancuso\'s</b>. Park up the street: Augie must not see you.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'At three Augie came out with a fresh packet of napkins and a new pen, and got into his sedan humming.', 3.4);
  p.locked = false;
  for (let tries = 0; ; tries++) {
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    dispatch(g, sedan, sedan.pos, bar.kerb, 9);
    if (await tail(g, sedan, bar.kerb, '<b>Follow</b> Augie\'s maroon sedan, and don\'t lose it. Not too close: he knows your car.')) break;
    if (tries >= 1) { await say(g, TONY, 'Gone. On a Saturday Augie only goes one place after the shop: the bar.', 3.2); break; }
    p.locked = true;
    await say(g, '', 'Gone. Nico went back to Mancuso\'s, and there was Augie, back for the pen he had left on the counter.', 3.4);
    await cut(g, () => { atWheel(g, watch); sedan.nav = null; sedan.pos.set(lot.x, 0, lot.z); sedan.heading = satriale.kerb.h; sedan.speed = 0; sedan.sync?.(); });
    p.locked = false;
  }
  p.locked = true;
  const augie = actor(g, 'paulie', ap, toward(ap, bp)), bianca = actor(g, 'adriana', bp, toward(bp, ap));
  await cut(g, () => { sedan.nav = null; const st = bway(10); sedan.pos.set(st.x, 0, st.z); sedan.heading = bar.kerb.h; sedan.speed = 0; sedan.sync?.(); atWheel(g, park); if (p.car) g.leaveCar(); g.cam.fixed = null; });
  await say(g, '', 'The bar. Augie and Bianca out front, Bianca with a cigarette, Augie with a napkin he was reading out loud.', 3.6);
  p.locked = false;
  // Close enough to hear, not so close Augie looks round. He is red on the radar; his radius is how near is too near.
  const blip = { x: ap.x, z: ap.z, color: '#ff3b4a', r: 4 };
  g.blips.push(blip);
  for (let tries = 0; ; tries++) {
    let heard = 0, free = 0, last = g.time, seen = false, line = -1;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last), d = Math.hypot(p.pos.x - ap.x, p.pos.z - ap.z), close = !p.car && d < 12; // (12 m: the pilot keeps 9.5 m from a watcher)
      last = g.time;
      if (!p.locked && !g.paused) { free += dt; if (close) heard += dt; }
      seen = !p.car && d < 4;
      const k = Math.floor(heard / 4);
      if (close && k !== line && overheard[k]) { line = k; g.hud.subtitle(...overheard[k]); }
      g.eavesdrop = { near: close, seen, radius: 12, meter: Math.min(1, heard / 16) };
      const pips = Math.round(Math.min(1, heard / 16) * 8);
      g.hud.objective(`<b>Walk</b> close enough to hear them, on foot, but keep away from Augie: don't let him see you. &nbsp; <b>${'▮'.repeat(pips)}${'▯'.repeat(8 - pips)}</b>`);
      return seen || heard >= 16 || free > 90; // (90 s and he has heard enough: the bot is not left standing in the street)
    });
    g.hud.objective();
    g.hud.subtitle();
    if (!seen || tries >= 2) break;
    p.locked = true;
    await fade(g, 1, 0.6);
    await say(g, '', 'Augie started to turn round. Nico read a bus timetable very closely, all the way back to his car.', 3.4);
    place(g, park, toward(park, ap));
    await fade(g, 0, 0.6);
    p.locked = false;
  }
  g.eavesdrop = null;
  g.blips.splice(g.blips.indexOf(blip), 1);
  p.locked = true;
  await cut(g, () => { dismiss(g, augie, bianca); g.removeCar(sedan); g.cam.fixed = null; });
  await say(g, TONY, 'He is not a rat. He is worse. He is a writer.', 2.8);
  await phone(g, CHRIS, 'Uncle Nico, is it true Augie has a column with the government? Because I could write a column. I have opinions. I have a lot of opinions.');
  await say(g, TONY, 'That is exactly the problem, Enzo.', 2.6);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Writer's Block ----------
// The nephew who wants to be made sees the column as a promotion. Trusting his words (family) or the safe hand
// (business) is decided here.

async function writersBlock(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card("Writer's Block", "Tuesday, four o'clock");
  await say(g, '', 'In the waiting room a man was doing a crossword in pen. Nico watched him for ten minutes, and did not trust him.');
  g.hud.card();
  await toMelfi(g, "Tuesday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [TONY, 'My oldest friend has a pen pal. The pen pal works for the government. They are getting along very well.'],
    [MELFI, 'Does that frighten you?'],
    [TONY, 'He is not saying anything true. He is just enjoying it. A man who enjoys it, one day he runs out of things that are not true.'],
    [MELFI, 'And your nephew?'],
    [TONY, 'My nephew wants the job. He thinks if the government reads him on Fridays, he is somebody. He thinks it is a promotion.'],
    [MELFI, 'So who holds the pen this week: the friend you worry about, or the nephew you worry about?'],
  ]);
  const enzo = await choose(g, 'Who writes the next napkin?', ['Calm: let Enzo write it, and read it before it goes (recommended)', 'Deal: Augie keeps the column. Enzo goes back to soda']) === 0;
  (g.choices ??= {}).column = enzo ? 'enzo' : 'augie';
  await therapy(g, enzo ? [
    [TONY, 'Enzo writes it. I read it. If he can write the government a page of nothing, he can keep his mouth shut anywhere.'],
    [MELFI, 'You are giving him something to be trusted with.'],
    [TONY, 'A napkin. It is a small thing to be trusted with. That is why I picked it.'],
  ] : [
    [TONY, 'Augie keeps it. He is good at it. Too good, but good. And Enzo is not ready to be boring on purpose.'],
    [MELFI, 'How will Enzo hear that?'],
    [TONY, 'Loudly. Enzo hears everything loudly.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. The Tall One ----------
// The fed asked who the tall one is. The cheapest answer that looks true is a dummy he can photograph from his car.

async function tallOne(g) {
  const { pawn, satriale } = g.places, p = g.player, enzo = g.choices?.column !== 'augie';
  const pway = kerbWay(pawn.kerb, pawn.door), sway = kerbWay(satriale.kerb, satriale.door), win = sway(4, -2.6), stand = sway(4, -1.2), fp = sway(-12, 8);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('The Tall One', 'Wednesday morning');
  await phone(g, enzo ? CHRIS : PAULIE, enzo
    ? 'Uncle Nico, I wrote it. "The tall one is my cousin from out of town. He is very tall. He does not talk." Is that good? I made up a cousin.'
    : 'Nico, I wrote it. "The tall one is a coat stand. We hang our hats on him." It is the best line I ever wrote.');
  await phone(g, TONY, 'Then the man is going to come and look. So we give him a tall one to look at.');
  await phone(g, PUSSY, 'The pawnbroker has a dummy from the old tailor\'s. Six foot four. My old suit fits it like it fitted me, before the cannoli.');
  g.hud.card();
  await reach(g, pway(-6), '<b>Drive</b> to the <b>pawnbroker\'s</b>. The tall one is waiting.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'They folded the tall one into the back seat, in Big Mo\'s brown suit. Its feet stuck out of the window. Its head was only resting on.', 3.8);
  p.locked = false;
  const load = careful(g, 'The tall one', 'At a bump the head came off and rolled under the pedals. Nico drove back to the pawnbroker\'s, and they put it on again with tape.', () => atWheel(g, pway(-6)));
  await load.to(sway(-6), '<b>Drive</b> the tall one to <b>Mancuso\'s</b>. Gently: its head comes off.');
  load.stop();
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  p.locked = false;
  await reach(g, stand, '<b>Walk</b> the tall one to <b>Mancuso\'s window</b>.', { r: 1.8, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, win);
  p.human.play('interact', 'idle');
  await holdF(g, 'Stand the tall one in the window, facing the street', 2);
  const dummy = extraAt(g, win, toward(win, satriale.kerb), 'idle');
  await say(g, '', enzo ? 'Enzo stood back and looked at it. "That is my cousin," he said, and he sounded proud of him.' : 'Augie hung his hat on it. "Coat stand," he said. "I am a man of my word."', 3.4);
  // He comes and looks, from across the street. Nico takes the picture of the man taking the picture.
  const sedan = propCar(g, sway(-15, 8), satriale.kerb.h, BROWN), agent = actor(g, 'agent', fp, toward(fp, win));
  await cut(g, () => { g.cam.fixed = null; p.heading = toward(p.pos, fp); }, 0.5);
  await say(g, '', 'At eleven a brown sedan parked across the street. A man in a raincoat got out with a camera, and photographed the window for a long time.', 3.8);
  await photograph(g, agent, 'Pembrook, photographing the tall one', spot(p.pos, 0, 0));
  g.cam.fixed = null;
  await say(g, TONY, 'There. Now we both have a picture. His is of a dummy. Mine is of a dummy too.', 3.2);
  await cut(g, () => { dismiss(g, agent, dummy); g.removeCar(sedan); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. Wrong Box ----------
// A rival crew reading the fed's mail is a rival crew finding out what the fed knows about them.

async function wrongBox(g) {
  const { pier, satriale } = g.places, p = g.player, s = pier.start, e = pier.end, l = Math.hypot(s.x - e.x, s.z - e.z) || 1;
  const ux = (s.x - e.x) / l, uz = (s.z - e.z) / l, watch = { x: s.x + ux * 18 + uz * 14, z: s.z + uz * 18 - ux * 14 }, enzo = g.choices?.column !== 'augie';

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Wrong Box', 'Friday, a quarter to ten');
  await say(g, '', 'The napkin was in the box by nine. Nico wanted to see the fed\'s face when he read about the tall one.', 3.4);
  g.hud.card();
  await reach(g, watch, '<b>Drive</b> to the <b>pier</b>. Park back from it, lights off, and watch the box.', { how: 'car', r: 8 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'At ten to ten a man walked out along the pier. Not a raincoat: a windcheater. He read the napkin with a lighter, put it in his pocket, and ran.', 3.8);
  await say(g, TONY, 'That is not Pembrook. Pembrook does not run. Pembrook does not own a windcheater.', 3);
  const sedan = propCar(g, { x: s.x + ux * 6 - uz * 22, z: s.z + uz * 6 + ux * 22 }, toward(s, watch) + Math.PI / 2, GREY);
  p.locked = false;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  await runDown(g, sedan, '<b>Stop the</b> grey sedan: ram it, or block its way. He has the napkin.', { speed: 13 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  const side = { x: sedan.pos.x + Math.cos(sedan.heading) * 1.9, z: sedan.pos.z - Math.sin(sedan.heading) * 1.9 }, hobie = extraAt(g, side, toward(side, p.pos), 'idle', LUSK_LOOK);
  g.sfx?.carDoor();
  frame(g, p.pos, side, { dist: 4.4 });
  await talk(g, [
    [HOBIE, 'Okay! Okay. Hobie Lusk. I drive for Mr. Ferro. Every Friday at ten to ten I read the box, and I put it back. Tonight I panicked.', hobie],
    [TONY, 'Aldo reads the government\'s mail.', p],
    [HOBIE, 'Mr. Ferro says, if he reads what you tell the fed, he knows what the fed knows about you. And what it does not know about him. It is cheaper than a lawyer.', hobie],
    [TONY, 'What did it say tonight?', p],
    [HOBIE, enzo ? '"My cousin the tall one says hello. He is still very tall." Then a drawing. Is that a horse?' : '"The coat stand had a quiet week. So did we." Mr. Ferro likes those. He reads them to his wife.', hobie],
  ]);
  await handover(g, hobie, { hex: 0xf4f4f0, sound: false });
  g.cam.fixed = null;
  await say(g, '', 'Far back on the sand road, a pair of headlamps came on, and started down towards the pier. Ten o\'clock exactly.', 3.4);
  dismiss(g, hobie);
  p.locked = false;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  if (!await against(g, satriale.kerb, '<b>Get clear</b> of the pier before Pembrook finds two cars and no napkin. Drive to <b>Mancuso\'s</b>.', 75, { r: 8 })) {
    await say(g, '', 'In the mirror Nico saw a torch go along the pier, stop at an empty box, and stay there for a long time.', 3.4);
    await reach(g, satriale.kerb, '<b>Drive</b> to <b>Mancuso\'s</b>.', { how: 'car', r: 8 });
  }
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await phone(g, PAULIE, 'He found the box empty? Nico, he is going to think I have writer\'s block. My readers are going to think I died.');
  await say(g, TONY, 'You have two readers, Augie. One of them is Aldo.', 2.8);
  g.removeCar(sedan);
  g.pardon?.();
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. The Weekly Column ----------
// The table settles Aldo and the pen, which is business. The kitchen settles a napkin Gina read, which is family.

async function weeklyColumn(g) {
  const { bing } = g.places, p = g.player, enzo = g.choices?.column !== 'augie';

  await g.wait(1);
  g.setNight(1);
  g.hud.card('The Weekly Column', 'Saturday night');
  await phone(g, JUNIOR, 'Nico. I hear Aldo Ferro reads our napkins to his wife. The Pelican, tonight. Bring the writer.');
  g.hud.card();
  await reach(g, bing.park, '<b>Drive</b> to the <b>Pink Pelican</b>. Uncle Sergio wants the writer at the table.', { r: 7 });
  await bingRoom(g, 'tableCam', room => {
    const sit = (look, n) => actor(g, look, room.seats[n], room.seats[n].h, 'sit');
    return { tony: sit('tony', 5), junior: sit('junior', 0), chris: sit('christopher', 1), augie: sit('paulie', 4) };
  }, async cast => {
    await say(g, '', 'On the table: a napkin with a horse on it, or a dog, and a photograph of a shop dummy in a brown suit, which Big Mo said he wanted back.', 3.8);
    await talk(g, [
      [JUNIOR, 'So. The government writes to us, and Aldo Ferro reads it first. Who is the writer?', cast.junior],
      [enzo ? CHRIS : PAULIE, enzo ? 'Me, Uncle Sergio. I invented a cousin. He is very tall.' : 'Me. I invented a coat stand. Some people say it is my best work.', enzo ? cast.chris : cast.augie],
      [TONY, 'And Aldo has a man who reads the box at ten to ten, every Friday, and puts it back.', cast.tony],
    ]);
    const a = await choose(g, 'Aldo reads the box', ['Respect: let him. Write the napkin for two readers from now on (recommended)', 'Deal: move the drop, and let Aldo read an empty box']);
    await talk(g, a === 0 ? [
      [TONY, 'Let him read it. We write it for two now. The fed gets nothing, and Aldo gets nothing with a nice drawing.', cast.tony],
      [JUNIOR, 'A man who thinks he is reading your secrets does not go looking for them. Good.', cast.junior],
      [PAULIE, 'Two readers. I am syndicated.', cast.augie],
    ] : [
      [TONY, 'We move the drop. Tell Pembrook the box is wet. Aldo\'s man can read the sea.', cast.tony],
      [JUNIOR, 'And when Aldo stops getting news, he will come and ask for it. Watch him, nephew.', cast.junior],
    ]);
    const b = await choose(g, 'Who keeps the pen?', enzo
      ? ['Calm: Enzo keeps it, if every napkin crosses your desk first (recommended)', 'Augie takes it back. One cousin is enough']
      : ['Calm: Augie keeps it, and Enzo reads every one before it goes (recommended)', 'Give it to Enzo. Augie is enjoying it too much']);
    await talk(g, b === 0 ? [
      [TONY, enzo ? 'Enzo keeps it. Every napkin comes to me first. If there is a horse, I want to know it is a horse.' : 'Augie keeps it. Enzo reads them first. He learns how to say nothing, slowly, in writing.', cast.tony],
      [CHRIS, enzo ? 'It is a horse, Uncle Sergio. It was always a horse.' : 'I get to read the government\'s mail before the government. That is almost a promotion.', cast.chris],
      [JUNIOR, 'Almost. Write that down.', cast.junior],
    ] : [
      [TONY, enzo ? 'Augie takes it back. Enzo, the cousin goes back out of town. Tonight.' : 'Enzo takes it. Augie, you are enjoying this too much, and that is how men get into trouble.', cast.tony],
      [PAULIE, enzo ? 'I will look after the cousin. I will write that he moved to the mountains.' : 'Enjoying it? I was suffering. For my art.', cast.augie],
      [CHRIS, enzo ? 'He was a good cousin.' : 'I already have a first line. "Nothing happened, and I was there."', cast.chris],
    ]);
  });
  // Home, late. She has found one of the drafts, and she has notes.
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'Another napkin in your coat. This one says "the tall one". With a little drawing. Nico, I have read it four times and I still do not know who the tall one is.', cast.carmela],
      [TONY, 'Nobody does. That is the idea.', cast.tony],
      [CARMELA, 'Is somebody in this family writing to the police?', cast.carmela],
    ]);
    const d = await choose(g, 'Gina wants to know about the napkins', ['Calm: tell her: it is a column of nothing, for the fed, and now for Aldo too (recommended)', 'Say it is a game the boys play at the bar']);
    await talk(g, d === 0 ? [
      [TONY, 'We write the fed nothing, every Friday, so he stops asking you about Enzo. And now Aldo Ferro reads it too, so he stops asking about us.', cast.tony],
      [CARMELA, 'So the two men who want to hurt this family are both reading Augie.', cast.carmela],
      [CARMELA, '...Tell him the commas are wrong. If the government is reading it, it should at least be spelled right.', cast.carmela],
    ] : [
      [TONY, 'It is a game. The boys at the bar. You draw a tall man, and you pass it on.', cast.tony],
      [CARMELA, 'A game. You are forty-six years old. Fine. Next time draw me something, Nico. You never draw me anything.', cast.carmela],
    ]);
  }, { night: 1 });
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode twenty-four complete', 5000);
}

// ========== Episode 25: Situations Vacant ==========
// Aldo Ferro has let go of the driver who read the lifebuoy box, and the driver wants a job with Nico.
// Every line is written for the game.

// ---------- 1. Help Wanted ----------
// A rival crew putting a man out on the street outside Nico's shop is a message to Nico. Fists, so it is remembered, not reported.

async function helpWanted(g) {
  const { satriale } = g.places, p = g.player, way = kerbWay(satriale.kerb, satriale.door);
  const lp = way(2, -2.4), m1 = way(3.6, -1.6), m2 = way(0.4, -1.6), hp = way(5.4, -2.4), ep = way(-6, -1.6), stand = way(-1.2, -1.6);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Help Wanted', 'Monday morning');
  await phone(g, PAULIE, 'Nico. Aldo\'s driver, the one in the windcheater, is sitting on our bench with a cardboard box. And now Lyle Teague is here with two big fellas, and nobody is buying sausage.');
  await phone(g, TONY, 'On our bench.');
  await phone(g, PAULIE, 'Our bench, Nico. I painted it Sunday.');
  g.hud.card();
  const lyle = actor(g, 'eddie', lp, toward(lp, stand)), men = [actor(g, 'trucker', m1, toward(m1, stand)), actor(g, 'kolar', m2, toward(m2, stand))];
  const hobie = extraAt(g, hp, toward(hp, lp), 'idle', LUSK_LOOK), enzo = actor(g, 'christopher', ep, toward(ep, lp));
  await reach(g, way(-14), '<b>Drive</b> to <b>Mancuso\'s</b>. Lyle Teague is outside with two of Aldo\'s men.', { r: 7 });
  await reach(g, stand, '<b>Walk</b> up to Lyle Teague.', { r: 1.8, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, lp);
  frame(g, p.pos, lp, { dist: 4.8 });
  await talk(g, [
    [TEAGUE, 'Nico. Nothing for you. Mr. Ferro let this one go on Friday, and he still has the car keys. And a week\'s pay he did not earn.', lyle],
    [HOBIE, 'I gave you the keys, Lyle. On Saturday. You put them in your pocket.', hobie],
    [TEAGUE, 'Then the boys will look for them. In his pockets. Then in his teeth.', lyle],
    [CHRIS, 'Nico, he came to us. He is ours now, kind of. Let me...', enzo],
    [TONY, 'Stay there. Lyle, this is my bench, and my street, and Augie just painted it.', p],
  ]);
  g.cam.fixed = null;
  // His two men step up. Fists only, and they stay down once they are down.
  const foes = men.map(h => {
    const foe = g.makeEnemy(h, { health: 70, damage: 7, cash: 20 });
    foe.die = () => { foe.health = 1; foe.dead = true; foe.ai = null; h.after = null; h.set('down'); };
    return foe;
  });
  fistsOnly(g, true);
  g.noHeat = true;
  p.locked = false;
  g.hud.objective("Lyle's two men step up. <b>Deal with</b> them. Fists only.");
  await allDown(g, foes);
  g.hud.objective();
  fistsOnly(g, false);
  p.locked = true;
  approach(g, lyle, 1.7);
  frame(g, p.pos, lyle.group.position, { dist: 4.4 });
  await talk(g, [
    [TEAGUE, 'Okay. Okay. Mr. Ferro is going to hear about this.', lyle],
    [TONY, 'Good. While you are telling him, tell him you found the keys. In your pocket.', p],
  ]);
  await cut(g, () => { dismiss(g, lyle, ...men); hobie.group.rotation.y = toward(hp, p.pos); g.cam.fixed = null; });
  frame(g, p.pos, hp, { dist: 4.6 });
  await talk(g, [
    [HOBIE, 'Mr. Bellacosta. I can drive. I can read. I know which nights Mr. Ferro does what. I would like a job.', hobie],
    [TONY, 'Last Friday you were reading my mail with a lighter.', p],
    [HOBIE, 'That was a job. This would also be a job. I am very loyal to whoever pays me on Fridays.', hobie],
    [CHRIS, 'Give him to me, Nico. Everybody who is anybody has a guy. I would be a guy with a guy.', enzo],
    [TONY, 'One week. He rides with me first. Then we find out whose guy he is.', p],
  ]);
  await cut(g, () => { dismiss(g, hobie, enzo); g.cam.fixed = null; });
  g.noHeat = false;
  g.pardon?.();
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. Trial Run ----------
// Before he trusts a man who read other people's mail, Nico watches what he does with his own crew's envelopes.

async function trialRun(g) {
  const { satriale, pawn, bodyshop, bar } = g.places, p = g.player, sway = kerbWay(satriale.kerb, satriale.door), ways = [pawn, bodyshop, bar].map(s => kerbWay(s.kerb, s.door));
  const hp = sway(-6, -2.4);
  // What gets said at each stop: a look for whoever comes out to the car (null: nobody does), and the lines.
  const stops = [
    [null, [[HOBIE, 'Your pawnbroker counts it twice and smiles once. Mr. Ferro\'s counts it once and never smiles. I like yours better.'], [TONY, 'You are not here to like.']]],
    ['pussy', [[PUSSY, 'Who is this?'], [HOBIE, 'Hobie. I am on trial.'], [PUSSY, 'We all are, kid. Mine is in March.']]],
    [null, [[HOBIE, 'Mr. Ferro\'s people do a bar on Thursdays too. Lyle collects. Lyle always counts it in the car before he drives it back. Nobody else counts it in the car.'], [TONY, 'Why does that matter?'], [HOBIE, 'Because when Lyle counts, it comes out shorter.']]],
  ];

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Trial Run', 'Tuesday');
  await phone(g, CHRIS, 'Uncle Nico, he is outside Mancuso\'s for eight, like you said. He has been there since seven. He polished a bumper. It was not even yours.');
  g.hud.card();
  const hobie = extraAt(g, hp, toward(hp, sway(-6)), 'idle', LUSK_LOOK);
  await reach(g, sway(-6), '<b>Drive</b> to <b>Mancuso\'s</b> and pick up Hobie.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, HOBIE, 'Good morning, Mr. Bellacosta. Three envelopes, Augie said. I will not touch them. I will not even look at them.', 3.4);
  const f = follower(g, hobie);
  p.locked = false;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>. Hobie will follow.'); await g.until(() => p.car); }
  await rounds(g, ways.map(w => w(0)), '<b>Drive</b> the week\'s round with Hobie: the <b>pawnbroker</b>, Mo\'s <b>body shop</b>, the <b>bar</b>.', async k => {
    const [look, lines] = stops[k], at = ways[k](3, -2.4), who = look ? actor(g, look, at, toward(at, p.pos)) : null;
    p.locked = true;
    if (p.car) p.car.speed = 0;
    if (who) frame(g, p.pos, at, { dist: 4.6 });
    await talk(g, lines.map(([name, text]) => [name, text, name === PUSSY ? who : null]));
    g.cam.fixed = null;
    if (who) dismiss(g, who);
    p.locked = false;
  }, { r: 6 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, HOBIE, 'Mr. Bellacosta. Do not look. There is a grey sedan two cars back. It was at the pawnbroker\'s too.', 3.4);
  await say(g, TONY, 'Friends of yours?', 2);
  await say(g, HOBIE, 'I do not have friends. I had a job.', 2.4);
  p.locked = false;
  await shake(g, '<b>Lose the</b> grey sedan. Whoever it is, he does not get to see where the money goes.', { color: GREY });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'Hobie watched the mirror until the grey sedan was gone for good, and then let out a breath he had been holding since the bar.', 3.4);
  await say(g, TONY, 'If they were his friends, he is a very good actor. If they were not, somebody wants to know where he goes now.', 3.4);
  await cut(g, () => { f.on = false; dismiss(g, hobie); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Probation ----------
// The nephew who wants to be made wants a man under him. Letting Enzo be trusted with a person (family) or the safe
// move (business) is decided here.

async function probation(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Probation', "Wednesday, four o'clock");
  await say(g, '', 'In the waiting room there was a sign: "Help wanted, front desk, apply within." Nico read it three times, as if it were about him.');
  g.hud.card();
  await toMelfi(g, "Wednesday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [TONY, 'My nephew hired a man. Well. I hired him. My nephew calls him "my guy".'],
    [MELFI, 'Who is the man?'],
    [TONY, 'He used to read my mail for the other side. Then he got scared and came over. Now a grey sedan follows him around. Or follows me.'],
    [MELFI, 'You sound as though you like him.'],
    [TONY, 'He is honest about being dishonest. In my business that is practically a reference.'],
    [MELFI, 'And Enzo?'],
    [TONY, 'Enzo wants somebody under him so badly, he would hire a coat stand.'],
    [MELFI, 'So what does Enzo learn if you let him keep this man? And what does he learn if you send him back?'],
  ]);
  const keep = await choose(g, 'Hobie Lusk', ['Calm: keep him on, as Enzo\'s man, and see who comes looking (recommended)', 'Deal: send him back to Aldo, and let him be your ear over there']) === 0;
  (g.choices ??= {}).hobie = keep ? 'keep' : 'send';
  await therapy(g, keep ? [
    [TONY, 'He stays. Enzo looks after him. If Enzo can keep one man out of trouble, maybe one day he can keep himself out of it.'],
    [MELFI, 'You are giving your nephew someone to be responsible for.'],
    [TONY, 'And somebody to blame. Everybody needs both.'],
  ] : [
    [TONY, 'He goes back to Aldo. If he likes me so much, he can tell me from over there what Aldo\'s people do on Wednesdays.'],
    [MELFI, 'And Enzo?'],
    [TONY, 'Enzo gets a speech about patience. He loves a speech, as long as it is his.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. The Grey Sedan ----------
// Following the follower is the only way to know whether Hobie is the one talking. The answer is somebody else.

async function greySedan(g) {
  const { motel } = g.places, p = g.player, keep = g.choices?.hobie !== 'send', mway = kerbWay(motel.kerb, motel.office);
  const stop = mway(10), park = mway(32), lp = mway(6, -3), ap = mway(7.4, -3), NEED = 40;
  // Said in the car while the clock runs: Hobie in the passenger seat, or Nico alone.
  const waiting = keep ? [
    [HOBIE, 'Mr. Ferro once had me sit outside a house for nine hours. It was the wrong house. He never told me whose.'],
    [HOBIE, 'Do you want a mint? I have mints. A driver always has mints.'],
    [TONY, 'Hobie. Quiet is also a thing a driver has.'],
  ] : [
    [TONY, 'A grey sedan, every Wednesday, at a motel. Either it is love, or it is business. In this town it is never love.'],
    [TONY, 'Gina would say I should be home. Gina would be right. Gina is usually right on Wednesdays.'],
  ];

  await g.wait(1);
  g.setNight(1);
  g.hud.card('The Grey Sedan', 'Wednesday night');
  if (keep) {
    await phone(g, CHRIS, 'Uncle Nico, my guy found it! The grey sedan, at the motor lodge, outside the office. He will ride with you. It was his idea. I said it was a good idea.');
    await phone(g, TONY, 'Tell your guy to bring nothing that rattles.');
  } else {
    await phone(g, HOBIE, 'Mr. Bellacosta, it is Hobie. I am back with Mr. Ferro, like you said. The grey sedan is at the motor lodge every Wednesday. Please do not tell anybody it was me.');
    await phone(g, TONY, 'Nobody would believe it was you, Hobie. That is your gift.');
  }
  g.hud.card();
  const sedan = propCar(g, stop, motel.kerb.h, GREY);
  await reach(g, park, '<b>Drive</b> to the <b>motor lodge</b>. Park up the street from the grey sedan, lights off.', { how: 'car', r: 7 });
  // The stake-out: in the car, on the yellow marker, while the clock runs. Out of the car, or driving, it stops.
  const m = g.addMarker(park.x, park.z, 6);
  { let sat = 0, free = 0, last = g.time, line = -1;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last); last = g.time;
      const on = !!p.car && near(p.pos, park, 9) && Math.abs(p.car.speed) < 2;
      if (!p.locked && !g.paused) { free += dt; if (on) sat += dt; }
      const k = Math.floor(sat / 11);
      if (on && k !== line && waiting[k]) { line = k; g.hud.subtitle(...waiting[k]); }
      g.hud.objective(`${on ? 'Stay in the <b>car</b>' : 'Get in the <b>car</b>, back'} on the yellow marker, and watch the grey sedan. Don't drive off. &nbsp; <b>${clock(Math.max(0, Math.ceil(NEED - sat)))}</b>`);
      return sat >= NEED || free > 90; // (90 s: the bot is not left parked all night)
    });
    g.hud.objective();
    g.hud.subtitle(); }
  g.removeMarker(m);
  p.locked = true;
  if (p.car) p.car.speed = 0;
  const lyle = actor(g, 'eddie', lp, toward(lp, ap)), agent = actor(g, 'agent', ap, toward(ap, lp));
  await say(g, '', 'At eleven the office door opened. Lyle Teague came out with a man in a raincoat, and they stood by the grey sedan like two men waiting for the same bus.', 3.8);
  await photograph(g, lyle, 'Lyle Teague and Agent Pembrook', spot(p.pos, 0, 0));
  g.cam.fixed = null;
  await say(g, keep ? HOBIE : TONY, keep
    ? 'That is Lyle. Lyle has never stood that close to anybody who was not paying him.'
    : 'Lyle Teague and the government, at a motor lodge, on a Wednesday. Aldo would like this picture very much.', 3.6);
  await say(g, TONY, keep ? 'So the grey sedan was not following you, Hobie. It was following me, for him.' : 'So it was never Hobie the grey sedan was following. It was me.', 3.2);
  await cut(g, () => { dismiss(g, lyle, agent); g.removeCar(sedan); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. Counts for Himself ----------
// Lyle skims Aldo's money and sells the fed what he hears. His ledger proves both, and it is worth more than a threat.

async function countsForHimself(g) {
  const { diner } = g.places, p = g.player, keep = g.choices?.hobie !== 'send', way = kerbWay(diner.kerb, diner.door);
  const lp = way(-2, -2.4), stop = way(12), seat = way(12, -2.2), watch = way(34), NEED = 120;

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Counts for Himself', 'Thursday, lunchtime');
  await phone(g, keep ? CHRIS : HOBIE, keep
    ? 'Uncle Nico, my guy says Lyle has cherry pie at the diner every Thursday, at the table outside, and he keeps a little book in the glove box. My guy knows everything. I am very proud of my guy.'
    : 'Mr. Bellacosta, it is Hobie. Lyle eats pie at the diner every Thursday, at the table outside. There is a little book in his glove box. He locks the car. He never locks the passenger side.');
  g.hud.card();
  const sedan = propCar(g, stop, diner.kerb.h, GREY), lyle = actor(g, 'eddie', lp, toward(lp, way(-2)));
  await reach(g, watch, '<b>Drive</b> to the <b>diner</b>. Park up the street from the grey sedan.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  await say(g, '', 'Lyle Teague at the pavement table with a slice of cherry pie, and the grey sedan at the kerb with a ledger in the glove box. The pie takes him two minutes. It always does.', 4);
  // Lyle is red on the radar at his table; the sedan's door is 14 m from him (the pilot keeps 9.5 m from a watcher).
  const blip = { x: lp.x, z: lp.z, color: '#ff3b4a', r: 7 };
  g.blips.push(blip);
  const from = { x: p.pos.x, z: p.pos.z };
  for (let tries = 0; ; tries++) {
    p.locked = false;
    const m = g.addMarker(seat.x, seat.z, 1.5);
    let free = 0, last = g.time, seen = false;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last);
      last = g.time;
      if (!p.locked && !g.paused) free += dt;
      seen = !p.car && near(p.pos, lp, 7);
      g.hud.objective(`Get to the <b>grey sedan</b> on foot without being seen, before Lyle finishes his pie. Keep away from <b>Lyle</b>: he is red on the radar. &nbsp; <b>${clock(Math.max(0, Math.ceil(NEED - free)))}</b>`);
      return seen || free >= NEED || (near(p.pos, seat, 1.9) && !p.car);
    });
    g.removeMarker(m);
    g.hud.objective();
    if (!seen && free < NEED) break;
    p.locked = true;
    await fade(g, 1, 0.8);
    await say(g, '', seen
      ? 'Lyle looked up from his pie. Nico became a man very interested in a parking meter, and walked back up the street.'
      : 'Lyle finished his pie, and ordered another slice, because somebody else was paying for it. Aldo, as it turned out.', 3.6);
    place(g, from, toward(from, stop));
    const out = tries >= 1; // the last try: he goes in to pay, and the pavement is empty
    if (out) { lyle.group.visible = false; g.blips.splice(g.blips.indexOf(blip), 1); }
    await fade(g, 0, 0.8);
    if (out) {
      p.locked = false;
      await reach(g, seat, 'He went in to pay. Get to the <b>grey sedan</b> now.', { r: 1.5, how: 'foot' });
      break;
    }
  }
  if (g.blips.includes(blip)) g.blips.splice(g.blips.indexOf(blip), 1);
  p.locked = true;
  p.heading = toward(p.pos, stop);
  p.human.play('interact', 'idle');
  await holdF(g, 'Lift the ledger out of the glove box, quietly', 2.4);
  g.sfx?.carDoor();
  await handover(g, null, { from: { x: seat.x, z: seat.z }, hex: 0x2a3a5a });
  p.locked = false;
  if (!await against(g, watch, '<b>Get clear</b>: back to your car before Lyle finishes his pie.', 45, { r: 6 })) {
    await say(g, '', 'Lyle came out wiping his mouth, and walked straight past a man getting into a car. Pie does that to a man.', 3.4);
    await reach(g, watch, 'Get in your <b>car</b>.', { how: 'car', r: 6 });
  }
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'Two columns, in pencil. "A." for what Aldo got, and "L." for what Lyle got, and the L. column was longer. On the back page: "P. Wednesdays. 40."', 4);
  await say(g, TONY, 'He robs Aldo, and sells the government what he hears while he is doing it. A man with two jobs. He must be exhausted.', 3.4);
  await cut(g, () => { dismiss(g, lyle); g.removeCar(sedan); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. Situations Vacant ----------
// The trade by the pond settles Lyle and Hobie, which is business. The kitchen settles who comes to the house, which is family.

async function situationsVacant(g) {
  const { park } = g.places, p = g.player, keep = g.choices?.hobie !== 'send', bench = park.bench, pond = park.pond;

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Situations Vacant', 'Friday morning');
  await phone(g, JOHNNY, 'Nico. I hear you have something of mine. A driver, or a book, or both. I am by the pond. I like ducks. Ducks do not keep books.');
  g.hud.card();
  const aldo = actor(g, 'johnnysack', spot(bench, 0, 0.2), SOUTH, 'sit');
  await reach(g, park.kerb, '<b>Drive</b> to the <b>park</b>.');
  await reach(g, spot(bench, 1.8, 1.6), 'Aldo Ferro is on the <b>bench</b> by the pond.', { r: 1.6, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, aldo.group.position);
  frame(g, p.pos, aldo.group.position, { dist: 4.4 });
  await talk(g, [[JOHNNY, 'Walk with me. At my age, you sit too long, you do not get up again.', aldo]]);
  g.cam.fixed = null;
  aldo.set('idle');
  aldo.group.position.set(bench.x + 0.6, groundAt(bench.x, bench.z), bench.z + 1.4);
  const walk = follower(g, aldo, { gap: 1.5, pace: 2.6, runs: false });
  walk.pos.copy(aldo.group.position);
  p.locked = false;
  // Two stretches of path, and what gets said on each.
  const legs = [
    [spot(pond, 11.5, 4), [[JOHNNY, keep ? 'My driver reads your napkins for a year, then one night he panics and goes to work for your nephew. You see how it looks.' : 'My driver comes back to me after one week with you, very polite, very rested. You see how it looks.'], [TONY, 'It looks like a man who was scared of me. That is not his fault. That is my reputation.']]],
    [spot(pond, 2, 12), [[JOHNNY, 'And Lyle tells me you were at the motor lodge on Wednesday. Lyle tells me many things. Lyle is very helpful.'], [TONY, 'Lyle is so helpful, Aldo, he helps two people at once.']]],
  ];
  for (const [at, lines] of legs) {
    await reach(g, at, '<b>Walk</b> round the <b>pond</b> with Aldo. Let him talk first.', { r: 2.2, how: 'foot' });
    for (const [who, text] of lines) await say(g, who, text);
  }
  p.locked = true;
  walk.stay = true;
  aldo.group.rotation.y = toward(aldo.group.position, p.pos);
  frame(g, p.pos, aldo.group.position, { dist: 4.4 });
  await say(g, '', 'Nico gave him a photograph of a motel car park, and showed him a little ledger with "A." and "L." in it. Aldo looked at both for a long time, like a man reading a bill he had already paid twice.', 4);
  const a = await choose(g, 'The photograph and the ledger', ['Respect: give Aldo both, as a gift between neighbours (recommended)', 'Deal: give him the photograph, and keep the ledger somewhere dry']);
  (g.choices ??= {}).ledger = a === 0 ? 'gift' : 'kept';
  await talk(g, a === 0 ? [
    [TONY, 'Both. A gift. Between neighbours, a man should know who is counting his money in the car.', p],
    [JOHNNY, 'From you a gift is a loan with a bow on it. ...Thank you, Nico. I mean it. A little.', aldo],
  ] : [
    [TONY, 'The picture is yours. The book stays with me, somewhere dry. In case one day you forget who told you.', p],
    [JOHNNY, 'A man who keeps another man\'s book keeps a piece of the man. Fine. I will remember who has it.', aldo],
  ]);
  const b = await choose(g, 'What happens to Hobie?', keep
    ? ['Calm: he stays with Enzo, and Aldo lets him go with no hard feelings (recommended)', 'Deal: he goes back to Aldo, as part of the trade']
    : ['Calm: he stays with Aldo, and nobody lays a hand on him (recommended)', 'Deal: he comes to Enzo after all, as part of the trade']);
  const enzo = keep === (b === 0);
  g.choices.hobie = enzo ? 'enzo' : 'aldo';
  await talk(g, enzo ? [
    [TONY, 'Hobie stays with my nephew. He drives Enzo, he washes the cars, and he never reads anything again but the racing page.', p],
    [JOHNNY, 'Take him. A man who panics is no use to me. Next to your nephew, he will look calm.', aldo],
  ] : [
    [TONY, 'Hobie drives for you again, and nobody looks in his teeth. He is the only one of your people who never lied to me.', p],
    [JOHNNY, 'He drives for me. And Lyle walks. Lyle likes walking, I hear. To motels.', aldo],
  ]);
  await cut(g, () => { walk.on = false; dismiss(g, aldo); g.cam.fixed = null; });
  // Home, late. Somebody has already been to the door with flowers.
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'A young man came to the door this morning with carnations. He said his name was Hobie, and that I was the one you listen to.', cast.carmela],
      [TONY, 'He said that?', cast.tony],
      [CARMELA, 'He said a lot of things. He has very clean shoes. Nico, who is he, and how does he know where we live?', cast.carmela],
    ]);
    const d = await choose(g, 'Gina wants to know about Hobie', ['Calm: tell her: he drove for Aldo, and now he wants a job (recommended)', 'Say he sells flowers door to door']);
    await talk(g, d === 0 ? [
      [TONY, 'He drove for Aldo Ferro. Aldo let him go, and he came to us. Enzo wanted him. I wanted to know who sent him.', cast.tony],
      [CARMELA, 'And who sent him?', cast.carmela],
      [TONY, 'Nobody. That is the strange part. He just wanted a job.', cast.tony],
      [CARMELA, '...Tell him the carnations were very nice. And next time he comes to this house, he telephones first.', cast.carmela],
    ] : [
      [TONY, 'Flowers. Door to door. A very hard-working young man.', cast.tony],
      [CARMELA, 'He had one bunch, Nico, and he knew my name. Put them in water. You can do that much.', cast.carmela],
    ]);
  }, { night: 1 });
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode twenty-five complete', 5000);
}

// ========== Episode 26: Walking Papers ==========
// Aldo Ferro has let Lyle Teague go, and a man with no job has one buyer left for what he knows: the government.
// Every line is written for the game.

// ---------- 1. Pawned ----------
// A man who pawns his watch sells the next thing he owns, which is what he knows. Nico follows before he acts.

async function pawned(g) {
  const { motel, pawn } = g.places, p = g.player, mway = kerbWay(motel.kerb, motel.office), pway = kerbWay(pawn.kerb, pawn.door);
  const stop = mway(10), watch = mway(32), lp = pway(2, -2.4), stand = pway(0, -1.2);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Pawned', 'Monday morning');
  await phone(g, PAULIE, 'Nico. Lyle Teague is putting a suitcase in the grey sedan at the motor lodge. One suitcase. A man with one suitcase is a man with one plan.');
  await phone(g, TONY, 'Or no plan. Let us see which.');
  g.hud.card();
  const sedan = propCar(g, stop, motel.kerb.h, GREY);
  await reach(g, watch, '<b>Drive</b> to the <b>motor lodge</b>. Park up the street from the grey sedan.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'At nine Lyle Teague came out with a suitcase and no tie, and sat in the grey sedan for a long minute before he started it.', 3.6);
  p.locked = false;
  for (let tries = 0; ; tries++) {
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    dispatch(g, sedan, sedan.pos, pawn.kerb, 9);
    if (await tail(g, sedan, pawn.kerb, '<b>Follow</b> the grey sedan, and don\'t lose it. Not too close: Lyle knows your car.')) break;
    if (tries >= 1) { await say(g, TONY, 'Gone. A man with a suitcase and no job goes to one place first: the pawnbroker\'s.', 3.2); break; }
    p.locked = true;
    await say(g, '', 'Gone. Nico went back to the motor lodge, and there was the grey sedan again: Lyle had forgotten his razor.', 3.4);
    await cut(g, () => { atWheel(g, watch); sedan.nav = null; sedan.pos.set(stop.x, 0, stop.z); sedan.heading = motel.kerb.h; sedan.speed = 0; sedan.sync?.(); });
    p.locked = false;
  }
  p.locked = true;
  const lyle = actor(g, 'eddie', lp, toward(lp, pawn.kerb));
  await cut(g, () => { sedan.nav = null; const st = pway(9); sedan.pos.set(st.x, 0, st.z); sedan.heading = pawn.kerb.h; sedan.speed = 0; sedan.sync?.(); atWheel(g, pway(-14)); if (p.car) g.leaveCar(); g.cam.fixed = null; });
  await say(g, '', 'The pawnbroker\'s. Lyle came out rubbing his wrist where the watch had been, and counted what they gave him for it twice.', 3.6);
  p.locked = false;
  await reach(g, stand, '<b>Walk</b> up to Lyle Teague.', { r: 1.8, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, lp);
  frame(g, p.pos, lp, { dist: 4.6 });
  await talk(g, [
    [TEAGUE, 'Come to laugh, Nico? Go ahead. Twenty-two years with Aldo, and they gave me forty dollars for the watch he gave me.', lyle],
    [TONY, 'I came to see where you go next.', p],
    [TEAGUE, 'Wherever somebody pays. I know your Fridays. I sat two cars behind you for a month. There is a man in a raincoat who pays forty a Wednesday for that.', lyle],
    [TONY, 'And from me?', p],
    [TEAGUE, 'More than forty. I am at the motor lodge, the end door. I am not hard to find. That is my whole problem.', lyle],
  ]);
  await cut(g, () => { dismiss(g, lyle); g.removeCar(sedan); g.cam.fixed = null; });
  await phone(g, CHRIS, 'Uncle Nico, Augie says Lyle Teague is selling us. Let me handle it. I have been waiting my whole life to handle something.');
  await phone(g, TONY, 'You do nothing, Enzo. Nothing. Do you hear me?');
  await phone(g, CHRIS, 'I hear you.');
  await say(g, '', 'He did not sound like a man who had heard.', 2.6);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. Enzo's Idea ----------
// The nephew who wants to be made tries to earn it alone, with a tyre iron, in front of a window.

async function enzosIdea(g) {
  const { bar } = g.places, p = g.player, way = kerbWay(bar.kerb, bar.door), hobie = g.choices?.hobie === 'enzo';
  const lp = way(3, -2.4), ep = way(0.6, -2.4), stand = way(1.6, -0.6), kerb = way(-14);

  await g.wait(1);
  g.setNight(1);
  g.hud.card("Enzo's Idea", 'Tuesday night');
  await phone(g, hobie ? HOBIE : PAULIE, hobie
    ? 'Mr. Bellacosta, it is Hobie. Enzo took the tyre iron out of the trunk and went into the bar where Lyle drinks. He told me to keep the engine running. I do not think I should keep the engine running.'
    : 'Nico. Enzo just walked into the bar where Lyle drinks, with a tyre iron down his trouser leg. He walks like a man with a tyre iron down his trouser leg.');
  await phone(g, TONY, 'I am on my way. Tell him... no. Do not tell him anything.');
  g.hud.card();
  const lyle = actor(g, 'eddie', lp, toward(lp, ep)), enzo = actor(g, 'christopher', ep, toward(ep, lp));
  const late = !await against(g, kerb, '<b>Drive</b> to the <b>bar</b> before Enzo does something he cannot give back.', 100, { r: 8 });
  p.locked = true;
  place(g, stand, toward(stand, lp), kerb);
  frame(g, p.pos, lp, { dist: 4.8 });
  await say(g, '', late
    ? 'Enzo had Lyle against the wall out front, the tyre iron was out, and half the bar was at the window.'
    : 'They were out front: Enzo with one hand inside his coat, Lyle with his back to the wall, and nobody hurt yet.', 3.4);
  await talk(g, [
    [CHRIS, 'Uncle Nico! I got him. He was going to sell us. I was going to make him an example.', enzo],
    [TONY, 'An example of what? A man who does it in front of a window?', p],
    [TEAGUE, 'He is crazy, Nico. Your nephew is crazy.', lyle],
    [CHRIS, 'Say that again.', enzo],
  ]);
  g.cam.fixed = null;
  fistsOnly(g, true);
  g.noHeat = true;
  const runner = g.addNpc(lyle, { health: 500, ai: 'flee', cash: 0, stays: true });
  runner.threat = p.pos.clone();
  const found = quarry(g, runner);
  p.locked = false;
  g.hud.objective('<b>Chase down</b> Lyle Teague: he ran. Follow the <b>yellow arrow</b>.');
  // A man of forty-nine is no sprinter: boxed in, or out of breath, he gives up once Nico is on him (the pilot loops on a cornered runner).
  let mark = { x: runner.pos.x, z: runner.pos.z }, still = g.time;
  const t0 = g.time;
  await g.until(() => {
    const d = Math.hypot(runner.pos.x - p.pos.x, runner.pos.z - p.pos.z);
    if (Math.hypot(runner.pos.x - mark.x, runner.pos.z - mark.z) > 1.5) { mark = { x: runner.pos.x, z: runner.pos.z }; still = g.time; }
    return runner.health < 500 || (!p.car && d < 2.5) || (d < 12 && g.time - still > 5) || g.time - t0 > 100;
  });
  found();
  g.hud.objective();
  g.removeNpc(lyle);
  fistsOnly(g, false);
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  approach(g, lyle, 1.2);
  frame(g, p.pos, lyle.group.position, { dist: 4.2, height: 1.3, lift: 0.5 });
  await talk(g, [
    [TEAGUE, 'Okay! Okay. I am done running. I am forty-nine. Look at me.', lyle],
    [TONY, 'Nobody is going to hurt you, Lyle. Not tonight.', p],
    [TEAGUE, '"Not tonight." You know how that sounds, to a man like me? Money to get out of town, Nico, or work. Either one. Or I go to the raincoat. He does not carry a tyre iron.', lyle],
    [TONY, 'Go home. You will hear from me.', p],
  ]);
  await cut(g, () => { dismiss(g, lyle, enzo); g.cam.fixed = null; });
  await phone(g, CHRIS, 'He called me crazy, Uncle Nico. In front of people.');
  await phone(g, TONY, 'You took a tyre iron to a bar with a window. Go home. Put the iron back in the trunk, where it lives.');
  await phone(g, CHRIS, 'Everybody says wait. I have been waiting since I was nine.');
  g.noHeat = false;
  g.pardon?.();
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Severance ----------
// The clean, expensive answer (a ticket out of town) or the cheap, risky one (a job, and a man kept close) is decided here.

async function severance(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Severance', "Wednesday, four o'clock");
  await say(g, '', 'In the waiting room a man was reading the job advertisements with a pencil behind his ear. Nico sat as far from him as the room allowed.');
  g.hud.card();
  await toMelfi(g, "Wednesday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [TONY, 'There is a man who used to work for a friend of mine. He lost his job. Now all he owns is what he knows about me.'],
    [MELFI, 'And what does he want?'],
    [TONY, 'Money to leave, or a job to stay. He says it like a man reading a menu.'],
    [MELFI, 'And your nephew?'],
    [TONY, 'My nephew wanted to fix it with something from the trunk of his car. In front of a window. He wants me to see that he is serious.'],
    [MELFI, 'What will it mean to him if you fix it without him?'],
    [TONY, 'What it always means. Wait.'],
    [MELFI, 'So what are you buying this week: the man\'s silence, or your nephew\'s patience?'],
  ]);
  const bus = await choose(g, 'Lyle Teague', ['Calm: pay him to leave town: a bus ticket and an envelope (recommended)', 'Deal: give him nights at Haskell Trucking, where you can watch him']) === 0;
  (g.choices ??= {}).lyle = bus ? 'bus' : 'job';
  await therapy(g, bus ? [
    [TONY, 'He goes. A ticket, an envelope, and a long road between him and the man in the raincoat.'],
    [MELFI, 'It sounds expensive.'],
    [TONY, 'Everything clean is expensive. That is how you know it is clean.'],
  ] : [
    [TONY, 'He stays. He works nights at the truck yard, and I count him every morning, like the trucks.'],
    [MELFI, 'You would keep him close.'],
    [TONY, 'Close is where I keep everything that can hurt me. My mother taught me that. By example.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. Under the Door ----------
// The fed has lost his source and waits at the motor lodge for him to come out. Nico's offer must reach Lyle without
// Pembrook seeing who sent it.

async function underTheDoor(g) {
  const { motel } = g.places, p = g.player, bus = g.choices?.lyle !== 'job', mway = kerbWay(motel.kerb, motel.office);
  // Lyle's door is the end one on the ground floor; Pembrook stands by the office, 11 m from it and from the walk up to it
  // (the pilot keeps 9.5 m from a watcher).
  const park = mway(4), door = spot(motel.room, 8, 0), ap = spot(motel.room, -3, 2), NEED = 90;

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Under the Door', 'Thursday night');
  await say(g, '', bus
    ? 'In Nico\'s inside pocket: an envelope with a bus ticket in it, and enough money to be somebody else somewhere warm.'
    : 'In Nico\'s inside pocket: an envelope with a Haskell Trucking time card in it, Lyle\'s name already typed on the card.', 3.6);
  await phone(g, PAULIE, 'Nico, careful. The brown sedan is at the motor lodge. The raincoat is standing by the office with a paper cup, waiting for his friend to come out and play.');
  g.hud.card();
  const sedan = propCar(g, mway(-10), motel.kerb.h, BROWN), agent = actor(g, 'agent', ap, toward(ap, spot(motel.room, -3, 12)));
  await reach(g, park, '<b>Drive</b> to the <b>motor lodge</b>. Park at the kerb, lights off.', { how: 'car', r: 6 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  await say(g, '', 'Pembrook by the ice machine, sipping coffee and watching the stairs. Lyle\'s door, the end one, with the light off.', 3.4);
  const blip = { x: ap.x, z: ap.z, color: '#ff3b4a', r: 6 };
  g.blips.push(blip);
  const from = { x: p.pos.x, z: p.pos.z };
  for (let tries = 0; ; tries++) {
    p.locked = false;
    const m = g.addMarker(door.x, door.z, 1.5);
    let free = 0, last = g.time, seen = false;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last);
      last = g.time;
      if (!p.locked && !g.paused) free += dt;
      seen = !p.car && near(p.pos, ap, 6);
      g.hud.objective(`<b>Walk</b> to Lyle's door, the end one, without being seen. Keep away from <b>Pembrook</b>: he is red on the radar. &nbsp; <b>${clock(Math.max(0, Math.ceil(NEED - free)))}</b>`);
      return seen || free >= NEED || (near(p.pos, door, 1.9) && !p.car);
    });
    g.removeMarker(m);
    g.hud.objective();
    if (!seen && free < NEED) break;
    p.locked = true;
    await fade(g, 1, 0.8);
    await say(g, '', seen
      ? 'Pembrook looked over his cup. Nico became a man looking for the vending machine, and walked back to the street.'
      : 'The light went on behind Lyle\'s curtain, and off again. Nico waited in the car until the street was quiet.', 3.6);
    place(g, from, toward(from, door));
    const out = tries >= 1; // the last try: he goes into the office for more coffee, and the forecourt is empty
    if (out) { agent.group.visible = false; g.blips.splice(g.blips.indexOf(blip), 1); }
    await fade(g, 0, 0.8);
    if (out) {
      p.locked = false;
      await reach(g, door, 'He went in for more coffee. <b>Walk</b> to Lyle\'s door now.', { r: 1.5, how: 'foot' });
      break;
    }
  }
  if (g.blips.includes(blip)) g.blips.splice(g.blips.indexOf(blip), 1);
  p.locked = true;
  p.heading = toward(p.pos, spot(door, 0, -1.2));
  p.human.play('interact', 'idle');
  await holdF(g, 'Slide the envelope under Lyle\'s door, quietly', 1.8);
  await say(g, '', 'A sound inside, a chair, then nothing. The envelope did not come back out.', 2.8);
  p.locked = false;
  if (!await against(g, park, '<b>Get clear</b>: back to your car before Pembrook looks round.', 40, { r: 6 })) {
    await say(g, '', 'Pembrook looked round at a man getting into a car, and went back to watching the stairs. Coffee does that to a man.', 3.4);
    await reach(g, park, 'Get in your <b>car</b>.', { how: 'car', r: 6 });
  }
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, TONY, bus ? 'One way, Lyle. The last bus, Friday. Be on it.' : 'Nights, Lyle. Friday. And Haskell counts the trucks.', 2.8);
  await cut(g, () => { dismiss(g, agent); g.removeCar(sedan); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. One Way ----------
// Pembrook does not want his old source on a bus, or on Nico's payroll, so he follows. The clock is the last bus, or the shift.

async function oneWay(g) {
  const { motel, bridge, comley } = g.places, p = g.player, bus = g.choices?.lyle !== 'job', mway = kerbWay(motel.kerb, motel.office);
  const lp = mway(-4, -2.4), goal = bus ? bridge.start : comley.gate;

  await g.wait(1);
  g.setNight(1);
  g.hud.card('One Way', 'Friday night');
  await phone(g, TEAGUE, bus
    ? 'Nico. I got the envelope. One suitcase, and nobody to say goodbye to. Pick me up? I do not want to walk to the bridge past that raincoat.'
    : 'Nico. I got the card. Nights, at Haskell\'s. I sold the car. Pick me up? A man should not be late on his first day.');
  g.hud.card();
  const lyle = actor(g, 'eddie', lp, toward(lp, motel.kerb));
  await reach(g, mway(-4), '<b>Drive</b> to the <b>motor lodge</b> and pick up Lyle Teague.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, TEAGUE, bus ? 'One suitcase. Twenty-two years, one suitcase. Drive.' : 'I have a lunch box. I have never had a lunch box. Drive.', 2.8);
  const ride = follower(g, lyle);
  p.locked = false;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>. Lyle will follow.'); await g.until(() => p.car); }
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, TEAGUE, 'Brown sedan, two cars back. That is him. He drives like a man who puts the gas on expenses.', 3.2);
  await say(g, TONY, 'Sit low.', 1.6);
  p.locked = false;
  await shake(g, '<b>Lose the</b> brown sedan. Pembrook does not get to see where Lyle goes.', { color: BROWN });
  if (!await against(g, goal, bus ? '<b>Drive</b> Lyle to the <b>bridge</b> before the last bus.' : '<b>Drive</b> Lyle to <b>Haskell Trucking</b> before the night shift starts.', 100, { r: 8 })) {
    await say(g, TEAGUE, bus ? 'There it goes. There is another at one. I will sit at the stop with my suitcase like a song.' : 'Late on the first day. In my old job they took your fingers for less. Here they take an hour\'s pay.', 3.6);
    await reach(g, goal, bus ? '<b>Drive</b> to the <b>bridge</b>.' : '<b>Drive</b> to <b>Haskell Trucking</b>.', { how: 'car', r: 8 });
  }
  p.locked = true;
  ride.on = false;
  if (p.car) p.car.speed = 0;
  dismiss(g, lyle);
  await say(g, TEAGUE, bus ? 'Twenty-two years, and the last man who does anything for me is you. Funny.' : 'Nights. I never worked nights. I always had a man for nights.', 3.2);
  await say(g, TONY, bus ? 'It is not a favour, Lyle. It is a ticket. Do not come back on it.' : 'Now you are the man. Haskell counts the trucks at six. I count you at seven.', 3.2);
  await say(g, '', bus
    ? 'The bus pulled out with one passenger and one suitcase, and Nico watched its lights all the way across the bridge.'
    : 'Lyle Teague walked in through the yard gate with his lunch box, and did not look back. A man on his first day never does.', 3.6);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. Walking Papers ----------
// The table settles who pays and what Aldo hears, which is business. Enzo's credit and Gina's bank book are family.

async function walkingPapers(g) {
  const { bing } = g.places, p = g.player, bus = g.choices?.lyle !== 'job';

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Walking Papers', 'Saturday night');
  await phone(g, JUNIOR, 'Nico. I hear the family is paying one of Aldo Ferro\'s people. The Pelican, tonight. Bring your nephew. And the receipt.');
  g.hud.card();
  await reach(g, bing.park, '<b>Drive</b> to the <b>Pink Pelican</b>. Uncle Sergio wants to know where the money went.', { r: 7 });
  await bingRoom(g, 'tableCam', room => {
    const sit = (look, n) => actor(g, look, room.seats[n], room.seats[n].h, 'sit');
    return { tony: sit('tony', 5), junior: sit('junior', 0), chris: sit('christopher', 1), augie: sit('paulie', 4) };
  }, async cast => {
    await talk(g, [
      [JUNIOR, 'So. My nephew is paying one of Aldo Ferro\'s people. With whose money?', cast.junior],
      [TONY, bus ? 'Mine. Lyle Teague knew our Fridays. Now he knows a bus timetable, from the far end.' : 'Mine. Lyle Teague knew our Fridays. Now he knows the night shift at Haskell\'s, and I know where he is every morning.', cast.tony],
      [JUNIOR, 'Aldo let him walk. Aldo did not say he could walk to us.', cast.junior],
      [CHRIS, 'I found him first, Uncle Sergio. At the bar. I had it handled.', cast.chris],
      [PAULIE, 'He had a tyre iron handled. In front of a window.', cast.augie],
    ]);
    const a = await choose(g, 'What Aldo hears', ['Respect: tell Aldo yourself, before somebody else does (recommended)', 'Deal: tell him nothing. Lyle is our business now']);
    await talk(g, a === 0 ? [
      [TONY, 'I tell Aldo myself, tomorrow, by the pond. His man, my money, and now nobody\'s problem.', cast.tony],
      [JUNIOR, 'Good. A man who hears it from you first does not go looking for it.', cast.junior],
    ] : [
      [TONY, 'Aldo let him go. What a man does after you let him go is not your business anymore.', cast.tony],
      [JUNIOR, 'That is true. It is also the kind of true that starts a war. Watch him, nephew.', cast.junior],
    ]);
    const b = await choose(g, 'Who gets the credit?', ['Calm: Enzo found him. Give Enzo the credit, and the lesson (recommended)', 'Deal: say nothing about Enzo. He went in alone with a tyre iron']);
    await talk(g, b === 0 ? [
      [TONY, 'Enzo found him first. He did it wrong, but he found him. Next time he finds somebody, he calls me before he opens the trunk.', cast.tony],
      [CHRIS, '...That is the nicest thing you ever said about me.', cast.chris],
      [JUNIOR, 'It was half nice. Take the half.', cast.junior],
    ] : [
      [TONY, 'Nobody at this table did anything clever. I paid a man. That is all.', cast.tony],
      [CHRIS, 'I found him, Uncle Nico.', cast.chris],
      [TONY, 'You found a window, Enzo. Everybody in the bar found you.', cast.tony],
    ]);
  });
  // Home, late. She has been in his sock drawer, and she has found the bank book.
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'The bank book was in your sock drawer, Nico. A big number came out on Wednesday. Big enough that I sat down on the bed.', cast.carmela],
      [TONY, 'You were in my sock drawer?', cast.tony],
      [CARMELA, 'I was putting your socks in it. That is what it is for. Where did the money go?', cast.carmela],
    ]);
    const d = await choose(g, 'Gina wants to know about the money', [bus
      ? 'Calm: tell her: it bought a man a way out of town, so he would not talk (recommended)'
      : 'Calm: tell her: it set a man up in a job, so he would not talk (recommended)', 'Say you lent it to Enzo']);
    await talk(g, d === 0 ? [
      [TONY, bus ? 'A man who knew too much about us needed a bus ticket, and a start somewhere else. I bought both.' : 'A man who knew too much about us needed a job. I found him one where I can see him.', cast.tony],
      [CARMELA, 'So we pay people now not to talk about us. Like a subscription.', cast.carmela],
      [CARMELA, '...Next time you buy somebody\'s silence, Nico, tell me first. I would like a little of it in this house.', cast.carmela],
    ] : [
      [TONY, 'Enzo. A loan. He wants to start something.', cast.tony],
      [CARMELA, 'Enzo came for dinner on Thursday and asked to borrow twenty dollars, Nico. Put the book back where you found it. I will know if it moves.', cast.carmela],
    ]);
  }, { night: 1 });
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode twenty-six complete', 5000);
}

// ========== Episode 27: Clean Money ==========
// After the bank book, Gina buys a third of Bean Scene with her own savings, and two brothers from over the bridge are
// already collecting there in Nico's name. Every line is written for the game.

const CAL = 'Cal Dunleavy', OZZIE = 'Ozzie Dunleavy', ROSA = 'Rosa Kemp', MUSTARD = 0x9a7b2c;
const ROSA_LOOK = { body: 'female', shirt: 0xc8553d, pants: 0x3a2a1c, tucked: true, shoes: 0xf2efe8, hair: 0x5a3a22, hairMesh: 'long', age: 0.5 };

// ---------- 1. Silent Partner ----------
// The shop is hers and the morning is hers, so Nico does not make a scene. He follows the envelope.

async function silentPartner(g) {
  const { cafe, bar } = g.places, p = g.player, cway = kerbWay(cafe.kerb, cafe.door), bway = kerbWay(bar.kerb, bar.door);
  const stop = cway(10), watch = cway(-26), rp = cway(7.6, -2.4), cp = cway(9, -2.4), park = bway(-30);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Silent Partner', 'Monday morning');
  await phone(g, CARMELA, 'Nico, come by Bean Scene at ten. I have a surprise. Do not bring Augie. Bring your wallet: everybody pays for the coffee.');
  await phone(g, TONY, 'Since when do you go to Bean Scene?');
  await phone(g, CARMELA, 'Since Friday. Since I own a third of it. With my own money, from my own book. Ten o\'clock.');
  g.hud.card();
  const pickup = propCar(g, stop, cafe.kerb.h, MUSTARD, 'pickup');
  const rosa = extraAt(g, rp, toward(rp, cp), 'idle', ROSA_LOOK), cal = actor(g, 'trucker', cp, toward(cp, rp));
  await reach(g, watch, '<b>Drive</b> to <b>Bean Scene</b>, the coffee bar. Park up the street: it is her morning.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'A new card in the window: "Under new management (one third)." On the pavement, Rosa Kemp, who owns the other two thirds, was handing an envelope to a big man in a work jacket.', 4);
  await talk(g, [
    [ROSA, 'Same as every Monday. For Mr. Bellacosta. Tell him the new partner says hello.', rosa],
    [CAL, 'Mr. Bellacosta says thank you very much. Mr. Bellacosta says see you next Monday.', cal],
  ]);
  await say(g, TONY, 'Mr. Bellacosta has never seen that man in his life.', 2.8);
  await cut(g, () => { dismiss(g, rosa, cal); });
  p.locked = false;
  for (let tries = 0; ; tries++) {
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    dispatch(g, pickup, pickup.pos, bar.kerb, 9);
    if (await tail(g, pickup, bar.kerb, '<b>Follow</b> the mustard pickup, and don\'t lose it. Not too close: not in front of her shop.')) break;
    if (tries >= 1) { await say(g, TONY, 'Gone. Men who collect on a Monday drink on a Monday. The bar.', 3); break; }
    p.locked = true;
    await say(g, '', 'Gone. Nico went back to Bean Scene, and there was the mustard pickup again: the big man had come back for a muffin. He did not pay for it.', 3.6);
    await cut(g, () => { atWheel(g, watch); pickup.nav = null; pickup.pos.set(stop.x, 0, stop.z); pickup.heading = cafe.kerb.h; pickup.speed = 0; pickup.sync?.(); });
    p.locked = false;
  }
  p.locked = true;
  await cut(g, () => { pickup.nav = null; const st = bway(10); pickup.pos.set(st.x, 0, st.z); pickup.heading = bar.kerb.h; pickup.speed = 0; pickup.sync?.(); atWheel(g, park); g.cam.fixed = null; });
  await say(g, '', 'The bar. The big man got out with the envelope, and a smaller man with the same nose met him at the door. They went in laughing.', 3.6);
  await phone(g, PAULIE, 'Mustard pickup, two brothers, one nose? The Dunleavy boys, from over the bridge. Cal is the big one. Ozzie is the one who thinks. They used to do gutters.');
  await phone(g, TONY, 'Now they do my name. In my wife\'s shop. Find out who they work for.');
  await phone(g, PAULIE, 'Nobody works for the Dunleavys, Nico. That is the whole joke about the Dunleavys.');
  await cut(g, () => { g.removeCar(pickup); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. The Dunleavy Boys ----------
// Before he touches two men who use his name, he needs to know whether anybody stands behind them. Nobody comes out.

async function dunleavyBoys(g) {
  const { bar } = g.places, p = g.player, way = kerbWay(bar.kerb, bar.door);
  const stop = way(10), park = way(-30), cp = way(8.6, -2.4), op = way(10, -2.4), NEED = 40;
  // Said in the car while the clock runs.
  const waiting = [
    [TONY, 'Gutters. Now they do envelopes, with my name on the front. In America that is called going up in the world.'],
    [TONY, 'A third of a coffee bar. She did not ask me. Twenty years, and she did not ask me. ...Good for her. I think.'],
    [TONY, 'If somebody is behind them, he comes out of that door. If nobody is, it is worse. It means my name works without me.'],
  ];

  await g.wait(1);
  g.setNight(1);
  g.hud.card('The Dunleavy Boys', 'Monday night');
  await say(g, '', 'Nico brought a sandwich, a flask, and the camera with the long lens that Morty swore he had never lent to anybody.', 3.4);
  g.hud.card();
  const pickup = propCar(g, stop, bar.kerb.h, MUSTARD, 'pickup');
  await reach(g, park, '<b>Drive</b> to the <b>bar</b>. Park up the street from the mustard pickup, lights off.', { how: 'car', r: 7 });
  // The stake-out: in the car, on the yellow marker, while the clock runs. Out of the car, or driving, it stops.
  const m = g.addMarker(park.x, park.z, 6);
  { let sat = 0, free = 0, last = g.time, line = -1;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last); last = g.time;
      const on = !!p.car && near(p.pos, park, 9) && Math.abs(p.car.speed) < 2;
      if (!p.locked && !g.paused) { free += dt; if (on) sat += dt; }
      const k = Math.floor(sat / 11);
      if (on && k !== line && waiting[k]) { line = k; g.hud.subtitle(...waiting[k]); }
      g.hud.objective(`${on ? 'Stay in the <b>car</b>' : 'Get in the <b>car</b>, back'} on the yellow marker, and watch the bar door. Don't drive off. &nbsp; <b>${clock(Math.max(0, Math.ceil(NEED - sat)))}</b>`);
      return sat >= NEED || free > 90; // (90 s: the bot is not left parked all night)
    });
    g.hud.objective();
    g.hud.subtitle(); }
  g.removeMarker(m);
  p.locked = true;
  if (p.car) p.car.speed = 0;
  const cal = actor(g, 'trucker', cp, toward(cp, op)), ozzie = actor(g, 'kolar', op, toward(op, cp));
  await say(g, '', 'At eleven the brothers came out on their own, and stood by the pickup with a little red book, ticking it with a pencil. Nobody came out after them.', 3.8);
  await photograph(g, cal, 'the Dunleavy brothers and their little red book', spot(p.pos, 0, 0));
  g.cam.fixed = null;
  await say(g, OZZIE, 'Cal. Cal! Somebody took our picture. That car, up there!', 2.6);
  await cut(g, () => { dismiss(g, cal, ozzie); g.removeCar(pickup); g.cam.fixed = null; });
  p.locked = false;
  await shake(g, '<b>Lose the</b> mustard pickup. The Dunleavys do not get to see whose car it is.', { color: MUSTARD, kind: 'pickup' });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, TONY, 'Nobody behind them. Two brothers, one book and my name. That is the whole company.', 3.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Her Own Money ----------
// The wife's doubts against the business: protect her shop his way, quietly, or let her be a partner in knowing.

async function herOwnMoney(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Her Own Money', "Tuesday, four o'clock");
  await say(g, '', 'In the waiting room there was a paper cup from Bean Scene in the bin. Nico looked at it for a long time, as if it might confess.');
  g.hud.card();
  await toMelfi(g, "Tuesday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [TONY, 'My wife bought a third of a coffee bar. With her own money. She says it is the first thing she ever owned that I did not pay for.'],
    [MELFI, 'How did that feel?'],
    [TONY, 'Like being robbed, politely. Then it felt like being proud. Then a man came in and collected from her shop in my name.'],
    [MELFI, 'Does she know?'],
    [TONY, 'She thinks Mr. Bellacosta is a nice man who comes by on Mondays. Which, in a way, is me. Which, in a way, is worse.'],
    [MELFI, 'So what does she need from you: someone who fixes it, or someone who tells her?'],
  ]);
  const tell = await choose(g, 'Gina\'s shop', ['Calm: tell her the truth, and let her decide what happens in her shop (recommended)', 'Deal: fix it quietly. She never needs to know']) === 0;
  (g.choices ??= {}).cafe = tell ? 'tell' : 'quiet';
  await therapy(g, tell ? [
    [TONY, 'I tell her. All of it. The envelope, the brothers, the name. It is her shop. She gets the bad news first, like an owner.'],
    [MELFI, 'That sounds frightening.'],
    [TONY, 'You have not met her when she gets bad news. The bad news is frightened.'],
  ] : [
    [TONY, 'I fix it. She sells coffee, I sell the brothers a bus timetable, and Monday is just Monday again.'],
    [MELFI, 'And if she finds out?'],
    [TONY, 'Then I find out what it costs. Everything in my life has a price on the bottom. I just never turn it over.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. The Little Book ----------
// The book is the brothers' whole business: without it they cannot remember who pays, and Nico can prove whose name they used.

async function littleBook(g) {
  const { bodyshop } = g.places, p = g.player, tell = g.choices?.cafe !== 'quiet', way = kerbWay(bodyshop.kerb, bodyshop.door);
  // Ozzie waits on the bench by the door; the pickup's door is 14 m along from him (the pilot keeps 9.5 m from a watcher).
  const op = way(-2, -2.4), stop = way(12), seat = way(12, -2.2), watch = way(34), NEED = 120;

  await g.wait(1);
  g.setNight(0);
  g.hud.card('The Little Book', 'Wednesday, lunchtime');
  await phone(g, PUSSY, 'Nico. Guess whose mustard pickup I have got outside for a dent. Ozzie Dunleavy is on my bench, waiting. The little red book is in the glove box. He keeps looking at the glove box.');
  if (tell) await phone(g, CARMELA, 'Get the book, Nico. And nobody gets hurt in my name. I mean it. I have a name now too.');
  else await phone(g, TONY, 'Mo, if Gina calls, I am at the Pelican doing the books.');
  g.hud.card();
  const pickup = propCar(g, stop, bodyshop.kerb.h, MUSTARD, 'pickup'), ozzie = actor(g, 'kolar', op, toward(op, way(-2)));
  await reach(g, watch, '<b>Drive</b> to Mo\'s <b>body shop</b>. Park up the street from the mustard pickup.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  await say(g, '', 'Ozzie Dunleavy on Mo\'s bench with a newspaper he was not reading. Mo was taking his time with the dent: a slow man with a hammer can make a dent last two minutes.', 4);
  // Ozzie is red on the radar on his bench.
  const blip = { x: op.x, z: op.z, color: '#ff3b4a', r: 7 };
  g.blips.push(blip);
  const from = { x: p.pos.x, z: p.pos.z };
  for (let tries = 0; ; tries++) {
    p.locked = false;
    const m = g.addMarker(seat.x, seat.z, 1.5);
    let free = 0, last = g.time, seen = false;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last);
      last = g.time;
      if (!p.locked && !g.paused) free += dt;
      seen = !p.car && near(p.pos, op, 7);
      g.hud.objective(`Get to the <b>mustard pickup</b> on foot without being seen, before Mo runs out of dent. Keep away from <b>Ozzie</b>: he is red on the radar. &nbsp; <b>${clock(Math.max(0, Math.ceil(NEED - free)))}</b>`);
      return seen || free >= NEED || (near(p.pos, seat, 1.9) && !p.car);
    });
    g.removeMarker(m);
    g.hud.objective();
    if (!seen && free < NEED) break;
    p.locked = true;
    await fade(g, 1, 0.8);
    await say(g, '', seen
      ? 'Ozzie looked up from the paper. Nico became a man very interested in a tyre, and walked back up the street.'
      : 'Mo finished the dent, and found another one, because Mo is a friend.', 3.4);
    place(g, from, toward(from, stop));
    const out = tries >= 1; // the last try: Mo calls him in to pay, and the pavement is empty
    if (out) { ozzie.group.visible = false; g.blips.splice(g.blips.indexOf(blip), 1); }
    await fade(g, 0, 0.8);
    if (out) {
      p.locked = false;
      await reach(g, seat, 'Mo called him in to pay. Get to the <b>mustard pickup</b> now.', { r: 1.5, how: 'foot' });
      break;
    }
  }
  if (g.blips.includes(blip)) g.blips.splice(g.blips.indexOf(blip), 1);
  p.locked = true;
  p.heading = toward(p.pos, stop);
  p.human.play('interact', 'idle');
  await holdF(g, 'Lift the little red book out of the glove box, quietly', 2.2);
  g.sfx?.carDoor();
  await handover(g, null, { from: { x: seat.x, z: seat.z }, hex: 0x8a1c2a });
  p.locked = false;
  if (!await against(g, watch, '<b>Get clear</b>: back to your car before Ozzie looks round.', 45, { r: 6 })) {
    await say(g, '', 'Ozzie looked round at a man getting into a car, and went back to not reading his paper.', 3.2);
    await reach(g, watch, 'Get in your <b>car</b>.', { how: 'car', r: 6 });
  }
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'Three shops: the pawnbroker\'s, the bar, the diner. Five Mondays each, and Bean Scene on the last page, new. At the top of every page, in capitals: "FOR MR. B."', 4);
  await say(g, TONY, tell ? 'Five weeks of my name. Gina is going to want to see this. Gina is going to want to frame it.' : 'Five weeks of my name. And Gina must never see this page.', 3.2);
  await cut(g, () => { dismiss(g, ozzie); g.removeCar(pickup); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. Opening Hours ----------
// A crew that loses its book goes to the one shop it knows is his. Fists only: it is her shop, and Rosa's window.

async function openingHours(g) {
  const { cafe } = g.places, p = g.player, tell = g.choices?.cafe !== 'quiet', way = kerbWay(cafe.kerb, cafe.door);
  const kerb = way(-14), cp = way(2.4, -2.4), op = way(0.6, -2.8), hp = way(-3, -2.8), stand = way(-0.8, -0.8);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Opening Hours', 'Thursday morning');
  await phone(g, tell ? CARMELA : ROSA, tell
    ? 'Nico. The brothers are outside my shop. The big one wants "his book". I told him this is a coffee bar, we have menus. Come now, please.'
    : 'Mr. Bellacosta? It is Rosa Kemp, at Bean Scene. Your wife does not know I am calling. Those two brothers are outside, shouting about a book.');
  await phone(g, TONY, 'Lock the door. Make coffee. I am coming.');
  g.hud.card();
  const cal = actor(g, 'trucker', cp, toward(cp, stand)), ozzie = actor(g, 'kolar', op, toward(op, stand));
  const host = tell ? actor(g, 'carmela', hp, toward(hp, cp)) : extraAt(g, hp, toward(hp, cp), 'idle', ROSA_LOOK);
  const late = !await against(g, kerb, '<b>Drive</b> to <b>Bean Scene</b> before the brothers put a brick through her window.', 90, { r: 8 });
  p.locked = true;
  place(g, stand, toward(stand, cp), kerb);
  frame(g, p.pos, cp, { dist: 4.8 });
  await say(g, '', late
    ? 'The little window by the door was already in pieces on the pavement, and Cal Dunleavy was holding the rest of the brick.'
    : 'The window was still in one piece. Cal Dunleavy had a brick in one hand and a muffin in the other, and could not decide.', 3.6);
  await talk(g, [
    [CAL, 'You. You are the car. You took our book.', cal],
    [OZZIE, 'Cal, that is him. Look at the coat. That is Bellacosta.', ozzie],
    [CAL, 'Then he owes us a book. And a picture. And a muffin.', cal],
    [TONY, 'Five weeks you have been saying my name. Now say it to my face, outside my wife\'s shop.', p],
  ]);
  g.cam.fixed = null;
  // Fists only, and they stay down once they are down.
  const foes = [cal, ozzie].map(h => {
    const foe = g.makeEnemy(h, { health: 70, damage: 7, cash: 20 });
    foe.die = () => { foe.health = 1; foe.dead = true; foe.ai = null; h.after = null; h.set('down'); };
    return foe;
  });
  fistsOnly(g, true);
  g.noHeat = true;
  p.locked = false;
  g.hud.objective('The Dunleavy brothers step up. <b>Deal with</b> them. Fists only: it is her shop.');
  await allDown(g, foes);
  g.hud.objective();
  fistsOnly(g, false);
  p.locked = true;
  approach(g, ozzie, 1.7);
  frame(g, p.pos, ozzie.group.position, { dist: 4.4, height: 1.3, lift: 0.5 });
  await talk(g, [
    [OZZIE, 'Okay. Okay! It was my idea. Everybody pays Bellacosta, so we thought, who checks? Nobody checks.', ozzie],
    [TONY, 'I check. I am checking right now.', p],
  ]);
  const a = await choose(g, 'The Dunleavy brothers', ['Calm: send them back over the bridge, for good (recommended)', 'Deal: they work for you now: gutters, and only the gutters you choose']);
  (g.choices ??= {}).dunleavy = a === 0 ? 'gone' : 'work';
  await talk(g, a === 0 ? [
    [TONY, 'Over the bridge, tonight. If I hear "Bellacosta" in your mouths again, I will know, because it is my name and it comes home.', p],
    [OZZIE, 'Over the bridge. Cal, we are going over the bridge.', ozzie],
  ] : [
    [TONY, 'You work for me now. You do gutters. My gutters, Augie\'s gutters, my mother-in-law\'s gutters. And you never say my name.', p],
    [OZZIE, 'What do we say, then?', ozzie],
    [TONY, '"Gutters."', p],
  ]);
  await say(g, tell ? CARMELA : ROSA, tell ? 'Nico. Inside. You are bleeding on my menu board.' : 'Mr. Bellacosta, your coffee is on the house. Just this once. I am a partnership now.', 3);
  await cut(g, () => { dismiss(g, cal, ozzie, host); g.cam.fixed = null; });
  g.noHeat = false;
  g.pardon?.();
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. Clean Money ----------
// Giving the money back tells the street whose name it is, and makes Sergio ask what kind of boss gives money back.
// Gina's kitchen settles the rest.

async function cleanMoney(g) {
  const { pawn, bar, diner } = g.places, p = g.player, tell = g.choices?.cafe !== 'quiet', work = g.choices?.dunleavy === 'work';
  const ways = [pawn, bar, diner].map(s => kerbWay(s.kerb, s.door));
  // What gets said at each stop.
  const stops = [
    [['', 'The pawnbroker counted it twice, and then once more, slowly, because nobody had ever handed him money back.'], [TONY, 'Five Mondays. It was never mine. Next time somebody says my name, you call me.']],
    [['', 'The barman held the envelope up to the light, as if it might be a trick.'], [TONY, 'It is not a trick. It is an apology. You will not see another one.']],
    [['', 'The woman at the diner tried to give him a slice of pie for it. He took the pie.'], [TONY, 'Five Mondays. For your trouble. And the pie is for mine.']],
  ];

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Clean Money', 'Friday');
  await say(g, '', 'Out of the little red book, Nico counted five Mondays from three shops into three envelopes, from his own pocket. He had never done it in that direction.', 3.8);
  g.hud.card();
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); g.hud.objective(); }
  await rounds(g, ways.map(w => w(0)), '<b>Drive</b> the money back to the shops in the little red book: the <b>pawnbroker</b>, the <b>bar</b>, the <b>diner</b>.', async k => {
    p.locked = true;
    if (p.car) p.car.speed = 0;
    await talk(g, stops[k].map(([who, text]) => [who, text, null]));
    p.locked = false;
  }, { r: 6 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await phone(g, JUNIOR, 'Nephew. Augie says you are driving round town giving money back. Tell me Augie is drunk.');
  await phone(g, TONY, 'Two brothers used my name, Uncle Sergio. If people pay my name without me, one day they pay somebody else\'s.');
  await phone(g, JUNIOR, work ? 'And now the brothers do your gutters. In my day we did not employ the problem. ...Fine. Mine need doing too.' : 'And the brothers are over the bridge. Good. Next time, give the money back to me. I will look after it.');
  p.locked = false;
  // Home, late. The little red book is on the kitchen table: she found it in his coat.
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, tell ? [
      [CARMELA, 'Rosa says the pawnbroker came in for a coffee and paid double. He said Mr. Bellacosta gave him back his Mondays.', cast.carmela],
      [TONY, 'You told me to get the book, and nobody gets hurt in your name. One man bled a little, on the menu board.', cast.tony],
      [CARMELA, 'Whose money was in those envelopes, Nico?', cast.carmela],
    ] : [
      [CARMELA, 'There was a little red book in your coat, Nico. With my shop on the last page. Rosa says you had a fight outside it on Thursday.', cast.carmela],
      [TONY, 'You were in my coat?', cast.tony],
      [CARMELA, 'I was hanging it up. That is what coats are for. Whose money was in those envelopes, Nico?', cast.carmela],
    ]);
    const d = await choose(g, 'Gina wants to know whose money it was', ['Calm: tell her: it was ours, and it went back to where it belonged (recommended)', 'Say it was the brothers\' money']);
    await talk(g, d === 0 ? [
      [TONY, 'Ours. Two men took five weeks from three shops in my name. I gave it back. From our book.', cast.tony],
      [CARMELA, 'From our book. So when the money comes out of the book now, it is for something clean.', cast.carmela],
      [CARMELA, tell ? '...Monday, you come to my shop, and you pay for your coffee, like everybody. That is how I will know you are not Mr. Bellacosta there.' : '...Next time something happens in my shop, I hear it from you first. Not from Rosa, not from your coat.', cast.carmela],
    ] : [
      [TONY, 'Theirs. They gave it back. They were very sorry.', cast.tony],
      [CARMELA, 'Two men who used to do gutters gave back five weeks of money and said sorry. Nico. Put the book back in the coat. I will know if it moves.', cast.carmela],
    ]);
  }, { night: 1 });
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode twenty-seven complete', 5000);
}

// ========== Episode 28: Money Back ==========
// After Clean Money the street knows that Mr. Bellacosta gives money back, and a claims adjuster called Desmond Pike
// writes the claims for a third, and has coffee with the man in the raincoat. Every line is written for the game.

const PIKE = 'Desmond Pike', HATTIE = 'Hattie Brill', OSGOOD = 'Mr. Osgood', LORNA = 'Lorna Fisk', SLATE = 0x5b6670;
const PIKE_LOOK = { jacket: 0x8a8f96, shirt: 0xe8e4d8, sleeves: 'long', tucked: true, pants: 0x5a5f66, hair: 0xb8a27a, hairMesh: 'parted', glasses: 'clear', age: 0.45 };

// ---------- 1. The Refund Desk ----------
// A boss who gives money back has to decide who is owed. The claims are all in one hand.

async function refundDesk(g) {
  const { bing } = g.places, p = g.player;
  const claims = [
    [HATTIE, 'Eight Mondays, Mr. Bellacosta. Forty a Monday. From the flower stall by the church.', 'Calm: ask her who collected, and when (recommended)', 'Pay her the three hundred and twenty',
      'Who collected? ...A big man. Or a small one. It was a Monday, I was doing lilies.', 'Three hundred and twenty. She counted it into a little purse with a daisy on it, and did not look up.'],
    [OSGOOD, 'Shoe repair, on Seaview. Nobody collected, exactly. But I was very frightened that somebody would. That is distress. Distress is a claim.', 'Calm: ask him what distress costs these days (recommended)', 'Pay him for his distress',
      'Sixty dollars. It says so on the form. The form is very clear about distress.', 'He took the money, and then a second look at it, as if distress had gone up while he was not watching.'],
    [LORNA, 'The laundrette. I have the form. All typed. "Prepared by D. Pike, Claims Adjuster." Mr. Pike says the form is the important part.', 'Respect: ask to see the form (recommended)', 'Pay her, and do not ask',
      'A typed form, on good paper. At the bottom, in small print: "Adjuster\'s fee, one third, payable on receipt."', 'She took the envelope to the door, where a man in a grey jacket took a third of it, and held the door for her.'],
  ];

  await g.wait(1);
  g.setNight(1);
  g.hud.card('The Refund Desk', 'Monday night');
  await phone(g, PAULIE, 'Nico. There is a queue at the Pelican. Not for the girls. For you. They say Mr. Bellacosta gives money back now. They brought chairs.');
  await phone(g, TONY, 'I gave back five Mondays to three shops. Once.');
  await phone(g, PAULIE, 'That is not what the street heard. The street heard "refunds".');
  g.hud.card();
  await reach(g, bing.park, '<b>Drive</b> to the <b>Pink Pelican</b>. The queue is out the back door.', { r: 7 });
  let paid = 0;
  await bingRoom(g, 'tableCam', room => {
    const sit = n => extraAt(g, room.seats[n], room.seats[n].h, 'sit');
    return { tony: actor(g, 'tony', room.seats[5], room.seats[5].h, 'sit'), augie: actor(g, 'paulie', room.seats[4], room.seats[4].h, 'sit'), a: sit(0), b: sit(1), c: sit(2) };
  }, async cast => {
    await say(g, '', 'Augie had put a cash box on the table, and a little sign: "REFUNDS". Nico turned the sign over. On the back Augie had written "REFUNDS" again.', 4);
    const at = [cast.a, cast.b, cast.c];
    for (let k = 0; k < claims.length; k++) {
      const [who, claim, ask, pay, asked, paidLine] = claims[k];
      await talk(g, [[who, claim, at[k]]]);
      const d = await choose(g, `${who}'s claim`, [ask, pay]);
      if (d === 1) paid++;
      await talk(g, d === 0 ? [[who, asked, at[k]]] : [['', paidLine, null]]);
    }
    await talk(g, [
      [PAULIE, 'Nico. Look at the three forms. Same pen. Same little loop on the "y". Same man.', cast.augie],
      [TONY, 'Desmond Pike. Who is Desmond Pike?', cast.tony],
      [PAULIE, 'Insurance. He did the claims after the big storm. Every roof on Seaview got new, and half of them were not broken. He takes a third. Of everything.', cast.augie],
      [TONY, paid ? 'So I just paid a third of my own money to an insurance man. In my own club.' : 'So nobody got paid tonight, and Desmond Pike knows exactly who came to ask.', cast.tony],
    ]);
  });
  (g.choices ??= {}).refunds = paid;
  p.locked = true;
  await say(g, TONY, 'A man who writes claims against my name. Tomorrow I find out who else he writes for.', 3);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. Coffee with the Raincoat ----------
// Three claims in one hand means one man. Nico follows before he accuses, and listens because he cannot ask.

async function coffeeRaincoat(g) {
  const { pawn, diner } = g.places, p = g.player, pway = kerbWay(pawn.kerb, pawn.door), dway = kerbWay(diner.kerb, diner.door);
  const lot = pway(12), watch = pway(-26), park = dway(-30), kp = dway(4, -2.4), ap = dway(5.4, -2.4);
  const overheard = [
    [PIKE, 'Twelve claims this week, all against Mr. Bellacosta. The florist, the shoe man, the laundrette. Each one a little story about who collects where.'],
    [AGENT, 'And he pays them?'],
    [PIKE, 'Some of them. The ones he pays, I take a third. The ones he does not, I bring to you. I am paid either way. That is insurance.'],
    [AGENT, 'Keep writing, Mr. Pike. Somebody has to keep track of that man.'],
  ];

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Coffee with the Raincoat', 'Tuesday afternoon');
  await phone(g, PAULIE, 'Pike is at the pawnbroker\'s now, writing him a claim. A slate grey sedan, very clean. A man who cleans his car on a Tuesday has something to hide.');
  g.hud.card();
  const sedan = propCar(g, lot, pawn.kerb.h, SLATE);
  await reach(g, watch, '<b>Drive</b> to the <b>pawnbroker\'s</b>. Park up the street: Pike must not see you.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'At three a neat man in a grey jacket came out with a clipboard, shook the pawnbroker\'s hand twice, and got into the slate sedan.', 3.6);
  p.locked = false;
  for (let tries = 0; ; tries++) {
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    dispatch(g, sedan, sedan.pos, diner.kerb, 9);
    if (await tail(g, sedan, diner.kerb, '<b>Follow</b> the slate sedan, and don\'t lose it. Not too close: an insurance man reads his mirrors.')) break;
    if (tries >= 1) { await say(g, TONY, 'Gone. A man with a clipboard at half past three: the diner. They all go to the diner.', 3.2); break; }
    p.locked = true;
    await say(g, '', 'Gone. Nico went back to the pawnbroker\'s, and there was the slate sedan again: Pike had come back for his pen.', 3.4);
    await cut(g, () => { atWheel(g, watch); sedan.nav = null; sedan.pos.set(lot.x, 0, lot.z); sedan.heading = pawn.kerb.h; sedan.speed = 0; sedan.sync?.(); });
    p.locked = false;
  }
  p.locked = true;
  const pike = extraAt(g, kp, toward(kp, ap), 'idle', PIKE_LOOK), agent = actor(g, 'agent', ap, toward(ap, kp));
  await cut(g, () => { sedan.nav = null; const st = dway(10); sedan.pos.set(st.x, 0, st.z); sedan.heading = diner.kerb.h; sedan.speed = 0; sedan.sync?.(); atWheel(g, park); if (p.car) g.leaveCar(); g.cam.fixed = null; });
  await say(g, '', 'The diner. Pike at the table outside, and across from him a man in a raincoat with a cup of coffee he was not drinking.', 3.6);
  p.locked = false;
  // Close enough to hear, not so close the raincoat looks round. He is red on the radar; his radius is how near is too near.
  const blip = { x: ap.x, z: ap.z, color: '#ff3b4a', r: 4 };
  g.blips.push(blip);
  for (let tries = 0; ; tries++) {
    let heard = 0, free = 0, last = g.time, seen = false, line = -1;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last), d = Math.hypot(p.pos.x - ap.x, p.pos.z - ap.z), close = !p.car && d < 12; // (12 m: the pilot keeps 9.5 m from a watcher)
      last = g.time;
      if (!p.locked && !g.paused) { free += dt; if (close) heard += dt; }
      seen = !p.car && d < 4;
      const k = Math.floor(heard / 4);
      if (close && k !== line && overheard[k]) { line = k; g.hud.subtitle(...overheard[k]); }
      g.eavesdrop = { near: close, seen, radius: 12, meter: Math.min(1, heard / 16) };
      const pips = Math.round(Math.min(1, heard / 16) * 8);
      g.hud.objective(`<b>Walk</b> close enough to hear them, on foot, but keep away from the man in the raincoat: don't let him see you. &nbsp; <b>${'▮'.repeat(pips)}${'▯'.repeat(8 - pips)}</b>`);
      return seen || heard >= 16 || free > 90; // (90 s and he has heard enough: the bot is not left standing in the street)
    });
    g.hud.objective();
    g.hud.subtitle();
    if (!seen || tries >= 2) break;
    p.locked = true;
    await fade(g, 1, 0.6);
    await say(g, '', 'The raincoat started to turn round. Nico studied the diner\'s menu in the window, every item, all the way back to his car.', 3.4);
    place(g, park, toward(park, ap));
    await fade(g, 0, 0.6);
    p.locked = false;
  }
  g.eavesdrop = null;
  g.blips.splice(g.blips.indexOf(blip), 1);
  p.locked = true;
  await cut(g, () => { dismiss(g, pike, agent); g.removeCar(sedan); g.cam.fixed = null; });
  await say(g, TONY, 'He sells my refunds to me, and my refusals to the raincoat. He is not a rat. He is a broker.', 3.2);
  await phone(g, CHRIS, 'Uncle Nico. Augie told me about the insurance man. Give him to me. I will make it look like a claim.');
  await say(g, TONY, 'That is the second worst idea I heard today, Enzo.', 2.6);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Two Opinions ----------
// The possible informant against the nephew who wants to be made: giving Pike to Enzo is how a boss makes somebody.

async function twoOpinions(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Two Opinions', "Wednesday, four o'clock");
  await say(g, '', 'In the waiting room there was a leaflet about insurance. Nico turned it face down, and then put a magazine on top of it.');
  g.hud.card();
  await toMelfi(g, "Wednesday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [TONY, 'I did one decent thing. I gave some money back. Now there is a man who makes a living out of my decent thing.'],
    [MELFI, 'How does he make a living out of it?'],
    [TONY, 'He writes people claims. If I pay, he takes a third. If I do not, he tells somebody who keeps a file on me. Either way, he is the one who gets paid.'],
    [MELFI, 'And what do you want to do about him?'],
    [TONY, 'My nephew wants to do it. He has wanted to do something since he was nine. He thinks if he does this, people will look at him different.'],
    [MELFI, 'Is this about the man, or about your nephew?'],
  ]);
  const self = await choose(g, 'Desmond Pike', ['Calm: find out for sure yourself, before anybody does anything (recommended)', 'Deal: give Pike to Enzo. He wants to earn it']) === 0;
  (g.choices ??= {}).pike = self ? 'self' : 'enzo';
  await therapy(g, self ? [
    [TONY, 'Me. Quietly. First I find out if he really talks. You do not fix a roof because a man with a clipboard says it leaks.'],
    [MELFI, 'And your nephew?'],
    [TONY, 'My nephew gets to watch me be patient. It will be very boring for him. That is the lesson.'],
  ] : [
    [TONY, 'Enzo. He finds out, he handles it, and he calls me before he does anything he cannot give back. That is the deal.'],
    [MELFI, 'Do you think he will call?'],
    [TONY, 'I think he will call. I think he will call after.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. The Decoy Box ----------
// The old test for a leak: tell one man one thing, and see who comes. The real books do not go on the road for a test.

async function decoyBox(g) {
  const { satriale, pier } = g.places, p = g.player, self = g.choices?.pike !== 'enzo', sway = kerbWay(satriale.kerb, satriale.door), ap = sway(3, -2.4);
  const s = pier.start, e = pier.end, l = Math.hypot(s.x - e.x, s.z - e.z) || 1;
  const ux = (s.x - e.x) / l, uz = (s.z - e.z) / l, road = (k, w) => ({ x: s.x + ux * k + uz * w, z: s.z + uz * k - ux * w });

  await g.wait(1);
  g.setNight(1);
  g.hud.card('The Decoy Box', 'Thursday night');
  if (self) {
    await phone(g, TONY, 'Mr. Pike? A friend says you are good with paperwork. Tonight I am moving some. To the pier, at eleven. Just so you know where not to be.');
    await phone(g, PIKE, 'Mr. Bellacosta. I would never be anywhere near a pier. I get seasick on a pier.');
  } else {
    await phone(g, CHRIS, 'I told him, Uncle Nico. In the bar, loud, like you said. "The real books go to the pier tonight." I said it twice. I said it to his face and then to the back of his head.');
    await phone(g, TONY, 'I said once, Enzo. Once is a leak. Twice is a play.');
  }
  g.hud.card();
  const augie = actor(g, 'paulie', ap, toward(ap, sway(0)));
  await reach(g, sway(0), "<b>Drive</b> to <b>Mancuso's</b>. Augie has the box.", { r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  frame(g, p.pos, ap, { dist: 4.4 });
  await talk(g, [
    [PAULIE, 'The real books. Two dozen, cream and pistachio. I wrote "LEDGER" on the lid in my best hand. Do not tip it.', augie],
    [TONY, 'If the raincoat opens it, I want him to have a nice evening.', p],
  ]);
  await handover(g, augie, { hex: 0xf4f4f0 });
  g.cam.fixed = null;
  dismiss(g, augie);
  p.locked = false;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  const box = careful(g, 'The books', 'The lid came off at the lights, and the books went all over the floor mats, cream side down. Augie packed another two dozen, sighing.', () => atWheel(g, sway(0)));
  await box.to(s, '<b>Drive</b> the "books" to the <b>pier</b>. Gently: they are pastry.');
  box.stop();
  await reach(g, e, '<b>Walk</b> the box out to the <b>end of the pier</b>, and leave it on the bench: the yellow marker.', { r: 3, how: 'foot' });
  p.locked = true;
  const bench = spot(e, 3.6, 0), cake = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.32), new THREE.MeshLambertMaterial({ color: 0xf4f4f0 }));
  cake.position.set(bench.x, groundAt(bench.x, bench.z) + 0.52, bench.z); g.track(cake);
  p.heading = toward(p.pos, bench); p.human.play('pickup', 'idle');
  await g.wait(0.8);
  await say(g, '', 'He left it on the bench, "LEDGER" side up, so that even a policeman at night could read it.', 3.2);
  p.locked = false;
  await reach(g, s, '<b>Walk</b> back to the <b>foot of the pier</b>, and watch from there.', { r: 4, how: 'foot' });
  p.locked = true;
  await say(g, '', 'Five to eleven. Headlamps came round the bend in the sand road, slow, the way a car drives when it is looking for something.', 3.4);
  p.locked = false;
  await headlamps(g, road(10, 60), road(10, -60), 'Headlamps on the sand road: the patrol car. <b>Keep still</b> until it has gone by.',
    'The patrol car slowed, and a torch found a man standing by a pier looking guilty about pastry. That is not how it went. Again.');
  p.locked = true;
  const at = spot(bench, -1.4, 0.6), agent = actor(g, 'agent', at, toward(at, bench));
  await fade(g, 1, 0.8);
  await say(g, '', 'Behind the patrol car, a brown sedan. A man in a raincoat walked out to the end of the pier, opened a box marked LEDGER, and looked at it for a long time.', 4);
  await fade(g, 0, 0.8);
  await say(g, '', 'Then he ate one. Then, after a while, another.', 2.8);
  await cut(g, () => { dismiss(g, agent); g.untrack(cake); g.cam.fixed = null; });
  await say(g, TONY, self ? 'One man knew about the pier. Now two men know about the cannoli.' : 'One man heard about the pier. Twice. Enzo, you are going to be very pleased with yourself.', 3.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. The Last Claim ----------
// A man who knows he has been tested runs. Fists only and no heat: the bar is on the raincoat's list now.

async function lastClaim(g) {
  const { bar } = g.places, p = g.player, self = g.choices?.pike !== 'enzo', way = kerbWay(bar.kerb, bar.door);
  const kp = way(3, -2.4), ep = way(0.6, -2.4), stand = way(1.6, -0.6), kerb = way(-14);

  await g.wait(1);
  g.setNight(1);
  g.hud.card('The Last Claim', 'Friday night');
  await phone(g, PAULIE, self
    ? 'Nico. Pike is at the bar with a briefcase and a bus timetable. He heard about the cannoli. Everybody heard about the cannoli.'
    : 'Nico. Enzo is at the bar. He has Pike by the lapels out front, and he is explaining something to him with his forehead.');
  await phone(g, TONY, 'Tell nobody to do anything. I am coming.');
  g.hud.card();
  const pike = extraAt(g, kp, toward(kp, ep), 'idle', PIKE_LOOK), enzo = self ? null : actor(g, 'christopher', ep, toward(ep, kp));
  const late = !await against(g, kerb, self ? '<b>Drive</b> to the <b>bar</b> before Pike gets on a bus.' : '<b>Drive</b> to the <b>bar</b> before Enzo does something he cannot give back.', 90, { r: 8 });
  p.locked = true;
  place(g, stand, toward(stand, kp), kerb);
  frame(g, p.pos, kp, { dist: 4.8 });
  await say(g, '', self
    ? (late ? 'Pike was out front with his briefcase, looking up the street for the bus, and then at Nico, and then for the bus again.' : 'Pike was out front, doing his tie up in the window. He saw Nico in the glass first.')
    : (late ? 'Enzo had Pike against the wall, and Pike had his clipboard up like a shield.' : 'Enzo was holding Pike\'s briefcase out of reach, the way you tease a dog.'), 3.4);
  await talk(g, self ? [
    [PIKE, 'Mr. Bellacosta. I can explain. I am, at heart, an explainer.', pike],
    [TONY, 'You wrote my refunds, and you sold my refusals. Twice paid, Mr. Pike.', p],
    [PIKE, 'That is called a portfolio.', pike],
  ] : [
    [CHRIS, 'Uncle Nico! I got him. I called you. Before. Like you said.', enzo],
    [TONY, 'You called me from in front of a window.', p],
    [PIKE, 'He has my briefcase, Mr. Bellacosta. My whole career is in that briefcase.', pike],
  ]);
  g.cam.fixed = null;
  fistsOnly(g, true);
  g.noHeat = true;
  const runner = g.addNpc(pike, { health: 500, ai: 'flee', cash: 0, stays: true });
  runner.threat = p.pos.clone();
  const found = quarry(g, runner);
  p.locked = false;
  g.hud.objective('<b>Chase down</b> Desmond Pike: he ran. Follow the <b>yellow arrow</b>.');
  // An insurance man is no sprinter: boxed in, or out of breath, he gives up once Nico is on him (the pilot loops on a cornered runner).
  let mark = { x: runner.pos.x, z: runner.pos.z }, still = g.time;
  const t0 = g.time;
  await g.until(() => {
    const d = Math.hypot(runner.pos.x - p.pos.x, runner.pos.z - p.pos.z);
    if (Math.hypot(runner.pos.x - mark.x, runner.pos.z - mark.z) > 1.5) { mark = { x: runner.pos.x, z: runner.pos.z }; still = g.time; }
    return runner.health < 500 || (!p.car && d < 2.5) || (d < 12 && g.time - still > 5) || (d < 30 && g.time - t0 > 100);
  });
  found();
  g.hud.objective();
  g.removeNpc(pike);
  fistsOnly(g, false);
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  approach(g, pike, 1.2);
  frame(g, p.pos, pike.group.position, { dist: 4.2, height: 1.3, lift: 0.5 });
  await talk(g, [
    [PIKE, 'All right! All right. I am forty-four, I have flat feet, and I sold the raincoat nothing he could use. Florists. Shoe men. Distress.', pike],
    [TONY, 'And cannoli.', p],
    [PIKE, 'He liked the cannoli. He said so. He wrote it down.', pike],
  ]);
  const a = await choose(g, 'Desmond Pike', ['Calm: a ticket over the bridge, tonight, one way (recommended)', 'Deal: he writes claims for you now, and the raincoat gets the ones you choose']);
  (g.choices ??= {}).pikeEnd = a === 0 ? 'bus' : 'kept';
  await talk(g, a === 0 ? [
    [TONY, 'Over the bridge. The last bus. You can adjust the claims of whoever lives over there.', p],
    [PIKE, 'There is a very good storm season over there.', pike],
  ] : [
    [TONY, 'You work for me. You write the claims, I read them first, and the raincoat gets the boring ones. Florists. Distress.', p],
    [PIKE, 'And my third?', pike],
    [TONY, 'Your third is a tenth. That is my adjustment.', p],
  ]);
  if (enzo) await say(g, CHRIS, a === 0 ? 'A bus. I hold a man against a wall, and he gets a bus.' : 'He works for us? I caught him, and he gets a job?', 3);
  await cut(g, () => { dismiss(g, pike, ...(enzo ? [enzo] : [])); g.cam.fixed = null; });
  g.noHeat = false;
  g.pardon?.();
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. Paid in Full ----------
// The raincoat follows the last thing he was told about, so the brown sedan follows Pike. Gina closes the arc:
// refunds are not free, somebody pays them.

async function paidInFull(g) {
  const { bar, bridge, pawn } = g.places, p = g.player, bus = g.choices?.pikeEnd !== 'kept', self = g.choices?.pike !== 'enzo';
  const way = kerbWay(bar.kerb, bar.door), kp = way(3, -2.4), stand = way(1.6, -0.6), goal = bus ? bridge.start : kerbWay(pawn.kerb, pawn.door)(0);

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Paid in Full', 'Saturday night');
  await say(g, '', bus
    ? 'The last bus out of Port Paloma leaves from the bridge at midnight. Nico had bought Pike a ticket, one way, and Augie had put a cannoli in a paper bag for the road.'
    : 'The pawnbroker had a back room with a desk, a lamp and no window. From tonight it was the claims office of D. Pike, Adjuster, and Nico was driving him to it.', 4);
  g.hud.card();
  const pike = extraAt(g, kp, toward(kp, bar.kerb), 'idle', PIKE_LOOK);
  await reach(g, way(-14), '<b>Drive</b> to the <b>bar</b>. Pike is out front with his briefcase.', { r: 7 });
  await reach(g, stand, '<b>Walk</b> up to <b>Pike</b> at the door.', { r: 1.8, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, kp);
  frame(g, p.pos, kp, { dist: 4.6 });
  await talk(g, [
    [PIKE, 'Mr. Bellacosta. There is a brown sedan at the corner. It has been there since nine. I think it is my fault.', pike],
    [TONY, 'It is your fault. Get in the car.', p],
  ]);
  g.cam.fixed = null;
  const ride = follower(g, pike, { pace: 3 });
  p.locked = false;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>. Pike will follow.'); await g.until(() => p.car); }
  await shake(g, '<b>Lose the</b> brown sedan. The raincoat does not get to see where Pike goes.', { color: BROWN });
  if (!await against(g, goal, bus ? '<b>Drive</b> Pike to the <b>bridge</b> before the last bus.' : '<b>Drive</b> Pike to the <b>pawnbroker\'s</b>, to his new desk.', 100, { r: 8 })) {
    await say(g, PIKE, bus ? 'There it goes. I can see its lights. Is there another one? Please say there is another one.' : 'The pawnbroker will have gone to bed. He goes to bed at eleven. It is on his claim form.', 3.4);
    await reach(g, goal, bus ? '<b>Drive</b> to the <b>bridge</b>. There is a bus at one.' : '<b>Drive</b> to the <b>pawnbroker\'s</b>.', { how: 'car', r: 8 });
  }
  p.locked = true;
  ride.on = false;
  if (p.car) p.car.speed = 0;
  dismiss(g, pike);
  await say(g, '', bus ? 'Pike got on the bus with his briefcase and the cannoli. On the step he turned round.' : 'Pike sat down at the desk, switched on the lamp, and straightened a pile of blank forms that did not need it.', 3.2);
  await say(g, PIKE, bus ? 'You were my best client, Mr. Bellacosta. You were my only client who paid twice.' : 'A tenth, then. ...You know, it is very restful, being on the side that reads them first.', 3.4);
  if (!self) await phone(g, CHRIS, 'Uncle Nico. Augie says you did not tell anybody it was me who caught him. Tell them. Please. One person.');
  p.locked = false;
  // Home, late. The cash box from the Pelican is on the kitchen table, with Augie's sign on it.
  const paid = g.choices?.refunds || 0;
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'Rosa says there was a queue at your club on Monday. For refunds. She says the florist bought a new awning.', cast.carmela],
      [TONY, paid ? 'I paid a few people. Some of them were owed. Most of them were written.' : 'Nobody got paid. Nobody was owed. A man with a clipboard thought they were.', cast.tony],
      [CARMELA, 'I told you to give back what was taken, Nico. Not to open a window for it. What did all this cost?', cast.carmela],
    ]);
    const d = await choose(g, 'Gina wants to know what it cost', ['Calm: tell her the truth: a week, a box of cannoli, and a man who now knows to stay away (recommended)', 'Say it cost nothing']);
    await talk(g, d === 0 ? [
      [TONY, 'A week. Two dozen cannoli. And an insurance man who learned not to write my name on anything.', cast.tony],
      [CARMELA, 'Cannoli. ...You know, when I buy into a coffee bar, it costs exactly what it says on the paper. Nothing else.', cast.carmela],
      [CARMELA, 'Monday, you come and pay for your coffee. Full price. That is the only refund desk in this family.', cast.carmela],
    ] : [
      [TONY, 'Nothing. It was a misunderstanding. All settled.', cast.tony],
      [CARMELA, 'Everything in your life costs something, Nico. You just never read the bottom of the form. Augie\'s sign is on my table. Take it back to your club.', cast.carmela],
    ]);
  }, { night: 1 });
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode twenty-eight complete', 5000);
}

// ========== Episode 29: Full Price ==========
// After Money Back Nico pays full price at Bean Scene, and finds Enzo behind the counter in an apron. Enzo wants to be made,
// and has his eye on the van of the man who roasts the town's coffee. Every line is written for the game.

const FENNIMORE = 'Otis Fennimore', LONNIE = 'Lonnie Vask', SKEET = 'Skeet Vask', TAD = 'Tad', ROAST = 0x6b3e26, GREEN = 0x3f7a4a;
const FENNIMORE_LOOK = { jacket: 0x6b3e26, shirt: 0xf2efe8, sleeves: 'long', tucked: true, pants: 0x3a2a1c, hair: 0xd8d4cc, hairMesh: 'parted', mustache: 0xd8d4cc, bulk: 1.15, age: 0.6 };

// ---------- 1. Monday Coffee ----------
// Gina's rule from the end of Money Back: he pays like everybody. And he does his nephew's job, because his nephew cannot.

async function mondayCoffee(g) {
  const { cafe } = g.places, p = g.player, way = kerbWay(cafe.kerb, cafe.door);
  const kerb = way(-14), stand = way(-0.8, -0.8), gp = way(0.8, -2.6), ep = way(2.4, -2.6), stop = way(14), fp = way(11, -2.4);
  const tables = [way(-7, -2), way(6, -2.2), way(9.5, -1.8)];
  const served = [
    'A man with a newspaper had ordered a black coffee and got a hot chocolate with a face drawn in the foam. Nico swapped it. The man looked at Nico, and then at his newspaper, and decided not to know.',
    'Two ladies from the church: two teas. Enzo had made them two espressos, "because tea is not coffee". Nico said sorry for him.',
    'The last table had ordered nothing at all. Enzo had sent a cappuccino anyway, "on the house". The house was a third Gina\'s.',
  ];

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Monday Coffee', 'Monday morning');
  await say(g, '', 'Monday. Gina had said full price, so Nico had brought exact change, counted twice, in an envelope with "COFFEE" on the front.', 3.6);
  g.hud.card();
  const gina = actor(g, 'carmela', gp, toward(gp, stand)), enzo = actor(g, 'christopher', ep, toward(ep, stand));
  await reach(g, kerb, '<b>Drive</b> to <b>Bean Scene</b>, the coffee bar. You are paying today.', { r: 8 });
  p.locked = true;
  place(g, stand, toward(stand, gp), kerb);
  frame(g, p.pos, ep, { dist: 4.8 });
  await talk(g, [
    [CHRIS, 'Uncle Nico. Welcome to Bean Scene. What can I get you that is not too complicated?', enzo],
    [TONY, 'Enzo. You are wearing an apron.', p],
    [CARMELA, 'He is wearing an apron in the mornings. A young man waiting to be something needs somewhere to wait. This is somewhere.', gina],
    [CHRIS, 'Aunt Gina says I have a gift for the milk. I do not have a gift for the milk.', enzo],
  ]);
  const full = await choose(g, 'The till', ['Respect: pay full price, like everybody (recommended)', 'Put it on the tab']) === 0;
  (g.choices ??= {}).coffee = full ? 'full' : 'tab';
  await talk(g, full ? [
    [TONY, 'One coffee. Full price. Here, exact. Count it.', p],
    [CARMELA, 'I am not going to count it, Nico. ...I am going to count it later.', gina],
  ] : [
    [TONY, 'Put it on the tab.', p],
    [CARMELA, 'There is no tab, Nico. There has never been a tab. There is a jar, and the jar says "tips". Pay.', gina],
    [TONY, 'Full price. I heard you on Saturday. I heard you on Monday.', p],
  ]);
  await say(g, CARMELA, 'And now, since you are standing there: the terrace. Three tables, and your nephew has got every order wrong.', 3.2);
  g.cam.fixed = null;
  p.locked = false;
  await rounds(g, tables, '<b>Walk</b> the coffees out to the tables on the terrace: the yellow markers. Enzo got them all wrong.', async k => {
    p.locked = true;
    p.human.play?.('pickup', 'idle');
    await say(g, '', served[k], 3.6);
    p.locked = false;
  }, { r: 1.4 });
  p.locked = true;
  const van = propCar(g, stop, cafe.kerb.h, ROAST, 'van');
  const otis = extraAt(g, fp, toward(fp, gp), 'idle', FENNIMORE_LOOK);
  await cut(g, () => { place(g, stand, toward(stand, fp)); frame(g, p.pos, fp, { dist: 5.2 }); });
  await say(g, '', 'A brown van with a coffee bean painted on the side pulled up. A big man with a white moustache carried in two sacks, and Gina signed his book. "Friday," he said. "Friday," she said.', 3.8);
  await talk(g, [
    [FENNIMORE, 'Otis Fennimore, Mr. Bellacosta. I roast for every coffee bar in Port Paloma. Your wife pays on time. Your wife is the only one.', otis],
    [TONY, 'She has always been the only one.', p],
  ]);
  await cut(g, () => { dismiss(g, otis); g.removeCar(van); frame(g, p.pos, ep, { dist: 4.4 }); });
  await talk(g, [
    [CHRIS, 'Did you see his van, Uncle Nico? Every coffee bar in town. Every Friday he goes round and collects. Cash. That van is a bank with a radio.', enzo],
    [TONY, 'That van is a man\'s living. Make the coffee, Enzo.', p],
    [CHRIS, 'I could do it. One job. Then everybody would know I am ready.', enzo],
  ]);
  await cut(g, () => { dismiss(g, gina, enzo); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. The Bean Van ----------
// A nephew who wants to be made tries to look like a made man. Nico follows before he says anything: find out first.

async function beanVan(g) {
  const { pawn, diner } = g.places, p = g.player, pway = kerbWay(pawn.kerb, pawn.door), dway = kerbWay(diner.kerb, diner.door);
  const vanAt = pway(16), lot = pway(8), watch = pway(-26), park = dway(-26), ep = dway(5, -2.4), stand = dway(3.4, -1.2);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('The Bean Van', 'Tuesday, eleven o\'clock');
  await phone(g, CARMELA, 'Nico. Enzo called in sick. He said it was his throat. He sang it to me, to show me.');
  await phone(g, PAULIE, 'Sick? I just saw his yellow coupe outside the pawnbroker\'s, right behind the coffee man\'s van. He is wearing sunglasses. Indoors. In the car.');
  g.hud.card();
  const van = propCar(g, vanAt, pawn.kerb.h, ROAST, 'van'), coupe = propCar(g, lot, pawn.kerb.h, YELLOW, 'coupe');
  await reach(g, watch, '<b>Drive</b> to the <b>pawnbroker\'s</b>. Park up the street: Enzo must not see you.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'Fennimore came out with an envelope and drove off. Ten seconds later the yellow coupe pulled out after him, with its headlamps on, at eleven in the morning.', 3.8);
  await cut(g, () => { g.removeCar(van); });
  p.locked = false;
  for (let tries = 0; ; tries++) {
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    dispatch(g, coupe, coupe.pos, diner.kerb, 9);
    if (await tail(g, coupe, diner.kerb, '<b>Follow</b> Enzo\'s yellow coupe, and don\'t lose it. Not too close: he wants to be a gangster, so today he checks his mirrors.')) break;
    if (tries >= 1) { await say(g, TONY, 'Gone. The coffee man\'s last stop is the diner. Where the coffee man goes, Enzo goes.', 3.2); break; }
    p.locked = true;
    await say(g, '', 'Gone. Nico went back to the pawnbroker\'s, and there was the yellow coupe again: Enzo had lost the van, and come back to start over.', 3.4);
    await cut(g, () => { atWheel(g, watch); coupe.nav = null; coupe.pos.set(lot.x, 0, lot.z); coupe.heading = pawn.kerb.h; coupe.speed = 0; coupe.sync?.(); });
    p.locked = false;
  }
  p.locked = true;
  const van2 = propCar(g, dway(14), diner.kerb.h, ROAST, 'van');
  const enzo = actor(g, 'christopher', ep, toward(ep, dway(14)));
  await cut(g, () => { coupe.nav = null; const st = dway(6); coupe.pos.set(st.x, 0, st.z); coupe.heading = diner.kerb.h; coupe.speed = 0; coupe.sync?.(); atWheel(g, park); g.cam.fixed = null; });
  await say(g, '', 'The diner. The van, and behind it the coupe, and beside the coupe Enzo, writing on the back of his hand with a pen.', 3.4);
  await say(g, '', 'There was a camera in the glove box. Nico thought Enzo should see what a man casing a van looks like from across the street.', 3.4);
  await photograph(g, enzo, 'Enzo writing the van\'s times on his hand', spot(p.pos, 0, 0));
  g.cam.fixed = null;
  p.locked = false;
  await reach(g, stand, '<b>Walk</b> up to <b>Enzo</b> by his coupe.', { r: 1.8, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, ep);
  frame(g, p.pos, ep, { dist: 4.4 });
  await talk(g, [
    [CHRIS, 'Uncle Nico! I am not here. I am sick. ...How did you find me?', enzo],
    [TONY, 'Your headlamps were on. At eleven in the morning. What is on your hand?', p],
    [CHRIS, 'His times. Bean Scene at nine, the pawnbroker\'s at eleven, here at twelve. Friday he does the same, and Friday he has all of it. Every coffee bar in town.', enzo],
    [TONY, 'Every coffee bar. Including the one your aunt owns a third of.', p],
    [CHRIS, '...I did not think about that part. But I could give hers back. I could give hers back first.', enzo],
  ]);
  await cut(g, () => { dismiss(g, enzo); g.removeCar(van2); g.removeCar(coupe); g.cam.fixed = null; });
  await say(g, TONY, 'He wants a job so much he would rob his own aunt\'s beans. I need to talk to somebody about this.', 3.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Apron Strings ----------
// The nephew against the business, and the boss in therapy: is the lesson that the job is easy, or that it costs somebody?

async function apronStrings(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Apron Strings', "Wednesday, four o'clock");
  await say(g, '', 'In the waiting room, the coffee was free. Nico put a dollar next to the pot anyway, and then felt stupid, and left it there.');
  g.hud.card();
  await toMelfi(g, "Wednesday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [TONY, 'My nephew wants to rob the man who sells my wife her coffee beans. To impress me.'],
    [MELFI, 'Does it impress you?'],
    [TONY, 'He wrote the times on his hand. In pen. In the street. Part of me wanted to give him a medal and part of me wanted to give him a bath.'],
    [MELFI, 'What do you think he really wants from you?'],
    [TONY, 'To be told he is ready. And he is not. If I say no, he does it alone, on Friday, with his headlamps on.'],
    [MELFI, 'So the question is not whether he does it. It is what he learns from it.'],
  ]);
  const square = await choose(g, 'The Friday van', ['Calm: square it with Fennimore first. It is a lesson, and nobody loses (recommended)', 'Deal: let Enzo do it, and ride along to keep it small']) === 0;
  (g.choices ??= {}).van = square ? 'square' : 'along';
  await therapy(g, square ? [
    [TONY, 'I talk to the coffee man first. He leaves the doors open, Enzo gets his job, and on Monday everything goes back.'],
    [MELFI, 'A robbery where nobody is robbed.'],
    [TONY, 'In my business we call that a rehearsal. Most of the business is rehearsals.'],
  ] : [
    [TONY, 'I let him. I go with him. It stays small: one van, one box, nobody gets hurt, and I give it back after.'],
    [MELFI, 'And if he likes it?'],
    [TONY, 'Then I have a problem with an apron on it.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. Friday Float ----------
// Enzo wanted the heist, so he gets the heist: mostly standing still and being afraid. He freezes, and Nico lifts it himself.

async function fridayFloat(g) {
  const { diner, bing } = g.places, p = g.player, square = g.choices?.van !== 'along', way = kerbWay(diner.kerb, diner.door);
  // The watcher stands by the diner door; the van's back doors are 14 m along from him (the pilot keeps 9.5 m from a watcher).
  const wp = way(-2, -2.4), stop = way(15), back = way(12, -1.8), watch = way(36), NEED = 120;

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Friday Float', 'Friday, twelve o\'clock');
  if (square) {
    await phone(g, FENNIMORE, 'Mr. Bellacosta. Twelve o\'clock, the diner, back doors open, the tin box behind the sacks. I have done this before. In nineteen seventy-one I was a getaway driver for a bakery.');
    await phone(g, TONY, 'One thing, Otis. The man in the raincoat has breakfast at that diner now. He must not see me near your van.');
  } else {
    await phone(g, CHRIS, 'Uncle Nico, I am at the diner. The van is here. The doors are open. The boy is by the door. I am... I am going to sit in the car a minute.');
    await phone(g, TONY, 'Stay in the car. Do not touch anything. Do not sing.');
  }
  g.hud.card();
  const van = propCar(g, stop, diner.kerb.h, ROAST, 'van');
  const watcher = square ? actor(g, 'agent', wp, toward(wp, way(-2))) : extraAt(g, wp, toward(wp, way(-2)));
  await reach(g, watch, '<b>Drive</b> to the <b>diner</b>. Park up the street from the brown van.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  await say(g, '', square
    ? 'Enzo got out of his coupe, walked to the van, stopped, and went white. Then he walked back. By the diner door, a man in a raincoat was having coffee standing up.'
    : 'Enzo got out of his coupe, walked to the van, stopped, and went white. Then he walked back. By the diner door, Fennimore\'s delivery boy was counting sacks on a clipboard.', 4);
  await say(g, TONY, 'Watch, Enzo. This is how it is done. Slowly, and wishing you were somewhere else.', 3);
  // The watcher is red on the radar by the door.
  const blip = { x: wp.x, z: wp.z, color: '#ff3b4a', r: 7 };
  g.blips.push(blip);
  const from = { x: p.pos.x, z: p.pos.z }, who = square ? 'the man in the raincoat' : TAD;
  for (let tries = 0; ; tries++) {
    p.locked = false;
    const m = g.addMarker(back.x, back.z, 1.5);
    let free = 0, last = g.time, seen = false;
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last);
      last = g.time;
      if (!p.locked && !g.paused) free += dt;
      seen = !p.car && near(p.pos, wp, 7);
      g.hud.objective(`Get to the back of the <b>brown van</b> on foot without being seen. Keep away from <b>${who}</b>: red on the radar. &nbsp; <b>${clock(Math.max(0, Math.ceil(NEED - free)))}</b>`);
      return seen || free >= NEED || (near(p.pos, back, 1.9) && !p.car);
    });
    g.removeMarker(m);
    g.hud.objective();
    if (!seen && free < NEED) break;
    p.locked = true;
    await fade(g, 1, 0.8);
    await say(g, '', seen
      ? (square ? 'The raincoat looked up. Nico became a man who very much wanted a newspaper, and walked back up the street to buy one.' : 'The boy looked up. Nico asked him the time, thanked him twice, and walked back up the street.')
      : 'Fennimore came out for another sack, and stood by his van eating a doughnut, slowly, the way a man eats a doughnut when he is paid by the hour.', 3.4);
    place(g, from, toward(from, stop));
    const out = tries >= 1; // the last try: the watcher goes inside to pay, and the pavement is empty
    if (out) { watcher.group.visible = false; g.blips.splice(g.blips.indexOf(blip), 1); }
    await fade(g, 0, 0.8);
    if (out) {
      p.locked = false;
      await reach(g, back, 'The pavement is empty. Get to the back of the <b>brown van</b> now.', { r: 1.5, how: 'foot' });
      break;
    }
  }
  if (g.blips.includes(blip)) g.blips.splice(g.blips.indexOf(blip), 1);
  p.locked = true;
  p.heading = toward(p.pos, stop);
  p.human.play('interact', 'idle');
  await holdF(g, 'Lift the tin box out from behind the sacks, quietly', 2.2);
  await handover(g, null, { from: { x: back.x, z: back.z }, hex: 0x8a8f96 });
  p.locked = false;
  if (!await against(g, bing.park, '<b>Get clear</b>: drive to the <b>Pink Pelican</b> before anybody counts the sacks.', 100, { r: 8 })) {
    await say(g, '', 'Nobody came after them. In the mirror Enzo watched the diner get smaller, the whole way, as if it might follow.', 3.2);
    await reach(g, bing.park, '<b>Drive</b> to the <b>Pink Pelican</b>.', { how: 'car', r: 8 });
  }
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await phone(g, CHRIS, 'Uncle Nico. That was the best day of my life. Can I hold it? Just to hold it. I will put it in the safe at the Pelican. The safe. I swear.');
  await say(g, TONY, square ? 'The safe. Not the bar. Monday it goes back, and you say thank you to Otis.' : 'The safe. Not the bar. Monday it goes back, every dollar, and you say sorry to a man who did nothing to you.', 3.4);
  await cut(g, () => { dismiss(g, watcher); g.removeCar(van); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. Hot Beans ----------
// A man who wants to be known for a job tells people about it, and the bar is where Lonnie Vask drinks. Fists only: it goes back.

async function hotBeans(g) {
  const { bar } = g.places, p = g.player, square = g.choices?.van !== 'along', way = kerbWay(bar.kerb, bar.door);
  const kerb = way(-14), ep = way(1, -2.4), stand = way(-0.8, -0.8);

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Hot Beans', 'Friday night');
  await phone(g, CHRIS, 'Uncle Nico. Do not be mad. I took the box to the bar. Just to show it. Lonnie Vask took it off the table and ran out, and his cousin drove.');
  await phone(g, TONY, 'You showed a box of money. In a bar. To Lonnie Vask.');
  await phone(g, CHRIS, 'I did not know it was Lonnie Vask. I thought it was a fan.');
  g.hud.card();
  const enzo = actor(g, 'christopher', ep, toward(ep, stand));
  const late = !await against(g, kerb, '<b>Drive</b> to the <b>bar</b> before Lonnie gets over the bridge with it.', 90, { r: 8 });
  p.locked = true;
  place(g, stand, toward(stand, ep), kerb);
  frame(g, p.pos, ep, { dist: 4.6 });
  await talk(g, [
    [CHRIS, late ? 'They have been round the block twice. They are lost. They are not from round here.' : 'They went round the block. A green coupe. Lonnie forgot his hat, they will be back for the hat.', enzo],
    [TONY, 'Get inside, Enzo. Sit at the bar. Drink a lemonade. Learn something.', p],
  ]);
  await cut(g, () => { dismiss(g, enzo); });
  const coupe = propCar(g, way(34), bar.kerb.h + Math.PI, GREEN, 'coupe');
  await say(g, '', 'And there it was: a green coupe, coming back down the street for the hat, with two men and a tin box in it.', 3);
  g.cam.fixed = null;
  fistsOnly(g, true);
  g.noHeat = true;
  p.locked = false;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  await runDown(g, coupe, '<b>Stop the</b> green coupe: ram it, or block its way. The box is in it.', { speed: 13 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  const a = { x: coupe.pos.x + Math.cos(coupe.heading) * 1.9, z: coupe.pos.z - Math.sin(coupe.heading) * 1.9 }, b = spot(a, 1.4, 0.8);
  const lonnie = actor(g, 'dealer', a, toward(a, p.pos)), skeet = actor(g, 'trucker', b, toward(b, p.pos));
  g.sfx?.carDoor();
  frame(g, p.pos, a, { dist: 4.6 });
  await talk(g, [
    [LONNIE, 'Finders keepers, Bellacosta. The kid put it on the table. A thing on a table is anybody\'s.', lonnie],
    [SKEET, 'That is the law, Lonnie. I read it.', skeet],
  ]);
  g.cam.fixed = null;
  // Fists only, and they stay down once they are down.
  const foes = [lonnie, skeet].map(h => {
    const foe = g.makeEnemy(h, { health: 70, damage: 7, cash: 20 });
    foe.die = () => { foe.health = 1; foe.dead = true; foe.ai = null; h.after = null; h.set('down'); };
    return foe;
  });
  p.locked = false;
  g.hud.objective('Lonnie and his cousin get out. <b>Deal with</b> them. Fists only: this money is going back.');
  await allDown(g, foes);
  g.hud.objective();
  fistsOnly(g, false);
  p.locked = true;
  approach(g, lonnie, 1.7);
  frame(g, p.pos, lonnie.group.position, { dist: 4.4, height: 1.3, lift: 0.5 });
  await talk(g, square ? [
    [LONNIE, 'Take it! Take it. It is beans anyway. We opened it at the lights. Beans, and a note.', lonnie],
    [TONY, 'What does the note say?', p],
    [LONNIE, '"Dear Enzo. Nice work. The money is in the bank, where money goes. Monday, bring my box back. O.F."', lonnie],
  ] : [
    [LONNIE, 'Take it! Four hundred and twelve dollars, and a button. We did not even get to the button.', lonnie],
    [TONY, 'Every coffee bar in town, Lonnie. You were going to rob every coffee bar in town.', p],
    [LONNIE, 'I was going to rob one kid in a bar. The coffee bars was his idea.', lonnie],
  ]);
  await handover(g, lonnie, { hex: 0x8a8f96 });
  await cut(g, () => { dismiss(g, lonnie, skeet); g.cam.fixed = null; });
  await say(g, TONY, square ? 'The coffee man made a fool of my nephew, and saved me the trouble. Monday the box goes home.' : 'Every dollar is still in it. Monday it goes home, and Enzo carries it.', 3.2);
  g.noHeat = false;
  g.pardon?.();
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. Full Price ----------
// The last three episodes close on giving back what was taken, from the family's own supplier, and on Gina deciding
// what her nephew is.

async function fullPrice(g) {
  const { bing, bridge } = g.places, p = g.player, square = g.choices?.van !== 'along';
  const goal = bridge.start, ep = spot(bing.park, -3, 2.4), fp = spot(goal, 4, 3);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Full Price', 'Monday morning');
  await say(g, '', 'Otis Fennimore roasts in a tin shed at the foot of the bridge. On Mondays the whole road smells of it, and the gulls stand around looking hopeful.', 3.8);
  g.hud.card();
  const enzo = actor(g, 'christopher', ep, toward(ep, bing.park));
  await reach(g, bing.park, '<b>Drive</b> to the <b>Pink Pelican</b>. Enzo is waiting with the box.', { r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  frame(g, p.pos, ep, { dist: 4.6 });
  await talk(g, [
    [CHRIS, 'The lid does not shut any more. Lonnie sat on it. And there is a sack of beans, Augie says we owe him a sack of beans, for the trouble.', enzo],
    [TONY, 'Get in the car. You are carrying it in. You are saying it.', p],
  ]);
  g.cam.fixed = null;
  const ride = follower(g, enzo, { pace: 3 });
  p.locked = false;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>. Enzo will follow.'); await g.until(() => p.car); }
  const box = careful(g, 'The box', 'The lid came off at the lights, and coffee beans went everywhere, under every seat. Enzo picked them up one at a time, all the way back.', () => atWheel(g, bing.park));
  await box.to(goal, '<b>Drive</b> the box back to Fennimore\'s shed by the <b>bridge</b>. Gently: the lid does not shut.');
  box.stop();
  p.locked = true;
  ride.on = false;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  dismiss(g, enzo);
  const otis = extraAt(g, fp, toward(fp, p.pos), 'idle', FENNIMORE_LOOK), son = actor(g, 'christopher', spot(p.pos, 1.2, 0.6), toward(p.pos, fp));
  frame(g, p.pos, fp, { dist: 4.8 });
  await talk(g, square ? [
    [CHRIS, 'Mr. Fennimore. Your box. And a sack of beans. And I am sorry I robbed you, even though you knew.', son],
    [FENNIMORE, 'Son, I left the doors open and the box was full of beans. You robbed me of beans, and a bad night\'s sleep for your uncle. That is the whole job.', otis],
    [FENNIMORE, 'You want to be good at something? Come on Saturdays. I will show you how to roast. It takes nerve. Nobody believes that.', otis],
  ] : [
    [CHRIS, 'Mr. Fennimore. Your box. Four hundred and twelve dollars, and a button. I am sorry. I robbed you to impress my uncle.', son],
    [FENNIMORE, 'Did it work?', otis],
    [TONY, 'No.', p],
    [FENNIMORE, 'Then you owe me a sack of beans and a Saturday. I need somebody to carry sacks who is scared of me.', otis],
  ]);
  await cut(g, () => { dismiss(g, otis, son); g.cam.fixed = null; });
  p.locked = false;
  // Home, late. There is a Bean Scene cup on the kitchen table, and an envelope with "COFFEE" on it.
  const full = g.choices?.coffee !== 'tab';
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'Enzo did not come in this morning. He sent a note. He says he is "learning the bean side of the business" on Saturdays.', cast.carmela],
      [TONY, full ? 'He did a job, and he gave it back. In my family that is a first.' : 'He did a job, and he gave it back. Also I paid for my coffee. Full price. You can count it.', cast.tony],
      [CARMELA, 'Otis Fennimore telephoned me, Nico. He told me what kind of job. He laughed so much he had to put the phone down. So, tell me. What is my nephew?', cast.carmela],
    ]);
    const d = await choose(g, 'What Enzo is', ['Calm: Enzo keeps the mornings at Bean Scene, and learns to make coffee (recommended)', 'Deal: Enzo goes to Augie\'s crew. He has earned a chance']);
    (g.choices ??= {}).enzo = d === 0 ? 'cafe' : 'augie';
    await talk(g, d === 0 ? [
      [TONY, 'He is a barista. Mornings, with you. A boy who cannot rob a van with the doors open should learn something he can do with his hands.', cast.tony],
      [CARMELA, 'He has no gift for the milk.', cast.carmela],
      [TONY, 'Nobody has a gift for the milk. You pay full price for it, every morning, until you do.', cast.tony],
    ] : [
      [TONY, 'He goes to Augie. He did a job, he kept his mouth shut, mostly, and he gave it back. That is more than some of Augie\'s men.', cast.tony],
      [CARMELA, 'Then I need a new barista. And you need to tell Augie he has a man who sings when he is sick.', cast.carmela],
      [TONY, 'I will tell him Monday. After coffee. Full price.', cast.tony],
    ]);
  }, { night: 1 });
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode twenty-nine complete', 5000);
}

// ========== Episode 30: Stale Beans ==========
// After Full Price Enzo spends his Saturdays at Fennimore's shed, and Fennimore's book is three coffee bars short: Lonnie Vask
// is selling stale beans at half price, telling the town the Bellacostas robbed the coffee man, and having coffee with the raincoat.
// Every line is written for the game.

const MARGUERITE = 'Marguerite Pell', ODUM = 'Wes Odum';

// ---------- 1. Saturday Roast ----------
// Fennimore's offer at the end of Full Price: Enzo learns a trade with his hands. The short book starts the trouble.

async function saturdayRoast(g) {
  const { bridge } = g.places, p = g.player, shed = bridge.start, augie = g.choices?.enzo === 'augie';
  const fp = spot(shed, 4, 3), ep = spot(shed, 2.4, 4.6), drum = spot(shed, 2.6, 1.6), vanAt = spot(shed, -5, 1);
  const sacks = [spot(shed, 6, 5.4), spot(shed, 0.8, 6.4), spot(shed, 7, 1.4)];
  const loaded = [
    'Sixty pounds of green beans. Nico carried it like a man who used to carry things for a living, and remembered why he stopped.',
    'Enzo held the van door, and told him how to lift with his knees. Nico told him how to hold a door without talking.',
    'The last sack. Fennimore ticked it off in his book with a pencil he kept behind his ear, and frowned at the page.',
  ];

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Saturday Roast', 'Saturday, seven in the morning');
  await say(g, '', augie
    ? 'Enzo was Augie\'s now on weekdays. But a sack of beans and a Saturday were owed, and Nico drove him to pay them, the way you drive a boy to his first day at school.'
    : 'Enzo did the mornings at Bean Scene now, and the Saturdays at the shed. Nico drove him there himself, the way you drive a boy to his first day at school.', 3.8);
  g.hud.card();
  const van = propCar(g, vanAt, 0, ROAST, 'van');
  const otis = extraAt(g, fp, toward(fp, shed), 'idle', FENNIMORE_LOOK), enzo = actor(g, 'christopher', ep, toward(ep, fp));
  await reach(g, shed, '<b>Drive</b> to Fennimore\'s shed by the <b>bridge</b>. Enzo starts today.', { r: 8 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  p.heading = toward(p.pos, fp);
  frame(g, p.pos, fp, { dist: 4.8 });
  await talk(g, [
    [FENNIMORE, 'Mr. Bellacosta. You brought him yourself. Most fathers drop them at the gate.', otis],
    [TONY, 'I am his uncle. Uncles come in. Show him the drum.', p],
    [FENNIMORE, 'The drum turns slow and even, the whole time. Stop, and you burn a batch. Hurry, and you burn a batch. It is like your business, I imagine.', otis],
    [CHRIS, 'Uncle Nico, you do it first. So I can see. ...So I can see how not to do it.', enzo],
  ]);
  g.cam.fixed = null;
  p.locked = false;
  await reach(g, drum, '<b>Walk</b> over to the roaster drum: the yellow marker.', { r: 1.6, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, fp);
  p.human.play('interact', 'idle');
  await holdF(g, 'Turn the roaster drum, slow and even', 2.4);
  await say(g, '', 'The beans went from green to yellow to brown, and cracked like a fire in the grate. The whole bridge smelled of it. A gull landed on the roof to watch.', 3.6);
  await say(g, FENNIMORE, 'Not bad. Now the sacks: three by the door, into the van. The boy holds the door. Holding the door is a skill.', 3.2);
  p.locked = false;
  await rounds(g, sacks, '<b>Walk</b> the sacks out to the van: the yellow markers. Enzo is holding the door.', async k => {
    p.locked = true;
    p.human.play?.('pickup', 'idle');
    await say(g, '', loaded[k], 3.6);
    p.locked = false;
  }, { r: 1.4 });
  p.locked = true;
  p.heading = toward(p.pos, fp);
  frame(g, p.pos, fp, { dist: 4.8 });
  await talk(g, [
    [FENNIMORE, 'Three sacks. Last month it was six. The diner stopped. The motor lodge stopped. The bar stopped. Same week, all three.', otis],
    [TONY, 'Did they say why?', p],
    [FENNIMORE, 'They said "we found somebody cheaper". Nobody is cheaper than me. I am cheaper than me. I checked.', otis],
    [CHRIS, 'Somebody is selling beans, Uncle Nico. In our town. To our... to Mr. Fennimore\'s coffee bars.', enzo],
    [TONY, 'Roast, Enzo. Slow and even. I am going to go and buy some coffee.', p],
  ]);
  await cut(g, () => { dismiss(g, otis, enzo); g.removeCar(van); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. Cold Cups ----------
// Find out first, as always: three bars, three pieces of it. The last owner wants to be talked round.

async function coldCups(g) {
  const { diner, motel, bar } = g.places, p = g.player;
  const ways = [kerbWay(diner.kerb, diner.door), kerbWay(motel.kerb, motel.office), kerbWay(bar.kerb, bar.door)];
  const stops = [diner.kerb, motel.kerb, bar.kerb];
  const who = [[MARGUERITE, null], [ODUM, null], [ADRIANA, 'adriana']];
  const said = [
    'Otis is a sweetheart, Mr. Bellacosta. But a man came by with beans at half price. Half. I run a diner, not a charity.',
    'Coffee is coffee. I have it on all night for the truckers, they cannot tell. A fellow sold me a sack out of his trunk. It was a good trunk.',
    'Nico, I am sorry. My customers are buying the cheap beans in my lot anyway, so I bought some too. They taste like a cupboard.',
  ];
  const clues = [
    'He came in a green coupe. He sells beans now. I never once saw that man buy a coffee.',
    'He said Otis would not be around much longer anyway. Said the Bellacostas had robbed his van, everybody knows.',
    'It is Lonnie Vask, Nico. He tells everybody you robbed the coffee man. He tells it like a joke, and they laugh, and they buy.',
  ];
  let n = 0, last = null;

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Cold Cups', 'Monday morning');
  await say(g, '', 'Three places had stopped buying Fennimore\'s beans in the same week. Nico had never believed in coincidence. He had believed in it once, in nineteen eighty-one, and it had cost him a car.', 3.8);
  g.hud.card();
  await rounds(g, stops, '<b>Drive</b> round the three places that stopped buying: the <b>diner</b>, the <b>motor lodge</b> and the <b>bar</b>. The yellow markers.', async k => {
    p.locked = true;
    if (p.car) { p.car.speed = 0; g.leaveCar(); }
    if (last) dismiss(g, last);
    const op = ways[k](1, -2.4);
    last = who[k][1] ? actor(g, who[k][1], op, toward(op, p.pos)) : extraAt(g, op, toward(op, p.pos));
    p.heading = toward(p.pos, op);
    frame(g, p.pos, op, { dist: 4.6 });
    await talk(g, [[who[k][0], said[k], last], [who[k][0], clues[n++], last]]);
    g.cam.fixed = null;
    p.locked = false;
  }, { r: 7 });
  p.locked = true;
  frame(g, p.pos, last.group.position, { dist: 4.6 }); // (whoever was called on last is still standing there)
  await say(g, TONY, 'Lonnie Vask. He sat on the box, and now he wants to sit on the man who roasts the beans.', 3.2);
  const pay = await choose(g, 'Winning back the coffee bars', ['Respect: pay them the difference until Christmas, so they buy from Fennimore again (recommended)', 'Tell them who they are really buying from']) === 0;
  (g.choices ??= {}).cups = pay ? 'pay' : 'tell';
  await say(g, TONY, pay
    ? 'Buy from Otis. Whatever the cheap man charges, Otis charges, and I pay the rest till Christmas. Tell the other two.'
    : 'You are buying stale beans from a man who sits on tin boxes, out of a trunk he sleeps in. Tell the other two.', 3.6);
  await cut(g, () => { dismiss(g, last); g.cam.fixed = null; });
  await say(g, TONY, 'Now I want to know where Lonnie gets his beans. And who he tells his jokes to.', 3);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Half Price ----------
// The possible informant: Lonnie has been seen with the raincoat. Nico follows and photographs before he accuses.

async function halfPrice(g) {
  const { bar, pier } = g.places, p = g.player, bway = kerbWay(bar.kerb, bar.door);
  const s = pier.start, e = pier.end, l = Math.hypot(s.x - e.x, s.z - e.z) || 1, ux = (s.x - e.x) / l, uz = (s.z - e.z) / l;
  const road = (k, w) => ({ x: s.x + ux * k + uz * w, z: s.z + uz * k - ux * w });
  const lot = bway(-10), watch = bway(-30), lp = bway(-11, -2.2), meet = road(2, -2), ap = road(2.4, -0.6), view = road(10, 32);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Half Price', 'Tuesday afternoon');
  await phone(g, ADRIANA, 'Nico. Lonnie is in my lot again, with his trunk open. He has a little sign now. "Beans. Half price. No questions." Somebody asked a question, and he said "see the sign".');
  await phone(g, TONY, 'Do not buy anything. Do not look at him. I am coming.');
  g.hud.card();
  const coupe = propCar(g, lot, bar.kerb.h, GREEN, 'coupe'), lonnie = actor(g, 'dealer', lp, toward(lp, lot));
  await reach(g, watch, '<b>Drive</b> to the <b>bar</b>. Park up the street: Lonnie must not see you.', { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'Lonnie sold two bags to a man in a cardigan, shut the trunk on his sign, looked at his watch, and got in. He combed his hair in the mirror first. A man going to meet somebody.', 3.8);
  await cut(g, () => { dismiss(g, lonnie); });
  p.locked = false;
  for (let tries = 0; ; tries++) {
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    dispatch(g, coupe, coupe.pos, s, 9);
    if (await tail(g, coupe, s, '<b>Follow</b> Lonnie\'s green coupe, and don\'t lose it. Not too close: he knows your car since Friday.')) break;
    if (tries >= 1) { await say(g, TONY, 'Gone. He combed his hair for somebody. Nobody combs their hair for the sea, but they comb it for the pier.', 3.2); break; }
    p.locked = true;
    await say(g, '', 'Gone. Nico went back to the bar, and there was the green coupe again: Lonnie had come back for his sign.', 3.4);
    await cut(g, () => { atWheel(g, watch); coupe.nav = null; coupe.pos.set(lot.x, 0, lot.z); coupe.heading = bar.kerb.h; coupe.speed = 0; coupe.sync?.(); });
    p.locked = false;
  }
  p.locked = true;
  const lonnie2 = actor(g, 'dealer', meet, toward(meet, ap)), agent = actor(g, 'agent', ap, toward(ap, meet));
  await cut(g, () => { coupe.nav = null; const st = road(6, -4); coupe.pos.set(st.x, 0, st.z); coupe.speed = 0; coupe.sync?.(); atWheel(g, view); g.cam.fixed = null; });
  await say(g, '', 'The foot of the pier. A man in a raincoat, with two coffees in paper cups. He gave one to Lonnie. Lonnie smelled it first, the way a man smells the competition.', 3.8);
  await photograph(g, lonnie2, 'Lonnie Vask and the man in the raincoat', spot(p.pos, 0, 0));
  g.cam.fixed = null;
  await say(g, '', 'Too far to hear. But the raincoat was laughing, and writing something down.', 3);
  await say(g, TONY, 'He is telling a fed about a robbery that was given back. With a coffee in his hand that he did not pay for. I need to talk to somebody.', 3.6);
  await cut(g, () => { dismiss(g, lonnie2, agent); g.removeCar(coupe); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. Decaf ----------
// The boss in therapy: do you punish a talker, or give him something better to do? It decides how the episode ends.

async function decaf(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Decaf', "Wednesday, four o'clock");
  await say(g, '', 'In the waiting room the coffee was decaf now. There was a little card by the pot. Nico read it three times and decided not to take it personally.');
  g.hud.card();
  await toMelfi(g, "Wednesday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [TONY, 'There is a man telling a policeman about a robbery. The robbery was given back. Every cent. And a sack of beans.'],
    [MELFI, 'Then what is there to tell?'],
    [TONY, 'Nothing. That is what worries me. A man with nothing to tell makes something up, so he gets another coffee.'],
    [MELFI, 'You sound as if you understand him.'],
    [TONY, 'He lost a fight in front of his cousin. He wants to matter. I have a nephew like that. I have a whole crew like that.'],
    [MELFI, 'So what do you do with a man who wants to matter?'],
  ]);
  const job = await choose(g, 'Lonnie Vask', ['Calm: give him a way out: carrying Fennimore\'s sacks, for wages, where everybody can see him (recommended)', 'Deal: put him out of the bean business, tonight']) === 0;
  (g.choices ??= {}).lonnie = job ? 'job' : 'run';
  await therapy(g, job ? [
    [TONY, 'I give him a job. Honest work, in the open, for the man he tried to ruin. A man carrying sacks in daylight has nothing to whisper about.'],
    [MELFI, 'And if he says no?'],
    [TONY, 'Then he says no to my face, at the pier, and not to a raincoat.'],
  ] : [
    [TONY, 'I take his beans off him. All of them, tonight, at the pier where he fills his trunk. No beans, no business, no story.'],
    [MELFI, 'And the policeman?'],
    [TONY, 'The policeman gets a man with an empty trunk and a very boring evening.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. The Friday Round ----------
// The Vask cousins scare Fennimore off his own round; the robbery was the family's, so the repair is too. Lose the tail,
// and do not spill the delivery.

async function fridayRound(g) {
  const { bridge, diner } = g.places, p = g.player, shed = bridge.start, job = g.choices?.lonnie !== 'run', dway = kerbWay(diner.kerb, diner.door);
  const fp = spot(shed, 4, 3), vanAt = spot(shed, -5, 1), stop = dway(-12), mp = dway(-11, -2.4);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('The Friday Round', 'Friday, eight in the morning');
  await phone(g, FENNIMORE, 'Mr. Bellacosta. There is a green coupe outside my shed. It has been there since six. Skeet Vask is in it, eating my beans out of a bag. Raw. I am not doing the round today.');
  await phone(g, TONY, 'You are doing the round, Otis. I am driving.');
  g.hud.card();
  const van = propCar(g, vanAt, 0, ROAST, 'van'), otis = extraAt(g, fp, toward(fp, vanAt), 'idle', FENNIMORE_LOOK);
  await reach(g, shed, '<b>Drive</b> to Fennimore\'s shed by the <b>bridge</b>.', { r: 8 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  p.heading = toward(p.pos, fp);
  frame(g, p.pos, fp, { dist: 4.8 });
  await talk(g, [
    [FENNIMORE, 'He followed me yesterday. All the way round. He did not do anything. He just ate beans at me, at every stop.', otis],
    [TONY, job ? 'Today he follows me. Get in. And Otis: if Lonnie ever asks you for work, you think about it.' : 'Today he follows me. Get in. After tonight, nobody sells beans out of a trunk in this town.', p],
    [FENNIMORE, 'The sacks are open at the top. For the smell. The customers like to smell it. Drive like there is a cake in the back.', otis],
  ]);
  g.cam.fixed = null;
  const ride = follower(g, otis, { pace: 3 });
  p.locked = false;
  await wantCar(g, van, 'Get in Fennimore\'s brown <b>van</b>. Fennimore will follow.');
  await shake(g, '<b>Lose the</b> green coupe. Skeet Vask is following the van.', { color: GREEN, kind: 'coupe' });
  await say(g, FENNIMORE, 'He is gone. Look at that. Thirty years I drove this round, and nobody ever lost anybody in my van.', 3);
  const load = careful(g, 'The sacks', 'A sack tipped over at the lights, and the van filled up with beans to the ankles. Fennimore swept them back with his hat, very slowly, looking at Nico.', () => {
    van.pos.set(vanAt.x, 0, vanAt.z); van.heading = 0; van.speed = 0; van.sync?.();
    outdoors(g);
    if (p.car !== van) { if (p.car) g.leaveCar(); g.enterCar(van); }
  });
  await load.to(stop, '<b>Drive</b> the van to the <b>diner</b>, the first stop on the round. Gently: the sacks are open at the top.', van);
  load.stop();
  p.locked = true;
  ride.on = false;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  dismiss(g, otis);
  const marg = extraAt(g, mp, toward(mp, p.pos)), otis2 = extraAt(g, spot(p.pos, 1.2, 0.6), toward(p.pos, mp), 'idle', FENNIMORE_LOOK);
  frame(g, p.pos, mp, { dist: 4.8 });
  const pay = g.choices?.cups !== 'tell';
  await talk(g, [
    [MARGUERITE, pay ? 'Otis. Mr. Bellacosta says your beans cost what the cheap ones cost now. Until Christmas. I did not ask why. I did not want to know why.' : 'Otis. I threw the cheap beans out. I opened a bag and there was a button in it. A button.', marg],
    [FENNIMORE, 'Two sacks, Marguerite. Fresh Saturday. My new boy roasted them.', otis2],
    [MARGUERITE, 'And who is driving your van now?', marg],
    [TONY, 'His other new boy.', p],
  ]);
  await cut(g, () => { dismiss(g, marg, otis2); g.removeCar(van); atWheel(g, stop); g.cam.fixed = null; });
  await say(g, TONY, job ? 'One stop back. Two to go. And Lonnie fills his trunk at the pier, Friday nights. Augie says ten o\'clock.' : 'One stop back. Two to go. And Lonnie fills his trunk at the pier, Friday nights. Ten o\'clock. I will be early.', 3.4);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. Stale Beans ----------
// The stake-out where Lonnie fills his trunk ends the rival's business either way; at home Gina, a third owner of a coffee
// bar, asks the question of the whole arc.

async function staleBeans(g) {
  const { pier } = g.places, p = g.player, job = g.choices?.lonnie !== 'run';
  const s = pier.start, e = pier.end, l = Math.hypot(s.x - e.x, s.z - e.z) || 1, ux = (s.x - e.x) / l, uz = (s.z - e.z) / l;
  const road = (k, w) => ({ x: s.x + ux * k + uz * w, z: s.z + uz * k - ux * w });
  const hide = road(10, 30), cp = road(6, -4), lp = road(4.2, -2.4), NEED = 25;

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Stale Beans', 'Friday, half past nine');
  await say(g, '', 'Every Friday at ten a fishing boat tied up at the pier, and a man handed Lonnie Vask whatever beans the boat had been carrying since spring. Nico went early.', 3.8);
  g.hud.card();
  await reach(g, hide, '<b>Drive</b> to the <b>pier</b>. Park on the sand road at the yellow marker, with your lights off.', { how: 'car', r: 6 });
  // The stake-out: the clock only runs while he is at the marker and keeping still.
  const m = g.addMarker(hide.x, hide.z, 6), t0 = g.time;
  let kept = 0, last = g.time;
  await g.until(() => {
    const dt = Math.min(0.1, g.time - last); last = g.time;
    const there = near(p.pos, hide, 6.4), still = there && (!p.car || Math.abs(p.car.speed) < 1.5);
    if (still && !p.locked && !g.paused) kept += dt;
    g.hud.objective(`${there ? '<b>Wait</b> at the yellow marker and keep still. Lonnie comes at ten.' : 'Back to the <b>yellow marker</b>, and wait there.'} &nbsp; <b>${clock(Math.max(0, Math.ceil(NEED - kept)))}</b>`);
    return kept >= NEED || g.time - t0 > 150;
  });
  g.removeMarker(m);
  g.hud.objective();
  p.locked = true;
  if (p.car) p.car.speed = 0;
  const coupe = propCar(g, cp, toward(cp, s), GREEN, 'coupe');
  const lonnie = actor(g, 'dealer', lp, toward(lp, hide));
  await cut(g, () => { atWheel(g, hide); g.cam.fixed = null; });
  await say(g, '', 'Ten o\'clock. The green coupe came down the sand road, and Lonnie got out and opened the trunk, and waited for a boat with his sign under his arm.', 3.6);
  g.noHeat = true;
  if (job) {
    p.locked = false;
    await reach(g, spot(lp, ux * 1.8, uz * 1.8), '<b>Walk</b> up to <b>Lonnie</b> at his trunk.', { r: 1.8, how: 'foot' });
    p.locked = true;
    p.heading = toward(p.pos, lp);
    frame(g, p.pos, lp, { dist: 4.4 });
    await talk(g, [
      [LONNIE, 'Bellacosta. I have not done anything. I have not even done anything yet tonight.', lonnie],
      [TONY, 'You had a coffee with a man in a raincoat. What did you tell him?', p],
      [LONNIE, 'That you robbed the coffee man. He laughed. He said a robbery where the money goes back is called a Tuesday. Then he made me pay for my own coffee.', lonnie],
      [TONY, 'Fennimore needs a man for sacks. Wages, Fridays, in the daylight. Everybody sees you. Nobody buys you coffee.', p],
    ]);
    const yes = await choose(g, 'Lonnie\'s way out', ['Deal: carry Fennimore\'s sacks, for wages (recommended)', 'Tell him to leave town instead']) === 0;
    await talk(g, yes ? [
      [LONNIE, '...Wages. Like a person. Can Skeet come? He eats the stock, but he lifts.', lonnie],
      [TONY, 'Skeet can come. Skeet pays for what he eats. And the boat beans go in the sea.', p],
    ] : [
      [TONY, 'No. Leave town. Sell your stale beans in somebody else\'s.', p],
      [LONNIE, 'There is nowhere else, Bellacosta. This is the only town I know the roads in. ...Fine. I will carry the sacks. Do not tell Skeet you asked twice.', lonnie],
    ]);
  } else {
    p.locked = false;
    await say(g, '', 'Lonnie saw the car on the sand road. He threw the sign in the trunk and drove, with the trunk lid going up and down like it was waving.', 3.4);
    lonnie.group.visible = false;
    if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
    await runDown(g, coupe, '<b>Stop the</b> green coupe: ram it, or block its way. Lonnie is done selling beans.', { speed: 13 });
    p.locked = true;
    if (p.car) { p.car.speed = 0; g.leaveCar(); }
    const a = { x: coupe.pos.x + Math.cos(coupe.heading) * 1.9, z: coupe.pos.z - Math.sin(coupe.heading) * 1.9 };
    lonnie.group.position.set(a.x, groundAt(a.x, a.z), a.z); lonnie.group.rotation.y = toward(a, p.pos); lonnie.group.visible = true;
    g.sfx?.carDoor();
    frame(g, p.pos, a, { dist: 4.6 });
    await talk(g, [
      [LONNIE, 'All right! All right. Half the trunk came out on the bends anyway. There is a trail of beans from here to the pier. The gulls are going to be up all night.', lonnie],
      [TONY, 'No more beans, Lonnie. No more trunk. And no more coffee with the raincoat.', p],
      [LONNIE, 'He made me pay for my own coffee anyway. He said a robbery where the money goes back is called a Tuesday.', lonnie],
    ]);
  }
  await cut(g, () => { dismiss(g, lonnie); g.removeCar(coupe); g.cam.fixed = null; });
  g.noHeat = false;
  g.pardon?.();
  p.locked = false;
  // Home, late. There is a bag of Fennimore's beans on the kitchen table, roasted on Saturday by Enzo.
  const pay = g.choices?.cups !== 'tell';
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'Rosa says the diner is buying from Otis again. And the motor lodge. And Bianca. She says it is a miracle.', cast.carmela],
      [TONY, pay ? 'It is not a miracle. It is the difference till Christmas. I am paying it.' : 'It is not a miracle. Somebody told them what was in the cheap bags.', cast.tony],
      [CARMELA, 'And Lonnie Vask?', cast.carmela],
      [TONY, job ? 'Carries sacks for Otis on Fridays. In the daylight.' : 'Lonnie Vask is out of the bean business.', cast.tony],
      [CARMELA, 'Nico. You drove a coffee van. You paid for coffee bars that are not ours. Are we in the coffee business now?', cast.carmela],
      [TONY, 'No. We are in the business of nobody robbing the man who sells you coffee. Including us.', cast.tony],
      [CARMELA, 'Enzo roasted these. ...They are burnt. Make me one anyway.', cast.carmela],
    ]);
  }, { night: 1 });
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode thirty complete', 5000);
}

// ========== Episode 31: Boat Beans ==========
// After Stale Beans the fishing boat that brought Lonnie his beans still ties up at the pier, and its skipper wants paying
// for the spring. He says the Bellacostas took over Lonnie's customers, so they took over his debts. Every line is written for the game.

const TEEL = 'Ambrose Teel', PIP = 'Pip Garrow';
const TEEL_LOOK = { jacket: 0x1f2f4a, shirt: 0xd9c7a0, sleeves: 'long', pants: 0x3a2a1c, hair: 0x9a9690, hairMesh: 'buzzed', stubble: 0.7, bulk: 1.2, age: 0.55 };

// ---------- 1. The Bill ----------
// A creditor who cannot find Lonnie goes after the people who ended his business. Nico protects Fennimore's name, and
// finds out first, as always: the man with the hammer knows who sent him.

async function theBill(g) {
  const { bridge } = g.places, p = g.player, shed = bridge.start, job = g.choices?.lonnie !== 'run';
  const fp = spot(shed, 4, 3), door = spot(shed, 2.6, 1.6), pp = spot(shed, 1.2, 4.4);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('The Bill', 'Monday, seven in the morning');
  await phone(g, FENNIMORE, 'Mr. Bellacosta. Somebody nailed a bill to my door. It says the Bellacostas owe forty sacks. The man who nailed it is still here, on my step, eating a sandwich.');
  await phone(g, TONY, 'Let him finish the sandwich. I am coming.');
  g.hud.card();
  const otis = extraAt(g, fp, toward(fp, door), 'idle', FENNIMORE_LOOK), pip = extraAt(g, pp, toward(pp, door));
  await reach(g, shed, '<b>Drive</b> to Fennimore\'s shed by the <b>bridge</b>.', { r: 8 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  p.heading = toward(p.pos, fp);
  frame(g, p.pos, fp, { dist: 4.8 });
  await talk(g, [
    [FENNIMORE, job
      ? 'His name is Pip. He works on a boat. He says Lonnie owes his skipper for the spring, and Lonnie carries my sacks now, so I have Lonnie\'s debts. I have never had so many things.'
      : 'His name is Pip. He works on a boat. He says Lonnie owed his skipper for the spring, and you put Lonnie out of business, so you have Lonnie\'s debts.', otis],
    [TONY, 'That is not how debts work.', p],
    [FENNIMORE, 'I said that. He said it is how boats work.', otis],
    [TONY, 'First the bill comes down. My name does not hang on your door.', p],
  ]);
  g.cam.fixed = null;
  p.locked = false;
  await reach(g, door, '<b>Walk</b> to the shed door: the yellow marker.', { r: 1.6, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, fp);
  p.human.play('interact', 'idle');
  await holdF(g, 'Pull the bill off Fennimore\'s door', 2);
  g.sfx?.click();
  await say(g, '', '"BELLACOSTA OWES FORTY SACKS. PAY THE MERRY GULL, AT THE PIER. A. TEEL." Four nails, for one piece of paper. A man who meant it.', 3.8);
  await say(g, '', 'Pip looked at the bill in Nico\'s hand, then at his hammer, then at the bridge, and chose the bridge.', 3.2);
  fistsOnly(g, true);
  g.noHeat = true;
  const runner = g.addNpc(pip, { health: 500, ai: 'flee', cash: 0, stays: true });
  runner.threat = p.pos.clone();
  const found = quarry(g, runner);
  p.locked = false;
  g.hud.objective('<b>Chase down</b> Pip Garrow: he ran. Follow the <b>yellow arrow</b>.');
  // A deckhand is quick on a boat and slow on a road: boxed in, or out of breath, he gives up once Nico is on him.
  let mark = { x: runner.pos.x, z: runner.pos.z }, still = g.time;
  const t0 = g.time;
  await g.until(() => {
    const d = Math.hypot(runner.pos.x - p.pos.x, runner.pos.z - p.pos.z);
    if (Math.hypot(runner.pos.x - mark.x, runner.pos.z - mark.z) > 1.5) { mark = { x: runner.pos.x, z: runner.pos.z }; still = g.time; }
    return runner.health < 500 || (!p.car && d < 2.5) || (d < 12 && g.time - still > 5) || (d < 30 && g.time - t0 > 100);
  });
  found();
  g.hud.objective();
  g.removeNpc(pip);
  fistsOnly(g, false);
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  approach(g, pip, 1.2);
  frame(g, p.pos, pip.group.position, { dist: 4.2, height: 1.3, lift: 0.5 });
  await talk(g, [
    [PIP, 'All right! I only nail them. I do not write them. Captain Teel writes them. He has lovely handwriting for a man with one thumb.', pip],
    [TONY, 'Where is his boat?', p],
    [PIP, 'The Merry Gull. She ties up at the pier on Tuesday nights, to unload. Fish. Mostly fish. Do not come on Tuesday night.', pip],
    [TONY, 'Why not?', p],
    [PIP, 'Because then you would see the part that is not fish. ...I did not say that. I am a nailer.', pip],
  ]);
  await cut(g, () => { dismiss(g, pip, otis); g.cam.fixed = null; });
  g.noHeat = false;
  g.pardon?.();
  await say(g, TONY, 'Tuesday night, then. I always wanted to see a fish that is not a fish.', 3);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. Low Water ----------
// The informant theme turned round: the raincoat is not watching the family, he is watching the boat. Nico sees it for
// himself, without being seen by the patrol that is watching too.

async function lowWater(g) {
  const { pier } = g.places, p = g.player, s = pier.start, e = pier.end, l = Math.hypot(s.x - e.x, s.z - e.z) || 1;
  const ux = (s.x - e.x) / l, uz = (s.z - e.z) / l, road = (k, w) => ({ x: s.x + ux * k + uz * w, z: s.z + uz * k - ux * w });
  const look = between(s, e, 0.3), tp = between(s, e, 0.72);

  await g.wait(1);
  g.setNight(1);
  g.hud.card('Low Water', 'Tuesday, eleven at night');
  await say(g, '', 'Low water, no moon. A fishing boat with no lights on came round the point and tied up at the end of the pier, the way a man comes home late and takes his shoes off at the door.', 3.8);
  g.hud.card();
  const teel = extraAt(g, tp, toward(tp, e), 'idle', TEEL_LOOK);
  const crates = [0.9, -0.9].map(w => { const c = spot(tp, uz * w - ux * 1.2, -ux * w - uz * 1.2), m = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.45), new THREE.MeshLambertMaterial({ color: 0x8a6a3a })); m.position.set(c.x, groundAt(c.x, c.z) + 0.2, c.z); g.track(m); return m; });
  await reach(g, s, '<b>Drive</b> to the <b>pier</b>, and leave the car at the foot of the boards.', { how: 'car', r: 8 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  await say(g, '', 'He had one foot on the boards when headlamps came round the bend in the sand road. Somebody else was keeping an eye on the boat tonight.', 3.4);
  p.locked = false;
  await headlamps(g, road(10, 60), road(10, -60), 'Headlamps on the sand road: the patrol car. <b>Keep still</b> until it has gone by.',
    'The patrol car slowed, and a torch found a man on a pier at night with no fishing rod. That is not how it went. Again.');
  await reach(g, look, '<b>Walk</b> out along the pier to the yellow marker, quietly. The boat is at the far end.', { r: 2.2, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, tp);
  await say(g, '', 'A big man in a pea jacket, handing crates up off the boat. FRESH FISH, the crates said. Fresh fish does not clink.', 3.4);
  await photograph(g, teel, 'Captain Teel and his "fish" crates', spot(p.pos, 0, 0));
  g.cam.fixed = null;
  await say(g, TONY, 'Cigarettes. He is not a fisherman who smuggles. He is a smuggler who fishes, when he has a minute.', 3.4);
  p.locked = false;
  await reach(g, s, '<b>Walk</b> back to your car, quietly.', { r: 4, how: 'foot' });
  p.locked = true;
  await say(g, '', 'Forty sacks of beans, he thought, on the way home. A man with a hold full of cigarettes, worried about forty sacks of beans. Some men just like to be owed.', 3.6);
  await cut(g, () => { dismiss(g, teel); for (const m of crates) g.untrack(m); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Forty Sacks ----------
// The boss in therapy, family against business: pay another man's debt to keep the peace, or let the nephew who wants to
// be made carry the message. It decides how the episode ends.

async function fortySacks(g) {
  const p = g.player, office = g.places.doors.find(d => d.name === "Dr. Vos's office");

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Forty Sacks', "Wednesday, four o'clock");
  await say(g, '', 'In the waiting room somebody had left a fishing magazine open at a page about knots. Nico tied one in the corner of it without meaning to.');
  g.hud.card();
  await toMelfi(g, "Wednesday. Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [TONY, 'A fisherman wants paying for forty sacks of beans. Not my beans. Not my debt. He nails it to doors.'],
    [MELFI, 'Whose debt is it?'],
    [TONY, 'A man I put out of the bean business. The fisherman says that means I inherited him. Like a clock. Or a cousin.'],
    [MELFI, 'You sound as though part of you agrees with him.'],
    [TONY, 'Part of me always agrees. That part is expensive. And my nephew wants to go down to the pier and tell the fisherman something. He has been practising it in the car.'],
    [MELFI, 'What would it mean to you, to let him?'],
  ]);
  const pay = await choose(g, 'Captain Teel', ['Calm: pay for the forty sacks, and close the account for good (recommended)', 'Deal: let Enzo carry the message, with you behind him']) === 0;
  (g.choices ??= {}).teel = pay ? 'pay' : 'enzo';
  await therapy(g, pay ? [
    [TONY, 'I pay it. Forty sacks is cheaper than a war with a boat. And then nobody nails anything to anybody.'],
    [MELFI, 'Even though it is not yours.'],
    [TONY, 'Most of what I pay for is not mine. That is the job.'],
  ] : [
    [TONY, 'I let Enzo tell him. He has a speech, on a card. I stand behind him, and if the speech goes wrong, I am the second half of it.'],
    [MELFI, 'And if it goes right?'],
    [TONY, 'Then I will need something new to worry about. I will find something. I always find something.'],
  ]);
  if (p.car) g.leaveCar();
  place(g, office.outside, SOUTH);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. Skeet's Run ----------
// The rival crew's last loyal man tries to pay the boat with Fennimore's sacks. The van is the coffee man's living:
// stop it, and bring it home gently.

async function skeetsRun(g) {
  const { bridge } = g.places, p = g.player, shed = bridge.start, pay = g.choices?.teel !== 'enzo';
  const fp = spot(shed, 4, 3), vanAt = spot(shed, -5, 1);

  await g.wait(1);
  g.setNight(0);
  g.hud.card("Skeet's Run", 'Thursday, eleven in the morning');
  await phone(g, FENNIMORE, 'Mr. Bellacosta. Skeet Vask is in my van. With all of Saturday\'s sacks. He says he is paying his cousin\'s debts to the boat.');
  await phone(g, TONY, 'Keep him talking.');
  await phone(g, FENNIMORE, 'He does not talk. He eats. He is looking for the starter. He has found the starter.');
  g.hud.card();
  const van = propCar(g, vanAt, 0, ROAST, 'van'), otis = extraAt(g, fp, toward(fp, vanAt), 'idle', FENNIMORE_LOOK);
  await reach(g, shed, '<b>Drive</b> to Fennimore\'s shed by the <b>bridge</b>.', { how: 'car', r: 10 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  await say(g, '', 'The brown van coughed, lurched, and went out of the yard with its back doors swinging and Fennimore running after it in his apron.', 3.6);
  dismiss(g, otis);
  p.locked = false;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  g.noHeat = true;
  await runDown(g, van, '<b>Stop the</b> brown van: ram it, or block its way. Skeet Vask has Fennimore\'s sacks.', { speed: 12 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  const back = { x: van.pos.x, z: van.pos.z, h: van.heading };
  const a = { x: van.pos.x + Math.cos(van.heading) * 1.9, z: van.pos.z - Math.sin(van.heading) * 1.9 }, skeet = actor(g, 'trucker', a, toward(a, p.pos));
  g.sfx?.carDoor();
  frame(g, p.pos, a, { dist: 4.6 });
  await talk(g, [
    [SKEET, 'I was taking it to the boat. Teel takes sacks for debts. Lonnie owed. Lonnie is family. ...I ate a bit of the debt on the way.', skeet],
    [TONY, 'Fennimore\'s sacks pay Fennimore. Your cousin\'s debts are your cousin\'s. And Teel is my problem now. Walk home, Skeet.', p],
    [SKEET, 'It is far.', skeet],
    [TONY, 'Then you will have time to think about it.', p],
  ]);
  await cut(g, () => { dismiss(g, skeet); g.cam.fixed = null; });
  g.noHeat = false;
  g.pardon?.();
  p.locked = false;
  await wantCar(g, van, 'Get in Fennimore\'s brown <b>van</b>, and take it home.');
  const load = careful(g, 'The sacks', 'A sack slid out of the open back doors at the lights and burst in the road. Pigeons came from three streets away. Nico went back for the van.', () => {
    van.pos.set(back.x, 0, back.z); van.heading = back.h; van.speed = 0; van.sync?.();
    outdoors(g);
    if (p.car !== van) { if (p.car) g.leaveCar(); g.enterCar(van); }
  });
  await load.to(vanAt, '<b>Drive</b> the van back to Fennimore\'s shed by the <b>bridge</b>. Gently: the back doors do not shut.', van);
  load.stop();
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  const otis2 = extraAt(g, fp, toward(fp, p.pos), 'idle', FENNIMORE_LOOK);
  p.heading = toward(p.pos, fp);
  frame(g, p.pos, fp, { dist: 4.8 });
  await talk(g, [
    [FENNIMORE, 'My van. My sacks. He ate one? A whole sack?', otis2],
    [TONY, 'Most of one. Raw.', p],
    [FENNIMORE, 'That man is going to have a very long afternoon.', otis2],
    [TONY, pay ? 'Teel gets paid tomorrow, Otis. By me. Not in your beans.' : 'Teel gets a message tomorrow. From Enzo. He has been practising.', p],
  ]);
  await cut(g, () => { dismiss(g, otis2); g.removeCar(van); atWheel(g, { x: vanAt.x, z: vanAt.z, h: 0 }); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. Cast Off ----------
// The boat's timetable is the clock. The settlement is money or knowledge, and Forty Sacks decided who does the talking.

async function castOff(g) {
  const { pier } = g.places, p = g.player, pay = g.choices?.teel !== 'enzo';
  const s = pier.start, e = pier.end, l = Math.hypot(s.x - e.x, s.z - e.z) || 1, ux = (s.x - e.x) / l, uz = (s.z - e.z) / l;
  const road = (k, w) => ({ x: s.x + ux * k + uz * w, z: s.z + uz * k - ux * w });
  const tp = road(2, -2), stand = road(3.6, -0.6), ep = road(4.2, 0.9);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Cast Off', 'Friday, half past eleven');
  if (pay) {
    await phone(g, PAULIE, 'Nico. The fishing boat goes at noon, back up the coast. If you are paying the man, you pay him before he goes, or you pay him Tuesday with interest.');
    await phone(g, TONY, 'I have the envelope. I am going.');
  } else {
    await phone(g, CHRIS, 'Uncle Nico. I am at the pier. The boat goes at noon. I have the speech on a card. I am not going to read the card.');
    await phone(g, TONY, 'Do not say one word until I am standing behind you.');
  }
  g.hud.card();
  const teel = extraAt(g, tp, toward(tp, stand), 'idle', TEEL_LOOK), enzo = pay ? null : actor(g, 'christopher', ep, toward(ep, tp));
  const late = !await against(g, s, pay ? '<b>Drive</b> to the <b>pier</b> before the boat casts off at noon. You have the envelope.' : '<b>Drive</b> to the <b>pier</b> before the boat casts off at noon. Enzo is waiting.', 90, { r: 8 });
  if (late) {
    await say(g, '', 'Noon. A boat engine coughed at the end of the pier. Then it coughed again, and stopped. The Merry Gull did not start on the first try, or the second.', 3.6);
    await reach(g, s, '<b>Drive</b> to the <b>pier</b>.', { how: 'car', r: 8 });
  }
  p.locked = true;
  place(g, stand, toward(stand, tp));
  frame(g, p.pos, tp, { dist: 4.8 });
  await talk(g, pay ? [
    [TEEL, 'Bellacosta. You came yourself. Most men send the money with a boy.', teel],
    [TONY, 'I am not paying because I owe you. I am paying so you stop nailing things to my friends.', p],
    [TEEL, 'Forty sacks is forty sacks, whatever the reason.', teel],
  ] : [
    [CHRIS, 'Captain Teel. My name is Enzo Ricci, and I am here to tell you that the Bellacostas do not... that we do not inherit people.', enzo],
    [TEEL, 'That is the speech?', teel],
    [CHRIS, 'There was more on the card.', enzo],
    [TONY, 'There was. Read him the part about the boat.', p],
  ]);
  const settle = await choose(g, 'Captain Teel', [
    pay ? 'Respect: forty sacks\' worth, and he never ties up at this pier again (recommended)' : 'Respect: the boat never ties up here again, and the debt goes with it (recommended)',
    'Show him Tuesday night\'s photographs',
  ]) === 0;
  (g.choices ??= {}).boat = settle ? 'settle' : 'photos';
  await talk(g, settle ? (pay ? [
    [TONY, 'Here. Forty sacks. Count it on your boat. And find yourself another pier.', p],
    [TEEL, 'There is a pier up the coast. Smaller. The fish are worse. ...All right, Bellacosta.', teel],
  ] : [
    [CHRIS, 'The boat goes, and it does not come back, and nobody owes anybody. That is the message.', enzo],
    [TEEL, 'From who?', teel],
    [CHRIS, 'From me. ...From us.', enzo],
    [TEEL, 'All right, Enzo Ricci. All right.', teel],
  ]) : [
    [TONY, 'Tuesday night. You, on the boards, carrying fish that clink. I was not the only one watching. The other man has a better camera.', p],
    [TEEL, '...The raincoat?', teel],
    [TONY, 'Forget the forty sacks, and go now, and go far, and maybe he never finds you.', p],
    [TEEL, 'Pip! Cast off! Pip!', teel],
  ]);
  if (enzo) await say(g, CHRIS, 'I did not read the card, Uncle Nico. I only looked at it twice.', 3);
  await cut(g, () => { dismiss(g, teel, ...(enzo ? [enzo] : [])); g.cam.fixed = null; });
  await say(g, '', 'The Merry Gull went out past the point with its nets up and its lights off, and did not look back. Boats never do. It is what Nico liked about them.', 3.6);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. Boat Beans ----------
// The arc closes where Full Price began, at Bean Scene, with the fed paying full price; at home Gina asks the
// family-against-business question about debts.

async function boatBeans(g) {
  const { cafe } = g.places, p = g.player, way = kerbWay(cafe.kerb, cafe.door), pay = g.choices?.teel !== 'enzo', settle = g.choices?.boat !== 'photos';
  const kerb = way(-14), stand = way(-0.8, -0.8), gp = way(0.8, -2.6), ep = way(2.4, -2.6), ap = way(10.6, -2.4), by = way(9.2, -1.2);
  const tables = [way(-7, -2), way(6, -2.2), way(9.5, -1.8)];
  const served = [
    'Two bus drivers, two coffees, both black. Enzo had got them right. Nico checked twice, and then once more, out of respect.',
    'A lady with a small dog. The dog had a saucer of milk. Enzo had drawn a heart on it, which the dog did not notice and the lady did.',
    'The last table. A raincoat over the back of the chair, and under it a man who looked as if he had spent the night on a boat.',
  ];

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Boat Beans', 'Friday morning, a week later');
  await say(g, '', 'A week later the fishing boat was a long way up the coast, and the town drank Fennimore\'s beans again. Gina was a waitress short, so Nico had an apron on.', 3.6);
  g.hud.card();
  const gina = actor(g, 'carmela', gp, toward(gp, stand)), enzo = actor(g, 'christopher', ep, toward(ep, stand)), agent = actor(g, 'agent', ap, toward(ap, tables[2]));
  await reach(g, kerb, '<b>Drive</b> to <b>Bean Scene</b>, the coffee bar. Gina needs a hand.', { r: 8 });
  p.locked = true;
  place(g, stand, toward(stand, gp), kerb);
  frame(g, p.pos, ep, { dist: 4.8 });
  await talk(g, [
    [CARMELA, 'Three tables on the terrace. Enzo made the coffees. Do not ask him what he put in them, just carry them.', gina],
    [CHRIS, 'Uncle Nico. Table three is the raincoat. He asked for you. He said "the tall one in the apron".', enzo],
    [TONY, 'We are a short family. Give me the tray.', p],
  ]);
  g.cam.fixed = null;
  p.locked = false;
  await rounds(g, tables, '<b>Walk</b> the coffees out to the tables on the terrace: the yellow markers.', async k => {
    p.locked = true;
    p.human.play?.('pickup', 'idle');
    await say(g, '', served[k], 3.6);
    p.locked = false;
  }, { r: 1.4 });
  p.locked = true;
  await cut(g, () => { place(g, by, toward(by, ap)); frame(g, p.pos, ap, { dist: 4.4 }); });
  await talk(g, [
    [AGENT, 'Mr. Bellacosta. I was up all night on a fishing boat up the coast. It smelled of fish, and of four hundred cartons of cigarettes.', agent],
    [TONY, 'I am sorry to hear about your night.', p],
    [AGENT, settle
      ? (pay ? 'There were forty sacks of beans in the hold too. Paid for. The captain had a receipt with your name on it, in lovely handwriting.' : 'The captain said a young man had made him a speech. He said it was the worst speech he ever heard, and that he left anyway.')
      : 'The captain was very nervous. He kept saying "the raincoat" in his sleep. I do not know who told him about me. I would like to send them a card.', agent],
    [TONY, 'The coffee is full price.', p],
    [AGENT, 'I always pay full price, Mr. Bellacosta. It is the one thing about me nobody writes down.', agent],
  ]);
  await cut(g, () => { dismiss(g, gina, enzo, agent); g.cam.fixed = null; });
  p.locked = false;
  // Home, late. The apron is folded on the kitchen chair.
  await roomScene(g, inRoom(kitchen(g), [-3.6, 2.8], [-4, -1.5], 1.6, 1.15), q => ({
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'Rosa says you served the raincoat this morning. With a saucer. She says you have never once given me a saucer.', cast.carmela],
      [TONY, 'He paid full price.', cast.tony],
      [CARMELA, pay ? 'And Bianca says you paid a fisherman for beans we never bought.' : 'And Bianca says Enzo made a speech on the pier, and a whole boat left.', cast.carmela],
      [TONY, pay ? 'I paid for quiet. This month it came in sacks.' : 'He made half a speech. The other half was me, standing behind him.', cast.tony],
      [CARMELA, 'Nico. Lonnie\'s debts. Fennimore\'s van. A fisherman\'s beans. What does this house owe, and to who?', cast.carmela],
      [TONY, 'This house owes nobody. Outside it, everybody owes everybody a little. The trick is being the one who knows the sums.', cast.tony],
      [CARMELA, 'Then do the sums on the dishes. They have been waiting since Tuesday.', cast.carmela],
    ]);
  }, { night: 1 });
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode thirty-one complete', 5000);
}

// ---------- The episodes ----------

const EPISODES = [
  { name: 'Episode One', title: 'Flamingo Season', missions: [theDucks, collections, familyBusiness, greenGrove, garbage, insurance, secondOpinion, theParty],
    titles: ['The Flamingos', 'Collections', 'Sunday Gravy', 'Seabreeze', 'Trash Talk', 'Fire Insurance', 'Second Opinion', 'Birthday Cake'] },
  { name: 'Episode Two', title: 'Hot Property', missions: [backRoom, hijack, sitDown, millersCar, kitchenFire, fortySixLong, closingTime],
    titles: ['The Back Room', 'Truck Job', 'The Sit-Down', "Mr. Pruitt's Car", 'Kitchen Fire', 'Hot Property', 'Last Call'] },
  { name: 'Episode Three', title: 'Five Stages', missions: [visitingHours, studyAid, patience, theMotel, denial, theBenefit, acceptance],
    titles: ['Visiting Hours', 'Study Buddy', 'Patience', 'The Motel', 'Not Me', 'The Benefit', 'Okay, Fine'] },
  { name: 'Episode Four', title: 'Low Tide', missions: [theDream, messageJob, theTail, schoolyard, figurehead, theBoss, meadowlands],
    titles: ['The Dream', 'Message Job', 'The Tail', 'Schoolyard', 'Figurehead', 'The Boss', 'Low Tide'] },
  { name: 'Episode Five', title: 'Campus Tour', missions: [collegeTrip, fredPeters, homeSick, theStakeout, theInterview, oneFace],
    titles: ['Campus Tour', 'The Travel Agent', 'Home Sick', 'The Stakeout', 'The Interview', 'A Familiar Face'] },
  { name: 'Episode Six', title: 'The Peace Plan', missions: [starterMotor, juniorsWeek, complaints, paxSoprana, anniversary, theBoard],
    titles: ['Starter Motor', "Sergio's Week", 'Complaints', 'The Peace Plan', 'Anniversary', 'The Board'] },
  { name: 'Episode Seven', title: 'The Old Neighbourhood', missions: [sacramentalWine, principalsOffice, nineteenSixtySeven, ridelandSunday, looseLips, sundaes],
    titles: ['Altar Wine', "The Principal's Office", '1967', 'Funland', 'Loose Lips', 'Sundaes'] },
  { name: 'Episode Eight', title: 'The Ballad of Enzo Ricci', missions: [theWedding, springCleaning, badDreams, theBakery, theRaid, inThePaper],
    titles: ['The Wedding', 'Spring Cleaning', 'Bad Dreams', 'The Bakery', 'The Raid', 'In the Paper'] },
  { name: 'Episode Nine', title: 'Away Game', missions: [theCoach, aGift, boca, whatMeadowSaid, hesitation, didntHurtNobody],
    titles: ['The Coach', 'A Gift', 'Away Game', 'What Lucia Said', 'Second Thoughts', "No Harm Done"] },
  { name: 'Episode Ten', title: 'The Waiting Room', missions: [parkedOutside, fiftyMinutes, theCard, cameraShy, lunch, fourOClock],
    titles: ['Parked Outside', 'Fifty Minutes', 'The Card', 'Camera Shy', 'Lunch', "Four O'Clock"] },
  { name: 'Episode Eleven', title: 'A Name in the Book', missions: [newSuit, overtime, closedForTheSeason, company, farEnd, nameInTheBook],
    titles: ['New Suit', 'Overtime', 'Closed for the Season', 'Company', 'The Far End', 'A Name in the Book'] },
  { name: 'Episode Twelve', title: 'The Nice Tie', missions: [secondHalf, firstNight, darkroom, thePicture, faceDown, overTheBridge],
    titles: ['Second Half', 'First Night', 'Darkroom', 'The Picture', 'Face Down', 'Over the Bridge'] },
  { name: 'Episode Thirteen', title: 'The Return Address', missions: [localPostmark, tuesdayVisitor, fourteenYears, roomTwo, underTheSeat, nightTruck],
    titles: ['Local Postmark', 'Tuesday Visitor', 'Fourteen Years', 'Room Two', 'Under the Seat', 'The Night Truck'] },
  { name: 'Episode Fourteen', title: 'Anytime', missions: [whoKnew, afterHours, anythingAtAll, lastOrders, partyLine, anytime],
    titles: ['Who Knew', 'After Hours', 'Anything at All', 'Last Orders', 'Party Line', 'Anytime'] },
  { name: 'Episode Fifteen', title: 'The Button', missions: [openBooks, somebodyElses, sponsor, nightShift, loadOut, theButton],
    titles: ['Open Books', "Somebody Else's Street", 'Sponsor', 'Night Shift', 'Load Out', 'The Button'] },
  { name: 'Episode Sixteen', title: 'The Brown Sedan', missions: [copies, thursdayNights, benefitOfDoubt, straightAnswer, onLoan, sundayBest],
    titles: ['Copies', 'Thursday Nights', 'Benefit of the Doubt', 'Straight Answer', 'On Loan', 'Sunday Best'] },
  { name: 'Episode Seventeen', title: 'A Nice One', missions: [envelopes, tableForOne, negatives, roomFour, theTable, aNiceOne],
    titles: ['Envelopes', 'Table for One', 'Negatives', 'Room Four', 'The Table', 'A Nice One'] },
  { name: 'Episode Eighteen', title: 'Question Marks', missions: [questionMarks, longLens, twoUncles, bait, lastRide, firstToKnow],
    titles: ['Question Marks', 'Long Lens', 'Two Uncles', 'Bait', 'Last Ride', 'First to Know'] },
  { name: 'Episode Nineteen', title: 'Four in the Morning', missions: [freshBread, sesame, breadAndButter, backOfTheVan, rollingPin, fourInTheMorning],
    titles: ['Fresh Bread', 'Sesame', 'Bread and Butter', 'The Back of the Van', 'Rolling Pin', 'Four in the Morning'] },
  { name: 'Episode Twenty', title: 'Sleepy Biscotti', missions: [lunchMoney, formGuide, likeFather, beforeTheBell, biscuitTin, sleepyBiscotti],
    titles: ['Lunch Money', 'The Form Guide', 'Like Father', 'Before the Bell', 'The Biscuit Tin', 'Sleepy Biscotti'] },
  { name: 'Episode 21', title: 'Each Way', missions: [paidEarly, askingAround, winOrPlace, roundThePond, twoNotebooks, eachWay],
    titles: ['Paid Early', 'Asking Around', 'Win or Place', 'Round the Pond', 'Two Notebooks', 'Each Way'] },
  { name: 'Episode 22', title: 'The Fern Man', missions: [fernSeason, lemonCake, thirdParty, secondCup, bigTalk, fernMan],
    titles: ['Fern Season', 'Lemon Cake', 'Third Party', 'The Second Cup', 'Big Talk', 'The Fern Man'] },
  { name: 'Episode 23', title: 'The Night Barman', missions: [twentyNapkin, gloveBox, smallPrint, wordWithWendell, lifebuoy, nightBarman],
    titles: ['Twenty a Napkin', 'The Glove Box', 'Small Print', 'A Word with Wendell', 'The Lifebuoy', 'The Night Barman'] },
  { name: 'Episode 24', title: 'The Weekly Column', missions: [lettersPage, fanMail, writersBlock, tallOne, wrongBox, weeklyColumn],
    titles: ['Letters Page', 'Fan Mail', "Writer's Block", 'The Tall One', 'Wrong Box', 'The Weekly Column'] },
  { name: 'Episode 25', title: 'Situations Vacant', missions: [helpWanted, trialRun, probation, greySedan, countsForHimself, situationsVacant],
    titles: ['Help Wanted', 'Trial Run', 'Probation', 'The Grey Sedan', 'Counts for Himself', 'Situations Vacant'] },
  { name: 'Episode 26', title: 'Walking Papers', missions: [pawned, enzosIdea, severance, underTheDoor, oneWay, walkingPapers],
    titles: ['Pawned', "Enzo's Idea", 'Severance', 'Under the Door', 'One Way', 'Walking Papers'] },
  { name: 'Episode 27', title: 'Clean Money', missions: [silentPartner, dunleavyBoys, herOwnMoney, littleBook, openingHours, cleanMoney],
    titles: ['Silent Partner', 'The Dunleavy Boys', 'Her Own Money', 'The Little Book', 'Opening Hours', 'Clean Money'] },
  { name: 'Episode 28', title: 'Money Back', missions: [refundDesk, coffeeRaincoat, twoOpinions, decoyBox, lastClaim, paidInFull],
    titles: ['The Refund Desk', 'Coffee with the Raincoat', 'Two Opinions', 'The Decoy Box', 'The Last Claim', 'Paid in Full'] },
  { name: 'Episode 29', title: 'Full Price', missions: [mondayCoffee, beanVan, apronStrings, fridayFloat, hotBeans, fullPrice],
    titles: ['Monday Coffee', 'The Bean Van', 'Apron Strings', 'Friday Float', 'Hot Beans', 'Full Price'] },
  { name: 'Episode 30', title: 'Stale Beans', missions: [saturdayRoast, coldCups, halfPrice, decaf, fridayRound, staleBeans],
    titles: ['Saturday Roast', 'Cold Cups', 'Half Price', 'Decaf', 'The Friday Round', 'Stale Beans'] },
  { name: 'Episode 31', title: 'Boat Beans', missions: [theBill, lowWater, fortySacks, skeetsRun, castOff, boatBeans],
    titles: ['The Bill', 'Low Water', 'Forty Sacks', "Skeet's Run", 'Cast Off', 'Boat Beans'] },
];

// ---------- Medals, and a bonus goal on every mission ----------
// One row per story mission, in order (the save's mission number, 0-82): gold and silver in seconds of free play (only
// while he is free to move: scenes and talk, which can be skipped, never cost a medal; bronze is any clear), then one
// bonus goal from that mission's own moment: a check from BONUS, and the words for it. The goal is never needed to clear.
// Times are 1.3x and 1.8x the studio bot's free play on its best clear; rows marked "est." had no clear measured yet.
const MEDALS = [
  [60, 85, 'noStar', 'No police at the birthday party'],
  [210, 295, 'noGun', 'Collect with fists, not bullets'],
  [70, 100, 'noStar', "No police at Gus's door"],
  [150, 205, 'carIntact', 'A smooth ride for your mother'],
  [150, 205, 'noCivilian', 'Nobody but Pieter gets hurt'],
  [280, 390, 'noStar', 'It has to look like an accident: no police'],
  [175, 245, 'noStar', "Keep Morty's clinic quiet: no police"],
  [120, 165, 'quickLeg', 'Save the sausage: at the grill in 0:30', { leg: 'Take over at the grill', secs: 30 }],
  [150, 210, 'noStar', "The week's money rides without police"], // est.
  [195, 270, 'carIntact', 'The truck is the prize: keep it in one piece'],
  [270, 370, 'cargo', 'Not one carton on the road'],
  [350, 485, 'cargo', "Not a dent in the teacher's car"],
  [95, 135, 'quickLeg', 'Beat the fire engines to her house', { leg: "your mother's house", secs: 80 }],
  [150, 210, 'cargo', 'Not one suit on the road'],
  [95, 135, 'noGun', 'A lesson with a telephone, not a gun'],
  [290, 405, 'noStar', 'Leo is watched: no police at the hospital'],
  [205, 285, 'noGun', 'A favour for Lucia: no shots fired'],
  [100, 135, 'noStar', 'Uncle Sergio wants no police in his park'],
  [230, 320, 'noGun', 'Avi wants him scared, not shot'],
  [440, 610, 'noDeath', 'Stay on your feet: no checkpoint returns'],
  [5, 10, 'noStar', "No police at Gina's benefit"],
  [240, 335, 'noStar', 'Look for Duffy quietly: no police'],
  [140, 190, 'noStar', 'Meeting a detective: arrive with no stars'],
  [95, 130, 'noGun', 'Nothing happens, Nico said: no shots'],
  [150, 210, 'noStar', 'Dr. Vos must never know: no police'], // est.
  [280, 385, 'carIntact', "Benny's school run: car in one piece"],
  [210, 295, 'noGun', 'Joey gets fists, not bullets'],
  [150, 210, 'noGun', 'Lenny pays, nobody gets shot'], // est.
  [35, 50, 'noStar', 'The feds are taking pictures: no stars'],
  [150, 210, 'carIntact', 'The college trip: car in one piece'], // est.
  [150, 210, 'noStar', 'Lucia is in the car: no police'], // est.
  [10, 10, 'noStar', 'A quiet night in: no police at the door'],
  [60, 85, 'noGun', 'Just a look at Stan: no shots'],
  [150, 210, 'quickLeg', "Lucia's interview: there in 1:15", { leg: 'Drive Lucia to her interview', secs: 75 }], // est.
  [240, 330, 'noStar', 'Lucia already wonders: no police'],
  [150, 210, 'cargo', "Not a scratch on Dr. Vos's car"], // est.
  [195, 270, 'noGun', 'Sergio wants it tidy: no shots'],
  [320, 440, 'noStar', 'Meeting New York: no police on your tail'],
  [90, 130, 'cargo', 'No bumps for Uncle Sergio'],
  [145, 200, 'carIntact', 'The anniversary gift gets home safe'],
  [215, 300, 'noStar', "The new boss's dinner: no police"],
  [150, 210, 'quickLeg', 'Two laps before the coach looks: 0:30', { leg: 'Two laps', secs: 30 }], // est.
  [180, 250, 'noStar', 'Benny has had enough trouble: no police'],
  [150, 210, 'noDeath', 'Home without a scratch: no checkpoint returns'],
  [20, 25, 'noStar', 'Slip past the policemen: no stars'],
  [160, 225, 'carIntact', "Benny's Sunday visit: car in one piece"],
  [330, 455, 'quickLeg', 'Home in 1:15, before the ice cream melts', { leg: 'before it melts', secs: 75 }],
  [400, 555, 'noStar', 'No police at the house before it is clean'],
  [150, 210, 'noStar', 'Burn nothing in front of the police'], // est.
  [150, 210, 'cargo', 'The trunk stays shut'], // est.
  [60, 85, 'noCivilian', 'One shot, in the floor: nobody else hurt'],
  [15, 20, 'noCivilian', 'A warrant, not a war: no bystanders hurt'],
  [295, 410, 'noStar', 'His name in the paper, not on a police report'],
  [105, 145, 'noStar', "Lucia's semi-final: no police"],
  [115, 160, 'cargo', 'The screen arrives without a tink'],
  [85, 120, 'noStar', 'Uncle Sergio wants it kept quiet: no police'],
  [215, 300, 'noDeath', 'Frankie walks away clean: no checkpoint returns'],
  [130, 180, 'noGun', 'He hesitates: no shots fired'],
  [210, 290, 'cargo', 'Not one hedge'],
  [120, 165, 'noStar', 'Joey must not notice a thing: no police'], // est.
  [60, 85, 'noStar', 'Her street stays quiet: no police'], // est.
  [150, 210, 'noGun', 'A card, not a bullet: no shots fired'], // est.
  [120, 165, 'noGun', 'The film, not the man: no shots fired'], // est.
  [150, 210, 'carIntact', 'Lose the tail, keep the paint: car in one piece'], // est.
  [150, 210, 'quickLeg', 'At her door in 1:30', { leg: 'She starts at four', secs: 90 }], // est.
  [150, 210, 'noStar', 'A family matter: no police'], // est.
  [60, 85, 'noStar', 'Her street stays quiet: no police'], // est.
  [150, 210, 'noGun', 'Funland stays closed: no shots fired'], // est.
  [150, 210, 'quickLeg', "At Enzo's door in 1:30", { leg: 'He waved at her', secs: 90 }], // est.
  [150, 210, 'noGun', 'Aldo is listening: no shots fired'], // est.
  [150, 210, 'cargo', 'Not one rose off the cake'], // est.
  [150, 210, 'noStar', 'A quiet tail: no police'], // est.
  [120, 165, 'noGun', 'He is family: no shots fired'], // est.
  [120, 165, 'noStar', "Nobody looks at the pawnbroker's: no police"], // est.
  [150, 210, 'noStar', 'Thursday stays quiet: no police'], // est.
  [150, 210, 'noGun', 'A sit-down, not a shoot-out: no shots fired'], // est.
  [150, 210, 'quickLeg', 'At the bridge in 1:30', { leg: 'before midnight', secs: 90 }], // est.
  [150, 210, 'noStar', 'Ask around quietly: no police'], // est.
  [150, 210, 'noStar', 'A fed is watching: no police'], // est.
  [150, 210, 'noStar', 'Thursday stays quiet: no police'], // est.
  [120, 165, 'noGun', 'Words, not bullets: no shots fired'], // est.
  [150, 210, 'noGun', 'Enzo must never know: no shots fired'], // est.
  [150, 210, 'quickLeg', 'At the trucks in 1:30', { leg: 'before the night truck', secs: 90 }], // est.
  [150, 210, 'noStar', 'Ask who knew, quietly: no police'], // est.
  [150, 210, 'noStar', 'Petey must not notice: no police'], // est.
  [150, 210, 'noStar', 'Thursday stays quiet: no police'], // est.
  [150, 210, 'noGun', 'Petey is innocent: no shots fired'], // est.
  [150, 210, 'cargo', 'Not one cannoli on the road'], // est.
  [150, 210, 'quickLeg', 'At Bean Scene in 1:15', { leg: 'before she says', secs: 75 }], // est.
  [150, 210, 'noStar', 'Ask round quietly: no police'], // est.
  [150, 210, 'noGun', "Marco's friends get fists, not bullets"], // est.
  [150, 210, 'noStar', 'Thursday stays quiet: no police'], // est.
  [150, 210, 'noStar', 'A quiet night shift: no police'], // est.
  [150, 210, 'cargo', 'Not one case of oil on the road'], // est.
  [150, 210, 'quickLeg', 'At the Pelican in 1:30', { leg: 'before Aldo', secs: 90 }], // est.
  [150, 210, 'noGun', 'Rudy gets fists, not bullets'], // est.
  [120, 165, 'noStar', 'A quiet night on the pier: no police'], // est.
  [150, 210, 'noStar', 'Saturday stays quiet: no police'], // est.
  [150, 210, 'noStar', 'A family matter: no police'], // est.
  [150, 210, 'quickLeg', 'At Haskell Trucking in 1:30', { leg: 'before noon', secs: 90 }], // est.
  [150, 210, 'noStar', 'Sunday best: no police'], // est.
  [150, 210, 'noGun', 'Wes gets fists, not bullets'], // est.
  [150, 210, 'noStar', 'A quiet tail: no police'], // est.
  [150, 210, 'noStar', 'Thursday stays quiet: no police'], // est.
  [150, 210, 'noGun', 'In and out of room four: no shots fired'], // est.
  [150, 210, 'noStar', 'A sit-down, not a shoot-out: no police'], // est.
  [150, 210, 'quickLeg', 'At the park in 1:30', { leg: 'before the light goes', secs: 90 }], // est.
  [150, 210, 'noStar', 'Ask round quietly: no police'], // est.
  [150, 210, 'noStar', 'A quiet stake-out: no police'], // est.
  [150, 210, 'noStar', 'Friday stays quiet: no police'], // est.
  [150, 210, 'noGun', 'Nobody hears a thing: no shots fired'], // est.
  [150, 210, 'noGun', 'In one piece, Aldo said: no shots fired'], // est.
  [150, 210, 'noStar', 'A family matter: no police'], // est.
  [150, 210, 'noStar', 'A quiet stake-out at four: no police'], // est.
  [150, 210, 'noGun', 'Bread, not bullets: no shots fired'], // est.
  [150, 210, 'noStar', 'Thursday stays quiet: no police'], // est.
  [150, 210, 'noGun', 'In and out of the van: no shots fired'], // est.
  [150, 210, 'noGun', 'Dario gets fists, not bullets'], // est.
  [150, 210, 'noStar', 'A family matter: no police'], // est.
  [150, 210, 'noStar', 'A quiet tail from the school gate: no police'], // est.
  [150, 210, 'noStar', 'Benny must not notice: no police'], // est.
  [150, 210, 'noStar', 'Wednesday stays quiet: no police'], // est.
  [150, 210, 'quickLeg', 'At the gate before the bell: 1:30', { leg: 'before the bell', secs: 90 }], // est.
  [150, 210, 'noGun', 'In and out of the wagon: no shots fired'], // est.
  [150, 210, 'noStar', 'A family matter: no police'], // est.
  [150, 210, 'noStar', "A quiet tail from Mancuso's: no police"], // est.
  [150, 210, 'noStar', 'Ask round quietly: no police'], // est.
  [150, 210, 'noStar', 'Wednesday stays quiet: no police'], // est.
  [150, 210, 'noStar', 'The ducks see nothing: no police'], // est.
  [150, 210, 'noGun', 'Two notebooks, no shots fired'], // est.
  [150, 210, 'noStar', 'A family matter: no police'], // est.
  [150, 210, 'cargo', 'Not one frond on the road'], // est.
  [150, 210, 'noStar', 'A church bake sale: no police'], // est.
  [150, 210, 'noStar', 'A family matter: no police'], // est.
  [150, 210, 'noStar', 'Her day stays quiet: no police'], // est.
  [150, 210, 'noGun', 'Enzo is family: no shots fired'], // est.
  [150, 210, 'noStar', 'A family matter: no police'], // est.
  [150, 210, 'noStar', 'A quiet tail to the diner: no police'], // est.
  [150, 210, 'noStar', 'The glove box stays quiet: no police'], // est.
  [150, 210, 'noStar', 'A family matter: no police'], // est.
  [150, 210, 'noGun', 'Wendell pours drinks: no shots fired'], // est.
  [150, 210, 'quickLeg', 'At the pier in 1:15', { leg: 'before ten', secs: 75 }], // est.
  [150, 210, 'noStar', 'A family matter: no police'], // est.
  [150, 210, 'quickLeg', 'At the pier in 1:00', { leg: "patrol car's round", secs: 60 }], // est.
  [150, 210, 'noStar', 'A quiet tail to the bar: no police'], // est.
  [150, 210, 'noStar', 'A family matter: no police'], // est.
  [150, 210, 'cargo', 'Not a scratch on the tall one'], // est.
  [150, 210, 'noGun', 'Hobie gets bumped, not shot'], // est.
  [150, 210, 'noStar', 'A family matter: no police'], // est.
  [150, 210, 'noGun', "Lyle's men get fists, not bullets"], // est.
  [150, 210, 'noStar', 'A quiet trial run: no police'], // est.
  [150, 210, 'noStar', 'A family matter: no police'], // est.
  [150, 210, 'noStar', 'A quiet stake-out at the lodge: no police'], // est.
  [150, 210, 'quickLeg', 'Clear of the diner in 0:40', { leg: 'back to your car before Lyle', secs: 40 }], // est.
  [150, 210, 'noStar', 'A family matter: no police'], // est.
  [150, 210, 'noStar', "A quiet tail to the pawnbroker's: no police"], // est.
  [150, 210, 'noGun', 'Lyle gets chased, not shot'], // est.
  [150, 210, 'noStar', 'A family matter: no police'], // est.
  [150, 210, 'quickLeg', 'Clear of the lodge in 0:30', { leg: 'back to your car before Pembrook', secs: 30 }], // est.
  [150, 210, 'noStar', 'A quiet ride with Lyle: no police'], // est.
  [150, 210, 'noStar', 'A family matter: no police'], // est.
  [150, 210, 'noStar', "Her first morning: a quiet tail, no police"], // est.
  [150, 210, 'noStar', 'A quiet stake-out at the bar: no police'], // est.
  [150, 210, 'noStar', 'A family matter: no police'], // est.
  [150, 210, 'quickLeg', 'Clear of the body shop in 0:30', { leg: 'back to your car before Ozzie', secs: 30 }], // est.
  [150, 210, 'noGun', 'Her shop, her window: no shots fired'], // est.
  [150, 210, 'noStar', 'Clean money, no police'], // est.
  [150, 210, 'noStar', 'The refund desk stays quiet: no police'], // est.
  [150, 210, 'noStar', 'A quiet tail to the diner: no police'], // est.
  [150, 210, 'noStar', 'A family matter: no police'], // est.
  [150, 210, 'cargo', 'Not one cannoli off the decoy box'], // est.
  [150, 210, 'noGun', 'Pike gets chased, not shot'], // est.
  [150, 210, 'noStar', 'Paid in full: no police'], // est.
  [150, 210, 'noStar', 'Full price, no police'], // est.
  [150, 210, 'noStar', 'A quiet tail to the diner: no police'], // est.
  [150, 210, 'noStar', 'A family matter: no police'], // est.
  [150, 210, 'quickLeg', 'Clear of the diner in 0:45', { leg: 'before anybody counts the sacks', secs: 45 }], // est.
  [150, 210, 'noGun', 'Lonnie gets fists, not bullets'], // est.
  [150, 210, 'cargo', 'Not one bean on the floor'], // est.
  [150, 210, 'noStar', 'A quiet Saturday at the shed: no police'], // est.
  [150, 210, 'noStar', 'Asking nicely: no police'], // est.
  [150, 210, 'noStar', 'A quiet tail to the pier: no police'], // est.
  [150, 210, 'noStar', 'A family matter: no police'], // est.
  [150, 210, 'cargo', 'Not one sack spilt in the van'], // est.
  [150, 210, 'noGun', 'Lonnie gets a way out, not a bullet'], // est.
  [150, 210, 'noGun', 'Pip gets caught, not shot'], // est.
  [150, 210, 'noStar', 'A quiet night at the pier: no police'], // est.
  [150, 210, 'noStar', 'A family matter: no police'], // est.
  [150, 210, 'cargo', 'Not one sack out of the back doors'], // est.
  [150, 210, 'quickLeg', 'At the pier in 1:15', { leg: 'before the boat casts off', secs: 75 }], // est.
  [150, 210, 'noStar', 'Full price for the raincoat: no police'], // est.
];
// The checks a bonus goal can make, all on what the game already keeps: stars (g.wanted), checkpoint returns (g.revived,
// main.js), shots (g.shots, combat.js), passers-by he killed (Ped.killed, entities.js), cargo meters that failed (g.spills,
// careful), and the car he is driving. `leg` is a piece of the objective's text: the part of the mission it means.
const BONUS = {
  noStar: (g, s) => { const w = Math.floor(g.wanted || 0); s.stars = Math.min(s.stars ?? w, w); return w <= s.stars; },
  noDeath: (g, s) => (g.revived || 0) === s.revived,
  noGun: (g, s) => (g.shots || 0) === s.shots,
  noCivilian: (g, s) => Ped.killed === s.peds,
  cargo: (g, s) => (g.spills || 0) === s.spills,
  quickLeg: (g, s, o, free, dt) => { if (free && s.on) s.leg = (s.leg || 0) + dt; return (s.leg || 0) <= o.secs; },
  onFoot: (g, s) => !(s.on && g.player.car),
  // The car he drove last, losing no more than 30 of its 100 while he was at the wheel.
  carIntact: (g, s, o, free) => {
    const car = g.player.car;
    if (!free || !car) return s.ok ?? true;
    const hp = car.hp ?? 100;
    if (car !== s.car) { s.car = car; s.lost ??= new Map(); if (!s.lost.has(car)) s.lost.set(car, 0); }
    else if (hp < s.hp) s.lost.set(car, s.lost.get(car) + s.hp - hp);
    s.hp = hp;
    return (s.ok = s.lost.get(car) <= 30);
  },
};
// Arm mission n's bonus goal and its free-play clock (g.bonus). It is armed again if the mission is played again from the start.
function bonus(g, n) {
  const row = MEDALS[n];
  if (!row) return;
  const [, , key, text, o = {}] = row, p = g.player, obj = document.getElementById('objective');
  const b = g.bonus = { n, key, text, ok: true, free: 0 }, s = { revived: g.revived || 0, shots: g.shots || 0, peds: Ped.killed, spills: g.spills || 0 };
  const fails = key === 'carIntact' ? null : true; // every check but the car's is lost for good once missed
  g.updaters.push(dt => {
    if (g.bonus !== b || b.done) return false;
    const free = g.missionActive && !p.locked && !g.cam.fixed && !g.paused;
    if (free) b.free += dt;
    if (free && !b.told && b.free > 2) { b.told = true; g.hud.intro?.('Bonus goal', text); }
    s.on = !!o.leg && !!obj?.textContent.includes(o.leg);
    const ok = BONUS[key](g, s, o, free, dt);
    b.ok = fails ? b.ok && ok : ok;
    return true;
  });
}
const RANK = { bronze: 1, silver: 2, gold: 3 }, ICON = { gold: '🥇', silver: '🥈', bronze: '🥉' };
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
// The mission is cleared: its medal and bonus are kept if they beat the best so far, and said in one line for the Job done card.
function award(g) {
  const b = g.bonus, row = b && MEDALS[b.n];
  if (!row || b.done) return '';
  b.done = true;
  const m = b.free <= row[0] ? 'gold' : b.free <= row[1] ? 'silver' : 'bronze', was = (g.medals ??= {})[b.n] || {};
  g.medals[b.n] = { m: RANK[m] > (RANK[was.m] || 0) ? m : was.m, b: !!(was.b || b.ok) };
  return `${ICON[m]} ${m[0].toUpperCase() + m.slice(1)} ${clock(b.free)}  ·  Bonus: ${b.text} ${b.ok ? '✓' : '✗'}`;
}
export const medalIcon = m => ICON[m] || '';

// ---------- Things to do ----------
// The pieces missions are built from, beside driving somewhere and talking: a round of calls, a car to run down,
// a tail to shake, the police to lose, a conversation that happens while he drives.

// Several places to call at, in any order: a marker at each and a count in the objective. `each(k)` runs at stop k.
// The spray bay: the car is driven in one colour and backed out another, seen from across the forecourt. `bay` is the mouth
// of the bay and `into` the heading that points into it. The player stays at the wheel throughout.
export async function respray(g, car, bay, into, hex, line) {
  const p = g.player, fx = Math.sin(into), fz = Math.cos(into), y = groundAt(bay.x, bay.z);
  const out = { x: bay.x - fx * 10, z: bay.z - fz * 10 }, inn = { x: bay.x + fx * 4.6, z: bay.z + fz * 4.6 };
  p.locked = true; car.speed = 0; car.nav = null;
  const roll = (a, b, secs) => new Promise((resolve, reject) => {
    const t0 = g.time;
    g.updaters.push(() => { const k = Math.min(1, (g.time - t0) / secs), e = k * k * (3 - 2 * k); car.pos.set(a.x + (b.x - a.x) * e, 0, a.z + (b.z - a.z) * e); car.heading = into; car.speed = 0; car.sync?.(); return k < 1; });
    g.wait(secs).then(resolve, reject);
  });
  await cut(g, () => {
    car.pos.set(out.x, 0, out.z); car.heading = into; car.sync?.();
    g.cam.fixed = { pos: new THREE.Vector3(bay.x - fx * 13 + fz * 7.5, y + 2.6, bay.z - fz * 13 - fx * 7.5), look: new THREE.Vector3(bay.x - fx * 2, y + 1.2, bay.z - fz * 2) };
  }, 0.4);
  await roll(out, inn, 3);
  // Inside: the gun hisses, colour drifts out of the mouth of the bay, the light in there stutters.
  const tint = new THREE.Color(hex), mist = Array.from({ length: 9 }, (_, k) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.4, 7, 5), new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.3, depthWrite: false })); m.userData.k = k / 9; g.track(m); return m; });
  const lamp = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 3), new THREE.MeshBasicMaterial({ color: 0xfff6d8, transparent: true, opacity: 0.5 })); lamp.position.set(bay.x - fx * 0.12, y + 1.7, bay.z - fz * 0.12); lamp.rotation.y = into + Math.PI; g.track(lamp);
  const t1 = g.time; let on = true;
  g.updaters.push(() => {
    if (!on) return false;
    lamp.material.opacity = 0.25 + 0.3 * (Math.sin(g.time * 31) > 0 ? 1 : 0.4);
    for (const m of mist) { const k = ((g.time - t1) * 0.45 + m.userData.k) % 1; m.position.set(bay.x - fx * (0.4 + k * 3.4) + fz * Math.sin(m.userData.k * 40) * 1.4, y + 0.5 + k * 2 + m.userData.k, bay.z - fz * (0.4 + k * 3.4) - fx * Math.sin(m.userData.k * 40) * 1.4); m.scale.setScalar(0.6 + k * 1.8); m.material.opacity = 0.34 * (1 - k); }
    return true;
  });
  if (line) say(g, '', line, 3.4).catch(() => {});
  for (let k = 0; k < 3; k++) { g.sfx?.spray?.(); await g.wait(1.1); }
  car.repaint(hex);
  await g.wait(0.5);
  on = false; for (const m of mist) g.untrack(m); g.untrack(lamp);
  await roll(inn, out, 3.4);
  g.sfx?.horn?.();
  await g.wait(0.6);
  await cut(g, () => { g.cam.fixed = null; g.cam.yaw = into + Math.PI; }, 0.4);
  p.locked = false;
}
// Something small changes hands: the giver reaches out, it crosses the gap, the player pockets it. Without a giver it
// is picked up from where it lies (`from`).
export async function handover(g, giver, { hex = 0xe9e2cf, from, sound = true } = {}) {
  const p = g.player, was = p.locked, a = from || giver.group.position, y0 = from?.y ?? (giver ? giver.group.position.y : groundAt(a.x, a.z)) + (giver ? 1.12 : 0.1), y1 = groundAt(p.pos.x, p.pos.z) + 1.1;
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  if (giver) { giver.group.rotation.y = toward(a, p.pos); giver.play?.('interact', 'idle'); }
  p.heading = toward(p.pos, a);
  const env = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.025), new THREE.MeshLambertMaterial({ color: hex }));
  env.position.set(a.x, y0, a.z); env.rotation.y = p.heading;
  g.track(env);
  await g.wait(0.4);
  p.human.play(giver ? 'interact' : 'pickup', 'idle');
  const t0 = g.time, ux = p.pos.x - a.x, uz = p.pos.z - a.z;
  g.updaters.push(() => { const k = Math.min(1, (g.time - t0) / 0.6), e = k * k * (3 - 2 * k); env.position.set(a.x + ux * (0.2 + e * 0.7), y0 + (y1 - y0) * e + Math.sin(k * Math.PI) * 0.14, a.z + uz * (0.2 + e * 0.7)); env.scale.setScalar(1 - e * 0.5); return k < 1; });
  await g.wait(0.75);
  g.untrack(env);
  if (sound) g.sfx?.cash();
  p.locked = was;
}
export async function rounds(g, stops, text, each, { r = 5 } = {}) {
  const p = g.player, left = stops.map((s, k) => ({ x: s.x, z: s.z, k, m: g.addMarker(s.x, s.z, r) }));
  while (left.length) {
    g.hud.objective(`${text} &nbsp; <b>${stops.length - left.length} of ${stops.length}</b>`);
    await g.until(() => left.some(s => near(p.pos, s, r + 0.8) && (!p.car || Math.abs(p.car.speed) < 6)));
    const s = left.find(st => near(p.pos, st, r + 0.8));
    g.removeMarker(s.m); left.splice(left.indexOf(s), 1);
    g.hud.objective();
    g.setCheckpoint?.();
    await each?.(s.k, s);
  }
}
// A car that runs. Ram it, or shoot it, until it has had enough and stops. It is red on the radar.
export async function runDown(g, car, text, { speed = 16 } = {}) {
  const p = g.player, corners = [[1, 1], [NX - 1, 1], [NX - 1, NZ - 1], [1, NZ - 1]].map(([i, j]) => ({ x: nodeX(i), z: nodeZ(j) }));
  const far = () => corners.slice().sort((a, b) => Math.hypot(b.x - car.pos.x, b.z - car.pos.z) - Math.hypot(a.x - car.pos.x, a.z - car.pos.z))[Math.floor(Math.random() * 2)];
  car.hp = 100; car.mission = false; car.driverless = true; // it can be hurt all the way
  let goal = far();
  dispatch(g, car, car.pos, goal, speed);
  const blip = { x: car.pos.x, z: car.pos.z, color: '#ff3b4a' };
  g.blips.push(blip);
  g.setCheckpoint?.();
  await g.until(() => {
    blip.x = car.pos.x; blip.z = car.pos.z;
    if (car.nav) car.nav.cruise = speed * (car.hp < 60 ? 0.8 : 1);
    if (!car.nav || near(car.pos, goal, 30)) { goal = far(); dispatch(g, car, car.pos, goal, speed); }
    const hp = Math.max(0, car.hp - 35), pips = Math.ceil(hp / 13);
    g.hud.objective(`${text} &nbsp; <b>${'▮'.repeat(pips)}${'▯'.repeat(5 - pips)}</b>`);
    return car.hp <= 35 || car.wreck;
  });
  g.blips.splice(g.blips.indexOf(blip), 1);
  g.hud.objective();
  car.nav = null; car.speed = 0; car.mission = true; car.hp = Math.max(car.hp, 20); car.wreck = false; car.dieAt = 0;
}
// Somebody is following. He is red on the radar. He is lost by sight, not by distance: while he can see the car he
// keeps a few lengths back and matches its speed; when a building comes between them he drives to where he last saw
// it, and if he has not picked it up again in six seconds he gives up.
export async function shake(g, text, { color = 0x23232b, kind = 'sedan' } = {}) {
  const p = g.player, NEED = 6;
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  const mine = p.car, unit = propCar(g, { x: mine.pos.x - Math.sin(mine.heading) * 34, z: mine.pos.z - Math.cos(mine.heading) * 34 }, mine.heading, color, kind);
  const seen = { x: p.pos.x, z: p.pos.z };               // where he last had eyes on him: that is where he is going
  dispatch(g, unit, unit.pos, seen, 13);
  const blip = { x: unit.pos.x, z: unit.pos.z, color: '#ff3b4a' };
  g.blips.push(blip);
  let lost = 0, last = g.time, look = 0, sight = true;
  await g.until(() => {
    blip.x = unit.pos.x; blip.z = unit.pos.z;
    const d = Math.hypot(unit.pos.x - p.pos.x, unit.pos.z - p.pos.z), dt = Math.min(0.1, g.time - last), mine = Math.abs(p.car?.speed || 0);
    last = g.time;
    if (g.time > look) { look = g.time + 0.25; sight = d < 120 && (d < 14 || g.sees(unit.pos, p.pos)); } // a look four times a second
    if (sight) { seen.x = p.pos.x; seen.z = p.pos.z; }
    if (!unit.nav) dispatch(g, unit, unit.pos, seen, 13);
    unit.nav.goal = seen;
    unit.nav.cruise = sight ? (d < 16 ? Math.min(6, mine) : d < 45 ? clamp(mine + 1.5, 8, 19) : 20) : 14;   // a tail hangs back; he does not ram
    lost = clamp(lost + (sight ? -dt * 1.6 : dt), 0, NEED);
    const pips = Math.round(lost / NEED * 8);
    g.hud.objective(`${text} &nbsp; <span style="color:${sight ? '#ff3b4a' : '#3fd16b'}">${sight ? 'HE CAN SEE YOU: put a corner between you' : 'OUT OF HIS SIGHT: keep going'}</span> &nbsp; <b>${'▮'.repeat(pips)}${'▯'.repeat(8 - pips)}</b>`);
    return lost >= NEED;
  });
  g.blips.splice(g.blips.indexOf(blip), 1);
  g.removeCar(unit);
  g.hud.objective();
}
// The police want him: nothing else happens until he has lost them.
export async function loseHeat(g, stars, text) {
  g.noHeat = false;
  g.heat(stars);
  g.hud.objective(text);
  await g.until(() => g.wanted < 1);
  g.hud.objective();
}
// Talk in the car: lines that come up one after another while he drives, without stopping him. Call what it returns to end it.
export function banter(g, lines) {
  let on = true;
  (async () => {
    await g.wait(2.5);
    for (const [who, text] of lines) {
      if (!on || !g.player.car) break;
      introduce(g, who);
      g.hud.subtitle(who, text);
      await g.wait(Math.max(2.8, text.length * 0.07));
      if (on) g.hud.subtitle();
      await g.wait(1.4);
    }
  })().catch(() => {});
  return () => { if (on) { on = false; g.hud.subtitle(); } };
}

// A man in a tarpaulin: something long, tied in two places, that takes two to carry. Nothing of him shows.
export function bundle(g, at) {
  const grp = new THREE.Group(), tarp = new THREE.MeshLambertMaterial({ color: 0x3f4a44 }), rope = new THREE.MeshLambertMaterial({ color: 0xc9b79c });
  const roll = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 1.25, 5, 10), tarp);
  roll.rotation.z = Math.PI / 2;
  grp.add(roll);
  for (const x of [-0.42, 0.38]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.018, 5, 14), rope); r.rotation.y = Math.PI / 2; r.position.x = x; grp.add(r); }
  grp.position.set(at.x, groundAt(at.x, at.z) + 0.27, at.z);
  g.track(grp);
  return grp;
}
// Two people carry it: it hangs between the player and whoever has the other end, until what this returns is called.
export function carry(g, load, other) {
  let on = true;
  g.updaters.push(() => {
    if (!on) return false;
    const a = g.player.pos, b = other.group.position;
    load.visible = !g.player.car;
    load.position.set((a.x + b.x) / 2, groundAt((a.x + b.x) / 2, (a.z + b.z) / 2) + 0.85 + Math.sin(g.time * 9) * 0.015, (a.z + b.z) / 2);
    load.rotation.y = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2;
    return true;
  });
  return () => { on = false; };
}
// The lid of a car's trunk, for a scene played at the back of it. A car is one piece, so this is a second lid laid over
// the first, hinged under the rear window, and the dark of the well beneath it. `well` is where something put in lies.
export function trunkLid(g, car) {
  const k = car.k, hl = k.L / 2, [dz, dy] = k.deck, len = dz + hl - 0.07, shutAt = Math.atan2(k.tail - dy, len), openAt = 1.2;
  const paint = new THREE.MeshPhongMaterial({ color: car.color, shininess: 90, specular: 0x777777 }), dark = new THREE.MeshBasicMaterial({ color: 0x08080a });
  const hinge = new THREE.Group(), lid = new THREE.Mesh(new THREE.BoxGeometry(k.W - 0.16, 0.03, len).translate(0, 0.016, -len / 2), paint);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(k.W - 0.16, 0.11, 0.03).translate(0, -0.04, -len + 0.015), paint), under = new THREE.Mesh(new THREE.BoxGeometry(k.W - 0.26, 0.012, len - 0.08).translate(0, -0.004, -len / 2), new THREE.MeshLambertMaterial({ color: 0x2a2a30 }));
  hinge.add(lid, lip, under); hinge.position.set(0, dy + 0.012, dz); hinge.rotation.x = shutAt;
  const well = new THREE.Mesh(new THREE.BoxGeometry(k.W - 0.3, 0.02, len - 0.1), dark); well.position.set(0, Math.max(dy, k.tail) + 0.004, dz - len / 2); well.visible = false;
  // The courtesy lamp under the lid: it is what the two of them are seen by.
  const lamp = new THREE.PointLight(0xffe2b0, 0, 5.5), bulb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.06).translate(0, -0.014, -len * 0.45), new THREE.MeshBasicMaterial({ color: 0xfff2c0 }));
  lamp.position.set(0, dy + 0.55, dz - len - 0.25); hinge.add(bulb);
  car.mesh.add(hinge, well, lamp);
  const f = { x: Math.sin(car.heading), z: Math.cos(car.heading) }, mid = dz - len / 2;
  let run = 0;
  const swing = (to, secs) => new Promise(done => {
    const from = hinge.rotation.x, t0 = g.time, me = ++run;
    if (to > shutAt + 0.05) { well.visible = true; lamp.intensity = 16; }
    g.updaters.push(() => {
      if (me !== run) { done(); return false; }
      const u = Math.min(1, (g.time - t0) / secs), e = u * u * (3 - 2 * u);
      hinge.rotation.x = from + (to - from) * e;
      if (u < 1) return true;
      if (to <= shutAt + 0.05) { well.visible = false; lamp.intensity = 0; }
      done(); return false;
    });
  });
  return {
    swing, open: () => { g.sfx?.trunk(false); return swing(openAt, 0.5); }, shut: async (secs = 0.28) => { await swing(shutAt, secs); g.sfx?.trunk(true); },
    well: { x: car.pos.x + f.x * mid, y: groundAt(car.pos.x, car.pos.z) + dy - 0.19, z: car.pos.z + f.z * mid },
    // Where two people stand to load it, one at each end of what they carry, and where it is set down between them.
    stand: side => ({ x: car.pos.x - f.x * (hl + 0.62) + f.z * side * 1.02, z: car.pos.z - f.z * (hl + 0.62) - f.x * side * 1.02 }),
    ground: { x: car.pos.x - f.x * (hl + 0.72), z: car.pos.z - f.z * (hl + 0.72) },
    cam: (back = 3.5, side = 1.5, height = 2.25) => ({ pos: new THREE.Vector3(car.pos.x - f.x * (hl + back) - f.z * side, groundAt(car.pos.x, car.pos.z) + height, car.pos.z - f.z * (hl + back) + f.x * side), look: new THREE.Vector3(car.pos.x + f.x * (mid + 0.3), groundAt(car.pos.x, car.pos.z) + dy, car.pos.z + f.z * (mid + 0.3)) }),
    remove: () => { run++; car.mesh.remove(hinge, well, lamp); },
    // Which side of the car something is on: 1 for the side stand(1) is, -1 for the other.
    sideOf: at => (Math.sign(f.z * (at.x - car.pos.x) - f.x * (at.z - car.pos.z)) || 1),
  };
}
// Move something along a line over a time, with a rise in the middle of it. `ease` 1 starts slowly, as a heave does.
const heave = (g, thing, to, secs, rise = 0, ease = 0) => new Promise(done => {
  const from = thing.position.clone(), t0 = g.time;
  g.updaters.push(() => {
    const u = Math.min(1, (g.time - t0) / secs), e = ease ? u * u : u * u * (3 - 2 * u);
    thing.position.set(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e + Math.sin(u * Math.PI) * rise, from.z + (to.z - from.z) * e);
    if (u < 1) return true;
    done(); return false;
  });
});
// Two men put what they are carrying into the trunk of a car: set down, the lid up, a lift, a swing on three, and the lid
// down on the second try. The player is one of them; `other` has the far end. `lines` are what gets said, in order.
export async function stow(g, car, load, other, lines = [], backdrop = null) {
  const p = g.player, lid = trunkLid(g, car), a = lid.stand(-1), b = lid.stand(1), gy = groundAt(lid.ground.x, lid.ground.z), h = car.heading, f = { x: Math.sin(h), z: Math.cos(h) };
  const speak = n => lines[n] && say(g, lines[n][0], lines[n][1], lines[n][2] || 2.4);
  p.locked = true;
  await cut(g, () => {
    p.pos.set(a.x, 0, a.z); p.heading = toward(a, lid.well);
    other.group.position.set(b.x, groundAt(b.x, b.z), b.z); other.group.rotation.y = toward(b, lid.well); other.set('idle');
    load.visible = true; load.position.set(lid.ground.x, gy + 0.27, lid.ground.z); load.rotation.set(0, h, 0);
    g.cam.fixed = lid.cam(3.4, 1.5 * (backdrop ? lid.sideOf(backdrop) : 1), 2.25);   // from the side away from the backdrop, so that it is behind them
  }, 0.35);
  speak(0);
  await g.wait(0.7);
  p.heading = h; p.human.play('interact', 'idle');                       // he pops the lid
  await g.wait(0.35);
  await lid.open();
  await g.wait(0.3);
  p.heading = toward(a, lid.ground); other.group.rotation.y = toward(b, lid.ground);
  p.human.play('pickup', 'idle'); other.play('pickup', 'idle');           // both bend to him
  await g.wait(0.45);
  const held = { x: lid.ground.x, y: gy + 0.92, z: lid.ground.z };
  await heave(g, load, held, 0.55);
  // One, two: a swing away from the car and back, twice. On three he goes.
  speak(1);
  for (let n = 0; n < 2; n++) {
    await heave(g, load, { x: held.x - f.x * 0.34, y: held.y + 0.06, z: held.z - f.z * 0.34 }, 0.36);
    await heave(g, load, { x: held.x + f.x * 0.16, y: held.y, z: held.z + f.z * 0.16 }, 0.36);
  }
  await heave(g, load, { x: held.x - f.x * 0.42, y: held.y + 0.08, z: held.z - f.z * 0.42 }, 0.4);
  p.heading = toward(a, lid.well); other.group.rotation.y = toward(b, lid.well);
  p.human.play('cross', 'idle', 0.8); other.play('cross', 'idle', 0.8);  // the arms go through with it
  await heave(g, load, { x: lid.well.x, y: lid.well.y + 0.1, z: lid.well.z }, 0.36, 0.34, 1);
  g.sfx?.thump();
  { const t0 = g.time, y0 = lid.well.y; g.updaters.push(() => { const u = (g.time - t0) / 0.5; load.position.y = y0 + 0.1 * Math.max(0, 1 - u) * Math.abs(Math.cos(u * 7)); return u < 1; }); } // and settles
  await g.wait(0.7);
  // The lid: it lands on him and comes back up. A shove, and again.
  p.pos.set(lid.ground.x - f.z * 0.25, 0, lid.ground.z + f.x * 0.25); p.heading = h; p.human.play('interact', 'idle');
  await g.wait(0.3);
  await lid.swing(0.3, 0.26);
  g.sfx?.thump();
  await lid.swing(0.75, 0.3);
  await speak(2);
  other.group.rotation.y = toward(b, lid.well); other.play('interact', 'idle');
  await heave(g, load, { x: lid.well.x, y: lid.well.y - 0.16, z: lid.well.z }, 0.35);
  p.human.play('interact', 'idle');
  await g.wait(0.25);
  await lid.shut();
  load.visible = false;
  await g.wait(0.5);
  lid.remove();
}
// And out again at the other end: the lid up, the two of them lift him clear of the sill, and the lid is put down quietly.
export async function unstow(g, car, load, other) {
  const p = g.player, lid = trunkLid(g, car), a = lid.stand(-1), b = lid.stand(1), gy = groundAt(lid.ground.x, lid.ground.z), h = car.heading;
  p.locked = true;
  await cut(g, () => {
    p.pos.set(a.x, 0, a.z); p.heading = h;
    other.group.visible = true; other.group.position.set(b.x, groundAt(b.x, b.z), b.z); other.group.rotation.y = toward(b, lid.well); other.set('idle');
    load.position.set(lid.well.x, lid.well.y - 0.16, lid.well.z); load.rotation.set(0, h, 0); load.visible = false;
    g.cam.fixed = lid.cam(3.3, -1.5, 2.2);
  }, 0.35);
  await g.wait(0.4);
  p.human.play('interact', 'idle');
  await g.wait(0.35);
  load.visible = true;
  await lid.open();
  await g.wait(0.5);
  p.heading = toward(a, lid.well); p.human.play('pickup', 'idle'); other.play('pickup', 'idle');
  await g.wait(0.45);
  await heave(g, load, { x: lid.well.x, y: lid.well.y + 0.2, z: lid.well.z }, 0.5);
  await heave(g, load, { x: lid.ground.x, y: gy + 0.85, z: lid.ground.z }, 0.7, 0.16);
  other.group.rotation.y = h; other.play('interact', 'idle');
  await g.wait(0.3);
  await lid.shut(0.5);
  await g.wait(0.3);
  lid.remove();
  g.cam.fixed = null;
  p.locked = false;
}
// A hole in the ground and the earth that came out of it. dig(k) deepens it (k from 0 to 1); fill(k) puts the earth back.
export function pit(g, at) {
  const y = groundAt(at.x, at.z);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0c0a0a }));
  const heap = new THREE.Mesh(new THREE.SphereGeometry(0.8, 10, 6), new THREE.MeshLambertMaterial({ color: 0x4a3a2a }));
  hole.position.set(at.x, y + 0.03, at.z); hole.scale.set(0.01, 1, 0.01); hole.scale.x = hole.scale.z = 0.01;
  heap.position.set(at.x + 1.5, y, at.z + 0.2); heap.scale.set(0.01, 0.01, 0.01);
  g.track(hole); g.track(heap);
  { // the shovel, standing in the mud beside it when it is not in his hands
    const spade = new THREE.Group(), wood = new THREE.MeshLambertMaterial({ color: 0x8a6a44 }), steel = new THREE.MeshLambertMaterial({ color: 0x8a8d96 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.1, 6), wood), blade = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.02), steel), grip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.03), wood);
    shaft.position.y = 0.7; blade.position.y = 0.1; grip.position.y = 1.26;
    spade.add(shaft, blade, grip); spade.position.set(at.x - 1.3, y, at.z + 0.5); spade.rotation.z = 0.12;
    g.track(spade);
  }
  const set = (h, m) => { hole.scale.set(Math.max(0.01, h * 1.05), 1, Math.max(0.01, h * 0.62)); heap.scale.set(Math.max(0.01, m), Math.max(0.01, m * 0.55), Math.max(0.01, m * 0.8)); };
  return { at, hole, heap, dig: k => set(k, k), fill: k => { set(1 - k, 1 - k); if (k >= 1) { heap.scale.set(1.3, 0.12, 0.8); heap.position.set(at.x, y, at.z); } } };
}
// A spell with the shovel, done by hand: each press of F is one stroke. He bends to it, earth flies, `each` is told how far along it is.
export async function shovel(g, n, of, word = 'Dig', each, heap, thud = true) {
  const p = g.player, strokes = 4;
  p.locked = true;                                   // he stands at the hole; F is the shovel and nothing else
  for (let k = 0; k < strokes; k++) {
    g.hud.objective(`${word}: press <b>F</b>. &nbsp; ${of > 1 ? `<b>${n} of ${of}</b> &nbsp; ` : ''}${'●'.repeat(k)}${'○'.repeat(strokes - k)}`);
    g.consume('KeyF');
    await g.until(() => g.consume('KeyF'));
    p.human.play('kneel', 'idle');
    await g.wait(0.3); if (thud) (g.sfx?.dig || g.sfx?.punch)?.call(g.sfx, false); else g.sfx?.spray?.(0.5);
    if (heap) clod(g, p.pos, heap);
    each?.((k + 1) / strokes);
    await g.wait(0.28);
  }
  p.locked = false;
  g.hud.objective();
}
// A shovelful of earth thrown from one place to another.
function clod(g, from, to) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 4), new THREE.MeshLambertMaterial({ color: 0x4a3a2a }));
  const y0 = groundAt(from.x, from.z) + 0.5, t0 = g.time;
  g.track(m);
  g.updaters.push(() => { const k = Math.min(1, (g.time - t0) / 0.45); m.position.set(from.x + (to.x - from.x) * k, y0 + Math.sin(k * Math.PI) * 1.1 - k * 0.4, from.z + (to.z - from.z) * k); if (k >= 1) g.untrack(m); return k < 1; });
}
// Headlamps go by on a road. He has to be still until they have gone; if he moves, `caught` plays and it comes round again.
export async function headlamps(g, from, to, text, caught) {
  const p = g.player, car = g.spawnCar(from.x, from.z, toward(from, to), 0xf4f4f0, 'police');
  car.driverless = true; car.mission = true;
  const len = Math.hypot(to.x - from.x, to.z - from.z), ux = (to.x - from.x) / len, uz = (to.z - from.z) / len;
  for (;;) {
    car.pos.set(from.x, 0, from.z); car.speed = 0;
    let moved = false, gone = false, s = 0;
    g.hud.objective(text);
    g.updaters.push(dt => { if (gone) return false; s += 13 * dt; car.pos.set(from.x + ux * s, 0, from.z + uz * s); car.sync?.(); if (s > len) gone = true; return true; });
    await g.wait(1.2);
    await g.until(() => { if (p.motion !== 'idle' || p.car) moved = true; return gone || moved; });
    g.hud.objective();
    if (!moved) break;
    gone = true;
    p.locked = true;
    await fade(g, 1, 0.8);
    await say(g, '', caught);
    await fade(g, 0, 0.8);
    p.locked = false;
  }
  g.removeCar(car);
}

// ---------- Between missions ----------
// The story waits for the player. When one mission is done the next is a yellow marker somewhere that makes sense
// for it (home, the Pelican, the doctor's, the precinct), and it starts when he walks or drives into it.
const HUBS = {
  home: g => spot(g.places.home.spawn, 0, 4), bing: g => g.places.bing && spot(g.places.bing.door, -7, 7), melfi: g => g.places.melfi?.kerb, school: g => g.places.school?.gate, hospital: g => g.places.hospital?.kerb,
  satriale: g => g.places.satriale?.kerb, grove: g => g.places.grove?.kerb, bar: g => g.places.bar?.kerb, precinct: g => g.places.precinct?.kerb, kates: g => g.places.kates?.kerb, yard: g => g.places.yard?.gate, truckstop: g => g.places.truckstop?.kerb,
};
// Where each job is picked up (the yellow marker). The rule: the marker is where the job's first scene is, or it is home,
// where the telephone finds him. A job is never offered at the place its own first line then sends him to.
const STARTS = {
  sitDown: 'satriale', fortySixLong: 'bing', theMotel: 'bing', complaints: 'bing', inThePaper: 'bing', didntHurtNobody: 'bing', figurehead: 'bing',
  theTail: 'melfi', denial: 'melfi', starterMotor: 'melfi', theBoard: 'melfi', nineteenSixtySeven: 'melfi', sundaes: 'melfi',
  parkedOutside: 'melfi', fiftyMinutes: 'melfi', cameraShy: 'melfi', overtime: 'melfi', thePicture: 'melfi', fourteenYears: 'melfi', anythingAtAll: 'melfi', sponsor: 'melfi', benefitOfDoubt: 'melfi', negatives: 'melfi', twoUncles: 'melfi', breadAndButter: 'melfi', likeFather: 'melfi', winOrPlace: 'melfi', thirdParty: 'melfi', smallPrint: 'melfi', writersBlock: 'melfi', probation: 'melfi', severance: 'melfi', herOwnMoney: 'melfi', twoOpinions: 'melfi', apronStrings: 'melfi', decaf: 'melfi', fortySacks: 'melfi',
  farEastPacific: 'kates',
};
// Who a job's first scenes put in the street. Their skins are painted while he is on his way to its marker, one every half
// second, so a game picked up from a save does not paint two of them in the frame the mission opens (the dips in 59-65, and in 8-11).
// The Back Room's people who owe, and the man in the blue coupe (who was painted in the middle of the chase's last frame).
const OWE = [
  { shirt: 0xf4f4f0, sleeves: 'long', tucked: true, pants: 0x23232b, hair: 0x8d8a8e, hairStyle: 'balding', mustache: 0x8d8a8e, bulk: 1.1, age: 0.6 },
  { shirt: 0x2f56c8, sleeves: 'long', tucked: true, pants: 0x2f56c8, hair: 0x4a3324, hairMesh: 'buzzed', bulk: 1.25, stubble: 0.5 },
  { shirt: 0xd9c7a0, tee: true, pants: 0x3b4a66, hair: 0x2b1b12, hairMesh: 'parted', bulk: 0.9, glasses: 'clear' },
], COUPE_MAN = { jacket: 0x2a2a30, shirt: 0x8a1c1c, tee: true, pants: 0x23232b, hair: 0x111111, hairMesh: 'buzzed', stubble: 0.5 };
// (Keyed by the function, not its name: the web build minifies names, so a lookup by `mission.name` finds nothing there.)
const CAST = new Map([
  [didntHurtNobody, ['silvio', 'carmela', 'tony']], // (the first job of a game picked up at 59: Frankie, then Gina and Nico in one fade, were three skins in two frames)
  [parkedOutside, ['mikey', 'junior']], [theCard, ['hesh', 'mikey']], [cameraShy, ['rocco']], [lunch, ['junior', 'mikey']], [fourOClock, ['junior', 'mikey']],
  [theParty, ['carmela', 'aj', 'meadow', 'pussy', 'silvio', 'paulie', 'hesh', 'artie', 'christopher', 'hunter']], [backRoom, [...OWE, COUPE_MAN]], [hijack, ['christopher', 'brendan', 'trucker']], [sitDown, ['junior', 'jackie', 'brendan']],
  [newSuit, ['christopher', 'junior', 'mikey']], [closedForTheSeason, ['christopher', 'trucker']], [company, ['adriana', 'eddie', 'carmela']], [farEnd, ['johnnysack', 'eddie']], [nameInTheBook, ['junior', 'mikey', 'silvio', 'christopher']],
  [secondHalf, ['mikey', 'eddie']], [firstNight, ['christopher', 'carmela', 'tony']], [darkroom, ['mikey', 'rocco']], [faceDown, ['junior', 'tony', 'silvio', 'mikey', 'christopher']], [overTheBridge, ['mikey', 'junior', 'christopher']],
  [localPostmark, ['rocco', 'hesh', 'pussy']], [tuesdayVisitor, ['mikey', 'agent', 'junior']], [roomTwo, ['mikey', 'christopher']], [underTheSeat, ['christopher']], [nightTruck, ['mikey', 'carmela', 'tony']],
  [whoKnew, ['paulie', 'pussy', 'junior']], [afterHours, ['georgie', 'perrilyn']], [lastOrders, ['silvio', 'christopher', 'georgie']], [partyLine, ['silvio', 'tony', 'paulie', 'agent']], [anytime, ['carmela', 'agent', 'tony']],
  [openBooks, ['junior', 'christopher', 'pussy']], [somebodyElses, ['dealer', 'trucker', 'kolar', 'christopher']], [nightShift, ['dealer']], [loadOut, ['trucker']], [theButton, ['junior', 'johnnysack', 'dealer', 'christopher', 'tony', 'carmela']],
  [copies, ['rocco']], [thursdayNights, ['christopher', 'agent']], [straightAnswer, ['christopher', 'tony']], [onLoan, ['agent', 'christopher']], [sundayBest, ['junior', 'silvio', 'paulie', 'christopher', 'tony', 'carmela']],
  [envelopes, ['paulie', 'pussy', 'trucker']], [tableForOne, ['dealer']], [roomFour, ['kolar', 'junior']], [theTable, ['junior', 'johnnysack', 'dealer', 'christopher', 'tony']], [aNiceOne, ['christopher', 'carmela', 'tony']],
  [questionMarks, ['paulie', 'pussy', 'junior']], [longLens, ['dealer', 'agent']], [bait, ['johnnysack', 'dealer', 'agent', 'kolar']], [lastRide, ['dealer']], [firstToKnow, ['carmela', 'tony', 'junior', 'johnnysack', 'dealer', 'christopher']],
  [freshBread, ['dealer']], [sesame, ['carmela', 'tony', 'paulie', 'pussy']], [backOfTheVan, ['kolar']], [rollingPin, ['paulie', 'kolar']], [fourInTheMorning, ['junior', 'johnnysack', 'dealer', 'christopher', 'tony', 'carmela']],
  [lunchMoney, ['principal', 'aj']], [formGuide, ['aj', 'trucker']], [beforeTheBell, ['aj', 'trucker']], [sleepyBiscotti, ['junior', 'rusty', 'trucker', 'paulie', 'tony', 'carmela', 'aj']],
  [paidEarly, ['paulie', 'rusty', 'agent']], [askingAround, ['pussy']], [roundThePond, ['rusty']], [twoNotebooks, ['agent', 'rusty']], [eachWay, ['junior', 'rusty', 'paulie', 'tony', 'carmela']],
  [fernSeason, ['carmela']], [lemonCake, ['carmela', 'agent']], [secondCup, ['carmela', 'agent']], [bigTalk, ['christopher']], [fernMan, ['junior', 'christopher', 'paulie', 'tony', 'carmela']],
  [twentyNapkin, [BARMAN_LOOK, 'agent']], [gloveBox, [BARMAN_LOOK]], [wordWithWendell, ['christopher', BARMAN_LOOK]], [lifebuoy, ['paulie']], [nightBarman, ['junior', 'christopher', 'paulie', 'tony', 'carmela']],
  [fanMail, ['paulie', 'adriana']], [tallOne, ['agent']], [wrongBox, [LUSK_LOOK]], [weeklyColumn, ['junior', 'christopher', 'paulie', 'tony', 'carmela']],
  [helpWanted, ['eddie', 'trucker', 'kolar', LUSK_LOOK, 'christopher']], [trialRun, [LUSK_LOOK, 'pussy']], [greySedan, ['eddie', 'agent']], [countsForHimself, ['eddie']], [situationsVacant, ['johnnysack', 'carmela', 'tony']],
  [pawned, ['eddie']], [enzosIdea, ['eddie', 'christopher']], [underTheDoor, ['agent']], [oneWay, ['eddie']], [walkingPapers, ['junior', 'christopher', 'paulie', 'tony', 'carmela']],
  [silentPartner, [ROSA_LOOK, 'trucker']], [dunleavyBoys, ['trucker', 'kolar']], [littleBook, ['kolar']], [openingHours, ['trucker', 'kolar', 'carmela', ROSA_LOOK]], [cleanMoney, ['carmela', 'tony']],
  [refundDesk, ['tony', 'paulie']], [coffeeRaincoat, [PIKE_LOOK, 'agent']], [decoyBox, ['paulie', 'agent']], [lastClaim, [PIKE_LOOK, 'christopher']], [paidInFull, [PIKE_LOOK, 'carmela', 'tony']],
  [mondayCoffee, ['carmela', 'christopher', FENNIMORE_LOOK]], [beanVan, ['christopher']], [fridayFloat, ['agent']], [hotBeans, ['christopher', 'dealer', 'trucker']], [fullPrice, ['christopher', FENNIMORE_LOOK, 'carmela', 'tony']],
  [saturdayRoast, [FENNIMORE_LOOK, 'christopher']], [coldCups, ['adriana']], [halfPrice, ['dealer', 'agent']], [fridayRound, [FENNIMORE_LOOK]], [staleBeans, ['dealer', 'carmela', 'tony']],
  [theBill, [FENNIMORE_LOOK]], [lowWater, [TEEL_LOOK]], [skeetsRun, [FENNIMORE_LOOK, 'trucker']], [castOff, [TEEL_LOOK, 'christopher']], [boatBeans, ['carmela', 'christopher', 'agent', 'tony']],
]);
// These follow straight on from the one before: the story does not stop between them.
const CHAIN = new Set(['fredPeters', 'homeSick', 'theStakeout', 'theInterview', 'oneFace', 'theStreet', 'theRunway', 'ridelandSunday', 'closingTime', 'theBradbury']);
// These open somewhere else, as somebody else (Enzo, Gina, Joey, the lieutenant, one of the crew): there is no
// place for the player to go to begin them. They are offered wherever he is.
const ANYWHERE = new Set(['garbage', 'hijack', 'studyAid', 'acceptance', 'messageJob', 'juniorsWeek', 'anniversary', 'sacramentalWine', 'badDreams', 'theBakery', 'theRaid', 'aGift',
  'slick', 'eyesOn', 'justine', 'coffee', 'laurenNight', 'wheels', 'hardware', 'theLine', 'charleneSign']);
async function offer(g, mission, title, straight) {
  g.hubAt = null;
  if (straight || CHAIN.has(mission.name)) return;
  const cast = [...(CAST.get(mission) || [])];
  let gap = 1;
  if (cast.length) g.updaters.push(dt => { if ((gap -= dt) > 0) return true; gap = 0.5; while (cast.length && !paintLook(cast.shift())); return cast.length > 0; });
  const p = g.player, anywhere = ANYWHERE.has(mission.name), at = (HUBS[STARTS[mission.name] || 'home'] || HUBS.home)(g) || HUBS.home(g);
  // Some missions end in the dark with the player held still, for the next one to pick up. Between missions he is free.
  Object.assign(p, { locked: false, hidden: false, pose: null, topPose: null });
  g.cam.fixed = null; g.cam.sway = 0;
  g.hud.panic(0); g.hud.era?.(false); g.hud.subtitle(); g.hud.card();
  g.hud.fade(0, 1);
  const far = `Next: <b>${title}</b>. Go to the <span style="color:#ffe066">yellow marker</span> when you are ready.`, close = `Next: <b>${title}</b>. Press <b>Enter</b> to begin, when you are ready.`;
  for (;;) {
    // If the last job left him where this one starts (at home; in the club), he is not made to walk away and come back:
    // Enter begins it. If he wanders off instead, it is the marker as usual. In a room, "where he is" is its street door.
    const dist = () => { const w = whereabouts(g); return Math.hypot(w.x - at.x, w.z - at.z); }, t0 = g.time;
    let here = anywhere || dist() < 45, armed = false, away = false;
    const m = anywhere ? null : g.addMarker(at.x, at.z, 3.2, 0xffe066);
    if (m) { m.color = '#ffe066'; m.name = title; }
    g.hud.objective(here ? close : far);
    try {
      await g.until(() => {
        const d = dist();
        if (m) m.mesh.visible = !here || d > 7;             // standing on it, it is not drawn: from inside, its wall filled the bottom of the screen with a yellow wedge (the "blob" at K's spawn)
        if (d > 7) armed = true;
        if (here && !anywhere && d > 55) { here = false; g.hud.objective(far); }
        if (g.sideBusy) { away = true; return false; }     // out with Katya, or collecting: the story waits
        if (away) { away = false; g.hud.objective(here ? close : far); } // and says again what is next when he is back
        if (here && g.time - t0 > 1.2 && !p.locked && g.consume('Enter')) return true;
        return !anywhere && armed && Math.hypot(p.pos.x - at.x, p.pos.z - at.z) < 3.8 && !p.locked && !p.inside && (!p.car || Math.abs(p.car.speed) < 9);
      });
      if (m) g.removeMarker(m);
      g.hud.objective();
      g.hubAt = anywhere ? null : { x: at.x, z: at.z };
      return;
    } catch (err) {
      if (m) g.removeMarker(m);
      if (err !== g.WASTED) throw err;
      while (p.dying) await new Promise(r => setTimeout(r, 250)); // killed between missions: home, and the marker is put back
    }
  }
}
export async function runStory(g) {
  const STORY = CITY === 'la' ? HEAT : CITY === 'nexus' ? (STORY_KEY === '2019' ? BLADE_STORY : NEXUS_STORY) : EPISODES; // each city tells its own
  const total = STORY.reduce((n, e) => n + e.missions.length, 0);
  const saved = readSave(), from = clamp(saved.mission || 0, 0, total);
  g.medals = saved.medals || {}; // (a save from before medals has none)
  g.choices = saved.choices || {}; // what he chose in a scene that a later mission remembers (Episode Ten)
  if (from > 0) { // pick up a saved game at home
    const { home, vesuvio } = g.places, p = g.player;
    g.profilesIn?.(saved.chars); g.ledger = saved.earned || {}; g.met = new Set(saved.met || []);
    g.stakes?.load(saved.stakes, from); g.dates?.load(saved.dates, from);
    if (saved.cash && !g.arrived) { g.hud.cash = g.cash + saved.cash; g.addMoney(saved.cash); } // what was saved is not a windfall: no "+$" beside the counter // over the bridge, the money in hand is the money
    if (from > 5) vesuvio?.burn();
    for (const d of home.ducks) d.group.visible = false;
    if (!g.arrived) { p.pos.set(home.wake.x, 0, home.wake.z); g.cam.yaw = p.heading = 0; g.cam.pitch = 0.22; }
    if (!g.arrived && CITY === 'la' && from >= total) { const pr = g.places.precinct; p.pos.set(pr.door.x, 0, pr.door.z - 2); g.cam.yaw = p.heading = NORTH; g.tonyCar.pos.set(pr.kerb.x, 0, pr.kerb.z); g.tonyCar.heading = pr.kerb.h; } // the story is over: the lieutenant starts his day at Major Crimes
    g.cam.fixed = null;
    p.locked = false;
    g.hud.show(true);
    await fade(g, 0, 1.2);
  }
  let n = 0;
  for (const [e, episode] of STORY.entries()) {
    for (const [k, mission] of episode.missions.entries()) {
      if (n++ < from) continue;
      g.progress = { episode: episode.name, title: episode.title, mission: episode.titles[k], k: k + 1, of: episode.missions.length, n, total };
      if (k === 0 && e > 0) { await g.wait(1.5); await titleCard(g, episode.title, episode.name); }
      await offer(g, mission, episode.titles[k], n === 1 || (n - 1 === from && sessionStorage.getItem('straight')));
      sessionStorage.removeItem('straight');
      for (;;) { // a mission is played again from the start if he is killed before its first checkpoint
        g.missionActive = true; g.checkpoint = null; g.topUp?.();
        if (g.tonyCar) g.tonyCar.hp = Math.max(g.tonyCar.hp ?? 100, 70);
        g.stats?.('levelStart', 'm' + n, { mode: 'story' });   // anonymous play statistics (main.js): which mission, won or lost
        if (STORY === EPISODES) bonus(g, n - 1);                // its medal clock and bonus goal (Port Paloma's story)
        try { await mission(g); award(g); g.stats?.('levelEnd', 'm' + n, { result: 'win' }); break; } catch (err) { if (err !== g.WASTED) throw err; g.stats?.('levelEnd', 'm' + n, { result: 'lose' }); }
        finally { g.missionActive = false; }
        await g.respawn();
      }
      g.checkpoint = null;
      g.stakes?.pay(n); g.dates?.done(n);                               // every place he has a piece of puts his end by
      save(n, g.cash, keep(g));
      await g.wait(1.5);
      if (k === episode.missions.length - 1) {
        g.hud.card(`End of ${episode.name}`, e === STORY.length - 1 ? (CITY === 'la' ? 'Los Angeles is yours until the next one.' : CITY === 'nexus' ? 'Nexus is yours until the next one.' : 'Port Paloma is yours until the next one.') : '');
        await g.wait(6);
        g.hud.card();
      }
    }
  }
  g.progress = { done: true, total, n: total + 1 }; // (n moves on past the last mission, so a test counts it as cleared, as it counts every other)
}

// ---------- 1. The Ducks ----------
// Benny's birthday. Nico's ducks leave the pool, he collapses, and ends up in a psychiatrist's office.

async function theDucks(g) {
  const { home, melfi, houseRoom } = g.places, p = g.player, K = kitchen(g), back = g.places.doors.find(d => d.name === 'the back door');

  // The morning of the party starts in the kitchen: Gina at the counter with the trays, Nico with a heel of bread in his pocket.
  p.locked = true;
  if (back) {
    p.inside = g.places.doors.find(d => d.name === 'home');
    p.pos.set(K.X - 2.2, 0, K.Z - 3.4); g.cam.yaw = p.heading = WEST;
  } else {
    p.pos.set(home.spawn.x, 0, home.spawn.z);
    g.cam.yaw = p.heading = Math.atan2(home.pool.x - home.spawn.x, home.pool.z - home.spawn.z);
  }
  g.cam.pitch = 0.22;
  g.cam.fixed = null;
  const carmela = actor(g, 'carmela', home.grill, WEST), meadow = actor(g, 'meadow', spot(home.patio, -3, 2.5), EAST), aj = actor(g, 'aj', spot(home.pool, -1.2, 4), EAST);
  const stove = houseRoom?.ambient[0];
  if (stove) stove.group.visible = true;
  await g.wait(0.5);
  g.hud.show(true);
  g.hud.fade(0, 1.5);
  await titleCard(g, 'The Flamingos', 'North Shore, Port Paloma');
  if (back) {
    stove.group.rotation.y = toward(stove.group.position, p.pos);
    frame(g, p.pos, stove.group.position, { dist: 4 });
    await talk(g, [
      [CARMELA, 'Sixty people at two o\'clock, Nico. The sausage is not going to carry itself out to the grill.', stove],
      [TONY, 'I am going out. I got one thing first.', p],
      [CARMELA, 'Is that my good bread in your pocket? Your son turns thirteen today and you are feeding birds.', stove],
      [TONY, 'They gotta eat too. One minute.', p],
    ]);
    g.cam.fixed = null; p.locked = false;
    await reach(g, houseRoom.living.arch, 'Go out to the <b>pool</b> by the <b>back door</b>: walk through the living room.', { r: 1.4, how: 'foot' });
    await walkOut(g, houseRoom, 'Go out to the <b>pool</b>: the <b>back door</b>.', back);
    stove.group.visible = false;   // she has gone out the front with the trays: she is at the grill now
    p.locked = true;
  }
  await talk(g, [
    [TONY, 'There they are. The whole family, right in my pool.', p],
    [CARMELA, back ? 'Nico! The coals are dying out here. Leave the flamingos alone.' : 'Nico! The coals are dying and your son turns thirteen today. Leave the flamingos alone.', carmela],
    [TONY, back ? 'Two minutes, Gina!' : 'One minute. They gotta eat too.', p],
  ]);

  p.locked = false;
  await reach(g, home.pool, 'Walk over to the <b>pool</b> and feed the flamingos.', { r: 1.6, how: 'foot' });

  p.locked = true;
  p.heading = EAST;
  await say(g, TONY, 'Look at you. You hungry? Come here, I got bread.');

  // The ducks take off toward the ocean.
  const t0 = g.time;
  g.updaters.push(dt => {
    const t = g.time - t0;
    home.ducks.forEach((d, i) => {
      if (t < i * 0.25) return;
      d.wingL.visible = d.wingR.visible = true;
      const flap = Math.sin(g.time * 26 + i) * 0.9;
      d.wingL.rotation.z = flap; d.wingR.rotation.z = -flap;
      d.group.rotation.y = Math.PI / 2 - 0.4 + i * 0.12;
      d.group.rotation.x = -0.35;
      d.group.position.x += (5 + i) * dt; d.group.position.y += (2.2 + i * 0.3) * dt; d.group.position.z -= (1 + i * 0.6) * dt;
    });
    if (t < 9) return true;
    home.ducks.forEach(d => { d.group.visible = false; });
    return false;
  });
  await g.wait(1.6);
  await say(g, TONY, 'Hey... where you going? No, no, no. Come back.');
  await say(g, AJ, "Dad, they're leaving! All of them!", 2.4);

  const calm = panic(g);
  await say(g, TONY, "I can't... I can't breathe.", 3);
  p.down = 1;
  await say(g, CARMELA, 'Nico? Nico! Lucia, call an ambulance!', 2.6);
  await fade(g, 1, 1.2);
  calm();
  dismiss(g, carmela, meadow, aj);
  if (stove) stove.group.visible = true;

  await say(g, '', "Nico blacked out by the pool, in front of everyone at his son's birthday.");
  await say(g, '', 'His neighbour, Dr. Feldman, ran every test there is. His heart was fine.');
  await say(g, '', 'The diagnosis: a panic attack. He left with the name of a psychiatrist.');

  p.down = 0;
  p.pos.set(home.wake.x, 0, home.wake.z);
  g.cam.yaw = p.heading = 0;
  await fade(g, 0, 1.2);
  await say(g, TONY, "A shrink. If the crew ever hears about this, I'm finished.");

  p.locked = false;
  g.hud.objective('Get in your <b>car</b>.');
  await g.until(() => p.car);
  await reach(g, melfi.park, "Drive to <b>Dr. Vos's office</b>.", { how: 'car' });

  await therapy(g, [
    [MELFI, 'Mr. Bellacosta. Your doctor tells me you collapsed. What do you think happened?'],
    [TONY, "I don't know. One minute I'm feeding the flamingos, the next I'm on the ground. Stress, maybe."],
    [MELFI, 'What line of work are you in?'],
    [TONY, 'Waste management consultant.'],
    [MELFI, 'Tell me about the flamingos.'],
    [TONY, 'They landed in my pool a couple months back. Had their babies there. It was nice, having them around.'],
    [TONY, 'Then they flew off.'],
    [MELFI, 'And when they left, you felt you were losing something.'],
    [TONY, 'Lately I got this feeling... like I showed up after the best part was already over.'],
    [MELFI, "That's a good place to start. Same time next week, Mr. Bellacosta."],
  ]);
  place(g, melfi.door, 0, melfi.kerb);
  g.cam.yaw = Math.PI * 0.75; // look back at Nico with the office behind him
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. Collections ----------
// A gambler who owes the family is spotted on the beach; run him down.

async function collections(g) {
  const { ocean } = g.places, p = g.player;

  await g.wait(1.5);
  g.hud.card('Collections', 'Seaview Drive');
  await phone(g, CHRIS, "T, it's me. I found that degenerate Doyle. He owes us ten grand and he walks around like he won the lottery.");
  await phone(g, CHRIS, "Pick me up on Seaview Drive. I'll show you where he spends our money.");
  await say(g, TONY, "Stay there. I'm on my way.");
  g.hud.card();

  const chris = actor(g, 'christopher', ocean.chris, WEST);
  await reach(g, ocean.marker, 'Meet Enzo on <b>Seaview Drive</b>.', { r: 7 });
  p.locked = true;
  if (p.car) p.car.speed = 0;
  if (!p.car) approach(g, chris, 2);
  chris.group.rotation.y = toward(chris.group.position, p.pos);
  frame(g, p.pos, chris.group.position, { dist: 5 });
  await talk(g, [
    [CHRIS, "He's not here no more. Every afternoon he's down the south end of the promenade, chatting up tourists. Three blocks.", chris],
    [TONY, 'With my ten grand in his pocket. Get in.', p],
    [CHRIS, 'He sees this car, T, he is gonna run. He always runs.', chris],
  ]);
  g.cam.fixed = null;
  const tail = follower(g, chris, { gap: 2 });
  p.locked = false;

  // Three blocks down: Doyle, with company, not looking at the road.
  const spotH = ocean.hangout;
  const friend = makeHuman({ ...randomPedLook(), body: 'female' });
  friend.group.position.set(spotH.x + 1.3, groundAt(spotH.x + 1.3, spotH.z + 0.3), spotH.z + 0.3); friend.group.rotation.y = WEST; friend.set('idle'); g.track(friend.group);
  const debtor = actor(g, 'mahaffey', spotH, EAST, 'talk');
  const d = { pos: new THREE.Vector3(spotH.x, 0, spotH.z), side: 1, caught: false };
  const alex = g.addNpc(debtor, { health: 90, cash: 0, stays: true }); // he can be hit, and he goes down rather than dies
  alex.die = () => { alex.health = 1; d.caught = true; };
  fistsOnly(g, true);
  if (!p.car) { g.hud.objective('Get in the <b>car</b> with Enzo.'); await g.until(() => p.car); }
  g.hud.objective('<b>Drive</b> down Seaview Drive. Doyle is at the south end of the promenade.');
  const m = g.addMarker(ocean.approach.x, ocean.approach.z, 6);
  await g.until(() => near(p.pos, d.pos, 34) || alex.health < 90);
  g.removeMarker(m);

  // He looks up, sees the car, and is gone.
  const blip = { x: d.pos.x, z: d.pos.z, color: '#ff3b4a' };
  g.blips.push(blip);
  say(g, CHRIS, "That's him, with the girl. ...He's seen the car. He's running!", 3.2);
  debtor.set('idle'); debtor.group.rotation.y = toward(debtor.group.position, p.pos);
  friend.group.rotation.y = toward(friend.group.position, p.pos);
  g.hud.objective('Chase down <b>Doyle</b>. Run him over, or catch him and beat it out of him.');
  const bolt = g.time + 0.9; // the moment it takes him to believe it
  g.updaters.push(dt => {
    if (d.caught) return false;
    if (debtor.busy) { d.pos.copy(debtor.group.position); return true; }
    let ax = d.pos.x - p.pos.x, az = d.pos.z - p.pos.z;
    const dist = Math.hypot(ax, az) || 1;
    if ((p.car && dist < 2.6 && Math.abs(p.car.speed) > 3) || alex.health < 40) { d.caught = true; return false; }
    if (g.time < bolt) return true;
    if (dist < 80) {
      ax /= dist; az /= dist;
      // Keep him running along the beach rather than pinned against the water.
      const minZ = bounds.minZ + 4, maxZ = bounds.maxZ - 4;
      if (d.pos.z <= minZ + 1) d.side = 1; else if (d.pos.z >= maxZ - 1) d.side = -1;
      if (Math.abs(az) < 0.55) { az = 0.85 * d.side; const n = Math.hypot(ax, az); ax /= n; az /= n; } else d.side = Math.sign(az);
      d.pos.x = clamp(d.pos.x + ax * 6.3 * dt, SHORE + 6, bounds.maxX - 3);
      d.pos.z = clamp(d.pos.z + az * 6.3 * dt, minZ, maxZ);
      debtor.set('sprint');
      debtor.group.rotation.y = Math.atan2(ax, az);
      debtor.group.position.set(d.pos.x, groundAt(d.pos.x, d.pos.z), d.pos.z);
    } else debtor.set('idle'); // out of sight, he stops to get his breath
    blip.x = d.pos.x; blip.z = d.pos.z;
    return true;
  });
  await g.until(() => d.caught);

  g.blips.splice(g.blips.indexOf(blip), 1);
  g.hud.objective();
  p.locked = true;
  if (p.car) p.car.speed = 0;
  g.removeNpc(debtor);
  debtor.after = null; debtor.set('down');
  fistsOnly(g, false);
  await g.wait(0.8);
  await talk(g, [
    [DEBTOR, "My leg! Nico, please, I'll have it Friday, I swear on my mother!"],
    [TONY, 'You had Friday. Three Fridays ago.', p],
    [DEBTOR, "Here, here, take what I got on me. It's a grand. I'll get the rest!"],
    [TONY, 'Tomorrow. Or next time I back up over you.', p],
  ]);
  await passed(g, '$1,000', 1000);

  // Enzo catches up, with something on his mind.
  const t0 = g.time;
  await g.until(() => near(tail.pos, p.pos, 3.2) || p.car || g.time - t0 > 25);
  await talk(g, [
    [CHRIS, 'While I got you, T. The Brandt brothers undercut us on the Bayfront Towers hauling contract.', chris],
    [TONY, 'Garbage is our bread and butter. They know whose stop that is.', p],
    [CHRIS, 'So let me handle it. Let me show you what I can do.', chris],
    [TONY, 'Talk to them. You hear me? Talk.', p],
  ]);
  p.locked = false;
  tail.on = false;
  chris.set('idle');
  await g.wait(3);
  dismiss(g, chris, debtor);
  g.untrack(friend.group);
}

// ---------- 3. Family Business ----------
// Uncle Sergio means to kill a man in Gus Amato's restaurant. Nico asks him to do it anywhere else.

async function familyBusiness(g) {
  const { vesuvio: v } = g.places, p = g.player;

  g.hud.card('Sunday Gravy', 'Il Gabbiano, Ocean Heights');
  await phone(g, SILVIO, "Tone. Your uncle's holding court on the terrace at Il Gabbiano.");
  await phone(g, SILVIO, "Word is he's planning something for that place. You should hear it from him.");
  g.hud.card();
  // Sergio is at his table on the terrace from the moment the car pulls up; Gus is inside, behind his bar.
  const junior = actor(g, 'junior', v.seat, WEST, 'sit');
  await reach(g, v.kerb, "Drive to <b>Il Gabbiano</b>, Gus Amato's restaurant.");
  const VES = g.places.rooms.VESUVIO, artie = VES.clerk, way = g.places.doors.find(d => d.inside === VES.inside);
  await reach(g, way.outside, 'Go <b>in</b>. Say hello to Gus first.', { r: 1.8, how: 'foot' });
  await enter(g, VES);
  await reach(g, VES.till, 'Find <b>Gus</b>. He is behind the bar.', { r: 1.5, how: 'foot' });
  p.locked = true;
  p.pos.set(VES.till.x, 0, VES.till.z + 0.3); p.heading = NORTH;
  artie.group.rotation.y = SOUTH;
  g.cam.fixed = inRoom(VES, [6.9, -6.2], [3.4, -2.6], 1.75, 1.2).cam; // over Gus's shoulder: Nico at the bar, and the dining room behind him
  await talk(g, [
    [ARTIE, 'Nico! Look who it is. You eat yet? Sit, I made the rabbit today.', artie],
    [TONY, 'Place looks beautiful, Gus. Full every night, I hear.', p],
    [ARTIE, "Twelve years of my life in these walls. My father's oven is still back there.", artie],
    [TONY, 'I came to see my uncle.', p],
    [ARTIE, "On the terrace, since noon. Same table. He's been asking who comes in and what night. Go on, I'll send out a plate.", artie],
  ]);
  artie.set('talk');
  g.cam.fixed = null;
  p.locked = false;
  g.hud.objective('Go out to the <b>terrace</b>.');
  const out = g.addMarker(VES.inside.x, VES.inside.z, 1.5);
  await g.until(() => !p.inside || near(p.pos, VES.inside, 1.9));
  g.removeMarker(out);
  g.hud.objective();
  await leave(g);
  await reach(g, spot(v.seat, -3.2, 1.3), "<b>Uncle Sergio</b> is at his table on the terrace. Sit down with him.", { r: 1.6, how: 'foot' });
  p.locked = true;
  await cut(g, () => {
    place(g, spot(v.seat, -3.2, 1.3), EAST);
    p.heading = toward(p.pos, v.seat);
    frame(g, p.pos, v.seat, { dist: 4.4, height: 1.5, lift: 1.1 });
  }, 0.4);
  await talk(g, [
    [JUNIOR, 'My nephew. Running around like he owns the town.'],
    [TONY, "I hear Little Mo Malanga's been eating here.", p],
    [JUNIOR, 'Every Thursday. Same table, same veal. A man with habits makes it easy.'],
    [TONY, "Not here. You do it in Gus's place, nobody eats here again. He's a friend. We went to school together.", p],
    [JUNIOR, 'How many places you think Malanga goes? He comes here. So it happens here.'],
    [TONY, "Find another spot, Uncle Serge. I'm asking you.", p],
    [JUNIOR, "You're asking. Your father never asked me for nothing. He knew who was older."],
    [JUNIOR, 'Go see your mother. She says you never call.'],
  ]);
  await cut(g, () => {
    dismiss(g, junior);
    g.cam.fixed = null;
    place(g, spot(v.door, 0, 2), SOUTH);
  });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. Seabreeze Manor ----------
// Nico tries to move his mother into a retirement community. She calls it a nursing home. He collapses again.

async function greenGrove(g) {
  const { livia: house, grove, melfi } = g.places, p = g.player;

  await g.wait(1);
  g.hud.card('Seabreeze', 'A retirement community');
  await say(g, TONY, "She had a fire on the stove last week. She can't be alone in that house.");
  g.hud.card();
  let ma;
  ma = actor(g, 'livia', house.porch, SOUTH); // there before he arrives
  await reach(g, house.kerb, 'Visit your mother at <b>her house</b>.');

  p.locked = true;
  await cut(g, () => {
    place(g, house.path, NORTH, house.kerb);
    frame(g, p.pos, house.porch, { dist: 4.6 });
  });
  await talk(g, [
    [RITA, 'Oh. He remembers he has a mother.', ma],
    [TONY, 'Ma. I brought you the pastry you like.', p],
    [RITA, "I can't eat that. I had a fire in the kitchen. Nobody came.", ma],
    [TONY, "That's what I'm talking about. I want to show you a place. Seabreeze Manor. It's beautiful.", p],
    [RITA, 'A nursing home.', ma],
    [TONY, "It's a retirement community! They got a pool, they got day trips, they got a chef.", p],
    [RITA, "I've seen those places. People go in. They don't come out.", ma],
    [TONY, 'Just look at it. For me. Get in the car.', p],
  ]);
  g.cam.fixed = null;
  p.locked = false;
  const mother = follower(g, ma, { pace: 2.3, runs: false });
  g.hud.objective('Get in your <b>car</b>. Your mother will follow.');
  await g.until(() => p.car);

  // She has opinions about the driving.
  let nagged = false;
  g.updaters.push(() => {
    if (!mother.on || nagged) return false;
    if (p.car && p.car.speed > 24) { nagged = true; say(g, RITA, 'Slow down! You drive like your father. Look where it got him.', 3.5); }
    return true;
  });
  await reach(g, grove.kerb, 'Drive your mother to <b>Seabreeze Manor</b>.', { how: 'car' });

  place(g, grove.gate, WEST, grove.kerb);
  const together = at => g.until(() => !p.car && near(p.pos, at, 3.5) && near(mother.pos, at, 5.5));
  let m = g.addMarker(grove.fountain.x, grove.fountain.z, 2.4);
  g.hud.objective('Show her the <b>gardens</b>. Wait for her to keep up.');
  await together(grove.fountain);
  g.removeMarker(m);
  g.hud.objective();
  await talk(g, [
    [TONY, 'Look at this. A fountain. Flowers. Bingo on Tuesdays.', p],
    [RITA, "They're all sitting here waiting to die. Look at their faces.", ma],
  ]);
  m = g.addMarker(grove.gazebo.x, grove.gazebo.z, 2.4);
  g.hud.objective('Walk her to the <b>gazebo</b>.');
  await together(grove.gazebo);
  g.removeMarker(m);
  g.hud.objective();

  p.locked = true;
  p.heading = toward(p.pos, mother.pos);
  await talk(g, [
    [TONY, "You'd have your own room. Your own things. Somebody to cook for you.", p],
    [RITA, 'My own son, putting me away. Your father would never have let you.', ma],
    [TONY, "Ma, nobody's putting you away. I'm trying to do a good thing here.", p],
    [RITA, 'Go on. Leave me here. I wish the Lord would take me now.', ma],
  ]);
  const calm = panic(g);
  await say(g, TONY, "I'm just trying to... I can't...", 3);
  p.down = 1;
  await g.wait(2.4);
  await fade(g, 1, 1.2);
  calm();
  p.down = 0;
  mother.on = false;
  dismiss(g, ma);
  await say(g, '', 'Rita went home in a taxi. She told the driver her son had tried to abandon her.');
  g.cam.fixed = null;
  await fade(g, 0, 1.2);
  await say(g, '', 'He sat on the kerb until the street stopped moving. Then he looked at his watch. It was Thursday.', 4.4);
  await toMelfi(g, "Drive to <b>Dr. Vos's office</b>. You are late.");

  await therapy(g, [
    [MELFI, "That's twice now. Both times you were thinking about your family."],
    [TONY, "It's my mother. Nothing I do is right with her. I find her the best place in the state and I'm a criminal."],
    [MELFI, 'How do you feel when she says those things?'],
    [TONY, "How do I feel. She's my mother. You're supposed to take care of your mother."],
    [MELFI, "That isn't what I asked."],
    [TONY, "...Like I can't get a breath. There. You happy?"],
    [MELFI, "I'd like to start you on a medication. And I'd like you to keep talking."],
    [TONY, 'Medication. Wonderful.'],
  ]);
  place(g, melfi.door, 0);
  g.tonyCar.pos.set(melfi.kerb.x, 0, melfi.kerb.z); g.tonyCar.heading = melfi.kerb.h; g.tonyCar.speed = 0;
  g.cam.yaw = Math.PI * 0.75;
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. Garbage ----------
// Played as Enzo, at night. He settles the Bayfront Towers contract his own way,
// then has a body to get rid of. Big Mo talks him out of sending a message with it.

async function garbage(g) {
  const { satriale, kolar, marsh, home } = g.places, p = g.player, tony = p.human;
  const FLAT = g.places.rooms.CHRIS, his = g.places.chris;
  let emil, pussy;

  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'That night, Enzo decided to settle the Bayfront Towers contract his own way.');
  if (p.car) g.leaveCar();
  outdoors(g);
  g.tonyCar.pos.set(home.car.x, 0, home.car.z); g.tonyCar.heading = home.car.h; g.tonyCar.speed = 0;
  g.setNight(1);
  const chris = makeLook('christopher');
  g.setPlayer(chris);
  // His own place, a little after midnight: the television on with the sound down, and him on the couch not watching it.
  const ride = propCar(g, his.kerb, his.kerb.h, 0x1d1d24, 'sedan'), front = g.places.doors.find(d => d.inside === FLAT.inside) || { name: "Enzo's place", inside: FLAT.inside, outside: his.door };
  ride.driverless = false;
  p.inside = front;
  p.pos.set(FLAT.couch.x, 0, FLAT.couch.z); p.heading = FLAT.couch.h; p.pose = 'sit';
  g.cam.fixed = inRoom(FLAT, [-0.3, 0.2], [-3.4, -1.7], 1.5, 0.85).cam;
  // The shop is ready before he is: the lights low, the butcher gone home, and a grey sedan at the kerb that was not there at closing.
  const shop = g.places.shopRoom, sx = shop.inside.x, sz = shop.inside.z - 3.2, floorY = -0.1;
  const street = g.places.doors.find(d => d.inside === shop.inside).outside;
  for (const a of shop.ambient) a.group.visible = false;
  emil = actor(g, 'kolar', { x: sx - 1.3, y: floorY, z: sz - 2 }, NORTH);
  propCar(g, { x: satriale.kerb.x - Math.sin(satriale.kerb.h) * 13, z: satriale.kerb.z - Math.cos(satriale.kerb.h) * 13 }, satriale.kerb.h, 0x6f747c, 'sedan');
  g.hud.fade(0, 1.2);
  await titleCard(g, 'Trash Talk', "Enzo's place, a little after midnight");
  await playing(g, 'Enzo Ricci', "Nico's nephew. You play him in this one");
  g.cam.fixed = inRoom(FLAT, [-4.9, -2.75], [-2.5, -1.25], 1.25, 0.95).cam;          // from beside the screen, on the side the telephone is: his face in the light of it
  await phone(g, BRANDT, 'Brandt. Who is calling this house, at this hour?');
  await say(g, CHRIS, 'Enzo, from the carting. You wanted to talk about Bayfront Towers, Pieter. So we talk.', 4.6);
  await phone(g, BRANDT, 'Now? It is past midnight. My brothers are asleep.');
  await say(g, CHRIS, "Let them sleep. You know Mancuso's, the pork store? Half an hour. I got something that changes your mind about that bid.", 5.4);
  await phone(g, BRANDT, '...Half an hour. I bring nobody.');
  g.hangUp = g.time;
  await g.wait(0.6);
  await cut(g, () => { p.pose = null; p.pos.set(FLAT.couch.x + 1.5, 0, FLAT.couch.z + 0.9); p.heading = g.cam.yaw = EAST; g.cam.fixed = null; }, 0.35);
  p.locked = false;
  await reach(g, FLAT.drawer, 'Find the <b>pistol</b>: the kitchen drawer, under the take-away menus.', { r: 1.1, how: 'foot' });
  p.locked = true;
  p.pos.set(FLAT.drawer.x, 0, FLAT.drawer.z); p.heading = NORTH;
  p.human.play('pickup', 'idle');
  g.sfx?.click();
  await g.wait(0.9);
  g.setWeapon('pistol');
  await say(g, CHRIS, 'Nico wants the Brandts out of the bidding. So tomorrow they are out, and he knows who did it.', 4.2);
  g.setWeapon('fist');
  p.locked = false;
  await walkOut(g, FLAT, 'Go out to the <b>car</b>.');
  await wantCar(g, ride, 'Get in the <b>black sedan</b>.');
  say(g, CHRIS, 'We talk in the store, with the blinds down. Nobody on that street after eleven but the pig.', 4.6);
  await reach(g, satriale.kerb, "<b>Drive</b> to Mancuso's Meats.", { how: 'car', r: 7 });
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  await say(g, '', 'A grey sedan was at the kerb already, its engine ticking. Pieter Brandt had come early, and by himself, as he had said.', 4.8);
  p.locked = false;
  await reach(g, street, "Go <b>in</b> to Mancuso's.", { r: 1.8, how: 'foot' });
  await enter(g, shop);
  await reach(g, { x: sx + 0.2, z: sz - 0.9 }, 'Pieter is at the <b>counter</b>.', { r: 1.5, how: 'foot' });

  p.locked = true;
  p.pos.set(sx + 0.2, 0, sz - 0.9); p.heading = toward(p.pos, emil.group.position);
  emil.group.rotation.y = toward(emil.group.position, p.pos);
  g.cam.fixed = { pos: new THREE.Vector3(sx + 3.6, floorY + 1.6, sz + 1.6), look: new THREE.Vector3(sx - 0.6, floorY + 1.2, sz - 1.6) };
  await talk(g, [
    [BRANDT, 'Enzo? Pieter Brandt. My brothers send their respect. It smells like meat in here.', emil],
    [CHRIS, "It's a pork store. Come and look in the case, I got something to show you about that bid of yours.", p],
    [BRANDT, 'In the old country, this is how business is done. At night, between men.', emil],
    [CHRIS, 'Yeah? Here too.', p],
  ]);
  // Pieter bends to look into the cold case. Enzo has the gun.
  emil.group.rotation.y = NORTH;
  const mark = g.addNpc(emil, { health: 60, cash: 0, stays: true });
  g.cam.fixed = null;
  g.setWeapon('pistol');
  p.locked = false;
  g.hud.objective('Pieter has his back to you. <b>Do it.</b>');
  await g.until(() => mark.dead);
  g.hud.objective();
  g.pardon(); // nobody saw
  p.locked = true;
  // The camera looks away, up at the pig on the roof.
  await cut(g, () => {
    g.removeNpc(emil); dismiss(g, emil);
    const pig = satriale.pig;
    g.cam.fixed = { pos: new THREE.Vector3(pig.x + 7, pig.y - 3, pig.z + 10), look: new THREE.Vector3(pig.x, pig.y, pig.z) };
  }, 0.4);
  await g.wait(1.6);
  await say(g, '', 'Pieter Brandt would not be bidding on any more contracts.');
  g.setWeapon('fist');

  let body;
  await cut(g, () => {
    pussy = actor(g, 'pussy', { x: sx + 0.9, y: floorY, z: sz + 2.2 }, NORTH);
    p.pos.set(sx + 0.2, 0, sz - 0.6); p.heading = toward(p.pos, pussy.group.position);
    body = bundle(g, { x: sx - 1.3, z: sz - 1.9 }); body.position.y = floorY + 0.27; body.visible = false;
    g.cam.fixed = { pos: new THREE.Vector3(sx - 4.2, floorY + 1.6, sz + 0.2), look: new THREE.Vector3(sx + 0.5, floorY + 1.1, sz + 0.6) };
  }, 0.5);
  await talk(g, [
    [PUSSY, "Madonn'. You did this in the store? Where they cut the meat?", pussy],
    [CHRIS, "The Brandts pull their bid now. Nico's gonna see what I can do.", p],
    [PUSSY, "First we clean up. Then we worry what Nico sees. He goes in your trunk, and we go.", pussy],
  ]);
  // Out of the shop, between them, in the plastic the hams come in.
  g.cam.fixed = null;
  p.locked = false;
  await reach(g, { x: sx - 0.6, z: sz - 1.5 }, '<b>Wrap him</b> in the plastic sheeting from behind the counter.', { r: 1.4, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, { x: sx - 1.3, z: sz - 1.9 });
  p.human.play('kneel', 'idle');
  await g.wait(2.2);
  body.visible = true;
  await say(g, PUSSY, 'Feet first. Not through the front like a delivery. ...Fine, through the front. Quick.', 3.6);
  p.locked = false;
  const big = follower(g, pussy, { gap: 1.9, runs: false, pace: 3.2 });
  big.pos.copy(pussy.group.position);
  let carrying = carry(g, body, pussy);
  await walkOut(g, shop, 'Carry him out to the <b>street</b>. Mo has the other end.');
  for (const a of shop.ambient) a.group.visible = true;
  const boot = { x: ride.pos.x - Math.sin(ride.heading) * 3.1, z: ride.pos.z - Math.cos(ride.heading) * 3.1 };
  await reach(g, boot, 'Carry him round to the <b>trunk</b> of the black sedan.', { r: 1.5, how: 'foot' });
  carrying();
  big.stay = true;
  await stow(g, ride, body, pussy, [[PUSSY, 'Down. Get it open.', 1.8], [PUSSY, 'On three. One. Two...', 2.3], [PUSSY, 'His knees. Fold him, he is not going to complain.', 2.6]], satriale.door);
  await say(g, '', 'The lid came down on the second try.', 2.4);
  big.pos.copy(pussy.group.position); big.stay = false;

  // The drive: every hard crash loosens the trunk.
  let hits = 0, last = 0, watching = true;
  const trunk = () => ` &nbsp; Trunk <b>${'●'.repeat(3 - Math.min(3, hits))}${'○'.repeat(Math.min(3, hits))}</b>`;
  g.updaters.push(() => {
    if (!watching) return false;
    const speed = p.car ? Math.abs(p.car.speed) : 0;
    if (last > 9 && speed < last * 0.5) { hits++; g.hud.flash('#ff3b4a', 0.3); }
    last = speed;
    return true;
  });
  const drive = async (at, text, early) => { // early: the drive can end on the way, when the story changes its mind
    for (;;) {
      const m = g.addMarker(at.x, at.z, 6);
      g.hud.objective(text + trunk());
      await g.until(() => { g.hud.objective(text + trunk()); return hits >= 3 || (p.car && near(p.pos, m, 6.5) && Math.abs(p.car.speed) < 6) || (hits < 3 && !!early?.()); });
      g.removeMarker(m);
      g.hud.objective();
      if (hits < 3) return;
      p.locked = true;
      await fade(g, 1, 0.8);
      await say(g, '', 'The trunk flew open in the middle of the street. Nobody looks away from a thing like that.');
      if (p.car) g.leaveCar();
      ride.pos.set(satriale.kerb.x, 0, satriale.kerb.z); ride.heading = satriale.kerb.h; ride.speed = 0;
      g.enterCar(ride);
      hits = 0; last = 0;
      await fade(g, 0, 0.8);
      p.locked = false;
    }
  };
  await cut(g, () => { g.cam.fixed = null; g.enterCar(ride); }, 0.6);
  p.locked = false;
  say(g, CHRIS, "We leave him in the Brandts' own bin. They open it in the morning, they get the message.", 4);
  // Mo has his second thoughts halfway there (the yard and back again was the longest stretch of the mission, and nothing happened on it).
  const half = Math.hypot(kolar.gate.x - satriale.kerb.x, kolar.gate.z - satriale.kerb.z) / 2;
  await drive(kolar.gate, 'Drive to the <b>Brandt Bros. yard</b>. Go easy: a crash will spring the trunk.', () => p.car && !near(p.pos, satriale.kerb, 30) && near(p.pos, kolar.gate, half));

  p.locked = true;
  if (p.car) p.car.speed = 0;
  await talk(g, [
    [PUSSY, "Wait. Think. They find him in their bin, the cops find him too. Then Nico's got a headache with your name on it."],
    [CHRIS, "So what, he just disappears? Where's the message in that?"],
    [PUSSY, "A brother who goes out one night and never comes home. That's a message. Nobody finds him."],
    [CHRIS, '...Where?'],
    [PUSSY, 'The marsh, out past the west road. I got a shovel in my trunk too.'],
  ]);
  p.locked = false;
  await drive(marsh, 'Drive to the <b>marsh</b> on the west shore.');
  watching = false;

  // The marsh. This part is done by hand.
  p.locked = true;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  await say(g, PUSSY, 'Kill the lamps. Nobody comes out here but the gulls, and I would like to keep it that way.', 3.6);
  p.locked = false;
  const back = { x: ride.pos.x - Math.sin(ride.heading) * 3, z: ride.pos.z - Math.cos(ride.heading) * 3 }, grave = spot(marsh, -4.5, 7), hole = pit(g, grave);
  await reach(g, back, 'Open the <b>trunk</b>.', { r: 1.5, how: 'foot' });
  big.stay = true;
  await unstow(g, ride, body, pussy);
  big.pos.copy(pussy.group.position); big.stay = false;
  carrying = carry(g, body, pussy);
  await reach(g, spot(grave, 0.2, 1.5), 'Carry him out into the <b>reeds</b>, away from the road.', { r: 1.1, how: 'foot' });
  carrying();
  body.position.set(grave.x - 0.2, groundAt(grave.x, grave.z) + 0.27, grave.z - 1.7); body.rotation.set(0, 0.2, 0);   // laid down on the far side of where the hole will be
  big.stay = true;
  const digging = ['', 'Deeper. The tide comes up here, and what the tide finds it gives back.', 'A little more. I want him under the roots.'];
  for (let n = 1; n <= 3; n++) {
    p.heading = g.cam.yaw = toward(p.pos, grave);
    if (digging[n - 1]) await say(g, PUSSY, digging[n - 1], 3);
    await shovel(g, n, 3, 'Dig', k => hole.dig((n - 1 + k) / 3), hole.heap.position);
    if (n === 2) await headlamps(g, { x: nodeX(0) + 3.6, z: marsh.z - 130 }, { x: nodeX(0) + 3.6, z: marsh.z + 130 }, 'Headlamps on the west road. <b>Keep still</b> until they have gone by.', 'The patrol car stopped. A torch went over the reeds, and over a shovel standing up in the mud. That is not how it went. Again.');
  }
  await reach(g, spot(grave, -0.2, -2.6), 'Go round behind him and <b>roll him in</b>.', { r: 0.9, how: 'foot' });
  p.locked = true;
  p.heading = toward(p.pos, grave);
  p.human.play('kneel', 'idle');
  { const t0 = g.time, from = body.position.clone(), y0 = groundAt(grave.x, grave.z);
    g.updaters.push(() => { const k = Math.min(1, (g.time - t0) / 1.4); body.position.set(from.x + (grave.x - from.x) * k, y0 + 0.27 - k * k * 0.55, from.z + (grave.z - from.z) * k); body.rotation.x = k * 3; return k < 1; }); }
  await g.wait(1.7);
  body.visible = false;
  p.locked = false;
  p.heading = g.cam.yaw = toward(p.pos, grave);
  for (let n = 1; n <= 2; n++) await shovel(g, n, 2, 'Fill it in', k => hole.fill((n - 1 + k) / 2), grave);
  p.locked = true;
  frame(g, p.pos, pussy.group.position, { dist: 4.6 });
  await talk(g, [
    [PUSSY, 'Tread it flat. In a week the reeds will be over it.', pussy],
    [CHRIS, 'That is one Brandt the less.', p],
    [PUSSY, 'Do not count them. Go home, and burn the shoes.', pussy],
  ]);
  await fade(g, 1, 1.2);
  await say(g, '', 'It was getting light when they found the road again.');
  g.cam.fixed = null;
  g.untrack(hole.hole); g.untrack(hole.heap); g.untrack(body);
  big.on = false;
  dismiss(g, pussy);
  g.removeCar(ride);
  g.setPlayer(tony);
  g.scene.remove(chris.group);
  g.setNight(0);
  p.pos.set(home.wake.x, 0, home.wake.z);
  g.cam.yaw = p.heading = 0;
  await fade(g, 0, 1.2);
  await phone(g, CHRIS, "It's done, T. The Brandts are out of Bayfront. You won't be hearing from Pieter.");
  await say(g, TONY, 'I said talk to them. ...We will discuss this. Not on the phone.');
  p.locked = false;
  await passed(g, 'Bayfront Towers');
}

// ---------- 6. Insurance ----------
// Sergio will not move the hit. Gus will not take a holiday. So the restaurant has an accident.

async function insurance(g) {
  const { vesuvio: v, bing } = g.places, p = g.player;
  let artie, sil;

  await g.wait(1);
  g.hud.card('Fire Insurance', 'Il Gabbiano');
  await phone(g, SILVIO, "Your uncle won't move it. Thursday, at Gus's, like he said.");
  await say(g, TONY, "Then Gus's closed Thursday. I got an idea.");
  g.hud.card();
  artie = actor(g, 'artie', spot(v.door, 0, -1.6), SOUTH); // there before he arrives
  await reach(g, v.kerb, 'Bring Gus the cruise tickets at <b>Il Gabbiano</b>.');

  p.locked = true;
  await cut(g, () => {
    place(g, spot(v.door, -1.6, 0.6), NORTH, v.kerb);
    frame(g, p.pos, artie.group.position, { dist: 5.2 });
  });
  await talk(g, [
    [TONY, 'Gus. Two tickets. Three weeks on a boat, the islands. A guy owed me. You and Dolores leave Wednesday.', p],
    [ARTIE, "Three weeks? I can't close for three weeks. ...But Dolores's wanted a vacation for nine years. Let me ask her.", artie],
  ]);
  await fade(g, 1, 0.8);
  await say(g, '', 'An hour later, Gus called.');
  await phone(g, ARTIE, "Dolores says we can't take them. She says she knows where free tickets come from. I'm sorry, Tone.");
  await say(g, TONY, 'Forget about it, Gus. It was a thought.');
  await phone(g, TONY, 'Frankie. Meet me at the Pelican tonight. Bring what you used on that body shop.');
  dismiss(g, artie);
  g.cam.fixed = null;
  place(g, spot(v.door, 0, 2), SOUTH);
  g.setNight(1);
  await fade(g, 0, 1);
  p.locked = false;
  const club = await intoBing(g, 'Meet Frankie at the <b>Pink Pelican</b>.', club => {
    sil = actor(g, 'silvio', spot(club.door, 2.2, -1.2), WEST);
  });
  await cut(g, () => {
    place(g, club.door, NORTH, bing.park);
    p.heading = toward(p.pos, sil.group.position);
    frame(g, p.pos, sil.group.position, { dist: 4.4 });
  }, 0.4);
  await talk(g, [
    [SILVIO, "You sure about this? Gus's a friend.", sil],
    [TONY, "That's why. A fire, he gets the insurance money and a new kitchen. A hit in his dining room, he gets empty tables for life.", p],
    [SILVIO, 'And your uncle?', sil],
    [TONY, "Can't whack a guy in a restaurant that ain't there.", p],
  ]);
  g.cam.fixed = null;
  p.locked = false;
  const partner = follower(g, sil);
  g.hud.objective('Get in a <b>car</b>.');
  await g.until(() => p.car);
  await reach(g, v.kerb, 'Drive Frankie to <b>Il Gabbiano</b>.', { how: 'car' });

  let bomb = null;
  for (;;) {
    if (bomb) g.untrack(bomb);
    await reach(g, v.back, 'Carry the charge to the <b>kitchen door</b> round the back.', { r: 1.8, how: 'foot' });
    p.locked = true;
    p.pos.set(v.back.x, 0, v.back.z); p.heading = SOUTH; // the kitchen door is behind the spot
    g.hud.objective('Setting the charge…');
    p.human.play('kneel', 'idle');
    bomb = new THREE.Group();
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff2a3c }));
    bomb.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.22, 0.28), new THREE.MeshLambertMaterial({ color: 0x2a2422 })), lamp);
    lamp.position.set(0.12, 0.13, 0.1);
    bomb.position.set(v.back.x, groundAt(v.back.x, v.back.z) + 0.11, v.back.z + 0.8);
    g.track(bomb);
    const tb = g.time;
    g.updaters.push(() => { lamp.visible = Math.floor((g.time - tb) * 4) % 2 === 0; return bomb.parent !== null; });
    await g.wait(5);
    p.human.after = null; p.human.set('idle');
    p.locked = false;
    say(g, SILVIO, 'Fifteen seconds. Move!', 2.5);
    const t0 = g.time, far = () => Math.hypot(p.pos.x - v.centre.x, p.pos.z - v.centre.z);
    await g.until(() => {
      const left = Math.ceil(15 - (g.time - t0));
      g.hud.objective(`Get clear of the building! <b>${Math.max(0, left)}</b>` + (far() > 38 ? ' &nbsp; Far enough.' : ''));
      return left <= 0;
    });
    g.hud.objective();
    if (far() > 38) break;
    // Too close: the blast takes Nico with it, and the night starts over.
    g.hud.flash('#fff3d0', 1.2);
    p.locked = true; p.down = 1;
    await g.wait(1.5);
    await fade(g, 1, 0.8);
    await say(g, '', 'Too close. Nico woke up in a hospital bed, with a detective waiting to ask what he was doing there.');
    p.down = 0;
    place(g, spot(v.back, 6, -1), WEST);
    await fade(g, 0, 0.8);
    p.locked = false;
  }
  v.burn();
  g.untrack(bomb);
  const fire = explode(g, v.centre);
  p.locked = true;
  if (p.car) p.car.speed = 0;
  shot(g, spot(v.centre, 9, 31), v.centre, 2.4, 5); // from across the street
  await g.wait(3.5);
  await talk(g, [
    [SILVIO, "Madonn'. Twelve years, gone in ten seconds."],
    [TONY, "He'll rebuild. Bigger. Let's go, before the trucks get here."],
  ]);
  await passed(g, 'Street cred +');

  // The morning after.
  await fade(g, 1, 1);
  fire.stop();
  partner.on = false;
  dismiss(g, sil);
  g.setNight(0);
  place(g, spot(v.door, -1.4, 1.4), NORTH, v.kerb);
  artie = actor(g, 'artie', spot(v.door, 0.6, 0.2), NORTH);
  frame(g, p.pos, artie.group.position, { dist: 5.5, side: -1 });
  await fade(g, 0, 1);
  await talk(g, [
    [ARTIE, "A gas leak, they think. Everything. My father's recipes were in that office.", artie],
    [TONY, "You're insured. You'll come back better than before. I'm gonna help you, Gus.", p],
    [ARTIE, "You're a good friend, Nico.", artie],
  ]);
  await say(g, '', 'Uncle Sergio had to find somewhere else for Little Mo Malanga. He did not forget who made him look.');
  await cut(g, () => { dismiss(g, artie); g.cam.fixed = null; });
  p.locked = false;
}

// ---------- 7. Second Opinion ----------
// Doyle cannot pay. Morty sees that his employer can: a clinic on paper, billing scans that never happen.

async function secondOpinion(g) {
  const { hesh: label, ocean, pier } = g.places, p = g.player, FNOTE = g.places.rooms.FNOTE, OFFICE = g.places.rooms.HESH, fdoor = g.places.doors.find(d => d.inside === FNOTE.inside);
  let hesh, pussy;

  await g.wait(1);
  g.hud.card('Second Opinion', 'Low Tide Records');
  await phone(g, HESH, 'Nicholas. Come by the label. I had a thought about your friend the gambler.');
  g.hud.card();
  // They are in his office before Nico is through the front door: Morty behind his desk, Mo on the couch.
  hesh = actor(g, 'hesh', OFFICE.chair, SOUTH, 'sit');
  pussy = actor(g, 'pussy', OFFICE.couch[0], WEST, 'sit');
  await reach(g, label.kerb, "Drive to <b>Low Tide Records</b>, Morty's label.");
  await reach(g, fdoor.outside, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });
  await enter(g, FNOTE);
  await reach(g, roomSpot(FNOTE, 0, -1.5), 'Find the <b>desk</b>, and ask for Morty.', { r: 1.4, how: 'foot' });
  p.locked = true; p.heading = NORTH;
  g.cam.fixed = inRoom(FNOTE, [2.7, 0.6], [0, -3], 1.6, 1.3).cam;
  await talk(g, [
    ['Receptionist', 'Mr. Bellacosta. He said to send you straight through. The door on the left, with his name on it.', FNOTE.clerk],
    [TONY, 'How long has he had his name on a door?', p],
    ['Receptionist', 'Since before I was born, he tells me. He tells everybody.', FNOTE.clerk],
  ]);
  g.cam.fixed = null; p.locked = false;
  { // Through the door with the brass plate. (F at the door does it too.)
    const at = roomSpot(FNOTE, -5.4, -3.7), inOffice = () => p.pos.z < FNOTE.Z - 6;
    g.hud.objective('Find the door marked <b>H. FELD</b>, and go through.');
    const m = g.addMarker(at.x, at.z, 1.2);
    await g.until(() => near(p.pos, at, 1.3) || inOffice());
    g.removeMarker(m); g.hud.objective();
    if (!inOffice()) { p.locked = true; await fade(g, 1, 0.35); g.sfx?.door(); p.pos.set(OFFICE.inside.x, 0, OFFICE.inside.z + 1); p.heading = g.cam.yaw = NORTH; await fade(g, 0, 0.35); p.locked = false; }
  }
  await reach(g, roomSpot(OFFICE, 0.5, -0.2), 'Find <b>Morty</b>. He is behind his desk.', { r: 1.3, how: 'foot' });
  p.locked = true;
  p.pos.set(OFFICE.X + 0.5, 0, OFFICE.Z - 0.2); p.heading = NORTH;
  g.cam.fixed = inRoom(OFFICE, [-2.8, 1.1], [1.4, -2.5], 1.6, 1.1).cam;
  await talk(g, [
    [HESH, 'Sit, stand, as you like. Your Doyle works for a health plan, yes? He approves the claims. He signs, they pay.', hesh],
    [TONY, "He can't cover ten grand. With the vig he's into us for twice that.", p],
    [HESH, "He doesn't pay. His company pays. We open a clinic on paper. Scans that never happen, billed to his desk.", hesh],
    [PUSSY, "He's gonna say no. He's scared of his own boss.", pussy],
    [HESH, 'Then we explain it to him somewhere with a view.', hesh],
  ]);
  // All three, out on the pavement.
  await fade(g, 1, 0.6);
  g.sfx?.door();
  for (const h of fdoor.hide || []) h.group.visible = true;
  p.inside = null;
  { const o = fdoor.outside, fx = Math.sin(o.h), fz = Math.cos(o.h);
    p.pos.set(o.x, 0, o.z); p.heading = g.cam.yaw = o.h;
    for (const [who, r] of [[hesh, 1.1], [pussy, -1.1]]) { const x = o.x - fx * 0.6 + fz * r, z = o.z - fz * 0.6 - fx * r; who.set('idle'); who.group.position.set(x, groundAt(x, z), z); who.group.rotation.y = o.h; } }
  g.cam.fixed = null;
  await fade(g, 0, 0.6);
  p.locked = false;
  const a = follower(g, hesh), b = follower(g, pussy, { lead: a });
  // Doyle is on Seaview Drive already, talking to a man about a horse.
  const alex = actor(g, 'mahaffey', ocean.chris, WEST, 'talk'), tout = extraAt(g, spot(ocean.chris, -1.3, 0.3), EAST, 'idle', { shirt: 0xd9c7a0, pants: 0x4a3324, hair: 0x8d8a8e, hairStyle: 'balding', bulk: 1.1, age: 0.5 });
  g.hud.objective('Get in the <b>car</b> with Morty and Mo.');
  await g.until(() => p.car);
  await reach(g, ocean.marker, 'Pick up <b>Doyle</b> on Seaview Drive.', { how: 'car' });

  p.locked = true;
  if (p.car) p.car.speed = 0;
  { // He sees whose car it is, and remembers somewhere else he has to be.
    const pos = alex.group.position, away = toward(p.pos, pos), t0 = g.time;
    alex.set('walk', 1.25); alex.group.rotation.y = away;
    g.updaters.push(dt => { if (g.time - t0 > 2.1 || !g.tracked.has(alex.group)) return false; pos.x += Math.sin(away) * 2.3 * dt; pos.z += Math.cos(away) * 2.3 * dt; pushOut(pos, 0.4); pos.y = groundAt(pos.x, pos.z); return true; });
    await say(g, PUSSY, 'Alex! Alex. Do not make me get out of this car.', 2.4);
    alex.set('idle'); alex.group.rotation.y = toward(pos, p.pos);
    g.untrack(tout.group);
  }
  await talk(g, [
    [DEBTOR, 'Nico! I was just coming to see you, I swear. I got two hundred on me.', alex],
    [PUSSY, "Keep it. Get in the car, Alex. We're going for a walk."],
  ]);
  const c = follower(g, alex, { lead: b });
  p.locked = false;
  // The pier has its evening on it before they come: a man fishing off the end, gulls along the rail.
  const E = pier.end, deckY = groundAt(E.x, E.z);
  const angler = extraAt(g, spot(E, 2.6, -1.95), NORTH, 'idle', { shirt: 0x5a6a4a, sleeves: 'long', pants: 0x4a4652, hair: 0x8d8a8e, hat: 'cap', hatColor: 0x2f5a3f, bulk: 1.05, age: 0.6 });
  { const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, 2.6, 4).translate(0, 1.3, 0), new THREE.MeshLambertMaterial({ color: 0x3a2a1c })); rod.rotation.x = 0.9; rod.position.set(0.2, 0.9, 0.2); angler.group.add(rod); }
  const gulls = [0.4, 1.3, 2.1, 3.4].map((dz, k) => {
    const grp = new THREE.Group(), white = new THREE.MeshLambertMaterial({ color: 0xf4f4f0 }), grey = new THREE.MeshLambertMaterial({ color: 0x9aa0a8 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6).scale(1, 0.9, 1.7), white), head = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), white), beak = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.07, 4).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xf2c230 }));
    head.position.set(0, 0.1, 0.16); beak.position.set(0, 0.09, 0.24);
    const wings = [-1, 1].map(sd => { const w = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.015, 0.16).translate(sd * 0.21, 0, 0), grey); w.position.set(sd * 0.05, 0.04, 0); w.rotation.z = sd * 1.3; grp.add(w); return w; });
    grp.add(body, head, beak);
    grp.position.set(E.x + 5, deckY + 1.12, E.z - 2 + dz); grp.rotation.y = EAST + (k - 1.5) * 0.5;
    g.track(grp);
    return { grp, wings, k };
  });
  await reach(g, pier.start, 'Drive to the <b>pier</b>.', { how: 'car' });
  g.hud.objective('Walk Doyle to the <b>end of the pier</b>.');
  const m = g.addMarker(E.x, E.z, 2.4);
  let flown = 0, packed = false;
  g.updaters.push(dt => { // the birds go up when the four of them are close; the man with the rod decides he has caught enough
    if (gulls.every(gl => !gl.grp.parent)) return false;
    const d = Math.hypot(p.pos.x - E.x - 5, p.pos.z - E.z);
    if (!flown && d < 13) flown = g.time;
    if (!packed && d < 22 && g.tracked.has(angler.group)) { packed = true; mill(g, angler, [spot(E, -14, -1.6), spot(pier.start, 4, -1.4), spot(pier.start, -14, -3)], { pace: 1.5 }); g.wait(34).then(() => g.untrack(angler.group)).catch(() => {}); }
    if (flown) for (const { grp, wings, k } of gulls) {
      const t = g.time - flown - k * 0.25; if (t < 0 || !grp.parent) continue;
      grp.position.x += (2.2 + k * 0.4) * dt; grp.position.y += (1.5 - Math.min(1.2, t * 0.2)) * dt; grp.position.z += Math.sin(t * 0.8 + k) * 1.6 * dt; grp.rotation.y = EAST + Math.sin(t * 0.8 + k) * 0.6;
      for (const [n, w] of wings.entries()) w.rotation.z = (n ? 1 : -1) * Math.sin(g.time * 13 + k) * 0.75;
      if (t > 9) g.untrack(grp);
    }
    return true;
  });
  let atEnd = 0, inCar = false;
  await g.until(() => { // he is at the end and Doyle is still on the way: after six seconds Doyle is there (he used to be caught on the rail for good)
    if (!!p.car !== inCar) { inCar = !!p.car; g.hud.objective(inCar ? 'Walk Doyle to the <b>end of the pier</b>: on foot. Get out of the car here.' : 'Walk Doyle to the <b>end of the pier</b>.'); } // (driven up the pier, nothing said to leave the car: a player could sit there for good)
    if (p.car || !near(p.pos, m, 3)) { atEnd = g.time; return false; }
    if (near(c.pos, m, 10)) return true;
    if (g.time - atEnd > 6) { c.pos.set(m.x - 2, 0, m.z + 1); pushOut(c.pos, 0.4); return true; }
    return false;
  });
  g.removeMarker(m);
  g.hud.objective();

  p.locked = true;
  const stand = (who, dx, dz, heading) => { who.group.position.set(E.x + dx, groundAt(E.x + dx, E.z + dz), E.z + dz); who.group.rotation.set(0, heading, 0); who.set('idle'); };
  // A slow step: somebody moves a little way while the talk goes on.
  const drift = (who, dx, dz, secs, state = 'walk') => { const pos = who.group.position, x0 = pos.x, z0 = pos.z, t0 = g.time; who.set(state, 0.7); g.updaters.push(() => { const k = Math.min(1, (g.time - t0) / secs); pos.x = x0 + dx * k; pos.z = z0 + dz * k; if (k >= 1) who.set('idle'); return k < 1 && g.tracked.has(who.group); }); };
  await cut(g, () => {
    for (const f of [a, b, c]) f.stay = true;
    stand(alex, 3.3, 0, WEST); stand(pussy, 1.4, -1.4, EAST); stand(hesh, 0.8, 1.6, EAST);
    p.pos.set(E.x - 0.4, 0, E.z); p.heading = EAST;
    g.cam.fixed = { pos: new THREE.Vector3(E.x - 2.5, deckY + 1.7, E.z + 6.5), look: new THREE.Vector3(E.x + 2.6, deckY + 1.2, E.z) };
  }, 0.6);
  drift(alex, 1.1, 0.2, 2.6, 'talk');                    // he backs away until the rail is in the small of his back
  await talk(g, [
    [DEBTOR, "Guys. Come on. I can't swim. You know I can't swim.", alex],
  ]);
  drift(pussy, 1.5, 0.9, 1.6);
  await talk(g, [
    [PUSSY, "Nobody's swimming. Long way down, though, when the tide's out.", pussy],
    [DEBTOR, "I'm not signing anything! You can't make me!", alex],
    [PUSSY, 'Nico. Explain it to him.', pussy],
  ]);
  const soft = g.addNpc(alex, { health: 100, cash: 0, stays: true });
  soft.die = () => { soft.health = 1; };
  const arrow = quarry(g, soft);
  fistsOnly(g, true);
  g.cam.fixed = null;
  p.locked = false;
  g.hud.objective('<b>Rough him up</b> until he listens. &nbsp; <b>Click</b> or <b>E</b>.');
  await g.until(() => soft.health < 40);
  arrow();
  g.hud.objective();
  g.removeNpc(alex);
  fistsOnly(g, false);
  p.locked = true;
  p.heading = toward(p.pos, alex.group.position);
  alex.group.rotation.y = toward(alex.group.position, p.pos);
  frame(g, p.pos, alex.group.position, { dist: 4.2 });
  await talk(g, [
    [DEBTOR, 'Okay! Okay. Jesus. I was listening.', alex],
    [HESH, "Alex. You have a sickness, the gambling. We're your friends, so we found a way for you to pay that costs you nothing.", hesh],
    [DEBTOR, "Phony claims? That's fraud. I could go to prison!", alex],
    [PUSSY, 'He is still doing sums. Show him the view, T.', pussy],
  ]);
  // Over the rail: Nico has him by the belt, and the camera is out over the water looking back at all four of them.
  await cut(g, () => {
    stand(alex, 4.72, -0.2, EAST); alex.group.position.y = deckY + 0.16; alex.group.rotation.x = 0.7; alex.set('talk');
    p.pos.set(E.x + 3.9, 0, E.z - 0.62); p.heading = EAST + 0.25;
    stand(pussy, 3.95, 1.0, EAST - 0.6); stand(hesh, 2.3, 1.95, EAST - 0.25);
    g.cam.fixed = { pos: new THREE.Vector3(E.x + 9.4, deckY + 1.25, E.z - 2.8), look: new THREE.Vector3(E.x + 4.2, deckY + 1.4, E.z - 0.1) };
  }, 0.5);
  { let held = 0, last = g.time, said = 0;
    const yell = ['I am listening! I am LISTENING!', 'There are rocks! Nico, there are rocks down there!', 'My glasses! My glasses went in!'];
    await g.until(() => {
      const dt = Math.min(0.1, g.time - last); last = g.time;
      held = g.keys.KeyF ? held + dt : Math.max(0, held - dt * 0.35);
      if (g.consume('KeyF')) held += 0.5; // a tap counts too (a phone's Use button is tapped more often than held), holding still works
      alex.group.rotation.x = 0.7 + Math.min(1, held / 3.2) * 0.55 + Math.sin(g.time * 9) * 0.02 * held;
      alex.group.position.y = deckY + 0.16 + Math.min(1, held / 3.2) * 0.2;
      if (said < 3 && held > 0.5 + said * 0.95) { say(g, DEBTOR, yell[said], 1.7).catch(() => {}); said++; }
      const pips = Math.min(8, Math.floor(held / 3.2 * 8));
      g.hud.objective(`Tip him out over the rail: press <b>F</b> and hold it. &nbsp; <b>${'▮'.repeat(pips)}${'▯'.repeat(8 - pips)}</b>`);
      return held >= 3.2;
    });
    g.hud.objective(); }
  await talk(g, [
    [TONY, 'Look down. Now look at me. Which one scares you more?', p],
    [DEBTOR, "...Okay. Okay! Send the paperwork. I'll sign whatever comes across my desk. Pull me up!", alex],
  ]);
  await cut(g, () => {
    stand(alex, 3.6, -0.1, WEST); alex.set('kneel');
    p.pos.set(E.x + 2.4, 0, E.z - 0.5); p.heading = EAST;
    frame(g, p.pos, alex.group.position, { dist: 4.6, side: -1 });
  }, 0.4);
  await talk(g, [
    [HESH, 'A sensible man. Mazel tov. Somebody find him his glasses.', hesh],
  ]);
  for (const gl of gulls) g.untrack(gl.grp);
  if (g.tracked.has(angler.group)) g.untrack(angler.group);
  await cut(g, () => {
    for (const f of [a, b, c]) f.on = false;
    dismiss(g, hesh, pussy, alex);
    g.cam.fixed = null;
    g.cam.yaw = WEST;
  });
  p.locked = false;
  await passed(g, '$5,000', 5000);
}

// Somebody with somewhere to be: walks (or runs) a loop of points for as long as he is in the scene. What it returns stops him.
export function mill(g, who, pts, { pace = 1.4, pause = 0, run = false } = {}) {
  let k = 0, hold = 0, on = true;
  const pos = who.group.position, gait = run ? 'run' : 'walk';
  g.updaters.push(dt => {
    if (!on || !g.tracked.has(who.group)) return false;
    if (hold > 0) { hold -= dt; return true; }
    const to = pts[k], dx = to.x - pos.x, dz = to.z - pos.z, d = Math.hypot(dx, dz);
    if (d < 0.25) { k = (k + 1) % pts.length; if (pause) { hold = pause * (0.6 + Math.random() * 0.8); who.set(to.state || 'idle'); if (to.h !== undefined) who.group.rotation.y = to.h; } return true; }
    const step = Math.min(pace * dt, d);
    pos.x += dx / d * step; pos.z += dz / d * step; pos.y = groundAt(pos.x, pos.z);
    who.group.rotation.y = Math.atan2(dx, dz);
    if (who.state !== gait) who.set(gait, run ? 1 : pace / 1.5);
    return true;
  });
  return () => { on = false; };
}
// A garden dressed for a thirteenth birthday: balloons, the banner, presents, the cake, paper cups. Returns what clears it away.
function partyDress(g) {
  const { home } = g.places, P = home.patio, y = groundAt(P.x, P.z), things = [], at = (dx, dz) => ({ x: P.x + dx, z: P.z + dz });
  const add = m => { things.push(m); return g.track(m); };
  const box = (hex, w, h, d, x, yy, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: hex })); m.position.set(x, yy + h / 2, z); return add(m); };
  const COL = [0xd8342c, 0xffe066, 0x49e0d0, 0xff5fd2, 0x2f56c8, 0xff8a30, 0x8a5cff];
  const bobs = [];
  const balloons = (x, z, h = 2.1, n = 3) => {
    for (let k = 0; k < n; k++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8).scale(1, 1.22, 1), new THREE.MeshLambertMaterial({ color: COL[(k + Math.round(x * 3)) % 7] }));
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 1, 3), new THREE.MeshBasicMaterial({ color: 0xf4f4f0 }));
      add(b); add(s); bobs.push({ b, s, x: x + (k - (n - 1) / 2) * 0.24, z: z + (k % 2) * 0.16, y0: groundAt(x, z) + h + (k % 2) * 0.28, y1: groundAt(x, z) + h - 1.1, ph: k * 1.9 + x });
    }
  };
  g.updaters.push(() => { if (!things.length) return false; for (const o of bobs) { const sw = Math.sin(g.time * 1.3 + o.ph) * 0.07; o.b.position.set(o.x + sw, o.y0 + Math.sin(g.time * 0.9 + o.ph) * 0.04, o.z + sw * 0.5); o.s.position.set(o.x + sw / 2, (o.y0 + o.y1) / 2 - 0.12, o.z + sw / 4); o.s.scale.y = o.y0 - o.y1; } return true; });
  for (const [dx, dz] of [[-5, 3.6], [7, 3.6], [2.1, -5.3], [7.1, -5.3], [-4.6, 3.5], [-13, 24.3], [-18.3, 23], [10.5, 8], [10.5, 14], [24.4, 6.6]]) balloons(P.x + dx, P.z + dz, dz === 3.6 ? 3.3 : 2.2);
  // HAPPY BIRTHDAY, strung between the posts of the lights.
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const x2 = c.getContext('2d');
  x2.fillStyle = '#f4f4f0'; x2.fillRect(0, 0, 1024, 128); for (let k = 0; k < 16; k++) { x2.fillStyle = ['#d8342c', '#ffe066', '#49e0d0', '#ff5fd2'][k % 4]; x2.beginPath(); x2.moveTo(k * 64, 0); x2.lineTo(k * 64 + 64, 0); x2.lineTo(k * 64 + 32, 26); x2.fill(); }
  x2.fillStyle = '#2f56c8'; x2.font = 'bold 76px "Bebas Neue", Impact, sans-serif'; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.fillText('HAPPY  BIRTHDAY  A.J.  ·  13', 512, 78);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  for (const turn of [0, Math.PI]) { const banner = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 0.8), new THREE.MeshBasicMaterial({ map: tex })); banner.position.set(P.x + 1, y + 2.3, P.z + 3.62 + (turn ? -0.01 : 0.01)); banner.rotation.y = turn; add(banner); } // read the right way round from the house and from the lawn
  // The presents, on their own table; the cake, on the long one; cups and plates; a bowl of something orange.
  const gt = at(-5.6, 3.0);
  box(0xf4f4f0, 1.7, 0.03, 0.8, gt.x, y + 0.72, gt.z); for (const [dx, dz] of [[-0.75, -0.3], [0.75, -0.3], [-0.75, 0.3], [0.75, 0.3]]) box(0x8a8d96, 0.04, 0.72, 0.04, gt.x + dx, y, gt.z + dz);
  [[-0.55, 0.36, 0.3, 0xd8342c, 0xffe066], [-0.1, 0.5, 0.22, 0x2f56c8, 0xf4f4f0], [0.4, 0.3, 0.4, 0x49e0d0, 0xff5fd2], [0.62, 0.22, 0.18, 0xffe066, 0xd8342c], [-0.3, 0.2, 0.14, 0x8a5cff, 0xffe066]].forEach(([dx, w, h, hex, rib], k) => {
    const yy = y + 0.75 + (k === 4 ? 0.22 : 0); box(hex, w, h, w * 0.8, gt.x + dx, yy, gt.z + (k % 2) * 0.1 - 0.05); box(rib, w + 0.01, h + 0.01, 0.04, gt.x + dx, yy, gt.z + (k % 2) * 0.1 - 0.05); box(rib, 0.04, h + 0.012, w * 0.8 + 0.01, gt.x + dx, yy, gt.z + (k % 2) * 0.1 - 0.05);
  });
  const ck = at(5.6, -4.1); // on the long table under the pergola
  const tier = (r, h, yy, hex) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), new THREE.MeshLambertMaterial({ color: hex })); m.position.set(ck.x, yy + h / 2, ck.z); add(m); };
  tier(0.36, 0.02, y + 0.86, 0xc9cbd2); tier(0.3, 0.14, y + 0.88, 0xf4f4f0); tier(0.31, 0.03, y + 0.92, 0x2f56c8);
  for (let k = 0; k < 13; k++) { const a = k / 13 * Math.PI * 2; const cnd = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.09, 4), new THREE.MeshBasicMaterial({ color: COL[k % 7] })); cnd.position.set(ck.x + Math.sin(a) * 0.22, y + 1.065, ck.z + Math.cos(a) * 0.22); add(cnd); const fl = new THREE.Mesh(new THREE.SphereGeometry(0.014, 5, 4), new THREE.MeshBasicMaterial({ color: 0xffd060 })); fl.position.set(cnd.position.x, y + 1.125, cnd.position.z); add(fl); }
  for (let k = 0; k < 10; k++) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.1, 8), new THREE.MeshLambertMaterial({ color: k % 2 ? 0xd8342c : 0x2f56c8 })); cup.position.set(P.x + 3.2 + (k % 5) * 0.14, y + 0.91, P.z - 3.85 - Math.floor(k / 5) * 0.14); add(cup); }
  for (let k = 0; k < 5; k++) box(0xf4f4f0, 0.24, 0.006, 0.24, P.x + 6.4, y + 0.86 + k * 0.007, P.z - 4.1);
  // Folding chairs out on the lawn, a few already taken; a ball; a water gun somebody will regret.
  const seats = [[-7.6, 9.6, 0.4], [-6.3, 10.4, -0.3], [-1.4, 9.2, 2.6], [0, 9.6, -2.8]].map(([dx, dz, h]) => {
    const s = at(dx, dz); const grp = new THREE.Group(), mat = new THREE.MeshLambertMaterial({ color: 0xf4f4f0 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.04, 0.44), mat); seat.position.y = 0.44; const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.42, 0.04), mat); back.position.set(0, 0.72, -0.22); grp.add(seat, back);
    for (const [fx, fz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.44, 4), mat); leg.position.set(fx, 0.22, fz); grp.add(leg); }
    grp.position.set(s.x, groundAt(s.x, s.z), s.z); grp.rotation.y = h; add(grp); return { ...s, h };
  });
  { const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshLambertMaterial({ color: 0xf4f4f0 })); m.position.set(P.x - 9, y + 0.2, P.z + 7); add(m); box(0x49e0d0, 0.3, 0.1, 0.06, P.x + 6.6, y + 0.1, P.z + 9.5); }
  return { seats, clear: () => { for (const m of things) g.untrack(m); things.length = 0; } };
}

// The same garden on a night when the tickets were two hundred dollars: round tables in white cloths with a candle on
// each, the board that says how much has been raised, a banner, the buffet under the pergola. Returns the seats at the
// tables and what clears it all away.
function benefitDress(g) {
  const { home } = g.places, P = home.patio, y = groundAt(P.x, P.z), things = [], at = (dx, dz) => ({ x: P.x + dx, z: P.z + dz });
  const add = m => { things.push(m); return g.track(m); };
  const mesh = (geo, hex, x, yy, z, glow) => { const m = new THREE.Mesh(geo, glow ? new THREE.MeshBasicMaterial({ color: hex }) : new THREE.MeshLambertMaterial({ color: hex })); m.position.set(x, yy, z); return add(m); };
  const seats = [];
  for (const [dx, dz] of [[-6.4, 9.6], [-2.6, 11.4], [1.8, 11.8], [-10.6, 6.6]]) { // (clear of the fountain)
    const t = at(dx, dz), ty = groundAt(t.x, t.z);
    mesh(new THREE.CylinderGeometry(0.78, 0.86, 0.74, 18), 0xf4f4f0, t.x, ty + 0.37, t.z); mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.012, 14), 0x8a1c2a, t.x, ty + 0.75, t.z);
    mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.16, 8), 0xcfe8ff, t.x, ty + 0.83, t.z); mesh(new THREE.SphereGeometry(0.03, 6, 5), 0xffd060, t.x, ty + 0.93, t.z, true);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.6, sx = t.x + Math.sin(a) * 1.25, sz = t.z + Math.cos(a) * 1.25, grp = new THREE.Group(), mat = new THREE.MeshLambertMaterial({ color: 0xf4f4f0 });
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.04, 0.44), mat); seat.position.y = 0.44; const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.04), mat); back.position.set(0, 0.72, -0.22); grp.add(seat, back);
      for (const [fx, fz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.44, 4), mat); leg.position.set(fx, 0.22, fz); grp.add(leg); }
      grp.position.set(sx, ty, sz); grp.rotation.y = a + Math.PI; add(grp); seats.push({ x: sx, z: sz, h: a + Math.PI });
      mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.012, 12), 0xf4f4f0, t.x + Math.sin(a) * 0.5, ty + 0.76, t.z + Math.cos(a) * 0.5); mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.12, 6), 0xcfe8ff, t.x + Math.sin(a + 0.4) * 0.5, ty + 0.81, t.z + Math.cos(a + 0.4) * 0.5); }
  }
  // The banner, and the board with the thermometer on it.
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const x2 = c.getContext('2d');
  x2.fillStyle = '#1f3a5a'; x2.fillRect(0, 0, 1024, 128); x2.strokeStyle = '#d9b25a'; x2.lineWidth = 6; x2.strokeRect(8, 8, 1008, 112);
  x2.fillStyle = '#f4f0e0'; x2.font = 'bold 58px "Bebas Neue", Impact, sans-serif'; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.fillText('VICE GENERAL  ·  PEDIATRIC WING BENEFIT', 512, 68);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  for (const turn of [0, Math.PI]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 0.82), new THREE.MeshBasicMaterial({ map: tex })); b.position.set(P.x + 1, y + 2.3, P.z + 3.62 + (turn ? -0.01 : 0.01)); b.rotation.y = turn; add(b); }
  const eb = at(-6.2, 1.4);
  mesh(new THREE.BoxGeometry(0.9, 1.3, 0.04), 0xf4f4f0, eb.x, y + 1.35, eb.z).rotation.y = 0.5; for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.9, 4), 0x8a6a44, eb.x + s * 0.3, y + 0.95, eb.z + s * 0.16);
  { const th = mesh(new THREE.BoxGeometry(0.14, 0.7, 0.05), 0xd8342c, eb.x + 0.02, y + 1.2, eb.z + 0.03); th.rotation.y = 0.5; const top = mesh(new THREE.BoxGeometry(0.14, 0.3, 0.05), 0xe9e2cf, eb.x + 0.02, y + 1.7, eb.z + 0.03); top.rotation.y = 0.5; }
  // The buffet, on the long table: three dishes kept hot, the plates, bread, and a queue forming.
  const bt = at(4.6, -4.1);
  for (let k = 0; k < 3; k++) { mesh(new THREE.BoxGeometry(0.6, 0.16, 0.4), 0xc9cbd2, bt.x - 1.2 + k * 0.9, y + 0.95, bt.z); mesh(new THREE.BoxGeometry(0.52, 0.03, 0.32), [0xd8703a, 0xe9d9a8, 0x8a3a22][k], bt.x - 1.2 + k * 0.9, y + 1.04, bt.z); mesh(new THREE.BoxGeometry(0.2, 0.03, 0.14), 0x4f8cff, bt.x - 1.2 + k * 0.9, y + 0.86, bt.z, true); }
  for (let k = 0; k < 8; k++) mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.012, 12), 0xf4f4f0, bt.x + 1.7, y + 0.87 + k * 0.014, bt.z);
  mesh(new THREE.BoxGeometry(0.4, 0.1, 0.26), 0xc79a6a, bt.x - 1.9, y + 0.92, bt.z);
  // Wine at the top of the drive, where the van was unloaded; flowers either side of the path.
  const w = spot(home.drive, 4.2, -3.6), crates = [];
  for (let k = 0; k < 4; k++) crates.push(mesh(new THREE.BoxGeometry(0.5, 0.32, 0.36), 0x8a6a44, w.x + (k % 2) * 0.56, groundAt(w.x, w.z) + 0.16 + Math.floor(k / 2) * 0.33, w.z));
  for (const [dx, dz] of [[-2.2, -3.2], [0.2, -3.2], [-2.2, -0.2], [0.2, -0.2]]) { const f = at(dx, dz); mesh(new THREE.CylinderGeometry(0.14, 0.1, 0.4, 8), 0xf4f4f0, f.x, y + 0.2, f.z); for (let k = 0; k < 5; k++) mesh(new THREE.SphereGeometry(0.08, 6, 5), [0xf4f4f0, 0xffe066, 0xff8ad8][k % 3], f.x + Math.sin(k * 1.3) * 0.1, y + 0.5 + (k % 2) * 0.08, f.z + Math.cos(k * 1.3) * 0.1); }
  return { seats, crates, clear: () => { for (const m of things) g.untrack(m); things.length = 0; } };
}

// ---------- 8. The Party ----------
// Benny's birthday, the second attempt. Everyone comes, including the two people who should not be talking.

async function theParty(g) {
  const { home, houseRoom, melfi, house2 } = g.places, p = g.player, K = kitchen(g), front = g.places.doors.find(d => d.name === 'home'), back = g.places.doors.find(d => d.name === 'the back door');
  const cast = {}, crowd = [];
  let cake = null;

  // He wakes upstairs in his own bed. The garden is already full: everything out there is in place before he comes down.
  p.locked = true;
  await fade(g, 1, 0.8);
  await paintCast(g, ['carmela', 'aj', 'meadow', 'pussy', 'silvio', 'paulie', 'hesh', 'artie', 'christopher', 'hunter']);
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  g.tonyCar.pos.set(home.car.x, 0, home.car.z); g.tonyCar.heading = home.car.h; g.tonyCar.speed = 0;
  g.setNight(0);
  const at = (dx, dz) => spot(home.patio, dx, dz);
  cast.carmela = actor(g, 'carmela', at(2.2, 2.8), WEST);
  cast.aj = actor(g, 'aj', spot(home.pool, -1.4, 3.5), NORTH);
  cast.meadow = actor(g, 'meadow', spot(home.pool, -1.8, 5.2), NORTH, 'talk');
  cast.pussy = actor(g, 'pussy', at(-5, 0), EAST, 'talk');
  cast.silvio = actor(g, 'silvio', at(-3.4, -0.8), WEST);
  cast.paulie = actor(g, 'paulie', at(-3.8, 1.2), WEST, 'talk');
  cast.hesh = actor(g, 'hesh', at(-1, 6.5), EAST);
  cast.artie = actor(g, 'artie', at(1, 7), WEST, 'talk');
  cast.chris = actor(g, 'christopher', spot(home.drive, 5, 5), SOUTH);
  const dress = partyDress(g);
  { // Everybody else: neighbours on the folding chairs, people at the cabana, a couple under the umbrella, children who will not stop running
    const folks = Array.from({ length: dress.seats.length + 3 }, () => randomPedLook());
    const guest = (where, h, state, look = folks.pop()) => { const who = extraAt(g, where, h, state, look); crowd.push(who); return who; };
    const KID = [{ shirt: 0xd8342c, tee: true, pants: 0x3b6ea8, hair: 0x3a2a1c, height: 0.7, head: 1.26 }, { shirt: 0xffe066, tee: true, pants: 0x23232b, hair: 0x111111, height: 0.66, head: 1.28, dark: true }, { body: 'female', shirt: 0xff8ad8, tee: true, pants: 0xf4f4f0, hair: 0xd9b25a, hairMesh: 'long', height: 0.68, head: 1.24 }];
    const BAR = { shirt: 0xf4f4f0, sleeves: 'long', tucked: true, pants: 0x23232b, hair: 0x2b1b12, hairMesh: 'parted' }, SHADE = { body: 'female', shirt: 0xff8a5c, tee: true, pants: 0xf4f4f0, hair: 0x2a1a14, hairMesh: 'long' };
    const CABANA = { body: 'female', shirt: 0x49e0d0, tee: true, pants: 0x23232b, hair: 0xb5392a, hairMesh: 'long' }, TRAY = { body: 'female', shirt: 0x16161c, sleeves: 'long', pants: 0x16161c, hair: 0x111111, hairMesh: 'long' };
    await paintCast(g, [...KID, BAR, SHADE, CABANA, TRAY, ...folks]);
    const fo = g.places.fountain, ring = k => Array.from({ length: 8 }, (_, n) => { const a = (n + k) * Math.PI / 4; return { x: fo.x + Math.sin(a) * 3.3, z: fo.z + Math.cos(a) * 3.3 }; });
    KID.forEach((look, k) => { const kid = guest(ring(k * 3)[0], 0, 'run', look); mill(g, kid, ring(k * 3), { pace: 3.4 + k * 0.3, run: true }); });
    dress.seats.forEach((st, k) => { if (k !== 2) guest({ x: st.x, z: st.z }, st.h, 'sit'); });
    guest(at(27.6, 8.5), WEST, 'idle', BAR);       // the man they hired for the bar
    guest(at(24.5, 7.5), EAST, 'talk'); guest(at(24.5, 9.6), EAST, 'idle');
    guest(at(18.25, 18.5), EAST, 'sit'); guest(at(20.15, 18.5), WEST, 'sit', SHADE);
    guest(at(-6.2, 13), EAST, 'talk'); guest(at(-4.9, 13.3), WEST, 'idle', CABANA);
    crowd.push(actor(g, 'hunter', spot(home.pool, -1, 6.6), NORTH));
    // And a girl with a tray, round and round: the table, the pool, the lawn, the table.
    const tray = guest(at(3, -2.6), 0, 'walk', TRAY);
    mill(g, tray, [at(3, -2.6), at(-2.6, 2.6), at(-4, 9), at(3, 9.6), spot(home.pool, -1.2, 1), at(6.2, 4)], { pace: 1.3, pause: 2.2 });
  }
  for (const a of houseRoom.ambient) a.group.visible = false;   // Gina is out in the garden with everybody else
  p.inside = front;
  p.pos.set(house2.bedside.x, 0, house2.bedside.z); p.heading = g.cam.yaw = EAST; g.cam.pitch = 0.22;
  g.cam.fixed = null;
  g.hud.card('Birthday Cake', "Benny's birthday, take two");
  await fade(g, 0, 1.2);
  await say(g, '', 'Saturday. He had lain down for ten minutes at noon. It was a quarter to two now, and there were voices in the garden.');
  await say(g, CARMELA, "Nicholas! People are here! Your son's party. Again. Try to stay on your feet for this one.");
  g.hud.card();
  p.locked = false;
  g.setCheckpoint?.();
  // Out of the bedroom, along the landing, and down his own stairs.
  await reach(g, house2.stairTop, 'Find the <b>stairs</b>: out of the bedroom door, and along the landing to the end.', { r: 1.3, how: 'foot' });
  await reach(g, house2.stairFoot, 'Go down. Find the <b>kitchen</b>.', { r: 1.3, how: 'foot' });
  // The kitchen: Gina has left the tray where he cannot miss it.
  const tray = new THREE.Group();
  { const steel = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.03, 0.4), new THREE.MeshLambertMaterial({ color: 0xc9cbd2 })); tray.add(steel);
    for (let k = 0; k < 8; k++) { const sg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.2, 6).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xc8705a })); sg.position.set(-0.14 + (k % 2) * 0.26, 0.04, -0.14 + Math.floor(k / 2) * 0.09); tray.add(sg); } }
  tray.position.set(K.X - 4, K.Y + 0.98, K.Z - 1.1); g.track(tray);
  await reach(g, roomSpot(K, -4, 0.25), 'Find the tray of <b>sausage</b> on the kitchen island.', { r: 1.2, how: 'foot' });
  p.locked = true; p.heading = NORTH;
  await say(g, TONY, 'Eight pounds of sweet, eight of hot. For thirteen-year-olds.', 2.8);
  await handover(g, null, { from: { x: tray.position.x, y: tray.position.y, z: tray.position.z }, hex: 0xc9cbd2, sound: false });
  g.untrack(tray);
  p.locked = false;
  await walkOut(g, houseRoom, 'Go out to the <b>garden</b>: the front door.');
  if (!back) for (const a of houseRoom.ambient) a.group.visible = true;
  p.locked = true;
  shot(g, spot(front.outside, -3, -0.2), at(1, 4), 2.2, 1.2);       // the whole garden, from the step
  await say(g, '', 'Balloons on the mailbox. Sixty people. A man he had never seen was running his bar.', 3.4);
  g.cam.fixed = null;
  p.locked = false;

  await reach(g, home.grill, 'Take over at the <b>grill</b>.', { r: 1.4, how: 'foot' });
  p.locked = true; p.heading = NORTH;
  p.pos.set(home.grill.x, 0, home.grill.z);
  await say(g, PAULIE, 'There he is. Sleeping Beauty. I been turning these for you, T, they are a little ahead of schedule.', 3.4);
  p.locked = false;
  await shovel(g, 1, 1, 'Turn the sausage', null, null, false);
  p.locked = true;
  frame(g, p.pos, cast.aj.group.position, { dist: 5.2 });
  await talk(g, [
    [TONY, 'Who wants sausage? Benny! Thirteen years old. Come here.', p],
    [AJ, "Is Grandma coming? She said she's not coming. So that means she's coming, right?", cast.aj],
    [TONY, "That's exactly what it means.", p],
  ]);
  g.cam.fixed = null;
  p.locked = false;

  // Gina goes in to light the candles. What he has to tell her is not for sixty people: he tells her in the kitchen.
  if (back) {
    cake = new THREE.Group();
    { const white = new THREE.MeshLambertMaterial({ color: 0xf4f0e6 }), pink = new THREE.MeshLambertMaterial({ color: 0xff8ad8 }), wax = new THREE.MeshLambertMaterial({ color: 0x49a0e0 });
      const t1 = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 16), white); t1.position.y = 0.07; const t2 = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 16), pink); t2.position.y = 0.19; cake.add(t1, t2);
      for (let k = 0; k < 13; k++) { const cd = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 4), wax), a = k * Math.PI * 2 / 13; cd.position.set(Math.sin(a) * 0.17, 0.17, Math.cos(a) * 0.17); cake.add(cd); } }
    cake.position.set(K.X - 3, K.Y + 0.95, K.Z - 1.5); g.track(cake);
    cast.carmela.group.position.set(K.X - 1.9, K.Y, K.Z - 1.5); cast.carmela.group.rotation.y = WEST;
    await say(g, CARMELA, 'The candles. Thirteen of them, and I cannot find the matches. Nico, come inside a minute.', 3);
    await reach(g, back.outside, 'Gina went in for the <b>cake</b>. Go <b>in</b> by the back door, by the pool.', { r: 1.8, how: 'foot' });
    await enter(g, houseRoom, back);
    await reach(g, houseRoom.living.arch, 'Gina is in the <b>kitchen</b>: walk through the living room.', { r: 1.4, how: 'foot' });
  }
  await reach(g, cast.carmela.group.position, back ? 'Talk to <b>Gina</b>, in the kitchen.' : 'Talk to <b>Gina</b>.', { r: 1.6, how: 'foot' });
  p.locked = true;
  approach(g, cast.carmela);
  frame(g, p.pos, cast.carmela.group.position, { dist: 4 });
  await talk(g, [
    [TONY, "Gina. That thing I been doing Thursdays. It's not what you think. I'm seeing a therapist. A psychiatrist.", p],
    [CARMELA, '...A psychiatrist. You.', cast.carmela],
    [TONY, 'And I take a pill for it. Nobody can know. Nobody.', p],
    [CARMELA, "I think that's wonderful. I think it's the bravest thing you've done in years.", cast.carmela],
    [TONY, "Brave. If it gets out, I'm dead. That's how brave.", p],
  ]);
  if (back) {
    await talk(g, [
      [CARMELA, 'Then it stays in this kitchen. Here. Matches. You carry it, I will sing.', cast.carmela],
    ]);
    g.cam.fixed = null; p.locked = false;
    let carrying = true;
    g.updaters.push(() => { if (!carrying) return false; cake.position.set(p.pos.x + Math.sin(p.heading) * 0.45, groundAt(p.pos.x, p.pos.z) + 1.05, p.pos.z + Math.cos(p.heading) * 0.45); return true; }); // in his two hands, out in front
    await reach(g, houseRoom.living.arch, 'Take the cake out by the <b>back door</b>: walk through the living room.', { r: 1.4, how: 'foot' });
    await walkOut(g, houseRoom, 'Take the cake out to the <b>garden</b>: the <b>back door</b>.', back);
    carrying = false;
    const table = at(4.2, -4.1);
    cake.position.set(table.x, groundAt(table.x, table.z) + 0.86, table.z);
    cast.carmela.group.position.set(table.x + 0.9, groundAt(table.x, table.z), table.z + 1); cast.carmela.group.rotation.y = toward(cast.carmela.group.position, table);
    for (const a of houseRoom.ambient) a.group.visible = true;
    p.locked = true;
    await say(g, '', 'Sixty people sang. Benny blew them out in one go and pretended not to be pleased.', 3.2);
  }
  g.cam.fixed = null;
  p.locked = false;

  await reach(g, cast.chris.group.position, 'Enzo is sulking by the drive. <b>Talk to him</b>.', { r: 1.7, how: 'foot' });
  p.locked = true;
  approach(g, cast.chris);
  frame(g, p.pos, cast.chris.group.position, { dist: 4 });
  await talk(g, [
    [TONY, "What's with the face? It's a party.", p],
    [CHRIS, "I took care of the Brandt thing. Bayfront is ours again. Not one word from you. Not a 'good job.'", cast.chris],
    [TONY, "You're right. I should've said something. That's my mother in me, I don't know how.", p],
    [CHRIS, "My cousin's girl works for a guy in Hollywood. She says I could sell my life story. Mob stuff, they eat it up.", cast.chris],
    [TONY, 'You want to write a movie? About this? Are you out of your mind?', p],
  ]);
  await punch(g, p, cast.chris);
  await talk(g, [
    [CHRIS, "No! I'm just saying. I'm frustrated, T.", cast.chris],
    [TONY, 'You did good on Bayfront. You are going to move up. But the Hollywood talk, you bury it deeper than Brandt.', p],
  ]);

  // Out at the kerb, a car pulls up.
  let car, junior, livia;
  await cut(g, () => {
    car = g.spawnCar(home.guest.x, home.guest.z, home.guest.h, 0xd9c7a0, 'sedan');
    junior = actor(g, 'junior', spot(home.guest, -1.6, -4.4), NORTH);
    livia = actor(g, 'livia', spot(home.guest, 0.6, -4.6), NORTH);
    shot(g, spot(home.guest, -2.6, -8), spot(home.guest, -0.5, -4.5), 2.05, 1.35); // over the hedge, from the garden
  });
  await talk(g, [
    [JUNIOR, "Look at him back there. King of the barbecue. He burned Gus's place to make a fool of me, you know.", junior],
    [RITA, "I don't know anything about that. He wants to put me in a home.", livia],
    [JUNIOR, 'Something may have to be done about your son, Rita.', junior],
  ]);
  await g.wait(1.6);
  await say(g, '', 'Rita looked at the hedge for a long moment. She did not say no.');

  await cut(g, () => {
    dismiss(g, junior, livia);
    g.removeCar(car);
    p.pos.set(home.pool.x, 0, home.pool.z); p.heading = EAST;
    g.cam.fixed = null; g.cam.yaw = EAST; g.cam.pitch = 0.2;
  });
  await say(g, TONY, 'Not one. Not even a feather.');
  await fade(g, 1, 1);
  await say(g, '', 'The last of them left at nine. On Thursday he had somewhere to be.');
  dismiss(g, ...Object.values(cast));
  for (const who of crowd) g.untrack(who.group);
  if (cake) g.untrack(cake);
  dress.clear();
  g.setNight(0);
  p.pos.set(home.wake.x, 0, home.wake.z); g.cam.yaw = p.heading = 0;
  await fade(g, 0, 1);
  await toMelfi(g);

  await therapy(g, [
    [TONY, 'I had a dream. A bird flew off with something of mine. Something I need. Never mind what.'],
    [MELFI, 'What kind of bird?'],
    [TONY, "A seagull, I don't know. Something off the water. ...A flamingo."],
    [MELFI, 'Those flamingos raised their young in your pool. They became a family. And then they left.'],
    [TONY, 'I was sad to see them go. Jesus. Look at this, now he cries.'],
    [TONY, "I'm afraid I'm gonna lose my family. Like I lost the flamingos. That's what I'm full of dread about. It's always with me."],
    [MELFI, 'What are you so afraid is going to happen?'],
    [TONY, "I don't know. ...But I'll be here next week."],
  ]);
  place(g, melfi.door, 0);
  g.cam.yaw = Math.PI * 0.75;
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode one complete', 2500);
}

// ==================== Episode two: 46 Long ====================

// ---------- 1. The Back Room ----------
// Thursday night at the Pelican: the week's money, the television, and the question nobody wants to ask about Leo.

async function backRoom(g) {
  const { bing } = g.places, p = g.player;

  g.hud.card('The Back Room', 'The Pink Pelican');
  await phone(g, PAULIE, "T. We're counting at the Pelican. Frankie's doing his voices again. Come save us.");
  g.hud.card();
  // On the way in: three envelopes that are late.
  await phone(g, SILVIO, 'Before you come in. Three envelopes did not turn up this week: the cafe, the auto body, the motor lodge. You are passing all three.');
  const { cafe, bodyshop, motel } = g.places;
  let runner = null, got = 0;
  // The people who owe are where they work, before he gets there.
  const at0 = between(cafe.kerb, cafe.door, 0.3), at1 = between(bodyshop.kerb, bodyshop.door, 0.3), at2 = spot(motel.kerb, -3, -6);
  await paintCast(g, [...OWE, COUPE_MAN], 0.4);
  const owner = extraAt(g, at0, toward(at0, cafe.kerb), 'idle', OWE[0]);
  const man = extraAt(g, at1, toward(at1, bodyshop.kerb), 'idle', OWE[1]);
  const clerk = extraAt(g, at2, toward(at2, motel.kerb), 'idle', OWE[2]);
  const meet = async who => { // he gets out; they have seen the car, and come over to it
    p.locked = true;
    if (p.car) { p.car.speed = 0; g.leaveCar(); }
    const pos = who.group.position;
    who.set('walk', 1);
    let last = g.time;
    const give = g.time + 6;                             // (held against a wall, he talks from where he stands: the scene does not wait on him)
    await g.until(() => {
      const dx = p.pos.x - pos.x, dz = p.pos.z - pos.z, d = Math.hypot(dx, dz), dt = Math.min(0.1, g.time - last);
      last = g.time;
      if (d < 1.9 || g.time > give) return true;
      const step = Math.min(2.6 * dt, d - 1.8);
      pos.x += dx / d * step; pos.z += dz / d * step; pushOut(pos, 0.35); pos.y = groundAt(pos.x, pos.z);
      who.group.rotation.y = Math.atan2(dx, dz);
      return false;
    });
    who.set('idle');
    p.heading = toward(p.pos, pos); who.group.rotation.y = toward(pos, p.pos);
    frame(g, p.pos, pos, { dist: 4.2 });
  };
  await rounds(g, [cafe.kerb, bodyshop.kerb, motel.kerb], '<b>Drive</b> round and collect the three envelopes.', async k => {
    const at = [cafe.kerb, bodyshop.kerb, motel.kerb][k];
    if (k === 0) {
      await meet(owner);
      await talk(g, [
        ['Owner', 'It is all there, Mr. Bellacosta. I had it ready Tuesday. Nobody came for it.', owner],
        [TONY, 'Then Tuesday was somebody else being lazy. Not you.', p],
      ]);
      await handover(g, owner);
      await say(g, '', `Envelope ${++got} of 3.`, 1.6);
      g.cam.fixed = null; p.locked = false;
      g.wait(8).then(() => g.untrack(owner.group)).catch(() => {});
    } else if (k === 1) {
      await meet(man);
      await talk(g, [
        ['Mechanic', 'I pay your uncle now. A man came round. He said the arrangement had changed.', man],
        [TONY, 'Did he. Then let us change it back.', p],
      ]);
      g.cam.fixed = null; p.locked = false;
      const foe = g.makeEnemy(man, { health: 90, damage: 7, cash: 0 });
      foe.die = () => { foe.health = 1; foe.dead = true; foe.ai = null; man.after = null; man.set('down'); };
      const mark = quarry(g, foe);                       // an arrow over him: this is who
      fistsOnly(g, true);
      g.hud.objective('<b>Rough him up</b>: the mechanic, under the yellow arrow, until he remembers who he pays. &nbsp; <b>Click</b> or <b>E</b> to hit.');
      await g.until(() => foe.dead);
      mark();
      g.hud.objective();
      fistsOnly(g, false);
      g.removeNpc(man);
      p.locked = true;
      frame(g, p.pos, man.group.position, { dist: 4 });
      await say(g, 'Mechanic', 'Okay! Okay. It is in my shirt. All of it. Take it.', 3);
      await handover(g, null, { from: { x: man.group.position.x, z: man.group.position.z } });
      await say(g, '', `Envelope ${++got} of 3.`, 1.6);
      g.cam.fixed = null; p.locked = false;
      g.pardon();
      g.wait(6).then(() => g.untrack(man.group)).catch(() => {});
    } else {
      await meet(clerk);
      clerk.set('talk');
      await talk(g, [
        ['Night man', 'You are the second tonight. A fellow was in ten minutes ago. He said he collects for the family now. I gave it to him. That is him, pulling out.', clerk],
        [TONY, 'Which family did he say.', p],
      ]);
      clerk.set('idle');
      g.cam.fixed = null; p.locked = false;
      runner = propCar(g, spot(at, 26, 0), at.h ?? EAST, 0x2f56c8, 'coupe');
      if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
      await runDown(g, runner, '<b>Stop the</b> blue coupe. Ram it until it gives up.', { speed: 13 }); // (slower: at 16 he led the chase to the far corner of the map, and the drive back to the Pelican was dead time)
      // He gets out with his hands where they can be seen, and the envelope in one of them.
      const side = { x: runner.pos.x + Math.cos(runner.heading) * 1.9, z: runner.pos.z - Math.sin(runner.heading) * 1.9 };
      const driver = extraAt(g, side, toward(side, p.pos), 'idle', COUPE_MAN);
      g.sfx?.carDoor();
      await meet(driver);
      await talk(g, [
        ['Driver', 'It is right here! Take it! I was told nobody was working this side any more!', driver],
        [TONY, 'Told by who? ...Never mind. I know by who.', p],
      ]);
      await handover(g, driver);
      await say(g, '', `Envelope ${++got} of 3.`, 1.6);
      g.cam.fixed = null; p.locked = false;
      g.wait(8).then(() => g.untrack(driver.group)).catch(() => {});
      g.untrack(clerk.group);
    }
  });
  await reach(g, bing.door, 'Three envelopes. Take them to the <b>Pink Pelican</b>.', { r: 4 });
  if (runner && g.cars.includes(runner)) g.removeCar(runner);

  await bingRoom(g, 'tableCam', room => {
    const sit = (look, n) => actor(g, look, room.seats[n], room.seats[n].h, 'sit');
    return { tony: sit('tony', 5), silvio: sit('silvio', 0), paulie: sit('paulie', 1), pussy: sit('pussy', 2), chris: sit('christopher', 4) };
  }, async () => {
    await say(g, '', "Thursday night. The week's envelopes were on the table and the television was on.");
    await talk(g, [
      [PAULIE, "Look at this guy. A prosecutor, selling a book. 'The mob is finished.' He says it like he's sorry."],
      [PUSSY, "He ain't wrong. Guys flip before the cuffs are closed. There's no standards no more."],
    ]);
    await say(g, '', 'Frankie did his impressions. He does them every week. They laughed, every week.');
    await talk(g, [
      [TONY, "Leo's back in the hospital. The chemo ain't doing what they said it would."],
      [CHRIS, 'So who runs things, if he... you know.'],
      [TONY, "He runs things. He's the boss. Count the money."],
      [PAULIE, "All I'm saying, somebody's gotta steer. Your uncle thinks it's him."],
      [TONY, 'My uncle thinks a lot of things.'],
    ]);
  });
  stayInBing(g, bing.park);                              // the count is over; he is still in the club, and walks out when he likes
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 2. Hijack ----------
// Played as Enzo, at night, with Duffy Keane. The truck they take pays protection to Uncle Sergio.

async function hijack(g) {
  const { bing } = g.places, p = g.player, tony = p.human;
  let brendan, driver;

  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'Enzo and his friend Duffy Keane had their own idea for making the week better.');
  if (p.car) g.leaveCar();
  g.setNight(1);
  const chris = makeLook('christopher');
  g.setPlayer(chris);
  const ride = g.spawnCar(bing.door.x + 6, bing.door.z + 2, EAST, 0x1d1d24, 'coupe');
  p.pos.set(bing.door.x, 0, bing.door.z);
  g.cam.fixed = null; g.cam.yaw = p.heading = EAST;
  brendan = actor(g, 'brendan', spot(bing.door, 2.2, 0.6), WEST);
  g.hud.fade(0, 1.2);
  await titleCard(g, 'Truck Job', 'Seaview Drive, after midnight');
  await talk(g, [
    [BRENDAN, 'DVD players. A whole truck of them. Haskell runs one up Seaview Drive every night about now.', brendan],
    [CHRIS, 'Haskell pays protection to Sergio.', p],
    [BRENDAN, 'To Sergio. Not to us.', brendan],
  ]);
  const pal = follower(g, brendan);
  p.locked = false;
  g.hud.objective('Get in the <b>car</b>.');
  await g.until(() => p.car);

  // The truck is out on its round. Ram it three times, or sit in its way until the driver gives up.
  const truck = g.spawnCar(0, 0, 0, 0xf2f0ea, 'truck');
  truck.driverless = true; // the driver is dealt with in the scene that follows
  roam(truck, 8, 4, 3, 11);
  const blip = { x: truck.pos.x, z: truck.pos.z, color: '#ffe066' };
  g.blips.push(blip);
  let rams = 0, cool = 0, boxed = 0, stopped = false;
  g.hud.objective('Stop the <b>Haskell truck</b>: ram it, or block its way.');
  g.updaters.push(dt => {
    if (stopped) return false;
    blip.x = truck.pos.x; blip.z = truck.pos.z;
    cool -= dt;
    let d = 99;
    if (p.car && p.car !== truck) for (const o of [-truck.reach, 0, truck.reach]) d = Math.min(d, Math.hypot(p.pos.x - truck.pos.x - Math.sin(truck.heading) * o, p.pos.z - truck.pos.z - Math.cos(truck.heading) * o));
    if (d < 4 && cool <= 0 && Math.abs(p.car.speed) > 7) { rams++; cool = 1.5; truck.speed *= 0.4; g.hud.flash('#ffe066', 0.25); }
    boxed = d < 12 && Math.abs(truck.speed) < 1 ? boxed + dt : 0;
    stopped = rams >= 3 || boxed > 4 || p.car === truck; // climbing into the cab works too
    return !stopped;
  });
  await g.until(() => {
    g.hud.objective(`Stop the <b>Haskell truck</b>: ram it, or block its way. &nbsp; <b>${'●'.repeat(Math.min(3, rams))}${'○'.repeat(3 - Math.min(3, rams))}</b>`);
    return stopped;
  });
  g.blips.splice(g.blips.indexOf(blip), 1);
  g.hud.objective();
  truck.nav = null; truck.speed = 0;

  // The stop, staged: the driver down from his cab with his back to it, Enzo in front of him, Duffy off to one
  // side with the gun on him, their car behind, the truck's flashers going. Nobody stands in anybody.
  p.locked = true;
  const fw = { x: Math.sin(truck.heading), z: Math.cos(truck.heading) }, rt = { x: Math.cos(truck.heading), z: -Math.sin(truck.heading) };
  const along = (f, r) => ({ x: truck.pos.x + fw.x * f + rt.x * r, z: truck.pos.z + fw.z * f + rt.z * r });
  const cab = along(2.2, 2.1), mine = along(2.2, 4.4), his = along(-0.6, 4.6), rear = along(-truck.reach - 0.2, 0);
  const load = [];
  await cut(g, () => {
    const own = p.car && p.car !== truck ? p.car : null;
    if (p.car) { p.car.speed = 0; g.leaveCar(mine); }
    if (own) { const at = along(-truck.reach - 8, 0.4); own.pos.set(at.x, 0, at.z); own.heading = truck.heading; own.speed = 0; own.sync?.(); }
    p.pos.set(mine.x, 0, mine.z); p.heading = toward(mine, cab);
    driver = actor(g, 'trucker', cab, toward(cab, mine));
    pal.stay = true; pal.car = null; pal.pos.set(his.x, 0, his.z);
    brendan.group.visible = true; brendan.group.position.set(his.x, groundAt(his.x, his.z), his.z); brendan.group.rotation.y = toward(his, cab);
    brendan.arm(true); brendan.set('aim');
    // Flashers at the four corners.
    const amber = new THREE.MeshBasicMaterial({ color: 0xffa020 });
    for (const [f, r] of [[truck.reach, 1.05], [truck.reach, -1.05], [-truck.reach, 1.05], [-truck.reach, -1.05]]) { const at = along(f, r), m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), amber); m.position.set(at.x, 0.95, at.z); g.track(m); load.push(m); }
    g.updaters.push(() => { if (!load.length) return false; amber.color.setHex(Math.floor(g.time * 2.4) % 2 ? 0xffa020 : 0x3a2408); return true; });
    shot(g, along(7.4, 8.2), along(1.2, 3.4), 1.9, 1.25);
  }, 0.5);
  await talk(g, [
    [BRENDAN, "Out! Keys stay in it! Don't look at us!", brendan],
    ['Driver', "Take it, take it. I got two kids. Do me one favour: give me a shot in the face, so my boss believes me.", driver],
    [CHRIS, "You're asking me to hit you.", p],
    ['Driver', 'Not the teeth.', driver],
  ]);
  const poor = g.addNpc(driver, { health: 100, cash: 0, stays: true });
  poor.die = () => { poor.health = 1; };
  const who = quarry(g, poor);
  fistsOnly(g, true);
  g.cam.fixed = null;
  p.locked = false;
  g.hud.objective('<b>Hit the driver</b>, like he asked. &nbsp; <b>Click</b> or <b>E</b>.');
  await g.until(() => poor.health < 100);
  who();
  g.hud.objective();
  g.removeNpc(driver);
  fistsOnly(g, false);
  driver.after = null; driver.set('down');
  await g.wait(1.2);
  await say(g, '', 'Enzo obliged him. It seemed only polite.');
  // Duffy has the back open: floor to roof.
  p.locked = true;
  await cut(g, () => {
    brendan.arm(false); brendan.set('idle');
    const bs = along(-truck.reach - 1.6, 1.3), ps = along(-truck.reach - 2.6, -0.5);
    brendan.group.position.set(bs.x, groundAt(bs.x, bs.z), bs.z); brendan.group.rotation.y = toward(bs, rear); pal.pos.set(bs.x, 0, bs.z);
    p.pos.set(ps.x, 0, ps.z); p.heading = toward(ps, rear);
    const doorMat = new THREE.MeshLambertMaterial({ color: 0xe9e6de }), card = new THREE.MeshLambertMaterial({ color: 0xc79a6a }), tape = new THREE.MeshLambertMaterial({ color: 0x2f56c8 });
    for (const s of [-1, 1]) { const d = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.3, 1.1), doorMat), at = along(-truck.reach - 0.55, s * 1.25); d.position.set(at.x, 2.1, at.z); d.rotation.y = truck.heading + s * 0.25; g.track(d); load.push(d); } // the doors, swung out
    { const hole = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.05), new THREE.MeshBasicMaterial({ color: 0x0a0a0e })), at = along(-truck.reach - 0.03, 0); hole.position.set(at.x, 2.28, at.z); hole.rotation.y = truck.heading + Math.PI; g.track(hole); load.push(hole); } // the back, open
    for (let k = 0; k < 21; k++) { // cartons to the roof in the mouth of it, and a few that came down when the doors went
      const inTruck = k < 16, at = inTruck ? along(-truck.reach - 0.06, -0.75 + (k % 4) * 0.5) : along(-truck.reach - 0.9 - (k % 2) * 0.55, -1 + (k - 16) * 0.5);
      const bx = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.44, 0.47), card); bx.position.set(at.x, inTruck ? 1.5 + Math.floor(k / 4) * 0.46 : 0.24 + groundAt(at.x, at.z), at.z); bx.rotation.y = truck.heading + (inTruck ? 0 : k * 0.7); g.track(bx); load.push(bx);
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 0.48), tape); band.position.copy(bx.position); band.rotation.y = bx.rotation.y; g.track(band); load.push(band);
    }
    shot(g, along(-truck.reach - 5.2, 2.6), along(-truck.reach, 0), 1.7, 1.5);
  }, 0.5);
  await talk(g, [
    [BRENDAN, 'Look at this. Floor to roof. There must be four hundred in here.', brendan],
    [CHRIS, 'Shut the doors. We are standing in the road with a truck that is not ours.', p],
  ]);
  for (const m of load.splice(0)) g.untrack(m);
  pal.stay = false;
  g.cam.fixed = null;
  p.locked = false;
  await wantCar(g, truck, 'Get in the <b>truck</b>.');
  g.hud.objective('Drive the truck to the <b>Pink Pelican</b> car park.');
  const m = g.addMarker(bing.door.x, bing.door.z + 2, 6);
  await g.until(() => p.car === truck && near(p.pos, m, 7) && Math.abs(truck.speed) < 6);
  g.removeMarker(m);
  g.hud.objective();

  p.locked = true;
  await fade(g, 1, 1.2);
  await say(g, '', 'By morning the DVD players were gone, at forty cents on the dollar.');
  pal.on = false;
  dismiss(g, brendan, driver);
  homeAsTony(g, tony);
  g.removeCar(truck); g.removeCar(ride);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'A truckload of DVD players');
}

// ---------- 3. The Sit-Down ----------
// Sergio wants satisfaction for his truck. Leo Marchetti, sick as he is, still makes the ruling.

async function sitDown(g) {
  const { satriale, bing } = g.places, p = g.player, t = satriale.table;
  let junior, jackie, chris, brendan;

  await g.wait(1);
  g.hud.card('The Sit-Down', "Mancuso's Meats");
  await phone(g, JUNIOR, "Your nephew robbed a truck that pays me. You, me and Leo. Mancuso's. Now.");
  g.hud.card();
  junior = actor(g, 'junior', spot(t, -0.95, 0), EAST, 'sit'); // there before he arrives
  jackie = actor(g, 'jackie', spot(t, 0.95, 0), WEST, 'sit');
  await reach(g, satriale.kerb, "Drive to <b>Mancuso's</b>.");

  p.locked = true;
  await cut(g, () => {
    place(g, spot(t, -1.5, 2.1), NORTH, satriale.kerb);
    p.heading = toward(p.pos, t);
    shot(g, spot(t, 2.8, 4.6), spot(t, -0.3, 0.5), 1.6, 1.1);
  });
  await talk(g, [
    [JUNIOR, 'Haskell Trucking has paid me every month since before your nephew could shave.'],
    [TONY, "He didn't know whose stop it was. He's a kid.", p],
    [JUNIOR, 'He knew. That friend of his, Keane, he knew.'],
    [JACKIE, "Enough. I'm tired, and not from this. Enzo makes restitution. Fifteen thousand to Sergio. Nico, you see it's paid."],
    [TONY, 'Fifteen. Done.', p],
    [JACKIE, "And you two. I won't always be here to referee. Work it out between you before I'm gone."],
    [JUNIOR, "Don't talk like that, Leo."],
  ]);
  await cut(g, () => { dismiss(g, junior, jackie); g.cam.fixed = null; });
  p.locked = false;
  const club = await intoBing(g, 'Find Enzo and Duffy at the <b>Pink Pelican</b>.', club => {
    chris = actor(g, 'christopher', spot(club.door, -1, -2.2), SOUTH);
    brendan = actor(g, 'brendan', spot(club.door, 1.2, -2.4), SOUTH);
  });
  await cut(g, () => {
    place(g, club.door, NORTH, bing.park);
    frame(g, p.pos, spot(club.door, 0, -2.3), { dist: 5 });
  }, 0.4);
  await talk(g, [
    [TONY, 'Fifteen grand to my uncle. By Friday.', p],
    [BRENDAN, 'Fifteen? For what? We did the work, we took the risk...', brendan],
  ]);
  await punch(g, p, brendan);
  await talk(g, [
    [TONY, 'Was I talking to you? Haskell is off the menu. For both of you. Say it back.', p],
    [CHRIS, "Haskell's off the menu.", chris],
    [TONY, "And my end comes off the top of those DVD players. That's the tax for making me sit through that.", p],
  ]);
  await cut(g, () => { dismiss(g, chris, brendan); g.cam.fixed = null; });
  p.locked = false;
  // The ruling was restitution. Nico sees to it himself.
  const { comley } = g.places, lot = spot(satriale.kerb, 14, 0);
  const truck = propCar(g, lot, satriale.kerb.h, 0xd8342c, 'truck');
  await say(g, TONY, 'The truck goes back tonight, with everything still in it. I will drive it myself, so I know it got there.', 3.6);
  await wantCar(g, truck, 'Get in the <b>truck</b>.');
  truck.driverless = false;
  const load = careful(g, 'The load', 'At the second bump a carton of DVD players went out through the back doors. He stacked it again and started over.', () => { if (p.car) g.leaveCar(); truck.pos.set(lot.x, 0, lot.z); truck.heading = satriale.kerb.h; truck.speed = 0; g.enterCar(truck); });
  await load.to(comley.gate, '<b>Drive</b> the truck back to Haskell Trucking. Gently.', truck);
  load.stop();
  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'He left it at the dock with the keys on the seat, and walked to the corner for a cab.');
  g.removeCar(truck);
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, '$4,000', 4000);
}

// ---------- 4. Mr. Pruitt's Car ----------
// Played as Big Mo, with Augie. Benny's science teacher had his car stolen; Gina wants it found.

async function millersCar(g) {
  const { bodyshop, cafe, chop, melfi, school, home } = g.places, p = g.player, tony = p.human;
  let paulie, eddie, miller, aj;

  await g.wait(1);
  g.hud.card("Mr. Pruitt's Car", 'Our Lady of the Bay School');
  await phone(g, CARMELA, "Benny's science teacher had his car stolen out of the school lot. Mr. Pruitt. He's a nice man, Nico, and your son has a D in that class.");
  await say(g, TONY, 'What am I, the police?');
  await phone(g, CARMELA, 'You know people who know people.');
  await phone(g, TONY, "Mo. A tan sedan, belongs to a schoolteacher. Find it. Don't ask.");
  g.hud.card();

  p.locked = true;
  await fade(g, 1, 1);
  if (p.car) g.leaveCar();
  g.tonyCar.pos.set(home.car.x, 0, home.car.z); g.tonyCar.heading = home.car.h; g.tonyCar.speed = 0;
  const pussy = makeLook('pussy');
  g.setPlayer(pussy);
  const ride = g.spawnCar(bodyshop.kerb.x, bodyshop.kerb.z, bodyshop.kerb.h, 0x2f6b4a, 'sedan');
  p.pos.set(bodyshop.door.x, 0, bodyshop.door.z);
  g.cam.fixed = null; g.cam.yaw = p.heading = NORTH;
  paulie = actor(g, 'paulie', spot(bodyshop.door, 1.8, -0.6), WEST);
  await fade(g, 0, 1);
  await talk(g, [
    [PAULIE, "A teacher's car. This is what we do now. We're the auto club.", paulie],
    [PUSSY, 'The kid at that coffee place sees everything that moves on four wheels. We start there.', p],
  ]);
  const pal = follower(g, paulie);
  p.locked = false;
  g.hud.objective('Get in your <b>car</b>.');
  await g.until(() => p.car);
  await reach(g, cafe.kerb, 'Drive to <b>Bean Scene</b>, the coffee bar.', { how: 'car' });

  p.locked = true;
  await cut(g, () => {
    place(g, spot(cafe.door, -0.9, 0.4), NORTH, cafe.kerb);
    pal.stay = true;
    paulie.group.visible = true;
    paulie.group.position.set(cafe.door.x + 1, groundAt(cafe.door.x, cafe.door.z), cafe.door.z + 0.2); paulie.group.rotation.y = WEST; paulie.set('idle');
    p.heading = EAST;
    frame(g, p.pos, paulie.group.position, { dist: 4.2 });
  });
  await talk(g, [
    [PAULIE, 'Four dollars. For an espresso. We invented this. My grandmother made it on the stove for nothing.', paulie],
    [PUSSY, "It's a coffee, Augie.", p],
    [PAULIE, "It's a robbery. They took the pizza, they took the coffee. What have we got left?", paulie],
    [PUSSY, "The kid says Eddie's boys had a tan sedan up at the north end of the beach.", p],
  ]);
  g.cam.fixed = null;
  pal.pos.copy(paulie.group.position); pal.stay = false;
  p.locked = false;
  // They are at it before anybody arrives: the teacher's car under the tarp with its wheels off, Eddie watching two of
  // his boys take the rest of it apart, a torch going.
  const shell = new Car(g.scene, chop.x + 5, chop.z - 3, 0.6, 0xd9c7a0, 'sedan');
  g.track(shell.mesh);
  shell.hideWheels();
  shell.mesh.position.y -= 0.24;
  eddie = actor(g, 'eddie', spot(chop, 2.6, -1.8), EAST);
  const thug = (at, h, state) => { const a = makeHuman({ ...randomPedLook(), body: 'male' }); a.group.position.set(at.x, groundAt(at.x, at.z), at.z); a.group.rotation.y = h; a.set(state); g.track(a.group); return a; };
  const thugs = [thug(spot(chop, 6.9, -1.4), WEST, 'kneel'), thug(spot(chop, 3.4, -4.6), SOUTH - 0.6, 'kneel')];
  const torch = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), new THREE.MeshBasicMaterial({ color: 0xbfe8ff }));
  torch.position.set(chop.x + 6.2, groundAt(chop.x + 6.2, chop.z - 1.6) + 0.55, chop.z - 1.6); g.track(torch);
  let working = true;
  g.updaters.push(() => { if (!working || !torch.parent) return false; torch.visible = Math.sin(g.time * 37) + Math.sin(g.time * 23) > 0.2; torch.scale.setScalar(0.7 + Math.random() * 0.9); return true; });
  await reach(g, chop, 'Drive to the <b>north end of the beach</b>.', { how: 'car', r: 7 });

  // Too late: the car is already in pieces.
  p.locked = true;
  await cut(g, () => {
    place(g, spot(chop, 1.5, 1.2), NORTH);
    pal.stay = true; pal.car = null; paulie.group.visible = true;
    const ps = spot(chop, 0, 1.9); paulie.group.position.set(ps.x, groundAt(ps.x, ps.z), ps.z); paulie.group.rotation.y = toward(ps, eddie.group.position); paulie.set('idle'); pal.pos.set(ps.x, 0, ps.z);
    eddie.group.rotation.y = toward(eddie.group.position, p.pos);
    p.heading = toward(p.pos, eddie.group.position);
    shot(g, spot(chop, -3.6, 4.6), spot(chop, 3.6, -1.6), 1.8, 1.3);     // the two of them, Eddie, and the whole yard behind him
  });
  await talk(g, [
    ['Eddie', "The teacher's car? Aw, man. It's parts already. I didn't know he was a friend of yours.", eddie],
    [PAULIE, 'So put it back together.', paulie],
    ['Eddie', "Hey, you don't come down here and talk to me like that. Boys!", eddie],
  ]);
  working = false; g.untrack(torch);
  for (const t of thugs) { t.after = null; t.set('idle'); }
  pal.stay = false;
  const crew = thugs.map(t => g.makeEnemy(t, { health: 70, damage: 9, cash: 40 }));
  fistsOnly(g, true);
  g.cam.fixed = null;
  p.locked = false;
  g.hud.objective("<b>Deal with Eddie's crew.</b>");
  await allDown(g, crew);
  g.hud.objective();
  fistsOnly(g, false);
  p.locked = true;
  approach(g, eddie, 2);
  frame(g, p.pos, eddie.group.position, { dist: 4.2 });
  await talk(g, [
    ['Eddie', "Okay! Okay. It's gone, man, I can't un-sell a car.", eddie],
    [PUSSY, 'Forget it. We get him another one, same model. Nobody counts the bolts.', p],
  ]);
  const target = g.spawnCar(melfi.park.x - 14, melfi.park.z - 3, EAST, 0x29c7c0, 'sedan');
  const blip = { x: target.pos.x, z: target.pos.z, color: '#ffe066' };
  await cut(g, () => { dismiss(g, eddie, ...thugs); g.cam.fixed = null; });
  g.blips.push(blip);
  p.locked = false;
  g.hud.objective('Take the <b>sedan</b> parked by the glass office block.');
  await g.until(() => { blip.x = target.pos.x; blip.z = target.pos.z; return p.car === target; });
  g.blips.splice(g.blips.indexOf(blip), 1);
  g.hud.objective();

  let restart = { x: melfi.park.x - 14, z: melfi.park.z - 3, h: EAST }; // (a dent starts the leg again, not the whole drive)
  const load = careful(g, 'Bodywork', 'A teacher will not take a car with the front pushed in. They went and found another.', () => {
    if (p.car) g.leaveCar();
    target.pos.set(restart.x, 0, restart.z); target.heading = restart.h; target.speed = 0;
    g.enterCar(target);
  });
  await load.to(bodyshop.kerb, "Drive it to <b>Mo's body shop</b>. Don't dent it.", target);
  // Into the middle bay teal, and out of it tan.
  await respray(g, target, { x: bodyshop.door.x, z: bodyshop.door.z + 3 }, SOUTH, 0xcdb98a, "Mo's cousin sprayed it tan. Close to tan.");
  restart = { x: target.pos.x, z: target.pos.z, h: target.heading };
  await load.to(school.gate, 'Deliver it to <b>Our Lady of the Bay School</b>.', target);
  load.stop();

  p.locked = true;
  await cut(g, () => {
    g.leaveCar(spot(school.lot, -2.4, 1));
    target.pos.set(school.lot.x, 0, school.lot.z); target.heading = EAST; target.speed = 0;
    p.heading = WEST;
    pal.stay = true;
    paulie.group.visible = true;
    paulie.group.position.set(school.lot.x - 2.2, groundAt(school.lot.x, school.lot.z), school.lot.z + 2.6); paulie.group.rotation.y = WEST; paulie.set('idle');
    miller = actor(g, 'miller', spot(school.lot, -5.4, 1.4), EAST);
    aj = actor(g, 'aj', spot(school.lot, -5.8, 3), EAST);
    shot(g, spot(school.lot, -3.6, 7.5), spot(school.lot, -3.2, 1.2), 1.7, 1.2);
  });
  await talk(g, [
    [MILLER, 'This is... is this my car? Mine was beige. This is more of a sand.', miller],
    [PUSSY, "It's your car.", p],
    [MILLER, "My key doesn't fit the door.", miller],
    [PAULIE, 'So here is a new key. You want the car, or you want to stand here?', paulie],
    [AJ, "Mr. Pruitt, I'd take the car.", aj],
  ]);
  await fade(g, 1, 1);
  await say(g, '', 'Benny finished the term with a B in science. Nobody could say exactly why.');
  pal.on = false;
  dismiss(g, paulie, miller, aj);
  g.untrack(shell.mesh);
  homeAsTony(g, tony);
  g.removeCar(ride);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. Kitchen Fire ----------
// Rita sets fire to her kitchen, sees off the help, and puts her best friend in the hospital. Seabreeze Manor it is.

async function kitchenFire(g) {
  const { livia: house, grove } = g.places, p = g.player;
  let ma, help, fanny;

  await g.wait(1);
  g.hud.card('Kitchen Fire', "Rita's house");
  await phone(g, 'Neighbour', "Mr. Bellacosta? There's smoke coming out of your mother's kitchen window.");
  g.hud.card();
  const fire = smoke(g, spot(house.porch, -4, -7), 5);
  const t0 = g.time, m = g.addMarker(house.kerb.x, house.kerb.z, 6);
  await g.until(() => {
    const left = Math.ceil(80 - (g.time - t0));
    g.hud.objective(`Get to <b>your mother's house</b>! ` + (left > 0 ? `<b>${left}</b>` : 'The fire engines beat you to it.'));
    return near(p.pos, m, 6.4);
  });
  const late = g.time - t0 > 80;
  g.removeMarker(m);
  g.hud.objective();

  // Inside. She is in her front room with a dish towel; the kitchen is behind her, and it is still going (unless the
  // engines got there first, in which case a fireman is standing in it).
  const HOME = g.places.rooms.RITA, UP = g.places.rooms.LIVIA_UP, door = g.places.doors.find(d => d.inside === HOME.inside);
  ma = actor(g, 'livia', roomSpot(HOME, 0.6, 1.2), SOUTH, 'talk');
  const blaze = [], pan = roomSpot(HOME, 6.1, 2.2);
  for (let k = 0; k < 7; k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 7, 5), new THREE.MeshBasicMaterial({ color: 0x3a3438, transparent: true, opacity: 0.5, depthWrite: false })); m.userData.k = k / 7; g.track(m); blaze.push(m); }
  const flame = [0, 1, 2].map(k => { const m = new THREE.Mesh(new THREE.ConeGeometry(0.16 - k * 0.03, 0.5 + k * 0.12, 6), new THREE.MeshBasicMaterial({ color: [0xff8a30, 0xffb040, 0xffe066][k], transparent: true, opacity: 0.9 })); m.position.set(pan.x + (k - 1) * 0.07, HOME.Y + 1.25, pan.z); g.track(m); return m; });
  const skillet = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.06, 12), new THREE.MeshLambertMaterial({ color: 0x1c1c22 })); skillet.position.set(pan.x, HOME.Y + 1, pan.z); g.track(skillet);
  let burn = late ? 0 : 1;
  g.updaters.push(() => {
    if (!skillet.parent) return false;
    for (const [k, m] of flame.entries()) { m.visible = burn > 0.05; m.scale.set(burn * (1 + Math.sin(g.time * 11 + k * 2) * 0.2), burn * (1 + Math.sin(g.time * 8 + k) * 0.35), burn); m.rotation.y = g.time * 2 + k; }
    for (const m of blaze) { const k = (g.time * 0.3 + m.userData.k) % 1, thick = 0.25 + burn * 0.75; m.position.set(pan.x - k * 2.6 + Math.sin(m.userData.k * 30) * 0.5, HOME.Y + 1.2 + k * 1.9, pan.z + Math.cos(m.userData.k * 17) * 0.9 * k); m.scale.setScalar(0.6 + k * 2.2); m.material.opacity = 0.45 * thick * (1 - k); }
    return true;
  });
  const fireman = late ? extraAt(g, roomSpot(HOME, 4.6, 2.4), WEST, 'idle', { jacket: 0x2a2a30, shirt: 0xf2c230, tee: true, pants: 0x2a2a30, hair: 0x2b1b12, hat: 'cap', hatColor: 0x2a2a30, bulk: 1.2 }) : null;
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  fire.stop();
  await reach(g, door.outside, late ? 'Go <b>in</b>.' : 'Go <b>in</b>! The kitchen is on the right.', { r: 1.8, how: 'foot' });
  await enter(g, HOME);
  if (!late) {
    say(g, RITA, 'I was only making mushrooms! I turn my back one minute!', 3).catch(() => {});
    await reach(g, roomSpot(HOME, 5, 2.2), 'Find the <b>stove</b>: the pan is alight.', { r: 1.2, how: 'foot' });
    p.heading = EAST;
    await shovel(g, 1, 1, 'Smother it with the lid', k => { burn = 1 - k; }, null, false);
    burn = 0;
    await say(g, TONY, 'It is out. It is out, Ma. Open a window.', 2.6);
  } else {
    p.locked = true;
    await say(g, 'Fireman', 'Grease fire. We had it out in a minute. She told my lieutenant he was tracking mud. You the son?', 4);
    p.locked = false;
  }
  // She sits. So does he, eventually.
  ma.set('sit'); ma.group.position.set(HOME.sofa.x - 0.6, HOME.Y, HOME.sofa.z); ma.group.rotation.y = SOUTH;
  if (fireman) g.untrack(fireman.group);
  await reach(g, roomSpot(HOME, -2.2, -2.2), 'Find your <b>mother</b>. She has gone to sit down.', { r: 1.3, how: 'foot' });
  p.locked = true;
  await cut(g, () => {
    p.pos.set(HOME.sofa.x + 0.7, 0, HOME.sofa.z); p.heading = SOUTH; p.pose = 'sit';
    help = actor(g, 'perrilyn', roomSpot(HOME, 0.2, 3.4), NORTH);
    g.cam.fixed = inRoom(HOME, [-0.4, 0.4], [-2.9, -3.3], 1.45, 1).cam;
  }, 0.4);
  await talk(g, [
    [RITA, late ? 'The firemen came before my own son did.' : 'That stove was your father\'s idea. I never wanted gas.', ma],
    [TONY, "Ma. You can't be on your own here. I asked somebody to come. This is Marisol. She's going to help around the house. Cook, clean, drive you.", p],
  ]);
  { const pos = help.group.position, z0 = pos.z, t0 = g.time; help.set('walk', 0.9); g.updaters.push(() => { const k = Math.min(1, (g.time - t0) / 2.2); pos.z = z0 - k * 3.4; pos.x = HOME.X + 0.2 - k * 0.9; if (k >= 1) { help.set('idle'); help.group.rotation.y = toward(pos, ma.group.position); } return k < 1 && g.tracked.has(help.group); }); }
  g.cam.fixed = inRoom(HOME, [1.6, 1.4], [-2.4, -3], 1.5, 1.05).cam;
  await talk(g, [
    [RITA, "A stranger in my house. She'll steal. They all steal.", ma],
    ['Marisol', 'Mrs. Bellacosta, I have looked after families for twenty years.', help],
    [RITA, 'Then go and look after them.', ma],
  ]);
  await fade(g, 1, 0.8);
  dismiss(g, help);
  for (const m of [...blaze, ...flame, skillet]) g.untrack(m);
  p.pose = null;
  await say(g, '', 'Marisol lasted one afternoon.');
  await say(g, '', 'That Friday, Rita drove her friend Fanny home from the hairdresser.');

  // The car lurches forward in the drive. (Seen from the street; Nico is not there.)
  const drive = spot(house.porch, 4.4, 0.6), car = g.spawnCar(drive.x, drive.z, SOUTH, 0xd9c7a0, 'sedan');
  ma.group.visible = false;
  p.hidden = true;
  for (const h of door.hide || []) h.group.visible = true;
  p.inside = null; p.pos.set(house.path.x, 0, house.path.z);
  fanny = actor(g, 'fanny', spot(drive, 0, 6.2), NORTH);
  shot(g, spot(drive, 6.5, 9.5), spot(drive, 0, 3.6), 1.9, 1);
  await fade(g, 0, 0.8);
  await say(g, 'Fanny', "Put it in park, Rita! I haven't shut the door!", 2.2);
  const t1 = g.time;
  g.updaters.push(() => { if (g.time - t1 > 0.75) return false; car.speed = 5.2; return true; });
  await g.wait(0.75);
  car.speed = 0;
  g.hud.flash('#ffffff', 0.4);
  fanny.set('down');
  await g.wait(1.6);
  await fade(g, 1, 0.8);
  await say(g, '', "Fanny's hip was broken in two places. Rita said the car did it by itself.");
  dismiss(g, fanny);
  g.removeCar(car);
  // Back in her front room, and this time he does not sit.
  ma.group.visible = true;
  p.hidden = false;
  for (const h of door.hide || []) h.group.visible = false;
  p.inside = door;
  p.pos.set(HOME.X - 1.4, 0, HOME.Z - 1.2); p.heading = toward(p.pos, ma.group.position);
  g.cam.fixed = inRoom(HOME, [1.2, 0.8], [-2.6, -3], 1.55, 1.1).cam;
  await fade(g, 0, 0.8);
  await talk(g, [
    [TONY, "That's it. You can't cook, you can't drive. You're going to Seabreeze Manor. Today.", p],
    [RITA, 'Then kill me now. Go on. Take a knife and do it.', ma],
    [TONY, 'I am going upstairs to get your case. You are going to be in the car when I come down.', p],
  ]);
  g.cam.fixed = null;
  p.locked = false;
  { // Up to her room for the suitcase, past a door he does not open, and down again.
    const stair = (g.places.stairs || []).find(st => near(st.a, roomSpot(HOME, -5, 2.8), 1.5)), isUp = () => p.pos.z < HOME.Z - 12;
    const climb = async (text, from, to, done) => {
      g.hud.objective(text);
      const m = g.addMarker(from.x, from.z, 1.3);
      await g.until(() => near(p.pos, from, 1.4) || done());
      g.removeMarker(m); g.hud.objective();
      if (!done()) { p.locked = true; await fade(g, 1, 0.35); p.pos.set(to.x, 0, to.z); p.heading = g.cam.yaw = to.h; await fade(g, 0, 0.35); p.locked = false; }
    };
    await climb('Find the <b>stairs</b>, by the wall on the left, and go up.', stair.a, stair.b, isUp);
    await reach(g, UP.suitcase, 'Find her <b>suitcase</b>: on top of the wardrobe in her room.', { r: 1.2, how: 'foot' });
    p.heading = NORTH;
    await shovel(g, 1, 1, 'Pack her things', null, null, false);
    await say(g, '', 'Nightgowns, the pills, the photograph of his father. She had the case half packed already. She had had it half packed for a year.', 4.6);
    await reach(g, UP.oldRoom, 'Find the room across the landing. <b>Look in</b>.', { r: 1.5, how: 'foot' });
    p.locked = true; p.heading = NORTH;
    g.cam.fixed = inRoom(UP, [1.2, 1.6], [4.4, -3.6], 1.6, 1.1).cam;
    await say(g, '', 'The pennants, the aeroplanes, the glove. Nothing in it had been moved since he was sixteen. He could not have said whether that was love.', 5);
    g.cam.fixed = null; p.locked = false;
    await climb('Find the <b>stairs</b> again, and go down.', stair.b, stair.a, () => !isUp());
  }
  ma.set('idle'); ma.group.position.set(HOME.inside.x - 1.2, HOME.Y, HOME.inside.z + 0.4); ma.group.rotation.y = NORTH;
  await walkOut(g, HOME, 'Go out to the <b>car</b>. She is waiting by the door.');
  ma.group.position.set(p.pos.x + 1.2, groundAt(p.pos.x + 1.2, p.pos.z), p.pos.z + 0.6);
  const mother = follower(g, ma, { pace: 2.3, runs: false });
  g.hud.objective('Get in your <b>car</b>.');
  await g.until(() => p.car);
  await reach(g, grove.kerb, 'Drive your mother to <b>Seabreeze Manor</b>.', { how: 'car' });

  p.locked = true;
  await cut(g, () => {
    place(g, spot(grove.gate, -2, 0), WEST, grove.kerb);
    mother.stay = true;
    ma.group.visible = true;
    ma.group.position.set(grove.gate.x - 4, groundAt(grove.gate.x - 4, grove.gate.z), grove.gate.z + 0.8); ma.group.rotation.y = EAST; ma.set('idle');
    p.heading = toward(p.pos, ma.group.position);
    frame(g, p.pos, ma.group.position, { dist: 4.6 });
  });
  await talk(g, [
    [RITA, 'Look at this place. A nursing home.', ma],
    [TONY, "It's a retirement community. You got your own apartment, your own furniture. It costs a fortune.", p],
    [RITA, 'Go. You did what you came to do. Leave your mother with strangers.', ma],
  ]);
  await cut(g, () => { mother.on = false; dismiss(g, ma); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Seabreeze');
}

// ---------- 6. 46 Long ----------
// Duffy takes another Haskell truck, and this time a driver dies. Nico sends the truck back, less a few suits.

async function fortySixLong(g) {
  const { bing, comley, livia: house } = g.places, p = g.player;
  const cast = {};

  await g.wait(1);
  g.hud.card('Hot Property', 'The Pink Pelican');
  await phone(g, CHRIS, 'T. Duffy went out last night with two guys I never saw before. Another Haskell truck. Italian suits.');
  await say(g, TONY, 'After what I told you.');
  await phone(g, CHRIS, "I wasn't there! I stayed home, I swear. T... the driver's dead. One of them dropped his gun and it went off.");
  g.hud.card();
  const lot = spot(bing.door, -9, 2.5), truck = g.spawnCar(lot.x, lot.z, EAST, 0xf2f0ea, 'truck');
  const club = await intoBing(g, 'Get to the <b>Pink Pelican</b>.', club => {
    g.setNight(1);
    cast.brendan = actor(g, 'brendan', spot(club.door, -3, -0.8), EAST);
    cast.chris = actor(g, 'christopher', spot(club.door, -3.2, 1), EAST);
    cast.paulie = actor(g, 'paulie', spot(club.door, -1, -2.6), SOUTH);
    cast.silvio = actor(g, 'silvio', spot(club.door, 0.8, -2.8), SOUTH);
    cast.pussy = actor(g, 'pussy', spot(club.door, 2.4, -2.2), SOUTH);
  });
  await cut(g, () => {
    place(g, club.door, WEST, bing.park);
    shot(g, spot(club.door, 0.6, 5.2), spot(club.door, -0.4, -2.4), 1.9, 1.1);
  }, 0.4);
  await talk(g, [
    [TONY, 'A man is dead over a load of suits. A working man, driving a truck that pays my uncle.', p],
    [BRENDAN, 'It was an accident, Nico, the gun just...', cast.brendan],
  ]);
  await punch(g, p, cast.brendan);
  await punch(g, p, cast.brendan, true);
  await talk(g, [
    [TONY, "You don't talk. You are finished talking. The truck goes back to Haskell tonight. Every stitch.", p],
    [PAULIE, "Every stitch? Tone. It's Italian wool. Where's the harm in a taste?", cast.paulie],
    [SILVIO, 'What are you, a 44?', cast.silvio],
    [TONY, '...46 long.', p],
  ]);
  await say(g, '', 'The truck went back a little lighter than it arrived.');
  await cut(g, () => {
    dismiss(g, cast.brendan, cast.paulie, cast.silvio, cast.pussy);
    g.cam.fixed = null;
  });
  const nephew = follower(g, cast.chris);
  p.locked = false;
  await wantCar(g, truck, 'Get in the <b>truck</b>.');
  const load = careful(g, 'Cargo', "Suits all over the road, and a patrol car slowing down to look. Nico had it loaded again.", () => {
    if (p.car) g.leaveCar();
    truck.pos.set(lot.x, 0, lot.z); truck.heading = EAST; truck.speed = 0;
    g.enterCar(truck);
  });
  await load.to(comley.dock, 'Drive the truck back to <b>Haskell Trucking</b>. Keep the load in one piece.', truck);
  load.stop();

  p.locked = true;
  truck.speed = 0;
  await talk(g, [
    [CHRIS, 'We just leave it here?'],
    [TONY, 'Keys on the seat. Haskell finds it in the morning, and my uncle stops calling me.'],
    [CHRIS, "And Duffy?"],
    [TONY, "Duffy is your problem. Keep him away from me, and keep him off the crank."],
  ]);
  await passed(g, 'Street cred +');

  // Saturday, at his mother's empty house.
  await fade(g, 1, 1.2);
  nephew.on = false;
  dismiss(g, cast.chris);
  if (p.car) g.leaveCar();
  g.removeCar(truck);
  g.setNight(0);
  await say(g, '', "Saturday, Nico went to clear out his mother's house.");
  place(g, house.path, NORTH);
  g.tonyCar.pos.set(house.kerb.x, 0, house.kerb.z); g.tonyCar.heading = house.kerb.h; g.tonyCar.speed = 0;
  await fade(g, 0, 1.2);
  p.locked = false;
  // Inside, with the boxes: it is the cabinet of photographs that does it.
  const HOME = g.places.rooms.RITA, hdoor = g.places.doors.find(d => d.inside === HOME.inside);
  const boxes = [[-1.2, 2.2, 0.5], [-0.5, 2.5, 0.42], [3.6, -1.2, 0.5], [4.3, -0.9, 0.4], [-4.4, -0.4, 0.46]].map(([x, z, sz], k) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sz + 0.12, sz, sz), new THREE.MeshLambertMaterial({ color: 0xc79a6a })); b.position.set(HOME.X + x, HOME.Y + sz / 2, HOME.Z + z); b.rotation.y = k * 0.5; g.track(b); return b; });
  await reach(g, hdoor.outside, 'Go in and <b>pack her things</b>.', { r: 1.8, how: 'foot' });
  await enter(g, HOME);
  await reach(g, roomSpot(HOME, 4.9, -1.9), 'Find the cabinet of <b>photographs</b>, and start there.', { r: 1.3, how: 'foot' });
  p.locked = true;
  p.heading = EAST;
  g.cam.fixed = inRoom(HOME, [2.2, 0.6], [5.6, -2.2], 1.6, 1.3).cam;
  await say(g, TONY, 'Forty years in this house. Look at this one. Me and my sisters on the stoop. Pop with the hat.');
  const calm = panic(g);
  await say(g, TONY, 'She kept every picture. ...I gotta sit down.', 3);
  p.down = 1;
  await g.wait(2.4);
  await fade(g, 1, 1.2);
  calm();
  p.down = 0;
  for (const b of boxes) g.untrack(b);
  for (const h of hdoor.hide || []) h.group.visible = true;
  p.inside = null; p.pos.set(house.path.x, 0, house.path.z);   // the next thing he knows, it is Thursday and he is in a chair
  g.cam.fixed = null;
}

// ---------- 7. Closing Time ----------
// Dr. Vos says a word Nico will not hear about his mother. Petey picks the wrong night to fumble a phone.

async function closingTime(g) {
  const { melfi, bing } = g.places, p = g.player;

  await therapy(g, [
    [MELFI, 'You collapsed while you were looking at photographs of your mother.'],
    [TONY, "I was packing boxes. It's dusty in there. I got allergies."],
    [MELFI, "You've moved her out of her home. It's natural to feel guilt about that. It's also natural to feel anger. She has made this very hard for you."],
    [TONY, 'Anger. At my mother.'],
    [MELFI, "It can be hard to admit that we have feelings of hatred toward a parent."],
    [TONY, "Hatred. That's my mother you're talking about, not some case in a book. Where I come from we don't use that word."],
    [MELFI, 'Then tell me one warm memory of her. Just one.'],
    [TONY, "...She was a good mother. We're done for today."],
  ]);
  place(g, melfi.door, 0);
  g.tonyCar.pos.set(melfi.kerb.x, 0, melfi.kerb.z); g.tonyCar.heading = melfi.kerb.h; g.tonyCar.speed = 0;
  g.setNight(1);
  g.cam.yaw = Math.PI * 0.75;
  await fade(g, 0, 1);
  g.hud.card('Last Call', 'The Pink Pelican');
  p.locked = false;
  await g.wait(2.5);
  g.hud.card();
  await reach(g, bing.door, 'Go to the <b>Pink Pelican</b>.', { r: 4 });

  // In the club, on his own feet: Petey behind the bar with the house telephone, Frankie two stools down.
  const room = g.places.bingRoom, bdoor = g.places.doors.find(d => d.inside === room.inside);
  const stand = { x: room.tender.x - 0.3, z: room.bar.z - 0.45 }, behind = { x: room.tender.x - 0.3, y: room.y, z: room.tender.z + 0.15 };
  let georgie, sil;
  p.locked = true;
  await fade(g, 1, 0.5);
  if (p.car) { const car = p.car; g.leaveCar(); car.speed = 0; car.pos.set(bing.park.x, 0, bing.park.z); car.heading = bing.park.h; }
  g.sfx?.door();
  for (const a of room.ambient) a.group.visible = false;      // the scene has its own Petey
  p.inside = bdoor;
  p.pos.set(room.inside.x, 0, room.inside.z); p.heading = g.cam.yaw = room.inside.h; g.cam.pitch = 0.2;
  georgie = actor(g, 'georgie', behind, SOUTH);
  { const st = room.stools[0]; sil = actor(g, 'silvio', st, WEST, 'sit'); sil.floorY = room.y; }
  g.cam.fixed = null;
  await fade(g, 0, 0.5);
  p.locked = false;
  try {
    await reach(g, stand, 'Find the <b>bar</b>. Petey is behind it.', { r: 1.1, how: 'foot' });
    p.locked = true;
    p.pos.set(stand.x, 0, stand.z); p.heading = NORTH;
    g.cam.fixed = { pos: new THREE.Vector3(stand.x - 2.9, room.y + 1.7, stand.z + 1.9), look: new THREE.Vector3(stand.x + 0.2, room.y + 1.3, stand.z - 1) };
    await talk(g, [
      [TONY, 'Petey. Get me Seabreeze Manor on the phone. I want to know she ate.', p],
    ]);
    georgie.arm('phone'); georgie.layer('phone');          // he has the receiver; he does not have the idea
    await talk(g, [
      [GEORGIE, 'Sure, Tone. ...How do you get an outside line on this thing? It keeps ringing the kitchen.', georgie],
      [TONY, 'Push nine.', p],
      [GEORGIE, "I pushed nine. Now it's beeping. Is it supposed to beep?", georgie],
      [SILVIO, 'Petey. Give him the phone and walk away.', sil],
    ]);
    // The receiver comes across the bar, and then it goes back the other way. He does not move from where he stands:
    // there is three feet of mahogany between them, and the cord reaches.
    g.hud.objective('Take the <b>receiver</b> off him: press <b>F</b>.');
    g.consume('KeyF'); await g.until(() => g.consume('KeyF'));
    g.hud.objective();
    georgie.layer(null); georgie.arm(false);
    await handover(g, georgie, { hex: 0x16161c, sound: false });
    p.locked = true;
    const mine = p.human; mine.arm('phone'); p.onPhone = true;
    for (let k = 0; k < 3; k++) {
      g.hud.objective(`Show him how a telephone works: press <b>F</b>. &nbsp; <b>${'●'.repeat(k)}${'○'.repeat(3 - k)}</b>`);
      g.consume('KeyF'); await g.until(() => g.consume('KeyF'));
      mine.play(k % 2 ? 'jab' : 'cross', 'idle', 1.25);
      await g.wait(0.26);
      g.sfx?.punch?.(true); g.hud.flash('#ffffff', 0.18); g.cam.sway = 0.6;
      if (k < 2) georgie.play('hitHead', 'idle'); else { georgie.after = null; georgie.set('down'); }
      if (k === 0) say(g, GEORGIE, 'Tone! Tone, I pushed nine!', 1.6).catch(() => {});
      await g.wait(0.55);
      g.cam.sway = 0;
    }
    g.hud.objective();
    mine.arm(false); p.onPhone = false; g.setWeapon(p.weapon, true);
    // The receiver, swinging on its cord off the edge of the bar.
    const cord = new THREE.Group(), blk = new THREE.MeshLambertMaterial({ color: 0x16161c });
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.6, 4).translate(0, -0.3, 0), blk), set = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.05).translate(0, -0.68, 0), blk); cord.add(wire, set);
    cord.position.set(stand.x - 0.3, room.y + 1.2, room.bar.z - 0.72); g.track(cord);
    const t0 = g.time; g.updaters.push(() => { if (!cord.parent) return false; cord.rotation.x = Math.sin((g.time - t0) * 4) * 0.5 * Math.exp(-(g.time - t0) * 0.35); return true; });
    g.cam.fixed = { pos: new THREE.Vector3(stand.x + 3.4, room.y + 1.6, stand.z + 1.6), look: new THREE.Vector3(stand.x + 0.3, room.y + 1.2, stand.z - 0.6) };
    await say(g, '', "Nico took the receiver out of Petey's hand and showed him how it worked. Several times.");
    await talk(g, [[SILVIO, "He's fine. Petey, you're fine. Put some ice on it.", sil]]);
    await say(g, '', 'Nobody at the Pelican asked Nico about his mother that night.');
    g.untrack(cord);
  } finally { for (const a of room.ambient) a.group.visible = true; }
  // He walks out on his own; the car is where he left it.
  dismiss(g, georgie, sil);
  g.cam.fixed = null;
  p.locked = false;
  await walkOut(g, room, 'Go out to the <b>street</b>: the green EXIT.');
  g.setNight(0);
  const cad = propCar(g, spot(bing.park, 9, 6), EAST, 0xf4f4f0, 'coupe');
  // And on his way out, a man who has decided tonight is a good night not to pay.
  await say(g, GEORGIE, 'Tone! The guy in the white coupe! Four hundred on the tab and he walked!', 3.2);
  if (!p.car) { g.hud.objective('Get in the <b>car</b>.'); await g.until(() => p.car); }
  await runDown(g, cad, '<b>Stop the</b> white coupe. Ram it off the road.');
  p.locked = true;
  await say(g, 'Customer', 'Okay! Okay! I thought my friend had paid! Here, here is five!', 3.2);
  await say(g, TONY, 'Four for the bar. One for the bodywork. And you drink somewhere else.', 3.2);
  g.sfx?.cash();
  g.removeCar(cad);
  g.pardon();
  p.locked = false;
  await passed(g, 'Episode two complete', 3000);
}

// ==================== Episode three: Denial, Anger, Acceptance ====================

// ---------- 1. Visiting Hours ----------
// Leo Marchetti is in Paloma General. He asks for one thing: to be made to laugh.

async function visitingHours(g) {
  const { hospital, bing, wardRoom } = g.places, p = g.player;

  g.hud.card('Visiting Hours', 'Paloma General Hospital');
  await phone(g, SILVIO, "Tone. Leo's back in Paloma General. He's asking for you.");
  g.hud.card();
  await reach(g, hospital.kerb, 'Drive to the <b>hospital</b>.');
  await intoWard(g, nurse => [
    [TONY, 'Marchetti. Leonardo Marchetti.', p],
    ['Nurse', 'Four-twelve. The blue line to the lifts, the fourth floor, the last door. Twenty minutes, Mr. Bellacosta. He tires.', nurse],
    [TONY, 'Everybody in this building tells me how long I have got.', p],
  ]);

  await roomScene(g, wardRoom, room => ({
    jackie: lying(g, 'jackie', room.bed, EAST),
    rosalie: actor(g, 'rosalie', room.chair, -1.25, 'sit'),
    tony: actor(g, 'tony', { x: room.inside.x - 0.4, y: room.bed.y - 0.95, z: room.inside.z + 0.3 }, NORTH),
  }), async cast => {
    const C = wardCams(g), bed = wardRoom.bed, at = (dx, dz) => ({ x: bed.x + dx, z: bed.z + dz });
    g.cam.fixed = C.door;
    await talk(g, [[ROSALIE, "He's been asking since this morning. Twenty minutes, the nurse says. Then he sleeps.", cast.rosalie]]);
    g.cam.fixed = C.wide;
    await walkTo(g, cast.tony, [at(2.2, 3), at(0.5, 1.7)], 1.2);
    cast.tony.group.rotation.y = toward(cast.tony.group.position, at(-0.6, 0));
    g.cam.fixed = C.jackie;
    await talk(g, [[JACKIE, 'Nico. Look at this. Tubes. I got a tube for everything.']]);
    g.cam.fixed = C.tony;
    await talk(g, [[TONY, 'You look good. Better than Frankie.', cast.tony]]);
    g.cam.fixed = C.jackie;
    await talk(g, [[JACKIE, "Don't. ...They talk about me like I'm a photograph already. Sergio's out there measuring the chair."]]);
    g.cam.fixed = C.wide;
    cast.tony.play('interact', 'idle');                   // a hand on the rail of the bed
    await talk(g, [[TONY, "Nobody's measuring anything. You get well.", cast.tony]]);
    g.cam.fixed = C.jackie;
    await talk(g, [[JACKIE, 'Do me a favour. Make me laugh. One time, before this is over.']]);
    g.cam.fixed = C.rosalie;
    await say(g, '', 'Connie looked at the window. She had heard him ask for stranger things this week.', 3.6);
  });
  { const LOBBY = downToLobby(g);
    await fade(g, 0, 1);
    await say(g, TONY, "Make him laugh. ...Frankie's got a girl at the Pelican who could make a bishop laugh.");
    p.locked = false;
    await walkOut(g, LOBBY, 'Go out to the <b>car</b>.'); }
  let sil, girl;
  const club = await intoBing(g, 'Go to the <b>Pink Pelican</b>.', club => {
    sil = actor(g, 'silvio', spot(club.door, -1.6, -2.4), SOUTH);
    girl = actor(g, 'dancer', spot(club.door, 1.2, -2.6), SOUTH);
  });
  await cut(g, () => {
    place(g, club.door, NORTH, bing.park);
    frame(g, p.pos, spot(club.door, 0, -2.5), { dist: 4.8 });
  }, 0.4);
  await talk(g, [
    [TONY, "Frankie. Leo wants a laugh. Lend me Tiffany for an hour. We'll get her a nurse's outfit.", p],
    [SILVIO, "A nurse. In a cancer ward. Tone, I love it.", sil],
    ['Tiffany', "Do I have to touch anything medical?", girl],
    [TONY, 'Only the chart.', p],
  ]);
  g.cam.fixed = null;
  dismiss(g, sil);
  const nurse = follower(g, girl);
  p.locked = false;
  g.hud.objective('Get in the <b>car</b> with Tiffany.');
  await g.until(() => p.car);
  await reach(g, hospital.kerb, 'Drive her to the <b>hospital</b>.', { how: 'car' });
  await intoWard(g, null, "Take her <b>in</b>. Leo is in 412.");
  nurse.on = false;
  dismiss(g, girl);

  await roomScene(g, wardRoom, room => ({
    jackie: lying(g, 'jackie', room.bed, EAST),
    tiffany: actor(g, 'dancer', spot(room.bed, 0, 1.1), NORTH),
    paulie: actor(g, 'paulie', spot(room.bed, 2.6, 1.4), WEST),
    silvio: actor(g, 'silvio', spot(room.bed, 3.4, 0.2), WEST),
    tony: actor(g, 'tony', spot(room.bed, 1.4, 2.4), NORTH),
  }), async cast => {
    await say(g, '', "The 'nurse' took Leo's temperature. Augie read the chart upside down.");
    await talk(g, [
      [PAULIE, 'Nurse, I think the patient needs a sponge bath. Says so right here.', cast.paulie],
      ['Tiffany', 'It says nothing of the kind.', cast.tiffany],
      [JACKIE, 'Get out. Get out, all of you, before Ro comes back and kills me herself.'],
      [SILVIO, "He's laughing. Look at him. He's laughing.", cast.silvio],
    ]);
    await say(g, '', 'For four minutes, nobody in the room was dying.');
  });
  { const LOBBY = downToLobby(g);
    await fade(g, 0, 1);
    p.locked = false;
    await walkOut(g, LOBBY, 'Go out to the <b>street</b>.'); }
  await passed(g, 'Street cred +');
}

// ---------- 2. Study Aid ----------
// Played as Enzo. Lucia and Kayla need to stay awake for the SATs, and he knows a man on the beach.

async function studyAid(g) {
  const { bing, pier, school } = g.places, p = g.player, tony = p.human;

  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'Lucia and her friend Kayla had the SATs on Saturday and three days to learn a year of chemistry.');
  if (p.car) g.leaveCar();
  const chris = makeLook('christopher');
  g.setPlayer(chris);
  const ride = g.spawnCar(bing.park.x, bing.park.z, bing.park.h, 0x1d1d24, 'coupe');
  place(g, bing.door, SOUTH);
  const meadow = actor(g, 'meadow', spot(bing.door, -1, 2.6), NORTH), hunter = actor(g, 'hunter', spot(bing.door, 0.8, 2.8), NORTH);
  frame(g, p.pos, spot(bing.door, 0, 2.7), { dist: 4.6 });
  g.hud.fade(0, 1.2);
  await titleCard(g, 'Study Buddy', 'The Pink Pelican, after school');
  await talk(g, [
    [MEADOW, "Enzo. We need something to stay awake. Not coffee. You know what I mean.", meadow],
    [CHRIS, 'Are you out of your mind? Your father would bury me under the pool.', p],
    [HUNTER, "Fine. We get it from some guy on the beach instead. He'd like that better?", hunter],
    [CHRIS, '...Go home. Both of you. Study.', p],
  ]);
  await cut(g, () => { dismiss(g, meadow, hunter); g.cam.fixed = null; });
  await say(g, '', 'He went to the beach instead.');
  p.locked = false;
  await reach(g, pier.start, 'Drive to the <b>pier</b>; the man is called Rico.', { r: 7 });

  p.locked = true;
  let rico;
  const thug = (at, h) => { const a = makeHuman(randomPedLook()); a.group.position.set(at.x, groundAt(at.x, at.z), at.z); a.group.rotation.y = h; g.track(a.group); return a; };
  const muscle = [thug(spot(pier.start, -5, -5), SOUTH), thug(spot(pier.start, -4, 6), NORTH)];
  await cut(g, () => {
    place(g, spot(pier.start, -2, 0), WEST, { x: pier.start.x - 10, z: pier.start.z + 6, h: EAST });
    rico = actor(g, 'dealer', spot(pier.start, -6, 0), EAST);
    frame(g, p.pos, rico.group.position, { dist: 4.6 });
  });
  await talk(g, [
    ['Rico', "The Pelican guy. Crank's eighty a bag, and the bag's small.", rico],
    [CHRIS, "Here's forty. It's for kids with a test.", p],
    ['Rico', "Here's nothing. And for forty, my boys take the forty.", rico],
  ]);
  const crew = [g.makeEnemy(rico, { health: 90, damage: 9, cash: 150 }), ...muscle.map(m => g.makeEnemy(m, { health: 50, damage: 6, cash: 30 }))];
  fistsOnly(g, true);
  g.cam.fixed = null;
  p.locked = false;
  g.hud.objective("<b>Rico and his boys</b> want your money. Change their minds.");
  await allDown(g, crew);
  g.hud.objective();
  fistsOnly(g, false);
  await reach(g, rico.group.position, 'Take the <b>bag</b> off Rico.', { r: 1.4, how: 'foot' });
  p.locked = true;
  p.human.play('pickup', 'idle');
  await g.wait(1);
  g.pardon();
  p.locked = false;
  let m2, h2;
  m2 = actor(g, 'meadow', spot(school.lot, -4.6, 1.6), EAST); h2 = actor(g, 'hunter', spot(school.lot, -5, 3.2), EAST); // there before he arrives
  await reach(g, school.gate, 'Bring it to <b>Our Lady of the Bay</b>. Lucia is waiting in the lot.', { r: 6 });

  p.locked = true;
  await cut(g, () => {
    dismiss(g, rico, ...muscle);
    place(g, spot(school.lot, -2, 2), WEST, school.gate);
    frame(g, p.pos, m2.group.position, { dist: 4.4 });
  });
  await talk(g, [
    [CHRIS, "One each. One. You feel funny, you call me. You never, ever tell your father.", p],
    [MEADOW, 'Thanks, Enzo. Really.', m2],
    [HUNTER, "What's it like? Does it make you smart?", h2],
    [CHRIS, "It makes you awake. Smart you have to bring yourself.", p],
  ]);
  await fade(g, 1, 1);
  await say(g, '', 'They scored 1,230 and 1,210. Nico framed the letter. Nobody told him how.');
  dismiss(g, m2, h2);
  homeAsTony(g, tony);
  g.removeCar(ride);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Patience ----------
// Sergio has run out of it. In the park, Nico trades Duffy's life for Enzo's.

async function patience(g) {
  const { park, bing } = g.places, p = g.player;
  let junior, mikey, chris, brendan;

  await g.wait(1);
  g.hud.card('Patience', 'The park');
  await phone(g, JUNIOR, 'The park. Now. Bring nobody.');
  g.hud.card();
  await say(g, TONY, 'Bring nobody, he says. And who is that two cars back?', 3);
  await shake(g, '<b>Drive.</b> Lose the grey car before you go near the park.', { color: 0x8d8a8e });
  // In the park before he gets there: his uncle on the bench with a paper bag, throwing bread to the pigeons; Joey
  // behind him with his eye on the gate; their car at the kerb with a man leaning on it; people using the park.
  const B = park.bench, by = groundAt(B.x, B.z);
  junior = actor(g, 'junior', spot(B, -0.42, 0.12), SOUTH, 'sit');
  mikey = actor(g, 'mikey', spot(B, -1.5, -1.5), EAST);
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.12), new THREE.MeshLambertMaterial({ color: 0xb98a5e })); bag.position.set(B.x - 0.8, by + 0.58, B.z + 0.1); g.track(bag);
  const theirs = propCar(g, spot(park.kerb, 0, -9), park.kerb.h ?? 0, 0x16161c, 'sedan'), wheel = extraAt(g, spot(park.kerb, -2.2, -9), WEST, 'idle', { jacket: 0x2a2a30, shirt: 0x8a1c1c, tee: true, pants: 0x23232b, hair: 0x111111, hairMesh: 'buzzed', glasses: 'shades', bulk: 1.2 });
  const birds = Array.from({ length: 9 }, (_, k) => {
    const grp = new THREE.Group(), grey = new THREE.MeshLambertMaterial({ color: [0x8d8f96, 0x6f7480, 0xb9b3ac][k % 3] });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.08, 7, 5).scale(1, 0.9, 1.5), grey), head = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4), grey); head.position.set(0, 0.09, 0.1); grp.add(body, head);
    const wings = [-1, 1].map(sd => { const w = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.012, 0.12).translate(sd * 0.13, 0, 0), grey); w.position.set(sd * 0.04, 0.03, 0); w.rotation.z = sd * 1.35; grp.add(w); return w; });
    const a = k * 0.7, r = 1 + (k % 3) * 0.55; grp.position.set(B.x - 0.4 + Math.sin(a - 1.2) * r, by + 0.09, B.z + 1.3 + Math.abs(Math.cos(a - 1.2)) * r * 0.8); grp.rotation.y = a * 2;
    g.track(grp);
    return { grp, wings, head, k, home: grp.position.clone() };
  });
  let up = 0;
  g.updaters.push(dt => { // they peck until somebody big walks in among them; then they are gone
    if (birds.every(bd => !bd.grp.parent)) return false;
    if (!up && near(p.pos, spot(B, 0, 1.6), 3.4) && !p.car) up = g.time;
    for (const { grp, wings, head, k, home } of birds) {
      if (!grp.parent) continue;
      if (!up) { head.position.y = 0.09 - Math.max(0, Math.sin(g.time * 5 + k * 1.3)) * 0.07; grp.position.x = home.x + Math.sin(g.time * 0.5 + k) * 0.12; continue; }
      const t = g.time - up - k * 0.08; if (t < 0) continue;
      grp.position.x += Math.sin(k * 2.4) * 3.2 * dt; grp.position.z += (1.5 + Math.cos(k * 2.4) * 2.6) * dt; grp.position.y += (2.6 - Math.min(1.6, t * 0.5)) * dt; grp.rotation.y = Math.atan2(Math.sin(k * 2.4), 1);
      for (const [n, w] of wings.entries()) w.rotation.z = (n ? 1 : -1) * Math.sin(g.time * 22 + k) * 0.9;
      if (t > 5) g.untrack(grp);
    }
    return true;
  });
  const others = [
    extraAt(g, spot(B, -9, -9.4), EAST, 'run', { shirt: 0xff8a5c, tee: true, pants: 0x23232b, shoes: 0xf2efe8, hair: 0x2b1b12, bulk: 0.95 }),
    extraAt(g, spot(B, 6, -9), WEST, 'walk', { body: 'female', shirt: 0x9fd0f5, sleeves: 'long', pants: 0x3b6ea8, hair: 0xc9a14a, hairMesh: 'long' }),
  ];
  const stops = [mill(g, others[0], [spot(B, -30, -9.4), spot(B, -13, -9.4), spot(B, -13, -30), spot(B, -11, -9.4), spot(B, 8, -9.4), spot(B, 8, -10.6), spot(B, -30, -10.6)], { pace: 3.2, run: true }),
    mill(g, others[1], [spot(B, 6, -9), spot(B, -11, -9), spot(B, -11, 10), spot(B, -13, 10), spot(B, -13, -10.4), spot(B, 6, -10.4)], { pace: 1.2, pause: 1.5 })];
  await reach(g, park.kerb, 'Meet Uncle Sergio in the <b>park</b>.');
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  await reach(g, spot(B, 1.4, 1.5), 'Your uncle is on the <b>bench</b>, feeding the birds. Walk over.', { r: 1.5, how: 'foot' });

  p.locked = true;
  await cut(g, () => {
    p.pos.set(B.x + 0.5, 0, B.z + 0.12); p.heading = SOUTH; p.pose = 'sit';      // he sits; nobody asked him to
    shot(g, spot(B, 1.5, 4.4), spot(B, -0.1, 0.2), 1.45, 1.05);
  }, 0.4);
  await talk(g, [
    [JUNIOR, 'Your nephew and his friend. Haskell, again. After the sit-down. After Leo ruled on it.', junior],
    [TONY, "I'll handle Enzo.", p],
    [JUNIOR, 'You handled him last time. Joey handles things so they stay handled.', junior],
  ]);
  { // Joey comes round the end of the bench to say his piece to Nico's face.
    const pos = mikey.group.position, x0 = pos.x, z0 = pos.z, t0 = g.time;
    mikey.set('walk', 0.9);
    g.updaters.push(() => { const k = Math.min(1, (g.time - t0) / 2); pos.x = x0 + 0.1 * k - Math.sin(k * Math.PI) * 0.5; pos.z = z0 + 3.4 * k; mikey.group.rotation.y = k < 1 ? SOUTH : toward(pos, p.pos); if (k >= 1) mikey.set('idle'); return k < 1 && g.tracked.has(mikey.group); });
    g.cam.fixed = { pos: new THREE.Vector3(B.x + 3.4, by + 1.5, B.z + 3.2), look: new THREE.Vector3(B.x - 0.6, by + 1.2, B.z + 0.9) };
  }
  await talk(g, [
    [MIKEY, 'Both of them, Sergio says.', mikey],
    [TONY, "Not Enzo. You want an example, make it Keane. Enzo I'll make understand myself.", p],
  ]);
  junior.layer?.('say3', { once: true });
  shot(g, spot(B, 1.5, 4.4), spot(B, -0.1, 0.2), 1.45, 1.05);
  await talk(g, [
    [JUNIOR, '...Keane, then. And your nephew gets a lesson he remembers.', junior],
    [TONY, "He'll remember.", p],
  ]);
  { // The old man gets up, shakes out the bag, and goes to his car with Joey a step behind. Nico stays where he is.
    junior.set('idle'); junior.group.position.z = B.z + 0.7;
    g.untrack(bag);
    const way = [spot(B, 2, 2), spot(park.kerb, -3, 2), spot(park.kerb, -2.4, -7.6)];
    stops.push(mill(g, junior, way, { pace: 1.25 }), mill(g, mikey, [spot(B, 1, 2.6), spot(park.kerb, -4.4, 2.4), spot(park.kerb, -3.6, -7)], { pace: 1.3 }));
    g.cam.fixed = { pos: new THREE.Vector3(B.x - 2.6, by + 1.6, B.z + 3.6), look: new THREE.Vector3(B.x + 6, by + 1.1, B.z + 1.2) };
    await say(g, '', 'Nico stayed on the bench a while after they had gone. He knew exactly what he had agreed to.', 5.2);
  }
  await cut(g, () => { for (const st of stops) st(); dismiss(g, junior, mikey); for (const o of others) g.untrack(o.group); g.untrack(wheel.group); g.removeCar(theirs); for (const bd of birds) g.untrack(bd.grp); p.pose = null; p.pos.set(B.x + 0.5, 0, B.z + 1.1); g.cam.fixed = null; g.cam.yaw = p.heading = EAST; });
  p.locked = false;
  const club = await intoBing(g, 'Find Enzo and Duffy at the <b>Pink Pelican</b>.', club => {
    chris = actor(g, 'christopher', spot(club.door, -1, -2.2), SOUTH);
    brendan = actor(g, 'brendan', spot(club.door, 1.4, -2.4), SOUTH, 'talk');
  });
  await cut(g, () => {
    place(g, club.door, NORTH, bing.park);
    frame(g, p.pos, spot(club.door, 0, -2.3), { dist: 5 });
  }, 0.4);
  await talk(g, [
    [TONY, "Lay low. Both of you. Nobody goes near Haskell, nobody goes near my uncle's people. You don't exist for a month.", p],
    [BRENDAN, "Sergio's an old man with a hat. What's he gonna—", brendan],
  ]);
  await punch(g, p, brendan);
  await talk(g, [
    [TONY, "You've been warned. That's more than you'll get from them.", p],
    [CHRIS, 'T. What did he say? What did Sergio say?', chris],
    [TONY, 'Lay low.', p],
  ]);
  await cut(g, () => { dismiss(g, chris, brendan); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. The Motel ----------
// Avi Rosen's son-in-law will not grant a divorce without half the motel. Nico takes the job.

async function theMotel(g) {
  const { satriale, motel } = g.places, p = g.player, t = satriale.table;
  let shlomo, ariel, paulie, silvio;

  await g.wait(1);
  g.hud.card('The Motel', "Mancuso's");
  await phone(g, SILVIO, "There's a man here with a hat and a problem. Says Morty sent him. Says he pays.");
  g.hud.card();
  shlomo = actor(g, 'shlomo', spot(t, 0.95, 0), WEST, 'sit'); // there before he arrives
  await reach(g, satriale.kerb, "Meet the man at <b>Mancuso's</b>.");

  p.locked = true;
  await cut(g, () => {
    place(g, spot(t, -1.5, 2.1), NORTH, satriale.kerb);
    p.heading = toward(p.pos, t);
    shot(g, spot(t, 2.8, 4.6), spot(t, -0.3, 0.5), 1.6, 1.1);
  });
  await talk(g, [
    [SHLOMO, 'My daughter wants a divorce. In our faith the husband must grant it, and he will not. He says: half the motel, or she stays married.', shlomo],
    [TONY, "And you'd like someone to explain the situation to him.", p],
    [SHLOMO, "Twenty-five thousand. He is at the motel every evening, he counts the towels.", shlomo],
    [TONY, "Twenty-five. Done. Go home, Mr. Rosen.", p],
  ]);
  await cut(g, () => {
    dismiss(g, shlomo);
    paulie = actor(g, 'paulie', spot(t, -3, 3.4), EAST); silvio = actor(g, 'silvio', spot(t, 3, 3.6), WEST);
    g.cam.fixed = null;
  });
  const a = follower(g, paulie), b = follower(g, silvio, { lead: a });
  p.locked = false;
  g.hud.objective('Get in the <b>car</b> with Augie and Frankie.');
  await g.until(() => p.car);
  await reach(g, motel.kerb, 'Drive to the <b>Rosen Motor Lodge</b>.', { how: 'car' });
  // The office. Eli is behind his desk where he always is; two of his cousins are in the court, pretending to sweep it.
  const OFFICE = g.places.rooms.MOTEL, odoor = g.places.doors.filter(d => d.inside === OFFICE.inside).sort((u, v) => Math.hypot(u.outside.x - motel.office.x, u.outside.z - motel.office.z) - Math.hypot(v.outside.x - motel.office.x, v.outside.z - motel.office.z))[0];
  const thug = (at, h, state) => { const m = makeHuman({ ...randomPedLook(), body: 'male' }); m.group.position.set(at.x, at.y ?? groundAt(at.x, at.z), at.z); m.group.rotation.y = h; m.set(state); g.track(m.group); return m; };
  const helpers = [thug(spot(motel.court, 4, -4), SOUTH, 'idle'), thug(spot(motel.court, 6, 3), WEST, 'talk')];
  for (const amb of OFFICE.ambient) amb.group.visible = false;        // the old man at the desk is at prayers
  ariel = actor(g, 'ariel', roomSpot(OFFICE, 0.2, -3.2), SOUTH);
  try {
    await reach(g, odoor.outside, 'Eli is in the <b>office</b>. Go in.', { r: 1.8, how: 'foot' });
    await enter(g, OFFICE);
    await reach(g, roomSpot(OFFICE, 0.2, -1.2), 'Find <b>Eli</b>: he is behind the desk.', { r: 1.3, how: 'foot' });
    p.locked = true;
    p.pos.set(OFFICE.X + 0.2, 0, OFFICE.Z - 1.3); p.heading = NORTH;
    a.stay = b.stay = true;
    for (const [who, dx] of [[paulie, -1.5], [silvio, 1.6]]) { who.group.visible = true; who.group.position.set(OFFICE.X + dx, OFFICE.Y, OFFICE.Z + 0.4); who.group.rotation.y = NORTH; who.set('idle'); }
    a.pos.copy(paulie.group.position); b.pos.copy(silvio.group.position);
    g.cam.fixed = inRoom(OFFICE, [3.4, 0.9], [-0.2, -2.6], 1.6, 1.25).cam;
    await talk(g, [
      [ARIEL, "You're the ones Avi sent. I know what you are.", ariel],
      [TONY, 'Then you know how this ends. Sign the paper.', p],
      [ARIEL, "My grandfather kept a vineyard through two wars and a flood. You think a man with a sore leg scares me? You're weather.", ariel],
      [TONY, "Then we'll do this the Roman way.", p],
    ]);
    // He comes round the end of the desk; the cousins come in from the court when they hear it start.
    { const pos = ariel.group.position, t0 = g.time, x0 = pos.x, z0 = pos.z; ariel.set('walk', 1.2);
      g.updaters.push(() => { const k = Math.min(1, (g.time - t0) / 1.6); pos.x = x0 + 3.2 * Math.min(1, k * 1.8); pos.z = z0 + Math.max(0, k - 0.5) * 2 * 2.4; ariel.group.rotation.y = k < 0.55 ? EAST : SOUTH - 0.6; return k < 1; });
      await g.wait(1.7); }
    for (const [k, h] of helpers.entries()) { h.group.position.set(OFFICE.inside.x + (k ? 0.9 : -0.9), OFFICE.Y, OFFICE.inside.z + 0.4); h.group.rotation.y = NORTH; h.set('idle'); }
    g.sfx?.door();
    const fight = [g.makeEnemy(ariel, { health: 140, damage: 9, cash: 0 }), ...helpers.map(h => g.makeEnemy(h, { health: 50, damage: 6, cash: 25 }))];
    fight[0].die = () => { fight[0].health = 1; fight[0].human.after = null; fight[0].human.set('down'); fight[0].ai = null; fight[0].stays = true; };
    const mark = quarry(g, fight[0]);
    fistsOnly(g, true);
    g.cam.fixed = null; a.stay = b.stay = false;
    p.locked = false;
    g.hud.objective('<b>Beat it into him.</b> Eli is under the arrow. He has help. &nbsp; <b>Click</b> or <b>E</b>.');
    await g.until(() => fight[0].ai === null && fight.slice(1).every(n => n.dead));
    mark();
    g.hud.objective();
    fistsOnly(g, false);
    g.removeNpc(ariel);
    p.locked = true;
    a.stay = b.stay = true;
    approach(g, ariel, 1.6);
    frame(g, p.pos, ariel.group.position, { dist: 3.8, height: 1.4, lift: 0.7 });
    await talk(g, [
      [ARIEL, "Do what you want. I don't sign. I don't sign!", ariel],
      [TONY, "Frankie. Call Morty. Ask him what they take off a man who won't give his wife a divorce.", p],
    ]);
    silvio.arm('phone'); silvio.layer('phone');
    await phone(g, HESH, 'In my experience, Nicholas? Everything below the belt. The paper starts to look reasonable after that.');
    silvio.layer(null); silvio.arm(false);
    await talk(g, [[TONY, 'Augie. The bolt cutters are in the trunk.', p]]);
    { // Augie goes out to the car and comes back in with them. He takes his time. That is the point.
      const pos = paulie.group.position, back = { x: pos.x, z: pos.z }, out = { x: OFFICE.inside.x, z: OFFICE.inside.z + 0.9 };
      const walk = (to, secs) => new Promise((res, rej) => { const x0 = pos.x, z0 = pos.z, t0 = g.time; paulie.set('walk', 1); paulie.group.rotation.y = toward(pos, to); g.updaters.push(() => { const k = Math.min(1, (g.time - t0) / secs); pos.x = x0 + (to.x - x0) * k; pos.z = z0 + (to.z - z0) * k; return k < 1; }); g.wait(secs).then(res, rej); });
      await walk(out, 1.6); g.sfx?.door(); paulie.group.visible = false;
      await say(g, '', 'A car door. A trunk. Nobody in the office said anything.', 3);
      const cutters = new THREE.Group(), red = new THREE.MeshLambertMaterial({ color: 0xd8342c }), steel = new THREE.MeshLambertMaterial({ color: 0x8a8d96 });
      for (const sd of [-1, 1]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 5), red); h.position.set(sd * 0.05, -0.2, 0); h.rotation.z = sd * 0.14; cutters.add(h); } const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.03), steel); jaw.position.y = 0.12; cutters.add(jaw);
      cutters.position.set(0.3, 0.95, 0.15); cutters.rotation.x = 1.2; paulie.group.add(cutters);
      g.sfx?.door(); paulie.group.visible = true;
      await walk({ x: ariel.group.position.x - 0.9, z: ariel.group.position.z + 0.8 }, 2); paulie.set('idle'); paulie.group.rotation.y = toward(pos, ariel.group.position);
      void back;
      await talk(g, [
        [PAULIE, 'These are for chain link. I never tried them on anything softer.', paulie],
        [ARIEL, '...Wait. Wait! Give me the paper. Give me the paper.', ariel],
      ]);
      // The paper goes down to him, he signs it on the carpet, and it comes back up.
      const paper = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.006, 0.32), new THREE.MeshLambertMaterial({ color: 0xf4f4f0 })); paper.position.set(ariel.group.position.x + 0.3, OFFICE.Y + 0.02, ariel.group.position.z + 0.4); g.track(paper);
      p.human.play('kneel', 'idle');
      await g.wait(2.2);
      await handover(g, null, { from: { x: paper.position.x, z: paper.position.z, y: OFFICE.Y + 0.05 }, hex: 0xf4f4f0, sound: false });
      g.untrack(paper); paulie.group.remove(cutters);
    }
  } finally { for (const amb of OFFICE.ambient) amb.group.visible = true; }
  await fade(g, 1, 1);
  await say(g, '', 'Eli signed. Avi got his daughter back. Nico, who had been promised twenty-five thousand, took twenty-five per cent of the motel instead.');
  await phone(g, SHLOMO, 'A golem I made. A Frankenstein.');
  await say(g, TONY, 'Enjoy the seventy-five per cent, Mr. Rosen.');
  a.on = b.on = false;
  dismiss(g, ariel, paulie, silvio, ...helpers);
  g.pardon();
  g.cam.fixed = null;
  place(g, spot(motel.court, 0, 6), SOUTH);
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, '25% of a motel', 6000);
}

// ---------- 5. Denial ----------
// Dr. Vos names the stages. Leo is worse. On the way to the car, a stranger finds out which stage Nico is in.

async function denial(g) {
  const { melfi, hospital, wardRoom } = g.places, p = g.player;

  await g.wait(1);
  await toMelfi(g);
  await therapy(g, [
    [MELFI, 'Your friend is dying.'],
    [TONY, "He's got the best doctors in the state. He's a strong guy."],
    [MELFI, 'When someone we care about is dying, we pass through stages. Denial. Anger. Bargaining. Depression. And then, if we are lucky, acceptance.'],
    [TONY, "I'm not on a stage. I'm in a chair."],
    [MELFI, 'Which one would you say you are in?'],
    [TONY, "...Same time next week."],
  ]);
  place(g, melfi.door, 0);
  g.tonyCar.pos.set(melfi.kerb.x, 0, melfi.kerb.z); g.tonyCar.heading = melfi.kerb.h; g.tonyCar.speed = 0;
  g.cam.yaw = Math.PI * 0.75;
  await fade(g, 0, 1);
  g.hud.card('Not Me', 'Paloma General Hospital');
  p.locked = false;
  await g.wait(2.5);
  g.hud.card();
  await reach(g, hospital.kerb, 'Drive to the <b>hospital</b>.');
  await intoWard(g);

  await roomScene(g, wardRoom, room => ({
    jackie: lying(g, 'jackie', room.bed, EAST),
    rosalie: actor(g, 'rosalie', room.chair, -1.25, 'sit'),
    tony: actor(g, 'tony', { x: room.inside.x - 0.4, y: room.bed.y - 0.95, z: room.inside.z + 0.3 }, NORTH),
  }), async cast => {
    const C = wardCams(g), bed = wardRoom.bed, at = (dx, dz) => ({ x: bed.x + dx, y: C.floor, z: bed.z + dz }), way = { x: wardRoom.inside.x, y: C.floor, z: wardRoom.inside.z + 1.2 };
    g.cam.fixed = C.wide;
    await walkTo(g, cast.tony, [at(2.2, 3), at(0.5, 1.7)], 1.1);
    cast.tony.group.rotation.y = toward(cast.tony.group.position, at(-0.6, 0));
    g.cam.fixed = C.jackie;
    await talk(g, [[JACKIE, 'Nico. You hear what Sergio is doing. With your nephew.']]);
    g.cam.fixed = C.tony;
    await talk(g, [[TONY, 'I hear everything, Leo. Rest.', cast.tony]]);
    // The nurse, with the next bag: in at the door, round the foot of the bed, a minute at the stand, and out again.
    const nurse = extraAt(g, way, NORTH, 'idle', { body: 'female', shirt: 0xf4f4f0, tee: true, pants: 0xf4f4f0, shoes: 0xf2efe8, hair: 0x2a1a14, hairMesh: 'long' });
    g.cam.fixed = C.door;
    g.sfx?.door();
    const round = walkTo(g, nurse, [at(3.2, 2.6), at(2.2, -0.4), at(1.9, -1)], 1.4).then(async () => { nurse.group.rotation.y = WEST; nurse.play('interact', 'idle'); await g.wait(1.4); nurse.play('interact', 'idle'); await g.wait(1.2); });
    await say(g, 'Nurse', 'Do not mind me. This one is finished, and he will not tell you when it hurts, so I come and look.', 4);
    await round;
    g.cam.fixed = C.jackie;
    await talk(g, [[JACKIE, "When I'm gone. Don't let it be a war. Promise me that."]]);
    const out = walkTo(g, nurse, [at(2.2, -0.4), at(3.2, 2.6), way], 1.4).then(() => { g.untrack(nurse.group); g.sfx?.door(); });
    g.cam.fixed = C.tony;
    await talk(g, [[TONY, "You're not going anywhere.", cast.tony]]);
    g.cam.fixed = C.rosalie;
    await talk(g, [[ROSALIE, 'He needs to sleep now, Nico.', cast.rosalie]]);
    g.cam.fixed = C.jackie;
    await talk(g, [[JACKIE, 'Promise me.']]);
    await out;
    g.cam.fixed = C.wide;
    cast.tony.play('interact', 'idle');
    await say(g, '', 'Nico did not promise. He straightened the blanket,', 2.6);
    walkTo(g, cast.tony, [at(2.2, 3), way], 1.2).catch(() => {});
    await say(g, '', 'and left.', 2.2);
  });
  outOfHospital(g);
  place(g, spot(hospital.door, 0, -2), SOUTH, hospital.kerb);
  const stranger = makeHuman(randomPedLook());
  stranger.group.position.set(hospital.door.x + 1.2, groundAt(hospital.door.x, hospital.door.z + 4), hospital.door.z + 4); stranger.group.rotation.y = NORTH;
  g.track(stranger.group);
  await fade(g, 0, 1);
  await say(g, '', 'On the way to the car, a stranger told Nico to watch where he was walking.');
  await talk(g, [['Stranger', "Hey. Watch it, fat man. You own the sidewalk?", stranger]]);
  const mark = g.makeEnemy(stranger, { health: 80, damage: 8, cash: 60 });
  fistsOnly(g, true);
  p.locked = false;
  g.hud.objective('<b>Anger.</b>');
  await allDown(g, [mark]);
  g.hud.objective();
  fistsOnly(g, false);
  g.pardon();
  await say(g, TONY, "...Sorry. Sorry about that. Here, that's for the dry cleaning.");
  await say(g, '', 'Somebody at the front desk had already picked up a telephone.', 2.8);
  await loseHeat(g, 2, 'A man beaten in a hospital car park. <b>Lose the police.</b>');
  await passed(g, 'Street cred +');
}

// ---------- 6. The Benefit ----------
// Gina's fundraiser. Father Tom, the Amatos doing the food, and a thing Dolores has carried for years.

async function theBenefit(g) {
  const { home } = g.places, p = g.player;
  const cast = {};

  await g.wait(1);
  g.hud.card('The Benefit', 'The Bellacosta house');
  await phone(g, CARMELA, "The benefit is tonight. The Amatos are doing the food, Father Tom is coming, and you are coming, Nicholas. In a jacket.");
  g.hud.card();
  // He is at home already. The evening comes to him: the garden fills while the light goes.
  const crowd = [];
  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'By eight the garden was full of people who had paid two hundred dollars a head to eat ziti off the good plates.', 4.4);
  if (p.car) { p.car.speed = 0; g.leaveCar(); }
  g.tonyCar.pos.set(home.car.x, 0, home.car.z); g.tonyCar.heading = home.car.h; g.tonyCar.speed = 0;
  g.setNight(1);
  place(g, spot(home.drive, 0, -8), EAST);
  const at = (dx, dz) => spot(home.patio, dx, dz), dress = benefitDress(g);
  cast.carmela = actor(g, 'carmela', at(2.2, 2.8), WEST);
  cast.charmaine = actor(g, 'charmaine', at(4.2, 1.4), WEST);
  cast.phil = actor(g, 'priest', at(-3, 4), EAST, 'talk');
  cast.meadow = actor(g, 'meadow', at(-4.5, 5), WEST);
  cast.aj = actor(g, 'aj', spot(home.pool, -1.4, 3.5), NORTH);
  cast.artie = actor(g, 'artie', spot(home.drive, 3, -3), SOUTH);
  cast.g1 = actor(g, 'hesh', at(-1, 7), EAST); cast.g2 = actor(g, 'rosalie', at(1, 7.4), WEST, 'talk');
  { // The paying public: at the tables, at the bar by the pool, in a line for the food; two girls from Gus's going round with trays.
    const guest = (where, h, state, look) => { const who = extraAt(g, where, h, state, look); crowd.push(who); return who; };
    const DRESSED = [{ jacket: 0x23232b, shirt: 0xf4f4f0, tie: 0x8a1c2a, tucked: true, pants: 0x23232b, hair: 0x8d8a8e, age: 0.5 }, { body: 'female', shirt: 0x8a1c2a, sleeves: 'long', pants: 0x16161c, hair: 0x2a1a14, hairMesh: 'long' }, { jacket: 0x3d4658, shirt: 0x9fd0f5, tucked: true, pants: 0x3d4658, hair: 0x2b1b12, bulk: 1.15 }, { body: 'female', shirt: 0x1f5a3a, sleeves: 'long', pants: 0x16161c, hair: 0xc9a14a, hairMesh: 'long' },
      { jacket: 0x4a4652, shirt: 0xf4f4f0, tie: 0x2c3a5a, tucked: true, pants: 0x4a4652, hair: 0xb9b6b0, hairStyle: 'balding', glasses: 'clear', age: 0.7 }, { body: 'female', shirt: 0x2c3a5a, sleeves: 'long', pants: 0x2c3a5a, hair: 0x8d8a8e, hairMesh: 'long', age: 0.6 }];
    dress.seats.forEach((st, k) => { if (k % 4 < 2 || k === 7) guest({ x: st.x, z: st.z }, st.h, k % 3 ? 'sit' : 'sit', DRESSED[k % 6]); });
    guest(at(27.6, 8.5), WEST, 'idle', { shirt: 0xf4f4f0, sleeves: 'long', tucked: true, pants: 0x23232b, hair: 0x2b1b12, hairMesh: 'parted' });
    guest(at(24.5, 7.5), EAST, 'talk', DRESSED[2]); guest(at(24.5, 9.6), EAST, 'idle', DRESSED[3]);
    guest(at(3, -2.8), NORTH, 'idle', DRESSED[0]); guest(at(4.2, -2.6), NORTH, 'talk', DRESSED[1]); guest(at(5.5, -2.8), NORTH, 'idle', DRESSED[4]);
    guest(at(-6.8, 3), SOUTH + 0.8, 'idle', DRESSED[5]);   // somebody reading the board with the thermometer on it
    const WAIT = { body: 'female', shirt: 0xf4f4f0, sleeves: 'long', pants: 0x16161c, hair: 0x111111, hairMesh: 'long' };
    mill(g, guest(at(3, -1.6), 0, 'walk', WAIT), [at(3, -1.6), at(-2.6, 2.6), at(-5, 9), at(-1, 10), at(2.4, 10.4), at(6.2, 4)], { pace: 1.3, pause: 2.4 });
    mill(g, guest(at(-8, 12), 0, 'walk', { ...WAIT, hair: 0xb5392a }), [at(-8, 12), at(-4, 12.6), at(0, 13), at(-3, 8), at(-7.6, 8.4)], { pace: 1.2, pause: 3 });
    crowd.push(propCar(g, spot(home.guest, 0, 0), home.guest.h, 0x23232b, 'sedan'), propCar(g, spot(home.guest, 7.5, 0), home.guest.h, 0x8a1c2a, 'coupe'), propCar(g, spot(home.guest, -7.5, 0), home.guest.h, 0xf4f4f0, 'sedan'));
  }
  g.cam.fixed = null;
  await fade(g, 0, 1.2);
  p.locked = false;

  await reach(g, cast.phil.group.position, 'Say hello to <b>Father Tom</b>.', { r: 1.7, how: 'foot' });
  p.locked = true;
  approach(g, cast.phil);
  frame(g, p.pos, cast.phil.group.position, { dist: 4 });
  await talk(g, [
    [PHIL, "Nico. Gina tells me you've been under a strain.", cast.phil],
    [TONY, 'Gina tells you a lot, Father.', p],
    [PHIL, 'Only what she needs to. The ziti, by the way, is a religious experience.', cast.phil],
    [TONY, "That's Gus's. Dolores's. Enjoy it, Father.", p],
  ]);
  g.cam.fixed = null;
  p.locked = false;

  await reach(g, cast.artie.group.position, 'Give Gus a hand with the <b>wine</b>.', { r: 1.8, how: 'foot' });
  p.locked = true;
  approach(g, cast.artie);
  p.human.play('pickup', 'idle');
  await g.wait(1);
  await talk(g, [
    [ARTIE, "Dolores's doing the whole thing with two cooks. We lost the staff when we lost the restaurant.", cast.artie],
    [TONY, "You'll have a new place by spring. I'm telling you.", p],
    [ARTIE, "From your mouth. Take that one to the patio, it's the good stuff.", cast.artie],
  ]);
  p.locked = false;
  { const crate = dress.crates[dress.crates.length - 1]; let held = true;
    g.updaters.push(() => { if (!held || !crate.parent) return false; crate.position.set(p.pos.x + Math.sin(p.heading) * 0.42, groundAt(p.pos.x, p.pos.z) + 1.02, p.pos.z + Math.cos(p.heading) * 0.42); crate.rotation.y = p.heading; return true; });
    await reach(g, home.patio, 'Carry the case to the <b>patio</b>.', { r: 2, how: 'foot' });
    p.locked = true;
    p.human.play('pickup', 'idle');
    await g.wait(0.6);
    held = false; crate.position.set(home.patio.x - 0.6, groundAt(home.patio.x, home.patio.z) + 0.16, home.patio.z + 0.6); crate.rotation.y = 0.3;
    await g.wait(0.4); }

  // Across the patio, Dolores has had enough of being pointed at.
  await cut(g, () => {
    cast.carmela.group.position.set(home.patio.x + 1, groundAt(home.patio.x, home.patio.z), home.patio.z + 2.2); cast.carmela.group.rotation.y = EAST;
    cast.charmaine.group.position.set(home.patio.x + 3.2, groundAt(home.patio.x, home.patio.z), home.patio.z + 2.2); cast.charmaine.group.rotation.y = WEST;
    shot(g, spot(home.patio, 2.1, 5.8), spot(home.patio, 2.1, 2.2), 1.6, 1.3);
  }, 0.5);
  await talk(g, [
    [CARMELA, 'Dolores, the glasses go on the left, and could you tell your girl the ice—', cast.carmela],
    [CHARMAINE, "You can stop pointing, Gina. I know where the kitchen is. I've been in it.", cast.charmaine],
    [CARMELA, "I didn't mean anything by—", cast.carmela],
    [CHARMAINE, 'When you two were engaged, and you went to Florida with your mother? Nico and I spent a weekend. It was nothing. I just want you to stop looking at me like the help.', cast.charmaine],
  ]);
  await say(g, '', 'Gina said nothing. She moved the glasses to the left herself.');
  await cut(g, () => { g.cam.fixed = null; p.pos.set(home.drive.x, 0, home.drive.z); p.heading = EAST; g.cam.yaw = EAST; });
  await phone(g, SILVIO, "Tone. It's tonight. Joey's people picked up the kid an hour ago.");
  await say(g, TONY, 'Both of them?');
  await phone(g, SILVIO, 'Both.');
  await say(g, TONY, "...I'm at a benefit for the pediatric wing. I don't know anything.");
  await cut(g, () => { dismiss(g, ...Object.values(cast)); for (const who of crowd) { if (who.group) g.untrack(who.group); else g.removeCar(who); } dress.clear(); g.setNight(0); });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 7. Acceptance ----------
// Played as Enzo. Duffy does not come to the Pelican. Joey Finelli does. Then Lucia sings.

async function acceptance(g) {
  const { bing, marsh, school } = g.places, p = g.player, tony = p.human;
  let mikey, goon;

  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'That night Enzo waited for Duffy at the Pelican. Duffy never came.');
  if (p.car) g.leaveCar();
  g.setNight(1);
  const chris = makeLook('christopher');
  g.setPlayer(chris);
  place(g, bing.door, SOUTH);
  // He goes looking: the cafe, the motor lodge, and last of all Duffy's own door.
  g.cam.fixed = null;
  const ride = propCar(g, bing.park, bing.park.h, 0x8a1c2a, 'coupe'), { cafe, motel, flat, diner } = g.places, FLAT = g.places.rooms.BRENDAN, home = flat || diner;
  g.hud.fade(0, 1.2);
  await playing(g, 'Enzo Ricci', "Nico's nephew. You play him in this one");
  p.locked = false;
  await wantCar(g, ride, 'Get in the <b>red coupe</b>, and go and look for Duffy.');
  ride.driverless = false;
  await reach(g, cafe.kerb, '<b>Drive</b> to the cafe. He is there most nights.', { how: 'car', r: 7 });
  await say(g, '', "Duffy's car was not outside the cafe. Nobody inside had seen him since Tuesday.");
  await reach(g, motel.kerb, '<b>Drive</b> to the motor lodge. He keeps a room.', { how: 'car', r: 7 });
  await say(g, '', 'At the motor lodge the night man looked at the floor, and said room nine was paid up and empty.');
  // His place. The body is there before Enzo is: in the bath, the water gone dark, the radio still on.
  const tubWater = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.02, 0.66), new THREE.MeshLambertMaterial({ color: 0x5a1c24 })); tubWater.position.set(FLAT.tubMid.x, FLAT.tubMid.y + 0.24, FLAT.tubMid.z); g.track(tubWater);
  const body = lying(g, 'brendan', FLAT.tub, EAST);
  await reach(g, home.kerb, "<b>Drive</b> to Duffy's place.", { how: 'car', r: 7 });
  await say(g, '', 'His car was in its space. The curtains were shut. They had been shut that morning too, which he had not thought about until now.', 4.6);
  await reach(g, home.door, 'The door is not locked. Go <b>in</b>.', { r: 1.8, how: 'foot' });
  const way = await enter(g, FLAT);
  await say(g, CHRIS, 'Duffy? ...You left the radio on, you mook.', 2.8);
  await reach(g, FLAT.bathDoor, 'Find the <b>bathroom</b>: there is a light on in there.', { r: 1.1, how: 'foot' });
  p.locked = true;
  await cut(g, () => {
    p.pos.set(FLAT.X + 2.45, 0, FLAT.Z - 1.9); p.heading = toward(p.pos, FLAT.tubMid);
    g.cam.fixed = { pos: new THREE.Vector3(FLAT.X + 2.5, FLAT.Y + 1.95, FLAT.Z + 0.35), look: new THREE.Vector3(FLAT.tubMid.x - 0.2, FLAT.Y + 0.5, FLAT.tubMid.z) }; // from the doorway: his back, and over his shoulder what is in the bath
  }, 0.5);
  await say(g, '', 'Duffy was in the bath. The water had gone cold and dark, and there was a small hole where his left eye had been.', 4.6);
  p.human.play('kneel', 'idle');
  await talk(g, [[CHRIS, 'Duffy. ...Duffy, you stupid... You stupid...', p]]);
  await say(g, '', 'A message job. The old men send them that way: through the eye, so that everybody who sees it knows what he saw that he should not have.', 5);
  // And the men who sent it have been waiting for him to find it.
  mikey = actor(g, 'mikey', { x: FLAT.inside.x + 0.2, y: FLAT.Y, z: FLAT.inside.z + 0.6 }, NORTH); mikey.arm(true);
  goon = actor(g, 'trucker', { x: FLAT.inside.x - 0.9, y: FLAT.Y, z: FLAT.inside.z + 0.9 }, NORTH);
  g.sfx?.door();
  await cut(g, () => {
    p.pos.set(FLAT.bathDoor.x - 0.4, 0, FLAT.bathDoor.z + 0.5); p.heading = toward(p.pos, mikey.group.position);
    g.cam.fixed = inRoom(FLAT, [-3.9, -2.2], [0.6, 0.8], 1.6, 1.25).cam;
  }, 0.35);
  mikey.set('aim'); mikey.group.rotation.y = toward(mikey.group.position, p.pos);
  walkTo(g, goon, [{ x: FLAT.X + 0.2, z: FLAT.Z + 0.6 }, { x: p.pos.x - 1, z: p.pos.z + 0.6 }], 1.5).then(() => { goon.group.rotation.y = toward(goon.group.position, p.pos); }).catch(() => {});
  await talk(g, [
    [MIKEY, "Enzo Ricci. You found him. Good. That saves me describing it.", mikey],
    [CHRIS, 'Joey. He was a kid. He was a stupid kid.', p],
    [MIKEY, "He was told. So were you. Sergio wants a word. Hands where I can see them, and walk to the car.", mikey],
  ]);
  await fade(g, 1, 1.2);
  for (const h of way.hide || []) h.group.visible = true;
  p.inside = null;
  g.untrack(tubWater); dismiss(g, body);
  if (g.cars.includes(ride)) g.removeCar(ride);
  await say(g, '', 'They drove west, out past the last road, where the city stops and the reeds start.');

  // The marsh. Their car on the hard ground with its lamps on; the reeds; the water. He is walked down to it.
  const M0 = marsh, lamps = [];
  const theirs = propCar(g, spot(M0, 10, 1.5), WEST, 0x16161c, 'sedan');
  for (const s2 of [-1, 1]) { // the beams
    const beam = new THREE.Mesh(new THREE.ConeGeometry(1.2, 9, 12, 1, true).rotateZ(-Math.PI / 2).translate(-4.5, 0, 0), new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.set(M0.x + 7.8, groundAt(M0.x + 8, M0.z) + 0.75, M0.z + 1.5 + s2 * 0.6); g.track(beam); lamps.push(beam);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff6d8 })); eye.position.set(M0.x + 7.75, groundAt(M0.x + 8, M0.z) + 0.75, M0.z + 1.5 + s2 * 0.6); g.track(eye); lamps.push(eye);
  }
  place(g, spot(M0, 6.2, 0.6), WEST);
  mikey.walking = goon.walking = null;                 // (whatever they were doing in the flat, they are not doing it here)
  mikey.group.position.set(M0.x + 7.6, groundAt(M0.x + 7.6, M0.z - 0.4), M0.z - 0.4); mikey.group.rotation.y = WEST; mikey.arm(true); mikey.set('aim');
  goon.group.position.set(M0.x + 7.2, groundAt(M0.x + 7.2, M0.z + 3), M0.z + 3); goon.group.rotation.y = WEST; goon.set('idle');
  const torch = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3.2, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, 1.6), new THREE.MeshBasicMaterial({ color: 0xfff6d8, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  torch.position.set(0.25, 1.05, 0.2); goon.group.add(torch);
  g.cam.fixed = null; g.cam.yaw = WEST; g.cam.pitch = 0.2;
  await fade(g, 0, 1.2);
  // He walks, with the gun behind him. If he stops, he is told.
  { const m = g.addMarker(M0.x + 0.6, M0.z + 0.2, 1.3); let nag = g.time + 4;
    p.locked = false;
    g.hud.objective('<b>Walk</b> down to the water. Do not turn round.');
    await g.until(() => {
      const mp = mikey.group.position, dx = p.pos.x - mp.x, dz = p.pos.z - mp.z, d = Math.hypot(dx, dz);
      if (d > 1.9) { const step = Math.min(0.03, d - 1.8); mp.x += dx / d * step * 2; mp.z += dz / d * step * 2; mp.y = groundAt(mp.x, mp.z); mikey.group.rotation.y = Math.atan2(dx, dz); }
      const gp = goon.group.position; gp.x += (p.pos.x + 1.6 - gp.x) * 0.02; gp.y = groundAt(gp.x, gp.z); goon.group.rotation.y = toward(gp, p.pos);
      if (g.time > nag && p.motion === 'idle') { nag = g.time + 5; say(g, MIKEY, ['Walk.', 'Keep walking, Ricci.', 'I did not say stop.'][Math.floor(g.time) % 3], 1.8).catch(() => {}); }
      return near(p.pos, m, 1.5);
    });
    g.removeMarker(m); g.hud.objective(); }
  p.locked = true;
  p.pos.set(M0.x + 0.6, 0, M0.z + 0.2); p.heading = WEST;
  await say(g, MIKEY, 'That is far enough. On your knees. Look at the water.', 3);
  g.hud.objective('On your knees: press <b>F</b>.');
  g.consume('KeyF'); await g.until(() => g.consume('KeyF'));
  g.hud.objective();
  p.pose = 'crouch';
  { const mp = mikey.group.position; mp.set(M0.x + 1.75, groundAt(M0.x + 1.75, M0.z + 0.5), M0.z + 0.5); mikey.group.rotation.y = toward(mp, p.pos); mikey.set('aim');
    const gp = goon.group.position; gp.set(M0.x + 2.4, groundAt(M0.x + 2.4, M0.z - 2.4), M0.z - 2.4); goon.group.rotation.y = toward(gp, p.pos); }
  shot(g, spot(M0, -3.4, 3), spot(M0, 1.4, 0.2), 1.1, 0.9);            // low, from the reeds: his face, the gun behind it, the lamps behind that
  await talk(g, [
    [MIKEY, "Duffy Keane is in his bathtub with a hole where his eye was. You saw. You're the lucky one, Ricci.", mikey],
    [CHRIS, 'Please. Joey. Please.', p],
  ]);
  g.cam.fixed = { pos: new THREE.Vector3(M0.x + 4.2, groundAt(M0.x + 4, M0.z) + 1.75, M0.z + 1.6), look: new THREE.Vector3(M0.x + 0.4, groundAt(M0.x, M0.z) + 0.9, M0.z + 0.1) }; // over the gun
  await talk(g, [
    [MIKEY, 'Sergio says you get to live. Say thank you.', mikey],
    [CHRIS, 'Thank you. Thank you.', p],
  ]);
  shot(g, spot(M0, -2.6, 1.2), spot(M0, 0.9, 0.3), 0.9, 0.95);         // close on him
  await g.wait(1.4);
  mikey.play('shoot', 'aim');
  g.sfx?.click?.();                                                     // the hammer, on nothing
  g.cam.sway = 1.2;
  p.human.play('hitHead', 'idle');
  await g.wait(0.9);
  g.cam.sway = 0;
  await say(g, '', 'He heard it. He was still there to hear it.', 2.8);
  shot(g, spot(M0, -3.4, 3), spot(M0, 1.4, 0.2), 1.1, 0.9);
  await talk(g, [
    [MIKEY, "That one was empty. The next one won't be. Haskell is finished. You are finished. Walk home.", mikey],
  ]);
  // They go back up to the car and leave him there; the lamps swing across him and are gone.
  mikey.arm(false);
  goon.group.remove(torch);
  const back = [walkTo(g, mikey, [spot(M0, 8.6, 0.2)], 1.5), walkTo(g, goon, [spot(M0, 8.6, 2.8)], 1.5)];
  g.cam.fixed = { pos: new THREE.Vector3(M0.x - 2.8, groundAt(M0.x - 2.8, M0.z) + 1.5, M0.z - 1.4), look: new THREE.Vector3(M0.x + 6, groundAt(M0.x, M0.z) + 1, M0.z + 1) };
  await Promise.all(back);
  g.sfx?.carDoor(); await g.wait(0.5); g.sfx?.carDoor();
  dismiss(g, mikey, goon);
  { const t0 = g.time, x0 = theirs.pos.x, z0 = theirs.pos.z;
    g.updaters.push(() => { const k = (g.time - t0) / 5; if (k > 1 || !g.cars.includes(theirs)) return false; theirs.heading = WEST + k * 2.6; theirs.pos.set(x0 + Math.sin(k * 2.6) * 6 + k * k * 30, 0, z0 + (1 - Math.cos(k * 2.6)) * 6); theirs.sync?.(); for (const l of lamps) l.visible = k < 0.25; return true; }); }
  await say(g, '', 'The car turned on the hard ground. For a second the lamps were on him, and then they were on the road, and then there were no lamps.', 5);
  await fade(g, 1, 1);
  g.removeCar(theirs); for (const l of lamps) g.untrack(l);
  p.pose = null;
  g.cam.fixed = null; g.cam.yaw = EAST; p.heading = EAST;
  await fade(g, 0, 1);
  await say(g, CHRIS, "...Walk home. From here.");
  p.locked = false;
  let tonyActor;
  const club = await intoBing(g, 'Get back to the <b>Pink Pelican</b>. Find a car.', club => {
    tonyActor = actor(g, 'tony', spot(club.door, 0.8, -2.4), SOUTH);
  });
  await cut(g, () => {
    place(g, club.door, NORTH, bing.park);
    frame(g, p.pos, tonyActor.group.position, { dist: 4.4 });
  }, 0.4);
  await talk(g, [
    [TONY, "Duffy's dead. You're alive because I asked an old man for a favour, and I'll be paying for it the rest of my life.", tonyActor],
    [CHRIS, "T. I didn't... they put a gun...", p],
    [TONY, "Don't. ...Sit down. Have a drink. Tomorrow you start being somebody I can use.", tonyActor],
  ]);
  await fade(g, 1, 1.2);
  dismiss(g, tonyActor);
  homeAsTony(g, tony);
  g.setNight(1);
  await say(g, '', "Across town, at Our Lady of the Bay, the choir was already on its second song.");
  const choir = [spot(school.lot, -4, -3), spot(school.lot, -2, -3), spot(school.lot, 0, -3), spot(school.lot, 2, -3), spot(school.lot, 4, -3)].map((at, n) => actor(g, n === 2 ? 'meadow' : n % 2 ? 'hunter' : 'dancer', at, SOUTH, 'talk'));
  place(g, spot(school.lot, 0, 6), NORTH);
  shot(g, spot(school.lot, 3, 9), spot(school.lot, 0, -1), 1.7, 1.3);
  await fade(g, 0, 1.2);
  await say(g, '', "Lucia sang. Nico sat in the third row and did not hear a note.");
  await say(g, '', 'Denial. Anger. Acceptance.');
  await fade(g, 1, 1.5);
  dismiss(g, ...choir);
  homeAsTony(g, tony);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode three complete', 4000);
}

// ========== Episode Four: Low Tide ==========

// A car the player must follow at a distance: it drives the roads toward `goal` and stops there.
// Resolves true when it arrives, false if the player falls too far behind for too long.
export async function tail(g, car, goal, text, { far = 95, close = 12 } = {}) {
  const p = g.player, blip = { x: car.pos.x, z: car.pos.z, color: '#ffffff' };
  g.blips.push(blip);
  g.hud.objective(text);
  let lost = 0, result = null;
  g.updaters.push(dt => {
    blip.x = car.pos.x; blip.z = car.pos.z;
    const d = Math.hypot(car.pos.x - p.pos.x, car.pos.z - p.pos.z);
    g.hud.objective(text + gauge(d, close, far));
    if (near(car.pos, goal, 20)) { result = true; car.nav = null; car.speed = 0; return false; }
    if (d > far) { lost += dt; if (lost > 6) { result = false; return false; } } else lost = 0;
    if (car.nav) car.nav.cruise = d < close ? 13 : 8.5; // she speeds up when something is on her bumper
    return true;
  });
  await g.until(() => result !== null);
  g.blips.splice(g.blips.indexOf(blip), 1);
  g.hud.objective();
  return result;
}
// How a tail is going: a pip on a line between "on his bumper" and "gone", and a word for it.
export function gauge(d, close, far) {
  const k = clamp((d - close) / (far - close), 0, 1), at = Math.round(k * 8), line = Array.from({ length: 9 }, (_, i) => (i === at ? '◆' : '·')).join('');
  const [word, hex] = d < close ? ['TOO CLOSE', '#ff3b4a'] : k > 0.72 ? ['LOSING HIM', '#ffd23f'] : ['GOOD', '#3fd16b'];
  return ` &nbsp; <span style="color:${hex}">${word}</span> <span style="letter-spacing:2px">${line}</span>`;
}
// Send a car out as traffic from the node nearest `from`, heading for `goal`.
export function dispatch(g, car, from, goal, cruise = 8.5) {
  const n = nearestNode(from);
  roam(car, n.i, n.j, Math.floor(Math.random() * 4), cruise);
  car.nav.goal = goal;
}

// ---------- 1. The Dream ----------
// Nico dreams that Dr. Vos tends bar at the Pelican, and wakes up wanting to know who she is.

async function theDream(g) {
  const { office, diner, melfi } = g.places, p = g.player, DINER = g.places.rooms.DINER;

  await g.wait(1);
  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'That night Nico dreamed.');
  await bingRoom(g, 'barCam', room => ({
    melfi: actor(g, 'melfi', room.tender, SOUTH),
    sil: actor(g, 'silvio', room.stool, WEST),
    hesh: actor(g, 'hesh', room.seats[1], room.seats[1].h, 'sit'),
    pussy: actor(g, 'pussy', room.seats[4], room.seats[4].h, 'sit'),
    tony: actor(g, 'tony', spot(room.bar, 2.4, 0.9), NORTH),
  }), async cast => {
    await talk(g, [
      [MELFI, 'The usual, Mr. Bellacosta?', cast.melfi],
      [TONY, "You're not supposed to be here.", cast.tony],
      [MELFI, "Nobody is supposed to be here. That's what makes it a dream.", cast.melfi],
      [SILVIO, "She's got the look, Tone. The look of somebody who writes things down.", cast.sil],
      [HESH, 'Doctors keep notes. Notes get read.', cast.hesh],
      [PUSSY, 'By who, Morty?', cast.pussy],
      [HESH, 'By whoever asks nicely.', cast.hesh],
      [TONY, 'Who asked?', cast.tony],
    ]);
    g.sfx?.shot(); g.hud.flash('#ffffff', 0.3);
    await g.wait(0.5);
  });
  { // He wakes in his own bed, upstairs.
    const up = g.places.house2;
    p.inside = g.places.doors.find(d => d.name === 'home');
    p.pos.set(up.bedside.x, 0, up.bedside.z); p.heading = g.cam.yaw = EAST; g.cam.pitch = 0.22;
    p.hidden = false; g.cam.fixed = null;
    g.tonyCar.pos.set(g.places.home.car.x, 0, g.places.home.car.z); g.tonyCar.heading = g.places.home.car.h; g.tonyCar.speed = 0;
    g.setNight(0);
    await fade(g, 0, 1.2);
    await say(g, '', 'Nico woke at four and did not go back to sleep. At ten he had somewhere to tell it.');
  }
  await toMelfi(g, "Drive to <b>Dr. Vos's office</b>.");
  await therapy(g, [
    [MELFI, 'You said you had a dream you wanted to talk about.'],
    [TONY, 'I said I had a dream. I was in a bar. People I know were there. It was a bar.'],
    [MELFI, 'Was I there?'],
    [TONY, '...No. Why would you be there? You got a bar you go to?'],
    [MELFI, 'We are talking about your dream, not my evenings.'],
    [TONY, "Right. Your evenings are your business. Everybody's got business."],
    [MELFI, 'Something is bothering you about these sessions.'],
    [TONY, "What bothers me is a guy I know says doctors keep notes. Who reads the notes, Doctor?"],
    [MELFI, 'Nobody. They are mine, and they are protected by law.'],
    [TONY, "The law. Okay. Same time next week."],
  ]);
  place(g, melfi.door, 0);
  g.tonyCar.pos.set(melfi.kerb.x, 0, melfi.kerb.z); g.tonyCar.heading = melfi.kerb.h; g.tonyCar.speed = 0;
  g.cam.yaw = Math.PI * 0.75;
  await fade(g, 0, 1);
  g.hud.card('The Dream', 'A detective who owes');
  await say(g, '', 'A detective on the Port Paloma police owed Nico eleven thousand dollars. His name was Gil Halvorsen, and he ate breakfast at the same diner every day of his life.');
  g.hud.card();
  p.locked = false;
  // He is in his booth already, as he is every morning: eggs, coffee, the paper folded to the racing.
  const booth = DINER.booths[0], B = (dx, dz, yy = 0.8) => [booth.table.x + dx, DINER.Y + yy, booth.table.z + dz];
  const mak = actor(g, 'makazian', { x: booth.north.x - 0.15, y: booth.north.y, z: booth.north.z }, SOUTH, 'sit');
  const setting = [];
  { const mk = (geo, hex, x, y, z) => { const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: hex })); m.position.set(x, y, z); g.track(m); setting.push(m); return m; };
    mk(new THREE.CylinderGeometry(0.15, 0.15, 0.014, 14), 0xf4f4f0, ...B(-0.15, -0.22)); mk(new THREE.SphereGeometry(0.05, 8, 5).scale(1.2, 0.5, 1), 0xffe066, ...B(-0.2, -0.24, 0.82)); mk(new THREE.SphereGeometry(0.05, 8, 5).scale(1.2, 0.5, 1), 0xffe066, ...B(-0.08, -0.2, 0.82)); mk(new THREE.BoxGeometry(0.12, 0.02, 0.05), 0x8a3a22, ...B(-0.14, -0.3, 0.82));
    mk(new THREE.CylinderGeometry(0.04, 0.035, 0.08, 8), 0xf4f4f0, ...B(0.2, -0.24, 0.84)); mk(new THREE.BoxGeometry(0.26, 0.012, 0.36), 0xe9e2cf, ...B(0.45, -0.12)); mk(new THREE.CylinderGeometry(0.04, 0.035, 0.08, 8), 0xf4f4f0, ...B(0.1, 0.26, 0.84)); }
  await reach(g, diner.kerb, 'Drive to the <b>diner</b>.');
  await reach(g, diner.door, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });
  for (const a2 of DINER.ambient) if (Math.hypot(a2.group.position.x - booth.north.x, a2.group.position.z - booth.north.z) < 2.2) a2.group.visible = false;
  await enter(g, DINER);
  await reach(g, booth.aisle, 'Find <b>Halvorsen</b>: the booth by the window on the left.', { r: 1.3, how: 'foot' });
  p.locked = true;
  const C = { two: inRoom(DINER, [-2.2, 2.2], [-5.6, 2.2], 1.4, 1.0).cam, onMak: { pos: new THREE.Vector3(booth.south.x + 0.75, DINER.Y + 1.32, booth.south.z + 0.5), look: new THREE.Vector3(booth.north.x - 0.1, DINER.Y + 1.08, booth.north.z) }, onTony: { pos: new THREE.Vector3(booth.north.x + 0.75, DINER.Y + 1.32, booth.north.z - 0.4), look: new THREE.Vector3(booth.south.x + 0.1, DINER.Y + 1.1, booth.south.z) } };
  await cut(g, () => {
    p.pos.set(booth.south.x + 0.15, 0, booth.south.z); p.heading = NORTH; p.pose = 'sit';     // he slides in across from him
    g.cam.fixed = C.two;
  }, 0.4);
  mak.layer?.('say3', { once: true });                  // he points at the plate with his fork; he does not get up
  await talk(g, [[MAKAZIAN, "Nico. Have the eggs. The eggs are the only thing in here that aren't a crime.", mak]]);
  // The girl comes with the pot before anybody asks. That is why he eats here.
  const girl = extraAt(g, { x: DINER.waitress.x, y: DINER.Y, z: DINER.waitress.z }, SOUTH, 'idle', { body: 'female', shirt: 0xf7a8c4, tee: true, pants: 0xf4f4f0, shoes: 0xf2efe8, hair: 0xb5392a, hairMesh: 'long' });
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.16, 10), new THREE.MeshLambertMaterial({ color: 0x5a3320 })); pot.position.set(0.28, 1.05, 0.18); girl.group.add(pot);
  const pour = walkTo(g, girl, [{ x: booth.aisle.x + 0.3, z: booth.aisle.z - 0.9 }, { x: booth.aisle.x - 0.45, z: booth.aisle.z + 0.2 }], 1.4).then(async () => { girl.group.rotation.y = WEST; girl.play('interact', 'idle'); await g.wait(1.3); });
  g.cam.fixed = C.onTony;
  await talk(g, [[TONY, 'I want a favour. A woman named Vos. Doctor. Office on Ocean. I want to know who she is, who she sees, and whether she has a mouth.', p]]);
  await pour;
  await say(g, 'Waitress', 'Warm that up for you, Gil? And for your friend. He looks like he could use it.', 3.2);
  const off = walkTo(g, girl, [{ x: booth.aisle.x + 0.3, z: booth.aisle.z - 0.9 }, { x: DINER.waitress.x, z: DINER.waitress.z }], 1.4).then(() => g.untrack(girl.group));
  g.cam.fixed = C.onMak;
  await talk(g, [[MAKAZIAN, 'What kind of doctor?', mak]]);
  g.cam.fixed = C.onTony;
  await talk(g, [[TONY, "The kind you don't tell your friends about.", p]]);
  g.cam.fixed = C.two;
  mak.layer?.('nod', { once: true });                        // the fork goes down
  await talk(g, [
    [MAKAZIAN, '...A head doctor. You, with a head doctor.', mak],
    [TONY, "I'm asking about a doctor. That's all you heard. Say it back.", p],
  ]);
  g.cam.fixed = C.onMak;
  await talk(g, [[MAKAZIAN, "You're asking about a doctor. It takes two grand off what I owe.", mak]]);
  g.cam.fixed = C.two;
  await talk(g, [[TONY, 'It takes one. Eat your eggs.', p]]);
  await off.catch(() => {});
  // He leaves a ten under the saucer and goes. Halvorsen is still eating when the door shuts.
  p.human.play?.('interact', 'idle');
  { const bill = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.006, 0.07), new THREE.MeshLambertMaterial({ color: 0x86b87e })); bill.position.set(...B(0.12, 0.34, 0.81)); g.track(bill); setting.push(bill); }
  await g.wait(0.9);
  await cut(g, () => { p.pose = null; p.pos.set(booth.aisle.x, 0, booth.aisle.z); p.heading = EAST; g.cam.fixed = null; g.cam.yaw = EAST; }, 0.4);
  p.locked = false;
  await walkOut(g, DINER, 'Go out to the <b>street</b>.');
  dismiss(g, mak); for (const m of setting) g.untrack(m);
  for (const a2 of DINER.ambient) a2.group.visible = true;
  await passed(g, 'Street cred +');
}

// ---------- 2. Message Job ----------
// Played as Enzo. Duffy has not called in two days. He is in the bath.

async function messageJob(g) {
  const { bing, flat } = g.places, p = g.player, tony = p.human, HOUSE = g.places.rooms.HOUSE;
  let adriana;

  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'Enzo had not slept since the marsh. Bianca said to let it go. He could not let it go.');
  if (p.car) g.leaveCar();
  g.setNight(0);
  const chris = makeLook('christopher');
  g.setPlayer(chris);
  const ride = g.spawnCar(bing.park.x, bing.park.z, bing.park.h, 0x1d1d24, 'coupe');
  place(g, bing.door, SOUTH);
  adriana = actor(g, 'adriana', spot(bing.door, 1, 2.6), NORTH);
  frame(g, p.pos, adriana.group.position, { dist: 4.4 });
  g.hud.fade(0, 1.2);
  await titleCard(g, 'Message Job', 'The Pink Pelican, noon');
  await talk(g, [
    [ADRIANA, 'You are not going back there. Enz. The police have not even been yet.', adriana],
    [CHRIS, 'His mother is going to ask me for his things. He kept money in that place. I am not leaving it for the cops.', p],
    [ADRIANA, 'Then go, and get it, and then come back and take me somewhere with tablecloths. Somewhere with people.', adriana],
  ]);
  await cut(g, () => { dismiss(g, adriana); g.cam.fixed = null; });
  p.locked = false;
  await reach(g, flat.kerb, "Drive to <b>Duffy's place</b>.");
  await reach(g, flat.door, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });
  { // The flat, by day. Somebody has let the water out. The radio is still on.
    const FLAT = g.places.rooms.BRENDAN, bed = { x: FLAT.X - 3.1, z: FLAT.Z + 1.6 };
    const way = await enter(g, FLAT);
    await say(g, '', 'Somebody had let the water out of the bath and shut the bathroom door. Nobody had turned the radio off.', 4.4);
    await reach(g, FLAT.radio, 'Find the <b>radio</b>, and turn it off.', { r: 1.2, how: 'foot' });
    p.locked = true; p.heading = NORTH; p.human.play('interact', 'idle'); g.sfx?.click?.();
    await g.wait(0.9); p.locked = false;
    await reach(g, bed, 'Find what he kept under the <b>mattress</b>.', { r: 1.2, how: 'foot' });
    p.locked = true; p.heading = WEST;
    await handover(g, null, { from: { x: FLAT.X - 3.6, y: FLAT.Y + 0.2, z: FLAT.Z + 1.6 }, hex: 0x8a6a44, sound: false });
    await say(g, '', 'A shoe box. Eleven hundred dollars, a photograph of the two of them at sixteen, and a napkin with Hollywood written on it.', 4.8);
    await talk(g, [[CHRIS, 'Duffy. ...You stupid... You stupid...', p]]);
    p.locked = false;
    await walkOut(g, FLAT, 'Go out to the <b>street</b>.');
    void way;
  }
  // Joey's people are waiting to make sure the message was received.
  p.locked = true;
  await fade(g, 1, 0.5);
  place(g, flat.door, flat.door.h);
  const goons = [actor(g, 'trucker', spot(flat.yard, -1.6, 0), toward(flat.yard, flat.door)), actor(g, 'kolar', spot(flat.yard, 1.4, 1.4), toward(flat.yard, flat.door))];
  await fade(g, 0, 1);
  frame(g, p.pos, goons[0].group.position, { dist: 5 });
  await talk(g, [
    ['Goon', 'Ricci. Joey says: you got the message, right? Say it.', goons[0]],
    [CHRIS, 'I got it.', p],
    ['Goon', "Say it like you mean it. Joey says make sure he means it.", goons[1]],
  ]);
  const fight = goons.map(h => g.makeEnemy(h, { health: 70, damage: 8, cash: 40 }));
  fistsOnly(g, true);
  g.cam.fixed = null;
  p.locked = false;
  g.hud.objective("<b>Mean it.</b>");
  await allDown(g, fight);
  g.hud.objective();
  fistsOnly(g, false);
  g.pardon();
  await say(g, CHRIS, '...Tell Joey I got it.');
  let tonyActor;
  const club = await intoBing(g, 'Tell Nico. He is at the <b>Pink Pelican</b>.', club => {
    dismiss(g, ...goons);
    tonyActor = actor(g, 'tony', spot(club.door, 0.8, -2.4), SOUTH);
  });
  await cut(g, () => {
    place(g, club.door, NORTH, bing.park);
    frame(g, p.pos, tonyActor.group.position, { dist: 4.4 });
  }, 0.4);
  await talk(g, [
    [CHRIS, "Duffy's dead. In his tub. Through the eye, T. Through the eye.", p],
    [TONY, 'I know. I knew before you did.', tonyActor],
    [CHRIS, 'Then we go. Tonight. Joey, the hat, the whole crew of old men.', p],
    [TONY, "Nothing happens. You hear me? Nothing. Leo is dying, and the day he dies, whoever's at war loses.", tonyActor],
    [CHRIS, 'He was my friend.', p],
    [TONY, 'He was a junkie who robbed the wrong truck twice. ...Go home to Bianca. Buy her dinner. Tablecloths.', tonyActor],
  ]);
  await fade(g, 1, 1.2);
  dismiss(g, tonyActor);
  homeAsTony(g, tony);
  g.removeCar(ride);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. The Tail ----------
// Halvorsen follows Dr. Vos to dinner. Nico follows Halvorsen. It goes further than Nico asked.

async function theTail(g) {
  const { melfi, diner } = g.places, p = g.player;

  await g.wait(1);
  g.hud.card('The Tail', "Dr. Vos's office, seven o'clock");
  await phone(g, MAKAZIAN, "Your doctor's going out tonight. Table for two. You want to watch, be outside her office at seven. Stay behind me.");
  g.hud.card();
  await reach(g, melfi.kerb, "Drive to <b>Dr. Vos's office</b>.", { how: 'car' });

  p.locked = true;
  p.car.speed = 0;
  const her = g.spawnCar(melfi.park.x, melfi.park.z, melfi.kerb.h, 0xf4f4f0, 'coupe');
  const mak = g.spawnCar(melfi.kerb.x, melfi.kerb.z - 12, melfi.kerb.h, 0x1d1d24, 'sedan');
  const doc = actor(g, 'melfi', spot(melfi.door, 0, 1), SOUTH);
  shot(g, spot(melfi.door, 6, 8), spot(melfi.door, 0, 2), 1.7, 1.2);
  await say(g, '', 'At five past seven, Dr. Vos locked her office and walked to a white coupe.');
  await g.wait(1.5);
  await cut(g, () => { dismiss(g, doc); g.cam.fixed = null; dispatch(g, her, melfi.kerb, diner.kerb); dispatch(g, mak, melfi.kerb, diner.kerb, 9); mak.nav.goal = her.pos; }, 0.5);
  await phone(g, MAKAZIAN, "That's her. I'm the black sedan. Stay back, stay behind, and don't do anything. This is police business.");
  p.locked = false;
  for (;;) {
    const ok = await tail(g, her, diner.kerb, "<b>Follow Dr. Vos.</b> Stay behind Halvorsen; don't get close, don't lose her.");
    if (ok) break;
    p.locked = true;
    await say(g, MAKAZIAN + ' (radio)', 'You lost her. Back to the office. We go again.');
    await cut(g, () => {
      const mine = p.car || g.tonyCar; place(g, melfi.kerb, melfi.kerb.h); g.enterCar(mine); mine.pos.set(melfi.kerb.x, 0, melfi.kerb.z); mine.heading = melfi.kerb.h; mine.speed = 0;
      dispatch(g, her, melfi.kerb, diner.kerb); dispatch(g, mak, melfi.kerb, diner.kerb, 9); mak.nav.goal = her.pos;
    });
    p.locked = false;
  }
  mak.nav = null; mak.speed = 0;

  // Dinner, from across the street.
  p.locked = true;
  const along = { x: Math.sin(diner.kerb.h), z: Math.cos(diner.kerb.h) };
  let randall, melfiActor;
  await cut(g, () => {
    her.pos.set(diner.kerb.x, 0, diner.kerb.z); her.heading = diner.kerb.h; her.speed = 0;
    mak.pos.set(diner.kerb.x - along.x * 14, 0, diner.kerb.z - along.z * 14); mak.heading = diner.kerb.h; mak.speed = 0;
    const mine = p.car || g.tonyCar;
    place(g, spot(diner.kerb, -along.x * 26, -along.z * 26), diner.kerb.h, { x: diner.kerb.x - along.x * 26, z: diner.kerb.z - along.z * 26, h: diner.kerb.h });
    mine.pos.set(diner.kerb.x - along.x * 26, 0, diner.kerb.z - along.z * 26); mine.heading = diner.kerb.h; mine.speed = 0;
    g.enterCar(mine);
    melfiActor = actor(g, 'melfi', spot(diner.door, -1, 0), diner.door.h + Math.PI);
    randall = actor(g, 'randall', spot(diner.door, 1.2, 0.4), diner.door.h + Math.PI);
    frame(g, melfiActor.group.position, randall.group.position, { dist: 4.4 });
  });
  await talk(g, [
    [RANDALL, "You're sure about this place?", randall],
    [MELFI, "It's awful. The pie is wonderful.", melfiActor],
  ]);
  await cut(g, () => { dismiss(g, melfiActor, randall); shot(g, spot(p.car.pos, -along.z * 2.2 + along.x * 3, along.x * 2.2 + along.z * 3), spot(diner.door, 0, 0), 1.5, 1.2); }, 0.5);
  await say(g, TONY, "A date. She's got a date. ...Good. Good for her. That's a good thing.");
  await fade(g, 1, 1);
  await say(g, '', 'Two hours later, Curtis Webb drove home alone, and a black sedan put its lights on behind him.');
  // The stop, two blocks on.
  const stop = spot(diner.kerb, along.x * 40, along.z * 40), tb = { x: diner.door.x - diner.kerb.x, z: diner.door.z - diner.kerb.z }, tl = Math.hypot(tb.x, tb.z);
  const perp = { x: tb.x / tl, z: tb.z / tl }; // from the road toward the sidewalk
  const rcar = g.spawnCar(stop.x, stop.z, diner.kerb.h, 0x8d8a8e, 'sedan');
  mak.pos.set(stop.x - along.x * 9, 0, stop.z - along.z * 9); mak.heading = diner.kerb.h;
  p.car.pos.set(stop.x - along.x * 30, 0, stop.z - along.z * 30); p.car.heading = diner.kerb.h; p.car.speed = 0; p.pos.copy(p.car.pos);
  const r2 = actor(g, 'randall', spot(stop, perp.x * 2.6, perp.z * 2.6), diner.kerb.h + Math.PI);
  const m2 = actor(g, 'makazian', spot(stop, perp.x * 2.6 - along.x * 1.4, perp.z * 2.6 - along.z * 1.4), diner.kerb.h);
  shot(g, spot(stop, perp.x * 7 - along.x * 2, perp.z * 7 - along.z * 2), spot(stop, perp.x * 2.6 - along.x * 0.7, perp.z * 2.6 - along.z * 0.7), 1.6, 1.1);
  await fade(g, 0, 1);
  await talk(g, [
    [MAKAZIAN, 'Licence. Registration. And your face, on the hood.', m2],
    [RANDALL, 'What did I do? Officer, what did I—', r2],
    [MAKAZIAN, "You've got a tail light out. And a mouth.", m2],
  ]);
  await punch(g, m2, r2);
  await punch(g, m2, r2, true);
  await say(g, '', 'Nico watched from thirty metres back with the engine running.');
  await say(g, TONY, "...I said look. I said look at her. I didn't say that.");
  await fade(g, 1, 1);
  dismiss(g, r2, m2);
  g.removeCar(rcar); g.removeCar(her); g.removeCar(mak);
  g.cam.fixed = null;
  await fade(g, 0, 1);
  await phone(g, MAKAZIAN, "She's clean. Divorced, one kid, no record, no wire. The boyfriend is a nobody. I checked him personally.");
  await say(g, TONY, 'I saw.');
  await phone(g, MAKAZIAN, "Then we're at ten.");
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. Schoolyard ----------
// Benny and Tyler Navarro fight over a lawnmower. Tyler's father finds out whose boy he hit.

async function schoolyard(g) {
  const { school, home, houseRoom } = g.places, p = g.player, SCHOOL = g.places.rooms.SCHOOL;

  await g.wait(1);
  g.hud.card('Schoolyard', 'Our Lady of the Bay');
  await phone(g, PRINCIPAL, 'Mr. Bellacosta? Our Lady of the Bay. Benny has been in a fight. Nobody is badly hurt. I would like you to come in.');
  g.hud.card();
  await reach(g, school.gate, 'Drive to <b>Our Lady of the Bay</b>.');
  await reach(g, school.door, 'Go in to the <b>office</b>.', { r: 1.8, how: 'foot' });

  await roomScene(g, inRoom(SCHOOL, [3.4, 2.4], [-0.6, -1.2]), q => ({
    principal: actor(g, 'principal', roomSpot(q, -1.8, -2.2), SOUTH),
    aj: actor(g, 'aj', roomSpot(q, -0.4, -0.6), EAST),
    jeremy: actor(g, 'jeremy', roomSpot(q, 1.4, -0.6), WEST),
    tony: actor(g, 'tony', roomSpot(q, 0.4, 1.6), NORTH),
  }), async cast => {
    await talk(g, [
      [PRINCIPAL, 'Benny hit Tyler. Tyler hit Benny. There was a lawnmower involved, somehow.', cast.principal],
      [AJ, 'He said we stole it. He said my dad—', cast.aj],
      [TONY, 'He said your dad what?', cast.tony],
      [AJ, '...Nothing.', cast.aj],
      [JEREMY, "I didn't say anything, Mr. Bellacosta. Sir.", cast.jeremy],
      [PRINCIPAL, 'Both boys are suspended for two days. Mr. Navarro is on his way.', cast.principal],
      [TONY, "Two days. Fine. Benny, get your bag. We'll talk in the car.", cast.tony],
    ]);
  });
  place(g, school.door, SOUTH);
  const aj = actor(g, 'aj', spot(school.door, 1.2, 1.2), SOUTH), ride = follower(g, aj, { pace: 3.2 });
  await fade(g, 0, 1);
  p.locked = false;
  await reach(g, home.road, 'Drive Benny <b>home</b>.', { how: 'car' });
  ride.on = false;
  dismiss(g, aj);

  const den = { X: houseRoom.inside.x - 2, Y: -0.1, Z: houseRoom.inside.z - 3.2, ambient: houseRoom.ambient };
  await roomScene(g, inRoom(den, [2.7, -0.2], [5.2, -3.8], 1.5, 0.9), q => ({
    aj: actor(g, 'aj', roomSpot(q, 4.5, -4.1), SOUTH, 'sit'),
    meadow: actor(g, 'meadow', roomSpot(q, 5.8, -4.1), SOUTH, 'sit'),
  }), async cast => {
    await say(g, '', 'That evening, in the den.');
    await talk(g, [
      [AJ, 'Lucia. Is Dad in the Mafia?', cast.aj],
      [MEADOW, "...Where did you hear that?", cast.meadow],
      [AJ, "Tyler. And then Tyler's dad showed up at school looking like he was going to throw up, and gave me back a lawnmower we never lent them.", cast.aj],
      [MEADOW, 'Come here. Look at this.', cast.meadow],
    ]);
    await say(g, '', "There was a computer in the den, and a website with Dad's name on it and the word 'alleged' in every sentence.");
    await talk(g, [
      [AJ, "...It says 'waste management'.", cast.aj],
      [MEADOW, 'It says a lot of things. Dad does waste management. Also, never ask him. Ever.', cast.meadow],
      [AJ, 'Does Mom know?', cast.aj],
      [MEADOW, 'Mom knows where the money for the pool came from. Go to bed.', cast.meadow],
    ]);
  });
  place(g, home.drive, EAST, home.car);
  await fade(g, 0, 1);
  await say(g, '', 'Two days later, Benny went back to school.');
  const aj2 = actor(g, 'aj', spot(home.drive, 1, 1.5), EAST), ride2 = follower(g, aj2, { pace: 3.2 });
  p.locked = false;
  await reach(g, school.lot, 'Drive Benny to <b>school</b>.', { how: 'car' });
  ride2.on = false;

  p.locked = true;
  let dad, jer;
  await cut(g, () => {
    place(g, spot(school.lot, -2, 2), WEST, school.gate);
    aj2.group.position.set(p.pos.x + 1.4, groundAt(p.pos.x, p.pos.z), p.pos.z + 0.6); aj2.group.visible = true; aj2.set('idle');
    dad = actor(g, 'piocosta', spot(school.lot, -5, 1.8), EAST, 'talk'); jer = actor(g, 'jeremy', spot(school.lot, -5.4, 3.4), EAST);
    frame(g, p.pos, dad.group.position, { dist: 4.6 });
  });
  await talk(g, [
    [PIOCOSTA, 'Mr. Bellacosta. Nico. Can I call you Nico? The boys are friends again. Tyler, tell him.', dad],
    [JEREMY, "We're friends.", jer],
    [PIOCOSTA, "And the mower, that was a misunderstanding, it's a great mower, you keep it. Keep it. Please.", dad],
    [TONY, "I don't want your mower.", p],
    [PIOCOSTA, 'No. No, of course not. Sorry. Sorry. Say hello to your wife.', dad],
    [TONY, '...You too.', p],
  ]);
  await say(g, '', "Nico drove off wondering what it was Tyler's father thought he knew, and who had told him.");
  await cut(g, () => { dismiss(g, dad, jer, aj2); g.cam.fixed = null; });
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. Figurehead ----------
// Leo has days. Joey gets what he had coming. The captains agree on a boss who will not be the boss.

async function figurehead(g) {
  const { hospital, wardRoom, satriale, shopRoom, hesh } = g.places, p = g.player, FNOTE = g.places.rooms.FNOTE;

  await g.wait(1);
  g.hud.card('Figurehead', 'Paloma General Hospital');
  await phone(g, ROSALIE, 'Nico. The doctor says days. He wants you and Frankie. Today, Nico.');
  g.hud.card();
  await reach(g, hospital.kerb, 'Drive to the <b>hospital</b>.');
  await intoWard(g);

  await roomScene(g, wardRoom, room => ({
    jackie: lying(g, 'jackie', room.bed, EAST),
    rosalie: actor(g, 'rosalie', room.chair, -1.25, 'sit'),
    silvio: actor(g, 'silvio', spot(room.bed, 2.4, 1.6), NORTH),
    tony: actor(g, 'tony', spot(room.bed, 0.4, 1.6), NORTH),
  }), async cast => {
    await talk(g, [
      [JACKIE, "Nico. Who's got it. After."],
      [TONY, "Nobody's got anything. You're in a bed, not a box.", cast.tony],
      [JACKIE, 'Sergio thinks he does. Joey walks around out there like it is done.'],
      [SILVIO, 'Joey walks like a man who had a stroke.', cast.silvio],
      [JACKIE, "...Whatever you do. Don't let the old man have the whole thing. He'll use it on his own family. He always has."],
      [TONY, "He won't have the whole thing.", cast.tony],
      [ROSALIE, "That's enough. Both of you. Out.", cast.rosalie],
    ]);
  });
  // Joey Finelli, in the car park, with a message.
  outOfHospital(g);
  place(g, spot(hospital.door, 0, -2), SOUTH, hospital.kerb);
  const mikey = actor(g, 'mikey', spot(hospital.door, -2.6, 5), NORTH), goon = actor(g, 'trucker', spot(hospital.door, -5, 6), NORTH);
  await fade(g, 0, 1);
  approach(g, mikey, 2.2);
  frame(g, p.pos, mikey.group.position, { dist: 4.6 });
  await talk(g, [
    [MIKEY, "Nico. How's he look? Like a man with a week? Sergio says tell you: the week after, things change.", mikey],
    [TONY, "You put a gun in my nephew's mouth.", p],
    [MIKEY, "Sergio's orders. Nothing personal. He said thank you, your nephew. Twice.", mikey],
  ]);
  const fight = [g.makeEnemy(mikey, { health: 110, damage: 10, cash: 0 }), g.makeEnemy(goon, { health: 60, damage: 7, cash: 40 })];
  fight[0].die = () => { fight[0].health = 1; fight[0].human.after = null; fight[0].human.set('down'); fight[0].ai = null; fight[0].stays = true; };
  fistsOnly(g, true);
  g.cam.fixed = null;
  p.locked = false;
  g.hud.objective('<b>Deal with Joey.</b> He brought a friend.');
  await g.until(() => fight[0].ai === null && fight[1].dead);
  g.hud.objective();
  fistsOnly(g, false);
  g.pardon();
  g.removeNpc(mikey);
  p.locked = true;
  await say(g, TONY, "Tell my uncle I'm coming to see him. Tell him I said it nice.");
  await cut(g, () => { dismiss(g, mikey, goon); });
  p.locked = false;
  await reach(g, satriale.kerb, "Meet the captains at <b>Mancuso's</b>.");
  await reach(g, satriale.door, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });

  const shop = { X: shopRoom.inside.x, Y: -0.1, Z: shopRoom.inside.z - 3.2, ambient: shopRoom.ambient };
  await roomScene(g, inRoom(shop, [0.4, 5], [0, 1.4], 1.5, 1), q => ({
    silvio: actor(g, 'silvio', roomSpot(q, -5.1, 2.8), EAST, 'sit'),
    paulie: actor(g, 'paulie', roomSpot(q, -3.3, 2.8), WEST, 'sit'),
    pussy: actor(g, 'pussy', roomSpot(q, 3.3, 2.8), EAST, 'sit'),
    tony: actor(g, 'tony', roomSpot(q, 0, 0.8), SOUTH),
  }), async cast => {
    await talk(g, [
      [PAULIE, "Leo goes, it's Nico. Everybody knows it's Nico.", cast.paulie],
      [PUSSY, "Sergio doesn't know it.", cast.pussy],
      [SILVIO, "Sergio's got Joey and six guys who still wear hats. We've got everything else.", cast.silvio],
      [TONY, "Here's what we do. Sergio gets it.", cast.tony],
      [PAULIE, 'Gets what?', cast.paulie],
      [TONY, 'The chair. The title. The feds take their pictures of the boss, they take pictures of a seventy-year-old man in a hat. We run our crews. He gets a taste. Everybody breathes.', cast.tony],
      [PUSSY, 'And when he starts giving orders?', cast.pussy],
      [TONY, "Then we don't hear so good.", cast.tony],
    ]);
  });
  place(g, spot(satriale.door, 0, -2.3), SOUTH);
  await fade(g, 0, 1);
  p.locked = false;
  await reach(g, hesh.kerb, 'Ask <b>Morty</b> what he thinks.');
  await reach(g, hesh.door, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });
  await roomScene(g, inRoom(FNOTE, [2.4, 1.6], [-0.4, -2.2]), q => ({
    hesh: actor(g, 'hesh', roomSpot(q, -1, -3.4), SOUTH),
    tony: actor(g, 'tony', roomSpot(q, 0.2, -1), NORTH),
  }), async cast => {
    await talk(g, [
      [HESH, "You're giving an old man the big chair and keeping the keys to the building. It works, until he notices the keys.", cast.hesh],
      [TONY, 'How long is a while?', cast.tony],
      [HESH, 'Until the old man notices. Make sure he is busy noticing something else.', cast.hesh],
      [TONY, 'Like what?', cast.tony],
      [HESH, 'Like your mother.', cast.hesh],
    ]);
  });
  place(g, spot(hesh.door, 0, 0.6), NORTH);
  await fade(g, 0, 1);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. The Boss ----------
// Sergio wants proof before he takes anything: a bookie who has stopped paying. Then the offer. Then the phone.

async function theBoss(g) {
  const { park, bar, bing } = g.places, p = g.player, BAR = bar.room;
  let junior, mikey;

  await g.wait(1);
  g.hud.card('The Boss', 'The park');
  await phone(g, JUNIOR, 'You said nice. Come say it. The park.');
  g.hud.card();
  junior = actor(g, 'junior', spot(park.bench, 0, 0.2), SOUTH, 'sit'); // there before he arrives
  mikey = actor(g, 'mikey', spot(park.bench, -2.4, 1.2), EAST);
  await reach(g, park.kerb, 'Meet Uncle Sergio in the <b>park</b>.');

  p.locked = true;
  await cut(g, () => {
    place(g, spot(park.bench, 2.2, 1.4), WEST, park.kerb);
    shot(g, spot(park.bench, 0.6, 5.2), spot(park.bench, 0, 0.6), 1.6, 1.1);
  });
  await talk(g, [
    [JUNIOR, "You hit my man in a hospital parking lot, and now you want to talk nice. Talk."],
    [TONY, "Leo's got days. When he goes, you take it. The whole thing. Boss.", p],
    [JUNIOR, '...Which one of us is the one who is sick?'],
    [TONY, "You've waited thirty years. Take it.", p],
    [JUNIOR, "Before I take anything from you I want to see what you're giving. There's a bookie, Lenny, works out of the bar on the corner. He paid Leo. Now he pays nobody. Make him pay me. Then we talk."],
    [MIKEY, "I'd do it myself, but somebody broke my hand.", mikey],
  ]);
  await cut(g, () => { dismiss(g, junior, mikey); g.cam.fixed = null; });
  p.locked = false;
  await reach(g, bar.kerb, "Find <b>Lenny the bookie</b> at the bar.");
  await reach(g, bar.door, 'Go <b>in</b>.', { r: 1.8, how: 'foot' });

  // Inside the bar, with the player in the room: this one is fought, not watched.
  p.locked = true;
  const door = g.places.doors.find(d => d.inside === BAR.inside);
  let lenny, heavy1, heavy2;
  await cut(g, () => {
    if (p.car) g.leaveCar();
    p.inside = door; p.pos.set(BAR.inside.x, 0, BAR.inside.z); p.heading = g.cam.yaw = NORTH;
    for (const a of BAR.ambient) a.group.visible = false;
    lenny = actor(g, 'miller', roomSpot(BAR, 0, 1.4), SOUTH);
    heavy1 = actor(g, 'trucker', roomSpot(BAR, 5.4, -1.2), WEST); heavy2 = actor(g, 'kolar', roomSpot(BAR, -4.5, -1.6), EAST);
    frame(g, p.pos, lenny.group.position, { dist: 4.2 });
  });
  await talk(g, [
    ['Lenny', "Leo's people get Leo's envelope. And Leo, God rest him—", lenny],
    [TONY, "He's not dead yet. And the envelope goes to his uncle now. Sergio Bellacosta. Say the name.", p],
    ['Lenny', "I say it when I see a reason to. Boys?", lenny],
  ]);
  const fight = [g.makeEnemy(lenny, { health: 80, damage: 8, cash: 300 }), g.makeEnemy(heavy1, { health: 80, damage: 9, cash: 40 }), g.makeEnemy(heavy2, { health: 70, damage: 8, cash: 40 })];
  fistsOnly(g, true);
  g.cam.fixed = null;
  p.locked = false;
  g.hud.objective("<b>Give Lenny a reason.</b>");
  await allDown(g, fight);
  g.hud.objective();
  fistsOnly(g, false);
  g.pardon();
  await reach(g, lenny.group.position, "Take the <b>envelope</b>.", { r: 1.5, how: 'foot' });
  p.locked = true;
  p.human.play('pickup', 'idle');
  await g.wait(1);
  await say(g, TONY, 'Sergio Bellacosta. Every Friday.');
  await cut(g, () => {
    dismiss(g, lenny, heavy1, heavy2);
    for (const a of BAR.ambient) a.group.visible = true;
    p.inside = null; place(g, bar.door, bar.door.h);
  });
  p.locked = false;
  junior = actor(g, 'junior', spot(park.bench, 0, 0.2), SOUTH, 'sit'); // there before he arrives
  mikey = actor(g, 'mikey', spot(park.bench, -2.4, 1.2), EAST);
  await reach(g, park.kerb, 'Bring it to <b>Sergio</b>.');

  p.locked = true;
  await cut(g, () => {
    place(g, spot(park.bench, 2.2, 1.4), WEST, park.kerb);
    shot(g, spot(park.bench, 0.6, 5.2), spot(park.bench, 0, 0.6), 1.6, 1.1);
  });
  p.human.play('interact', 'idle');
  await talk(g, [
    [TONY, "Lenny sends his regards. Every Friday.", p],
    [JUNIOR, '...And the feds. They take their pictures of me.'],
    [TONY, "They take pictures of the boss. You want the title, that's in it.", p],
    [JUNIOR, "What do you get?"],
    [TONY, "I keep my crew, and nobody goes to war the week we bury Leo.", p],
    [JUNIOR, 'I want it. ...And Joey stays as he is.'],
    [TONY, 'Joey stays as he is.', p],
    [MIKEY, 'Thank you, Nico.', mikey],
    [TONY, "Don't say thank you to me. Ever.", p],
  ]);
  await cut(g, () => { dismiss(g, junior, mikey); g.cam.fixed = null; });
  await phone(g, CHRIS, "T. I'm at the Pelican. I got a thing. Come now.");
  p.locked = false;
  let chris;
  const club = await intoBing(g, 'Enzo is at the <b>Pink Pelican</b>.', club => {
    chris = actor(g, 'christopher', spot(club.door, 0.8, -2.4), SOUTH); chris.arm(true); chris.set('aim');
  });
  await cut(g, () => {
    place(g, club.door, NORTH, bing.park);
    frame(g, p.pos, chris.group.position, { dist: 4.4 });
  }, 0.4);
  await talk(g, [
    [CHRIS, "Joey's at Mancuso's. Alone. I go in, I come out. Done.", chris],
    [TONY, 'Give me the gun.', p],
    [CHRIS, 'No.', chris],
  ]);
  await punch(g, p, chris);
  chris.arm(false);
  p.human.play('pickup', 'idle');
  await g.wait(0.8);
  await talk(g, [
    [TONY, "Sergio is the boss as of tomorrow. You shoot his guy, you shoot the boss's guy, and I bury two kids this month instead of one.", p],
    [CHRIS, 'The boss. Him.', chris],
    [TONY, 'Him. On paper.', p],
    [CHRIS, '...On paper.', chris],
  ]);
  await cut(g, () => { dismiss(g, chris); g.cam.fixed = null; g.setNight(1); });
  await phone(g, ROSALIE, "Nico. ...He's gone. Ten minutes ago. He asked for you and then he was gone.");
  await say(g, '', 'Leo Marchetti died at twenty to ten. By midnight everyone who mattered knew who the new boss was, and who he was not.');
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 7. Low Tide ----------
// The funeral. The feds take pictures of the boss. Nico and Enzo work out what the job is.

async function meadowlands(g) {
  const { church, home } = g.places, p = g.player;
  const cast = {};

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Low Tide', 'The churchyard');
  await phone(g, CARMELA, "The funeral is at eleven. Wear the grey. And Nico: your mother is coming, and so is your uncle. Be nice.");
  g.hud.card();
  await say(g, TONY, 'A van with dark glass, parked across from my house on the day of a funeral. Subtle.', 3.4);
  await shake(g, '<b>Drive.</b> Lose the van before the church. They can take their pictures there.', { kind: 'van', color: 0x23232b });
  await reach(g, church.kerb, 'Drive to the <b>church</b>.');

  p.locked = true;
  const flashes = { on: true };
  await cut(g, () => {
    place(g, church.lawn, NORTH, church.kerb);
    const at = (dx, dz, h = NORTH) => [spot(church.grave, dx, dz), h];
    cast.phil = actor(g, 'priest', ...at(0, -2.2, SOUTH), 'talk');
    cast.rosalie = actor(g, 'rosalie', ...at(-1.6, 1.6)); cast.carmela = actor(g, 'carmela', ...at(-3.2, 2)); cast.meadow = actor(g, 'meadow', ...at(-4.2, 3)); cast.aj = actor(g, 'aj', ...at(-2.6, 3.4));
    cast.junior = actor(g, 'junior', ...at(2.6, 2.2)); cast.mikey = actor(g, 'mikey', ...at(4, 2.6)); cast.livia = actor(g, 'livia', ...at(1.2, 3.4));
    cast.silvio = actor(g, 'silvio', ...at(-6, 1)); cast.paulie = actor(g, 'paulie', ...at(-7.2, 2.2)); cast.pussy = actor(g, 'pussy', ...at(-5.5, 3.6)); cast.hesh = actor(g, 'hesh', ...at(-1.4, 5.6));
    cast.chris = actor(g, 'christopher', church.back, SOUTH);
    cast.a1 = actor(g, 'agent', spot(church.street, -2, -3), NORTH); cast.a2 = actor(g, 'agent', spot(church.street, 2.2, -3), NORTH);
    const van = g.spawnCar(church.street.x, church.street.z, EAST, 0x3a3a44, 'van'); cast.van = { group: van.mesh }; cast.vanCar = van;
    g.cam.fixed = null;
    let next = g.time + 2;
    g.updaters.push(() => { if (!flashes.on) return false; if (g.time > next) { g.hud.flash('#ffffff', 0.12); g.sfx?.click(); next = g.time + 2 + Math.random() * 4; } return true; });
  });
  await say(g, '', 'They buried Leo Marchetti on a Thursday. Across the street, a grey van with no windows had been parked since nine.');
  p.locked = false;
  await reach(g, spot(church.grave, 0, 1.2), 'Pay your respects at the <b>grave</b>.', { r: 1.6, how: 'foot' });
  p.locked = true;
  p.heading = NORTH;
  shot(g, spot(church.grave, 1.8, 7.8), spot(church.grave, 0, 0), 2.3, 0.7);
  await talk(g, [
    [PHIL, 'We commend our brother Leonardo to the earth. Earth to earth, ashes to ashes, dust to dust.', cast.phil],
  ]);
  p.human.play('pickup', 'idle');
  await g.wait(1.2);
  await say(g, '', 'Nico threw his handful of earth and did not look at his uncle.');
  g.cam.fixed = null;
  p.locked = false;
  await reach(g, cast.junior.group.position, 'Have a word with <b>Uncle Sergio</b>.', { r: 1.8, how: 'foot' });
  p.locked = true;
  approach(g, cast.junior);
  frame(g, p.pos, cast.junior.group.position, { dist: 4.2 });
  await talk(g, [
    [JUNIOR, 'The pictures. You see them? Two of them, with the long lenses, like it is a wedding.', cast.junior],
    [TONY, "They're taking pictures of the boss, Uncle Serge.", p],
    [JUNIOR, '...Yeah. Yeah, they are.', cast.junior],
    [RITA, "Sergio, stand up straight. Everyone is looking at you.", cast.livia],
    [JUNIOR, 'Everyone is looking at me, Rita. That is the idea.', cast.junior],
    [MIKEY, 'Congratulations, Nico. On the arrangement.', cast.mikey],
    [TONY, 'Shut up, Joey.', p],
  ]);
  g.cam.fixed = null;
  p.locked = false;
  await reach(g, church.back, 'Find <b>Enzo</b>.', { r: 2, how: 'foot' });
  p.locked = true;
  approach(g, cast.chris);
  frame(g, p.pos, cast.chris.group.position, { dist: 4.2, side: -1 });
  await talk(g, [
    [CHRIS, "Duffy should be here. He'd have worn the stupid suit.", cast.chris],
    [TONY, 'I know.', p],
    [CHRIS, "Sergio's the boss, Joey's standing next to him like it's his wedding, and I'm supposed to—", cast.chris],
    [TONY, "You're supposed to stand next to me. That's the job. That's the whole job.", p],
    [CHRIS, '...Okay. Okay, T.', cast.chris],
  ]);
  await say(g, '', "Across the street, a man with a long lens took a picture of a heavy man and a thin one in bad suits, and wrote 'unknown' under both.");
  await fade(g, 1, 1.5);
  flashes.on = false;
  g.removeCar(cast.vanCar); delete cast.vanCar; delete cast.van;
  dismiss(g, ...Object.values(cast));
  g.cam.fixed = null;
  place(g, home.drive, EAST, home.car);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode four complete', 5000);
}


// ========== Episode Five: College ==========
// Nico drives Lucia up the coast to look at colleges, and sees a face from ten years ago at a gas pump.

// The gas station and the house the episode uses: the ones a short drive from Moreland Travel.
const nearTo = (list, to, want) => list.slice().sort((a, b) => Math.abs(Math.hypot(a.kerb.x - to.x, a.kerb.z - to.z) - want) - Math.abs(Math.hypot(b.kerb.x - to.x, b.kerb.z - to.z) - want))[0];
const fiveGas = g => nearTo(g.places.gasStations, g.places.travel.kerb, 320);
const fiveHouse = g => nearTo(g.places.flats.filter(f => f.door !== g.places.chris?.door), g.places.travel.kerb, 260);

// ---------- 1. College ----------

async function collegeTrip(g) {
  const { home } = g.places, p = g.player, gas = fiveGas(g);

  await g.wait(1);
  g.setNight(0);
  g.hud.card('Campus Tour', 'The Bellacosta house');
  await phone(g, CARMELA, "I have a fever of a hundred and two, so you are taking her. Three colleges, up the coast. Do not embarrass her in front of the admissions people.");
  g.hud.card();
  let meadow;
  meadow = actor(g, 'meadow', spot(home.drive, 2.2, 0.4), WEST); // there before he arrives
  await reach(g, home.road, 'Drive <b>home</b> and collect Lucia.');
  p.locked = true;
  await cut(g, () => {
    place(g, home.drive, EAST, home.car);
    frame(g, p.pos, meadow.group.position, { dist: 4.2 });
  });
  await talk(g, [
    [MEADOW, "I made a list. Interview Thursday at eleven. You have to wait outside and not talk to anyone.", meadow],
    [TONY, 'Who would I talk to?', p],
    [MEADOW, 'Anyone. That is the point.', meadow],
  ]);
  g.cam.fixed = null;
  const ride = follower(g, meadow, { pace: 3.4 });
  p.locked = false;
  g.hud.objective('Get in the <b>car</b> with Lucia.');
  await g.until(() => p.car);
  await reach(g, gas.kerb, 'Drive north. Stop for <b>gas</b> on the way.', { how: 'car', r: 7 });

  p.locked = true;
  ride.stay = true;
  let febby;
  const truck = g.spawnCar(gas.pumps.x - 5, gas.pumps.z + 0.5, NORTH, 0x1f6b4a, 'pickup');
  truck.driverless = true;
  await cut(g, () => {
    place(g, spot(gas.pumps, 3.4, 5), NORTH, { x: gas.pumps.x + 5, z: gas.pumps.z + 1, h: NORTH });
    meadow.group.position.set(gas.pumps.x + 1.8, groundAt(gas.pumps.x, gas.pumps.z + 5), gas.pumps.z + 5.4); meadow.group.rotation.y = EAST; meadow.group.visible = true; meadow.set('idle');
    frame(g, p.pos, meadow.group.position, { dist: 4.4 });
  });
  await talk(g, [
    [MEADOW, 'Dad. Can I ask you something, and you do not yell.', meadow],
    [TONY, 'That depends on the something.', p],
    [MEADOW, 'Is it true? What they say you do.', meadow],
    [TONY, "I'm in waste management. People assume things, on account of the vowels.", p],
    [MEADOW, 'I have lived in that house seventeen years. I found the money in the air duct when I was nine.', meadow],
    [TONY, '...Some of my money comes from things that are not legal. Gambling. Some other things. Not all of it.', p],
    [MEADOW, 'Thank you for not lying. Mostly.', meadow],
  ]);
  febby = actor(g, 'febby', spot(truck.pos, -2.2, 0.6), SOUTH);
  shot(g, spot(gas.pumps, 4.5, 8.5), spot(truck.pos, -1.8, 0.4), 1.7, 1.3);
  await say(g, '', 'At the other pump a heavy man in a cap was filling a green pickup. He looked at Nico once, the way you look at weather.');
  await say(g, TONY, '...Wait in the car.');
  await say(g, '', 'Fabian Varga. Stan. He gave up half his crew ten years ago and went into the programme. He was supposed to be dead.');
  await cut(g, () => { dismiss(g, febby); g.cam.fixed = null; ride.stay = false; });
  g.febbyTruck = truck;
  p.locked = false;
  await passed(g, 'Street cred +');
  g.fiveRide = ride; g.fiveMeadow = meadow;
}

// ---------- 2. Ted Moreland ----------
// Follow the pickup. He has a business now, and another name.

async function fredPeters(g) {
  const { travel, college } = g.places, p = g.player, gas = fiveGas(g);
  let meadow = g.fiveMeadow, ride = g.fiveRide;
  if (!meadow || !g.tracked.has(meadow.group)) { // picking the story up here from a save
    place(g, spot(gas.pumps, 3.4, 5), NORTH);
    meadow = actor(g, 'meadow', spot(gas.pumps, 1.8, 5.4), EAST); ride = follower(g, meadow, { pace: 3.4 });
  }
  const truck = g.febbyTruck && g.cars.includes(g.febbyTruck) ? g.febbyTruck : g.spawnCar(gas.pumps.x - 5, gas.pumps.z + 0.5, NORTH, 0x1f6b4a, 'pickup');
  truck.driverless = true; truck.mission = true;

  g.hud.card('The Travel Agent', 'Route 1');
  await g.wait(2);
  g.hud.card();
  g.hud.objective('Get in the <b>car</b>.');
  await g.until(() => p.car);
  for (;;) {
    dispatch(g, truck, gas.kerb, travel.kerb, 9);
    const ok = await tail(g, truck, travel.kerb, "<b>Follow the pickup.</b> Stay back. Don't lose it.");
    if (ok) break;
    p.locked = true;
    await say(g, MEADOW, 'Dad, why are we going in circles? The college is the other way.');
    await cut(g, () => { const mine = p.car || g.tonyCar; g.enterCar(mine); mine.pos.set(gas.kerb.x, 0, gas.kerb.z); mine.heading = gas.kerb.h; mine.speed = 0; });
    p.locked = false;
  }
  p.locked = true;
  await cut(g, () => {
    truck.pos.set(travel.kerb.x + 6, 0, travel.kerb.z); truck.heading = EAST; truck.speed = 0;
    const mine = p.car || g.tonyCar; mine.pos.set(travel.kerb.x - 22, 0, travel.kerb.z); mine.heading = EAST; mine.speed = 0; g.enterCar(mine);
    shot(g, spot(travel.kerb, -16, -2), spot(travel.door, -2, -1), 1.5, 2.4);
  });
  await say(g, '', 'The pickup stopped outside a storefront. Moreland Travel. Cruises, tours, airline tickets.');
  await phone(g, CHRIS, "Ted Moreland? T, I never heard of him.");
  await say(g, TONY, "You heard of Stan Varga. Get me his picture from the old days and call me at the motel. And say nothing. To nobody.");
  await say(g, MEADOW, 'Who was that?');
  await say(g, TONY, 'A guy who might owe me money. Let us go look at a college.');
  g.cam.fixed = null;
  p.locked = false;
  await reach(g, college.kerb, 'Drive Lucia to the <b>college</b>.', { how: 'car', r: 7 });
  p.locked = true;
  ride.on = false;
  await cut(g, () => {
    place(g, spot(college.quad, -1.2, 2), NORTH, college.kerb);
    meadow.group.position.set(college.quad.x + 1, groundAt(college.quad.x, college.quad.z), college.quad.z + 1.6); meadow.group.rotation.y = NORTH; meadow.group.visible = true; meadow.set('idle');
    shot(g, spot(college.quad, 3, 10), spot(college.door, 0, 0), 1.7, 5);
  });
  await talk(g, [
    [MEADOW, 'Look at it. It is two hundred years old. Nobody here knows anything about us.', meadow],
    [TONY, 'That what you want? Nobody knowing?', p],
    [MEADOW, 'For four years. Yes.', meadow],
  ]);
  await cut(g, () => { dismiss(g, meadow); g.removeCar(truck); g.cam.fixed = null; });
  g.fiveMeadow = g.fiveRide = g.febbyTruck = null;
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 3. Home Sick ----------
// Played as Gina. Father Tom comes by with a film and an appetite, and the telephone rings.

async function homeSick(g) {
  const { home, houseRoom } = g.places, p = g.player, tony = p.human;
  const R = { X: houseRoom.inside.x - 2, Y: -0.1, Z: houseRoom.inside.z - 3.2, ambient: houseRoom.ambient };
  const at = (x, z) => ({ x: R.X + x, y: R.Y, z: R.Z + z });

  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'At home, Gina had the flu, the house to herself, and a storm coming in.');
  if (p.car) g.leaveCar();
  g.setNight(1);
  const carmela = makeLook('carmela');
  g.setPlayer(carmela);
  for (const a of houseRoom.ambient) a.group.visible = false;
  p.inside = g.places.doors.find(d => d.name === 'home');
  p.pos.set(R.X - 3, 0, R.Z - 3.2); p.heading = g.cam.yaw = SOUTH;
  g.cam.fixed = null;
  const phil = actor(g, 'priest', at(2, 4.6), NORTH);
  g.hud.fade(0, 1.2);
  await titleCard(g, 'Home Sick', 'The Bellacosta house, evening');
  p.locked = false;
  await reach(g, at(2, 3.4), 'Somebody is at the <b>door</b>. Answer it.', { r: 1.5, how: 'foot' });
  p.locked = true;
  approach(g, phil, 1.6);
  frame(g, p.pos, phil.group.position, { dist: 3.6 });
  await talk(g, [
    [PHIL, "Gina. I heard you were ill. I brought a film, and I confess I was hoping there was ziti.", phil],
    [CARMELA, 'There is always ziti, Father. Nico and Lucia are up the coast. Come in out of the rain.', p],
  ]);
  g.cam.fixed = null;
  phil.group.position.set(R.X + 4.5, R.Y, R.Z - 4.1); phil.group.rotation.y = SOUTH; phil.set('sit');
  p.locked = false;
  await reach(g, at(-1.2, -4.2), 'Warm up the <b>ziti</b> on the stove.', { r: 1.4, how: 'foot' });
  p.locked = true; p.heading = NORTH; p.human.play('interact', 'idle'); await g.wait(1.4); p.locked = false;
  await reach(g, at(5.2, -1.4), 'Put the <b>film</b> on.', { r: 1.4, how: 'foot' });
  p.locked = true; p.heading = SOUTH; p.human.play('pickup', 'idle'); await g.wait(1.2);
  // On the sofa, with the film running.
  await cut(g, () => {
    p.pos.set(R.X + 5.9, 0, R.Z - 4.1); p.heading = SOUTH; p.pose = 'sit';
    g.cam.fixed = { pos: new THREE.Vector3(R.X + 3.2, R.Y + 1.4, R.Z - 0.9), look: new THREE.Vector3(R.X + 5.2, R.Y + 0.95, R.Z - 4.2) };
  }, 0.5);
  await talk(g, [
    [PHIL, 'It is a remarkable film. The butler has given his whole life to a man who was not worth it, and he cannot say so, even to himself.', phil],
    [CARMELA, 'Why would he stay?', p],
    [PHIL, 'Because leaving would mean the years were wasted. People will forgive almost anything rather than admit that.', phil],
  ]);
  await phone(g, 'A woman', 'Mrs. Bellacosta? This is Ingrid Vos. I have to move your husband\'s appointment. Would you let him know?');
  await talk(g, [
    [CARMELA, '...Ingrid. Yes. I will let him know, Ingrid.', p],
    [PHIL, 'Who was that?', phil],
    [CARMELA, "My husband's therapist. Whom he sees every week. Whom he told me was a man.", p],
    [CARMELA, 'Father, I want to make a confession. Here. Now. I have said nothing for twenty years, and I have known everything.', p],
    [PHIL, 'Then say it now. I am listening, Gina.', phil],
  ]);
  await say(g, '', 'She said it. All of it. He gave her communion at the coffee table, and afterwards they sat a little too close and neither of them moved.');
  await say(g, '', 'Then Father Tom was sick, loudly, in the downstairs bathroom, and slept on the sofa until morning.');
  await fade(g, 1, 1.2);
  p.pose = null;
  dismiss(g, phil);
  for (const a of houseRoom.ambient) a.group.visible = true;
  p.inside = null;
  homeAsTony(g, tony);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 4. The Stakeout ----------
// The motel, at night. Nico looks for Stan. Stan is already looking at Nico.

async function theStakeout(g) {
  const { motel } = g.places, p = g.player, flat = fiveHouse(g);

  p.locked = true;
  await fade(g, 1, 1);
  await say(g, '', 'Up the coast again. That night Lucia went out with two girls from the college, and Nico sat in a motel room with the telephone.');
  if (p.car) g.leaveCar();
  g.setNight(1);
  place(g, motel.court, SOUTH);
  g.tonyCar.pos.set(motel.kerb.x, 0, motel.kerb.z); g.tonyCar.heading = motel.kerb.h; g.tonyCar.speed = 0;
  g.cam.fixed = null;
  g.hud.fade(0, 1.2);
  await titleCard(g, 'The Stakeout', 'A motel, Route 1');
  await phone(g, CHRIS, "It's him, T. Same ears. I'll drive up tonight and do it, you don't have to be anywhere near.");
  await say(g, TONY, 'You stay where you are. He looked at me. This one is mine.');
  p.locked = false;
  await reach(g, spot(motel.kerb, 0, -4), 'Go out to the <b>car</b>.', { r: 2.5, how: 'foot' });
  // Across the car park, behind a parked van.
  p.locked = true;
  const febby = actor(g, 'febby', spot(motel.kerb, 9, -9), toward(spot(motel.kerb, 9, -9), p.pos)); febby.arm(true); febby.set('aim');
  const couple = [makeHuman({ pattern: 'plaid', shirt: 0x8d93cc, pants: 0xd9c7a0, hair: 0xdddddd, hairStyle: 'balding', age: 1 }), makeHuman({ body: 'female', jacket: 0xffd3a1, shirt: 0xffffff, pants: 0x6f6f7a, hair: 0xc4c1bb, hairMesh: 'parted', age: 1, height: 0.9 })];
  couple.forEach((a, n) => { a.group.position.set(motel.kerb.x + 3 + n * 0.9, groundAt(motel.kerb.x, motel.kerb.z - 6), motel.kerb.z - 6); a.group.rotation.y = WEST; a.set('walk', 0.7); g.track(a.group); });
  shot(g, spot(motel.kerb, 11.5, -11.5), spot(motel.kerb, 0.5, -4), 1.5, 1.3);
  await say(g, '', 'Forty feet away, in the dark between two cars, a heavy man held a pistol on the back of Nico\'s head and counted the people who would hear it.');
  let t0 = g.time;
  g.updaters.push(dt => { if (g.time - t0 > 6) return false; for (const a of couple) a.group.position.x -= 0.9 * dt; return true; });
  await say(g, '', 'An old couple came out of room nine, arguing about ice. They stood there. They kept standing there.');
  febby.arm(false); febby.set('idle');
  await say(g, '', 'When Nico turned round, there was nobody between the cars.');
  await cut(g, () => { dismiss(g, febby); for (const a of couple) g.untrack(a.group); g.cam.fixed = null; });
  p.locked = false;
  await reach(g, flat.kerb, "Enzo found an address. Drive past <b>Stan's house</b>.", { how: 'car', r: 7 });
  p.locked = true;
  shot(g, spot(flat.kerb, 0, 0), flat.door, 1.3, 1.6);
  await say(g, '', "A porch light. A child's bicycle on the lawn. A woman at the window, drying a plate.");
  await say(g, TONY, '...He has a kid.');
  await say(g, '', 'He sat there four minutes. Then he drove back to the motel and waited for his daughter.');
  await fade(g, 1, 1);
  g.cam.fixed = null;
  homeAsTony(g, p.human);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 5. The Interview ----------
// Lucia has her interview at eleven. Nico has an hour.

async function theInterview(g) {
  const { home, college, travel } = g.places, p = g.player;

  await g.wait(1);
  g.setNight(0);
  g.hud.card('The Interview', 'Thursday, half past ten');
  p.locked = true;
  let meadow;
  await cut(g, () => {
    place(g, home.drive, EAST, home.car);
    meadow = actor(g, 'meadow', spot(home.drive, 2.2, 0.4), WEST);
    frame(g, p.pos, meadow.group.position, { dist: 4.2 });
  });
  g.hud.card();
  await talk(g, [
    [MEADOW, 'Eleven sharp. If I do not get in because you stopped for a sandwich, I will tell Mom about the motel.', meadow],
    [TONY, 'What about the motel?', p],
    [MEADOW, 'You were out half the night. I am not nine any more.', meadow],
  ]);
  g.cam.fixed = null;
  const ride = follower(g, meadow, { pace: 3.4 });
  p.locked = false;
  g.hud.objective('Get in the <b>car</b> with Lucia.');
  await g.until(() => p.car);
  await reach(g, college.kerb, 'Drive Lucia to her <b>interview</b>.', { how: 'car', r: 7 });
  p.locked = true;
  ride.on = false;
  await cut(g, () => {
    meadow.group.position.set(college.quad.x, groundAt(college.quad.x, college.quad.z), college.quad.z - 6); meadow.group.rotation.y = NORTH; meadow.group.visible = true; meadow.set('walk');
    shot(g, spot(college.quad, 4, 6), college.door, 1.7, 2.2);
    g.updaters.push(dt => { if (!g.tracked.has(meadow.group) || meadow.group.position.z < college.door.z + 0.5) return false; meadow.group.position.z -= 1.5 * dt; return true; });
  });
  await say(g, '', 'She went up the steps without looking back. An hour, they had said. Perhaps a little more.');
  await cut(g, () => { dismiss(g, meadow); g.cam.fixed = null; });
  p.locked = false;
  await reach(g, travel.kerb, 'Drive to <b>Moreland Travel</b>.', { how: 'car', r: 7 });
  await reach(g, travel.door, 'Go to the <b>door</b>.', { r: 2, how: 'foot' });

  // He sees Nico through the glass and goes out the back.
  const febby = actor(g, 'febby', travel.back, NORTH);
  const runner = g.addNpc(febby, { health: 500, ai: 'flee', cash: 0, stays: true });
  runner.threat = p.pos.clone();
  g.noHeat = true;
  fistsOnly(g, true);
  await say(g, '', 'Through the window: a desk, a rack of brochures, and a back door swinging shut.', 2.6);
  const found = quarry(g, runner);
  g.hud.objective('<b>Chase down</b> Stan: he went out the back. Follow the <b>yellow arrow</b>.');
  await g.until(() => runner.health < 500);
  found();
  g.removeNpc(febby);
  const foe = g.makeEnemy(febby, { health: 150, damage: 10, cash: 0 });
  foe.die = () => { foe.health = 1; foe.human.after = null; foe.human.set('down'); foe.ai = null; foe.stays = true; };
  g.hud.objective('<b>Deal with</b> him.');
  await g.until(() => foe.ai === null);
  g.hud.objective();
  g.removeNpc(febby);
  fistsOnly(g, false);
  p.locked = true;
  approach(g, febby, 1.2);
  frame(g, p.pos, febby.group.position, { dist: 4.2, height: 1.3, lift: 0.5 });
  await talk(g, [
    [FEBBY, 'Nico. Teddy. Whatever they call you now. I have a kid. I sell bus tours to old ladies.', febby],
    [TONY, 'You had a gun on me last night.', p],
    [FEBBY, "And I didn't use it! That has to count for something. That has to count!", febby],
    [TONY, 'Sonny says hello, from a cell in Pennsylvania. He counted on you too.', p],
  ]);
  p.human.play('kneel', 'idle');
  await fade(g, 1, 1.5);
  await say(g, '', 'It took a long time, and Nico did it with his hands and a length of cord, and he did not look away.');
  await say(g, '', 'Afterwards he stood up. Overhead a line of flamingos went south in a V, and he watched them until they were gone.');
  dismiss(g, febby);
  g.noHeat = false;
  g.pardon();
  g.cam.fixed = null;
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Street cred +');
}

// ---------- 6. A Familiar Face ----------
// Lucia notices the mud. Gina has had a telephone call. A sentence cut in stone.

async function oneFace(g) {
  const { college, home, houseRoom } = g.places, p = g.player;

  await g.wait(1);
  g.hud.card('A Familiar Face', 'The college');
  await g.wait(2.5);
  g.hud.card();
  await reach(g, college.kerb, 'Drive back to the <b>college</b>.', { how: 'car', r: 7 });
  await reach(g, college.stone, 'Wait for her by the <b>hall</b>.', { r: 2, how: 'foot' });
  p.locked = true;
  p.heading = NORTH;
  shot(g, spot(college.stone, 2.6, 3.4), spot(college.stone, 0, -2), 1.5, 0.9);
  await say(g, '', 'There was a stone by the door, with words cut in it. He read them twice.');
  await say(g, '', '"What you are in the dark, you are in the light." The class of 1911 had paid a mason to say so.');
  const meadow = actor(g, 'meadow', spot(college.stone, 2.4, 0.6), WEST);
  frame(g, p.pos, meadow.group.position, { dist: 4 });
  await talk(g, [
    [MEADOW, 'It went well. I think it went well. ...Dad. Your shoes. And your hand is cut.', meadow],
    [TONY, 'I fell. In the parking lot.', p],
    [MEADOW, 'You said you would not lie to me.', meadow],
    [TONY, 'I said mostly. Get in the car.', p],
  ]);
  g.cam.fixed = null;
  const ride = follower(g, meadow, { pace: 3.4 });
  p.locked = false;
  g.hud.objective('Get in the <b>car</b> with Lucia.');
  await g.until(() => p.car);
  await reach(g, home.road, 'Drive <b>home</b>.', { how: 'car' });
  ride.on = false;
  dismiss(g, meadow);

  const R = { X: houseRoom.inside.x - 2, Y: -0.1, Z: houseRoom.inside.z - 3.2, ambient: houseRoom.ambient };
  await roomScene(g, inRoom(R, [-3.6, 2.6], [-4, -1.5], 1.6, 1.15), q => ({ // across the kitchen island
    carmela: actor(g, 'carmela', roomSpot(q, -6.2, -1.5), EAST),
    tony: actor(g, 'tony', roomSpot(q, -1.7, -1.5), WEST),
  }), async cast => {
    await talk(g, [
      [CARMELA, 'Your therapist called. Ingrid.', cast.carmela],
      [TONY, 'It is therapy, Gina. We just talk.', cast.tony],
      [CARMELA, 'Father Tom stayed the night. He was ill. Nothing happened.', cast.carmela],
      [TONY, 'The priest. Slept here.', cast.tony],
      [CARMELA, 'And your doctor is a woman. And nothing happens there either, I assume. So we are even, in nothing.', cast.carmela],
      [TONY, '...How was the ziti?', cast.tony],
      [CARMELA, 'He ate all of it.', cast.carmela],
    ]);
  });
  place(g, home.drive, EAST, home.car);
  await fade(g, 0, 1.2);
  p.locked = false;
  await passed(g, 'Episode five complete', 5000);
}
