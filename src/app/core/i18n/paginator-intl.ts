import { MatPaginatorIntl } from '@angular/material/paginator';

/** Textes de la pagination Material (« Items per page », « 1 – 10 of 52 ») dans la langue de l'application. Instanciée à la main (voir app.config.ts). */
export class PaginatorIntlApp extends MatPaginatorIntl {
  constructor(anglais: boolean) {
    super();
    if (anglais) return;
    this.itemsPerPageLabel = 'Éléments par page :';
    this.nextPageLabel = 'Page suivante';
    this.previousPageLabel = 'Page précédente';
    this.firstPageLabel = 'Première page';
    this.lastPageLabel = 'Dernière page';
    this.getRangeLabel = (page, taille, total) => {
      if (total === 0 || taille === 0) return `0 sur ${total}`;
      const debut = page * taille;
      const fin = Math.min(debut + taille, total);
      return `${debut + 1} – ${fin} sur ${total}`;
    };
  }
}
