import { Component, OnInit, OnDestroy } from '@angular/core';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router, RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Keyboard } from '@capacitor/keyboard';
import { Capacitor } from '@capacitor/core';

// Services
import { AuthService }            from './core/services/auth.service';
import { NotificationService, AppNotification } from './core/services/notification.service';
import { RxStompService }         from './rx-stomp.service';
import { PushNotificationService } from './core/services/push-notification.service';
import { BackButtonService }      from './core/services/back-button.service';
import { resolveNotificationUrl } from './core/utils/notification-route';
import { InstallBannerComponent } from './shared/components/install-banner/install-banner.component';
import { PwaInstallService } from './core/services/pwa-install.service';
import { NotifBannerComponent } from './shared/components/notif-banner/notif-banner.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatSnackBarModule,
    InstallBannerComponent,
    NotifBannerComponent
  ],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss']
})
export class AppComponent implements OnInit, OnDestroy {

  private destroy$ = new Subject<void>();

  /** Vrai quand un changement de page dure plus de 150 ms : une barre de chargement s'affiche tout en haut. */
  navigationEnCours = false;
  private minuteurBarre: ReturnType<typeof setTimeout> | null = null;
  private pageAffichee = '';

  constructor(
    private router:                  Router,
    private authService:             AuthService,
    private rxStompService:          RxStompService,
    private notificationService:     NotificationService,
    private snackBar:                MatSnackBar,
    private pushNotificationService: PushNotificationService,
    private backButtonService:       BackButtonService,
    // instancié dès le démarrage : l'événement d'installation du navigateur n'arrive qu'une fois, très tôt
    private pwaInstall:               PwaInstallService
  ) {}

  ngOnInit(): void {
    console.log('🚀 Application démarrée');

    this.initCapacitor();
    this.initAuthListener();
    this.initNotificationListener();
    this.initNavigationLogger();
    this.backButtonService.init();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.rxStompService.disconnect();
  }

  // ── Capacitor (StatusBar + Keyboard) ─────────────────────
  private initCapacitor(): void {
    if (!Capacitor.isNativePlatform()) return;

    StatusBar.setStyle({ style: Style.Dark });
    StatusBar.setBackgroundColor({ color: '#0f172a' });

    Keyboard.addListener('keyboardWillShow', () => {
      document.body.classList.add('keyboard-open');
    });
    Keyboard.addListener('keyboardWillHide', () => {
      document.body.classList.remove('keyboard-open');
    });
  }

  // ── Auth listener ─────────────────────────────────────────
  // WebSocket + Push FCM initialisés ici au niveau app
  // (en complément du layout qui appelle pushService.init() au login)
  private initAuthListener(): void {
    this.authService.isUserReady$
      .pipe(takeUntil(this.destroy$))
      .subscribe(isReady => {
        if (isReady && this.authService.isLoggedIn()) {
          const token = this.authService.getToken();

          if (token) {
            // WebSocket
            console.log('🔌 Initialisation WebSocket...');
            this.rxStompService.connect(token);

            // Badge notifications initial
            this.notificationService.getBadge().subscribe({
              next:  (badge) => console.log('📬 Badge:', badge.unreadCount, 'non lues'),
              error: (err)   => console.warn('Erreur badge:', err)
            });

            // Push FCM Android — init si pas déjà fait par le layout
            // (cas de rechargement de page sans repasser par login)
            this.pushNotificationService.init();
          }

          this.accueillirSansGroupe();

        } else if (isReady && !this.authService.isLoggedIn()) {
          this.accueilSansGroupeFait = false;   // la prochaine connexion sera de nouveau accueillie
          // Déconnexion → fermer WebSocket
          this.rxStompService.disconnect();
          // Le token FCM est supprimé par layout.logout()
        }
      });
  }

  // ── Accueil d'un utilisateur sans 2-0 ─────────────────────
  private accueilSansGroupeFait = false;

  /**
   * Un utilisateur connecté qui n'a aucun 2-0 est conduit vers /bienvenue (rejoindre ou créer), quelle que soit la façon dont il
   * s'est connecté (mot de passe, Google, session déjà ouverte) : c'est le seul endroit qui voit tous ces cas.
   * Une seule fois par connexion, et seulement depuis les pages d'entrée : s'il part explorer, on ne le ramène pas.
   */
  private accueillirSansGroupe(): void {
    if (this.accueilSansGroupeFait) return;
    this.accueilSansGroupeFait = true;
    this.authService.getMesGroupes().subscribe(() => {
      if (!this.authService.estSansGroupe()) return;
      // l'adresse réelle du navigateur : au démarrage, la navigation initiale du routeur n'est pas toujours terminée
      const chemin = window.location.pathname.replace(/\/+$/, '') || '/';
      if (['/', '/home', '/dashboard', '/membre2', '/login', '/signup'].includes(chemin)) {
        this.router.navigate(['/bienvenue']);
      }
    });
  }

  // ── Notification toast ────────────────────────────────────
  private initNotificationListener(): void {
    this.notificationService.newNotification$
      .pipe(takeUntil(this.destroy$))
      .subscribe(notification => {
        this.showNotificationToast(notification);
      });
  }

  private showNotificationToast(notification: AppNotification): void {
    const ref = this.snackBar.open(
      notification.title,
      'Voir',
      {
        duration: 5000,
        horizontalPosition: 'end',
        verticalPosition: 'top',
        panelClass: ['notification-toast', `toast-${notification.type?.toLowerCase() ?? 'info'}`]
      }
    );

    ref.onAction().subscribe(() => {
      const url = resolveNotificationUrl(notification.actionUrl, this.authService.isResponsable());
      if (url) {
        this.router.navigateByUrl(url);
      } else {
        this.router.navigate(['/notifications']);
      }
    });
  }

  // ── Navigation logger (debug) ─────────────────────────────
  private finNavigation(): void {
    if (this.minuteurBarre) { clearTimeout(this.minuteurBarre); this.minuteurBarre = null; }
    this.navigationEnCours = false;
  }

  /** Une nouvelle page s'ouvre en haut : le défilement de la page précédente ne doit pas être gardé (les filtres de la même page, si). */
  private remonterEnHaut(url: string): void {
    const page = url.split('?')[0].split('#')[0];
    if (page === this.pageAffichee) return;
    this.pageAffichee = page;
    setTimeout(() => {
      let el: HTMLElement | null = document.querySelector('.page-content');
      while (el) {
        if (el.scrollTop > 0) el.scrollTop = 0;
        el = el.parentElement;
      }
      window.scrollTo(0, 0);
    }, 0);
  }

  private initNavigationLogger(): void {
    this.router.events
      .pipe(takeUntil(this.destroy$))
      .subscribe(event => {
        if (event instanceof NavigationStart) {
          console.log('🔄 NAV START:', event.url);
          // un appui doit toujours produire un signe visible, même quand la page met du temps à répondre
          this.minuteurBarre ??= setTimeout(() => { this.navigationEnCours = true; }, 150);
        } else if (event instanceof NavigationEnd) {
          console.log('✅ NAV END:', event.url);
          this.finNavigation();
          this.remonterEnHaut(event.urlAfterRedirects);
        } else if (event instanceof NavigationCancel || event instanceof NavigationError) {
          this.finNavigation();
        }
        if (event instanceof NavigationCancel) {
          console.warn('⚠️ NAV CANCELLED:', event.url, event);
            console.trace('Stack trace NavigationCancel');
        } else if (event instanceof NavigationError) {
          console.error('❌ NAV ERROR:', event.url, event.error);
        }
      });
  }
}