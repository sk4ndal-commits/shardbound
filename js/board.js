// Shared high scores through the page's database. Each player keeps one entry per board.
import { today } from './core.js';

let db = null, user = null, myId = null;
export const board = { status: 'loading', myId: null };

const race = p => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 10000))]);

export async function initBoard() {
  const use = window.claude && window.claude.use;
  if (!use) { board.status = 'off'; return; }
  try { [db, user] = await Promise.all([use('db'), use('user')]); } catch (e) { db = null; }
  if (!db) { board.status = 'off'; return; }
  try { myId = user ? await user.id() : null; } catch (e) { myId = null; }
  board.myId = myId;
  board.status = 'ready';
}

export async function topScores(kind) {
  if (!db) return null;
  try {
    const snap = kind === 'daily'
      ? await race(db.collection('daily').where('day', '==', today()).get())
      : await race(db.collection('scores').orderBy('score', 'desc').limit(10).get());
    let rows = snap.docs.map(d => {
      const v = d.data() || {};
      return { id: v.uid || d.id, score: +v.score || 0, wave: +v.wave || 0, arena: String(v.arena || '') };
    });
    rows.sort((a, b) => b.score - a.score);
    rows = rows.slice(0, 10);
    let names = {};
    try { if (user && rows.length) names = (await user.profiles(rows.map(r => r.id))) || {}; } catch (e) {}
    rows.forEach(r => { r.name = (names[r.id] && names[r.id].name) || 'Someone'; });
    return rows;
  } catch (e) { return null; }
}

// Saves the score only when it beats this player's stored one.
export async function submit(kind, score, wave, arena) {
  if (!db || !myId) return 'off';
  try {
    const ref = db.doc((kind === 'daily' ? 'daily/' : 'scores/') + myId);
    const s = await race(ref.get());
    const cur = s.exists ? s.data() : null;
    if (cur && (kind !== 'daily' || cur.day === today()) && (+cur.score || 0) >= score) return 'kept';
    const doc = { uid: myId, score, wave, arena, at: Date.now() };
    if (kind === 'daily') doc.day = today();
    await race(ref.set(doc));
    return 'saved';
  } catch (e) { return 'fail'; }
}
