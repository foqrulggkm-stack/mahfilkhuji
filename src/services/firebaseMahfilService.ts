import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../firebase';
import {
  ApprovalStatus,
  CorrectionRequest,
  MahfilEvent,
  MahfilReport,
  MonthlyVisitStats,
  SearchAnalyticsStats,
  SiteContributionStats,
  SiteSettings,
} from '../types/mahfil';
import { getCurrentMonthKey } from '../utils/bengali';
import { saveCachedSiteSettings } from '../utils/cache';
import { isEventExpired } from '../utils/expiry';
import { blobToCompactDataUrl } from '../utils/imageCompressor';
import { mergeSiteSettings } from '../utils/siteSettings';

const COLLECTION_NAME = 'mahfils';
const REPORTS_COLLECTION = 'mahfilReports';
const CORRECTIONS_COLLECTION = 'correctionRequests';
const STATS_COLLECTION = 'siteStats';
const SITE_SETTINGS_COLLECTION = 'siteSettings';
const MONTHLY_VISITS_COLLECTION = 'monthlyVisits';

/**
 * Subscribe to real-time Mahfils from Firestore.
 * Automatically purges expired events in real-time.
 */
export function subscribeToMahfils(
  callback: (events: MahfilEvent[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, COLLECTION_NAME), orderBy('startDate', 'asc'));

  return onSnapshot(
    q,
    async (snapshot) => {
      const items: MahfilEvent[] = [];
      const expiredDocIds: string[] = [];

      snapshot.forEach((document) => {
        const data = document.data();
        const ev: MahfilEvent = {
          id: document.id,
          title: data.title || '',
          district: data.district || '',
          upazila: data.upazila || '',
          union: data.union || undefined,
          venue: data.venue || '',
          startDate: data.startDate || '',
          startTime: data.startTime || '',
          durationDays: Number(data.durationDays) || 1,
          category: data.category || undefined,
          status: data.status || 'normal',
          speakers: Array.isArray(data.speakers) ? data.speakers : [],
          daySchedules: Array.isArray(data.daySchedules) ? data.daySchedules : undefined,
          tabarrukStatus: data.tabarrukStatus || 'unspecified',
          tabarrukNote: data.tabarrukNote || undefined,
          isFeatured: Boolean(data.isFeatured),
          posterUrl: data.posterUrl || undefined,
          posterStoragePath: data.posterStoragePath || undefined,
          organizerInfo: data.organizerInfo || undefined,
          organizerPhone: data.organizerPhone || undefined,
          mapUrl: data.mapUrl || undefined,
          travelNote: data.travelNote || undefined,
          approvalStatus: (data.approvalStatus as ApprovalStatus) || 'approved',
          reportCount: Number(data.reportCount) || 0,
          createdAt:
            data.createdAt?.toDate?.()?.toISOString() ||
            (typeof data.createdAt === 'string' ? data.createdAt : ''),
        };

        if (isEventExpired(ev)) {
          expiredDocIds.push(document.id);
        } else {
          items.push(ev);
        }
      });

      // Background cleanup of expired docs in Firestore
      if (expiredDocIds.length > 0) {
        for (const docId of expiredDocIds) {
          try {
            const targetDoc = snapshot.docs.find((d) => d.id === docId);
            if (targetDoc) {
              const storagePath = targetDoc.data()?.posterStoragePath;
              if (storagePath) {
                await deleteObject(ref(storage, storagePath)).catch(() => {});
              }
              await deleteDoc(doc(db, COLLECTION_NAME, docId)).catch(() => {});
            }
          } catch {
            // Ignore background cleanup errors
          }
        }
      }

      callback(items);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

/**
 * Upload image file or blob to Firebase Storage under specified folder.
 * Includes an 8-second timeout and automatically falls back to a compact
 * Firestore-safe Data URL so uploaded posters NEVER silently disappear.
 */
export async function uploadImageWithFallback(
  fileOrBlob: File | Blob,
  fileName = 'poster.jpg',
  folder = 'posters'
): Promise<{ url: string; path?: string }> {
  const cleanName = fileName.replace(/[^a-zA-Z0-9_.-]/g, '_');
  const storagePath = `${folder}/${Date.now()}_${cleanName}`;
  const storageReference = ref(storage, storagePath);

  const uploadPromise = (async () => {
    const snapshot = await uploadBytes(storageReference, fileOrBlob, {
      contentType: fileOrBlob.type || 'image/jpeg',
    });
    const downloadUrl = await getDownloadURL(snapshot.ref);
    return { url: downloadUrl, path: storagePath };
  })();

  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error('Storage upload timeout')), 8000)
  );

  try {
    return await Promise.race([uploadPromise, timeoutPromise]);
  } catch (storageErr) {
    console.warn('Firebase Storage unavailable, using compact Firestore fallback:', storageErr);
    const compactDataUrl = await blobToCompactDataUrl(fileOrBlob, 760, 420000);
    if (!compactDataUrl) {
      throw new Error('পোস্টারের ছবি সংরক্ষণ করা সম্ভব হয়নি। অনুগ্রহ করে ছোট ছবি দিয়ে চেষ্টা করুন।');
    }
    return { url: compactDataUrl, path: undefined };
  }
}

