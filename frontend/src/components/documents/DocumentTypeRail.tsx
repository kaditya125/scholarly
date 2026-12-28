import React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

/**
 * The document-type switch.
 *
 * The page used to show one kind of thing — curriculum subjects — so it needed no navigation.
 * Now it shows several that share a search box and a grid, and those need a way to be told apart
 * that is cheaper than scrolling.
 *
 * One line of tabs on the edge between the header and the shelves they switch: the set is small and
 * fixed, every option is worth showing at once, and counts belong next to the label so an empty category is obvious
 * before it is clicked rather than after.
 */
export interface DocumentType {
  id: string;
  label: string;
  count: number;
}

interface Props {
  types: DocumentType[];
  active: string;
  onChange: (id: string) => void;
}

export function DocumentTypeRail({ types, active, onChange }: Props) {
  return (
    <div
      role="tablist"
      aria-label="Document type"
      className="flex flex-wrap justify-between gap-x-3 border-b border-slate-200 dark:border-white/10 sm:justify-start sm:gap-x-8"
    >
      {types.map(({ id, label, count }) => {
        const isActive = id === active;
        return (
          <button
            key={id}
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(id)}
            className={cn(
              'relative flex shrink-0 cursor-pointer items-baseline gap-1.5 whitespace-nowrap pb-3 pt-2 text-[13px] sm:text-[14px] transition-colors duration-200',
              'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8ba32b]/30 dark:focus-visible:ring-[#c8e558]/30',
              isActive
                ? 'font-semibold text-slate-900 dark:text-white'
                : 'font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
            )}
          >
            <span>{label}</span>
            <span
              className="hidden text-[12px] font-normal tabular-nums text-slate-500 dark:text-slate-400 sm:inline"
            >
              {count.toLocaleString('en-IN')}
            </span>
            {isActive && (
              <motion.span
                layoutId="document-type"
                transition={{ type: 'spring', stiffness: 420, damping: 38 }}
                className="absolute inset-x-0 bottom-0 h-[3px] rounded-t-full bg-[#8ba32b] dark:bg-[#c8e558]"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
