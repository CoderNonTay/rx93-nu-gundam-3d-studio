import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  query,
  where,
  onSnapshot,
  serverTimestamp
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

// Normalize 127.0.0.1 to localhost so Firebase Auth pre-authorized domain works cleanly
if (typeof window !== 'undefined' && window.location.hostname === '127.0.0.1') {
  const u = new URL(window.location.href);
  u.hostname = 'localhost';
  window.location.replace(u.toString());
}

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write'
};

export function handleFirestoreError(error, operationType, path) {
  const u = auth.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u ? u.uid : null,
      email: u ? u.email : null,
      emailVerified: u ? u.emailVerified : null,
      isAnonymous: u ? u.isAnonymous : null,
      tenantId: u ? u.tenantId : null,
      providerInfo: u && u.providerData
        ? u.providerData.map(p => ({ providerId: p.providerId, email: p.email }))
        : []
    }
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function ensureGoogleSignedIn() {
  if (auth.currentUser) return auth.currentUser;
  const provider = new GoogleAuthProvider();
  const res = await signInWithPopup(auth, provider);
  return res.user;
}

export async function signOutUser() {
  await signOut(auth);
}

export function subscribeUserBuildSession(onUserAndData, onErrorCallback) {
  let unsubSnap = null;
  return onAuthStateChanged(auth, (user) => {
    if (unsubSnap) {
      unsubSnap();
      unsubSnap = null;
    }
    if (!user) {
      onUserAndData(null, null);
      return;
    }
    const q = query(
      collection(db, 'buildSessions'),
      where('ownerId', '==', user.uid)
    );
    unsubSnap = onSnapshot(
      q,
      (snap) => {
        if (snap.empty) {
          onUserAndData(user, null);
          return;
        }
        const firstDoc = snap.docs[0];
        onUserAndData(user, { id: firstDoc.id, ...firstDoc.data() });
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'buildSessions');
        } catch (e) {
          if (onErrorCallback) onErrorCallback(e);
        }
      }
    );
  });
}

const VALID_STEP_IDS = new Set([
  'WAVE-1', 'WAVE-2', 'WAVE-3', 'WAVE-4',
  '1-1', '1-2', '1-3',
  '2-1', '2-2', '2-3', '2-4', '2-5', '2-6', '2-7', '2-8', '2-9', '2-10',
  '3-2', '3-3', '3-4', '3-5', '3-6', '3-7', '3-8', '3-9', '3-10', '3-11', '3-12', '3-13', '3-14', '3-15', '3-16',
  '4-1', '4-2', '4-3', '4-4', '4-5', '4-6', '4-7', '4-8', '4-9', '4-10',
  '5-1', '5-2', '5-3', '5-4', '5-5', '5-6', '5-7', '5-8', '5-9', '5-10', '5-11', '5-12', '5-13', '5-14',
  '6-1', '6-2', '6-3', '6-4', '6-5', '6-6', '6-7', '6-8', '6-9', '6-10', '6-11', '6-12',
  '7-1', '7-2', '7-3', '7-4', '7-5', '7-6', '7-7', '7-8',
  '8-1', '8-2', '8-3', '8-4', '8-5', '8-6',
  '9-1',
  '10-1', '10-2', '10-3', '10-4', '10-5', '10-6', '10-7',
  '11-1', '11-2', '11-3', '11-4', '11-5', '11-6', '11-7',
  '12-1', '12-2', '12-3'
]);

const VALID_RUNNER_IDS = new Set([
  'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9',
  'B1', 'B2', 'B3', 'B4',
  'C1', 'C2', 'C3', 'C4', 'C5', 'C6',
  'D1', 'D2', 'D3',
  'E1', 'E2', 'E3', 'E4', 'E5', 'E6',
  'F1', 'F2', 'F3',
  'G1', 'G2', 'G3', 'G4', 'G5', 'G6'
]);

export async function saveBuildSessionProgress(payload, existingDocId) {
  const user = await ensureGoogleSignedIn();
  const sessionId = `rx93_${user.uid}`;
  const ref = doc(db, 'buildSessions', sessionId);

  const cleanSteps = Array.from(new Set(payload.completedSteps || []))
    .map(s => String(s))
    .filter(s => VALID_STEP_IDS.has(s))
    .slice(0, 100);
  const cleanRunners = Array.from(new Set(payload.completedRunners || []))
    .map(r => String(r))
    .filter(r => VALID_RUNNER_IDS.has(r))
    .slice(0, 37);
  const cleanMode = payload.routeMode === 'orig' ? 'orig' : 'smart';
  const rawStep = String(payload.currentStep || '');
  const cleanStep = VALID_STEP_IDS.has(rawStep) ? rawStep : '1-1';
  const cleanNotes = String(payload.notes || '').slice(0, 1000);

  const mutableFields = {
    kitName: 'RX-93 ν Gundam (Double Fin Funnel Ver.)',
    routeMode: cleanMode,
    currentStep: cleanStep,
    completedSteps: cleanSteps,
    completedRunners: cleanRunners,
    notes: cleanNotes,
    updatedAt: serverTimestamp()
  };

  let existsAlready = existingDocId === sessionId;
  try {
    if (!existsAlready) {
      const snap = await getDoc(ref);
      existsAlready = snap.exists();
    }
    if (existsAlready) {
      await updateDoc(ref, mutableFields);
    } else {
      await setDoc(ref, {
        ownerId: user.uid,
        ...mutableFields,
        createdAt: serverTimestamp()
      });
    }
    return sessionId;
  } catch (err) {
    handleFirestoreError(
      err,
      existsAlready ? OperationType.UPDATE : OperationType.CREATE,
      `buildSessions/${sessionId}`
    );
  }
}
