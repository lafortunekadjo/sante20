import { t } from '../../../core/i18n/traduire';
import {
  Component, OnInit, OnDestroy, Input, Output, EventEmitter,
  ChangeDetectorRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router, NavigationEnd } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { Subject } from 'rxjs';
import { takeUntil, filter } from 'rxjs/operators';
import { AuthService } from '../../../core/services/auth.service';
import { Menu, MenuCategorie } from '../../../core/models/menu.model';

interface NavTab {
  id:     string;
  label:  string;
  /** Clé de traduction : le libellé est traduit à l'affichage, donc toujours à jour quand la langue arrive ou change. */
  cle?:   string;
  icon:   string;
  route:  string;
  badge?: number;
}

@Component({
  selector: 'app-bottom-nav',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule, TranslateModule],
  templateUrl: './bottom-nav.component.html',
  styleUrl:    './bottom-nav.component.scss',
})
export class BottomNavComponent implements OnInit, OnDestroy {

  @Input() unreadCount        = 0;
  @Input() upcomingMatchCount = 0;
  @Input() moreDrawerOpen     = false;
  @Input() set menusCommuns(v: Menu[])           { this._menusCommuns   = v; this.buildTabs(); }
  @Input() set menuCategories(v: MenuCategorie[]) { this._menuCategories = v; this.buildTabs(); }

  @Output() moreClick = new EventEmitter<void>();

  tabs:     NavTab[] = [];
  isHidden = false;

  private _menusCommuns:   Menu[]          = [];
  private _menuCategories: MenuCategorie[] = [];
  private destroy$ = new Subject<void>();

  private readonly HIDDEN_ROUTES = [
    '/login', '/signup', '/reset-password', '/forgot-password',
    '/join/', '/j/', '/adhesion/'
  ];

  constructor(
    private authService: AuthService,
    private router:      Router,
    private cdr:         ChangeDetectorRef,
    private translate:   TranslateService
  ) {}

