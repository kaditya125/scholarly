import { useHeroScene } from '../../lib/landingGuide/heroScene';
import DuoSpot from './guide/DuoSpot';
import ProductPreview from './ProductPreview';

/**
 * The hero visual: the chat window, and the place beside it where the two companions stand while they
 * work through doubts (guide/LandingGuide). The chat fills in along with what they say.
 *
 * Renders two children for the hero's grid. On wide screens the pair stands in the gap to the left of
 * the chat, feet on its bottom edge; on narrow ones it stands on top of it.
 */
export default function HeroDemo() {
  const { doubt, beat } = useHeroScene();
  return (
    <>
      <DuoSpot
        id="hero"
        align="right"
        className="block w-[240px] justify-self-start -mb-12 mt-[92px]
                   lg:absolute lg:mb-0 lg:mt-0 lg:bottom-0 lg:w-[194px] lg:right-[calc((100%-4rem)*0.5122-1rem)]
                   xl:w-[262px] xl:right-[calc((100%-5rem)*0.5122-1rem)]"
      />
      <div data-duo-hold className="lg:self-end min-w-0">
        <ProductPreview doubt={doubt} beat={beat} />
      </div>
    </>
  );
}
