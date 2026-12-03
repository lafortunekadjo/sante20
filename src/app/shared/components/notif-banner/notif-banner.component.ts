import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { Subscription, filter } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { PwaInstallService } from '../../../core/services/pwa-install.service';
import { WebPushService } from '../../../core/services/web-push.service';

const PAGES_SANS_BANNIERE = ['/bienvenue', '/login', '/signup', '/poster', '/affiches', '/concours'];

/**
 * Invitation à activer les notifications sur cet appareil (matchs, résultats, demandes…), pour les utilisateurs connectés qui
 * utilisent l'appli par le lien (PWA) ou le navigateur. La demande d'autorisation part d'un geste de l'utilisateur, comme l'exige iOS.
 * Elle attend que la bannière d'installation soit passée : jamais deux invitations en même temps.
 */
@Component({
  selector: 'app-notif-banner',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    <div class="nb" *ngIf="visible" role="dialog" aria-label="Activer les notifications">
      <div class="nb-ligne">
        <span class="nb-icone"><mat-icon>notifications_active</mat-icon></span>
        <div class="nb-texte">
          <strong>Active les notifications</strong>
          <small>Sois prévenu des matchs, des résultats et des demandes, même appli fermée.</small>
        </div>
        <button type="button" class="nb-fermer" (click)="plusTard()" aria-label="Plus tard"><mat-icon>close</mat-icon></button>
      </div>
      <p class="nb-erreur" *ngIf="erreur" role="alert">{{ erreur }}</p>
      <div class="nb-actions">
        <button type="button" class="nb-secondaire" (click)="plusTard()">Plus tard</button>
        <button type="button" class="nb-principal" [disabled]="envoi" (click)="activer()"><mat-icon>notifications</mat-icon> Activer</button>
      </div>
    </div>
  `,
  styles: [`
    .nb { position: fixed; z-index: 2000; left: 10px; right: 10px; top: calc(8px + env(safe-area-inset-top)); max-width: 460px; margin: 0 auto;
      padding: 12px; border-radius: 18px; background: var(--background-primary, #fff); color: var(--text-primary, #0f172a);
      border: 1px solid var(--border-color, rgba(128,128,128,.3)); box-shadow: 0 10px 34px rgba(0,0,0,.28); animation: nb-entree .25s ease-out; }
    @keyframes nb-entree { from { transform: translateY(-16px); opacity: 0; } to { transform: none; opacity: 1; } }
    .nb-ligne { display: flex; align-items: center; gap: 12px; }
    .nb-icone { flex: none; width: 44px; height: 44px; border-radius: 12px; display: flex; align-items: center; justify-content: center;
      background: color-mix(in srgb, var(--primary-color, #2563eb) 14%, transparent); color: var(--primary-color, #2563eb); }
    .nb-texte { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .nb-texte strong { font-size: 16px; }
    .nb-texte small { color: var(--text-secondary, #64748b); font-size: 13px; line-height: 1.3; }
    .nb-fermer { flex: none; width: 40px; height: 40px; border: 0; background: transparent; color: var(--text-secondary, #64748b); border-radius: 12px; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .nb-erreur { margin: 8px 0 0; font-size: 13px; color: #b91c1c; }
    .nb-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
    .nb-actions button { min-height: 44px; padding: 0 18px; border-radius: 12px; font-size: 15px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
    .nb-principal { border: 0; background: var(--primary-color, #2563eb); color: #fff; }
    .nb-principal[disabled] { opacity: .5; }
    .nb-principal mat-icon { font-size: 20px; width: 20px; height: 20px; }
    .nb-secondaire { border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; color: inherit; }
  `]
})
export class NotifBannerComponent implements OnInit, OnDestroy {
  visible = false;
  envoi = false;
  erreur = '';
  private pret = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private abonnements = new Subscription();

  constructor(private push: WebPushService, private pwa: PwaInstallService, private auth: AuthService, private router: Router) {}

  ngOnInit(): void {
    // Connecté : on remet l'abonnement d'aplomb si l'utilisateur avait déjà accepté (sans jamais redemander la permission)
    this.abonnements.add(this.auth.isUserReady$.subscribe(() => {
      if (this.auth.isLoggedIn()) void this.push.synchroniser().then(() => this.rafraichir());
    }));
    this.abonnements.add(this.push.etat$.subscribe(() => this.rafraichir()));
    this.abonnements.add(this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.rafraichir()));
    // un peu plus tard que la bannière d'installation, qui garde la priorité
    this.timer = setTimeout(() => { this.pret = true; this.rafraichir(); }, 9000);
  }

  ngOnDestroy(): void {
    this.abonnements.unsubscribe();
    if (this.timer) clearTimeout(this.timer);
  }

  private rafraichir(): void {
    const url = this.router.url || '';
    const page = !PAGES_SANS_BANNIERE.some(p => url === p || url.startsWith(p + '/') || url.startsWith(p + '?'));
    this.visible = this.pret && page && this.auth.isLoggedIn() && this.push.proposable && !this.pwa.proposable;
  }

  async activer(): Promise<void> {
    this.envoi = true;
    this.erreur = '';
    const ok = await this.push.activer();
    this.envoi = false;
    if (ok) { this.visible = false; return; }
    if (this.push.etatCourant === 'bloque') {
      this.erreur = 'Notifications bloquées : autorise-les dans les réglages du navigateur pour ce site.';
    } else {
      this.erreur = this.push.raisonEchec || "Impossible d'activer les notifications pour l'instant. Réessaie plus tard.";
    }
  }

  plusTard(): void {
    this.push.reporter();
    this.visible = false;
  }
}
