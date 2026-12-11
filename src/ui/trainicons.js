// Strela — icônes des tuiles du menu Entraînement (docs/menu-entrainement.md) : une par exercice, jeu ou mode,
// au même trait que les icônes de l'appli (dom.js › ico) : couleur du texte, angles droits, rien en dur.
const C = 'cx="12" cy="12"';
const ICONS = {
  x01: `<circle ${C} r="9"/><circle ${C} r="4.5"/><path d="M12 1V6M12 18V23M1 12H6M18 12H23"/>`,
  cricket: `<path d="M3 17L8 7M11 7L16 17M16 7L11 17"/><circle cx="19.5" cy="12" r="2.5"/>`,
  libre: `<circle ${C} r="9"/><path d="M12 7V17M7 12H17"/><circle cx="16" cy="8" r="1.6" fill="currentColor" stroke="none"/>`,
  groupement: `<circle ${C} r="9"/><circle cx="11" cy="10" r="1.6" fill="currentColor" stroke="none"/><circle cx="14" cy="11.5" r="1.6" fill="currentColor" stroke="none"/><circle cx="11.5" cy="13.8" r="1.6" fill="currentColor" stroke="none"/>`,
  horloge: `<circle ${C} r="9"/><path d="M12 6.5V12L16 14.5"/>`,
  hautbas: `<path d="M12 2V22M7 7L12 2L17 7M7 17L12 22L17 17"/>`,
  gauchedroite: `<path d="M2 12H22M7 7L2 12L7 17M17 7L22 12L17 17"/>`,
  scorelibre: `<path d="M18 4H6L13 12L6 20H18"/>`,
  bull: `<circle ${C} r="9"/><circle ${C} r="5"/><circle ${C} r="2" fill="currentColor"/>`,
  vingt: `<path d="M5 20V5M12 20V9M19 20V13"/>`,
  triple20: `<path d="M4 8Q12 3 20 8M5.5 12Q12 8 18.5 12M7 16Q12 13 17 16"/>`,
  triples: `<path d="M3 9Q8 5 11 9M3 13Q8 9 11 13M3 17Q8 13 11 17M13 9Q16 5 21 9M13 13Q16 9 21 13M13 17Q16 13 21 17"/>`,
  doubles: `<circle ${C} r="9.5"/><circle ${C} r="7.5"/>`,
  horlogedoubles: `<circle ${C} r="9.5"/><circle ${C} r="7.5"/><path d="M12 4.5V12"/>`,
  bull25: `<circle ${C} r="6"/><circle ${C} r="2.5"/><path d="M2 12H5M19 12H22"/>`,
  serpent: `<path d="M2 15C5 5 8 5 10 12S15 19 17 12S20 7 22 9"/>`,
  rebours: `<path d="M6 2H18M6 22H18M7 2C7 8 17 9 17 12S7 16 7 22M17 2C17 8 7 9 7 12S17 16 17 22"/>`,
  golf: `<path d="M7 22V2L18 6L7 10"/><path d="M3 22H14"/>`,
  shanghai: `<path d="M4 4H10V10H4ZM14 4H20V10H14ZM9 14H15V20H9Z"/>`,
  moitie: `<circle ${C} r="9"/><path d="M12 3A9 9 0 0 1 12 21Z" fill="currentColor"/>`,
  roulette: `<path d="M3 3H21V21H3Z"/><circle cx="8" cy="8" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="16" cy="16" r="1.4" fill="currentColor" stroke="none"/>`,
  mur60: `<path d="M2 5H22V19H2ZM2 12H22M9 5V12M16 5V12M6 12V19M13 12V19M19 12V19"/>`,
  plushaut: `<path d="M2 20H8V14H14V8H20V2"/><path d="M16 2H20V6"/>`,
  cent: `<circle ${C} r="9"/><path d="M7.5 12.5L10.5 15.5L16.5 9"/>`,
  killer: `<path d="M5 11A7 7 0 0 1 19 11V16H16V20H8V16H5Z"/><circle cx="9" cy="11" r="1.6" fill="currentColor" stroke="none"/><circle cx="15" cy="11" r="1.6" fill="currentColor" stroke="none"/><path d="M11 20V17M13 20V17"/>`,
};

/** Icône d'un exercice (clé d'EXERCISES) ; une cible pour une clé inconnue. */
export function trainIcon(key, cls = 'ico') {
  const body = Object.prototype.hasOwnProperty.call(ICONS, key) ? ICONS[key] : ICONS.bull;
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}
export const TRAIN_ICON_KEYS = Object.freeze(Object.keys(ICONS));
