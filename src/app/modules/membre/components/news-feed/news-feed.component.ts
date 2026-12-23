import { t } from '../../../../core/i18n/traduire';
import { Component, OnInit, OnDestroy, HostListener } from '@angular/core';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { CommonModule } from '@angular/common';
import { StatsService } from '../../../../core/services/stats.service';
import { ClassementEquipes } from '../../../../core/models/stats.model';
import { forkJoin, Observable, BehaviorSubject, of, Subject, lastValueFrom } from 'rxjs';
import { catchError, finalize, map, switchMap, tap, takeUntil } from 'rxjs/operators';
import { Evenement } from '../../../../core/models/evenement.model';
import { Match, TypeMatch, getScores, groupeCreateurDe } from '../../../../core/models/match.model';
import { Contribution, ContributionIndividuelle } from '../../../../core/models/contribution.model';
import { Membre } from '../../../../core/models/membre.model';
import { Presence } from '../../../../core/models/presence.model';
import { Groupe } from '../../../../core/models/groupe.model';
import { GeneralService } from '../../../../core/services/general.service';
import { MatchService } from '../../../../core/services/match.service';
import { ContributionService } from '../../../../core/services/contribution.service';
import { MembreService } from '../../../../core/services/membre.service';
import { GroupeService } from '../../../../core/services/groupe.service';
import { Exercice, FinancesService, MouvementCaisse, TypeContribution } from '../../../../core/services/finances.service';
import { CollecteEnCours } from '../../../../core/models/collecte.model';
import { MatDialog } from '@angular/material/dialog';
import { MediaPreviewDialogComponent } from '../media-preview-dialog/media-preview-dialog.component';
import { AuthService } from '../../../../core/services/auth.service';
import { environment } from '../../../../environment';
import { MatIconModule } from '@angular/material/icon';
import { MatchPresenceDialogComponent } from '../match-presence-dialog/match-presence-dialog.component';
import { ContributionDialogComponent } from '../../../responsable/components/contribution-dialog/contribution-dialog.component';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatMenuModule } from "@angular/material/menu"; 
import { TranslateModule } from '@ngx-translate/core';
import { CalendarComponent } from '../../../responsable/components/calendar/calendar.component';
import { MatSnackBar } from '@angular/material/snack-bar';
import { PresenceService } from '../../../../core/services/presence.service';
import { PubliciteBannerComponent } from '../../../publicite/publicite-banner/publicite-banner.component';
import { PubliciteAffichageComponent } from '../../../publicite/publicite-affichage/publicite-affichage.component';
import { PubliciteFeedComponent } from '../../../publicite/publicite-feed/publicite-feed.component';
import { DirectCardComponent } from '../../../../shared/components/direct-card/direct-card.component';
import { MvpVoteCardComponent } from '../mvp-vote-card/mvp-vote-card.component';
import { Announcement, AnnouncementService } from '../../../../core/services/announcement.service';
import { DevisePipe } from '../../../../core/pipes/devise.pipe';
import { ExportClassementComponent } from '../../../../shared/components/export-classement/export-classement.component';
import { LigneExportClassement } from '../../../../core/models/stats.model';
import { nomComplet } from '../../../../core/utils/nom';
import { CATEGORIES_MATCH } from '../../../../core/models/match.model';
import { FicheMatchService, ResumeFiche } from '../../../../core/services/fiche-match.service';
import { RouterModule } from '@angular/router';
import { NotationService } from '../../../../core/services/notation.service';
import { ClassementNotesComponent } from '../../../../shared/components/classement-notes/classement-notes.component';

// // Interface Exercice
// interface Exercice {
//   id: number;
//   nom: string;
//   dateDebut: string;
//   dateFin: string;
//   actif: boolean;
//   cloture: boolean;
// }

import { AnnoncePresenceComponent } from '../../../../shared/components/annonce-presence/annonce-presence.component';

@Component({
  selector: 'app-news-feed',
  standalone: true,
  imports: [AnnoncePresenceComponent, ClassementNotesComponent, DirectCardComponent, RouterModule, ExportClassementComponent, DevisePipe, 
    CommonModule,
    MatCardModule,
    MatButtonModule,
    MatExpansionModule,
    MatProgressSpinnerModule,
    MatIconModule,
    MatTooltipModule,
   MvpVoteCardComponent,
    MatMenuModule,
    TranslateModule,
     PubliciteBannerComponent,
    PubliciteAffichageComponent,
    PubliciteFeedComponent
  ],
  templateUrl: './news-feed.component.html',
  styleUrls: ['./news-feed.component.scss']
})
export class NewsFeedComponent implements OnInit, OnDestroy {
  
  private destroy$ = new Subject<void>();
  
    // ✅ AJOUT: Ville pour ciblage publicitaire
    public canShowFeedAd = false;
  userVille: string | undefined;
  isLoading: boolean = true;
  currentEvents: Evenement[] = [];
  recentMatches: Match[] = [];
  ongoingContributions: { contribution: TypeContribution; individuelles: any[] }[] = [];
  /** Collectes d'événements ouvertes (le serveur écarte celles dont le membre connecté est le membre concerné). */
  collectesEvenements: CollecteEnCours[] = [];
  /** Cotisations et collectes d'événements, prêtes à afficher, les plus urgentes d'abord. */
  collectesFeed: CollecteFeed[] = [];
  upcomingBirthdays: { membre: Membre; date: Date }[] = [];
  groupAnnouncements: Announcement[] = [];
  topScorers: { membre: Membre; buts: number }[] = [];
  topPassers: { membre: Membre; passes: number }[] = [];

  // Lignes exportables en image : plus longues que les 5 affichées, pour choisir combien en partager
  exportButeurs: LigneExportClassement[] = [];
  exportPasseurs: LigneExportClassement[] = [];
  exportEquipes: LigneExportClassement[] = [];
  readonly colonnesEquipes = ['J', 'V', 'N', 'D', '+/-', 'Pts'];

  /** Feuilles que ce membre peut saisir (scribe désigné ou saisie ouverte à tous). */
  mesSaisies: ResumeFiche[] = [];

  /** Nombre de coéquipiers que je peux encore noter (notation anonyme par les joueurs). */
  coequipiersANoter = 0;

