/**
 * Chapter documentary types (the API returns these with the chapter status)
 * Rich, detailed NCERT chapter content structured as a flowing editorial article.
 * Content reads like a human-written textbook explainer — no AI-generated boilerplate.
 */

export interface ConceptBlock {
  id: string;
  heading: string;
  ncertPageRef: number;
  body: string[];                            // Multiple paragraphs of flowing prose
  highlights?: string[];                    // Key terms to highlight inline (amber)
  boldLines?: string[];                     // Sentences worth bolding
  numberedList?: string[];                  // Numbered sub-sections (like "1. Flat structure")
  bulletList?: string[];                    // Simple bullet points
}

export interface DocumentarySection {
  id: string;
  title: string;
  ncertPageRef: number;
  intro?: string;                           // Short lead paragraph before concepts
  concepts: ConceptBlock[];
}

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  category: string;
}

export interface DocumentaryChapter {
  id: string;
  title: string;
  bookTitle: string;
  subject: string;
  estimatedReadingTime: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  leadParagraph: string;                    // First paragraph under the title
  sections: DocumentarySection[];
  summary: {
    body: string;
    keyPoints: string[];
  };
  flashcards: FlashcardItem[];
  podcast: {
    episodeTitle: string;
    duration: string;
    tracks: { id: string; title: string; duration: string; speaker: string }[];
  };
}
