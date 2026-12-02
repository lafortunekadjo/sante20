import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import {
  GroupeNettoyage, NettoyageAdminService, ResultatNettoyage, TypeNettoyage, UtilisateurNettoyage
} from '../../../../core/services/nettoyage-admin.service';

/**
 * Nettoyage des données de test : suppression définitive, en cascade, de groupes (avec leurs membres, matchs, caisse…) ou
 * d'utilisateurs (avec leurs fiches membres et tout ce qui s'y rattache). Toujours un aperçu chiffré d'abord, puis une confirmation écrite.
 */
@Component({
  selector: 'app-nettoyage-donnees',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MatProgressSpinnerModule, MatSnackBarModule],
  template: `
    <div class="nd">
      <header class="nd-tete">
        <h1><mat-icon>cleaning_services</mat-icon> Nettoyage des données</h1>
        <p>Suppression <strong>définitive</strong> en cascade. Sauvegardez la base avant de nettoyer la production.</p>
      </header>

      <div class="nd-onglets" role="tablist">
        <button type="button" role="tab" [class.actif]="type === 'GROUPE'" [attr.aria-selected]="type === 'GROUPE'" (click)="changerType('GROUPE')">
          <mat-icon>groups</mat-icon> Groupes
        </button>
        <button type="button" role="tab" [class.actif]="type === 'USER'" [attr.aria-selected]="type === 'USER'" (click)="changerType('USER')">
          <mat-icon>person</mat-icon> Utilisateurs
        </button>
      </div>

      <div class="nd-recherche">
        <mat-icon>search</mat-icon>
        <input type="search" [(ngModel)]="recherche" (ngModelChange)="rechercher()" [placeholder]="type === 'GROUPE' ? 'Nom ou numéro du groupe' : 'Identifiant, e-mail ou numéro'" />
      </div>

      <label class="nd-option" *ngIf="type === 'GROUPE'">
        <input type="checkbox" [(ngModel)]="supprimerComptes" (ngModelChange)="apercu = null" />
        <span>Supprimer aussi les comptes dont c'est le seul groupe <small>(jamais un administrateur)</small></span>
      </label>

      <div class="nd-etat" *ngIf="chargement"><mat-spinner diameter="30"></mat-spinner></div>
      <p class="nd-erreur" *ngIf="erreur" role="alert">{{ erreur }}</p>

      <div class="nd-actions" *ngIf="!chargement">
        <button type="button" class="nd-lien" (click)="toutSelectionner()">{{ tousSelectionnes() ? 'Tout désélectionner' : 'Tout sélectionner' }}</button>
        <span>{{ selection.size }} sélectionné(s) sur {{ lignes().length }}</span>
      </div>

      <ul class="nd-liste" *ngIf="!chargement">
        <li *ngFor="let l of lignes()" [class.choisi]="selection.has(l.id)" [class.protege]="l.protege">
          <label>
            <input type="checkbox" [checked]="selection.has(l.id)" [disabled]="l.protege" (change)="basculer(l.id)" />
            <span class="nd-nom">{{ l.titre }} <em>#{{ l.id }}</em></span>
            <span class="nd-detail">{{ l.detail }}</span>
          </label>
        </li>
        <li class="nd-vide" *ngIf="!lignes().length">Aucun résultat.</li>
      </ul>

      <section class="nd-bloc" *ngIf="apercu as a">
        <h2><mat-icon>fact_check</mat-icon> Ce qui serait supprimé</h2>
        <p class="nd-total"><strong>{{ total(a.supprimees) }}</strong> ligne(s) dans <strong>{{ cles(a.supprimees).length }}</strong> table(s)<span *ngIf="a.comptesSupprimes.length"> dont <strong>{{ a.comptesSupprimes.length }}</strong> compte(s)</span></p>
        <table class="nd-table">
          <tr *ngFor="let t of cles(a.supprimees)"><td>{{ t }}</td><td>{{ a.supprimees[t] }}</td></tr>
        </table>
        <details *ngIf="cles(a.detachees).length">
          <summary>{{ cles(a.detachees).length }} lien(s) simplement détaché(s) (créé par, validé par…), lignes conservées</summary>
          <table class="nd-table">
            <tr *ngFor="let t of cles(a.detachees)"><td>{{ t }}</td><td>{{ a.detachees[t] }}</td></tr>
          </table>
        </details>
        <p class="nd-avert" *ngFor="let w of a.avertissements"><mat-icon>warning</mat-icon> {{ w }}</p>

        <label class="nd-confirm">
          Pour confirmer, tapez <strong>SUPPRIMER</strong>
          <input type="text" [(ngModel)]="confirmation" autocomplete="off" autocapitalize="characters" />
        </label>
        <button type="button" class="nd-danger" [disabled]="confirmation !== 'SUPPRIMER' || occupe" (click)="supprimer()">
          <mat-icon>delete_forever</mat-icon> Supprimer définitivement
        </button>
      </section>

      <div class="nd-barre" *ngIf="selection.size && !apercu">
        <button type="button" class="nd-primaire" [disabled]="occupe" (click)="calculerApercu()">
          <mat-icon>visibility</mat-icon> Voir ce qui sera supprimé ({{ selection.size }})
        </button>
      </div>
    </div>
  `,
  styles: [`
    .nd { max-width: 760px; margin: 0 auto; padding: 12px 14px 110px; color: var(--text-primary); }
    .nd-tete h1 { display: flex; align-items: center; gap: 8px; font-size: 21px; margin: 0 0 2px; }
    .nd-tete h1 mat-icon { color: var(--primary-color); }
    .nd-tete p { margin: 0 0 12px; color: var(--text-secondary); font-size: 14px; }
    .nd-onglets { display: flex; gap: 8px; margin-bottom: 10px; }
    .nd-onglets button { flex: 1; min-height: 44px; display: flex; align-items: center; justify-content: center; gap: 6px; border-radius: 12px; cursor: pointer; color: inherit;
      border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: var(--background-primary); font-size: 15px; }
    .nd-onglets button.actif { border-color: var(--primary-color); color: var(--primary-color); font-weight: 600; }
    .nd-recherche { display: flex; align-items: center; gap: 8px; padding: 0 12px; min-height: 46px; border-radius: 12px; margin-bottom: 8px;
      border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: var(--background-primary); }
    .nd-recherche input { flex: 1; border: 0; background: transparent; color: inherit; font-size: 16px; outline: none; min-width: 0; }
    .nd-option { display: flex; gap: 8px; align-items: flex-start; font-size: 14px; margin: 6px 2px 10px; }
    .nd-option small { color: var(--text-secondary); }
    .nd-etat { text-align: center; padding: 24px 0; }
    .nd-erreur { color: #dc2626; font-size: 14px; }
    .nd-actions { display: flex; justify-content: space-between; align-items: center; font-size: 13px; color: var(--text-secondary); margin: 4px 2px 6px; }
    .nd-lien { background: none; border: 0; color: var(--primary-color); cursor: pointer; font-size: 14px; min-height: 36px; padding: 0 4px; }
    .nd-liste { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
    .nd-liste li { border-radius: 12px; border: 1px solid var(--border-color, rgba(128,128,128,.3)); background: var(--background-primary); }
    .nd-liste li.choisi { border-color: #dc2626; }
    .nd-liste li.protege { opacity: .55; }
    .nd-liste label { display: grid; grid-template-columns: auto 1fr; column-gap: 10px; padding: 10px 12px; min-height: 48px; align-items: center; cursor: pointer; }
    .nd-liste input[type=checkbox] { width: 20px; height: 20px; grid-row: span 2; }
    .nd-nom { font-size: 15px; font-weight: 600; overflow-wrap: anywhere; }
    .nd-nom em { font-style: normal; font-weight: 400; color: var(--text-secondary); font-size: 12px; }
    .nd-detail { font-size: 12.5px; color: var(--text-secondary); }
    .nd-vide { padding: 14px; text-align: center; color: var(--text-secondary); font-style: italic; }
    .nd-bloc { margin-top: 14px; padding: 12px; border-radius: 16px; border: 1px solid #dc2626; background: var(--background-primary); }
    .nd-bloc h2 { display: flex; align-items: center; gap: 6px; font-size: 16px; margin: 0 0 6px; }
    .nd-total { margin: 0 0 8px; font-size: 14px; }
    .nd-table { width: 100%; border-collapse: collapse; font-size: 13px; margin: 4px 0 8px; }
    .nd-table td { padding: 4px 6px; border-bottom: 1px solid var(--border-color, rgba(128,128,128,.2)); overflow-wrap: anywhere; }
    .nd-table td:last-child { text-align: right; font-variant-numeric: tabular-nums; }
    .nd-avert { display: flex; gap: 6px; align-items: flex-start; font-size: 13px; color: #b45309; }
    .nd-confirm { display: grid; gap: 6px; font-size: 14px; margin: 10px 0; }
    .nd-confirm input { min-height: 46px; border-radius: 10px; padding: 0 12px; font-size: 16px; color: inherit; background: var(--background-primary); border: 1px solid var(--border-color, rgba(128,128,128,.5)); }
    .nd-danger, .nd-primaire { width: 100%; min-height: 48px; border-radius: 12px; border: 0; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 16px; font-weight: 600; cursor: pointer; color: #fff; }
    .nd-danger { background: #dc2626; } .nd-primaire { background: var(--primary-color); }
    .nd-danger:disabled, .nd-primaire:disabled { opacity: .45; cursor: not-allowed; }
    .nd-barre { position: fixed; left: 0; right: 0; bottom: 0; padding: 10px 14px calc(10px + env(safe-area-inset-bottom)); background: var(--background-primary); border-top: 1px solid var(--border-color, rgba(128,128,128,.3)); z-index: 5; }
    .nd-barre .nd-primaire { max-width: 760px; margin: 0 auto; }
  `]
})
export class NettoyageDonneesComponent implements OnInit {
  type: TypeNettoyage = 'GROUPE';
  recherche = '';
  supprimerComptes = false;
  chargement = false;
  occupe = false;
  erreur = '';
  confirmation = '';
  selection = new Set<number>();
  apercu: ResultatNettoyage | null = null;