export const uploadPosterToStorage = uploadImageWithFallback;

/**
 * Create or Update a Mahfil document in Firestore
 */
export async function saveMahfilToFirestore(
  eventData: MahfilEvent,
  posterFile?: File | Blob,
  originalFileName?: string,
  previousStoragePathToCleanup?: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    let posterUrl = eventData?.posterUrl;
    let posterStoragePath = eventData?.posterStoragePath;

    if (posterFile) {
      const uploadResult = await uploadImageWithFallback(
        posterFile,
        originalFileName || (posterFile instanceof File ? posterFile.name : 'poster.jpg'),
        'posters'
      );
      posterUrl = uploadResult.url;
      posterStoragePath = uploadResult.path;

      if (previousStoragePathToCleanup && previousStoragePathToCleanup !== uploadResult.path) {
        deleteObject(ref(storage, previousStoragePathToCleanup)).catch(() => {});
      }
    } else if (!posterUrl && previousStoragePathToCleanup) {
      deleteObject(ref(storage, previousStoragePathToCleanup)).catch(() => {});
      posterStoragePath = undefined;
    }

    const payload = {
      title: eventData?.title || 'ওয়াজ মাহফিল',
      district: eventData?.district || '',
      upazila: eventData?.upazila || '',
      union: eventData?.union || null,
      venue: eventData?.venue || '',
      startDate: eventData?.startDate || '',
      startTime: eventData?.startTime || '',
      durationDays: Number(eventData?.durationDays) || 1,
      category: eventData?.category || null,
      status: eventData?.status || 'normal',
      speakers: Array.isArray(eventData?.speakers) ? eventData.speakers : [],
      daySchedules: Array.isArray(eventData?.daySchedules) ? eventData.daySchedules : null,
      tabarrukStatus: eventData?.tabarrukStatus || 'unspecified',
      tabarrukNote: eventData?.tabarrukNote || null,
      isFeatured: Boolean(eventData?.isFeatured),
      posterUrl: posterUrl || null,
      posterStoragePath: posterStoragePath || null,
      organizerInfo: eventData?.organizerInfo || null,
      organizerPhone: eventData?.organizerPhone || null,
      mapUrl: eventData?.mapUrl || null,
      travelNote: eventData?.travelNote || null,
      approvalStatus: eventData?.approvalStatus || 'approved',
      reportCount: Number(eventData?.reportCount) || 0,
    };

    const isExistingDoc = !eventData.id.startsWith('mahfil-');

    if (isExistingDoc) {
      await updateDoc(doc(db, COLLECTION_NAME, eventData.id), payload);
    } else {
      await addDoc(collection(db, COLLECTION_NAME), {
        ...payload,
        createdAt: serverTimestamp(),
      });
      await setDoc(
        doc(db, STATS_COLLECTION, 'summary'),
        {
          totalSubmissions: increment(1),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ফায়ারস্টোরে ডেটা সংরক্ষণে সমস্যা হয়েছে।',
    };
  }
}

export const createMahfilInFirestore = saveMahfilToFirestore;

/**
 * Update approval/visibility status of a Mahfil (used for moderation & auto-hide review)
 */
export async function updateMahfilApprovalInFirestore(
  id: string,
  approvalStatus: ApprovalStatus,
  resetReportCount = false
): Promise<{ ok: boolean; error?: string }> {
  try {
    const updatePayload: Record<string, unknown> = { approvalStatus };
    if (resetReportCount) {
      updatePayload.reportCount = 0;
    }
    await updateDoc(doc(db, COLLECTION_NAME, id), updatePayload);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'স্ট্যাটাস পরিবর্তনে সমস্যা হয়েছে।',
    };
  }
}

/**
 * Permanently delete a Mahfil document from Firestore and its poster from Storage
 */
