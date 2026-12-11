// Strela — Killer et jeux de cible à plusieurs (0.34.0) : ce qu'ils ont en commun, JS pur.
// Ces parties sont rangées à part en mémoire (store.ptGames, store.pt) : le code X01 et Cricket ne les voit jamais.
import { computeKiller, isKiller } from './killer.js';
import { computeCible, isCible } from './cible.js';

/** La partie est-elle un Killer ou un jeu de cible à plusieurs ? */
export const isParty = g => isKiller(g) || isCible(g);

/** État d'une de ces parties (selon `config.game`). */
export const partyState = (config, darts) => (config && config.game === 'killer' ? computeKiller(config, darts) : computeCible(config, darts));
