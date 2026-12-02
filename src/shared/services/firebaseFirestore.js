import { app } from './firebase.js'

let firestorePromise

export function loadFirestore() {
  if (!app) return Promise.resolve(null)
  if (!firestorePromise) {
    firestorePromise = import('firebase/firestore')
      .then(({ collection, deleteDoc, doc, getDocs, getFirestore, orderBy, query, serverTimestamp, setDoc }) => ({
        collection,
        deleteDoc,
        doc,
        getDocs,
        orderBy,
        query,
        serverTimestamp,
        setDoc,
        firestore: getFirestore(app),
      }))
      .catch((error) => {
        firestorePromise = null
        throw error
      })
  }

  return firestorePromise
}
