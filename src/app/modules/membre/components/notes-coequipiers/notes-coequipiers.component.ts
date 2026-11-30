import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Coequipier, FeuillePairs, MatchAPairs, NotationService, Resultat, ResumeNotes } from '../../../../core/services/notation.service';
import { FormeNotesComponent } from '../../../../shared/components/forme-notes/forme-notes.component';

/**
 * Notation anonyme des coéquipiers après un match (route /membre/notes) :
 *  • sans identifiant : la liste des matchs que je peux encore noter ;
 *  • avec un match : mes coéquipiers, une note de 1 à 10 enregistrée dès qu'on la touche, et mon propre résultat.
 */
@Component({
  selector: 'app-notes-coequipiers',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule, MatProgressSpinnerModule, MatSnackBarModule, FormeNotesComponent],
  template: `
    <div class="nc">
      <a class="nc-retour" *ngIf="matchId" routerLink="/membre/notes"><mat-icon>arrow_back</mat-icon> Mes matchs à noter</a>
      <h1><mat-icon>grade</mat-icon> {{ matchId ? 'Noter mes coéquipiers' : 'Matchs à noter' }}</h1>

      <div class="nc-etat" *ngIf="chargement"><mat-spinner diameter="32"></mat-spinner></div>
      <p class="nc-erreur" *ngIf="erreur" role="alert">{{ erreur }}</p>

      <!-- Ma moyenne -->
      <section class="nc-moi" *ngIf="!matchId && moi && moi.nbMatchs > 0">
        <div><span>Ma moyenne</span><strong>{{ moi.moyenne | number:'1.1-1' }}</strong></div>
        <app-forme-notes [valeurs]="formeMoi" [largeur]="110" [hauteur]="36"></app-forme-notes>
        <small>{{ moi.nbMatchs }} match{{ moi.nbMatchs > 1 ? 's' : '' }} noté{{ moi.nbMatchs > 1 ? 's' : '' }}</small>
      </section>

      <!-- Liste des matchs -->
      <ng-container *ngIf="!matchId && !chargement && !erreur">
        <p class="nc-vide" *ngIf="!matchs.length">Aucun match à noter pour le moment. Tu seras prévenu quand une feuille de match sera validée.</p>
        <a class="nc-match" *ngFor="let m of matchs" [routerLink]="['/membre/notes', m.matchId]">
          <span class="nc-match-info">
            <strong>Match du {{ m.date | date:'dd/MM/yyyy' }}</strong>
            <small>{{ m.aNoter }} coéquipier(s) à noter · reste {{ reste(m.fermeLe) }}</small>
          </span>
          <mat-icon>chevron_right</mat-icon>
        </a>
      </ng-container>

      <!-- Un match -->
      <ng-container *ngIf="matchId && feuille">
        <p class="nc-anonyme"><mat-icon>lock</mat-icon><span>Tes notes sont <strong>anonymes</strong> : personne ne sait qui a mis quoi. Seule la moyenne du groupe apparaît, quand assez de joueurs ont noté.</span></p>
        <p class="nc-alerte" *ngIf="!feuille.modifiable"><mat-icon>info</mat-icon><span>{{ feuille.raison }}</span></p>
        <p class="nc-ferme" *ngIf="feuille.modifiable && feuille.fermeLe">Notation ouverte encore {{ reste(feuille.fermeLe) }}.</p>

        <ul class="nc-liste">
          <li *ngFor="let c of feuille.coequipiers" [class.fait]="c.maNote !== null">
            <div class="nc-ligne">
              <span class="nc-nom">{{ c.nom }}</span>
              <span class="nc-valeur" *ngIf="c.maNote !== null"><mat-icon>check_circle</mat-icon>{{ c.maNote }}</span>
            </div>
            <div class="nc-notes" role="group" [attr.aria-label]="'Note pour ' + c.nom">
              <button type="button" *ngFor="let n of notes" [class.on]="c.maNote === n" [disabled]="!feuille.modifiable || enCours === c.membreId"
                      (click)="noter(c, n)">{{ n }}</button>
            </div>
          </li>
        </ul>
        <p class="nc-vide" *ngIf="!feuille.coequipiers.length">Aucun coéquipier à noter sur ce match.</p>

        <section class="nc-resultat" *ngIf="monResultat as r">
          <h2>Ton résultat sur ce match</h2>
          <div class="nc-resultat-grille">
            <div *ngIf="r.noteResponsable !== null"><span>Responsable</span><strong>{{ r.noteResponsable | number:'1.1-1' }}</strong></div>
            <div *ngIf="r.moyenneJoueurs !== null"><span>Joueurs ({{ r.nbNotesJoueurs }})</span><strong>{{ r.moyenneJoueurs | number:'1.1-1' }}</strong></div>
            <div *ngIf="r.noteFinale !== null" class="finale"><span>Note finale</span><strong>{{ r.noteFinale | number:'1.1-1' }}</strong></div>
          </div>
        </section>
      </ng-container>
    </div>
  `,
  styles: [`
    .nc { max-width: 560px; margin: 0 auto; padding: 12px 16px 96px; color: var(--text-primary); }
    .nc-retour { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; text-decoration: none; color: var(--text-secondary); min-height: 36px; }
    h1 { display: flex; align-items: center; gap: 8px; font-size: 22px; margin: 4px 0 10px; }
    h1 mat-icon { color: var(--primary-color); }
    h2 { font-size: 15px; margin: 0 0 8px; }
    .nc-etat { text-align: center; padding: 28px 0; }
    .nc-moi { display: flex; align-items: center; gap: 16px; padding: 12px 14px; margin-bottom: 14px; border-radius: 14px; background: color-mix(in srgb, var(--primary-color) 9%, transparent); }
    .nc-moi div { display: flex; flex-direction: column; font-size: 12px; color: var(--text-secondary); }
    .nc-moi strong { font-size: 26px; color: var(--text-primary); }
    .nc-moi small { margin-left: auto; color: var(--text-secondary); }
    .nc-erreur { padding: 10px 12px; border-radius: 12px; background: rgba(220,38,38,.12); color: #b91c1c; font-size: 14px; }
    .nc-vide { color: var(--text-secondary); font-style: italic; }
    .nc-anonyme, .nc-alerte { display: flex; gap: 8px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; font-size: 13px; margin: 0 0 10px; }
    .nc-anonyme { background: color-mix(in srgb, var(--primary-color) 10%, transparent); }
    .nc-alerte { background: color-mix(in srgb, var(--warning-color, #f59e0b) 16%, transparent); }
    .nc-anonyme mat-icon, .nc-alerte mat-icon { flex: none; font-size: 18px; width: 18px; height: 18px; }
    .nc-ferme { font-size: 13px; color: var(--text-secondary); margin: 0 0 10px; }

    .nc-match { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 64px; padding: 10px 14px; margin-bottom: 8px; border-radius: 14px; border: 1px solid var(--border-color, rgba(128,128,128,.3)); background: var(--background-primary, #fff); text-decoration: none; color: inherit; }
    .nc-match-info { display: flex; flex-direction: column; gap: 2px; }
    .nc-match-info small { color: var(--text-secondary); }

    .nc-liste { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
    .nc-liste li { padding: 10px 12px 12px; border-radius: 14px; border: 1px solid var(--border-color, rgba(128,128,128,.3)); background: var(--background-primary, #fff); }
    .nc-liste li.fait { border-color: color-mix(in srgb, var(--accent-color) 50%, transparent); }
    .nc-ligne { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
    .nc-nom { font-size: 15px; font-weight: 600; }
    .nc-valeur { display: inline-flex; align-items: center; gap: 4px; font-weight: 700; color: var(--accent-dark, #059669); }
    .nc-valeur mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .nc-notes { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; }
    .nc-notes button { height: 44px; border-radius: 10px; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; color: inherit; font-size: 16px; font-weight: 700; cursor: pointer; }
    .nc-notes button.on { background: var(--primary-color); color: #fff; border-color: transparent; }
    .nc-notes button[disabled] { opacity: .5; }

    .nc-resultat { margin-top: 18px; padding: 12px 14px; border-radius: 14px; background: color-mix(in srgb, var(--primary-color) 8%, transparent); }
    .nc-resultat-grille { display: flex; flex-wrap: wrap; gap: 8px 22px; }
    .nc-resultat-grille div { display: flex; flex-direction: column; font-size: 12px; color: var(--text-secondary); }
    .nc-resultat-grille strong { font-size: 22px; color: var(--text-primary); }
    .nc-resultat-grille .finale strong { color: var(--primary-color); }
  `]
})
export class NotesCoequipiersComponent implements OnInit {
  readonly notes = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  matchId = 0;
  matchs: MatchAPairs[] = [];
  feuille: FeuillePairs | null = null;
  monResultat: Resultat | null = null;
  chargement = true;
  erreur = '';
  enCours: number | null = null;
  moi: ResumeNotes | null = null;

