import React, { useMemo, useState } from 'react';
import { BookSummary } from '../../lib/api/documents';
import { curriculumBook } from '../../lib/library3d/bookSpec';
import { useBookCover } from '../../hooks/ai/useBookCover';
import { LibraryBook } from './LibraryBook';

interface PremiumBookCardProps {
  book: BookSummary;
  onOpen: (book: BookSummary) => void;
  index: number;
}

/**
 * A single curriculum book. Its front is the first page of the book's own PDF, because a student
 * recognises a textbook by its cover faster than by its title; until that arrives, or if there is none,
 * it wears a cloth cover printed with its real title, class and subject.
 */
export const PremiumBookCard: React.FC<PremiumBookCardProps> = ({ book, onOpen, index }) => {
  // Fetching a cover means downloading a PDF, so only do it for books about to be seen
  const [near, setNear] = useState(false);
  const { coverUrl } = useBookCover(book.notebookId, near);
  const spec = useMemo(() => curriculumBook(book, coverUrl), [book, coverUrl]);
  return (
    <LibraryBook
      index={index}
      spec={spec}
      title={book.bookName || book.title}
      subtitle={[book.className, book.subject].filter(Boolean).join(' · ')}
      facts={[
        `${book.chapterCount} chapter${book.chapterCount === 1 ? '' : 's'}`,
        book.estimatedStudyHours > 0 ? `${book.estimatedStudyHours} h` : null,
      ]}
      onClick={() => onOpen(book)}
      onNear={() => setNear(true)}
    />
  );
};
