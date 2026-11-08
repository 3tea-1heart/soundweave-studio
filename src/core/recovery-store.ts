import type { Project } from './types';
import { stripAssetData } from './audio-asset';

/** Audio bytes and project metadata commit atomically; legacy files stay readable. */
export class RecoveryStore {
  private db: Promise<IDBDatabase> | null = null;
  private written = new Set<string>();
  private queue: Promise<void> = Promise.resolve();
  private open(): Promise<IDBDatabase> {
    if (!this.db) this.db = new Promise((resolve, reject) => {
      const request = indexedDB.open('soundweave-recovery', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('assets');
        request.result.createObjectStore('projects');
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); this.db = null; this.written.clear(); };
        resolve(db);
      };
      request.onerror = () => { this.db = null; reject(request.error); };
      request.onblocked = () => reject(new Error('恢复数据库被其他窗口占用'));
    });
    return this.db;
  }
  save(project: Project): Promise<void> {
    // Capture metadata immediately, without serializing the large base64 payload.
    const metadata = structuredClone({ ...project, audioAssets: stripAssetData(project.audioAssets || []) });
    const data = (project.audioAssets || []).filter(a => a.data).map(a => ({id:a.id, data:a.data!}));
    const task = this.queue.catch(() => {}).then(async () => {
      const db = await this.open();
      const added: string[] = [];
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['assets', 'projects'], 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error || new Error('自动保存事务失败'));
        tx.onerror = () => {}; // onabort reports the final transaction outcome
        for (const a of data) {
          if (this.written.has(a.id)) continue;
          const bytes = Uint8Array.from(atob(a.data), c => c.charCodeAt(0));
          tx.objectStore('assets').put(bytes, a.id);
          added.push(a.id);
        }
        tx.objectStore('projects').put(metadata, 'latest');
      });
      for (const id of added) this.written.add(id);
    });
    this.queue = task;
    return task;
  }
  async load(): Promise<Project | null> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['assets', 'projects'], 'readonly');
      let project: Project | null = null;
      const request = tx.objectStore('projects').get('latest');
      request.onsuccess = () => {
        project = request.result || null;
        for (const asset of project?.audioAssets || []) {
          const get = tx.objectStore('assets').get(asset.id);
          get.onsuccess = () => {
            const bytes = get.result as Uint8Array | undefined;
            if (!bytes) return;
            let text = '';
            for (let i=0;i<bytes.length;i+=8192) text += String.fromCharCode(...bytes.subarray(i,i+8192));
            asset.data = btoa(text);
          };
        }
      };
      tx.oncomplete = () => resolve(project);
      tx.onabort = () => reject(tx.error);
    });
  }
}
export const recoveryStore = new RecoveryStore();
