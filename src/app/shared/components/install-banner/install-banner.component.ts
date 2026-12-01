import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { Subscription, filter } from 'rxjs';
import { ModeInstallation, PwaInstallService } from '../../../core/services/pwa-install.service';

/** Pages où la bannière gênerait (écran plein écran avec ses propres boutons, affiches à imprimer, etc.). */
const PAGES_SANS_BANNIERE = ['/bienvenue', '/poster', '/affiches', '/concours'];

/**
 * Bannière d'invitation à installer l'application, en haut de l'écran (jamais sous la barre du bas ni les boutons d'action).
 * Chrome / Android : un bouton « Installer » ouvre la fenêtre du navigateur. iPhone / iPad : on montre le chemin en trois gestes.
 */
@Component({
  selector: 'app-install-banner',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    <div class="ib" *ngIf="visible" role="dialog" aria-label="Installer l'application">
      <div class="ib-ligne">
        <img class="ib-logo" src="/icons/icon-96x96.png" alt="" width="44" height="44">
        <div class="ib-texte">
          <strong>Installe My2-0</strong>
          <small>Accès direct depuis ton écran d'accueil, en plein écran.</small>
        </div>
        <button type="button" class="ib-fermer" (click)="plusTard()" aria-label="Plus tard"><mat-icon>close</mat-icon></button>
      </div>

      <ol class="ib-etapes" *ngIf="mode === 'ios' && etapes">
        <li>Touche <mat-icon>ios_share</mat-icon> <strong>Partager</strong> en bas de Safari</li>
        <li>Choisis <mat-icon>add_box</mat-icon> <strong>Sur l'écran d'accueil</strong></li>
        <li>Valide avec <strong>Ajouter</strong></li>
      </ol>

      <div class="ib-actions">
        <button type="button" class="ib-secondaire" (click)="plusTard()">Plus tard</button>
        <button type="button" class="ib-principal" *ngIf="mode === 'natif'" (click)="installer()"><mat-icon>download</mat-icon> Installer</button>
        <button type="button" class="ib-principal" *ngIf="mode === 'ios'" (click)="etapes = !etapes">{{ etapes ? 'Compris' : 'Comment faire ?' }}</button>
      </div>
    </div>
  `,
  styles: [`
    .ib { position: fixed; z-index: 2000; left: 10px; right: 10px; top: calc(8px + env(safe-area-inset-top)); max-width: 460px; margin: 0 auto;
      padding: 12px; border-radius: 18px; background: var(--background-primary, #fff); color: var(--text-primary, #0f172a);
      border: 1px solid var(--border-color, rgba(128,128,128,.3)); box-shadow: 0 10px 34px rgba(0,0,0,.28); animation: ib-entree .25s ease-out; }
    @keyframes ib-entree { from { transform: translateY(-16px); opacity: 0; } to { transform: none; opacity: 1; } }
    .ib-ligne { display: flex; align-items: center; gap: 12px; }
    .ib-logo { border-radius: 12px; flex: none; }
    .ib-texte { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .ib-texte strong { font-size: 16px; }
    .ib-texte small { color: var(--text-secondary, #64748b); font-size: 13px; line-height: 1.3; }
    .ib-fermer { flex: none; width: 40px; height: 40px; border: 0; background: transparent; color: var(--text-secondary, #64748b); border-radius: 12px; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .ib-etapes { margin: 10px 0 0; padding: 10px 12px 10px 30px; border-radius: 12px; background: var(--background-secondary, #f1f5f9); font-size: 14px; line-height: 1.9; }
    .ib-etapes mat-icon { font-size: 20px; width: 20px; height: 20px; vertical-align: -5px; color: var(--primary-color, #2563eb); }
    .ib-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
    .ib-actions button { min-height: 44px; padding: 0 18px; border-radius: 12px; font-size: 15px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
    .ib-principal { border: 0; background: var(--primary-color, #2563eb); color: #fff; }
    .ib-principal mat-icon { font-size: 20px; width: 20px; height: 20px; }
    .ib-secondaire { border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; color: inherit; }
  `]
})
export class InstallBannerComponent implements OnInit, OnDestroy {
  mode: ModeInstallation = 'aucun';
  visible = false;
  etapes = false;
  private pret = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private abonnements = new Subscription();

  constructor(private pwa: PwaInstallService, private router: Router) {}

  ngOnInit(): void {
    this.abonnements.add(this.pwa.mode$.subscribe(m => { this.mode = m; this.rafraichir(); }));
    this.abonnements.add(this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.rafraichir()));
    // on laisse l'utilisateur voir l'appli quelques secondes avant de lui demander quoi que ce soit
    this.timer = setTimeout(() => { this.pret = true; this.rafraichir(); }, 6000);
  }

  ngOnDestroy(): void {
    this.abonnements.unsubscribe();
    if (this.timer) clearTimeout(this.timer);
  }

  private rafraichir(): void {
    const url = this.router.url || '';
    const page = !PAGES_SANS_BANNIERE.some(p => url === p || url.startsWith(p + '/') || url.startsWith(p + '?'));
    this.visible = this.pret && page && this.pwa.proposable && this.mode !== 'aucun';
  }

  async installer(): Promise<void> {
    await this.pwa.installer();
    this.visible = false;
  }

  plusTard(): void {
    this.pwa.reporter();
    this.visible = false;
  }
}
