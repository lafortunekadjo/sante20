import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { environment } from '../../../environment';

export type ReponseAnnonce = 'PRESENT' | 'ABSENT' | 'PEUT_ETRE';

export interface MonAnnonce {
  matchId: number; date: string; heure: string | null; lieu: string | null; libelle: string | null;
  reponse: ReponseAnnonce | null; motif: string | null;
}

/**
 * « Je viens ? » : les prochains matchs du groupe, avec trois boutons (présent, peut-être, absent). C'est une annonce, pas une
 * présence : elle prévient le responsable de l'effectif, mais seul le check-in au stade et la fiche font foi.
 */
@Component({
  selector: 'app-annonce-presence',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MatSnackBarModule],
  template: `
    <section class="ap" *ngIf="matchs.length" aria-label="Annoncer ma présence">
      <h3><mat-icon>how_to_reg</mat-icon> Je viens ?</h3>
      <article class="ap-match" *ngFor="let m of matchs">
        <div class="ap-quand">
          <strong>{{ m.date | date:'EEEE d MMMM' }}<ng-container *ngIf="m.heure"> à {{ m.heure | slice:0:5 }}</ng-container></strong>
          <small>{{ m.libelle }}<ng-container *ngIf="m.lieu"> · {{ m.lieu }}</ng-container></small>
        </div>
        <div class="ap-boutons" role="group" aria-label="Ma réponse">
          <button type="button" class="oui" [class.on]="m.reponse === 'PRESENT'" [disabled]="envoi === m.matchId" (click)="repondre(m, 'PRESENT')">Je viens</button>
          <button type="button" class="peut" [class.on]="m.reponse === 'PEUT_ETRE'" [disabled]="envoi === m.matchId" (click)="repondre(m, 'PEUT_ETRE')">Peut-être</button>
          <button type="button" class="non" [class.on]="m.reponse === 'ABSENT'" [disabled]="envoi === m.matchId" (click)="choisirAbsent(m)">Absent</button>
        </div>
        <div class="ap-motif" *ngIf="motifPour === m.matchId">
          <input type="text" [(ngModel)]="motif" maxlength="200" placeholder="Raison (facultatif)" aria-label="Raison de l'absence" (keyup.enter)="repondre(m, 'ABSENT', motif)">
          <button type="button" (click)="repondre(m, 'ABSENT', motif)">Valider</button>
        </div>
        <small class="ap-motif-lu" *ngIf="m.reponse === 'ABSENT' && m.motif && motifPour !== m.matchId">{{ m.motif }}</small>
      </article>
    </section>
  `,
  styles: [`
    .ap { margin: 12px 0; padding: 14px; border-radius: 16px; border: 1px solid var(--border-color, rgba(128,128,128,.3)); background: var(--background-secondary, #f8fafc); }
    .ap h3 { display: flex; align-items: center; gap: 8px; margin: 0 0 8px; font-size: 16px; }
    .ap-match { padding: 10px 0; border-top: 1px solid rgba(128,128,128,.2); display: grid; gap: 8px; }
    .ap-quand { display: flex; flex-direction: column; } .ap-quand strong { text-transform: capitalize; } .ap-quand small { opacity: .75; }
    .ap-boutons { display: flex; gap: 6px; flex-wrap: wrap; }
    .ap-boutons button, .ap-motif button { min-height: 44px; padding: 0 16px; border-radius: 12px; cursor: pointer; font: inherit; font-weight: 600; color: inherit; border: 1px solid rgba(128,128,128,.45); background: transparent; }
    .ap-boutons button.on.oui { background: #16a34a; border-color: transparent; color: #fff; }
    .ap-boutons button.on.peut { background: #f59e0b; border-color: transparent; color: #fff; }
    .ap-boutons button.on.non { background: #dc2626; border-color: transparent; color: #fff; }
    .ap-boutons button:disabled { opacity: .55; cursor: default; }
    .ap-motif { display: flex; gap: 6px; } .ap-motif input { flex: 1; min-width: 0; min-height: 44px; padding: 0 12px; border-radius: 12px; font: inherit; color: inherit; border: 1px solid rgba(128,128,128,.45); background: transparent; }
    .ap-motif-lu { opacity: .7; }
  `]
})
export class AnnoncePresenceComponent implements OnInit {
  matchs: MonAnnonce[] = [];
  envoi: number | null = null;
  motifPour: number | null = null;
  motif = '';

  constructor(private http: HttpClient, private snack: MatSnackBar) {}

  ngOnInit(): void {
    // un échec ne doit pas gêner l'accueil : l'encart reste simplement absent
    this.http.get<MonAnnonce[]>(`${environment.apiUrl}/annonces-presence/a-venir`)
      .subscribe({ next: l => this.matchs = l, error: () => this.matchs = [] });
  }

  choisirAbsent(m: MonAnnonce): void {
    this.motifPour = m.matchId;
    this.motif = m.motif ?? '';
    this.repondre(m, 'ABSENT', this.motif, false);   // l'absence est prise tout de suite ; la raison s'ajoute ensuite si on veut
  }

  repondre(m: MonAnnonce, reponse: ReponseAnnonce, motif = '', fermerMotif = true): void {
    this.envoi = m.matchId;
    this.http.put<MonAnnonce>(`${environment.apiUrl}/annonces-presence/match/${m.matchId}`, { reponse, motif }).subscribe({
      next: r => {
        this.envoi = null;
        this.matchs = this.matchs.map(x => x.matchId === r.matchId ? { ...x, reponse: r.reponse, motif: r.motif } : x);
        if (fermerMotif || reponse !== 'ABSENT') this.motifPour = null;
        if (reponse !== 'ABSENT' || fermerMotif) this.snack.open('Réponse enregistrée.', 'OK', { duration: 2500 });
      },
      error: e => { this.envoi = null; this.snack.open(e?.error?.message || 'Réponse impossible.', 'OK', { duration: 5000 }); }
    });
  }
}