  // ── Période des classements : la saison en cours (par défaut), une année civile ou tout l'historique
  periodeClassement: 'saison' | 'annee' | 'tout' = 'saison';
  anneeClassement = new Date().getFullYear();
  /** Catégorie de match retenue pour les classements de joueurs ('' = toutes). */
  categorieClassement = '';
  readonly categoriesClassement = CATEGORIES_MATCH;

  /** Années proposées : celles où il y a eu des matchs, plus l'année en cours. */
  get anneesClassement(): number[] {
    const annees = new Set<number>([new Date().getFullYear()]);
    for (const p of this.allPresences$.value) {
      if (p.match?.dateMatch) annees.add(new Date(p.match.dateMatch).getFullYear());
    }
    return Array.from(annees).sort((a, b) => b - a);
  }

  get libellePeriodeClassement(): string {
    const categorie = this.categorieClassement ? ` · ${t('MATCH.CATEGORIES.' + this.categorieClassement)}` : '';
    if (this.periodeClassement === 'annee') return `Année ${this.anneeClassement}${categorie}`;
    if (this.periodeClassement === 'tout') return `Toutes les saisons${categorie}`;
    return this.exerciceNom + categorie;
  }

  changerPeriodeClassement(periode: 'saison' | 'annee' | 'tout'): void {
    this.periodeClassement = periode;
    this.recalculerClassements();
  }

  changerAnneeClassement(annee: number | string): void {
    this.anneeClassement = Number(annee);
    this.recalculerClassements();
  }

  changerCategorieClassement(categorie: string): void {
    this.categorieClassement = categorie;
    this.recalculerClassements();
  }

  /**
   * Présences prises en compte : matchs de la période, comptés comme « joués » (avec un rapporteur) et de la catégorie
   * choisie — les mêmes règles que le tableau de bord du responsable.
   */
  private presencesDuClassement(): Presence[] {
    return this.allPresences$.value.filter(p => {
      const match: any = p.match;
      const date = match?.dateMatch;
      if (!date) return false;
      if (!match.rapporteur && !(match.rapporteurNomOccasionnel ?? '').toString().trim()) return false;
      if ((match.statutFiche ?? 'VALIDEE') !== 'VALIDEE') return false;   // feuille encore en saisie ou à valider
      if (this.categorieClassement && match.categorie !== this.categorieClassement) return false;
      if (this.periodeClassement === 'tout') return true;
      if (this.periodeClassement === 'annee') return new Date(date).getFullYear() === this.anneeClassement;
      return this.isDateInCurrentExercice(date);
    });
  }

  private recalculerClassements(): void {
    this.calculateStats(this.presencesDuClassement(), this.allMembresValue);
    this.classementEquipes = null;
    this.exportEquipes = [];
    if (this.classementVue === 'equipes') this.chargerClassementEquipes();
  }
  allMembres$: Observable<Membre[]>;
  allPresences$: BehaviorSubject<Presence[]> = new BehaviorSubject<Presence[]>([]);
  apiBaseUrl = environment.apiUrl;
  mediaBlobUrls: { [key: string]: { url: string; type: string } } = {};
  mediaLoadingErrors: { [key: string]: boolean } = {};
  allPresences: Presence[] = [];
  showAllMatches: boolean = false;
  allMatches: Match[] = [];
  allMembresValue: Membre[]=[]
  
  // Groupe actif pour les matchs amicaux
  groupeActif: Groupe | null = null;
    groupeId: number | null = null;

    // Variables pour le tactile (Swipe)
  private touchStartX = 0;
  private touchEndX = 0;
    
  
  // ✅ NOUVEAU: Exercice en cours
  exerciceEnCours: Exercice | null = null;
  exerciceId: number | undefined 
  exerciceDateDebut: Date | null = null;
  exerciceDateFin: Date | null = null;
  isOpeningDialog = false;
  activeTab: 'actus' | 'matchs' | 'stats' | 'annonces' = 'actus';

  // ── Classements : joueurs (déjà chargés avec le fil) ou équipes (chargées à la demande)
  classementVue: 'joueurs' | 'equipes' = 'joueurs';
  classementEquipes: ClassementEquipes | null = null;
  classementChargement = false;
  classementErreur = false;

  choisirClassement(vue: 'joueurs' | 'equipes'): void {
    this.classementVue = vue;
    if (vue === 'equipes' && !this.classementEquipes && !this.classementChargement) this.chargerClassementEquipes();
  }

  /** Bornes de la période choisie pour les classements (mêmes règles que le classement des équipes). */
  private bornesClassement(): { debut?: string; fin?: string } {
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (this.periodeClassement === 'annee') return { debut: `${this.anneeClassement}-01-01`, fin: `${this.anneeClassement}-12-31` };
    if (this.periodeClassement === 'tout') return { debut: '2000-01-01' };
    return { debut: this.exerciceDateDebut ? iso(this.exerciceDateDebut) : undefined, fin: this.exerciceDateFin ? iso(this.exerciceDateFin) : undefined };
  }

  get debutClassement(): string | undefined { return this.bornesClassement().debut; }

  get finClassement(): string | undefined { return this.bornesClassement().fin; }

  chargerClassementEquipes(): void {
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    this.classementChargement = true;
    this.classementErreur = false;
    let debut: string | undefined = this.exerciceDateDebut ? iso(this.exerciceDateDebut) : undefined;
    let fin: string | undefined = this.exerciceDateFin ? iso(this.exerciceDateFin) : undefined;
    if (this.periodeClassement === 'annee') {
      debut = `${this.anneeClassement}-01-01`;
      fin = `${this.anneeClassement}-12-31`;
    } else if (this.periodeClassement === 'tout') {
      debut = '2000-01-01';
      fin = undefined;   // jusqu'à aujourd'hui
    }
    this.statsService.getClassementEquipes(debut, fin).pipe(takeUntil(this.destroy$)).subscribe({
      next: c => {
        this.classementEquipes = c;
        this.exportEquipes = c.interne.map((t, i) => ({
          rang: i + 1, nom: t.equipe,
          cellules: [String(t.joues), String(t.victoires), String(t.nuls), String(t.defaites), this.differenceDe(t.butsPour, t.butsContre), String(t.points)]
        }));
        this.classementChargement = false;
      },
      error: () => { this.classementErreur = true; this.classementChargement = false; }
    });
  }

  differenceDe(pour: number, contre: number): string {
    const d = pour - contre;
    return d > 0 ? '+' + d : String(d);
  }
  isLightboxOpen = false;
  activeMediaList: any[] = [];
  currentMediaIndex = 0;