  constructor(private route: ActivatedRoute, private notation: NotationService, private snackBar: MatSnackBar) {}

  ngOnInit(): void {
    this.route.paramMap.subscribe(p => {
      this.matchId = Number(p.get('matchId') ?? 0);
      this.charger();
    });
  }

  private charger(): void {
    this.chargement = true;
    this.erreur = '';
    this.feuille = null;
    this.monResultat = null;
    if (!this.matchId) {
      this.notation.moi().subscribe({ next: r => this.moi = r, error: () => this.moi = null });
      this.notation.mesMatchs().subscribe({
        next: l => { this.matchs = l; this.chargement = false; },
        error: err => { this.chargement = false; this.erreur = err?.error?.message || 'Impossible de charger les matchs à noter.'; }
      });
      return;
    }
    this.notation.coequipiers(this.matchId).subscribe({
      next: f => { this.feuille = f; this.chargement = false; this.chargerResultat(); },
      error: err => { this.chargement = false; this.erreur = err?.error?.message || 'Impossible de charger ce match.'; }
    });
  }

  /** Mon résultat (note du responsable, moyenne des joueurs) : affiché seulement s'il existe quelque chose à montrer. */
  private chargerResultat(): void {
    this.notation.resultats(this.matchId).subscribe({
      next: l => {
        const r = l[0];
        this.monResultat = r && (r.noteResponsable !== null || r.moyenneJoueurs !== null || r.noteFinale !== null) ? r : null;
      },
      error: () => this.monResultat = null
    });
  }

