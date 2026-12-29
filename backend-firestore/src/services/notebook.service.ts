import { v4 as uuidv4 } from 'uuid';
import { notebookRepository } from '../repositories/notebook.repository';
import { Notebook, DocumentSource, TimelineEvent, LearningAsset } from '../types';

export class NotebookService {
  async createNotebook(userId: string, title: string, color: string = 'bg-indigo-500'): Promise<Notebook> {
    const notebook: Notebook = {
      id: uuidv4(),
      userId,
      title,
      color,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      lastOpenedAt: Date.now(),
      isPinned: false,
      isFavorite: false,
      isArchived: false,
      stats: {
        documentCount: 0,
        conversationCount: 0,
        storageUsedBytes: 0,
        knowledgeGraphNodes: 0,
        flashcardsCount: 0,
        quizCount: 0,
        masteryPercentage: 0,
        completionPercentage: 0
      },
      learningGoals: [],
      weakTopics: [],
      strongTopics: [],
      auditLogs: [],
      owner: userId,
      editors: [],
      viewers: []
    };

    await notebookRepository.createNotebook(notebook);
    
    // Add timeline event
    await this.addTimelineEvent(notebook.id, 'NOTEBOOK_CREATED', 'Notebook created successfully.');
    
    return notebook;
  }

  async getNotebooksByUser(userId: string): Promise<Notebook[]> {
    return await notebookRepository.getNotebooksByUser(userId);
  }

  async getNotebookById(id: string, userId: string): Promise<Notebook | null> {
    const notebook = await notebookRepository.getNotebook(userId, id);
    if (!notebook) throw new Error('Forbidden or Not Found');
    return notebook;
  }

  /** Whether the user is an owner, editor or viewer. A database failure still throws. */
  async hasAccess(id: string, userId: string): Promise<boolean> {
    return (await notebookRepository.getNotebook(userId, id)) !== null;
  }

  async updateNotebook(id: string, userId: string, updates: Partial<Notebook>): Promise<void> {
    await notebookRepository.updateNotebook(userId, id, updates);
  }

  async deleteNotebook(id: string, userId: string): Promise<void> {
    const notebook = await this.getNotebookById(id, userId); 
    // Only owner can delete
    if (notebook?.owner !== userId && notebook?.userId !== userId) {
      throw new Error('Only the owner can delete the notebook');
    }
    await notebookRepository.deleteNotebook(id);
  }

  // --- Sources ---
  
  async getSources(notebookId: string, userId: string): Promise<DocumentSource[]> {
    await this.getNotebookById(notebookId, userId);
    return await notebookRepository.getSources(notebookId);
  }

  // --- Timeline ---
  async addTimelineEvent(notebookId: string, type: TimelineEvent['type'], description: string, metadata?: any): Promise<void> {
    const event: TimelineEvent = {
      id: uuidv4(),
      notebookId,
      type,
      description,
      timestamp: Date.now(),
      metadata
    };
    await notebookRepository.addTimelineEvent(event);
  }

  async getTimeline(notebookId: string, userId: string): Promise<TimelineEvent[]> {
    await this.getNotebookById(notebookId, userId);
    return await notebookRepository.getTimeline(notebookId);
  }

  // --- Assets ---
  
  async addLearningAsset(assetData: Omit<LearningAsset, 'id' | 'createdAt' | 'updatedAt'>, userId: string): Promise<LearningAsset> {
    await this.getNotebookById(assetData.notebookId, userId);
    const asset: LearningAsset = {
      ...assetData,
      id: uuidv4(),
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    await notebookRepository.addLearningAsset(asset);
    
    await this.addTimelineEvent(
      asset.notebookId, 
      asset.type === 'FLASHCARDS' ? 'FLASHCARDS_GENERATED' : 
      asset.type === 'QUIZ' ? 'QUIZ_ATTEMPTED' : 'NOTEBOOK_UPDATED' as any,
      `Generated new ${asset.type.toLowerCase()}`
    );
    
    return asset;
  }

  async getLearningAssets(notebookId: string, userId: string, type?: string): Promise<LearningAsset[]> {
    await this.getNotebookById(notebookId, userId);
    return await notebookRepository.getLearningAssets(notebookId, type);
  }

  // --- Knowledge Graph ---

  async getKnowledgeGraph(notebookId: string, userId: string): Promise<{ nodes: import('../types').KGNode[], edges: import('../types').KGEdge[] }> {
    await this.getNotebookById(notebookId, userId);
    const nodes = await notebookRepository.getKGNodes(notebookId);
    const edges = await notebookRepository.getKGEdges(notebookId);
    return { nodes, edges };
  }
}

export const notebookService = new NotebookService();