  lightbox: { open: boolean; urls: string[]; index: number; match: any } =
    { open: false, urls: [], index: 0, match: null };
  expandedAnnouncements = new Set<number>();
  readonly maxTextLength = 150;

  constructor(
    private generalService: GeneralService,
    private matchService: MatchService,
    private contributionService: ContributionService,
    private membreService: MembreService,
    private groupeService: GroupeService,
    private financesService: FinancesService,
    private authService: AuthService,
    private ficheMatchService: FicheMatchService,
    private notationService: NotationService,
    private statsService: StatsService,
    private presenceService: PresenceService,
    private dialog: MatDialog,
    private snackBar: MatSnackBar,
    private financeService: FinancesService,
    private announcementService: AnnouncementService

  ) {
    this.allMembres$ = this.membreService.getAllMembres();
  }

  ngOnInit(): void {
    this.ficheMatchService.mesSaisies().pipe(takeUntil(this.destroy$)).subscribe({ next: l => this.mesSaisies = l, error: () => this.mesSaisies = [] });
    this.notationService.mesMatchs().pipe(takeUntil(this.destroy$)).subscribe({
      next: l => this.coequipiersANoter = l.reduce((s, m) => s + m.aNoter, 0), error: () => this.coequipiersANoter = 0 });
    this.groupeId = this.authService.getGroupe();
    this.loadGroupeAndExercice();
    this.loadAnnouncements();
  }

  toggleExpand(id: number | undefined): void {
  if (!id) return;
  if (this.expandedAnnouncements.has(id)) {
    this.expandedAnnouncements.delete(id);
  } else {
    this.expandedAnnouncements.add(id);
  }
}

isExpanded(id: number | undefined): boolean {
  return id ? this.expandedAnnouncements.has(id) : false;
}

// Ouvre la visionneuse au clic sur une image
  openLightbox(mediaList: any[], startIndex: number): void {
    if (!mediaList || mediaList.length === 0) return;
    this.activeMediaList = mediaList;
    this.currentMediaIndex = startIndex;
    this.isLightboxOpen = true;
    document.body.style.overflow = 'hidden'; // Bloque le scroll en arrière-plan
  }

  closeLightbox(): void {
    this.isLightboxOpen = false;
    document.body.style.overflow = 'auto'; // Rétablit le scroll
  }

  nextMedia(event?: Event): void {
    if (event) event.stopPropagation();
    if (this.currentMediaIndex < this.activeMediaList.length - 1) {
      this.currentMediaIndex++;
    } else {
      this.currentMediaIndex = 0; // Boucle au début
    }
  }

  prevMedia(event?: Event): void {
    if (event) event.stopPropagation();
    if (this.currentMediaIndex > 0) {
      this.currentMediaIndex--;
    } else {
      this.currentMediaIndex = this.activeMediaList.length - 1; // Boucle à la fin
    }
  }

  // Écouteur clavier pour Ordi (Flèches et Échap)
  @HostListener('window:keydown', ['$event'])
  handleKeyboardEvent(event: KeyboardEvent): void {
    if (!this.isLightboxOpen) return;
    
    if (event.key === 'ArrowRight') this.nextMedia();
    if (event.key === 'ArrowLeft') this.prevMedia();
    if (event.key === 'Escape') this.closeLightbox();
  }

  // Gestion du Tactile sur Smartphone (Swipe)
  onTouchStart(event: TouchEvent): void {
    this.touchStartX = event.changedTouches[0].clientX;
  }

  onTouchEnd(event: TouchEvent): void {
    this.touchEndX = event.changedTouches[0].clientX;
    this.handleSwipe();
  }

  private handleSwipe(): void {
    const swipeThreshold = 50; // Distance minimale en pixels pour valider le swipe
    const diffX = this.touchStartX - this.touchEndX;

    if (Math.abs(diffX) > swipeThreshold) {
      if (diffX > 0) {
        this.nextMedia(); // Glissement vers la gauche -> Suivant
      } else {
        this.prevMedia(); // Glissement vers la droite -> Précédent
      }
    }
  }

shouldTruncate(content: string): boolean {
  return content ? content.length > this.maxTextLength : false;
}

