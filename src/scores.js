import { addDoc, collection, getDocs, limit, orderBy, query, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase.js';

const gamesOf = (uid) => collection(db, 'users', uid, 'games');

export const saveGame = (uid, g) =>
  addDoc(gamesOf(uid), {
    topic: g.topic, difficulty: g.difficulty, total: g.total, score: g.score,
    createdAt: serverTimestamp(),
  });

export async function loadHistory(uid) {
  const snap = await getDocs(query(gamesOf(uid), orderBy('createdAt', 'desc'), limit(10)));
  return snap.docs.map((d) => d.data());
}
