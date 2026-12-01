import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { Capacitor } from '@capacitor/core';

/** Événement non standard de Chrome / Edge / Samsung Internet : permet de déclencher soi-même la fenêtre d'installation. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** natif : le navigateur sait installer en un geste ; ios : Safari n'a pas d'API, on montre le chemin (Partager > Sur l'écran d'accueil). */
export type ModeInstallation = 'aucun' | 'natif' | 'ios';

const CLE_REFUS = 'pwa-install-refus';
const DELAI_RELANCE_JOURS = 7;
const MAX_REFUS = 3;

/**
 * Invitation à installer l'application (PWA) sur l'écran d'accueil : une fois installée, les utilisateurs reviennent beaucoup plus
 * facilement. Rien n'est proposé si l'appli est déjà installée, dans l'appli mobile native, ou si l'utilisateur a refusé récemment.
 */
@Injectable({ providedIn: 'root' })
export class PwaInstallService {
  private evenement: BeforeInstallPromptEvent | null = null;
  private readonly mode = new BehaviorSubject<ModeInstallation>('aucun');
  readonly mode$ = this.mode.asObservable();

  constructor() {
    if (typeof window === 'undefined' || this.dejaInstallee()) return;

    // Chrome / Edge / Android : l'événement n'arrive qu'une fois, très tôt : on le garde pour le déclencher à notre moment.
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      this.evenement = e as BeforeInstallPromptEvent;
      this.mode.next('natif');
    });
    window.addEventListener('appinstalled', () => {
      this.evenement = null;
      this.oublierRefus();
      this.mode.next('aucun');
    });

    if (this.estIos()) this.mode.next('ios');
  }

  /** Vrai si on peut proposer l'installation maintenant (compatible, pas déjà installée, pas refusée récemment). */
  get proposable(): boolean {
    return this.mode.value !== 'aucun' && !this.refuseRecemment();
  }

  /** Lance la fenêtre d'installation du navigateur (mode natif). Renvoie vrai si l'utilisateur a accepté. */
  async installer(): Promise<boolean> {
    if (!this.evenement) return false;
    const e = this.evenement;
    this.evenement = null;   // l'événement ne sert qu'une fois
    await e.prompt();
    const { outcome } = await e.userChoice;
    if (outcome === 'accepted') {
      this.oublierRefus();
      this.mode.next('aucun');
      return true;
    }
    this.noterRefus();
    this.mode.next('aucun');
    return false;
  }

  /** « Plus tard » : on ne redemande pas avant une semaine, et plus du tout après trois refus. */
  reporter(): void { this.noterRefus(); }

  // ── Environnement ──────────────────────────────────────────────────────────
  private dejaInstallee(): boolean {
    if (Capacitor.isNativePlatform()) return true;
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches || window.matchMedia?.('(display-mode: fullscreen)').matches;
    return !!standalone || (navigator as any).standalone === true;
  }

  private estIos(): boolean {
    const ua = navigator.userAgent;
    const iphone = /iPhone|iPad|iPod/i.test(ua);
    const ipadOs = /Macintosh/i.test(ua) && navigator.maxTouchPoints > 1;   // iPadOS se présente comme un Mac
    // Les vues intégrées (Facebook, Instagram…) ne savent pas ajouter à l'écran d'accueil : on ne propose rien dedans
    const integree = /FBAN|FBAV|Instagram|Line\/|MicroMessenger|Snapchat|TikTok|musical_ly/i.test(ua);
    return (iphone || ipadOs) && !integree;
  }

  // ── Mémoire des refus (par appareil) ───────────────────────────────────────
  private lireRefus(): { date: number; nb: number } | null {
    try { return JSON.parse(localStorage.getItem(CLE_REFUS) || 'null'); } catch { return null; }
  }

  private noterRefus(): void {
    const avant = this.lireRefus();
    try { localStorage.setItem(CLE_REFUS, JSON.stringify({ date: Date.now(), nb: (avant?.nb ?? 0) + 1 })); } catch { /* stockage indisponible */ }
  }

  private oublierRefus(): void {
    try { localStorage.removeItem(CLE_REFUS); } catch { /* stockage indisponible */ }
  }

  private refuseRecemment(): boolean {
    const r = this.lireRefus();
    if (!r) return false;
    if (r.nb >= MAX_REFUS) return true;
    return Date.now() - r.date < DELAI_RELANCE_JOURS * 86400000;
  }
}
