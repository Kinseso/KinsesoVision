export type Segment = { capture: number; motion: number; data: Blob; localId?: string };
export async function spool(owner: string, device: string) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(
      "kinseso-pending-" + owner + "-" + device,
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
