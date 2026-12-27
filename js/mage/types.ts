export type Look = -1 | 0 | 1;                       // left low, middle, right high
export type Mood = 'still' | 'hurt' | 'caught' | 'amused' | 'dark';
export interface Stage { him: number; you: number; look: Look; mood: Mood; hand: 'rest' | 'tap' | 'push' | 'take' | 'open'; wax: number; hat: number }
export interface Round { stake: number; his: number; yours: number | null; tell: Look; drip: boolean; cheat: boolean }
export type Beat = { k: 'stake' | 'lay' | 'lean' | 'drip' | 'pick' | 'flip' | 'call' | 'snuff' | 'burn' | 'deal' | 'say' | 'win' | 'lose'; at: number; n?: number; who?: 'him' | 'you'; card?: number; line?: string };
export interface Vigil { you: number; him: number; hand: number[]; his: number[]; burnt: { you: number[]; him: number[] }; round: Round; pick(card: number): Beat[]; answer(call: boolean): Beat[]; over: null | 'win' | 'lose' }
