import { HttpClient } from '@angular/common/http';
import { Injectable, isDevMode } from '@angular/core';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { Capacitor } from '@capacitor/core';
import { environment } from '../../environment';

/**
 * - non-supporte : navigateur sans notifications web (ou appli native : elle a ses propres notifications via Firebase)
 * - installer-d-abord : iPhone / iPad hors de l'écran d'accueil (Safari n'autorise les notifications qu'aux applis installées)
 * - a-activer : tout est prêt, il manque l'accord de l'utilisateur
 * - active : cet appareil reçoit les notifications
 * - bloque : l'utilisateur a refusé dans le navigateur (seul lui peut revenir dessus, dans les réglages du navigateur)
 */
export type EtatNotificationsWeb = 'non-supporte' | 'installer-d-abord' | 'a-activer' | 'active' | 'bloque';

const CLE_REPORT = 'web-push-reporte';
const DELAI_REPORT_JOURS = 7;

/**
 * Notifications push pour ceux qui utilisent l'appli installée depuis le lien (PWA) ou dans leur navigateur, sans l'APK.
 * L'abonnement est enregistré côté serveur (clés VAPID) : il envoie ensuite chaque notification aussi sur cet appareil.
 */
@Injectable({ providedIn: 'root' })
export class WebPushService {
  private readonly url = `${environment.apiUrl}/push`;
  private readonly etat = new BehaviorSubject<EtatNotificationsWeb>(this.calculerEtat());
  readonly etat$ = this.etat.asObservable();

  constructor(private http: HttpClient) {
    // Le navigateur a renouvelé l'abonnement (message du service worker) : on le réenregistre au serveur
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', e => {
        if (e.data?.type === 'PUSH_SUBSCRIPTION_CHANGED') void this.synchroniser();
      });
    }
  }

  get etatCourant(): EtatNotificationsWeb { return this.etat.value; }

  /** Faut-il proposer d'activer maintenant ? (pas déjà fait, pas bloqué, pas reporté récemment) */
  get proposable(): boolean { return this.etat.value === 'a-activer' && !this.reporteRecemment(); }

  /** « Plus tard » : on ne redemande pas avant une semaine. */
  reporter(): void {
    try { localStorage.setItem(CLE_REPORT, String(Date.now())); } catch { /* stockage indisponible */ }
  }

  /**
   * À appeler une fois connecté : si l'utilisateur a déjà accepté, on s'assure que l'abonnement existe et est connu du serveur
   * (il peut avoir changé, ou avoir été créé avec un autre compte). Ne demande jamais la permission.
   */
  async synchroniser(): Promise<void> {
    this.etat.next(this.calculerEtat());
    if (this.etat.value !== 'active' && !(this.etat.value === 'a-activer' && Notification.permission === 'granted')) return;
    try {
      await this.abonner();
      this.etat.next('active');
    } catch { /* on réessaiera à la prochaine ouverture */ }
  }

  /** Demande l'autorisation (à lier à un geste de l'utilisateur : iOS l'exige) puis abonne cet appareil. */
  async activer(): Promise<boolean> {
    if (this.etat.value === 'non-supporte' || this.etat.value === 'installer-d-abord') return false;
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      this.etat.next(this.calculerEtat());
      return false;
    }
    try {
      await this.abonner();
      this.etat.next('active');
      try { localStorage.removeItem(CLE_REPORT); } catch { /* stockage indisponible */ }
      return true;
    } catch (e) {
      console.warn('[WebPush] Abonnement impossible', e);
      return false;
    }
  }

  /** Coupe les notifications sur cet appareil (abonnement navigateur et serveur). */
  async desactiver(): Promise<void> {
    try {
      const registration = await this.registration();
      const abonnement = await registration?.pushManager.getSubscription();
      if (abonnement) {
        await firstValueFrom(this.http.post(`${this.url}/unsubscribe`, { endpoint: abonnement.endpoint }));
        await abonnement.unsubscribe();
      }
    } catch { /* l'abonnement expirera de lui-même côté serveur */ }
    this.etat.next(this.calculerEtat());
  }

  /**
   * À la déconnexion : cet appareil ne doit plus recevoir les notifications de ce compte (appareil partagé, changement de compte).
   * Le jeton est passé en paramètre car la session est fermée juste après. Au prochain login, synchroniser() réabonne l'appareil.
   */
  async quitterAppareil(jeton: string): Promise<void> {
    try {
      if (!('serviceWorker' in navigator)) return;
      const registration = await navigator.serviceWorker.getRegistration();
      const abonnement = await registration?.pushManager.getSubscription();
      if (!abonnement) return;
      await firstValueFrom(this.http.post(`${this.url}/unsubscribe`, { endpoint: abonnement.endpoint }, { headers: { Authorization: `Bearer ${jeton}` } }));
      await abonnement.unsubscribe();
    } catch { /* au pire l'abonnement sera repris par le prochain compte connecté sur cet appareil */ }
  }

  // ── Interne ────────────────────────────────────────────────────────────────
  private async abonner(): Promise<void> {
    const registration = await this.registration();
    if (!registration) throw new Error('Service worker indisponible');
    let abonnement = await registration.pushManager.getSubscription();
    if (!abonnement) {
      abonnement = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: this.versUint8Array(environment.vapidPublicKey) as BufferSource
      });
    }
    const json = abonnement.toJSON();
    await firstValueFrom(this.http.post(`${this.url}/subscribe`, {
      endpoint: abonnement.endpoint,
      keys: { p256dh: json.keys?.['p256dh'], auth: json.keys?.['auth'] },
      userAgent: navigator.userAgent
    }));
  }

  /** Le service worker est inscrit par l'application (en production) ; on l'inscrit nous-mêmes s'il tarde (même fichier : sans effet en double). */
  private async registration(): Promise<ServiceWorkerRegistration | undefined> {
    let registration = await navigator.serviceWorker.getRegistration();
    if (!registration) registration = await navigator.serviceWorker.register('sw-push.js');
    await navigator.serviceWorker.ready;
    return registration;
  }

  private calculerEtat(): EtatNotificationsWeb {
    if (typeof window === 'undefined' || Capacitor.isNativePlatform() || isDevMode()) return 'non-supporte';
    const iosHorsInstallation = this.estIos() && !this.estInstallee();
    if (iosHorsInstallation && !('PushManager' in window)) return 'installer-d-abord';
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'non-supporte';
    if (Notification.permission === 'denied') return 'bloque';
    if (Notification.permission === 'granted') return 'active';
    return 'a-activer';
  }

  private estIos(): boolean {
    return /iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  }

  private estInstallee(): boolean {
    return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
  }

  private reporteRecemment(): boolean {
    try {
      const t = Number(localStorage.getItem(CLE_REPORT));
      return !!t && Date.now() - t < DELAI_REPORT_JOURS * 86400000;
    } catch { return false; }
  }

  private versUint8Array(base64: string): Uint8Array {
    const rempli = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const brut = atob(rempli.replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(brut, c => c.charCodeAt(0));
  }
}
