/** Une ligne de jeu (gardien, défense, milieu, attaque) et ses postes. */
export interface CategoriePoste { code: string; libelle: string; postes: string[]; }

/** Un joueur a un poste principal et au plus deux postes secondaires (ceux où il dépanne). */
export const MAX_POSTES_SECONDAIRES = 2;

/** Liste de repli quand le serveur ne répond pas : une seule ligne, dans l'ordre historique du football. */
export const POSTES_FOOTBALL_REPLI: CategoriePoste[] = [{
  code: 'TOUS', libelle: 'Postes',
  postes: ['Gardien de but', 'Défenseur Central', 'Arrière Latéral', 'Milieu Défensif', 'Milieu Offensif', 'Ailier', 'Avant-centre']
}];

/** « Défenseur Central · aussi : Libéro, Piston Droit » : le poste principal puis, s'il y en a, les postes où il dépanne. */
export function libellePostes(poste: string | null | undefined, secondaires: string[] | null | undefined): string {
  const principal = (poste ?? '').trim();
  const autres = (secondaires ?? []).filter(Boolean);
  if (!principal) return autres.join(', ');
  return autres.length ? `${principal} · aussi : ${autres.join(', ')}` : principal;
}

/** Vrai si le joueur peut jouer à l'un de ces postes, en principal ou en secondaire (filtres des listes). */
export function jouePosteParmi(poste: string | null | undefined, secondaires: string[] | null | undefined, choix: string[]): boolean {
  if (!choix.length) return true;
  return (!!poste && choix.includes(poste)) || (secondaires ?? []).some(p => choix.includes(p));
}