  loadAnnouncements(): void {
    const userId = this.authService.getUserId();
    if (!this.groupeId || !userId) return;

    // On lance la récupération des annonces et des membres en parallèle
    forkJoin({
      announcements: this.announcementService.getByGroupe(this.groupeId),
      membres: this.membreService.getAllMembres()
    }).subscribe({
      next: ({ announcements, membres }) => {
        // 1. On trouve le membre connecté grâce à son ID utilisateur
        const currentMembre = membres.find(m => m.user?.id === userId);

        if (!currentMembre) {
          // Par sécurité, si le membre n'est pas trouvé, on n'affiche que les annonces globales
          this.groupAnnouncements = announcements.filter(a => !a.equipeId && !a.roleCible);
          return;
        }

    

        // 2. Extraction des facteurs de ciblage (Équipe et Rôle)
        const userEquipeId = currentMembre.equipe?.id || (currentMembre as any).equipeId;
        const userRoleId = currentMembre.roleCustom?.id || currentMembre.roleCustom?.id || (currentMembre as any).roleId;
     
        // 3. Application du filtre à double facteur
        this.groupAnnouncements = announcements.filter(announcement => {
          
          // Facteur A : L'annonce est générale à tout le groupe (aucun ciblage)
          const isGlobal = !announcement.equipeId && !announcement.roleCible;

          // Facteur B : L'annonce cible spécifiquement l'équipe du membre
          const isForMyTeam = !!(userEquipeId && announcement.equipeId === userEquipeId);

          // Facteur C : L'annonce cible spécifiquement le rôle du membre
          const isForMyRole = !!(userRoleId && announcement.roleCible === userRoleId);

          // Sécurité additionnelle : L'annonce doit être active
          const isActif = announcement.actifSeulement !== false;

          return (isGlobal || isForMyTeam || isForMyRole) && isActif;
        });

        // 4. Tri par date décroissante (de la plus récente à la plus ancienne)
        this.groupAnnouncements.sort((a, b) => {
          const dateA = a.date ? new Date(a.date).getTime() : 0;
          const dateB = b.date ? new Date(b.date).getTime() : 0;
          return dateB - dateA;
        });
      },
      error: (err) => {
        console.error('Erreur lors du chargement ou du filtrage des annonces :', err);
      }
    });
  }



  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.allPresences$.complete();
    Object.values(this.mediaBlobUrls).forEach(({ url }) => window.URL.revokeObjectURL(url));
  }

  // ===== CHARGEMENT DU GROUPE ET DE L'EXERCICE EN COURS =====
  
  private loadGroupeAndExercice(): void {
    const userId = this.authService.getUserId();
    const groupeId = this.authService.getGroupe();

   
    
    if (!userId || !groupeId) {
      console.error('User ID ou Groupe ID non trouvé');
      this.loadFeedData();
      return;
    }

    // Charger le groupe et l'exercice en parallèle
    forkJoin({
      groupe: this.groupeService.getGroupe(userId),
      exercice: this.financesService.getExerciceActif(groupeId).pipe(
        catchError(err => {
          console.warn('Pas d\'exercice actif trouvé:', err);
          return of(null);
        })
      )
    }).pipe(
      takeUntil(this.destroy$)
    ).subscribe({
      next: ({ groupe, exercice }) => {
        this.groupeActif = groupe;
        
        if (exercice) {
          this.exerciceEnCours = exercice;
          this.exerciceId=exercice.id
          this.exerciceDateDebut = new Date(exercice.dateDebut);
          this.exerciceDateFin = new Date(exercice.dateFin);
          
        }

          if (groupe?.ville) {
          this.userVille = groupe.ville.nom;
        }
        
        this.loadFeedData();
      },
      error: (err) => {
        console.error('Erreur chargement groupe/exercice:', err);
        this.loadFeedData();
      }
    });
  }

  // ===== MÉTHODE CLÉ: Vérifier si une date est dans l'exercice en cours =====
  
  private isDateInCurrentExercice(date: Date | string): boolean {
    if (!this.exerciceDateDebut || !this.exerciceDateFin) {
      return true; // Si pas d'exercice défini, tout afficher
    }
    
    const checkDate = typeof date === 'string' ? new Date(date) : date;
    checkDate.setHours(0, 0, 0, 0);
    
    const start = new Date(this.exerciceDateDebut);
    start.setHours(0, 0, 0, 0);
    
    const end = new Date(this.exerciceDateFin);
    end.setHours(23, 59, 59, 999);
    
    return checkDate >= start && checkDate <= end;
  }

  // ===== MÉTHODE CLÉ: Obtenir les noms d'équipes selon le type de match =====

 getEquipeNames(match: any): [string, string] {
    if (!match || !match.typeMatch) return ['Équipe 1', 'Équipe 2'];

    switch (match.typeMatch) {
      case 'INTERNE':
      case 'DUEL':
        // ✅ Récupération adaptative pour l'Équipe 1 (Vérifie l'objet complet, puis le champ à plat)
        const team1 = match.equipe1?.nom || 
                      match.equipe1?.libelle || 
                      match.equipe1Nom || 
                      'Équipe 1';

        // ✅ Récupération adaptative pour l'Équipe 2
        const team2 = match.equipe2?.nom || 
                      match.equipe2?.libelle || 
                      match.equipe2Nom || 
                      'Équipe 2';
                      
        return [team1, team2];

      case 'AMICAL':
        // Équipe 1 = le groupe qui a créé le match (pas forcément le nôtre : un amical créé par l'adversaire figure aussi ici)
        const localeName = groupeCreateurDe(match)?.abreviation || groupeCreateurDe(match)?.nom ||
                           this.groupeActif?.abreviation || this.groupeActif?.nom || 'Locale';
                           
        let adversaireName = 'Adverse';
        
        // Extraction adaptative du nom de l'adversaire extérieur
        if (match.groupeAdverse) {
          adversaireName = match.groupeAdverse.abreviation || 
                           match.groupeAdverse.nom || 
                           match.groupeAdverse.libelle;
        } else if (match.equipe2?.nom) {
          adversaireName = match.equipe2.nom;
        } else if (match.equipe2Nom) {
          adversaireName = match.equipe2Nom;
        }
        
        return [localeName, adversaireName];

      case 'ANNIVERSAIRE':
        return ['Équipe Fêtés', 'Équipe Adverse'];

      default:
        return ['Équipe 1', 'Équipe 2'];
    }
  }

  // ===== MÉTHODE: Obtenir le titre du match =====

  getMatchTitle(match: Match): string {
    if (!match || !match.typeMatch) return 'Match';



    const [team1, team2] = this.getEquipeNames(match);

    switch (match.typeMatch) {
      case 'INTERNE':
      case 'DUEL':
      case 'AMICAL':
        return `${team1} vs ${team2}`;

      case 'ANNIVERSAIRE':
        const fetes = match.membresAnniversaire?.map(m => m.prenom).join(', ') || '';
        return fetes ? `Anniversaire de ${fetes}` : 'Match Anniversaire';

      default:
        return `${team1} vs ${team2}`;
    }
  }

  // ===== MÉTHODE: Obtenir le label du type de match =====

  getTypeMatchLabel(type: TypeMatch | undefined): string {
    if (!type) return 'Match';
    const labels: Record<TypeMatch, string> = {
      'INTERNE': t('ui.ts_match_interne_b305'),
      'DUEL': 'Duel',
      'AMICAL': t('invite.match.type'),
      'ANNIVERSAIRE': t('ui.ts_match_anniversaire_bed5')
    };
    return labels[type] || 'Match';
  }

  // ===== FILTRER LES MATCHS RÉCENTS (MODIFIÉ POUR EXERCICE) =====
  
  private filterAndSortRecentMatches(matches: Match[], allPresences: Presence[], today: Date): Match[] {
    const playedMatchIds = new Set<number>();
    
    // Un match est « joué » quand des joueurs ont joué ET qu'il a un rapporteur (l'arbitre est facultatif)
    for (const p of allPresences) {
      const match: any = p.match;
      if (p.aJoue === true && match?.id && (match.rapporteur || (match.rapporteurNomOccasionnel ?? '').toString().trim())) {
        playedMatchIds.add(match.id);
      }
    }

    // Filtrer par exercice en cours si disponible
    const startDate = this.exerciceDateDebut || new Date(today.getTime() - 60 * 24 * 60 * 60 * 1000);
    const endDate = this.exerciceDateFin || today;
    
    return matches
      .filter(m => {
        const matchDate = new Date(m.dateMatch);
        
        // Le match doit être dans l'exercice en cours
        const isInExercice = this.isDateInCurrentExercice(matchDate);
        
        // Le match doit avoir été joué
        const hasBeenPlayed = playedMatchIds.has(m.id);
        
        // Le match ne doit pas être dans le futur
        const isNotFuture = matchDate <= today;
        
        return isInExercice && hasBeenPlayed && isNotFuture;
      })
      .sort((a, b) => new Date(b.dateMatch).getTime() - new Date(a.dateMatch).getTime());
  }

