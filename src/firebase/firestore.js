import { db } from './config';
import {
  collection,
  getDocs,
  doc,
  getDoc,
  query,
  orderBy,
  where,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  increment,
  runTransaction,
  onSnapshot
} from 'firebase/firestore';

// ── Highlights ──
export async function getHighlights() {
  const q = query(collection(db, 'highlights'), orderBy('order', 'asc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// ── Banners ──
export async function getBanners() {
  const q = query(
    collection(db, 'banners'),
    orderBy('order', 'asc'),
    orderBy('createdAt', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, _collection: 'banners', ...d.data() }));
}

export async function addBanner(data) {
  const colRef = collection(db, 'banners');
  const docRef = await addDoc(colRef, {
    ...data,
    createdAt: new Date().toISOString(),
  });
  return docRef.id;
}

export async function updateBanner(id, data) {
  const docRef = doc(db, 'banners', id);
  await updateDoc(docRef, {
    ...data,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteBanner(id) {
  const docRef = doc(db, 'banners', id);
  await deleteDoc(docRef);
}

// ── Events ──
export async function getEvents() {
  const q = query(collection(db, 'events'), orderBy('order', 'asc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, _collection: 'events', ...d.data() }));
}

export async function addEvent(data) {
  const colRef = collection(db, 'events');
  const docRef = await addDoc(colRef, {
    ...data,
    createdAt: new Date().toISOString(),
  });
  return docRef.id;
}

export async function updateEvent(id, data) {
  const docRef = doc(db, 'events', id);
  await updateDoc(docRef, {
    ...data,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteEvent(id) {
  const docRef = doc(db, 'events', id);
  await deleteDoc(docRef);
}

export async function getEventBySlug(slug) {
  // First try events collection
  const qEvents = query(collection(db, 'events'), where('slug', '==', slug));
  const snapEvents = await getDocs(qEvents);
  if (!snapEvents.empty) {
    const d = snapEvents.docs[0];
    return { id: d.id, _collection: 'events', ...d.data() };
  }

  // Then try banners collection (since they are treated as upcoming events)
  // We need to check both a stored slug and a title-generated slug
  const qBanners = query(collection(db, 'banners'));
  const snapBanners = await getDocs(qBanners);

  const banner = snapBanners.docs.find(d => {
    const data = d.data();
    const bannerSlug = data.slug || data.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
    return bannerSlug === slug;
  });

  if (banner) {
    return { id: banner.id, _collection: 'banners', slug, ...banner.data() };
  }

  return null;
}

export async function updateEventStats(id, collectionName, visitorCount) {
  const docRef = doc(db, collectionName, id);
  await updateDoc(docRef, {
    "stats.visitors": parseInt(visitorCount),
    updatedAt: new Date().toISOString()
  });
}

export async function updateEventGallery(id, collectionName, gallery) {
  const docRef = doc(db, collectionName, id);
  await updateDoc(docRef, {
    gallery,
    updatedAt: new Date().toISOString()
  });
}

export async function updateEventSpeakers(id, collectionName, speakers) {
  const docRef = doc(db, collectionName, id);
  await updateDoc(docRef, {
    speakers,
    updatedAt: new Date().toISOString()
  });
}

export async function updateEventSchedule(id, collectionName, schedule, scheduleSettings) {
  const docRef = doc(db, collectionName, id);
  await updateDoc(docRef, {
    schedule,
    scheduleSettings,
    updatedAt: new Date().toISOString()
  });
}

// ── Exhibitors ──
export async function getExhibitors() {
  const q = query(collection(db, 'exhibitors'), orderBy('order', 'asc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function getExhibitorsByEvent(eventId) {
  if (!eventId) return [];
  const q = query(
    collection(db, 'exhibitors'),
    where('eventId', '==', eventId),
    orderBy('createdAt', 'asc')
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function addExhibitor(data) {
  const colRef = collection(db, 'exhibitors');
  const docRef = await addDoc(colRef, {
    ...data,
    createdAt: new Date().toISOString(),
  });
  return docRef.id;
}

export async function updateExhibitor(id, data) {
  const docRef = doc(db, 'exhibitors', id);
  await updateDoc(docRef, {
    ...data,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteExhibitor(id) {
  const docRef = doc(db, 'exhibitors', id);
  await deleteDoc(docRef);
}

// ── About Text ──
export async function getAboutText() {
  const ref = doc(db, 'content', 'about');
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return snap.data();
}

// ── Registrants ──
export async function registerParticipant(eventId, type, data) {
  if (!eventId || !type) throw new Error("Missing eventId or registration type");

  const sequenceRef = doc(db, 'counters', 'registrationSequence');
  const currentYear = new Date().getFullYear().toString();
  const collectionName = type === 'individual' ? 'registrants_individual' : 'registrants_school';
  const emailId = data.email.toLowerCase().replace(/\s+/g, '');

  try {
    return await runTransaction(db, async (transaction) => {
      // 1. Get the event code
      let eventCode = 'GCC'; // Default fallback
      const bannerRef = doc(db, 'banners', eventId);
      const bannerSnap = await transaction.get(bannerRef);
      if (bannerSnap.exists()) {
        eventCode = bannerSnap.data().eventCode || 'GCC';
      } else {
        const eventRef = doc(db, 'events', eventId);
        const eventSnap = await transaction.get(eventRef);
        if (eventSnap.exists()) {
          eventCode = eventSnap.data().eventCode || 'GCC';
        }
      }

      // 2. Get the current global sequence number
      const sequenceSnap = await transaction.get(sequenceRef);
      let nextValue = 1;

      if (sequenceSnap.exists()) {
        nextValue = sequenceSnap.data().lastValue + 1;
      }

      // 3. Format the code (e.g., GCCAD-0000012026)
      const registrationCode = `${eventCode}-${String(nextValue).padStart(6, '0')}${currentYear}`;

      // 4. Create the registration document using email as ID
      // Path: events/{year}/{eventCode}/{type}/registrants/{email}
      const newDocRef = doc(db, 'events', currentYear, eventCode, collectionName, 'registrants', emailId);

      transaction.set(newDocRef, {
        ...data,
        registrationCode,
        createdAt: new Date().toISOString(),
      });

      // 5. Update the sequence counter
      transaction.set(sequenceRef, { lastValue: nextValue }, { merge: true });

      return { id: emailId, registrationCode };
    });
  } catch (error) {
    console.error("Error in registerParticipant transaction:", error);
    throw error;
  }
}

export async function addRegistrant(data) {
  const colRef = collection(db, 'registrants');
  const docRef = await addDoc(colRef, {
    ...data,
    createdAt: new Date().toISOString(),
  });
  return docRef.id;
}

// ── Enquiries ──
export async function addEnquiry(data) {
  const colRef = collection(db, 'enquiries');
  const docRef = await addDoc(colRef, {
    ...data,
    createdAt: new Date().toISOString(),
  });
  return docRef.id;
}

// ── Users / Profile ──
export async function updateProfile(uid, data) {
  const userRef = doc(db, 'users', uid);
  await setDoc(userRef, {
    ...data,
    updatedAt: new Date().toISOString(),
  }, { merge: true });
}

export async function getUserProfile(uid) {
  const userRef = doc(db, 'users', uid);
  const snap = await getDoc(userRef);
  if (!snap.exists()) return null;
  return snap.data();
}

// ── Social Features (Likes & Comments) ──

/**
 * Toggles a like for a banner. 
 * If liked, removes it and decrements count.
 * If not liked, adds it and increments count.
 */
export async function toggleLike(bannerId, userId) {
  if (!bannerId || !userId) return;

  const likeId = `${bannerId}_${userId}`;
  const likeRef = doc(db, 'likes', likeId);
  const bannerRef = doc(db, 'banners', bannerId);

  try {
    await runTransaction(db, async (transaction) => {
      const likeSnap = await transaction.get(likeRef);

      if (likeSnap.exists()) {
        // Unlike
        transaction.delete(likeRef);
        transaction.update(bannerRef, {
          likesCount: increment(-1)
        });
      } else {
        // Like
        transaction.set(likeRef, {
          bannerId,
          userId,
          createdAt: new Date().toISOString()
        });
        transaction.update(bannerRef, {
          likesCount: increment(1)
        });
      }
    });
  } catch (error) {
    console.error("Error toggling like:", error);
    throw error;
  }
}

export async function checkIfLiked(bannerId, userId) {
  if (!bannerId || !userId) return false;
  const likeId = `${bannerId}_${userId}`;
  const likeRef = doc(db, 'likes', likeId);
  const snap = await getDoc(likeRef);
  return snap.exists();
}

/**
 * Adds a comment to a banner and increments count.
 */
export async function addComment(bannerId, commentData) {
  if (!bannerId) return;

  const commentsCol = collection(db, 'comments');
  const bannerRef = doc(db, 'banners', bannerId);

  try {
    const docRef = await addDoc(commentsCol, {
      bannerId,
      ...commentData,
      createdAt: new Date().toISOString()
    });

    await updateDoc(bannerRef, {
      commentsCount: increment(1)
    });

    return docRef.id;
  } catch (error) {
    console.error("Error adding comment:", error);
    throw error;
  }
}

/**
 * Returns a real-time listener for comments on a specific banner.
 */
export function subscribeToComments(bannerId, callback) {
  if (!bannerId) return () => { };

  const q = query(
    collection(db, 'comments'),
    where('bannerId', '==', bannerId),
    orderBy('createdAt', 'desc')
  );

  return onSnapshot(q, (snapshot) => {
    const comments = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    callback(comments);
  });
}

/**
 * Deletes a comment and decrements the counter.
 */
export async function deleteComment(commentId, bannerId) {
  if (!commentId || !bannerId) return;

  const commentRef = doc(db, 'comments', commentId);
  const bannerRef = doc(db, 'banners', bannerId);

  try {
    await runTransaction(db, async (transaction) => {
      const commentSnap = await transaction.get(commentRef);
      if (!commentSnap.exists()) return;

      transaction.delete(commentRef);
      transaction.update(bannerRef, {
        commentsCount: increment(-1)
      });
    });
  } catch (error) {
    console.error("Error deleting comment:", error);
    throw error;
  }
}

// ── Floor Plans ──

export function isBoothVacantForSync(booth) {
  if (!booth) return true;
  if (String(booth.exhibitorId || '').trim() || String(booth.logo || '').trim()) return false;
  const lower = String(booth.name || '').trim().toLowerCase();
  return !lower || lower === 'available' || lower === 'tbd';
}

function normalizeBoothAssignmentKey(booth) {
  if (!booth) return '';
  if (isBoothVacantForSync(booth)) return '__VACANT__';
  return [
    String(booth.name || '').trim().toLowerCase(),
    String(booth.exhibitorId || '').trim(),
    String(booth.logo || '').trim(),
    String(booth.sponsorType || '').trim().toLowerCase(),
  ].join('|');
}

function hasSameBoothAssignment(a, b) {
  return normalizeBoothAssignmentKey(a) === normalizeBoothAssignmentKey(b);
}

/**
 * Saves or updates a floor plan for an event (stored in floorplans/{eventId}).
 * - Conflict-safe: if a booth was vacant when the admin opened FloorPlanBuilder
 *   (`options.baselineBooths`) and remained untouched, any live client booking made
 *   on app.midpoint.ae in the meantime is preserved automatically.
 * - Admin authority: if the admin explicitly cleared a booked booth to Available,
 *   changed its exhibitor, or deleted the booth box, its corresponding
 *   `floorplans/{eventId}/boothLocks/{boothId}` doc is automatically cleaned up
 *   so admin edits always take full effect across both apps.
 * - Rename sync: if the admin renamed a booked booth's boothNumber, its booked lock
 *   document's boothNumber is updated in sync.
 */
export async function saveFloorPlan(eventId, floorPlanData, options = {}) {
  if (!eventId) throw new Error("Missing eventId");
  const docRef = doc(db, 'floorplans', eventId);
  const nowIso = new Date().toISOString();

  let mergedBooths = Array.isArray(floorPlanData.booths) ? floorPlanData.booths : [];
  let explicitlyClearedBoothIds = new Set();
  const baselineById = new Map(
    (Array.isArray(options.baselineBooths) ? options.baselineBooths : []).map((b) => [b.id, b])
  );

  // Atomic read-merge-write transaction closes the getDoc -> setDoc overwrite window (Race #6)
  await runTransaction(db, async (tx) => {
    const existingSnap = await tx.get(docRef);
    let nextBooths = Array.isArray(floorPlanData.booths) ? floorPlanData.booths : [];
    const clearedIds = new Set();

    if (existingSnap.exists()) {
      const latestBooths = Array.isArray(existingSnap.data().booths) ? existingSnap.data().booths : [];
      const latestById = new Map(latestBooths.map((b) => [b.id, b]));

      nextBooths = nextBooths.map((adminBooth) => {
        const baseline = baselineById.get(adminBooth.id);
        const latest = latestById.get(adminBooth.id);
        // Untouched-assignment merge: if the admin did NOT change this booth's assignment relative
        // to when they opened the builder (`baseline`), preserve `latest`'s live assignment
        // (covers concurrent new bookings, cancellations back to Available, AND re-bookings!).
        if (baseline && latest && hasSameBoothAssignment(adminBooth, baseline)) {
          return {
            ...adminBooth,
            name: latest.name ?? 'Available',
            shortName: latest.shortName ?? '',
            exhibitorId: latest.exhibitorId ?? null,
            sponsorType: latest.sponsorType ?? '',
            logo: latest.logo ?? null,
          };
        }
        // Track booths the admin explicitly cleared from occupied -> vacant (clock-skew-safe lock cleanup)
        if (
          isBoothVacantForSync(adminBooth) &&
          ((baseline && !isBoothVacantForSync(baseline)) ||
            (!baseline && latest && !isBoothVacantForSync(latest)))
        ) {
          clearedIds.add(adminBooth.id);
        }
        return adminBooth;
      });
    }

    mergedBooths = nextBooths;
    explicitlyClearedBoothIds = clearedIds;
    tx.set(
      docRef,
      {
        ...floorPlanData,
        booths: nextBooths,
        updatedAt: nowIso,
      },
      { merge: true }
    );
  });

  // Sync boothLocks subcollection with admin's saved floor plan
  try {
    const locksSnap = await getDocs(collection(db, 'floorplans', eventId, 'boothLocks'));
    const savedById = new Map(mergedBooths.map((b) => [b.id, b]));
    const lockTasks = [];

    for (const lockDoc of locksSnap.docs) {
      const lockData = lockDoc.data();
      const savedBooth = savedById.get(lockDoc.id);

      // Admin deleted booth box -> remove any lock (including soft_held)
      if (!savedBooth) {
        lockTasks.push(deleteDoc(lockDoc.ref));
        continue;
      }

      // Admin explicitly cleared an occupied booth back to Available -> remove its stale booked/reserved lock
      // (already-vacant booths are NOT in explicitlyClearedBoothIds, so concurrent post-tx bookings are immune to clock skew!)
      if (isBoothVacantForSync(savedBooth)) {
        if (
          explicitlyClearedBoothIds.has(lockDoc.id) &&
          (lockData.status === 'booked' || lockData.status === 'reserved')
        ) {
          lockTasks.push(deleteDoc(lockDoc.ref));
        }
        continue;
      }

      // Admin manually assigned an exhibitor to a booth that had a temporary checkout soft_held lock -> clear stale hold
      if (lockData.status === 'soft_held') {
        lockTasks.push(deleteDoc(lockDoc.ref));
        continue;
      }

      // Admin reassigned the booth box to a different exhibitor -> clear old client's lock
      const prevLockName = (lockData.exhibitorName || '').trim().toLowerCase();
      const nextBoothName = (savedBooth.name || '').trim().toLowerCase();
      if (prevLockName && nextBoothName && prevLockName !== nextBoothName) {
        lockTasks.push(deleteDoc(lockDoc.ref));
        continue;
      }

      // Admin renamed boothNumber on the same booked booth -> keep lock boothNumber in sync
      if (savedBooth.boothNumber && lockData.boothNumber !== savedBooth.boothNumber) {
        lockTasks.push(
          updateDoc(lockDoc.ref, {
            boothNumber: savedBooth.boothNumber,
            exhibitorName: savedBooth.name || lockData.exhibitorName || '',
            updatedAt: nowIso,
          })
        );
      }
    }

    if (lockTasks.length > 0) {
      await Promise.all(lockTasks);
    }
  } catch (err) {
    console.warn('Floorplan boothLocks sync skipped:', err);
  }

  return mergedBooths;
}

/**
 * Gets the floor plan for an event.
 */
export async function getFloorPlan(eventId) {
  if (!eventId) return null;
  const docRef = doc(db, 'floorplans', eventId);
  const snap = await getDoc(docRef);
  if (!snap.exists()) return null;
  return snap.data();
}

/**
 * Atomically assigns (or moves/unassigns) an exhibitor to a booth in floorplans/{eventId}.
 * - Uses a Firestore transaction so concurrent live bookings from app.midpoint.ae are never overwritten.
 * - Rejects assignment if the selected booth was booked by someone else in the meantime.
 * - Cleans up stale boothLocks for cleared booths and soft_held locks on the newly assigned booth.
 */
export async function assignExhibitorToFloorPlanBooth(eventId, targetBoothId, exhibitorData = {}) {
  if (!eventId) return { updated: false };
  const docRef = doc(db, 'floorplans', eventId);
  const nowIso = new Date().toISOString();
  let clearedBoothIds = [];
  let updated = false;

  const targetId = targetBoothId || null;
  const exhibitorId = exhibitorData.id || null;
  const prevNameLower = String(exhibitorData.prevName || exhibitorData.name || '').trim().toLowerCase();

  const belongsToExhibitor = (b) => {
    if (!b) return false;
    if (exhibitorId && b.exhibitorId && b.exhibitorId === exhibitorId) return true;
    if (!b.exhibitorId && prevNameLower && String(b.name || '').trim().toLowerCase() === prevNameLower) return true;
    return false;
  };

  await runTransaction(db, async (tx) => {
    const existingSnap = await tx.get(docRef);
    if (!existingSnap.exists()) return;

    const latestBooths = Array.isArray(existingSnap.data().booths) ? existingSnap.data().booths : [];
    const localCleared = [];

    if (targetId) {
      const targetBooth = latestBooths.find((b) => b.id === targetId);
      if (!targetBooth) {
        throw new Error('Selected booth no longer exists on the floor plan.');
      }
      if (!isBoothVacantForSync(targetBooth) && !belongsToExhibitor(targetBooth)) {
        throw new Error(
          `Booth ${targetBooth.boothNumber || ''} is no longer available (already assigned to ${targetBooth.name || 'another exhibitor'}).`
        );
      }
    }

    let changed = false;
    const nextBooths = latestBooths.map((b) => {
      if (targetId && b.id === targetId) {
        changed = true;
        return {
          ...b,
          name: exhibitorData.name || b.name || 'Available',
          shortName: exhibitorData.shortName || '',
          exhibitorId,
          logo: exhibitorData.logo || null,
          sponsorType: exhibitorData.sponsorType || '',
        };
      }
      if (belongsToExhibitor(b)) {
        changed = true;
        localCleared.push(b.id);
        return {
          ...b,
          name: 'Available',
          shortName: '',
          exhibitorId: null,
          logo: null,
          sponsorType: '',
        };
      }
      return b;
    });

    if (changed) {
      updated = true;
      clearedBoothIds = localCleared;
      tx.set(docRef, { booths: nextBooths, updatedAt: nowIso }, { merge: true });
    }
  });

  if (!updated) return { updated: false };

  // Sync boothLocks subcollection
  try {
    const lockTasks = [];
    for (const clearedId of clearedBoothIds) {
      const lockRef = doc(db, 'floorplans', eventId, 'boothLocks', clearedId);
      const lockSnap = await getDoc(lockRef);
      if (lockSnap.exists()) {
        const status = lockSnap.data()?.status;
        if (status === 'booked' || status === 'reserved') {
          lockTasks.push(deleteDoc(lockRef));
        }
      }
    }

    if (targetId) {
      const targetLockRef = doc(db, 'floorplans', eventId, 'boothLocks', targetId);
      const targetLockSnap = await getDoc(targetLockRef);
      if (targetLockSnap.exists()) {
        const lockData = targetLockSnap.data();
        const prevLockName = String(lockData?.exhibitorName || '').trim().toLowerCase();
        const nextName = String(exhibitorData.name || '').trim().toLowerCase();
        if (lockData?.status === 'soft_held' || (prevLockName && nextName && prevLockName !== nextName)) {
          lockTasks.push(deleteDoc(targetLockRef));
        }
      }
    }

    if (lockTasks.length > 0) {
      await Promise.all(lockTasks);
    }
  } catch (err) {
    console.warn('Booth assignment boothLocks sync skipped:', err);
  }

  return { updated: true };
}

/**
 * Removes any floor plan booth assignment belonging to a deleted exhibitor.
 */
export async function unassignExhibitorFromFloorPlan(eventId, exhibitorId, exhibitorName = '') {
  if (!eventId || (!exhibitorId && !exhibitorName)) return { updated: false };
  return assignExhibitorToFloorPlanBooth(eventId, null, { id: exhibitorId, prevName: exhibitorName });
}

/**
 * Deletes the floor plan for an event.
 */
export async function deleteFloorPlan(eventId) {
  if (!eventId) return;
  const docRef = doc(db, 'floorplans', eventId);
  await deleteDoc(docRef);
}