  ngOnInit(): void {
    // les libellés sont construits en JS : on les refait quand la langue change ou finit de se charger
    this.translate.onLangChange.pipe(takeUntil(this.destroy$)).subscribe(() => { this.buildTabs(); this.cdr.markForCheck(); });
    this.translate.onTranslationChange.pipe(takeUntil(this.destroy$)).subscribe(() => { this.buildTabs(); this.cdr.markForCheck(); });

    this.authService.isUserReady$.pipe(
      takeUntil(this.destroy$)
    ).subscribe(ready => {
      if (ready) this.buildTabs();
      this.cdr.markForCheck();
    });

    this.authService.currentGroupeId$.pipe(
      takeUntil(this.destroy$)
    ).subscribe(() => {
      this.buildTabs();
      this.cdr.markForCheck();
    });

    // FIX : reconstruire les tabs quand groupeActifAccess change
    // (switch de groupe ou chargement initial des groupes)
    // Permet de refléter estResponsableGroupe/roleCustom sur mobile
    this.authService.groupeActifAccess$.pipe(
      takeUntil(this.destroy$)
    ).subscribe(() => {
      this.buildTabs();
      this.cdr.markForCheck();
    });

    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd),
      takeUntil(this.destroy$)
    ).subscribe((e: any) => {
      this.isHidden = this.shouldHide(e.urlAfterRedirects);
      this.cdr.markForCheck();
    });

    this.isHidden = this.shouldHide(this.router.url);
    this.buildTabs();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private buildTabs(): void {
    if (!this.authService.isLoggedIn()) {
      this.tabs = [];
      this.cdr.markForCheck();
      return;
    }

    const roles   = this.authService.getRoles() || [];
    const groupe  = this.authService.getGroupe();
    const hasGroup = !!groupe && groupe > 0;

    const isAdmin      = roles.some(r => r === 'ADMIN'      || r === 'ROLE_ADMIN');
    const isPartenaire = roles.some(r => r === 'PARTENAIRE' || r === 'ROLE_PARTENAIRE');

    // FIX : utiliser authService.isResponsable() qui lit groupeActifAccess
    // plutôt que les rôles JWT — couvre :
    // - users avec ROLE_RESPONSABLE (grand écran, déjà marchait)
    // - users avec ROLE_MEMBRE mais estResponsableGroupe=true (mobile, fusionnés)
    // - users avec ROLE_MEMBRE mais roleCustom assigné
    const isResponsable = !isAdmin && !isPartenaire && this.authService.isResponsable();
    const isMembre      = !isAdmin && !isPartenaire && !isResponsable
                          && roles.some(r => r === 'MEMBRE' || r === 'ROLE_MEMBRE');

    const accueil: NavTab = { id: 'home', label: t('admin.home'), cle: 'admin.home', icon: 'home', route: '/home' };
    let contenu: NavTab[];

    if (isAdmin) {
      contenu = [
        accueil,
        { id: 'groups', label: t('admin.groups'), cle: 'admin.groups',      icon: 'group',      route: '/admin/groupes' },
        { id: 'users',  label: t('menu.items.USER'), cle: 'menu.items.USER', icon: 'person',     route: '/admin/utilisateurs' },
        { id: 'suivi',  label: 'Suivi',                                      icon: 'monitoring', route: '/admin/suivi-parcours' },
      ];

    } else if (isResponsable && hasGroup) {
      // Tout ce que l'utilisateur a le droit de voir, classé par pertinence : les 4 premiers vont dans la barre, le reste dans « Plus ».
      contenu = this.onglets(accueil);

    } else if (isMembre && hasGroup) {
      contenu = [
        accueil,
        { id: 'actus',   label: 'Actus',   icon: 'newspaper', route: '/actualites' },
        { id: 'tableau', label: 'Tableau', icon: 'dashboard', route: '/membre/dashboard' },
        ...this.deMenusCommuns(),
      ];

    } else if (isPartenaire) {
      contenu = [
        accueil,
        { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', route: '/partenaire/dashboard' },
        { id: 'pubs', label: t('admin.publicites.publicites'), cle: 'admin.publicites.publicites', icon: 'campaign', route: '/partenaire/publicite' },
      ];

    } else {
      contenu = [accueil, { id: 'explorer', label: t('menu.items.EXPLORER'), cle: 'menu.items.EXPLORER', icon: 'explore', route: '/explorer' }];
    }

    // Chat : masqué le temps de finaliser la fonctionnalité (la route /chat reste en place)
    const CHAT_ACTIF = false;
    if (CHAT_ACTIF && (isResponsable || isMembre) && hasGroup) {
      contenu.push({
        id: 'chat', label: 'Chat', icon: 'chat_bubble_outline',
        route: '/chat',
        badge: this.unreadCount > 0 ? this.unreadCount : undefined
      });
    }

    // « Plus » reste toujours le dernier onglet (profil, langue, changement de groupe, tous les autres menus)
    const sansDoublon = contenu.filter((o, i) => contenu.findIndex(x => x.route === o.route) === i);
    this.tabs = [
      ...sansDoublon.slice(0, BottomNavComponent.ONGLETS_CONTENU),
      { id: 'more', label: t('ui.ts_plus_32ba'), cle: 'ui.ts_plus_32ba', icon: 'more_horiz', route: '' }
    ];
    this.cdr.markForCheck();
  }

  /** Nombre d'onglets de menus dans la barre, « Plus » en plus. Passer à 5 pour une barre à 6 onglets. */
  private static readonly ONGLETS_CONTENU = 4;

  /** Ordre d'importance des menus de gestion : membres, matchs, caisse, configuration. Viennent ensuite l'accueil, les compétitions, le reste. */
  private static readonly PRIORITES: RegExp[] = [/membre/, /match/, /caisse|financ|cotisation|tr[ée]sor/, /config|param[èe]tre|r[ée]glage/];
  private static readonly RANG_ACCUEIL = 4;
  private static readonly RANG_COMPETITION = 5;
  private static readonly RANG_AUTRE = 10;

  /** Onglets d'un utilisateur qui gère (responsable, ou membre avec un rôle personnalisé) : ses menus réels, du plus au moins pertinent. */
  private onglets(accueil: NavTab): NavTab[] {
    const classes: { rang: number; onglet: NavTab }[] = [{ rang: BottomNavComponent.RANG_ACCUEIL, onglet: accueil }];
    let ordre = 0;
    for (const cat of this._menuCategories) {
      if (cat.code === 'COMPETITION') continue;                 // catégorie ajoutée par l'appli (plusieurs liens) : un seul onglet « Compétitions » ci-dessous
      for (const m of cat.menus) {
        if (!m.route || m.actif === false) continue;
        const texte = `${m.code} ${m.route} ${m.label}`.toLowerCase();
        const p = BottomNavComponent.PRIORITES.findIndex(r => r.test(texte));
        const rang = p >= 0 ? p : /competition|comp[ée]tition/.test(texte) ? BottomNavComponent.RANG_COMPETITION
                                                                              : BottomNavComponent.RANG_AUTRE + ordre++ / 1000;
        classes.push({
          rang,
          onglet: {
            id: 'menu-' + m.code, label: m.label, cle: 'menu.items.' + m.code, icon: m.icone || 'folder', route: m.route,
            badge: p === 1 && this.upcomingMatchCount > 0 ? this.upcomingMatchCount : undefined
          }
        });
      }
    }
    if (!this.authService.isPartenaire() && !classes.some(c => c.onglet.route.startsWith('/competitions'))) {
      classes.push({ rang: BottomNavComponent.RANG_COMPETITION, onglet: { id: 'competitions', label: t('competition.nav.competitions'), cle: 'competition.nav.competitions', icon: 'emoji_events', route: '/competitions' } });
    }
    return classes.sort((a, b) => a.rang - b.rang).map(c => c.onglet);
  }

  /** Menus communs à tous les membres du groupe (hors ceux déjà proposés), pour compléter la barre d'un membre simple. */
  private deMenusCommuns(): NavTab[] {
    return this._menusCommuns
      .filter(m => m.route && m.actif !== false)
      .map(m => ({ id: 'commun-' + m.code, label: m.label, cle: 'menu.items.' + m.code, icon: m.icone || 'folder', route: m.route as string }));
  }

  private hasMenuInCategories(keyword: string): boolean {
    return this._menuCategories.some(c =>
      c.code.toUpperCase().includes(keyword) ||
      c.menus.some(m => m.code.toUpperCase().includes(keyword))
    );
  }

  private hasMenuCommun(code: string): boolean {
    return this._menusCommuns.some(m => m.code.toUpperCase() === code.toUpperCase());
  }

  private shouldHide(url: string): boolean {
    if (!this.authService.isLoggedIn()) return true;
    return this.HIDDEN_ROUTES.some(r => url.startsWith(r));
  }

  isTabActive(tab: NavTab): boolean {
    if (tab.id === 'more') return this.moreDrawerOpen;
    return this.router.url.startsWith(tab.route);
  }

  onTabClick(tab: NavTab): void {
    if (tab.id === 'more') {
      this.moreClick.emit();
      return;
    }
    if (tab.route) {
      this.router.navigate([tab.route]);
    }
    try {
      const cap = (window as any).Capacitor;
      if (cap?.isPluginAvailable?.('Haptics')) {
        cap.Plugins.Haptics.impact({ style: 'light' });
      }
    } catch {}
  }
}