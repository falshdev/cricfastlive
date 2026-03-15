// ============================================================
//  CricFast Admin - Firebase Service Layer
//  Reads config from window.firebaseConfig (set by firebase-config.js)
// ============================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
    getFirestore,
    collection,
    doc,
    getDocs,
    addDoc,
    setDoc,
    updateDoc,
    deleteDoc,
    onSnapshot,
    query,
    orderBy,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
    getAuth,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

// --- Initialize Firebase using the config from firebase-config.js ---
const app = initializeApp(window.firebaseConfig);
const db  = getFirestore(app);
const auth = getAuth(app);

// ===========================================================
//  Auth Service  (exported for dashboard.js to import)
// ===========================================================
export const AuthService = {
    async login(email, password) {
        return signInWithEmailAndPassword(auth, email, password);
    },
    async logout() {
        await signOut(auth);
        window.location.href = 'login.html';
    },
    onAuthChanged(callback) {
        return onAuthStateChanged(auth, callback);
    }
};

// ===========================================================
//  Firestore CRUD Service  (exported for dashboard.js)
// ===========================================================
export const FirestoreService = {

    // ---- Generic helpers ----

    async getAll(collName) {
        const snap = await getDocs(collection(db, collName));
        return snap.docs.map(d => ({ id: d.id, ...d.data() }));
    },

    async getAllOrdered(collName, field, direction = 'asc') {
        const q = query(collection(db, collName), orderBy(field, direction));
        const snap = await getDocs(q);
        return snap.docs.map(d => ({ id: d.id, ...d.data() }));
    },

    async add(collName, data) {
        const ref = await addDoc(collection(db, collName), {
            ...data,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        });
        return ref.id;
    },

    async update(collName, docId, data) {
        const ref = doc(db, collName, docId);
        await updateDoc(ref, { ...data, updatedAt: serverTimestamp() });
    },

    async delete(collName, docId) {
        await deleteDoc(doc(db, collName, docId));
    },

    async set(collName, docId, data) {
        const ref = doc(db, collName, docId);
        await setDoc(ref, { ...data, updatedAt: serverTimestamp() });
    },

    /** Real-time listener — returns unsubscribe function */
    listen(collName, callback, orderField = null, direction = 'asc') {
        const q = orderField
            ? query(collection(db, collName), orderBy(orderField, direction))
            : collection(db, collName);
        return onSnapshot(q, snap => {
            callback(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        }, err => console.error(`onSnapshot [${collName}]:`, err));
    },

    // ---- Collection-specific helpers ----

    // STREAMS
    async getStreams()          { return this.getAllOrdered('streams', 'order'); },
    async addStream(data)       { return this.add('streams', data); },
    async updateStream(id, d)   { return this.update('streams', id, d); },
    async deleteStream(id)      { return this.delete('streams', id); },
    async toggleStream(id, cur) { return this.update('streams', id, { active: !cur }); },
    listenStreams(cb)            { return this.listen('streams', cb, 'order'); },

    // HIGHLIGHTS
    async getHighlights()        { return this.getAll('highlights'); },
    async addHighlight(d)        { return this.add('highlights', d); },
    async updateHighlight(id, d) { return this.update('highlights', id, d); },
    async deleteHighlight(id)    { return this.delete('highlights', id); },
    listenHighlights(cb)         { return this.listen('highlights', cb); },

    // CATEGORIES
    async getCategories()        { return this.getAll('categories'); },
    async addCategory(d)         { return this.add('categories', d); },
    async updateCategory(id, d)  { return this.update('categories', id, d); },
    async deleteCategory(id)     { return this.delete('categories', id); },
    listenCategories(cb)         { return this.listen('categories', cb); },

    // MATCHES
    async getMatches()           { return this.getAll('matches'); },
    async addMatch(d)            { return this.add('matches', d); },
    async updateMatch(id, d)     { return this.update('matches', id, d); },
    async deleteMatch(id)        { return this.delete('matches', id); },
    listenMatches(cb)            { return this.listen('matches', cb); },

    // BANNERS
    async getBanners()           { return this.getAll('banners'); },
    async addBanner(d)           { return this.add('banners', d); },
    async updateBanner(id, d)    { return this.update('banners', id, d); },
    async deleteBanner(id)       { return this.delete('banners', id); },
    listenBanners(cb)            { return this.listen('banners', cb); },

    // LIVE  (single document: live/current)
    async getLive()          { return this.getAll('live'); },
    async setLive(data)      { return this.set('live', 'current', data); },
};
