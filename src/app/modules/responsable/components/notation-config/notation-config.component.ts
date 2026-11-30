import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import {
  BAREME_MAX, BAREME_MIN, CRITERES_MAX, CRITERES_MIN, CritereConfig, CritereNote, LiaisonMvp, ModeNotation, NotationConfig, NotationService
} from '../../../../core/services/notation.service';

/**
 * Réglage de la notation des joueurs pour le groupe : activer, choisir qui note (responsable, joueurs ou les deux),
 * puis les critères et leur barème (responsable) ou la période et le minimum de notes (joueurs).
 * Composant autonome (son propre bouton d'enregistrement) : il se glisse dans la page de configuration du groupe.
 * Pas de ngModel : il se trouve à l'intérieur d'un formulaire réactif.
 */
@Component({
  selector: 'app-notation-config',
  standalone: true,
  imports: [CommonModule, MatButtonModule, MatIconModule, MatProgressSpinnerModule, MatSnackBarModule],
  template: `
    <div class="nc">
      <div class="nc-etat" *ngIf="chargement"><mat-spinner diameter="24"></mat-spinner></div>

      <ng-container *ngIf="!chargement">
        <label class="nc-interrupteur">
          <input type="checkbox" [checked]="active" (change)="active = $any($event.target).checked">
          <span>Activer la notation des joueurs après les matchs du groupe</span>
        </label>
        <p class="nc-aide">La notation s'ouvre une fois la feuille de match validée. Les matchs de compétition ne sont pas concernés.</p>

        <div [class.nc-inactif]="!active">
          <h4 class="nc-titre">Qui note ?</h4>
          <div class="nc-modes">
            <label class="nc-mode" *ngFor="let m of modes" [class.on]="mode === m.code">
              <input type="radio" name="mode-notation" [checked]="mode === m.code" [disabled]="!active" (change)="mode = m.code">
              <span><strong>{{ m.titre }}</strong><small>{{ m.aide }}</small></span>
            </label>
          </div>

          <ng-container *ngIf="mode === 'COMBINE'">
            <h4 class="nc-titre">Poids de la note du responsable</h4>
            <div class="nc-reglage">
              <input type="number" min="10" max="90" step="5" [value]="poidsResponsable" [disabled]="!active" (input)="poidsResponsable = +$any($event.target).value" aria-label="Part du responsable">
              <span>% responsable · {{ 100 - poidsResponsable }} % joueurs</span>
            </div>
          </ng-container>

          <ng-container *ngIf="avecJoueurs">
            <h4 class="nc-titre">Notation par les joueurs</h4>
            <p class="nc-aide">Chaque joueur note ses coéquipiers d'une note de 1 à 10. Les notes sont <strong>anonymes</strong> : seule la moyenne apparaît, quand assez de joueurs ont noté. À partir de 5 notes, la plus haute et la plus basse sont écartées.</p>
            <div class="nc-reglage">
              <label>Moyenne affichée à partir de
                <input type="number" min="2" max="10" step="1" [value]="minNotesJoueurs" [disabled]="!active" (input)="minNotesJoueurs = +$any($event.target).value">
                notes
              </label>
            </div>
            <div class="nc-reglage">
              <label>Période de notation
                <input type="number" min="12" max="168" step="12" [value]="fenetreHeures" [disabled]="!active" (input)="fenetreHeures = +$any($event.target).value">
                heures après la validation
              </label>
            </div>
          </ng-container>

          <ng-container *ngIf="avecResponsable">
            <h4 class="nc-titre">Critères du responsable</h4>
            <div class="nc-criteres">
              <div class="nc-ligne" *ngFor="let c of criteres" [class.on]="c.actif">
                <label class="nc-choix">
                  <input type="checkbox" [checked]="c.actif" [disabled]="!active || (!c.actif && nbActifs >= max)" (change)="basculer(c, $any($event.target).checked)">
                  <span>{{ c.libelle }}</span>
                </label>
                <span class="nc-bareme" *ngIf="c.actif">
                  <span>sur</span>
                  <input type="number" [min]="baremeMin" [max]="baremeMax" step="1" [value]="c.bareme" [disabled]="!active"
                         (input)="changerBareme(c, $any($event.target).value)" aria-label="Barème">
                </span>
              </div>
            </div>
            <p class="nc-aide">
              De {{ min }} à {{ max }} critères, barème de {{ baremeMin }} à {{ baremeMax }} points chacun.
              La note du match est la somme des points sur la somme des barèmes, ramenée sur 10.
              <strong *ngIf="active">Total actuel : {{ totalBaremes }} points.</strong>
            </p>
          </ng-container>
        </div>

        <div [class.nc-inactif]="!active">
          <h4 class="nc-titre">Classement des notes</h4>
          <label class="nc-case">
            <input type="checkbox" [checked]="classementVisible" [disabled]="!active" (change)="classementVisible = $any($event.target).checked">
            <span>Tous les membres voient le classement (sinon, seulement le responsable)</span>
          </label>
          <div class="nc-reglage">
            <label>Au moins
              <input type="number" min="1" max="10" step="1" [value]="minMatchsClassement" [disabled]="!active" (input)="minMatchsClassement = +$any($event.target).value">
              matchs notés pour figurer au classement
            </label>
          </div>

          <h4 class="nc-titre">Effet sur le MVP du mois</h4>
          <div class="nc-modes">
            <label class="nc-mode" *ngFor="let l of liaisons" [class.on]="liaisonMvp === l.code">
              <input type="radio" name="liaison-mvp" [checked]="liaisonMvp === l.code" [disabled]="!active" (change)="liaisonMvp = l.code">
              <span><strong>{{ l.titre }}</strong><small>{{ l.aide }}</small></span>
            </label>
          </div>
          <div class="nc-reglage" *ngIf="liaisonMvp === 'POIDS'">
            <label>Part des notes dans le score
              <input type="number" min="10" max="50" step="5" [value]="poidsNotesMvp" [disabled]="!active" (input)="poidsNotesMvp = +$any($event.target).value">
              %
            </label>
          </div>
        </div>

        <p class="nc-erreur" *ngIf="active && erreur" role="alert">{{ erreur }}</p>

        <button mat-flat-button color="primary" type="button" [disabled]="envoi || (active && !!erreur)" (click)="enregistrer()">
          <mat-spinner *ngIf="envoi" diameter="18"></mat-spinner><span *ngIf="!envoi">Enregistrer la notation</span>
        </button>
      </ng-container>
    </div>
  `,
  styles: [`
    .nc { display: block; }
    .nc-etat { padding: 8px 0; }
    .nc-titre { margin: 14px 0 6px; font-size: 14px; font-weight: 700; }
    .nc-interrupteur { display: flex; align-items: center; gap: 10px; font-weight: 600; min-height: 44px; cursor: pointer; }
    .nc-interrupteur input, .nc-choix input, .nc-mode input { width: 20px; height: 20px; accent-color: var(--primary-color); flex: none; }
    .nc-aide { margin: 4px 0 10px; font-size: 13px; color: var(--text-secondary); }
    .nc-erreur { margin: 8px 0 10px; padding: 8px 12px; border-radius: 10px; font-size: 13px; background: rgba(220,38,38,.12); color: #b91c1c; }
    .nc-inactif { opacity: .55; }
    .nc-modes { display: grid; gap: 6px; }
    .nc-mode { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--border-color, rgba(128,128,128,.3)); cursor: pointer; }
    .nc-mode.on { border-color: var(--primary-color); background: color-mix(in srgb, var(--primary-color) 7%, transparent); }
    .nc-mode span { display: flex; flex-direction: column; gap: 2px; }
    .nc-mode small { color: var(--text-secondary); font-size: 12.5px; }
    .nc-reglage { display: flex; align-items: center; gap: 10px; margin: 6px 0; font-size: 14px; flex-wrap: wrap; }
    .nc-reglage input, .nc-bareme input { width: 72px; height: 40px; padding: 0 8px; border-radius: 10px; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; color: inherit; font-size: 16px; text-align: center; margin: 0 6px; }
    .nc-case { display: flex; align-items: center; gap: 10px; min-height: 44px; font-size: 14px; cursor: pointer; }
    .nc-case input { width: 20px; height: 20px; accent-color: var(--primary-color); flex: none; }
    .nc-criteres { display: grid; gap: 6px; margin: 8px 0; }
    .nc-ligne { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 48px; padding: 4px 12px; border-radius: 12px; border: 1px solid var(--border-color, rgba(128,128,128,.3)); }
    .nc-ligne.on { border-color: var(--primary-color); background: color-mix(in srgb, var(--primary-color) 7%, transparent); }
    .nc-choix { display: flex; align-items: center; gap: 10px; flex: 1; min-height: 44px; cursor: pointer; }
    .nc-bareme { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--text-secondary); }
    .nc-bareme input { margin: 0; }
  `]
})
export class NotationConfigComponent implements OnInit {
  readonly min = CRITERES_MIN;
  readonly max = CRITERES_MAX;
  readonly baremeMin = BAREME_MIN;
  readonly baremeMax = BAREME_MAX;
  readonly modes: { code: ModeNotation; titre: string; aide: string }[] = [
    { code: 'RESPONSABLE', titre: 'Le responsable', aide: 'Il note chaque joueur critère par critère.' },
    { code: 'JOUEURS', titre: 'Les joueurs', aide: 'Chacun note ses coéquipiers, anonymement, d\'une note de 1 à 10.' },
    { code: 'COMBINE', titre: 'Les deux', aide: 'La note finale combine la note du responsable et la moyenne des joueurs.' }
  ];

