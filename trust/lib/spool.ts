export type Segment = { capture: number; motion: number; data: Blob };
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
    add: (x: Segment) => op((s) => s.put(x)),
    remove: (capture: number) => op((s) => s.delete(capture)),
    close: () => db.close(),
  };
}
