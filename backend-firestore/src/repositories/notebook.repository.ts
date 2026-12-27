import { db } from '../config/firebase';
import { Notebook, DocumentSource, TimelineEvent, LearningAsset } from '../types';
import { FieldValue, Filter } from 'firebase-admin/firestore';

export class NotebookRepository {
  private collection = db.collection('notebooks');

  async createNotebook(notebook: Notebook): Promise<void> {
    await this.collection.doc(notebook.id).set(notebook);
  }

  async getNotebooksByUser(userId: string): Promise<Notebook[]> {
    // Fetch notebooks where the user is an owner, editor, or viewer
    const snapshot = await this.collection
      .where(
        Filter.or(
          Filter.where('owner', '==', userId),
          Filter.where('userId', '==', userId), // legacy compat
          Filter.where('editors', 'array-contains', userId),
          Filter.where('viewers', 'array-contains', userId)
        )
      )
      .orderBy('updatedAt', 'desc')
      .get();
      
    return snapshot.docs.map(doc => doc.data() as Notebook);
  }

  async getNotebook(userId: string, id: string): Promise<Notebook | null> {
    const doc = await this.collection.doc(id).get();
    if (!doc.exists) return null;
    const notebook = doc.data() as Notebook;
    
    if (
      notebook.owner !== userId && 
      notebook.userId !== userId &&
      !notebook.editors?.includes(userId) && 
      !notebook.viewers?.includes(userId)
    ) {
      return null; // or throw an Unauthorized error
    }
    
    return notebook;
  }

  async updateNotebook(userId: string, id: string, updates: Partial<Notebook>): Promise<void> {
    const notebook = await this.getNotebook(userId, id);
    if (!notebook) throw new Error('Notebook not found or unauthorized');
    
    // Only owner or editor can update
    const isOwner = notebook.owner === userId || notebook.userId === userId;
    if (!isOwner && !notebook.editors?.includes(userId)) {
      throw new Error('Unauthorized to edit');
    }

    // Explicit allowlist prevents mass-assignment ownership takeover or stats tampering.
    const allowedKeys: Array<keyof Notebook> = [
      'title',
      'color',
      'isPinned',
      'isFavorite',
      'isArchived',
      'lastOpenedAt',
      'learningGoals',
    ];
    const safeUpdates: Record<string, unknown> = { updatedAt: Date.now() };
    for (const key of allowedKeys) {
      if (Object.prototype.hasOwnProperty.call(updates, key) && (updates as any)[key] !== undefined) {
        safeUpdates[key] = (updates as any)[key];
      }
    }

    await this.collection.doc(id).update(safeUpdates);
  }

  async deleteNotebook(id: string): Promise<void> {
    await this.collection.doc(id).delete();
    // In production, we'd also delete subcollections (sources, assets, timeline) here or via Cloud Functions
  }

  /**
   * All curriculum notebooks — the shared NCERT catalog that seeds `/api/documents/books`.
   *
   * Curriculum notebooks are the ones ingested by `scripts/ingest_curriculum.ts`, which
   * stamps them with a synthetic user id (`ncert-curriculum`) and an id prefixed with
   * `ncert-`. BookLibraryService filters the returned list defensively via
   * `isCurriculumNotebook()` before exposing anything, so this query is deliberately the
   * broad server-side filter and the final "is really curriculum" check stays there —
   * one hard boundary, one place to audit.
   */
  async getCurriculumNotebooks(): Promise<Notebook[]> {
    const snapshot = await this.collection
      .where('userId', '==', 'ncert-curriculum')
      .get();
    return snapshot.docs.map((doc) => doc.data() as Notebook);
  }

  // --- Document Sources ---
  
  async addSource(source: DocumentSource): Promise<void> {
    await this.collection.doc(source.notebookId).collection('sources').doc(source.id).set(source);
    await this.incrementStat(source.notebookId, 'documentCount');
  }

  async getSources(notebookId: string): Promise<DocumentSource[]> {
    const snapshot = await this.collection.doc(notebookId).collection('sources').orderBy('createdAt', 'desc').get();
    return snapshot.docs.map(doc => doc.data() as DocumentSource);
  }

  async updateSource(notebookId: string, sourceId: string, updates: Partial<DocumentSource>): Promise<void> {
    await this.collection.doc(notebookId).collection('sources').doc(sourceId).update(updates);
  }

  // --- Timeline ---

  async addTimelineEvent(event: TimelineEvent): Promise<void> {
    await this.collection.doc(event.notebookId).collection('timeline').doc(event.id).set(event);
  }

  async getTimeline(notebookId: string): Promise<TimelineEvent[]> {
    const snapshot = await this.collection.doc(notebookId).collection('timeline').orderBy('timestamp', 'desc').get();
    return snapshot.docs.map(doc => doc.data() as TimelineEvent);
  }

  // --- Learning Assets ---

  async addLearningAsset(asset: LearningAsset): Promise<void> {
    await this.collection.doc(asset.notebookId).collection('assets').doc(asset.id).set(asset);
    
    // Update appropriate stat based on asset type
    if (asset.type === 'FLASHCARDS') {
      await this.incrementStat(asset.notebookId, 'flashcardsCount');
    } else if (asset.type === 'QUIZ') {
      await this.incrementStat(asset.notebookId, 'quizCount');
    }
  }

  async getLearningAssets(notebookId: string, type?: string): Promise<LearningAsset[]> {
    let query: any = this.collection.doc(notebookId).collection('assets');
    if (type) {
      query = query.where('type', '==', type);
    }
    const snapshot = await query.orderBy('createdAt', 'desc').get();
    return snapshot.docs.map((doc: any) => doc.data() as LearningAsset);
  }

