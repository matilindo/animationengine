// A separate database preserves the quick-save slot introduced in v0.2.
function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('actionforge-local-library', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('data');
      request.result.createObjectStore('metadata');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function library(operation, record) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['data','metadata'], operation === 'save' ? 'readwrite' : 'readonly');
    let result;
    if (operation === 'save') {
      tx.objectStore('data').put(record.project, record.id);
      tx.objectStore('metadata').put({id:record.id,title:record.title,updated:Date.now()}, record.id);
      result = record.id;
    } else {
      const request = operation === 'list' ? tx.objectStore('metadata').getAll() : tx.objectStore('data').get(record.id);
      request.onsuccess = () => result = request.result;
    }
    tx.oncomplete = () => { db.close(); resolve(result); };
    tx.onabort = tx.onerror = () => { db.close(); reject(tx.error || Error('No se pudo acceder a la biblioteca.')); };
  });
}