  private groupes: GroupeNettoyage[] = [];
  private utilisateurs: UtilisateurNettoyage[] = [];
  private minuteur: ReturnType<typeof setTimeout> | undefined;

  constructor(private service: NettoyageAdminService, private snack: MatSnackBar) {}

  ngOnInit(): void { this.charger(); }

  lignes(): { id: number; titre: string; detail: string; protege: boolean }[] {
    if (this.type === 'GROUPE') {
      return this.groupes.map(g => ({
        id: g.id, titre: g.nom || '(sans nom)', protege: false,
        detail: `${g.membres} membre(s)${g.discipline ? ' · ' + g.discipline : ''}`
      }));
    }
    return this.utilisateurs.map(u => ({
      id: u.id, titre: u.username || u.email || '(sans identifiant)', protege: u.admin,
      detail: `${u.email ?? ''}${u.email ? ' · ' : ''}${u.groupes} groupe(s)${u.admin ? ' · administrateur (protégé)' : ''}`
    }));
  }

  changerType(t: TypeNettoyage): void {
    if (this.type === t) return;
    this.type = t; this.recherche = ''; this.reinitialiserSelection(); this.charger();
  }

  rechercher(): void {
    clearTimeout(this.minuteur);
    this.minuteur = setTimeout(() => this.charger(), 300);
  }

