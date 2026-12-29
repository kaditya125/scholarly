/** A small Firestore in memory: paths, simple queries, transactions and recursive deletes. */
export function memoryFirestore(seed: Record<string, any> = {}) {
  const data = new Map<string, any>(Object.entries(seed).map(([k, v]) => [k, structuredClone(v)]));
  const at = (o: any, path: string) => path.split('.').reduce((v, k) => v?.[k], o);
  const put = (o: any, path: string, value: any) => {
    const keys = path.split('.');
    const last = keys.pop()!;
    keys.reduce((v, k) => (v[k] ??= {}), o)[last] = value;
  };
  const snap = (path: string): any => ({
    id: path.split('/').pop(), ref: doc(path), exists: data.has(path), data: () => (data.has(path) ? structuredClone(data.get(path)) : undefined),
  });
  const doc = (path: string): any => ({
    path,
    id: path.split('/').pop(),
    get: async () => snap(path),
    set: async (v: any, o?: any) => void data.set(path, o?.merge ? { ...data.get(path), ...v } : structuredClone(v)),
    update: async (v: any) => {
      if (!data.has(path)) throw Object.assign(new Error(`No document to update: ${path}`), { code: 5 });
      for (const [k, x] of Object.entries(v)) put(data.get(path), k, structuredClone(x));
    },
    delete: async () => void data.delete(path),
    collection: (name: string) => collection(`${path}/${name}`),
  });
  const query = (path: string, tests: ((d: any) => boolean)[]): any => ({
    where: (field: string, op: string, value: any) => query(path, [...tests, (d) => {
      if (op === '==') return at(d, field) === value;
      if (op === 'array-contains') return Array.isArray(at(d, field)) && at(d, field).includes(value);
      throw new Error(`Not supported here: ${op}`);
    }]),
    get: async () => ({
      docs: [...data.keys()]
        .filter((k) => k.startsWith(`${path}/`) && !k.slice(path.length + 1).includes('/') && tests.every((t) => t(data.get(k))))
        .map(snap),
    }),
  });
  const collection = (path: string): any => ({ ...query(path, []), doc: (id: string) => doc(`${path}/${id}`) });
  const db: any = {
    collection,
    getAll: async (...refs: any[]) => refs.map((r) => snap(r.path)),
    recursiveDelete: async (ref: any) => { for (const k of [...data.keys()]) if (k === ref.path || k.startsWith(`${ref.path}/`)) data.delete(k); },
    runTransaction: async (fn: any) => {
      const writes: (() => Promise<void>)[] = [];
      const out = await fn({
        get: (r: any) => { if (writes.length) throw new Error('Firestore transactions read before they write'); return r.get(); },
        update: (r: any, v: any) => void writes.push(() => r.update(v)),
        delete: (r: any) => void writes.push(() => r.delete()),
      });
      for (const w of writes) await w();
      return out;
    },
  };
  return { db, data };
}