get matchesToDisplay(): Match[] {
    if (!this.recentMatches || this.recentMatches.length === 0) {
      return [];
    }

    // Si l'utilisateur clique sur "Voir plus", on affiche les 5 matchs max
    if (this.showAllMatches) {
      return this.recentMatches.slice(0, 5);
    }

    // Par défaut, on n'affiche que les 2 premiers matchs joués
    return this.recentMatches.slice(0, 1);
  }

  toggleDisplay(): void {
    this.showAllMatches = !this.showAllMatches;
  }

  

  

  // ===== CHARGEMENT DES DONNÉES (MODIFIÉ POUR EXERCICE) =====
  
 loadFeedData(): void {
  this.isLoading = true;
  this.ongoingContributions = [];

  const mainData$ = forkJoin({
    events: this.generalService.getAllEvenements(),
    matches: this.matchService.getMatchesByExercice(this.exerciceId!),
    contributions: this.financeService.getTypesContributionByExercice(this.exerciceId),
    membres: this.membreService.getAllMembres(),
    presences: this.matchService.getAllPresences(),
    collectes: this.financeService.getCollectesOuvertes().pipe(catchError(() => of([] as CollecteEnCours[])))
  });

  mainData$.pipe(
    // 1. Mise à jour des sujets et stockage local des membres pour getStaticMembreName
    tap(({ presences, membres }) => {
      this.allPresences$.next(presences);
      // On s'assure que la liste des membres est disponible pour les fonctions synchrones
      this.allMembresValue = membres; 
    }),

    // 2. Traitement des données et déclenchement des appels imbriqués pour les contributions
    switchMap(({ events, matches, contributions, membres, presences, collectes }) => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      this.collectesEvenements = collectes;

      // --- FILTRAGE ÉVÉNEMENTS & MATCHS ---
      // « Événements en cours » : ceux de la semaine. Leur collecte, s'il y en a une, est dans « Contributions en cours ».
      const semaine = 7 * 86400000;
      this.currentEvents = events.filter(e => {
        const eventDate = new Date(e.dateEvenement);
        return Math.abs(eventDate.getTime() - today.getTime()) <= semaine && this.isDateInCurrentExercice(eventDate);
      });

      this.recentMatches = this.filterAndSortRecentMatches(matches, presences, today);
      this.allMatches = matches.filter(m => this.isDateInCurrentExercice(m.dateMatch));

      // --- ANNIVERSAIRES (Les 10 prochains) ---
      this.upcomingBirthdays = membres
        .filter(m => !!m.dateNaissance)
        .map(m => {
          const birthDate = new Date(m.dateNaissance);
          let nextBirthDate = new Date(today.getFullYear(), birthDate.getMonth(), birthDate.getDate());
          if (nextBirthDate < today) nextBirthDate.setFullYear(today.getFullYear() + 1);
          return { membre: m, date: nextBirthDate };
        })
        .sort((a, b) => a.date.getTime() - b.date.getTime())
        .slice(0, 10);

      // --- TOP SCORERS & PASSERS ---
      const presencesExercice = presences.filter(p => p.match?.dateMatch && this.isDateInCurrentExercice(p.match.dateMatch));
      this.calculateStats(this.presencesDuClassement(), membres);

      // --- GESTION DES CONTRIBUTIONS (Flux réactif propre) ---
      const activeContribs = contributions.filter(c => c.actif === true);
      
      if (activeContribs.length === 0) {
        return of({ recentMatches: this.recentMatches, contributions: [] });
      }

      const contribObservables = activeContribs.map(contrib => 
        this.financeService.getHistoriqueContrib(contrib.id || 0).pipe(
          map(individuelles => ({
            contribution: contrib,
            // ON MAPPE LE NOM ICI POUR ÉVITER LE BLANC DANS LE HTML
            individuelles: individuelles.map(indiv => ({
              ...indiv,
              displayName: this.getStaticMembreName(indiv.membre)
            }))
          }))
        )
      );

      return forkJoin(contribObservables).pipe(
        map(results => ({ recentMatches: this.recentMatches, contributions: results }))
      );
    }),

    // 3. Préchargement des médias après avoir récupéré les contributions
    switchMap(({ recentMatches, contributions }) => {
      this.ongoingContributions = contributions;
      this.collectesFeed = this.composerCollectes();
      const token = this.authService.getToken();
      
      if (!token || !recentMatches.length) return of(null);

      const mediaObservables: Observable<any>[] = [];
      recentMatches.forEach(match => {
        match.mediaUrls?.forEach(mediaUrl => {
          if (!this.mediaBlobUrls[mediaUrl] && !this.mediaLoadingErrors[mediaUrl]) {
            mediaObservables.push(this.preloadMedia(mediaUrl, token));
          }
        });
      });

      return mediaObservables.length > 0 ? forkJoin(mediaObservables).pipe(catchError(() => of(null))) : of(null);
    }),

    finalize(() => this.isLoading = false)
  ).subscribe({
    error: (err) => console.error('Erreur News Feed:', err)
  });
}