  charger(): void {
    this.chargement = true; this.erreur = '';
    const fin = { error: (e: any) => { this.chargement = false; this.erreur = e?.error?.message || 'Chargement impossible.'; } };
    if (this.type === 'GROUPE') {
      this.service.groupes(this.recherche).subscribe({ next: g => { this.groupes = g; this.chargement = false; this.retirerAbsents(); }, ...fin });
    } else {
      this.service.utilisateurs(this.recherche).subscribe({ next: u => { this.utilisateurs = u; this.chargement = false; this.retirerAbsents(); }, ...fin });
    }
  }

  basculer(id: number): void {
    this.selection.has(id) ? this.selection.delete(id) : this.selection.add(id);
    this.apercu = null; this.confirmation = '';
  }

  tousSelectionnes(): boolean {
    const choisissables = this.lignes().filter(l => !l.protege);
    return choisissables.length > 0 && choisissables.every(l => this.selection.has(l.id));
  }

  toutSelectionner(): void {
    const choisissables = this.lignes().filter(l => !l.protege).map(l => l.id);
    if (this.tousSelectionnes()) choisissables.forEach(id => this.selection.delete(id));
    else choisissables.forEach(id => this.selection.add(id));
    this.apercu = null; this.confirmation = '';
  }

  calculerApercu(): void {
    this.occupe = true; this.erreur = ''; this.confirmation = '';
    this.service.apercu(this.type, [...this.selection], this.supprimerComptes).subscribe({
      next: r => { this.apercu = r; this.occupe = false; },
      error: e => { this.occupe = false; this.erreur = e?.error?.message || 'Aperçu impossible.'; }
    });
  }

  supprimer(): void {
    this.occupe = true; this.erreur = '';
    this.service.supprimer(this.type, [...this.selection], this.supprimerComptes, this.confirmation).subscribe({
      next: r => {
        this.occupe = false;
        this.snack.open(`${this.total(r.supprimees)} ligne(s) supprimée(s).`, 'OK', { duration: 5000 });
        this.reinitialiserSelection(); this.charger();
      },
      error: e => { this.occupe = false; this.erreur = e?.error?.message || 'Suppression impossible, rien n\'a été supprimé.'; }
    });
  }

  total(m: Record<string, number>): number { return Object.values(m).reduce((a, b) => a + b, 0); }
  cles(m: Record<string, number>): string[] { return Object.keys(m); }

  private reinitialiserSelection(): void { this.selection.clear(); this.apercu = null; this.confirmation = ''; }

  /** Après une recherche, on oublie les éléments sélectionnés qui ne sont plus affichés (on ne supprime que ce que l'on voit). */
  private retirerAbsents(): void {
    const visibles = new Set(this.lignes().map(l => l.id));
    for (const id of [...this.selection]) if (!visibles.has(id)) this.selection.delete(id);
    this.apercu = null;
  }
}