  noter(c: Coequipier, n: number): void {
    if (!this.feuille?.modifiable || this.enCours) return;
    const avant = c.maNote;
    c.maNote = n;   // retour immédiat ; on annule si le serveur refuse
    this.enCours = c.membreId;
    this.notation.noterCoequipier(this.matchId, c.membreId, n).subscribe({
      next: r => { this.enCours = null; c.maNote = r.maNote; },
      error: err => {
        this.enCours = null;
        c.maNote = avant;
        this.snackBar.open(err?.error?.message || 'Note non enregistrée.', 'Fermer', { duration: 5000 });
      }
    });
  }

  /** Mes notes de la plus ancienne à la plus récente, pour la courbe. */
  get formeMoi(): number[] { return [...(this.moi?.derniers ?? [])].reverse().map(n => n.note); }

  /** « 3 h », « 1 j 4 h » ou « moins d'une heure » avant la fermeture de la notation. */
  reste(fermeLe: string | null): string {
    if (!fermeLe) return '';
    const ms = new Date(fermeLe).getTime() - Date.now();
    if (ms <= 0) return 'terminé';
    const h = Math.floor(ms / 3600000);
    if (h < 1) return 'moins d\'une heure';
    return h >= 24 ? `${Math.floor(h / 24)} j ${h % 24} h` : `${h} h`;
  }
}
