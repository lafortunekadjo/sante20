import { Pipe, PipeTransform } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

/**
 * Clé de traduction d'un poste : le libellé enregistré (en français) sans accents ni majuscules, mots séparés par « _ ».
 * « Défenseur Central » donne « defenseur_central ». Les postes restent enregistrés en français ; seul l'affichage change.
 */
export function clePoste(libelle: string): string {
  return libelle.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

/**
 * Affiche un poste (ou une liste de postes, séparés par une virgule) dans la langue de l'utilisateur :
 * {{ joueur.poste | posteLibelle }}  /  {{ joueur.postesSecondaires | posteLibelle }}.
 * Un poste sans traduction (ancienne valeur libre, autre discipline) s'affiche tel qu'il est enregistré.
 * Le pipe se met à jour quand la langue change.
 */
@Pipe({ name: 'posteLibelle', standalone: true, pure: false })
export class PosteLibellePipe implements PipeTransform {
  constructor(private translate: TranslateService) {}

  transform(valeur: string | string[] | null | undefined): string {
    if (valeur === null || valeur === undefined) return '';
    const liste = Array.isArray(valeur) ? valeur : [valeur];
    return liste.filter(Boolean).map(p => this.traduire(p)).join(', ');
  }

  private traduire(poste: string): string {
    const cle = 'postes.' + clePoste(poste);
    const t = this.translate.instant(cle);
    return t === cle ? poste : t;
  }
}

/** Affiche une ligne de jeu (GARDIEN, DEFENSE, MILIEU, ATTAQUE…) dans la langue de l'utilisateur ; à défaut, le libellé reçu du serveur. */
@Pipe({ name: 'ligneLibelle', standalone: true, pure: false })
export class LigneLibellePipe implements PipeTransform {
  constructor(private translate: TranslateService) {}

  transform(libelle: string, code: string | null | undefined): string {
    if (!code) return libelle;
    const cle = 'postes_lignes.' + code.toLowerCase();
    const t = this.translate.instant(cle);
    return t === cle ? libelle : t;
  }
}