export async function deleteMahfilFromFirestore(
  id: string,
  posterStoragePath?: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    if (posterStoragePath) {
      await deleteObject(ref(storage, posterStoragePath)).catch(() => {});
    }
    await deleteDoc(doc(db, COLLECTION_NAME, id));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'মুছে ফেলতে সমস্যা হয়েছে।',
    };
  }
}

/**
 * Clear multiple Mahfils (e.g., Season Reset after backup)
 */
export async function clearSeasonMahfilsFromFirestore(
  events: MahfilEvent[]
): Promise<{ ok: boolean; deleted: number; error?: string }> {
  try {
    let deleted = 0;
    for (const ev of events) {
      if (ev.posterStoragePath) {
        await deleteObject(ref(storage, ev.posterStoragePath)).catch(() => {});
      }
      await deleteDoc(doc(db, COLLECTION_NAME, ev.id));
      deleted += 1;
    }
    return { ok: true, deleted };
  } catch (err) {
    return {
      ok: false,
      deleted: 0,
      error: err instanceof Error ? err.message : 'সিজন ডেটা মুছতে সমস্যা হয়েছে।',
    };
  }
}

/**
 * Seed sample Mahfils into Firestore if collection is empty
 */
export async function seedSampleMahfilsToFirestore(
  sampleEvents: Omit<MahfilEvent, 'id' | 'createdAt'>[]
): Promise<void> {
  try {
    const existing = await getDocs(collection(db, COLLECTION_NAME));
    if (!existing.empty) return;

    for (const ev of sampleEvents) {
      await addDoc(collection(db, COLLECTION_NAME), {
        title: ev.title,
        district: ev.district,
        upazila: ev.upazila,
        union: ev.union || null,
        venue: ev.venue,
        startDate: ev.startDate,
        startTime: ev.startTime,
        durationDays: ev.durationDays,
        category: ev.category || 'বার্ষিক তাফসিরুল কুরআন মাহফিল',
        status: ev.status || 'normal',
        speakers: ev.speakers,
        daySchedules: ev.daySchedules || null,
        tabarrukStatus: ev.tabarrukStatus || 'unspecified',
        tabarrukNote: ev.tabarrukNote || null,
        isFeatured: Boolean(ev.isFeatured),
        posterUrl: ev.posterUrl || null,
        posterStoragePath: ev.posterStoragePath || null,
        organizerInfo: ev.organizerInfo || null,
        organizerPhone: ev.organizerPhone || null,
        mapUrl: ev.mapUrl || null,
        travelNote: ev.travelNote || null,
        approvalStatus: 'approved',
        reportCount: 0,
        createdAt: serverTimestamp(),
      });
    }
  } catch {
    // Ignore seeding error if offline or permissions
  }
}

/**
 * Submit a report and enforce auto-hide report threshold
 */
export async function submitReportToFirestore(report: {
  mahfilId: string;
  mahfilTitle: string;
  reason: string;
  note?: string;
  autoHideThreshold?: number;
}): Promise<{ ok: boolean; error?: string; autoHidden?: boolean }> {
  try {
    await addDoc(collection(db, REPORTS_COLLECTION), {
      mahfilId: report.mahfilId,
      mahfilTitle: report.mahfilTitle,
      reason: report.reason,
      note: report.note || null,
      status: 'pending',
      reportedAt: serverTimestamp(),
    });

    let autoHidden = false;
    const threshold = Number(report.autoHideThreshold) || 3;
    try {
      const mahfilRef = doc(db, COLLECTION_NAME, report.mahfilId);
      const snap = await getDoc(mahfilRef);
      if (snap.exists()) {
        const nextCount = (Number(snap.data()?.reportCount) || 0) + 1;
        const updates: Record<string, unknown> = { reportCount: nextCount };
        if (threshold > 0 && nextCount >= threshold) {
          updates.approvalStatus = 'hidden';
          autoHidden = true;
        }
        await updateDoc(mahfilRef, updates);
      }
    } catch {
      // Ignore secondary counter error
    }

    return { ok: true, autoHidden };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'রিপোর্ট জমা দিতে সমস্যা হয়েছে।',
    };
  }
}

export function subscribeToReports(
  callback: (reports: MahfilReport[]) => void
): () => void {
  const q = query(collection(db, REPORTS_COLLECTION), orderBy('reportedAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: MahfilReport[] = [];
      snapshot.forEach((document) => {
        const data = document.data();
        items.push({
          id: document.id,
          mahfilId: data.mahfilId || '',
          mahfilTitle: data.mahfilTitle || '',
          reason: data.reason || '',
          note: data.note || undefined,
          status: data.status === 'resolved' ? 'resolved' : 'pending',
          reportedAt: data.reportedAt?.toDate?.()?.toISOString() || new Date().toISOString(),
        });
      });
      callback(items);
    },
    () => {}
  );
}

