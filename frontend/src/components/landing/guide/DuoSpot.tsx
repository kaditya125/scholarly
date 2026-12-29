import type { SpotId } from '../../../lib/landingGuide/script';
import { cn } from '../../../lib/utils';

/**
 * A free place on the page for the companions: they come to whichever one is in view, and stand on its
 * bottom edge. Being part of the layout is what keeps them off the text and the buttons.
 */
export default function DuoSpot({ id, align = 'center', className }: {
  id: SpotId;
  /** Where in the place they stand before anyone walks. Apart: one at each end. */
  align?: 'left' | 'center' | 'right' | 'apart';
  className?: string;
}) {
  return <div aria-hidden data-duo-spot={id} data-align={align} className={cn('h-[116px] lg:h-[140px] xl:h-[182px]', className)} />;
}
