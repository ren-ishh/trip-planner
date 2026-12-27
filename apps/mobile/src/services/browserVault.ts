import type { Ticket } from './journey';

const storeName = 'tickets';
const maxBytes = 15 * 1024 * 1024;
const mime = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png' };

async function database() {
  if (typeof indexedDB === 'undefined') throw Error('Private browser storage is unavailable.');
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('wayfinder-private-vault', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(Error('Close other Wayfinder tabs and try again.'));
  });
}

async function fileOperation<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await database();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const request = run(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error || request.error || Error('Vault operation failed.'));
    });
  } finally {
    db.close();
  }
}
async function compactImage(input: File, ext:'jpg'|'png'):Promise<Blob> {
  const type=mime[ext];
  const original=input.slice(0,input.size,type);
  // Keep small originals, preserving text and QR readability. Large photos
  // are reduced only when the encoded result is smaller. Never change PDFs.
  if(input.size < 2*1024*1024 || typeof createImageBitmap !== 'function')return original;
  let image:ImageBitmap|undefined;
  try{
    image=await createImageBitmap(input);
    const scale=Math.min(1,2400/Math.max(image.width,image.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
    const ctx=canvas.getContext('2d');if(!ctx)return original;
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    const result=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,type,0.92));
    if(result&&result.size>0&&result.size<original.size&&result.type===type)return result;
  }catch{/* use the readable original under the limit */}
  finally{image?.close();}
  return original;
}
export async function importBrowserTicket(input: File, parent: string, label: string): Promise<Ticket> {
  if (!input.size || input.size > maxBytes) throw Error('Choose a PDF, JPG or PNG up to 15 MB.');
  const header = new Uint8Array(await input.slice(0, 8).arrayBuffer());
  const matches = (sig: number[]) => sig.every((byte, i) => header[i] === byte);
  const ext = matches([37, 80, 68, 70, 45]) ? 'pdf'
    : matches([255, 216, 255]) ? 'jpg'
    : matches([137, 80, 78, 71, 13, 10, 26, 10]) ? 'png' : null;
  if (!ext) throw Error('Choose a PDF, JPG or PNG. Other file types are not supported.');
  const ticket: Ticket = { id: crypto.randomUUID(), parent, label, name: (input.name || label).slice(0, 180), ext, is_private: true };
  const blob=ext==='pdf'?input.slice(0,input.size,mime[ext]):await compactImage(input,ext);
  await fileOperation('readwrite', (store) => store.put(blob, ticket.id));
  return ticket;
}
export const deleteBrowserTicket = (ticket: Ticket) =>
  fileOperation('readwrite', (store) => store.delete(ticket.id));
export async function getBrowserTicket(ticket: Ticket): Promise<Blob | undefined> {
  const found: unknown = await fileOperation('readonly', (store) => store.get(ticket.id));
  return found instanceof Blob && found.type === mime[ticket.ext] ? found : undefined;
}

// Delete all private blobs belonging to a confirmed trip removal in one IDB transaction.
export async function deleteBrowserTickets(tickets: Ticket[]): Promise<void> {
  if (!tickets.length) return;
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      for (const ticket of tickets) store.delete(ticket.id);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? Error('Couldn’t delete private files.'));
    });
  } finally {
    db.close();
  }
}