export async function deleteReportFromFirestore(
  reportId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    await deleteDoc(doc(db, REPORTS_COLLECTION, reportId));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'রিপোর্ট মুছতে সমস্যা হয়েছে।',
    };
  }
}

/**
 * Correction Requests (তথ্য সংশোধনের অনুরোধ)
 */
export async function submitCorrectionRequestToFirestore(req: {
  mahfilId: string;
  mahfilTitle: string;
  field: string;
  suggestedValue: string;
  note?: string;
  requesterName?: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    await addDoc(collection(db, CORRECTIONS_COLLECTION), {
      mahfilId: req.mahfilId,
      mahfilTitle: req.mahfilTitle,
      field: req.field,
      suggestedValue: req.suggestedValue,
      note: req.note || null,
      requesterName: req.requesterName || null,
      status: 'pending',
      createdAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'সংশোধনের অনুরোধ পাঠাতে সমস্যা হয়েছে।',
    };
  }
}

export function subscribeToCorrectionRequests(
  callback: (items: CorrectionRequest[]) => void
): () => void {
  const q = query(collection(db, CORRECTIONS_COLLECTION), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: CorrectionRequest[] = [];
      snapshot.forEach((document) => {
        const data = document.data();
        items.push({
          id: document.id,
          mahfilId: data.mahfilId || '',
          mahfilTitle: data.mahfilTitle || '',
          field: data.field || '',
          suggestedValue: data.suggestedValue || '',
          note: data.note || undefined,
          requesterName: data.requesterName || undefined,
          status: data.status === 'resolved' ? 'resolved' : 'pending',
          createdAt: data.createdAt?.toDate?.()?.toISOString() || new Date().toISOString(),
        });
      });
      callback(items);
    },
    () => {}
  );
}

export async function deleteCorrectionRequestFromFirestore(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    await deleteDoc(doc(db, CORRECTIONS_COLLECTION, id));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'অনুরোধ মুছতে সমস্যা হয়েছে।',
    };
  }
}

/**
 * Universal Site Settings (siteSettings/main)
 */
export function subscribeToSiteSettings(
  callback: (settings: SiteSettings) => void
): () => void {
  const docRef = doc(db, SITE_SETTINGS_COLLECTION, 'main');
  return onSnapshot(
    docRef,
    (snap) => {
      if (snap.exists()) {
        const merged = mergeSiteSettings(snap.data() as Partial<SiteSettings>);
        saveCachedSiteSettings(merged);
        callback(merged);
      }
    },
    () => {}
  );
}

export async function saveSiteSettingsToFirestore(
  settings: SiteSettings
): Promise<{ ok: boolean; error?: string }> {
  try {
    const cleanSettings: SiteSettings = {
      ...settings,
      updatedAt: new Date().toISOString(),
    };
    saveCachedSiteSettings(cleanSettings);
    await setDoc(doc(db, SITE_SETTINGS_COLLECTION, 'main'), cleanSettings, { merge: true });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'সেটিংস ফায়ারস্টোরে সংরক্ষণে সমস্যা হয়েছে।',
    };
  }
}

/**
 * Subscribe to cumulative Mahfil contribution count
 */
export function subscribeToContributionStats(
  callback: (stats: SiteContributionStats) => void
): () => void {
  const docRef = doc(db, STATS_COLLECTION, 'summary');
  return onSnapshot(
    docRef,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        callback({
          totalSubmissions: Number(data?.totalSubmissions) || 0,
        });
      } else {
        callback({ totalSubmissions: 0 });
      }
    },
    () => {}
  );
}

