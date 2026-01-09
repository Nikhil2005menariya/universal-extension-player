import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { getDatabase, ref, set } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyC0ROt2R9XjolIs-rafDRrkaveqIpxWLLk",
  authDomain: "universal-watch-party.firebaseapp.com",
  databaseURL: "https://universal-watch-party-default-rtdb.firebaseio.com",
  projectId: "universal-watch-party",
  storageBucket: "universal-watch-party.firebasestorage.app",
  messagingSenderId: "554660484566",
  appId: "1:554660484566:web:f936188152c75e5ac00077"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);

export async function initAnonymousAuth() {
  const result = await signInAnonymously(auth);
  console.log('[WatchParty] Firebase UID:', result.user.uid);
  return result.user.uid;
}

export async function testDatabaseWrite(uid) {
  const testRef = ref(db, `test/${uid}`);
  await set(testRef, {
    connectedAt: Date.now()
  });
  console.log('[WatchParty] Database write successful');
}
