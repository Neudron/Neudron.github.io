/* What Draedon says. Calm, exact, bored, curious. At most 60 characters; no exclamation marks, no jokes. Lane F4. */
import type { TeamId } from './types.ts';

export interface Record_ { first: TeamId; teams: TeamId[]; dead: TeamId[]; hits: number; graze: number; tries: number; }

const N: Record<TeamId, string> = { thanatos: 'Thanatos', ares: 'Ares', twins: 'The twins' };
const low = (t: TeamId): string => t === 'twins' ? 'the twins' : N[t];
const is = (t: TeamId, one: string, two: string): string => t === 'twins' ? two : one;

/** the candidates for this moment; the fight's dice pick one */
export function lines(act: number, r: Record_): string[] {
  const t = r.teams[0], gone = r.dead[r.dead.length - 1] || r.first;
  switch (act) {
    case 1:
      if (r.tries) return [`Attempt ${r.tries + 1}. Conditions are identical.`, 'Again. They are unchanged. You may not be.', 'Back already. Repetition is informative.'];
      if (r.first === 'thanatos') return ['Thanatos first. You chose the long problem.', 'Thirty segments. Only the open ones matter.', 'The worm, then. I am curious where you will stand.'];
      if (r.first === 'ares') return ['Ares first. Four arms, and one of you.', 'The cannons first. A direct preference.', 'Watch the arms. The body is where they meet.'];
      return ['The twins first. You chose two problems.', 'Artemis aims. Apollo commits. Note which is which.', 'Their lenses tell you early. Most people miss it.'];
    case 2:
      if (r.hits === 0) return ['Not touched once. I will raise the load.'];
      if (r.hits > 5) return [`${r.hits} hits already. These two are less patient.`];
      return [`${low(r.first)[0] === 't' ? 'One machine' : N[r.first]} told me little. Here are two.`, 'Two at once. Divide your attention.'];
    case 3: {
      const l = ['All three. This is the configuration I designed.', 'The complete array. I rarely get to observe it.', 'All three now. Please remain measurable.'];
      if (r.tries) return ['You have seen this part before. So have they.', ...l.slice(1)];
      if (r.hits >= 9) return [`${r.hits} hits. Your armour is doing your thinking.`, ...l.slice(1)];
      if (r.graze >= 40) return ['You pass very close to things. On purpose, I think.', ...l.slice(1)];
      return l;
    }
    case 4:
      if (t === r.first) return ['The one you chose first. Finish it.', `${N[t]} again. It has your measurements.`];
      return [`${N[t]} ${is(t, 'is', 'are')} damaged. I will not recall ${is(t, 'it', 'them')}.`, `${N[t]}, alone. I will record how it ends.`];
    case 5: {
      const l = [`${N[gone]} ${is(gone, 'is', 'are')} gone. Years of work. Noted.`, `No recovery signal from ${low(gone)}. Continue.`, `I built ${low(gone)} to outlast me. Revise that.`];
      if (r.hits === 0) return [`${N[gone]} destroyed, and not a mark on you. Odd.`, ...l.slice(1)];
      if (gone === r.first) return ['Your first choice is now your first kill.', ...l.slice(0, 2)];
      return l;
    }
    case 6:
      if (r.hits > 12) return ['You are slower than you were. So is it.'];
      return ['It saw what you did to the other one.', `${N[t]}. Do not let ${is(t, 'it', 'them')} study you.`];
    default: {
      const l = [`Only ${low(t)} ${is(t, 'remains', 'remain')}. I have removed the limits.`, `${N[t]} will burn ${is(t, 'itself', 'themselves')} out to reach you.`, 'The last one. It no longer protects itself.'];
      if (r.tries > 1) return [`${r.tries + 1} attempts. Your persistence is the finding.`, ...l.slice(0, 2)];
      if (r.hits === 0) return ['You have not been touched. I am checking my figures.', ...l.slice(0, 2)];
      if (r.hits > 15) return [`${r.hits} hits, still standing. I did not predict that.`, ...l.slice(0, 2)];
      return l;
    }
  }
}

export function lastLine(r: Record_): string {
  if (r.hits === 0) return 'Untouched. I will need a closer look.';
  if (r.tries > 2) return `It took you ${r.tries + 1} attempts. It took me years.`;
  return r.hits > 20 ? `${r.hits} hits, and it was enough. I will see for myself.` : 'All of them. Then I will observe in person.';
}