  readonly liaisons: { code: LiaisonMvp; titre: string; aide: string }[] = [
    { code: 'AUCUNE', titre: 'Aucun effet', aide: 'Les notes restent informatives.' },
    { code: 'DEPARTAGE', titre: 'Elles départagent les ex æquo', aide: 'À égalité de score, la meilleure moyenne de notes l\'emporte.' },
    { code: 'POIDS', titre: 'Elles comptent dans le score', aide: 'Une part du score du MVP vient de la moyenne des notes du mois.' }
  ];

  active = false;
  liaisonMvp: LiaisonMvp = 'AUCUNE';
  poidsNotesMvp = 30;
  minMatchsClassement = 3;
  classementVisible = true;
  mode: ModeNotation = 'RESPONSABLE';
  poidsResponsable = 50;
  minNotesJoueurs = 3;
  fenetreHeures = 48;
  criteres: CritereConfig[] = [];
  chargement = true;
  envoi = false;

  constructor(private notation: NotationService, private snackBar: MatSnackBar) {}

  ngOnInit(): void {
    this.notation.config().subscribe({
      next: c => { this.appliquer(c); this.chargement = false; },
      error: () => { this.chargement = false; this.snackBar.open('Réglages de notation indisponibles.', 'Fermer', { duration: 4000 }); }
    });
  }

