import { Component, EventEmitter, Input, OnChanges, OnInit, Output, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { DonneesReferenceService } from '../../../core/services/donnees-reference.service';
import { CategoriePoste, MAX_POSTES_SECONDAIRES, POSTES_FOOTBALL_REPLI } from '../../../core/utils/postes';
import { PosteLibellePipe } from '../../../core/pipes/poste-libelle.pipe';
import { LigneLibellePipe } from '../../../core/pipes/poste-libelle.pipe';

/**
 * Choix des postes d'un joueur : un poste principal (liste groupée par ligne de jeu) et jusqu'à deux postes secondaires, ceux où il
 * dépanne (touches à cocher). Seul le poste principal compte pour les statistiques et les images ; les secondaires s'affichent et
 * servent aux recherches. Utilisé par le joueur (son profil) comme par le responsable (fiche membre).
 */
@Component({
  selector: 'app-selecteur-postes',
  standalone: true,
  imports: [PosteLibellePipe, LigneLibellePipe, CommonModule, FormsModule, MatIconModule],
  template: `
    <div class="sp">
      <label class="sp-etiquette" [attr.for]="idPrefix + '-principal'">Poste principal</label>
      <select class="sp-champ" [id]="idPrefix + '-principal'" [ngModel]="poste || ''" (ngModelChange)="changerPrincipal($event)" [disabled]="desactive" aria-label="Poste principal">
        <option value="">Non renseigné</option>
        <option *ngIf="posteHorsListe" [value]="poste">{{ poste | posteLibelle }}</option>
        <optgroup *ngFor="let c of categories" [label]="c.libelle | ligneLibelle:c.code">
          <option *ngFor="let p of c.postes" [value]="p">{{ p | posteLibelle }}</option>
        </optgroup>
      </select>

      <div class="sp-secondaires" [class.sp-vide]="!poste">
        <div class="sp-entete">
          <span class="sp-etiquette">Dépanne aussi à</span>
          <span class="sp-compte" [class.max]="secondaires.length >= maxSecondaires">{{ secondaires.length }} / {{ maxSecondaires }}</span>
        </div>
        <p class="sp-aide" *ngIf="!poste">Choisis d'abord le poste principal.</p>
        <div class="sp-choisis" *ngIf="poste && (secondaires.length || !desactive)">
          <button type="button" class="on" *ngFor="let p of secondaires" [disabled]="desactive" (click)="basculer(p)" [attr.aria-label]="'Retirer ' + (p | posteLibelle)">
            {{ p | posteLibelle }}<mat-icon>close</mat-icon>
          </button>
          <button type="button" class="sp-ajout" *ngIf="!desactive" (click)="ouvert = !ouvert" [attr.aria-expanded]="ouvert">
            <mat-icon>{{ ouvert ? 'expand_less' : 'add' }}</mat-icon>{{ ouvert ? 'Fermer' : (secondaires.length ? 'Modifier' : 'Ajouter un poste') }}
          </button>
        </div>
        <ng-container *ngIf="poste && ouvert && !desactive">
          <div class="sp-ligne" *ngFor="let c of categories">
            <span class="sp-ligne-nom" *ngIf="categories.length > 1">{{ c.libelle | ligneLibelle:c.code }}</span>
            <div class="sp-puces">
              <button type="button" *ngFor="let p of c.postes" [class.on]="estSecondaire(p)" [disabled]="desactive || !peutBasculer(p)" (click)="basculer(p)"
                      [attr.aria-pressed]="estSecondaire(p)">
                <mat-icon *ngIf="estSecondaire(p)">check</mat-icon>{{ p | posteLibelle }}
              </button>
            </div>
          </div>
        </ng-container>
      </div>
    </div>
  `,
  styles: [`
    .sp { display: block; width: 100%; }
    .sp-etiquette { display: block; margin: 0 0 6px; font-size: 14px; font-weight: 600; }
    .sp-champ { width: 100%; box-sizing: border-box; min-height: 52px; padding: 0 12px; font-size: 16px; color: inherit; border-radius: 14px; font-family: inherit;
      border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: var(--background-secondary, #f8fafc); }
    .sp-champ:focus { outline: 2px solid var(--primary-color, #2563eb); outline-offset: 1px; }
    .sp-secondaires { margin-top: 14px; }
    .sp-secondaires.sp-vide { opacity: .6; }
    .sp-entete { display: flex; align-items: center; justify-content: space-between; }
    .sp-entete .sp-etiquette { margin-bottom: 4px; }
    .sp-compte { font-size: 12.5px; padding: 2px 9px; border-radius: 999px; background: rgba(128,128,128,.16); }
    .sp-compte.max { background: color-mix(in srgb, var(--primary-color, #2563eb) 18%, transparent); font-weight: 700; }
    .sp-aide { margin: 0; font-size: 13px; color: var(--text-secondary, #64748b); }
    .sp-ligne { margin-top: 8px; }
    .sp-ligne-nom { display: block; margin-bottom: 4px; font-size: 12px; text-transform: uppercase; letter-spacing: .4px; color: var(--text-secondary, #64748b); }
    .sp-puces { display: flex; flex-wrap: wrap; gap: 8px; }
    .sp-puces button { display: inline-flex; align-items: center; gap: 4px; min-height: 40px; padding: 0 14px; border-radius: 999px; font-size: 14px; cursor: pointer; color: inherit;
      border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; }
    .sp-puces button mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .sp-puces button.on { background: var(--primary-color, #2563eb); border-color: transparent; color: #fff; }
    .sp-puces button[disabled]:not(.on) { opacity: .4; cursor: default; }
    .sp-choisis { display: flex; flex-wrap: wrap; gap: 8px; }
    .sp-choisis button { display: inline-flex; align-items: center; gap: 4px; min-height: 40px; padding: 0 12px; border-radius: 999px; font-size: 14px; cursor: pointer; color: inherit;
      border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; }
    .sp-choisis button.on { background: var(--primary-color, #2563eb); border-color: transparent; color: #fff; }
    .sp-choisis button mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .sp-choisis .sp-ajout { border-style: dashed; }
    .sp-ligne:first-of-type { margin-top: 10px; }
  `]
})
export class SelecteurPostesComponent implements OnInit, OnChanges {
  @Input() poste: string | null = null;
  @Input() secondaires: string[] = [];
  @Input() discipline: string | null = 'Football';
  @Input() idPrefix = 'sp';
  @Input() desactive = false;
  @Output() posteChange = new EventEmitter<string | null>();
  @Output() secondairesChange = new EventEmitter<string[]>();

  /** Panneau des postes secondaires : replié par défaut pour ne pas occuper la page. */
  ouvert = false;
  categories: CategoriePoste[] = POSTES_FOOTBALL_REPLI;
  readonly maxSecondaires = MAX_POSTES_SECONDAIRES;

  constructor(private reference: DonneesReferenceService) {}

  ngOnInit(): void { this.charger(); }

  ngOnChanges(c: SimpleChanges): void { if (c['discipline'] && !c['discipline'].firstChange) this.charger(); }

  private charger(): void {
    const d = this.discipline || 'Football';
    this.reference.getPostesGroupes(d).subscribe({
      next: l => { if (l?.length) this.categories = l; },
      error: () => { /* liste de repli */ }
    });
  }

  /** Un poste déjà enregistré mais absent de la liste (ancienne valeur libre) reste visible et sélectionné. */
  get posteHorsListe(): boolean {
    return !!this.poste && !this.categories.some(c => c.postes.includes(this.poste!));
  }

  estSecondaire(p: string): boolean { return this.secondaires.includes(p); }

  /** Le poste principal n'est pas un secondaire ; on ne dépasse pas la limite, mais on peut toujours décocher. */
  peutBasculer(p: string): boolean {
    if (p === this.poste) return false;
    return this.estSecondaire(p) || this.secondaires.length < this.maxSecondaires;
  }

  basculer(p: string): void {
    if (!this.peutBasculer(p)) return;
    const suite = this.estSecondaire(p) ? this.secondaires.filter(x => x !== p) : [...this.secondaires, p];
    this.secondairesChange.emit(suite);
    if (suite.length >= this.maxSecondaires) this.ouvert = false;   // limite atteinte : plus rien à choisir
  }

  changerPrincipal(valeur: string): void {
    const p = valeur || null;
    this.posteChange.emit(p);
    // le nouveau poste principal ne peut pas rester dans les secondaires
    if (p && this.secondaires.includes(p)) this.secondairesChange.emit(this.secondaires.filter(x => x !== p));
  }
}
