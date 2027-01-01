import type { Invite } from './invite';
import { isTouch } from './touch';
export type PresetId = 'easy' | 'normal' | 'hard' | 'hell' | 'custom';
/** 1.0 = 베테랑 기준. 'custom'은 예전 버전의 저장을 읽기 위해서만 남겨 둔다 */
export interface Difficulty { id: PresetId; zombies: number; raiders: number; traffic: number; damage: number; }
export const PRESETS: Record<Exclude<PresetId, 'custom'>, { label: string; desc: string } & Omit<Difficulty, 'id'>> = {
  easy:   { label: '견습', desc: '습격이 약하고 금고가 튼튼합니다', zombies: 0.4, raiders: 0.4, traffic: 0.5, damage: 0.5 },
  normal: { label: '베테랑', desc: '1분에 한 번꼴로 습격당합니다', zombies: 1, raiders: 1, traffic: 1, damage: 1 },
  hard:   { label: '특수호송', desc: '쉴 틈 없는 추격과 바리케이드', zombies: 1.6, raiders: 1.6, traffic: 1.3, damage: 1.5 },
  hell:   { label: '지옥행', desc: '세종에 도착한 기사가 없습니다', zombies: 2.5, raiders: 2.4, traffic: 1.6, damage: 2.1 },
};
export const scoreMultiplier = (d: Difficulty) =>
  Math.max(0.2, Math.round((0.1 + 0.3 * d.zombies + 0.3 * d.raiders + 0.1 * d.traffic + 0.2 * d.damage) * 100) / 100);

export type Quality = 'mobile' | 'low' | 'medium' | 'high' | 'ultra';
export type Weather = 'clear' | 'cloudy' | 'rain' | 'fog';
export interface Settings { quality: Quality; volume: number; laneAssist: boolean; mirrors: boolean; startHour: number; weather: Weather; difficulty: Difficulty; driver: string; }
export const QUALITY: Record<Quality, { px: number; view: number; shadow: number; ao: boolean; msaa: number; grass: number; nearTrees: number; trees: number; mirrors: number }> = {
  mobile: { px: 1.2,  view: 900,  shadow: 1024, ao: false, msaa: 0, grass: 0.2, nearTrees: 0, trees: 0.4, mirrors: 1 },
  low:    { px: 0.75, view: 1000, shadow: 1024, ao: false, msaa: 0, grass: 0, nearTrees: 0, trees: 0.45, mirrors: 1 },
  medium: { px: 1,    view: 1400, shadow: 2048, ao: false, msaa: 0, grass: 0.5, nearTrees: 24, trees: 0.75, mirrors: 1 },
  high:   { px: 1.25, view: 1800, shadow: 2048, ao: true,  msaa: 2, grass: 1, nearTrees: 50, trees: 1, mirrors: 2 },
  ultra:  { px: 2,    view: 2400, shadow: 4096, ao: true,  msaa: 4, grass: 1.6, nearTrees: 90, trees: 1.3, mirrors: 2 },
};
const KEY = 'sejong.settings.v1';
export const defaultSettings = (): Settings => ({ quality: isTouch ? 'mobile' : 'high', volume: 0.7, laneAssist: true, mirrors: true, startHour: 15.5, weather: 'clear', driver: '기사님',
  difficulty: { id: 'normal', zombies: 1, raiders: 1, traffic: 1, damage: 1 } });
export function loadSettings(): Settings { try { const s: Settings = { ...defaultSettings(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }, id = s.difficulty.id === 'custom' || !PRESETS[s.difficulty.id] ? 'normal' : s.difficulty.id, { zombies, raiders, traffic, damage } = PRESETS[id]; s.difficulty = { id, zombies, raiders, traffic, damage }; return s; } catch { return defaultSettings(); } }
export function saveSettings(s: Settings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 저장소 차단 */ } }

/** 진행 저장: 실거리 주행이라 한 번에 못 끝내는 경우가 많다 */
export interface SaveData { s: number; odo: number; time: number; hp: number; vault: number; hour: number; kills: number; shaken: number; difficulty: Difficulty; weather: Weather; driver: string; ranked: boolean; at: number; rival?: Invite | null; bonus?: number; }
const SAVE = 'sejong.save.v1';
export const loadSave = (): SaveData | null => { try { const d: SaveData | null = JSON.parse(localStorage.getItem(SAVE) || 'null'); if (d && !(d.difficulty.raiders >= 0)) { const id = d.difficulty.id === 'custom' ? 'normal' : d.difficulty.id, { zombies, raiders, traffic, damage } = PRESETS[id]; d.difficulty = { id, zombies, raiders, traffic, damage }; } return d; } catch { return null; } };
export const writeSave = (d: SaveData | null) => { try { d ? localStorage.setItem(SAVE, JSON.stringify(d)) : localStorage.removeItem(SAVE); } catch { /* 저장소 차단 */ } };