  private appliquer(c: NotationConfig): void {
    this.active = c.active;
    this.mode = c.mode;
    this.poidsResponsable = c.poidsResponsable;
    this.minNotesJoueurs = c.minNotesJoueurs;
    this.fenetreHeures = c.fenetreHeures;
    this.liaisonMvp = c.liaisonMvp;
    this.poidsNotesMvp = c.poidsNotesMvp;
    this.minMatchsClassement = c.minMatchsClassement;
    this.classementVisible = c.classementVisible;
    this.criteres = c.criteres.map(x => ({ ...x }));
  }

  get avecResponsable(): boolean { return this.mode === 'RESPONSABLE' || this.mode === 'COMBINE'; }

  get avecJoueurs(): boolean { return this.mode === 'JOUEURS' || this.mode === 'COMBINE'; }

  get nbActifs(): number { return this.criteres.filter(c => c.actif).length; }

  get totalBaremes(): number { return this.criteres.filter(c => c.actif).reduce((s, c) => s + c.bareme, 0); }

  /** Message tant que la configuration ne peut pas être enregistrée. */
  get erreur(): string {
    if (this.nbActifs < this.min || this.nbActifs > this.max) return `Choisissez entre ${this.min} et ${this.max} critères.`;
    const faux = this.criteres.find(c => c.actif && (!Number.isInteger(c.bareme) || c.bareme < this.baremeMin || c.bareme > this.baremeMax));
    if (faux) return `Le barème de « ${faux.libelle} » doit être un entier entre ${this.baremeMin} et ${this.baremeMax}.`;
    if (this.mode === 'COMBINE' && (!(this.poidsResponsable >= 10 && this.poidsResponsable <= 90))) return 'La part du responsable doit être entre 10 et 90 %.';
    if (this.avecJoueurs && !(this.minNotesJoueurs >= 2 && this.minNotesJoueurs <= 10)) return 'Le minimum de notes de joueurs doit être entre 2 et 10.';
    if (this.avecJoueurs && !(this.fenetreHeures >= 12 && this.fenetreHeures <= 168)) return 'La période de notation doit être entre 12 heures et 7 jours (168 h).';
    if (this.liaisonMvp === 'POIDS' && !(this.poidsNotesMvp >= 10 && this.poidsNotesMvp <= 50)) return 'La part des notes dans le MVP doit être entre 10 et 50 %.';
    if (!(this.minMatchsClassement >= 1 && this.minMatchsClassement <= 10)) return 'Le minimum de matchs notés doit être entre 1 et 10.';
    return '';
  }

  basculer(c: CritereConfig, actif: boolean): void { c.actif = actif; }

  changerBareme(c: CritereConfig, valeur: string): void { c.bareme = Number(valeur); }

  enregistrer(): void {
    if (this.envoi) return;
    this.envoi = true;
    const actifs = this.criteres.filter(c => c.actif);
    const baremes: Partial<Record<CritereNote, number>> = {};
    actifs.forEach(c => baremes[c.code] = c.bareme);
    this.notation.sauverConfig({
      active: this.active, mode: this.mode, poidsResponsable: this.poidsResponsable,
      minNotesJoueurs: this.minNotesJoueurs, fenetreHeures: this.fenetreHeures,
      liaisonMvp: this.liaisonMvp, poidsNotesMvp: this.poidsNotesMvp,
      minMatchsClassement: this.minMatchsClassement, classementVisible: this.classementVisible,
      criteres: actifs.map(c => c.code), baremes
    }).subscribe({
      next: c => { this.envoi = false; this.appliquer(c); this.snackBar.open('Notation enregistrée.', 'OK', { duration: 3000 }); },
      error: err => { this.envoi = false; this.snackBar.open(err?.error?.message || 'Enregistrement impossible.', 'Fermer', { duration: 5000 }); }
    });
  }
}
