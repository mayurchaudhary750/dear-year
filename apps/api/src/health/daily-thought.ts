import { z } from 'zod';
import { dayOfYear, isValidLocalDate, type LocalDateString } from '@life-tracker/shared-types';

export interface DailyThought {
  date: string;
  text: string;
  author: string;
  theme: 'Focus' | 'Calm' | 'Consistency' | 'Perspective' | 'Craft';
  source: 'curated' | 'live';
  index: number;
  totalCurated: number;
}

const CURATED_THOUGHTS: ReadonlyArray<{ text: string; author: string; theme: DailyThought['theme'] }> = [
  { text: 'How we spend our days is, of course, how we spend our lives.', author: 'Annie Dillard', theme: 'Perspective' },
  { text: 'We are what we repeatedly do. Excellence, then, is not an act, but a habit.', author: 'Will Durant', theme: 'Consistency' },
  { text: 'Simplicity is about subtracting the obvious and adding the meaningful.', author: 'John Maeda', theme: 'Craft' },
  { text: 'You do not rise to the level of your goals. You fall to the level of your systems.', author: 'James Clear', theme: 'Consistency' },
  { text: 'Begin at once to live, and count each separate day as a separate life.', author: 'Seneca', theme: 'Perspective' },
  { text: 'Nature does not hurry, yet everything is accomplished.', author: 'Lao Tzu', theme: 'Calm' },
  { text: 'Attention is the rarest and purest form of generosity.', author: 'Simone Weil', theme: 'Focus' },
  { text: 'Good design is as little design as possible.', author: 'Dieter Rams', theme: 'Craft' },
  { text: 'Waste no more time arguing about what a good person should be. Be one.', author: 'Marcus Aurelius', theme: 'Consistency' },
  { text: 'Tell me, what is it you plan to do with your one wild and precious life?', author: 'Mary Oliver', theme: 'Perspective' },
  { text: 'Small deeds done are better than great deeds planned.', author: 'Peter Marshall', theme: 'Consistency' },
  { text: 'The ability to simplify means to eliminate the unnecessary so that the necessary may speak.', author: 'Hans Hofmann', theme: 'Craft' },
  { text: 'Silence is not the absence of something, but the presence of everything.', author: 'Gordon Hempton', theme: 'Calm' },
  { text: 'What gets written down gets noticed; what gets noticed gently changes.', author: 'Almanac Note', theme: 'Focus' },
  { text: 'A year from now you may wish you had started today.', author: 'Karen Lamb', theme: 'Consistency' },
  { text: 'Be patient toward all that is unsolved in your heart.', author: 'Rainer Maria Rilke', theme: 'Calm' },
  { text: 'It is not that we have a short time to live, but that we waste a lot of it.', author: 'Seneca', theme: 'Perspective' },
  { text: 'Clarity precedes mastery.', author: 'Robin Sharma', theme: 'Focus' },
  { text: 'Do not despise these small beginnings, for progress compounds quietly.', author: 'Almanac Note', theme: 'Consistency' },
  { text: 'Rest is not idleness, and to lie sometimes on the grass is no waste of time.', author: 'John Lubbock', theme: 'Calm' },
  { text: 'Work like a quiet artisan: show up, measure honestly, refine tomorrow.', author: 'Almanac Note', theme: 'Craft' },
  { text: 'The secret of getting ahead is getting started.', author: 'Mark Twain', theme: 'Consistency' },
  { text: 'Concentrate all your thoughts upon the work at hand.', author: 'Alexander Graham Bell', theme: 'Focus' },
  { text: 'Life is really simple, but we insist on making it complicated.', author: 'Confucius', theme: 'Calm' },
  { text: 'He who has a why to live can bear almost any how.', author: 'Friedrich Nietzsche', theme: 'Perspective' },
  { text: 'Make each day your masterpiece.', author: 'John Wooden', theme: 'Craft' },
  { text: 'Nothing is permanent except change — keep steady habits through the shifts.', author: 'Heraclitus', theme: 'Perspective' },
  { text: 'You cannot pour from an empty cup. Protect your sleep and stillness.', author: 'Almanac Note', theme: 'Calm' },
  { text: 'Discipline is choosing between what you want now and what you want most.', author: 'Abraham Lincoln', theme: 'Focus' },
  { text: 'A quiet life, lived deliberately, rarely leaves regret.', author: 'Almanac Note', theme: 'Calm' },
  { text: 'Do one thing well today rather than five things halfway.', author: 'Almanac Note', theme: 'Focus' },
  { text: 'To pay attention, this is our endless and proper work.', author: 'Mary Oliver', theme: 'Focus' },
  { text: 'Progress is rarely loud. Most real change looks ordinary while it happens.', author: 'Almanac Note', theme: 'Consistency' },
  { text: 'Gratitude turns what we have into enough.', author: 'Aesop', theme: 'Perspective' },
  { text: 'Order your environment and your mind follows more easily.', author: 'Almanac Note', theme: 'Craft' },
  { text: 'Consistency over intensity: an honest ten minutes beats a skipped hour.', author: 'Almanac Note', theme: 'Consistency' },
  { text: 'The best time to plant a tree was twenty years ago. The second best time is now.', author: 'Proverb', theme: 'Perspective' },
  { text: 'Slow down and everything you are chasing will come around and catch you.', author: 'John De Paola', theme: 'Calm' },
  { text: 'Your calendar reveals your priorities better than your promises do.', author: 'Almanac Note', theme: 'Focus' },
  { text: 'Detail makes perfection, and perfection is not a detail.', author: 'Leonardo da Vinci', theme: 'Craft' },
  { text: 'Forgive yesterday, honor today, and leave tomorrow uncluttered.', author: 'Almanac Note', theme: 'Calm' },
  { text: 'Never confuse motion with progress.', author: 'Benjamin Franklin', theme: 'Focus' },
  { text: 'Keep a notebook. Travel with it, eat with it, sleep with it.', author: 'Jack London', theme: 'Craft' },
  { text: 'Every evening is a quiet chance to close a page cleanly.', author: 'Almanac Note', theme: 'Perspective' },
  { text: 'Act as if what you do makes a difference. It does.', author: 'William James', theme: 'Perspective' },
  { text: 'Energy follows attention. Put yours on what lasts.', author: 'Almanac Note', theme: 'Focus' },
  { text: 'Happiness is not something ready made. It comes from your own actions.', author: 'Dalai Lama', theme: 'Perspective' },
  { text: 'Less noise, better questions.', author: 'Almanac Note', theme: 'Calm' },
  { text: 'Stay curious a little longer than feels comfortable.', author: 'Almanac Note', theme: 'Craft' },
  { text: 'We write to taste life twice, in the moment and in retrospect.', author: 'Anaïs Nin', theme: 'Craft' },
  { text: 'Fall seven times, stand up eight.', author: 'Japanese Proverb', theme: 'Consistency' },
  { text: 'Leave a gentle margin in every day for the unexpected.', author: 'Almanac Note', theme: 'Calm' },
  { text: 'What you measure kindly, you sustain longer.', author: 'Almanac Note', theme: 'Consistency' },
  { text: 'Knowing yourself is the beginning of all wisdom.', author: 'Aristotle', theme: 'Perspective' },
  { text: 'Start where you are. Use what you have. Do what you can.', author: 'Arthur Ashe', theme: 'Consistency' },
  { text: 'Quality is never an accident; it is always the result of intelligent effort.', author: 'John Ruskin', theme: 'Craft' },
  { text: 'Do not rush the season you are in.', author: 'Almanac Note', theme: 'Calm' },
  { text: 'One focused morning often outpaces a scattered week.', author: 'Almanac Note', theme: 'Focus' },
  { text: 'Character is kept in quiet rooms when nobody counts the score.', author: 'Almanac Note', theme: 'Perspective' },
  { text: 'Show up gently, keep the chain honest, and let time do the heavy lifting.', author: 'Almanac Note', theme: 'Consistency' },
];

