import { Component, Input, OnChanges, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import {
  CibleReglement, ReglementApiService, ReglementInfo, VisibiliteDocument
} from '../../../core/services/reglement-api.service';

interface Visibilite { cle: VisibiliteDocument; texte: string; aide: string; }

/**
 * Règlement (PDF) d'un 2-0 ou d'une compétition. Pour tout le monde : un bouton « Voir le règlement » quand on a le droit
 * de le lire. Pour ceux qui gèrent : dépôt, remplacement, choix de la visibilité et retrait.
 */
@Component({
  selector: 'app-reglement-doc',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  templateUrl: './reglement-doc.component.html',
  styleUrls: ['./reglement-doc.component.scss']
})
export class ReglementDocComponent implements OnChanges {

  @Input({ required: true }) cible!: CibleReglement;
  @Input({ required: true }) cibleId!: number;
  /** Texte du bouton de lecture et libellé des visibilités : un 2-0 parle de « membres », une compétition d'« inscrits ». */
  @Input() libelle = 'Règlement';
  /** Ne rien afficher quand il n'y a pas de règlement lisible et qu'on ne peut pas le gérer (pages publiques). */
  @Input() masquerSiVide = true;

  private api = inject(ReglementApiService);

  info = signal<ReglementInfo | null>(null);
  visibilite: VisibiliteDocument = 'MEMBRES';
  occupe = signal(false);
  message = signal<string | null>(null);
  erreur = signal<string | null>(null);

  /**
   * Listes FIXES (une par type de cible) : un getter qui recréait la liste à chaque cycle d'affichage faisait reconstruire les
   * boutons radio à chaque fois, et la page des responsables se figeait dans une boucle d'affichage.
   */
  private static readonly VISIBILITES_GROUPE: Visibilite[] = [
    { cle: 'PUBLIC', texte: 'Tout le monde', aide: 'Lisible même sans compte (page publique).' },
    { cle: 'MEMBRES', texte: 'Les membres du 2-0', aide: 'Seulement les membres de ce 2-0.' },
    { cle: 'RESPONSABLES', texte: 'Les responsables', aide: 'Seulement ceux qui gèrent.' }
  ];
  private static readonly VISIBILITES_COMPETITION: Visibilite[] = [
    { cle: 'PUBLIC', texte: 'Tout le monde', aide: 'Lisible même sans compte (page publique).' },
    { cle: 'MEMBRES', texte: 'Les inscrits', aide: 'Équipe d\'organisation et membres des 2-0 inscrits.' },
    { cle: 'RESPONSABLES', texte: 'Les responsables', aide: 'Seulement ceux qui gèrent.' }
  ];

  get visibilites(): Visibilite[] {
    return this.cible === 'competition' ? ReglementDocComponent.VISIBILITES_COMPETITION : ReglementDocComponent.VISIBILITES_GROUPE;
  }

  trackCle(_: number, v: Visibilite): VisibiliteDocument { return v.cle; }

  ngOnChanges(): void { this.charger(); }

  private charger(): void {
    if (!this.cibleId) return;
    this.api.info(this.cible, this.cibleId).subscribe({
      next: i => { this.info.set(i); if (i.visibilite) this.visibilite = i.visibilite; },
      error: () => this.info.set(null)
    });
  }

  get visible(): boolean {
    const i = this.info();
    if (!i) return false;
    return i.peutGerer || i.peutLire || !this.masquerSiVide;
  }

  get libelleVisibilite(): string {
    return this.visibilites.find(v => v.cle === this.info()?.visibilite)?.texte ?? '';
  }

  taille(octets?: number | null): string {
    if (!octets) return '';
    return octets > 1048576 ? (octets / 1048576).toFixed(1) + ' Mo' : Math.max(1, Math.round(octets / 1024)) + ' Ko';
  }

  voir(): void {
    this.occupe.set(true);
    this.erreur.set(null);
    this.api.fichier(this.cible, this.cibleId).subscribe({
      next: blob => {
        this.occupe.set(false);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener';
        a.download = this.info()?.nomFichier ?? 'reglement.pdf';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      },
      error: e => { this.occupe.set(false); this.erreur.set(this.msg(e, 'Impossible d\'ouvrir le règlement.')); }
    });
  }

  choisirFichier(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { this.erreur.set('Choisis un fichier PDF.'); return; }
    if (f.size > 10 * 1024 * 1024) { this.erreur.set('Fichier trop lourd (10 Mo au maximum).'); return; }
    this.occupe.set(true);
    this.erreur.set(null);
    this.api.deposer(this.cible, this.cibleId, f, this.visibilite).subscribe({
      next: i => { this.occupe.set(false); this.info.set(i); this.annoncer('Règlement enregistré.'); },
      error: e => { this.occupe.set(false); this.erreur.set(this.msg(e, 'Dépôt impossible.')); }
    });
  }

  changerVisibilite(v: VisibiliteDocument): void {
    this.visibilite = v;
    if (!this.info()?.present) return;   // pas encore de fichier : le choix sera envoyé avec le dépôt
    this.api.changerVisibilite(this.cible, this.cibleId, v).subscribe({
      next: i => { this.info.set(i); this.annoncer('Visibilité mise à jour.'); },
      error: e => this.erreur.set(this.msg(e, 'Modification impossible.'))
    });
  }

  retirer(): void {
    if (!confirm('Retirer ce règlement ?')) return;
    this.api.retirer(this.cible, this.cibleId).subscribe({
      next: () => { this.charger(); this.annoncer('Règlement retiré.'); },
      error: e => this.erreur.set(this.msg(e, 'Retrait impossible.'))
    });
  }

  private annoncer(texte: string): void {
    this.message.set(texte);
    setTimeout(() => this.message.set(null), 3500);
  }

  private msg(e: any, defaut: string): string { return e?.error?.message ?? defaut; }
}