  private async incrementStat(notebookId: string, statKey: string, amount: number = 1) {
    await this.collection.doc(notebookId).update({
      [`stats.${statKey}`]: FieldValue.increment(amount),
      updatedAt: Date.now()
    });
  }

  // --- Admin: platform-wide aggregates ---

  /** Global notebook counts for the admin dashboard (total + active in the last 7 days). */
  async getGlobalStats(): Promise<{ totalNotebooks: number; activeThisWeek: number }> {
    const weekAgo = Date.now() - 7 * 86400000;
    const [totalAgg, activeAgg] = await Promise.all([
      this.collection.count().get(),
      this.collection.where('updatedAt', '>=', weekAgo).count().get(),
    ]);
    return {
      totalNotebooks: totalAgg.data().count,
      activeThisWeek: activeAgg.data().count,
    };
  }

  /** Most recently updated notebooks across all users (admin moderation view). */
  async listRecent(limit: number = 50): Promise<Notebook[]> {
    const snapshot = await this.collection.orderBy('updatedAt', 'desc').limit(limit).get();
    return snapshot.docs.map(doc => doc.data() as Notebook);
  }

  /** Admin: fetch any notebook regardless of ownership. */
  async getByIdAdmin(id: string): Promise<Notebook | null> {
    const doc = await this.collection.doc(id).get();
    return doc.exists ? (doc.data() as Notebook) : null;
  }

  /** Admin: update any notebook regardless of ownership. */
  async updateAdmin(id: string, updates: Partial<Notebook>): Promise<void> {
    await this.collection.doc(id).update({ ...updates, updatedAt: Date.now() });
  }

  /** Admin: delete a notebook and cascade-delete its known subcollections. */
  async deleteWithSubcollections(id: string): Promise<void> {
    const subcollections = ['sources', 'timeline', 'assets', 'kg_nodes', 'kg_edges'];
    for (const sub of subcollections) {
      const snap = await this.collection.doc(id).collection(sub).get();
      if (snap.empty) continue;
      const docs = snap.docs;
      for (let i = 0; i < docs.length; i += 400) {
        const batch = db.batch();
        docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
    await this.collection.doc(id).delete();
  }

  // --- Knowledge Graph ---

  async addKGNodes(notebookId: string, nodes: import('../types').KGNode[]): Promise<void> {
    const batch = db.batch();
    const kgRef = this.collection.doc(notebookId).collection('kg_nodes');
    for (const node of nodes) {
      batch.set(kgRef.doc(node.id), node);
    }
    await batch.commit();
    await this.incrementStat(notebookId, 'knowledgeGraphNodes', nodes.length);
  }

  async getKGNodes(notebookId: string): Promise<import('../types').KGNode[]> {
    const snapshot = await this.collection.doc(notebookId).collection('kg_nodes').get();
    return snapshot.docs.map(doc => doc.data() as import('../types').KGNode);
  }

  async addKGEdges(notebookId: string, edges: import('../types').KGEdge[]): Promise<void> {
    const batch = db.batch();
    const kgRef = this.collection.doc(notebookId).collection('kg_edges');
    for (const edge of edges) {
      batch.set(kgRef.doc(edge.id), edge);
    }
    await batch.commit();
  }

  async getKGEdges(notebookId: string): Promise<import('../types').KGEdge[]> {
    const snapshot = await this.collection.doc(notebookId).collection('kg_edges').get();
    return snapshot.docs.map(doc => doc.data() as import('../types').KGEdge);
  }

  /**
   * Nodes extracted from ONE chapter. `getKGNodes` reads the whole graph (2,162 docs for Class 11
   * Physics alone), which is far too expensive for a per-request lookup; `sourceDocIds` is an
   * array field, so `array-contains` is served by the automatic single-field index.
   */
  async getKGNodesForSource(notebookId: string, sourceId: string, limit = 60): Promise<import('../types').KGNode[]> {
    const snapshot = await this.collection
      .doc(notebookId)
      .collection('kg_nodes')
      .where('sourceDocIds', 'array-contains', sourceId)
      .limit(limit)
      .get();
    return snapshot.docs.map(doc => doc.data() as import('../types').KGNode);
  }

  /**
   * Edges touching any of `nodeIds`, in either direction. Firestore allows at most 10 values per
   * `in` filter, so this batches and caps the fan-out rather than reading every edge.
   */
  async getKGEdgesForNodes(notebookId: string, nodeIds: string[], maxBatches = 2): Promise<import('../types').KGEdge[]> {
    const edgesRef = this.collection.doc(notebookId).collection('kg_edges');
    const batches: string[][] = [];
    for (let i = 0; i < nodeIds.length && batches.length < maxBatches; i += 10) {
      batches.push(nodeIds.slice(i, i + 10));
    }
    const found = new Map<string, import('../types').KGEdge>();
    for (const batch of batches) {
      const [outgoing, incoming] = await Promise.all([
        edgesRef.where('sourceNodeId', 'in', batch).limit(60).get(),
        edgesRef.where('targetNodeId', 'in', batch).limit(60).get(),
      ]);
      for (const doc of [...outgoing.docs, ...incoming.docs]) {
        found.set(doc.id, doc.data() as import('../types').KGEdge);
      }
    }
    return [...found.values()];
  }
}

export const notebookRepository = new NotebookRepository();
