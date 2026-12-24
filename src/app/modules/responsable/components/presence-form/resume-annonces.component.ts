import { Component, Input, OnChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { environment } from '../../../../environment';

interface LigneAnnonce { membreId: number; membre: string; reponse: 'PRESENT' | 'ABSENT' | 'PEUT_ETRE'; motif: string | null; }
interface ResumeAnnonces {
  presents: number; absents: number; peutEtre: number; sansReponse: number;
  reponses: LigneAnnonce[]; sansReponseListe: { membreId: number; membre: string }[];
}

/** Compte des annonces « je viens » de mon groupe pour ce match (une intention : l'arrivée réelle se voit au check-in et sur la fiche). */
@Component({
  selector: 'app-resume-annonces',
  standalone: true,
  imports: [CommonModule, MatIconModule, MatSnackBarModule],
  template: `
    <section class="ra" *ngIf="resume && afficher">
      <button type="button" class="ra-tete" (click)="ouvert = !ouvert" [attr.aria-expanded]="ouvert">
        <mat-icon>how_to_reg</mat-icon>
        <span><strong>{{ resume.presents }}</strong> présent{{ resume.presents > 1 ? 's' : '' }} annoncé{{ resume.presents > 1 ? 's' : '' }}
          · {{ resume.peutEtre }} peut-être · {{ resume.absents }} absent{{ resume.absents > 1 ? 's' : '' }}
          · <b [class.ra-rouge]="resume.sansReponse > 0">{{ resume.sansReponse }} sans réponse</b></span>
        <mat-icon class="ra-fleche">{{ ouvert ? 'expand_less' : 'expand_more' }}</mat-icon>
      </button>
      <div class="ra-corps" *ngIf="ouvert">
        <ng-container *ngFor="let groupe of groupes">
          <div class="ra-groupe" *ngIf="groupe.liste.length">
            <strong>{{ groupe.titre }}</strong>
            <span *ngFor="let l of groupe.liste">{{ l.membre }}<small *ngIf="l.motif"> ({{ l.motif }})</small></span>
          </div>
        </ng-container>
        <div class="ra-groupe" *ngIf="resume.sansReponseListe.length">
          <strong>Sans réponse</strong>
          <span *ngFor="let p of resume.sansReponseListe">{{ p.membre }}</span>
        </div>
        <button type="button" class="ra-relance" *ngIf="resume.sansReponse > 0" (click)="relancer()" [disabled]="envoi">
          <mat-icon>notifications_active</mat-icon> Relancer les {{ resume.sansReponse }} sans réponse
        </button>
      </div>
    </section>
  `,
  styles: [`
    .ra { margin: 12px 0; color: var(--text-primary, #0f172a); border-radius: 14px; border: 1px solid var(--border-color, rgba(128,128,128,.3)); background: var(--background-secondary, #f8fafc); }
    .ra-tete { width: 100%; display: flex; align-items: center; gap: 10px; padding: 10px 14px; text-align: left; font: inherit; color: inherit; background: transparent; border: 0; cursor: pointer; }
    .ra-tete span { flex: 1; font-size: 13.5px; } .ra-fleche { opacity: .6; } .ra-rouge { color: #b91c1c; }
    .ra-corps { padding: 0 14px 12px; display: grid; gap: 8px; }
    .ra-groupe { display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: baseline; font-size: 13px; }
    .ra-groupe strong { flex-basis: 100%; font-size: 12px; text-transform: uppercase; opacity: .65; letter-spacing: .03em; }
    .ra-groupe small { opacity: .7; }
    .ra-relance { justify-self: start; display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 14px; border-radius: 10px; cursor: pointer; font: inherit; color: inherit; border: 1px solid rgba(128,128,128,.45); background: transparent; }
    .ra-relance:disabled { opacity: .5; cursor: default; }
  `]
})
export class ResumeAnnoncesComponent implements OnChanges {
  @Input() matchId: number | null = null;
  /** Date du match (AAAA-MM-JJ) : tant qu'il n'est pas passé, l'encart s'affiche même sans réponse, pour pouvoir relancer. */
  @Input() dateMatch: string | null = null;
  resume: ResumeAnnonces | null = null;
  ouvert = false;

  envoi = false;

  constructor(private http: HttpClient, private snack: MatSnackBar) {}

  /** Notifie les membres de mon groupe sans réponse (le serveur limite à une relance toutes les 2 heures). */
  relancer(): void {
    this.envoi = true;
    this.http.post<{ prevenus: number }>(`${environment.apiUrl}/annonces-presence/match/${this.matchId}/relancer`, {}).subscribe({
      next: r => { this.envoi = false; this.snack.open(r.prevenus ? r.prevenus + ' membre(s) prévenu(s).' : 'Personne à relancer (aucun compte ou appareil).', 'OK', { duration: 4000 }); },
      error: e => { this.envoi = false; this.snack.open(e?.error?.message || 'Relance impossible.', 'OK', { duration: 5000 }); }
    });
  }

  /** Des réponses existent, ou le match n'est pas encore passé (on peut alors relancer ceux qui n'ont rien dit). */
  get afficher(): boolean {
    if (this.total > 0) return true;
    if (!this.dateMatch || !this.resume?.sansReponse) return false;
    const auj = new Date();
    const aujourdhui = auj.getFullYear() + '-' + String(auj.getMonth() + 1).padStart(2, '0') + '-' + String(auj.getDate()).padStart(2, '0');
    return this.dateMatch.substring(0, 10) >= aujourdhui;
  }

  get total(): number { return this.resume ? this.resume.presents + this.resume.absents + this.resume.peutEtre : 0; }

  get groupes(): { titre: string; liste: LigneAnnonce[] }[] {
    const r = this.resume?.reponses ?? [];
    return [
      { titre: 'Présents', liste: r.filter(l => l.reponse === 'PRESENT') },
      { titre: 'Peut-être', liste: r.filter(l => l.reponse === 'PEUT_ETRE') },
      { titre: 'Absents', liste: r.filter(l => l.reponse === 'ABSENT') }
    ];
  }

  ngOnChanges(): void {
    if (!this.matchId) return;
    // un échec (droits, réseau) ne gêne pas la fiche : l'encart reste absent
    this.http.get<ResumeAnnonces>(`${environment.apiUrl}/annonces-presence/match/${this.matchId}/resume`)
      .subscribe({ next: r => this.resume = r, error: () => this.resume = null });
  }
}