/** Un seul modèle pour les cotisations (types) et les collectes d'événements. */
private composerCollectes(): CollecteFeed[] {
  const jours = (d?: string | null): number | null => {
    if (!d) return null;
    const t = new Date(d); t.setHours(0, 0, 0, 0);
    const n = new Date(); n.setHours(0, 0, 0, 0);
    return Math.round((t.getTime() - n.getTime()) / 86400000);
  };

  const cotisations: CollecteFeed[] = this.ongoingContributions.map(({ contribution, individuelles }) => {
    const membresIds = new Set(individuelles.map(i => i.membre?.id).filter(Boolean));
    const dernier = individuelles[0];
    return {
      cle: 'type-' + contribution.id,
      evenement: false,
      typeId: contribution.id,
      nom: contribution.nom,
      total: individuelles.reduce((s, i) => s + (i.montant ?? 0), 0),
      objectif: null,
      nbContributeurs: membresIds.size,
      dernier: dernier ? { nom: dernier.displayName, montant: dernier.montant } : null,
      mon: null,
      mode: null,
      delai: contribution.delaiContribution ? String(contribution.delaiContribution) : null,
      joursRestants: jours(contribution.delaiContribution ? String(contribution.delaiContribution) : null)
    };
  });

  const evenements: CollecteFeed[] = this.collectesEvenements.map(c => ({
    cle: 'evt-' + c.evenementId,
    evenement: true,
    typeId: null,
    nom: c.nom,
    total: c.totalCollecte ?? 0,
    objectif: c.mode === 'OBJECTIF' ? (c.objectifGlobal ?? null) : (c.mode === 'FIXE' ? (c.montantParMembre ?? null) : null),
    nbContributeurs: null,
    dernier: null,
    mon: c.maContribution ?? 0,
    mode: c.mode,
    delai: c.delaiCollecte ?? null,
    joursRestants: jours(c.delaiCollecte)
  }));

  // les échéances proches d'abord, puis celles sans date
  return [...evenements, ...cotisations].sort((a, b) =>
    (a.joursRestants ?? 9999) - (b.joursRestants ?? 9999));
}

pourcentCollecte(c: CollecteFeed): number {
  return c.mode === 'OBJECTIF' && c.objectif ? Math.min(100, Math.round((c.total / c.objectif) * 100)) : 0;
}

// --- MÉTHODES UTILITAIRES ---

/** Les n premiers, plus ceux qui ont le même chiffre que le n-ième : une égalité n'est jamais coupée au hasard. */
private avecEgalites<T>(liste: T[], n: number, valeur: (x: T) => number): T[] {
  if (liste.length <= n) return liste;
  const seuil = valeur(liste[n - 1]);
  return liste.filter((x, i) => i < n || valeur(x) === seuil);
}

private calculateStats(presences: any[], membres: any[]): void {
  // On change le type de scorerMap pour stocker un objet avec le détail
  const scorerMap = new Map<number, { buts: number, penalti: number }>();
  const passerMap = new Map<number, number>();

  presences.forEach(p => {
    if (p.membre?.id) {
      // --- Gestion des Buteurs ---
      const currentStats = scorerMap.get(p.membre.id) || { buts: 0, penalti: 0 };
      scorerMap.set(p.membre.id, {
        buts: currentStats.buts + (p.buts || 0),
        penalti: currentStats.penalti + (p.penalti || 0)
      });

      // --- Gestion des Passeurs ---
      passerMap.set(p.membre.id, (passerMap.get(p.membre.id) || 0) + (p.passes || 0));
    }
  });

  // Transformation et Tri des Buteurs
  const tousButeurs = Array.from(scorerMap.entries())
    .map(([id, stats]) => {
      const membre = membres.find(m => m.id === id);
      return {
        membre: membre!,
        buts: stats.buts + stats.penalti,
        penalties: stats.penalti,
        total: stats.buts + stats.penalti // Cumul pour le classement
      };
    })
    .filter(s => s.membre && s.total > 0)
    .sort((a, b) => b.total - a.total || nomComplet(a.membre, true).localeCompare(nomComplet(b.membre, true), 'fr')); // total (buts + pen), puis nom
  this.topScorers = this.avecEgalites(tousButeurs, 5, s => s.total);
  this.exportButeurs = tousButeurs.slice(0, 30)
    .map((s, i) => ({ rang: i + 1, nom: `${s.membre.prenom ?? ''} ${s.membre.nom ?? ''}`.trim(), valeur: String(s.buts) }));

  // Top Passeurs (inchangé)
  const tousPasseurs = Array.from(passerMap.entries())
    .map(([id, passes]) => ({ membre: membres.find(m => m.id === id)!, passes }))
    .filter(p => p.membre && p.passes > 0)
    .sort((a, b) => b.passes - a.passes || nomComplet(a.membre, true).localeCompare(nomComplet(b.membre, true), 'fr'));
  this.topPassers = this.avecEgalites(tousPasseurs, 5, p => p.passes);
  this.exportPasseurs = tousPasseurs.slice(0, 30)
    .map((p, i) => ({ rang: i + 1, nom: `${p.membre.prenom ?? ''} ${p.membre.nom ?? ''}`.trim(), valeur: String(p.passes) }));
}

private preloadMedia(url: string, token: string): Observable<any> {
  return new Observable(observer => {
    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.ok ? r.blob() : Promise.reject())
      .then(blob => {
        this.mediaBlobUrls[url] = { url: window.URL.createObjectURL(blob), type: blob.type };
        observer.next(null);
        observer.complete();
      })
      .catch(() => {
        this.mediaLoadingErrors[url] = true;
        observer.next(null);
        observer.complete();
      });
  });
}

getStaticMembreName(membreObj: any): string {
  const id = membreObj?.id || membreObj;
  const m = this.allMembresValue?.find((member: any) => member.id === id);
  return m ? `${nomComplet(m)}` : 'Membre inconnu';
}

  // ===== MÉTHODE: Calcul du score =====

  getScore(match: Match): string {
    const [team1Score, team2Score] = getScores(match);   // même règle que les autres listes
    return `${team1Score ?? 0} - ${team2Score ?? 0}`;
  }

  // ===== MÉTHODE: Liste des buteurs =====

getButeurs(match: Match): string {
  const presences = this.allPresences$.value;
  const matchPresences = presences.filter(p => p.match?.id === match.id);
  
  const buteursList: string[] = [];

  matchPresences.forEach(p => {
    // 1. Détermination du nom (Occasionnel prioritaire, puis Membre, sinon Inconnu)
    const displayName = p.nomOccasionnel 
      ? p.nomOccasionnel 
      : (p.membre ? `${nomComplet(p.membre)}` : 'Joueur inconnu');

    const totalButs = (p.buts || 0) + (p.penalti || 0);

    // 2. Gestion des buts classiques et penalties
    if (totalButs > 0) {
      let butsDetails = `${p.buts || 0}`;
      if ((p.penalti || 0) > 0) {
        butsDetails += (p.buts || 0) > 0 ? `, ${p.penalti}p` : `${p.penalti}p`;
      }
      
      const details = `(${butsDetails}) - ${p.equipeMatch}`;
      buteursList.push(`${displayName} ${details}`);
    }
    
    // 3. Gestion des buts contre son camp (BCSC)
    if ((p.butsContreSonCamp || 0) > 0) {
      buteursList.push(`${displayName} (BCSC) - ${p.equipeMatch}`);
    }
  });

  return buteursList.length > 0 ? buteursList.join(', ') : 'Aucun buteur';
}
  // ===== MÉTHODE: Liste des passeurs =====

