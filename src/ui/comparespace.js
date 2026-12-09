// Strela — espace de Stats › Comparer : 'p' (Parties) ou 'e' (Entraînement). Module sans dépendance circulaire
// (store seulement), partagé par screens/compare.js et statsui.js.
// Les deux modes allumés : le dernier choix (réglage `compare.space`), sinon Parties. Un seul mode allumé : cet espace, imposé.
import { store, appModes } from './store.js';

/** Les deux espaces sont-ils disponibles (modes Soirée et Entraînement allumés) ? */
export const bothSpaces = () => { const m = appModes(); return !!(m.soiree && m.train); };

/** Espace en vigueur de la comparaison. */
export function compareSpace() {
  const m = appModes();
  if (!(m.soiree && m.train)) return m.train ? 'e' : 'p';
  const raw = store.settings.compare && store.settings.compare.space;
  return raw === 'e' ? 'e' : 'p';
}
