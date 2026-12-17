export type Segment = { capture: number; motion: number; data: Blob; localId?: string };
const queueName = (owner: string, device: string) => "kinseso-pending-" + owner + "-" + device;

// Count only the requested account/device. Never enumerate databases, load
// footage, or create storage on a device that has not recorded in this browser.
export function pendingCount(owner: string, device: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(queueName(owner, device));
    let missing = false;
    open.onupgradeneeded = (event) => {
      missing = event.oldVersion === 0;
      open.transaction?.abort();
    };
    open.onerror = () => missing ? resolve(0) : reject(open.error);
    open.onblocked = () => reject(new Error("Storage busy"));
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction("segments", "readonly");
        const count = tx.objectStore("segments").count();
        tx.oncomplete = () => resolve(count.result);
        tx.onabort = () => reject(tx.error);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

export async function spool(owner: string, device: string) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(
      queueName(owner, device),
      1,
    );
    request.onupgradeneeded = () =>
      request.result.createObjectStore("segments", { keyPath: "capture" });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  function op<T>(fn: (store: IDBObjectStore) => IDBRequest<T>) {
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction("segments", "readwrite");
      const req = fn(tx.objectStore("segments"));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error);
    });
  }
  return {
    all: () => op<Segment[]>((s) => s.getAll()),
    // A clock reset or a second tab must never replace unconfirmed bytes.
    async add(x: Segment) {
      const saved = { ...x, localId: crypto.randomUUID() };
      await op((s) => s.add(saved));
      return saved;
    },
    remove(x: Segment) {
      // Check and delete within one transaction. Pre-beta-37 clips have no ID.
      return new Promise<boolean>((resolve, reject) => {
        const tx = db.transaction("segments", "readwrite");
        const store = tx.objectStore("segments");
        const lookup = store.get(x.capture);
        let matched = false;
        lookup.onsuccess = () => {
          const row: Segment | undefined = lookup.result;
          if (!row || row.localId === x.localId) {
            matched = true;
            if (row) store.delete(x.capture);
          }
        };
        tx.oncomplete = () => resolve(matched);
        tx.onabort = () => reject(tx.error);
      });
    },
    close: () => db.close(),
  };
}