export async function syncMinimumContributionCount(activeCount: number): Promise<void> {
  if (activeCount <= 0) return;
  try {
    const docRef = doc(db, STATS_COLLECTION, 'summary');
    const snap = await getDoc(docRef);
    const currentTotal = snap.exists() ? Number(snap.data()?.totalSubmissions) || 0 : 0;
    if (currentTotal < activeCount) {
      await setDoc(
        docRef,
        {
          totalSubmissions: activeCount,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch {
    // Ignore errors when offline or restricted
  }
}

/**
 * Popular District & Search Analytics
 */
export async function trackSearchAnalytics(params: {
  district?: string;
  queryText?: string;
}): Promise<void> {
  const cleanDistrict = (params.district || '').trim();
  const cleanQuery = (params.queryText || '').trim();
  if (!cleanDistrict && !cleanQuery) return;

  try {
    const docRef = doc(db, STATS_COLLECTION, 'searchAnalytics');
    const snap = await getDoc(docRef);
    const data = snap.exists() ? snap.data() : {};
    const districtCounts: Record<string, number> = { ...(data?.districtCounts || {}) };
    const searchQueries: Record<string, number> = { ...(data?.searchQueries || {}) };

    if (cleanDistrict) {
      districtCounts[cleanDistrict] = (Number(districtCounts[cleanDistrict]) || 0) + 1;
    }
    if (cleanQuery && cleanQuery.length >= 2) {
      const key = cleanQuery.slice(0, 40);
      searchQueries[key] = (Number(searchQueries[key]) || 0) + 1;
    }

    await setDoc(
      docRef,
      {
        districtCounts,
        searchQueries,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Ignore analytics write errors
  }
}

export function subscribeToSearchAnalytics(
  callback: (stats: SearchAnalyticsStats) => void
): () => void {
  const docRef = doc(db, STATS_COLLECTION, 'searchAnalytics');
  return onSnapshot(
    docRef,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        callback({
          districtCounts: (data?.districtCounts as Record<string, number>) || {},
          searchQueries: (data?.searchQueries as Record<string, number>) || {},
        });
      } else {
        callback({ districtCounts: {}, searchQueries: {} });
      }
    },
    () => {}
  );
}

/**
 * Track unique monthly visitors and total monthly visits in Firestore.
 */
export async function trackMonthlyVisit(): Promise<void> {
  const monthKey = getCurrentMonthKey();
  const uniqueKey = `mk_unique_visit_${monthKey}`;
  const sessionKey = `mk_session_visit_${monthKey}`;

  let isNewUnique = false;
  let isNewSession = false;

  try {
    if (!localStorage.getItem(uniqueKey)) {
      isNewUnique = true;
    }
  } catch {
    isNewUnique = false;
  }

  try {
    if (!sessionStorage.getItem(sessionKey)) {
      isNewSession = true;
    }
  } catch {
    isNewSession = false;
  }

  if (!isNewUnique && !isNewSession) return;

  try {
    const docRef = doc(db, MONTHLY_VISITS_COLLECTION, monthKey);
    const updatePayload: Record<string, unknown> = {
      monthKey,
      updatedAt: serverTimestamp(),
    };
    if (isNewUnique) {
      updatePayload.uniqueVisitors = increment(1);
    }
    if (isNewSession) {
      updatePayload.totalVisits = increment(1);
    }

    await setDoc(docRef, updatePayload, { merge: true });

    if (isNewUnique) {
      try {
        localStorage.setItem(uniqueKey, '1');
      } catch {
        // Ignore
      }
    }
    if (isNewSession) {
      try {
        sessionStorage.setItem(sessionKey, '1');
      } catch {
        // Ignore
      }
    }
  } catch {
    // Ignore analytics errors
  }
}

/**
 * Subscribe to monthly visitor stats (Admin Panel only)
 */
export function subscribeToMonthlyVisits(
  monthKey: string,
  callback: (stats: MonthlyVisitStats) => void
): () => void {
  const docRef = doc(db, MONTHLY_VISITS_COLLECTION, monthKey);
  return onSnapshot(
    docRef,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        callback({
          monthKey,
          uniqueVisitors: Number(data?.uniqueVisitors) || 0,
          totalVisits: Number(data?.totalVisits) || 0,
        });
      } else {
        callback({
          monthKey,
          uniqueVisitors: 0,
          totalVisits: 0,
        });
      }
    },
    () => {}
  );
}

/**
 * Subscribe to all monthly visitor stats sorted newest-first (Admin Panel only)
 */
export function subscribeToAllMonthlyVisits(
  callback: (months: MonthlyVisitStats[]) => void
): () => void {
  const colRef = collection(db, MONTHLY_VISITS_COLLECTION);
  return onSnapshot(
    colRef,
    (snapshot) => {
      const items: MonthlyVisitStats[] = [];
      snapshot.forEach((document) => {
        const data = document.data();
        const key = String(data?.monthKey || document.id || '').trim();
        if (!key) return;
        items.push({
          monthKey: key,
          uniqueVisitors: Number(data?.uniqueVisitors) || 0,
          totalVisits: Number(data?.totalVisits) || 0,
        });
      });
      items.sort((a, b) => b.monthKey.localeCompare(a.monthKey));
      callback(items);
    },
    () => {}
  );
}
