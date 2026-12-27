/* Every line he says (SPEC-MAGE), by key. Keys are `mage.<name>` in NEU.i18n; the English here is the fallback. */
export const LINES: Record<string, string> = {
  first: '* you came down the hole. most people use the stairs. there are no stairs.',
  again: '* you again. mind the wax.',
  after: '* one candle left. it is a good one.',
  buy1: '* yours.', buy2: '* gone.', buy3: '* i was almost fond of it.',
  poor1: '* no.', poor2: '* still no.', poor3: '* i can see your pockets from here.',
  have: '* you have one. one is enough of anything.',
  sold: '* {n}. do not ask what for.',
  nothing: '* you own very little. i respect it.',
  worn: '* you are wearing that.',
  talk1: '* the bell fell on a tuesday. nobody was under it. i checked twice.',
  talk2: '* the candles? they are not mine. they just stay.',
  talk3: '* what is below does not hate you. it hates everyone. do not take it personally.',
  talk4: '* cards? only if you start it.',
  talkDone: '* that was all of it. i am not a deep man.',
  warn: '* one thing. cast at me and we play cards. you will not like the cards.',
  bread: '* stale bread. it was stale when it was fresh.',
  tea: '* ghost tea. still warm. do not ask who.',
  elixir: '* night elixir. it tastes like giving up. it is not.',
  wisp: '* it follows you. it has nowhere else to be.',
  needles: '* hex needles. count them after.',
  bolt: '* a storm, folded small.',
  knuckle: '* iron knuckle. for people who are done talking.',
  scythe: '* everyone picks it up once and makes the face.',
  lance: "* somebody's leg. a long somebody.",
  nova: '* grave nova. stand back. no, further.',
  mend: '* witch mend. it closes things. not doors.',
  /* the table */
  hm: '* hm.',
  look: '* i look where i keep it. bad habit.',
  mine: '* that one was mine.',
  read: '* you are watching my eyes. rude.',
  caught1: '* ...a coincidence.',
  caught2: '* fine. twice is a habit.',
  wrong: '* i would never. today.',
  dimHim: '* it is getting hard to see you.',
  dimYou: '* breathe. slowly. you will blow them out.',
  winHuh: '* huh.',
  winKey: '* this was in the way.',
  lose: '* go up. come back down. i will be here.',
  /* first duel only: one rule as it happens, rounds 1 to 3; and the two answers at the question */
  rule1: "* higher takes it. the loser's candles go out.",
  rule2: '* a card burns once played. it lies there for both of us.',
  rule3: '* one beats nine. a tie leaves the candles standing.',
  goOn: 'go on', playedThat: 'you played that',
  /* the shop's own words: keys, the purse, what a thing does */
  uiBuy: 'buy', uiSell: 'sell', uiTalk: 'talk', uiYours: 'yours', uiHis: 'his', uiCast: 'cast', uiLeave: 'leave', uiTry: 'try it',
  uiPurse: 'you have {n}', uiSells: 'sells for {n}.', uiWorn: 'you wear it.', uiHold: 'you hold {n}.', uiHeld: 'you hold {n}', uiCoins: '{n} coins',
  uiTalkHim: 'talk to him', uiHisThings: 'his things', uiMyThings: 'your things, to sell', uiPlay: 'cast at him: play cards',
};

export function line(key: string, n?: number): string {
  const id = 'mage.' + key, i18n = (globalThis as { NEU?: { i18n?: { t(k: string): string } } }).NEU?.i18n;
  const t = i18n ? i18n.t(id) : id, s = t === id ? LINES[key] ?? id : t;
  return n === undefined ? s : s.replace('{n}', String(n));
}

let turn = 0;
let refused = 0;
/** these keys in turn: never the same one twice in a row */
export function any(keys: string[]): string { return line(keys[turn++ % keys.length]); }
/** no. still no. then the pockets; and round again without repeating himself */
export function poor(): string {
  const k = ['poor1', 'poor2', 'poor3', 'poor2'][refused < 3 ? refused : 2 + ((refused - 1) % 2)];
  refused++;
  return line(k);
}
export function hush(): void { refused = 0; }
