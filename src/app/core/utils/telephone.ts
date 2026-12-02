/**
 * Numéros de téléphone saisis à l'inscription : seulement des chiffres (9 à 15), sans indicatif de pays imposé. Des personnes à
 * l'étranger créent des comptes : « 0612345678 », « 33612345678 » et « 699112233 » sont tous possibles. On reconnaît le pays quand
 * c'est sûr, on le suppose quand c'est probable (Cameroun pour un numéro local à 9 chiffres), et on signale quand il faut le confirmer.
 */

export interface Pays { code: string; nom: string; drapeau: string; indicatif: string; }

/** Pays proposés (et reconnus par leur indicatif). Le Cameroun est la référence de la plateforme. */
export const PAYS: Pays[] = [
  { code: 'CM', nom: 'Cameroun', drapeau: '🇨🇲', indicatif: '237' },
  { code: 'FR', nom: 'France', drapeau: '🇫🇷', indicatif: '33' },
  { code: 'BE', nom: 'Belgique', drapeau: '🇧🇪', indicatif: '32' },
  { code: 'CH', nom: 'Suisse', drapeau: '🇨🇭', indicatif: '41' },
  { code: 'DE', nom: 'Allemagne', drapeau: '🇩🇪', indicatif: '49' },
  { code: 'IT', nom: 'Italie', drapeau: '🇮🇹', indicatif: '39' },
  { code: 'ES', nom: 'Espagne', drapeau: '🇪🇸', indicatif: '34' },
  { code: 'PT', nom: 'Portugal', drapeau: '🇵🇹', indicatif: '351' },
  { code: 'NL', nom: 'Pays-Bas', drapeau: '🇳🇱', indicatif: '31' },
  { code: 'LU', nom: 'Luxembourg', drapeau: '🇱🇺', indicatif: '352' },
  { code: 'GB', nom: 'Royaume-Uni', drapeau: '🇬🇧', indicatif: '44' },
  { code: 'IE', nom: 'Irlande', drapeau: '🇮🇪', indicatif: '353' },
  { code: 'US', nom: 'États-Unis / Canada', drapeau: '🇺🇸', indicatif: '1' },
  { code: 'GA', nom: 'Gabon', drapeau: '🇬🇦', indicatif: '241' },
  { code: 'CG', nom: 'Congo', drapeau: '🇨🇬', indicatif: '242' },
  { code: 'CD', nom: 'RD Congo', drapeau: '🇨🇩', indicatif: '243' },
  { code: 'GQ', nom: 'Guinée équatoriale', drapeau: '🇬🇶', indicatif: '240' },
  { code: 'TD', nom: 'Tchad', drapeau: '🇹🇩', indicatif: '235' },
  { code: 'CF', nom: 'Centrafrique', drapeau: '🇨🇫', indicatif: '236' },
  { code: 'NG', nom: 'Nigeria', drapeau: '🇳🇬', indicatif: '234' },
  { code: 'CI', nom: "Côte d'Ivoire", drapeau: '🇨🇮', indicatif: '225' },
  { code: 'SN', nom: 'Sénégal', drapeau: '🇸🇳', indicatif: '221' },
  { code: 'ML', nom: 'Mali', drapeau: '🇲🇱', indicatif: '223' },
  { code: 'BF', nom: 'Burkina Faso', drapeau: '🇧🇫', indicatif: '226' },
  { code: 'BJ', nom: 'Bénin', drapeau: '🇧🇯', indicatif: '229' },
  { code: 'TG', nom: 'Togo', drapeau: '🇹🇬', indicatif: '228' },
  { code: 'NE', nom: 'Niger', drapeau: '🇳🇪', indicatif: '227' },
  { code: 'GN', nom: 'Guinée', drapeau: '🇬🇳', indicatif: '224' },
  { code: 'GH', nom: 'Ghana', drapeau: '🇬🇭', indicatif: '233' },
  { code: 'MA', nom: 'Maroc', drapeau: '🇲🇦', indicatif: '212' },
  { code: 'DZ', nom: 'Algérie', drapeau: '🇩🇿', indicatif: '213' },
  { code: 'TN', nom: 'Tunisie', drapeau: '🇹🇳', indicatif: '216' },
  { code: 'EG', nom: 'Égypte', drapeau: '🇪🇬', indicatif: '20' },
  { code: 'ZA', nom: 'Afrique du Sud', drapeau: '🇿🇦', indicatif: '27' },
  { code: 'AO', nom: 'Angola', drapeau: '🇦🇴', indicatif: '244' },
  { code: 'RW', nom: 'Rwanda', drapeau: '🇷🇼', indicatif: '250' },
  { code: 'BI', nom: 'Burundi', drapeau: '🇧🇮', indicatif: '257' },
  { code: 'KE', nom: 'Kenya', drapeau: '🇰🇪', indicatif: '254' },
  { code: 'MG', nom: 'Madagascar', drapeau: '🇲🇬', indicatif: '261' },
  { code: 'TR', nom: 'Turquie', drapeau: '🇹🇷', indicatif: '90' },
  { code: 'AE', nom: 'Émirats arabes unis', drapeau: '🇦🇪', indicatif: '971' },
  { code: 'SA', nom: 'Arabie saoudite', drapeau: '🇸🇦', indicatif: '966' },
  { code: 'QA', nom: 'Qatar', drapeau: '🇶🇦', indicatif: '974' },
  { code: 'CN', nom: 'Chine', drapeau: '🇨🇳', indicatif: '86' },
  { code: 'IN', nom: 'Inde', drapeau: '🇮🇳', indicatif: '91' },
  { code: 'BR', nom: 'Brésil', drapeau: '🇧🇷', indicatif: '55' },
  { code: 'RU', nom: 'Russie', drapeau: '🇷🇺', indicatif: '7' }
];

