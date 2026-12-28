import React, { useMemo } from 'react';
import { BookSummary } from '../../lib/api/documents';
import { curriculumBook } from '../../lib/library3d/bookSpec';
import { LeatherCard } from './LeatherCard';

interface PremiumBookCardProps {
  book: BookSummary;
  onOpen: (book: BookSummary) => void;
  index: number;
}

/** A single curriculum book, bound in its subject's leather with its real title and class. */
export const PremiumBookCard: React.FC<PremiumBookCardProps> = ({ book, onOpen, index }) => {
  const spec = useMemo(() => curriculumBook(book), [book]);
  return (
    <LeatherCard
      index={index}
      spec={spec}
      title={book.bookName || book.title}
      subtitle={[book.className, book.subject].filter(Boolean).join(' · ')}
      facts={[
        `${book.chapterCount} chapter${book.chapterCount === 1 ? '' : 's'}`,
        book.estimatedStudyHours > 0 ? `${book.estimatedStudyHours} h` : null,
      ]}
      onClick={() => onOpen(book)}
    />
  );
};