getPasseurs(match: Match): string {
  const presences = this.allPresences$.value;
  
  const passeurs = presences
    .filter(p => p.match?.id === match.id && (p.passes || 0) > 0)
    .map(p => {
      // Priorité au nom occasionnel, sinon prénom + nom du membre
      const displayName = p.nomOccasionnel 
        ? p.nomOccasionnel 
        : (p.membre ? `${nomComplet(p.membre)}` : 'Joueur inconnu');
        
      return `${displayName} (${p.passes}) - ${p.equipeMatch}`;
    });

  return passeurs.length > 0 ? passeurs.join(', ') : 'Aucun passeur';
}

  // ===== MÉTHODE: Homme du match =====

getHommeDuMatch(match: Match): string {
  const presences = this.allPresences$.value;
  const found = presences.find(p => p.match?.id === match.id && p.estHommeDuMatch);
  
  if (!found) return 'Non défini';

  return found.nomOccasionnel 
    ? found.nomOccasionnel 
    : (found.membre ? `${nomComplet(found.membre)}` : 'Inconnu');
}


  private getDisplayName(p: any): string {
  if (p.nomOccasionnel) return p.nomOccasionnel;
  if (p.membre) return `${p.membre.prenom || ''} ${p.membre.nom || ''}`.trim();
  return 'Joueur inconnu';
}

  getTotalContributions(contribution: Contribution): number {
    const individuelles = this.contributionService.getContributionsIndividuellesById(contribution.id || 0) || [];
    return individuelles.reduce((sum: number, c: { montant: any; }) => sum + (c.montant || 0), 0);
  }

  // openLightbox(match: any, index: number): void {
  //   this.lightbox = { open: true, urls: match.mediaUrls || [], index, match };
  //   document.body.style.overflow = 'hidden';
  // }

  // closeLightbox(): void {
  //   this.lightbox.open = false;
  //   document.body.style.overflow = '';
  // }

  lightboxPrev(): void {
    this.lightbox.index =
      (this.lightbox.index - 1 + this.lightbox.urls.length) % this.lightbox.urls.length;
  }

  lightboxNext(): void {
    this.lightbox.index = (this.lightbox.index + 1) % this.lightbox.urls.length;
  }

  downloadSingleMedia(url: string, matchId: number, idx: number): void {
    const token = this.authService.getToken();
    if (!token) return;
    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.blob())
      .then(blob => {
        const ext = url.includes('.') ? url.slice(url.lastIndexOf('.')) : '.jpg';
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `media_match_${matchId}_${idx}${ext}`;
        a.click();
        URL.revokeObjectURL(a.href);
      });
  }

    downloadSingleMedia2(url: string, idx: number): void {
    const token = this.authService.getToken();
    if (!token) return;
    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.blob())
      .then(blob => {
        const ext = url.includes('.') ? url.slice(url.lastIndexOf('.')) : '.jpg';
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `media_match_${idx}${ext}`;
        a.click();
        URL.revokeObjectURL(a.href);
      });
  }


  openMediaPreview(match: Match, mediaUrl: string): void {
    this.dialog.open(MediaPreviewDialogComponent, {
      data: {
        mediaUrl: mediaUrl,
        isImage: this.isImageUrl(mediaUrl),
        isVideo: this.isVideoUrl(mediaUrl),
        matchId: match.id,
        allMediaUrls: match.mediaUrls
      },
      panelClass: 'media-preview-dialog',
      maxWidth: '95vw',
      maxHeight: '95vh'
    });
  }

  downloadMedia(match: Match): void {
    if (match.mediaUrls && Array.isArray(match.mediaUrls) && match.mediaUrls.length > 0) {
      match.mediaUrls.forEach((url, index) => {
        if (url && typeof url === 'string') {
          const fullMediaUrl = `${this.apiBaseUrl}${url}`;
          const token = this.authService.getToken();
          const link = document.createElement('a');
          link.href = fullMediaUrl;
          if (token) {
            fetch(fullMediaUrl, {
              headers: { Authorization: `Bearer ${token}` }
            })
              .then(response => response.blob())
              .then(blob => {
                const urlObj = window.URL.createObjectURL(blob);
                link.href = urlObj;
                const fileExtension = url.includes('.') ? url.slice(url.lastIndexOf('.')) : '.jpg';
                link.download = `media_match_${match.id}_${index}${fileExtension}`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                window.URL.revokeObjectURL(urlObj);
              })
              .catch(err => console.error('Erreur de téléchargement:', err));
          } else {
            const fileExtension = url.includes('.') ? url.slice(url.lastIndexOf('.')) : '.jpg';
            link.download = `media_match_${match.id}_${index}${fileExtension}`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
          }
        }
      });
    }
  }

  private getMediaTypeFromUrl(url: string): string {
    const extension = url.split('.').pop()?.toLowerCase() || '';
    switch (extension) {
      case 'jpg':
      case 'jpeg':
      case 'png':
      case 'gif':
        return 'image';
      case 'mp4':
      case 'mov':
      case 'webm':
        return 'video';
      case 'pdf':
        return 'application/pdf';
      default:
        return 'unknown';
    }
  }


//  async openPresenceDialog(match: Match): Promise<void> {
//   // 1. On récupère les données avant (le dialogue ne s'ouvre pas encore)
//   const presencesRecues = await this.getPresenceByMatch(match);
  
//   // 2. On ouvre le dialogue avec les données réelles
//   this.dialog.open(MatchPresenceDialogComponent, {
//     width: '800px',
//     maxWidth: '95vw',
//     maxHeight: '90vh',
//     data: {
//       match: match,
//       presences: presencesRecues, // Ici c'est un Presence[] et non une Promise
//       equipeNames: this.getEquipeNames(match)
//     },
//     panelClass: 'modern-dialog',
//     autoFocus: false
//   });
// }