/** Du plus long au plus court : « 351 » (Portugal) avant « 35… », « 1 » en dernier. */
const PAR_INDICATIF = [...PAYS].sort((a, b) => b.indicatif.length - a.indicatif.length);

export interface InfoTelephone {
  /** Numéro tel que saisi. */
  brut: string;
  /** Numéro complet sans « + » (ex. 33612345678), ou null si le pays n'est pas connu. */
  international: string | null;
  /** Pays reconnu ou supposé ; null si inconnu. */
  pays: Pays | null;
  /** Vrai si le pays n'est que supposé (« 699112233 » : on suppose le Cameroun) ou à confirmer. */
  suppose: boolean;
  /** Vrai si le numéro semble venir de l'étranger (hors Cameroun), ou si on ne peut pas dire. */
  etranger: boolean;
  /** Vrai si on ne peut pas savoir à quel pays il appartient (ex. « 0612345678 » : France, Belgique…) : à confirmer avant d'écrire. */
  aConfirmer: boolean;
  /** Affichage lisible : « +33 612 345 678 », sinon le numéro tel quel. */
  affichage: string;
}

const CAMEROUN = PAYS[0];

function groupes(reste: string): string {
  return reste.replace(/(\d{3})(?=\d)/g, '$1 ').trim();
}

/** Compose l'affichage et le numéro international pour un pays donné. */
function composer(brut: string, pays: Pays, reste: string, suppose: boolean): InfoTelephone {
  return {
    brut, pays, suppose, aConfirmer: false,
    international: pays.indicatif + reste,
    etranger: pays.code !== 'CM',
    affichage: `+${pays.indicatif} ${groupes(reste)}`
  };
}

/**
 * Reconnaît le pays d'un numéro. Sûr quand il commence par « + » ou « 00 » ; probable quand les 11 à 15 chiffres commencent par un
 * indicatif connu ; supposé camerounais pour 9 chiffres commençant par 6 ou 2 ; à confirmer pour un numéro national à 10 chiffres
 * commençant par 0 (France, Belgique, Suisse… s'écrivent pareil).
 */
export function analyserTelephone(saisi: string | null | undefined): InfoTelephone | null {
  const brut = (saisi ?? '').trim();
  let chiffres = brut.replace(/\D/g, '');
  if (!chiffres) return null;

  const explicite = brut.startsWith('+') || chiffres.startsWith('00');
  if (chiffres.startsWith('00')) chiffres = chiffres.substring(2);

  // Indicatif de pays écrit
  if (explicite || chiffres.length >= 11) {
    const pays = PAR_INDICATIF.find(p => chiffres.startsWith(p.indicatif) && chiffres.length - p.indicatif.length >= (explicite ? 6 : 8)
      && chiffres.length - p.indicatif.length <= 12);
    if (pays) return composer(brut, pays, chiffres.substring(pays.indicatif.length), !explicite);
    if (explicite) {
      // indicatif non répertorié : numéro complet quand même
      return { brut, international: chiffres, pays: null, suppose: false, aConfirmer: false, etranger: true, affichage: `+${groupes(chiffres)}` };
    }
  }

  // Numéro national à 10 chiffres commençant par 0 : le pays n'est pas déductible
  if (chiffres.length === 10 && chiffres.startsWith('0')) {
    return { brut, international: null, pays: null, suppose: true, aConfirmer: true, etranger: true, affichage: chiffres.replace(/(\d{2})(?=\d)/g, '$1 ') };
  }

  // Numéro local camerounais : 9 chiffres, mobile en 6, fixe en 2
  if (chiffres.length === 9 && /^[62]/.test(chiffres)) return composer(brut, CAMEROUN, chiffres, true);

  // Autre forme : on ne devine pas
  return { brut, international: null, pays: null, suppose: true, aConfirmer: true, etranger: true, affichage: chiffres };
}

/** Numéro international sans « + » en appliquant un indicatif choisi à la main (retire le 0 national et un éventuel indicatif déjà présent). */
export function internationalAvec(indicatif: string, saisi: string): string {
  let n = saisi.replace(/\D/g, '');
  if (n.startsWith('00')) n = n.substring(2);
  if (n.startsWith(indicatif) && n.length - indicatif.length >= 8) return n;
  return indicatif + n.replace(/^0+/, '');
}
