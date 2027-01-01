import { PRESETS, type PresetId, type Weather } from './config';
/** 친구에게 보내는 도전장. 서버 없이 링크의 #해시에 전부 담긴다. 서명이 없으므로 값은 재미용으로만 쓴다 */
export interface Invite { name: string; preset: Exclude<PresetId, 'custom'>; weather: Weather; hour: number; result: null | { win: boolean; /** 아직 달리는 중에 보낸 기록 */ live?: boolean; score: number; km: number; time: number } }
const P = Object.keys(PRESETS) as Invite['preset'][], W: Weather[] = ['clear', 'cloudy', 'rain', 'fog'], hex = (s: string) => Array.from(new TextEncoder().encode(s), b => b.toString(16).padStart(2, '0')).join('');
/** 메신저는 주소별로 미리보기를 저장해 둔다. 미리보기 이미지나 문구를 바꾸면 이 번호를 올려 새로 읽게 한다 */
const PREVIEW = 2;
/** 배포 주소. 빌드할 때 VITE_SHARE_URL로 지정하지 않으면 지금 열린 주소를 쓴다 */
export const baseUrl = () => (import.meta.env.VITE_SHARE_URL as string | undefined) || `${location.origin}${location.pathname}?v=${PREVIEW}`;
export const localOnly = () => /^(https?:\/\/)?(localhost|127\.|\[::1\]|192\.168\.|10\.)|^file:/.test(baseUrl());
export function encodeInvite(i: Invite) {
  const r = i.result, n = (v: number) => Math.max(0, Math.round(v)).toString(36);
  return ['duel1', hex(i.name.slice(0, 12)) || '0', P.indexOf(i.preset), W.indexOf(i.weather), n(i.hour * 10), ...(r ? [r.win ? 1 : r.live ? 2 : 0, n(r.score), n(r.km * 10), n(r.time)] : [])].join('-');
}
export const inviteUrl = (i: Invite) => `${baseUrl()}#${encodeInvite(i)}`;
/** 외부에서 온 값이므로 형식과 범위를 모두 확인하고, 이상하면 무시한다 */
export function decodeInvite(hash: string): Invite | null {
  const m = /^#?duel1-([0-9a-f]{1,96})-([0-3])-([0-3])-([0-9a-z]{1,2})(?:-([012])-([0-9a-z]{1,6})-([0-9a-z]{1,4})-([0-9a-z]{1,6}))?$/.exec(hash); if (!m) return null;
  let name = ''; try { name = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(m[1].match(/../g) ?? [], h => parseInt(h, 16))); } catch { /* 깨진 이름 */ }
  name = name.replace(/[\p{C}]/gu, '').trim().slice(0, 12) || '친구'; const hour = parseInt(m[4], 36) / 10, n = (s: string) => parseInt(s, 36); if (hour >= 24) return null;
  const result = m[5] === undefined ? null : { win: m[5] === '1', live: m[5] === '2', score: n(m[6]), km: n(m[7]) / 10, time: n(m[8]) }; if (result && (result.score > 2e7 || result.km > 140 || result.time > 36e4)) return null;
  return { name, preset: P[+m[2]], weather: W[+m[3]], hour, result };
}
/** 도착 > 실패, 같으면 점수 */
export function versus(me: NonNullable<Invite['result']>, you: NonNullable<Invite['result']>) { return me.win !== you.win ? (me.win ? 1 : -1) : Math.sign(me.score - you.score); }
export async function copyText(t: string) { try { await navigator.clipboard.writeText(t); return true; } catch { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* 복사 차단 */ } a.remove(); return ok; } }
