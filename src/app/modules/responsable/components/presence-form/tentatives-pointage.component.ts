import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { environment } from '../../../../environment';

/** Un check-in refusé parce que le joueur était hors du rayon du stade (voir TentativePointageService côté serveur). */
export interface TentativePointage {
  id: number; membreId: number; membre: string; tenteLe: string; distanceM: number; rayonM: number;
  precisionM: number | null; aJoue: boolean; statut: 'EN_ATTENTE' | 'VALIDEE' | 'REFUSEE';
}

/**
 * Pointages hors du rayon du stade, pour le responsable : qui, à quelle heure, à quelle distance. Ce ne sont pas des arrivées :
 * rien ne compte tant que le responsable ne valide pas (stade mal placé, joueur bien sur place). Une arrivée validée devient une
 * présence marquée « validée par le responsable », avec l'heure de la tentative.
 */
@Component({
  selector: 'app-tentatives-pointage',
  standalone: true,
  imports: [CommonModule, MatIconModule, MatSnackBarModule],
  template: `
    <section class="tp" *ngIf="enAttente.length || aRecharger" aria-label="Pointages hors du stade">
      <header>
        <mat-icon>location_off</mat-icon>
        <strong>{{ enAttente.length }} pointage{{ enAttente.length > 1 ? 's' : '' }} hors du stade</strong>
      </header>
      <p class="tp-aide" *ngIf="enAttente.length">Ces joueurs ont essayé de pointer trop loin du stade. Validez-les s'ils sont bien sur place (le stade est peut-être mal placé) : l'heure de leur tentative sera gardée comme heure d'arrivée.</p>
      <ul>
        <li *ngFor="let t of enAttente">
          <div class="tp-corps">
            <strong>{{ t.membre }}</strong>
            <small>{{ t.tenteLe | date:'HH:mm' }} · à {{ distance(t.distanceM) }} du stade (rayon {{ t.rayonM }} m)<ng-container *ngIf="t.precisionM"> · GPS ± {{ t.precisionM | number:'1.0-0' }} m</ng-container></small>
          </div>
          <div class="tp-actions">
            <button type="button" class="ok" (click)="valider(t)" [disabled]="envoi === t.id">Valider l'arrivée</button>
            <button type="button" (click)="refuser(t)" [disabled]="envoi === t.id">Refuser</button>
          </div>
        </li>
      </ul>
      <button type="button" class="tp-recharger" *ngIf="aRecharger" (click)="recharger.emit()">
        <mat-icon>refresh</mat-icon> Recharger la fiche pour voir les arrivées validées
      </button>
    </section>
  `,
  styles: [`
    .tp { margin: 12px 0; padding: 12px 14px; border-radius: 14px; border: 1px solid #f59e0b; background: color-mix(in srgb, #f59e0b 10%, transparent); }
    .tp header { display: flex; align-items: center; gap: 8px; } .tp header mat-icon { color: #b45309; }
    .tp-aide { margin: 6px 0 8px; font-size: 12.5px; opacity: .8; }
    .tp ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
    .tp li { display: flex; gap: 10px; align-items: center; justify-content: space-between; flex-wrap: wrap; padding-top: 8px; border-top: 1px solid rgba(128,128,128,.25); }
    .tp-corps { display: flex; flex-direction: column; } .tp-corps small { opacity: .75; font-size: 12.5px; }
    .tp-actions { display: flex; gap: 6px; }
    .tp-actions button, .tp-recharger { min-height: 38px; padding: 0 14px; border-radius: 10px; cursor: pointer; font: inherit; color: inherit; border: 1px solid rgba(128,128,128,.45); background: transparent; }
    .tp-actions button.ok { background: #16a34a; border-color: transparent; color: #fff; font-weight: 600; }
    .tp-actions button:disabled { opacity: .5; cursor: default; }
    .tp-recharger { margin-top: 10px; display: inline-flex; align-items: center; gap: 6px; }
  `]
})
export class TentativesPointageComponent implements OnChanges {
  @Input() matchId: number | null = null;
  /** Le responsable demande de recharger la fiche (les arrivées validées y sont ajoutées côté serveur). */
  @Output() recharger = new EventEmitter<void>();

  tentatives: TentativePointage[] = [];
  envoi: number | null = null;
  aRecharger = false;

  constructor(private http: HttpClient, private snack: MatSnackBar) {}

  get enAttente(): TentativePointage[] { return this.tentatives.filter(t => t.statut === 'EN_ATTENTE'); }

  ngOnChanges(): void {
    if (!this.matchId) return;
    // un échec (droits, réseau) ne gêne pas la fiche : l'encart reste simplement absent
    this.http.get<TentativePointage[]>(`${environment.apiUrl}/presences/match/${this.matchId}/tentatives`)
      .subscribe({ next: l => this.tentatives = l, error: () => this.tentatives = [] });
  }

  distance(m: number): string { return m >= 1000 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : m + ' m'; }

  valider(t: TentativePointage): void { this.agir(t, 'valider', 'Arrivée validée.', true); }
  refuser(t: TentativePointage): void { this.agir(t, 'refuser', 'Pointage refusé.', false); }

  private agir(t: TentativePointage, action: 'valider' | 'refuser', message: string, recharge: boolean): void {
    this.envoi = t.id;
    this.http.post<TentativePointage>(`${environment.apiUrl}/presences/tentatives/${t.id}/${action}`, {}).subscribe({
      next: r => {
        this.envoi = null;
        this.tentatives = this.tentatives.map(x => x.id === r.id ? r : x);
        if (recharge) this.aRecharger = true;
        this.snack.open(message, 'OK', { duration: 3000 });
      },
      error: e => { this.envoi = null; this.snack.open(e?.error?.message || 'Action impossible.', 'OK', { duration: 5000 }); }
    });
  }
}