const zenQuoteSchema = z
  .array(
    z.object({
      q: z.string().trim().min(8).max(280),
      a: z.string().trim().min(2).max(80),
    }),
  )
  .min(1);

const liveCache = new Map<string, { text: string; author: string; fetchedAt: number }>();
const LIVE_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

function sanitizePlainText(input: string): string {
  return input.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

export function getCuratedDailyThought(date: string, offset = 0): DailyThought {
  const safeDate = isValidLocalDate(date) ? (date as LocalDateString) : ('2027-01-01' as LocalDateString);
  const baseIdx = dayOfYear(safeDate) - 1;
  const total = CURATED_THOUGHTS.length;
  const idx = (((baseIdx + offset) % total) + total) % total;
  const item = CURATED_THOUGHTS[idx]!;
  return {
    date: safeDate,
    text: item.text,
    author: item.author,
    theme: item.theme,
    source: 'curated',
    index: idx,
    totalCurated: total,
  };
}

export async function resolveDailyThought(
  date: string,
  offset: number,
  options: { enableExternalApi: boolean },
): Promise<DailyThought> {
  const safeDate = isValidLocalDate(date) ? date : '2027-01-01';
  // When user cycles ("Another thought", offset != 0) or external API disabled, serve curated instantaneously.
  if (offset !== 0 || !options.enableExternalApi) {
    return getCuratedDailyThought(safeDate, offset);
  }

  const cached = liveCache.get(safeDate);
  if (cached && Date.now() - cached.fetchedAt < LIVE_CACHE_TTL_MS) {
    return {
      date: safeDate,
      text: cached.text,
      author: cached.author,
      theme: 'Perspective',
      source: 'live',
      index: 0,
      totalCurated: CURATED_THOUGHTS.length,
    };
  }

  try {
    const res = await fetch('https://zenquotes.io/api/today', {
      signal: AbortSignal.timeout(2_000),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const parsed = zenQuoteSchema.safeParse(await res.json());
    if (!parsed.success) throw new Error('Invalid quote schema');
    const first = parsed.data[0]!;
    const text = sanitizePlainText(first.q);
    const author = sanitizePlainText(first.a);
    if (!text || !author || /zenquotes/i.test(text)) {
      throw new Error('Filtered quote');
    }
    if (liveCache.size > 30) liveCache.clear();
    liveCache.set(safeDate, { text, author, fetchedAt: Date.now() });
    return {
      date: safeDate,
      text,
      author,
      theme: 'Perspective',
      source: 'live',
      index: 0,
      totalCurated: CURATED_THOUGHTS.length,
    };
  } catch {
    return getCuratedDailyThought(safeDate, 0);
  }
}
