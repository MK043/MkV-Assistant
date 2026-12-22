// Cloud Firestore Database Service for MkV Sales Manager CRM
// Full CRUD API over collections: 'campaigns', 'appState' (storyboard, fatigue), 'users'
import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
} from 'firebase/firestore';
import { getFirebaseServices } from './firebase.js';
import { initialCampaigns, initialStoryboard, initialFatigue } from './mockApi.js';
import { generateSmartStoryboard } from './aiScriptEngine.js';

const COLLECTIONS = {
  CAMPAIGNS: 'campaigns',
  APP_STATE: 'appState',
  USERS: 'users',
};

function requireDb() {
  const { db } = getFirebaseServices();
  if (!db) {
    throw new Error('Cloud Firestore не ініціалізовано.');
  }
  return db;
}

function sortCampaigns(list) {
  return [...list].sort((a, b) => Number(b.createdAt || b.id) - Number(a.createdAt || a.id));
}

export async function syncUserProfile(user) {
  if (!user?.uid) return;
  const db = requireDb();
  const userRef = doc(db, COLLECTIONS.USERS, user.uid);
  await setDoc(
    userRef,
    {
      uid: user.uid,
      name: user.name,
      email: user.email,
      role: user.role,
      provider: user.provider || 'password',
      lastLoginAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

export const firebaseDbService = {
  // --- CAMPAIGNS COLLECTION ---
  async getCampaigns() {
    const db = requireDb();
    const colRef = collection(db, COLLECTIONS.CAMPAIGNS);
    const snapshot = await getDocs(colRef);

    // Auto-seed Cloud Firestore on first launch if collection is empty
    if (snapshot.empty) {
      const batch = writeBatch(db);
      const now = Date.now();
      const seeded = initialCampaigns.map((item, idx) => ({
        ...item,
        createdAt: now - idx * 1000,
      }));
      for (const campaign of seeded) {
        const ref = doc(db, COLLECTIONS.CAMPAIGNS, String(campaign.id));
        batch.set(ref, campaign);
      }
      await batch.commit();
      return sortCampaigns(seeded);
    }

    const campaigns = snapshot.docs.map((d) => ({
      ...d.data(),
      id: Number(d.data().id ?? d.id),
    }));
    return sortCampaigns(campaigns);
  },

  async addCampaign(newCampaign) {
    const db = requireDb();
    const id = Date.now();
    const created = {
      id,
      name: newCampaign?.name || 'New_Campaign_Auto',
      platform: newCampaign?.platform || 'Meta Ads',
      isMeta: newCampaign?.platform !== 'TikTok Ads',
      budget: Number(newCampaign?.budget) || 100,
      spend: 0,
      leads: 0,
      cpa: 0,
      roas: Number(newCampaign?.roasTarget) || 3.5,
      active: true,
      createdAt: id,
    };
    await setDoc(doc(db, COLLECTIONS.CAMPAIGNS, String(id)), created);
    return created;
  },

  async toggleCampaign(id) {
    const db = requireDb();
    const ref = doc(db, COLLECTIONS.CAMPAIGNS, String(id));
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const current = snap.data();
    const nextActive = !current.active;
    await updateDoc(ref, { active: nextActive });
    return { ...current, id: Number(id), active: nextActive };
  },

  async updateCampaign(id, fields) {
    const db = requireDb();
    const ref = doc(db, COLLECTIONS.CAMPAIGNS, String(id));
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const current = snap.data();
    const patch = {
      ...fields,
      budget: fields?.budget !== undefined ? Number(fields.budget) : current.budget,
      roas: fields?.roas !== undefined ? Number(fields.roas) : current.roas,
      isMeta: fields?.platform ? fields.platform !== 'TikTok Ads' : current.isMeta,
    };
    await updateDoc(ref, patch);
    return { ...current, ...patch, id: Number(id) };
  },

  async duplicateCampaign(id) {
    const db = requireDb();
    const ref = doc(db, COLLECTIONS.CAMPAIGNS, String(id));
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const original = snap.data();
    const copyId = Date.now();
    const copy = {
      ...original,
      id: copyId,
      name: `${original.name}_Copy`,
      spend: 0,
      leads: 0,
      active: true,
      createdAt: copyId,
    };
    await setDoc(doc(db, COLLECTIONS.CAMPAIGNS, String(copyId)), copy);
    return copy;
  },

  async deleteCampaign(id) {
    const db = requireDb();
    await deleteDoc(doc(db, COLLECTIONS.CAMPAIGNS, String(id)));
    return this.getCampaigns();
  },

  async applyAutoRules({ pauseIds = [], scaleMap = {} }) {
    const db = requireDb();
    const current = await this.getCampaigns();
    const pauseSet = new Set(pauseIds.map(Number));
    const batch = writeBatch(db);

    const updated = current.map((c) => {
      const ref = doc(db, COLLECTIONS.CAMPAIGNS, String(c.id));
      if (pauseSet.has(Number(c.id))) {
        batch.update(ref, { active: false });
        return { ...c, active: false };
      }
      if (scaleMap[c.id] !== undefined) {
        const nextBudget = Number(scaleMap[c.id]);
        batch.update(ref, { budget: nextBudget });
        return { ...c, budget: nextBudget };
      }
      return c;
    });

    await batch.commit();
    return updated;
  },

  async simulateLiveTick() {
    const db = requireDb();
    const current = await this.getCampaigns();
    const batch = writeBatch(db);
    let totalAddedSpend = 0;
    let totalAddedLeads = 0;

    const updated = current.map((c) => {
      if (!c.active) return c;
      const spendInc = Math.round((Math.random() * 8 + 2) * 10) / 10;
      const leadInc = Math.random() > 0.45 ? 1 : 0;
      totalAddedSpend += spendInc;
      totalAddedLeads += leadInc;

      const newSpend = Math.round(((c.spend || 0) + spendInc) * 100) / 100;
      const newLeads = (c.leads || 0) + leadInc;
      const newCpa = newLeads > 0 ? Math.round((newSpend / newLeads) * 100) / 100 : c.cpa;
      const roasJitter = Math.random() * 0.1 - 0.05;
      const newRoas = Math.max(1.0, Math.round((Number(c.roas || 3.5) + roasJitter) * 100) / 100);

      const next = { ...c, spend: newSpend, leads: newLeads, cpa: newCpa, roas: newRoas };
      batch.update(doc(db, COLLECTIONS.CAMPAIGNS, String(c.id)), {
        spend: newSpend,
        leads: newLeads,
        cpa: newCpa,
        roas: newRoas,
      });
      return next;
    });

    await batch.commit();
    return {
      campaigns: updated,
      addedSpend: Math.round(totalAddedSpend * 100) / 100,
      addedLeads: totalAddedLeads,
    };
  },

  // --- STORYBOARD DOCUMENT ---
  async getStoryboard() {
    const db = requireDb();
    const ref = doc(db, COLLECTIONS.APP_STATE, 'storyboard');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, initialStoryboard);
      return initialStoryboard;
    }
    return snap.data();
  },

  async generateStoryboard(params) {
    const db = requireDb();
    const generated = generateSmartStoryboard(params);
    await setDoc(doc(db, COLLECTIONS.APP_STATE, 'storyboard'), generated);
    return generated;
  },

  async addCustomScene(scene) {
    const db = requireDb();
    const current = await this.getStoryboard();
    const scenes = current.scenes || [];
    const newNumber = scenes.length + 1;
    const newScene = {
      number: newNumber,
      time: scene.time || `Сцена ${newNumber}`,
      title: scene.title || `Додаткова сцена ${newNumber}`,
      visual: scene.visual || 'Візуальна дія на екрані',
      quote: scene.quote || 'Текст спікера або закадрова озвучка',
      tag: scene.tag || 'Користувацька сцена',
    };
    const updated = { ...current, scenes: [...scenes, newScene] };
    await setDoc(doc(db, COLLECTIONS.APP_STATE, 'storyboard'), updated);
    return updated;
  },

  // --- FATIGUE MONITOR DOCUMENT ---
  async getFatigueData() {
    const db = requireDb();
    const ref = doc(db, COLLECTIONS.APP_STATE, 'fatigue');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, initialFatigue);
      return initialFatigue;
    }
    return snap.data();
  },

  async rotateHook(selectedVariant, creativeId = 3) {
    const db = requireDb();
    const current = await this.getFatigueData();
    const updatedCreatives = (current.creatives || []).map((c) => {
      if (c.id === creativeId || (creativeId === 3 && c.id === 3)) {
        return {
          ...c,
          name: `${c.name.replace(/_OldHook|_Rotated_.*$/, '')}_Rotated_AI`,
          holdRate: '42.4% (Відновлено ✓)',
          holdRateNum: 42.4,
          freq: '1.7x',
          cpa: '$8.20',
          cpaTrend: '-24% (Оптимально)',
          wasteDrain: 0,
          status: 'effective',
          action: 'Оновлено ШІ ✓',
        };
      }
      return c;
    });
    const fatiguedRemain = updatedCreatives.filter((c) => c.status === 'fatigued').length;
    const totalDrain = updatedCreatives.reduce((acc, c) => acc + (c.wasteDrain || 0), 0);
    const updated = {
      ...current,
      score: fatiguedRemain > 0 ? 20 : 12,
      statusLabel: fatiguedRemain > 0 ? 'Увага' : 'Оптимально',
      wasteDrainWeekly: totalDrain,
      creatives: updatedCreatives,
    };
    await setDoc(doc(db, COLLECTIONS.APP_STATE, 'fatigue'), updated);
    return updated;
  },

  async addCreativeToFatigue(creative) {
    const db = requireDb();
    const current = await this.getFatigueData();
    const holdVal = Number(creative.holdRate) || 35.0;
    const isFatigued = holdVal < 25;
    const newEntry = {
      id: Date.now(),
      name: creative.name || 'New_Creative_Monitor',
      platform: creative.platform || 'Meta Reels',
      holdRate: `${holdVal.toFixed(1)}%`,
      holdRateNum: holdVal,
      freq: `${creative.freq || 1.6}x`,
      cpa: `$${creative.cpa || '9.50'}`,
      cpaTrend: 'Новий моніторинг',
      wasteDrain: isFatigued ? 120 : 0,
      status: isFatigued ? 'fatigued' : 'effective',
      action: isFatigued ? 'Замінити хук ⚡' : 'Масштабувати',
    };
    const updated = {
      ...current,
      creatives: [newEntry, ...(current.creatives || [])],
    };
    await setDoc(doc(db, COLLECTIONS.APP_STATE, 'fatigue'), updated);
    return updated;
  },
};
