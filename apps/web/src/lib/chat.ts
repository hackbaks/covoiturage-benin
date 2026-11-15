import type { Message } from './api-types';

/** Fusionne sans doublon (un message peut arriver par l'envoi ET par la liste) et trie par date. */
export function mergeMessages(current: Message[], incoming: Message[]): Message[] {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/**
 * Le navigateur ne parle jamais directement à l'API (les jetons restent dans des cookies httpOnly, inaccessibles au JavaScript) :
 * pas de connexion temps réel comme sur le mobile, la liste se met à jour par interrogation régulière via le relais.
 */
export const CHAT_POLL_MS = 6_000;
