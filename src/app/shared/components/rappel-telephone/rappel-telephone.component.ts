import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { Subscription, filter } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { ChampTelephoneComponent, MOTIF_TELEPHONE } from '../champ-telephone/champ-telephone.component';

const CLE_REPORT = 'rappel-telephone-reporte-jusqu';
/** Après « Plus tard », la carte ne revient qu'au bout de ce délai : on propose, on n'insiste pas. */
const REPORT_JOURS = 7;

/**
 * Carte facultative « Ajoute ton numéro » : les personnes inscrites avec Google n'ont pas de téléphone, et sans lui leur
 * responsable ne peut ni les appeler ni leur écrire sur WhatsApp. Jamais bloquante : « Plus tard » la masque pour quelques jours.
 */
@Component({
  selector: 'app-rappel-telephone',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, ChampTelephoneComponent],
  template: `
    <section class="rt" *ngIf="visible" role="region" aria-label="Ajouter ton numéro de téléphone">
      <div class="rt-tete">
        <mat-icon>smartphone</mat-icon>
        <div>
          <strong>Ajoute ton numéro</strong>
          <p>Ton responsable pourra te prévenir des matchs et des convocations. Il reste visible de lui seul.</p>
        </div>
      </div>
      <app-champ-telephone [(ngModel)]="numero"></app-champ-telephone>
      <p class="rt-erreur" *ngIf="erreur">{{ erreur }}</p>
      <div class="rt-actions">
        <button type="button" class="rt-secondaire" (click)="plusTard()" [disabled]="envoi">Plus tard</button>
        <button type="button" class="rt-principal" (click)="enregistrer()" [disabled]="envoi || !valide()">
          {{ envoi ? 'Enregistrement…' : 'Enregistrer' }}
        </button>
      </div>
    </section>
  `,
  styles: [`
    .rt { margin: 12px 16px; padding: 16px; border-radius: 16px; display: flex; flex-direction: column; gap: 12px;
      border: 1px solid var(--border-color, rgba(128,128,128,.3)); background: var(--background-secondary, #f8fafc); color: inherit; }
    .rt-tete { display: flex; gap: 12px; align-items: flex-start; }
    .rt-tete mat-icon { flex: none; color: var(--primary-color, #2563eb); }
    .rt-tete strong { font-size: 16px; }
    .rt-tete p { margin: 2px 0 0; font-size: 13.5px; opacity: .75; }
    .rt-erreur { margin: 0; font-size: 13px; color: #b91c1c; }
    .rt-actions { display: flex; gap: 8px; justify-content: flex-end; }
    .rt-actions button { min-height: 44px; padding: 0 18px; border-radius: 12px; font-size: 15px; font-weight: 600; cursor: pointer; font-family: inherit; }
    .rt-secondaire { background: transparent; color: inherit; border: 1px solid var(--border-color, rgba(128,128,128,.4)); }
    .rt-principal { background: var(--primary-color, #2563eb); color: #fff; border: 0; }
    .rt-principal:disabled { opacity: .5; cursor: default; }
  `]
})
export class RappelTelephoneComponent implements OnInit, OnDestroy {
  visible = false;
  numero = '';
  envoi = false;
  erreur = '';
  private abonnement?: Subscription;

  constructor(private auth: AuthService, private router: Router) {}

  ngOnInit(): void {
    this.evaluer();
    // Après une connexion la mise en page reste en place : on réévalue à chaque changement de page
    this.abonnement = this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.evaluer());
  }

  ngOnDestroy(): void { this.abonnement?.unsubscribe(); }

  valide(): boolean { return MOTIF_TELEPHONE.test(this.numero ?? ''); }

  private evaluer(): void {
    if (this.visible) return;
    if (!this.auth.isLoggedIn()) return;
    const u = this.auth.getUser();
    if (!u || !u.userId || (u.tel && String(u.tel).trim())) return;
    const roles = (this.auth.getRoles() ?? []).map(r => String(r).toUpperCase());
    if (roles.some(r => r.includes('ADMIN') || r.includes('PARTENAIRE'))) return;   // seuls les joueurs et responsables sont à joindre
    if (this.reporte()) return;
    this.visible = true;
  }

  private reporte(): boolean {
    try { return Number(localStorage.getItem(CLE_REPORT) ?? 0) > Date.now(); } catch { return false; }
  }

  plusTard(): void {
    try { localStorage.setItem(CLE_REPORT, String(Date.now() + REPORT_JOURS * 86400000)); } catch { /* mémoire indisponible */ }
    this.visible = false;
  }

  enregistrer(): void {
    if (!this.valide() || this.envoi) return;
    this.envoi = true;
    this.erreur = '';
    this.auth.enregistrerTelephone(this.numero).subscribe({
      next: () => { this.envoi = false; this.visible = false; },
      error: e => { this.envoi = false; this.erreur = e?.error?.message || 'Enregistrement impossible, réessaie.'; }
    });
  }
}