async openPresenceDialog(match: Match): Promise<void> {
 if (this.isOpeningDialog) return;

  this.isOpeningDialog = true; // Active le spinner sur le bouton
  try {
    const presencesRecues = await this.getPresenceByMatch(match);
    this.dialog.open(MatchPresenceDialogComponent, { width: '800px',
    maxWidth: '95vw',
    maxHeight: '90vh',
    data: {
      match: match,
      presences: presencesRecues, // Ici c'est un Presence[] et non une Promise
      equipeNames: this.getEquipeNames(match)
    },
    panelClass: 'modern-dialog',
    autoFocus: false });
  } finally {
    this.isOpeningDialog = false; // Désactive le spinner

  }}

 async getPresenceByMatch(match: Match): Promise<Presence[]> {
  if (!match?.id) return [];
  
  try {

    const presences = await lastValueFrom(this.presenceService.getPresencesByMatch(this.groupeActif?.id, match.id));
    return presences;
  } catch (error) {
    console.error('Erreur de récupération', error);
    return [];
  }
}

// getPresenceByMatch(match: Match): void {
//   if (!match?.id) return;

//   this.presenceService.getPresencesByMatch(match.groupe.id, match.id).subscribe({
//     next: (data) => {
//       this.presences = data;
//       console.log('Présences récupérées', data);
//     },
//     error: (err) => console.error('Erreur lors de la récupération', err)
//   });
// }

  


  viewContributions(contributionId: number) {
    this.financeService.getMouvementsByContribution(contributionId).subscribe({
      next: (contributions: any[]) => {
        const groupedMap = new Map<number, {
          montant: number,
          membre: {
            id: number,
            nom: string,
            prenom: string,
            tel?: string,
            adresse?: string,
            email?: string,
            poste?: string
          }
        }>();
 
        for (const c of contributions) {
          const membre = c.membre;
          if (!membre?.id) continue;
 
          const montant = c.montant ?? 0;
 
          if (!groupedMap.has(membre.id)) {
            groupedMap.set(membre.id, {
              montant,
              membre: {
                id: membre.id,
                nom: membre.nom?.trim() ?? '',
                prenom: membre.prenom?.trim() ?? '',
                tel: membre.tel,
                adresse: membre.adresse,
                email: membre.email,
                poste: membre.poste
              }
            });
          } else {
            const existing = groupedMap.get(membre.id)!;
            existing.montant += montant;
          }
        }
 
        const formattedContributions = Array.from(groupedMap.values());
        formattedContributions.sort((a, b) => b.montant - a.montant);
 
        const total = formattedContributions.reduce((sum, c) => sum + c.montant, 0);
 
        this.dialog.open(ContributionDialogComponent, {
          width: '600px',
          data: {
            contributions: formattedContributions,
            total
          }
        });
      },
 
      error: (err: any) => {
        console.error('Erreur lors du chargement des contributions:', err);
        this.dialog.open(ContributionDialogComponent, {
          width: '600px',
          data: {
            contributions: [],
            total: 0
          }
        });
      }
    });
  }

  isImageUrl(url: string): boolean {
    if (!url) return false;
    const lowerUrl = url.toLowerCase();
    
    if (lowerUrl.match(/\.(jpg|jpeg|png|gif|webp)(\?.*)?$/)) {
      return true;
    }
    
    if (lowerUrl.includes('/image/upload/') || lowerUrl.includes('/image/')) {
      return true;
    }
    
    return !this.isVideoUrl(url);
  }

  isVideoUrl(url: string): boolean {
    if (!url) return false;
    const lowerUrl = url.toLowerCase();
    
    if (lowerUrl.match(/\.(mp4|mov|avi|webm)(\?.*)?$/)) {
      return true;
    }
    
    if (lowerUrl.includes('/video/upload/') || lowerUrl.includes('/video/')) {
      return true;
    }
    
    return false;
  }

  // Méthode pour ouvrir le calendrier depuis news-feed
  openCalendar(): void {
    const matches = this.allMatches.length > 0 ? this.allMatches : this.recentMatches;
    
    if (!matches || matches.length === 0) {
      this.matchService.getAllMatches().subscribe({
        next: (loadedMatches) => {
          // Filtrer par exercice en cours
          const filteredMatches = loadedMatches.filter(m => this.isDateInCurrentExercice(m.dateMatch));
          this.openCalendarDialog(filteredMatches);
        },
        error: () => {
          this.snackBar.open(t('ui.ts_impossible_de_charger_les_matchs_e2d7'), 'Fermer', { duration: 3000 });
        }
      });
      return;
    }
    
    this.openCalendarDialog(matches);
  }

  private openCalendarDialog(matches: Match[]): void {
    const sortedMatches = [...matches].sort((a, b) => 
      new Date(a.dateMatch).getTime() - new Date(b.dateMatch).getTime()
    );

    this.dialog.open(CalendarComponent, {
      width: '95vw',
      maxWidth: '900px',
      height: '85vh',
      maxHeight: '700px',
      panelClass: 'calendar-dialog',
      data: { 
        matches: sortedMatches,
        jourDeMatch: this.groupeActif?.jourMatch || 'Dimanche',
        groupeActif: this.groupeActif,
        exerciceEnCours: this.exerciceEnCours
      }
    });
  }
  
  // ===== GETTER: Nom de l'exercice en cours =====
  
  get exerciceNom(): string {
    return this.exerciceEnCours?.libelle || 'Saison en cours';
  }
  
  // ===== GETTER: Période de l'exercice formatée =====
  
  get exercicePeriode(): string {
    if (!this.exerciceEnCours) return '';
    
    const debut = new Date(this.exerciceEnCours.dateDebut).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
    const fin = new Date(this.exerciceEnCours.dateFin).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
    
    return `${debut} - ${fin}`;
  }
}

/** Une cotisation ou une collecte d'événement, telle qu'affichée dans « Contributions en cours ». */
export interface CollecteFeed {
  cle: string;
  evenement: boolean;
  typeId: number | null | undefined;
  nom: string;
  total: number;
  /** Objectif global (événement) ou montant par membre (mode fixe). */
  objectif: number | null;
  nbContributeurs: number | null;
  dernier: { nom: string; montant: number } | null;
  /** Ce que le membre connecté a déjà versé (événements uniquement). */
  mon: number | null;
  mode: 'FIXE' | 'LIBRE' | 'OBJECTIF' | null;
  delai: string | null;
  joursRestants: number | null;
}
