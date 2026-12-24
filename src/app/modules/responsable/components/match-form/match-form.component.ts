import { t } from '../../../../core/i18n/traduire';
import { normaliserHeure } from '../../../../core/utils/heure';
import { AfterViewInit, Component, OnInit, OnDestroy, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatDialogModule, MatDialog } from '@angular/material/dialog';
import { MatPaginator, MatPaginatorModule } from '@angular/material/paginator';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { Router, RouterModule } from '@angular/router';
import { forkJoin, Subject, of } from 'rxjs';
import { takeUntil, catchError } from 'rxjs/operators';
import { Groupe } from '../../../../core/models/groupe.model';
import { Match, TypeMatch, SourceAdversaire, CATEGORIES_MATCH, nomsAmical, getScores } from '../../../../core/models/match.model';
import { Presence } from '../../../../core/models/presence.model';
import { Sanction } from '../../../../core/models/sanction.model';
import { AmicalAdverse, MatchService } from '../../../../core/services/match.service';
import { NotationService } from '../../../../core/services/notation.service';
import { SanctionService } from '../../../../core/services/sanction.service';
import { ConfirmationDialogComponent } from '../../../../shared/components/confirmation-dialog/confirmation-dialog.component';
import { GroupeService } from '../../../../core/services/groupe.service';
import { PresenceService } from '../../../../core/services/presence.service';
import { Exercice, FinancesService } from '../../../../core/services/finances.service';
import { AuthService } from '../../../../core/services/auth.service';
import { TypeSanction } from '../../../../core/models/typeSanction.model';
import { Membre } from '../../../../core/models/membre.model';
import { MembreService } from '../../../../core/services/membre.service';
import { MatIconModule } from '@angular/material/icon';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { EquipeFilterPipe } from '../../../../core/pipes/equipe-filter.pipe';
import { CalendarComponent } from '../calendar/calendar.component';
import { GeneralService } from '../../../../core/services/general.service';
import { MediaUploadDialogComponent } from '../media-upload-dialog/media-upload-dialog.component';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { trigger, transition, style, animate } from '@angular/animations';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatChipsModule } from '@angular/material/chips';
import { MatRadioModule } from '@angular/material/radio';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import * as XLSX from 'xlsx';
import { MatchEditDialogComponent } from '../match-edit-dialog/match-edit-dialog.component';
import { TranslateModule } from '@ngx-translate/core';
import { Equipe } from '../../../../core/models/groupe.model copy';
import { CreateInvitationDialogComponent } from '../../../users/create-invitation-dialog/create-invitation-dialog.component';
import { PosterModalComponent } from '../../../competition/components/poster-modal/poster-modal.component';
import { nomComplet } from '../../../../core/utils/nom';
import { ScribesDialogComponent } from '../scribes-dialog/scribes-dialog.component';

// Interface Exercice
// interface Exercice {
//   id: number;
//   nom: string;
//   dateDebut: string;
//   dateFin: string;
//   actif: boolean;
//   cloture: boolean;
// }

interface MatchFilters {
  typeMatch: string;
  dateDebut: Date | null;
  dateFin: Date | null;
  searchText: string;
  statut: string;
}

type FilterMode = 'season' | 'dateRange';

@Component({
  selector: 'app-match-form',
  standalone: true,
  imports: [
    CommonModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MatInputModule,
    MatFormFieldModule,
    MatSelectModule,
    MatCheckboxModule,
    MatPaginatorModule,
    MatSortModule,
    MatProgressSpinnerModule,
    MatDialogModule,
    MatButtonToggleModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatMenuModule,
    MatTooltipModule,
    MatChipsModule,
    MatRadioModule,
    MatSnackBarModule,
    FormsModule,
    RouterModule,
    TranslateModule
  ],
  animations: [
    trigger('slideDown', [
      transition(':enter', [
        style({ opacity: 0, height: 0, overflow: 'hidden' }),
        animate('300ms ease-out', style({ opacity: 1, height: '*' }))
      ]),
      transition(':leave', [
        animate('300ms ease-in', style({ opacity: 0, height: 0, overflow: 'hidden' }))
      ])
    ]),
    trigger('fadeSlideIn', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateY(-10px)' }),
        animate('300ms ease-out', style({ opacity: 1, transform: 'translateY(0)' }))
      ]),
      transition(':leave', [
        animate('200ms ease-in', style({ opacity: 0, transform: 'translateY(-10px)' }))
      ])
    ])
  ],
  templateUrl: './match-form.component.html',
  styleUrl: './match-form.component.scss'
})
export class MatchFormComponent implements OnInit, AfterViewInit, OnDestroy {
  
  private destroy$ = new Subject<void>();
  
  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;
  
  dataSource = new MatTableDataSource<Match>([]);
  /** Amicaux créés par l'autre groupe My2-0 (une seule feuille par rencontre) : affichés en lecture seule. */
  amicauxAdverses: AmicalAdverse[] = [];
  filteredDataSource = new MatTableDataSource<Match>([]);
  displayedColumns: string[] = ['dateMatch', 'typeMatch', 'adversaire', 'statut', 'actions'];
  
  // ===== EXERCICES (SAISONS) =====
  exercices: Exercice[] = [];
  selectedExerciceId: number | null = null;
  currentExercice: Exercice | null = null;
  isLoadingExercices: boolean = false;
  filterMode: FilterMode = 'season';
  
  // Vue et filtres
  viewMode: 'card' | 'list' = 'card';
  showFilters: boolean = false;
  filters: MatchFilters = {
    typeMatch: 'tous',
    dateDebut: null,
    dateFin: null,
    searchText: '',
    statut: 'tous'
  };
  
  showCreateRow: boolean = false;
  isLoading: boolean = true;

  // ── Navigation tabs ──
  activeTab: 'list' | 'create' | 'filter' = 'list';
  isAmical: boolean = false;
  
  // Modèle de match pour création
  readonly categories = CATEGORIES_MATCH;
  newMatch: Partial<Match> = this.getEmptyMatch();
  
  // Pour le formulaire de création
  selectedSourceAdversaire: SourceAdversaire = 'MANUEL';
  membresAnniversaireSelected: Membre[] = [];
  groupesFiltres: Groupe[] = [];
  membreSearch: string = '';
  groupeSearch: string = '';
  
  groupes: Groupe | null = null;
  allGroupes: Groupe[] = [];
  membres: Membre[] = [];
  equipes: Equipe[] = [];
  editingMatch: Match | null = null;
  matchToPrint: Match | null = null;
  presencesToPrint: Presence[] = [];
  sanctionsToPrint: Sanction[] = [];
  typeSanctions: TypeSanction[] = [];
  
  // Pour le forfait
  equipesForForfait: string[] = [];
  loading: boolean = false;

  constructor(
    private matchService: MatchService,
    private membreService: MembreService,
    private adminService: GroupeService,
    private sanctionService: SanctionService,
    private presenceService: PresenceService,
    private generalService: GeneralService,
    private financesService: FinancesService,
    private authService: AuthService,
    private dialog: MatDialog,
    private router: Router,
    private snackBar: MatSnackBar,
    private notation: NotationService
  ) {}

  /** La notation des joueurs est-elle activée dans les réglages du groupe ? Sinon le bouton « Notes » n'est pas proposé. */
  notationActive = false;

  // ============ FORMULAIRE DE CRÉATION (mobile d'abord) ============

  /** « Plus d'options » (catégorie, forfait, arbitres, rapporteur, commentaire) : repliées tant qu'on n'en a pas besoin. */
  optionsOuvertes = false;

  readonly typesMatch = [
    { code: 'INTERNE', icone: 'groups', libelle: 'Interne' },
    { code: 'DUEL', icone: 'sports', libelle: 'Duel' },
    { code: 'AMICAL', icone: 'handshake', libelle: 'Amical' },
    { code: 'ANNIVERSAIRE', icone: 'cake', libelle: 'Anniversaire' }
  ];

  private static readonly JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

  /** Date locale au format AAAA-MM-JJ (toISOString donnerait la date UTC : la veille, tard le soir). */
  private iso(d: Date): string {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  private dateDe(iso: string): Date {
    const [a, m, j] = iso.split('-').map(Number);
    return new Date(a, m - 1, j);
  }

  /** Prochaine date (aujourd'hui comprise) qui tombe un jour de la semaine donné (« Dimanche », « samedi »…), ou null si on ne le comprend pas. */
  private prochaineDuJour(jour?: string | null): string | null {
    if (!jour) return null;
    const j = jour.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const cible = MatchFormComponent.JOURS.findIndex(n => j.startsWith(n));
    if (cible < 0) return null;
    const d = new Date();
    d.setDate(d.getDate() + ((cible - d.getDay() + 7) % 7));
    return this.iso(d);
  }

  /** Une date en toutes lettres : « samedi 12 décembre ». */
  libelleDate(iso: string | undefined | null): string {
    if (!iso) return '';
    return this.dateDe(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  /** Raccourcis de date : aujourd'hui, demain, le prochain jour de match du groupe, puis le week-end. */
  raccourcisDate(): { libelle: string; iso: string }[] {
    const auj = new Date();
    const dem = new Date(); dem.setDate(dem.getDate() + 1);
    const liste: { libelle: string; iso: string }[] = [
      { libelle: "Aujourd'hui", iso: this.iso(auj) },
      { libelle: 'Demain', iso: this.iso(dem) }
    ];
    const ajouter = (iso: string | null) => {
      if (!iso || liste.some(x => x.iso === iso)) return;
      const d = this.dateDe(iso);
      const jour = d.toLocaleDateString('fr-FR', { weekday: 'long' });
      liste.push({ libelle: jour.charAt(0).toUpperCase() + jour.slice(1) + ' ' + String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'), iso });
    };
    ajouter(this.prochaineDuJour(this.groupes?.jourMatch));   // le jour habituel du groupe d'abord
    ajouter(this.prochaineDuJour('samedi'));
    ajouter(this.prochaineDuJour('dimanche'));
    return liste.slice(0, 5);
  }

  choisirDate(iso: string): void { this.newMatch.dateMatch = iso; }

  /** Stade du groupe, proposé comme lieu en un geste. */
  get lieuHabituel(): string { return this.groupes?.stade?.nom ?? ''; }

  choisirType(code: string): void {
    if (this.newMatch.typeMatch === code) return;
    this.newMatch.typeMatch = code as Match['typeMatch'];
    this.onTypeChange();
  }

  choisirSource(source: string): void {
    this.selectedSourceAdversaire = source as typeof this.selectedSourceAdversaire;
    this.onSourceAdversaireChange();
  }

  /** Combien d'options repliées sont déjà renseignées (affiché sur « Plus d'options »). */
  get nbOptionsRenseignees(): number {
    const m = this.newMatch;
    return [m.categorie, m.forfait, m.arbitrePrincipal || m.arbitrePrincipalNomOccasionnel, m.arbitreAssistant || m.arbitreAssistantNomOccasionnel,
      m.rapporteur || m.rapporteurNomOccasionnel, m.commentaire].filter(x => !!x).length;
  }

  /** « Interne · samedi 12 décembre · 18:00 » : ce qui va être créé, à relire avant d'appuyer. */
  resume(): string {
    const type = this.typesMatch.find(x => x.code === this.newMatch.typeMatch)?.libelle ?? '';
    const heure = this.newMatch.heureMatch ? String(this.newMatch.heureMatch).slice(0, 5) : '';
    return [type, this.libelleDate(this.newMatch.dateMatch as string), heure].filter(Boolean).join(' · ');
  }

  /** Pourquoi le bouton est inactif, en clair (vide quand le formulaire est valide). */
  aideValidation(): string {
    if (this.isCreateFormValid()) return '';
    if (!this.newMatch.dateMatch) return 'Choisissez la date du match.';
    switch (this.newMatch.typeMatch) {
      case 'INTERNE':
      case 'DUEL': return 'Choisissez les deux équipes.';
      case 'AMICAL': return this.selectedSourceAdversaire === 'GROUPE_EXISTANT' ? "Choisissez le groupe adverse." : "Indiquez le nom de l'adversaire.";
      case 'ANNIVERSAIRE': return 'Sélectionnez au moins un membre fêté.';
      default: return '';
    }
  }

  // ============ TABS NAVIGATION ============

  setTab(tab: 'list' | 'create' | 'filter'): void {
    this.activeTab = tab;
  }

  openCreateForm(): void {
    if (!this.editingMatch) {
      this.newMatch    = this.getEmptyMatch();
      this.editingMatch = null;
    }
    this.showCreateRow = true;
  }

  editMatchTab(match: any): void {
    this.editMatch(match);
    this.activeTab = 'create';
  }

  // ============ LIFECYCLE ============

  ngOnInit() {
    this.notation.config().subscribe({ next: c => this.notationActive = !!c?.active, error: () => this.notationActive = false });
    this.loadExercices();
  }

  ngAfterViewInit() {
    this.filteredDataSource.paginator = this.paginator;
    this.filteredDataSource.sort = this.sort;
    this.filteredDataSource.sortingDataAccessor = (item, property) => {
      switch (property) {
        case 'groupe': return item.groupe?.nom || '';
        case 'dateMatch': return new Date(item.dateMatch).getTime();
        case 'statut': return this.getMatchStatus(item);
        case 'adversaire': return this.getMatchDisplayName(item);
        default: return (item as any)[property];
      }
    };
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  openInvitationDialog(match: Match): void {
  const dialogRef = this.dialog.open(CreateInvitationDialogComponent, {
    width: '500px',
    maxWidth: '95vw',
    data: {
      match: {
        id: match.id,
        dateMatch: match.dateMatch,
        adversaire: match.groupeAdverse
      }
    }
  });
  dialogRef.afterClosed().subscribe(result => {
    if (result) {
      // Invitation créée avec succès
      // this.loadInvitations(); // Rafraîchir la liste
    }
  });
}

  // ============ GESTION DES EXERCICES ============

  /**
   * Charge la liste des exercices (saisons) du groupe
   */
  private loadExercices(): void {
    this.isLoadingExercices = true;
    const groupeId = this.authService.getGroupe();

    if (!groupeId) {

      this.isLoadingExercices = false;
      this.loadData();
      return;
    }

    this.financesService.getExercicesByGroupe(groupeId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(err => {

          return of([]);
        })
      )
      .subscribe({
        next: (exercices) => {
          // Trier par date de début décroissante (plus récent en premier)
          this.exercices = exercices.sort((a, b) => 
            new Date(b.dateDebut).getTime() - new Date(a.dateDebut).getTime()
          );

          // Trouver l'exercice actif (non clôturé)
          this.currentExercice = this.exercices.find(e => e.actif && !e.cloture) || null;
          
          // Sélectionner l'exercice actif par défaut
          if (this.currentExercice) {
            this.selectedExerciceId = this.currentExercice.id;
          } else if (this.exercices.length > 0) {
            // Sinon, prendre le plus récent
            this.selectedExerciceId = this.exercices[0].id;
          }

          this.isLoadingExercices = false;

          // Charger les matchs avec l'exercice sélectionné
          if (this.selectedExerciceId) {
            this.loadDataForSelectedExercice();
          } else {
            this.loadData();
          }
        },
        error: (err) => {
 
          this.isLoadingExercices = false;
          this.loadData();
        }
      });
  }

  /**
   * Change le mode de filtrage (saison ou plage de dates)
   */
  onFilterModeChange(mode: FilterMode): void {
    this.filterMode = mode;
    
    if (mode === 'season' && this.selectedExerciceId) {
      this.loadDataForSelectedExercice();
    }
  }

  /**
   * Gère le changement d'exercice/saison
   */
  onExerciceChange(exerciceId: number): void {
    this.selectedExerciceId = exerciceId;
    
    if (this.filterMode === 'season') {
      this.loadDataForSelectedExercice();
    }
  }

  /**
   * Charge les matchs pour l'exercice sélectionné
   */
  private loadDataForSelectedExercice(): void {
    if (!this.selectedExerciceId) {
      this.loadData();
      return;
    }

    const exercice = this.exercices.find(e => e.id === this.selectedExerciceId);
    if (!exercice) {
      this.loadData();
      return;
    }

    this.loadData(exercice.dateDebut, exercice.dateFin);
  }

  /**
   * Retourne l'exercice actuellement sélectionné
   */
  getSelectedExercice(): Exercice | undefined {
    return this.exercices.find(e => e.id === this.selectedExerciceId);
  }

  /**
   * Formate les dates d'un exercice pour l'affichage
   */
  formatExercicePeriod(exercice: Exercice): string {
    const start = new Date(exercice.dateDebut).toLocaleDateString('fr-FR', { 
      day: '2-digit', month: 'short', year: 'numeric' 
    });
    const end = new Date(exercice.dateFin).toLocaleDateString('fr-FR', { 
      day: '2-digit', month: 'short', year: 'numeric' 
    });
    return `${start} - ${end}`;
  }

  /**
   * Vérifie si un exercice est l'exercice actif actuel
   */
  isCurrentExercice(exercice: Exercice): boolean {
    return exercice.actif && !exercice.cloture;
  }

  /**
   * Retourne le libellé de la période actuelle
   */
  getCurrentPeriodLabel(): string {
    if (this.filterMode === 'dateRange' && this.hasDateFilter()) {
      const start = this.filters.dateDebut?.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
      const end = this.filters.dateFin?.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
      return `${start} - ${end}`;
    }
    
    const exercice = this.getSelectedExercice();
    return exercice?.libelle || 'Toutes les données';
  }

  /**
   * Vérifie si un filtre de dates est actif
   */
  hasDateFilter(): boolean {
    return !!(this.filters.dateDebut && this.filters.dateFin);
  }

  // ============ UTILITAIRES ============
  
  private getEmptyMatch(): Partial<Match> {
    return {
      id: 0,
      typeMatch: 'INTERNE',
      dateMatch: this.prochaineDuJour(this.groupes?.jourMatch) ?? this.iso(new Date()),
      heureMatch: normaliserHeure(this.groupes?.heureMatch),
      lieu: '',
      commentaire: '',
      mediaUrls: [],
      forfait: false,
      equipeForfait: '',
      equipe1: undefined,
      equipe2: undefined,
      sourceAdversaire: undefined,
      groupeAdverse: undefined,
      nomAdversaireManuel: '',
      membresAnniversaire: [],
      arbitrePrincipal: null,
      arbitrePrincipalNomOccasionnel: null,
      arbitreAssistant: null,
      arbitreAssistantNomOccasionnel: null,
      rapporteur: null,
      rapporteurNomOccasionnel: null
    };
  }

  private showSnackbar(message: string, type: 'success' | 'error' | 'info' = 'info') {
    this.snackBar.open(message, 'Fermer', {
      duration: 4000,
      panelClass: type === 'error' ? 'snackbar-error' : type === 'success' ? 'snackbar-success' : ''
    });
  }

  // Vérification si le match peut être modifié (présences/médias)
  canAccessMatchData(match: Match): boolean {
    const matchDate = new Date(match.dateMatch);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    matchDate.setHours(0, 0, 0, 0);
    return matchDate <= today;
    
  }

  openMediaDialog(match: Match) {
    if (!this.canAccessMatchData(match)) {
      alert(t('ui.ts_les_medias_ne_peuvent_etre_ajout_29df'));
      return;
    }

    const dialogRef = this.dialog.open(MediaUploadDialogComponent, {
      width: '90vw',
      maxWidth: '900px',
      data: { matchId: match.id },
      panelClass: 'media-dialog-container'
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.loadData();
      }
    });
  }

   // Dans votre composant parent
/** Ouvre la notation des joueurs de ce match (le responsable note après la validation de la feuille). */
openNotation(match: Match) {
  this.router.navigate(['/responsable/notation', match.id]);
}

/** Désigne les membres qui saisiront la feuille de ce match (le responsable valide ensuite). */
openScribes(match: Match) {
  const ref = this.dialog.open(ScribesDialogComponent, { width: '560px', maxWidth: '95vw', maxHeight: '90vh', data: { matchId: match.id } });
  ref.afterClosed().subscribe(modifie => { if (modifie) this.loadDataForSelectedExercice(); });
}

openPosterDialog(match: Match) {
  const dialogRef = this.dialog.open(PosterModalComponent, {
    width: '90vw',
    maxWidth: '900px',
    data: match,  // 👈 Passer l'objet match complet
    panelClass: 'media-dialog-container'
  });

  dialogRef.afterClosed().subscribe(result => {
    if (result) {
      this.loadData();
    }
  });
}
  // ============ NOMS DES ÉQUIPES ============

  /** Score affiché (équipe 1, équipe 2) : la même règle partout, voir getScores. */
  scoresDe(match: Match): [number | null, number | null] { return getScores(match); }

  getEquipeNames(match: any): [string, string] {
    if (!match || !match.typeMatch) return ['Équipe 1', 'Équipe 2'];

    switch (match.typeMatch) {
      case 'INTERNE':
      case 'DUEL':
        return [
          match.equipe1?.nom || match.equipe1Nom || 'Équipe 1',
          match.equipe2?.nom || match.equipe2Nom || 'Équipe 2'
        ];

      case 'AMICAL':
        // équipe 1 = le groupe qui a créé le match (pas forcément le nôtre : un amical créé par l'adversaire figure aussi dans la liste)
        return nomsAmical(match, this.groupes);

      case 'ANNIVERSAIRE':
        return [
          match.equipe1?.nom || 'Équipe Fêtés',
          match.equipe2?.nom || 'Équipe Adverses'
        ];

      default:
        return ['Équipe 1', 'Équipe 2'];
    }
  }

  getMatchDisplayName(match: Match): string {
    if (!match || !match.typeMatch) return 'Match';

    const [team1, team2] = this.getEquipeNames(match);

    if (match.typeMatch === 'ANNIVERSAIRE') {
      const fetes = match.membresAnniversaire?.map(m => m.prenom).join(', ') || '';
      return fetes ? `🎂 ${fetes}` : 'Match Anniversaire';
    }

    return `${team1} vs ${team2}`;
  }

  getTypeMatchLabel(type: string): string {
    if (!type) return 'Match';
    const labels: Record<TypeMatch, string> = {
      'INTERNE': t('ui.ts_match_interne_b305'),
      'DUEL': 'Duel',
      'AMICAL': t('invite.match.type'),
      'ANNIVERSAIRE': t('ui.ts_match_anniversaire_bed5')
    };
    return `MATCH.TYPES.${type}`;
  }


  // Au lieu de retourner "Interne"
// getTypeMatchLabel(type: string) {
//   return `MATCH.TYPES.${type}`; // Retourne 'MATCH.TYPES.INTERNE'
// }

  getMembreName(membre: Membre | null): string {
    return membre ? `${nomComplet(membre)}` : '-';
  }

  // ============ CHARGEMENT DES DONNÉES ============

  /**
   * Charge les données avec filtrage optionnel par dates
   * @param startDate Date de début (format ISO string ou null)
   * @param endDate Date de fin (format ISO string ou null)
   */
  loadData(startDate?: string, endDate?: string) {
    this.isLoading = true;
    // Amicaux saisis par l'autre groupe : consultation seule, un échec ne bloque pas la liste
    this.matchService.getAmicauxAdverses().subscribe({
      next: l => this.amicauxAdverses = l,
      error: () => this.amicauxAdverses = []
    });

    // Utiliser le service avec les paramètres de date si fournis
    const matchesObservable = startDate && endDate 
      ? this.matchService.getMatchesByDateRange(startDate, endDate)
      : this.matchService.getAllMatch();
    
    forkJoin([
      matchesObservable,
      this.adminService.getAllGroupesMembre(),
      this.membreService.getGroupMembers(),
      this.sanctionService.getTypeSanctions(),
      this.generalService.getEquipesByGroupe(),
      this.adminService.getAllGroupes()
    ]).subscribe({
      next: ([matches, groupes, membres, typeSanctions, equipes, allGroupes]) => {
    
        this.dataSource.data = matches;

        this.groupes = groupes;
        // Heure proposée pour un nouveau match : l'heure de jeu du groupe (modifiable, utile pour les amicaux)
        if (!this.newMatch.heureMatch) this.newMatch.heureMatch = normaliserHeure(groupes?.heureMatch);
        // Date proposée : le prochain jour de match du groupe (tant que la date n'a pas été changée à la main)
        const habituel = this.prochaineDuJour(groupes?.jourMatch);
        if (habituel && !this.editingMatch && this.newMatch.dateMatch === this.iso(new Date())) this.newMatch.dateMatch = habituel;
        this.membres = membres;
        this.equipes = equipes;
        this.allGroupes = allGroupes.filter(g => g.id !== groupes?.id);
        this.typeSanctions = typeSanctions;
        this.sortMatches();
        this.applyFilters();
        this.isLoading = false;
        
        // Log pour debug
        const exercice = this.getSelectedExercice();
        if (exercice) {
         
          
        } else {
          
        }
      },
      error: (err) => {
    
        this.showSnackbar('Erreur lors du chargement des matchs', 'error');
        this.isLoading = false;
      }
    });
  }

  /**
   * Trie les matchs : futurs en premier (croissant), puis passés (décroissant)
   */
  sortMatches() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const sortedMatches = [...this.dataSource.data].sort((a, b) => {
      const dateA = new Date(a.dateMatch);
      const dateB = new Date(b.dateMatch);
      dateA.setHours(0, 0, 0, 0);
      dateB.setHours(0, 0, 0, 0);
      
      const isPastA = dateA < today;
      const isPastB = dateB < today;

      // Matchs futurs en premier, triés par date croissante
      // Puis matchs passés, triés par date décroissante
      if (!isPastA && !isPastB) {
        return dateA.getTime() - dateB.getTime();
      }
      if (isPastA && isPastB) {
        return dateB.getTime() - dateA.getTime();
      }
      return isPastA ? 1 : -1;
    });

    this.dataSource.data = sortedMatches;
  }

  // ============ STATUTS DES MATCHS ============

  getMatchStatus(match: any): string {
    const matchDate = new Date(match.dateMatch);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    matchDate.setHours(0, 0, 0, 0);

    // Match futur
    if (matchDate > today) {
      return 'futurs';
    }

    // Match passé - vérifier s'il a été joué
    const hasRapporteur = !!match.rapporteur || !!(match.rapporteurNomOccasionnel?.trim());
    const hasScore = (match.scoreEquipe1 != null) || (match.scoreEquipe2 != null) || (match.scoreAdversaire != null);

    if (hasRapporteur && hasScore) {
      return 'joues';
    }

    return 'manques';
  }

  getMatchStatusLabel(match: Match): string {
    const status = this.getMatchStatus(match);
    switch (status) {
      case 'joues': return 'Joué';
      case 'manques': return 'Non validé';
      case 'futurs': return 'À venir';
      default: return 'Inconnu';
    }
  }

  getMatchStatusClass(match: Match): string {
    const status = this.getMatchStatus(match);
    switch (status) {
      case 'joues': return 'status-played';
      case 'manques': return 'status-missed';
      case 'futurs': return 'status-future';
      default: return '';
    }
  }

  getMatchStatusIcon(match: Match): string {
    const status = this.getMatchStatus(match);
    switch (status) {
      case 'joues': return 'check_circle';
      case 'manques': return 'warning';
      case 'futurs': return 'schedule';
      default: return 'help';
    }
  }

  isMatchPlayed(match: Match): boolean { 
    return this.getMatchStatus(match) === 'joues'; 
  }
  
  isMatchMissed(match: Match): boolean { 
    return this.getMatchStatus(match) === 'manques'; 
  }
  
  isMatchFuture(match: Match): boolean { 
    return this.getMatchStatus(match) === 'futurs'; 
  }

  // ============ FILTRES ============

  applyFilters() {
    let filtered = [...this.dataSource.data];

    // Filtre par type de match
    if (this.filters.typeMatch !== 'tous') {
      filtered = filtered.filter(m => m.typeMatch === this.filters.typeMatch);
    }

    // Filtre par statut
    if (this.filters.statut !== 'tous') {
      filtered = filtered.filter(m => this.getMatchStatus(m) === this.filters.statut);
    }

    // Filtres de dates supplémentaires (en plus du filtre exercice)
    if (this.filters.dateDebut) {
      filtered = filtered.filter(m => new Date(m.dateMatch) >= this.filters.dateDebut!);
    }

    if (this.filters.dateFin) {
      filtered = filtered.filter(m => new Date(m.dateMatch) <= this.filters.dateFin!);
    }

    // Filtre par texte de recherche
    if (this.filters.searchText.trim()) {
      const search = this.filters.searchText.toLowerCase();
      filtered = filtered.filter(m => {
        const displayName = this.getMatchDisplayName(m).toLowerCase();
        return displayName.includes(search) ||
          m.commentaire?.toLowerCase().includes(search) ||
          m.lieu?.toLowerCase().includes(search);
      });
    }

    this.filteredDataSource.data = filtered;
  }

  /**
   * Applique le filtre par dates personnalisé (mode dateRange)
   */
  applyDateRangeFilter(): void {
    if (this.filters.dateDebut && this.filters.dateFin) {
      this.filterMode = 'dateRange';
      const startDate = this.filters.dateDebut.toISOString().split('T')[0];
      const endDate = this.filters.dateFin.toISOString().split('T')[0];
      this.loadData(startDate, endDate);
    }
  }

  /**
   * Réinitialise tous les filtres et revient à la saison en cours
   */
  resetFilters() {
    this.filters = {
      typeMatch: 'tous',
      dateDebut: null,
      dateFin: null,
      searchText: '',
      statut: 'tous'
    };
    
    // Revenir au mode saison
    this.filterMode = 'season';
    
    // Revenir à l'exercice actif
    if (this.currentExercice) {
      this.selectedExerciceId = this.currentExercice.id;
    }
    
    this.loadDataForSelectedExercice();
  }

  toggleFilters() {
    this.showFilters = !this.showFilters;
  }

  // ============ STATISTIQUES ============

  /**
   * Retourne le nombre de matchs par statut
   */
  getMatchCountByStatus(status: string): number {
    return this.dataSource.data.filter(m => this.getMatchStatus(m) === status).length;
  }

  /**
   * Retourne le nombre total de matchs chargés
   */
  getTotalMatchCount(): number {
    return this.dataSource.data.length;
  }

  /**
   * Retourne le nombre de matchs filtrés
   */
  getFilteredMatchCount(): number {
    return this.filteredDataSource.data.length;
  }

  // ============ ACTIONS CRUD ============

  editMatch(match: Match) {
    // Plein écran sur téléphone (comme « Mon profil »), boîte centrée ailleurs
    const telephone = typeof window !== 'undefined' && window.matchMedia('(max-width: 599px)').matches;
    const dialogRef = this.dialog.open(MatchEditDialogComponent, {
      ...(telephone
        ? { width: '100vw', maxWidth: '100vw', height: '100dvh', maxHeight: '100dvh', autoFocus: false, panelClass: ['match-edit-dialog', 'plein-ecran'] }
        : { width: '90vw', maxWidth: '800px', maxHeight: '90vh', autoFocus: false, panelClass: 'match-edit-dialog' }),
      data: {
        match: match,
        membres: this.membres,
        equipes: this.equipes,
        groupes: this.allGroupes,
        currentGroupe: this.groupes
      }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.matchService.updateMatch(match.id, result).subscribe({
          next: () => {
            this.showSnackbar('Match modifié avec succès', 'success');
            this.loadDataForSelectedExercice();
          },
          error: (err) => {
            // le serveur dit pourquoi (ex. score d'un amical validé par les deux équipes) : on le montre
            this.showSnackbar(err?.error?.message || 'Erreur lors de la modification du match', 'error');
          }
        });
      }
    });
  }

  deleteMatch(match: Match) {
    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      data: {
        title: t('ui.ts_supprimer_le_match_14fd'),
        message: `Êtes-vous sûr de vouloir supprimer le match "${this.getMatchDisplayName(match)}" ?`,
        confirmText: t('type_depense.actions.supprimer'),
        cancelText: t('common.CANCEL')
      }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.matchService.deleteMatch(match.id).subscribe({
          next: () => {
            this.showSnackbar('Match supprimé avec succès', 'success');
            this.loadDataForSelectedExercice();
          },
          error: (err) => {
           
            this.showSnackbar('Erreur lors de la suppression du match', 'error');
          }
        });
      }
    });
  }

  viewMatchDetails(match: Match) {
    this.router.navigate(['/responsable/presences/', match.id]);
  }

  toggleCreateRow() {

    this.showCreateRow = !this.showCreateRow;
    if (!this.showCreateRow) {
      this.newMatch = this.getEmptyMatch();
      this.membresAnniversaireSelected = [];
      this.selectedSourceAdversaire = 'MANUEL';
      this.groupeSearch = '';
      this.membreSearch = '';
    }
  }

  cancelCreate() {
    this.toggleCreateRow();
  }

  isCreateFormValid(): boolean {
    if (!this.newMatch.typeMatch || !this.newMatch.dateMatch) return false;

    switch (this.newMatch.typeMatch) {
      case 'INTERNE':
      case 'DUEL':
        return !!(this.newMatch.equipe1 && this.newMatch.equipe2);
      case 'AMICAL':
        if (this.selectedSourceAdversaire === 'GROUPE_EXISTANT') {
          return !!this.newMatch.groupeAdverse;
        }
        return !!(this.newMatch.nomAdversaireManuel?.trim());
      case 'ANNIVERSAIRE':
        return this.membresAnniversaireSelected.length > 0;
      default:
        return false;
    }
  }

  /** Vrai pendant un enregistrement : l'écran dit « Enregistrement en cours » (et non « Chargement ») et on ne relance pas. */
  isSaving = false;

  saveMatch() {
    if (!this.isCreateFormValid() || this.isSaving) return;   // un second toucher pendant l'attente créait des doublons

    this.isLoading = true;
    this.isSaving = true;

    const payload: any = {
      typeMatch: this.newMatch.typeMatch,
      categorie: this.newMatch.categorie || null,
      dateMatch: this.newMatch.dateMatch,
      heureMatch: this.newMatch.heureMatch || null,
      lieu: this.newMatch.lieu || null,
      commentaire: this.newMatch.commentaire || null,
      forfait: this.newMatch.forfait || false,
      equipeForfait: this.newMatch.forfait ? this.newMatch.equipeForfait : null,
      arbitrePrincipalId: this.newMatch.arbitrePrincipal?.id || null,
      arbitrePrincipalNom: this.newMatch.arbitrePrincipalNomOccasionnel || null,
      arbitreAssistantId: this.newMatch.arbitreAssistant?.id || null,
      arbitreAssistantNom: this.newMatch.arbitreAssistantNomOccasionnel || null,
      rapporteurId: this.newMatch.rapporteur?.id || null,
      rapporteurNom: this.newMatch.rapporteurNomOccasionnel || null
    };

    const type = this.newMatch.typeMatch;

    if (type === 'INTERNE' || type === 'DUEL') {
      payload.equipe1Id = this.newMatch.equipe1?.id;
      payload.equipe2Id = this.newMatch.equipe2?.id;
    }

    if (type === 'AMICAL') {
      payload.sourceAdversaire = this.selectedSourceAdversaire;
      if (this.selectedSourceAdversaire === 'GROUPE_EXISTANT') {
        payload.groupeAdverseId = this.newMatch.groupeAdverse?.id;
        payload.adversaire = this.newMatch.groupeAdverse?.abreviation;
      } else {
        payload.nomAdversaireManuel = this.newMatch.nomAdversaireManuel;
      }
      payload.scoreAdversaire = this.newMatch.scoreAdversaire || null;
    }

    if (type === 'ANNIVERSAIRE') {
      payload.membresAnniversaireIds = this.membresAnniversaireSelected.map(m => m.id);
      payload.equipe1Id = this.newMatch.equipe1?.id;
      payload.equipe2Id = this.newMatch.equipe2?.id;
    }
    
    this.matchService.createMatch(payload).subscribe({
      next: () => {
        this.isSaving = false;
        this.showSnackbar('Match créé avec succès', 'success');
        this.loadDataForSelectedExercice();
        this.toggleCreateRow();
        this.optionsOuvertes = false;
        this.setTab('list');
      },
      error: (err) => {

        this.showSnackbar(err?.error?.message || 'Erreur lors de la création du match', 'error');
        this.isSaving = false;
        this.isLoading = false;
      }
    });
  }

  // ============ EXPORT ============

  exportToExcel() {
    const dataToExport = this.filteredDataSource.data.map(match => ({
      'Date': new Date(match.dateMatch).toLocaleDateString('fr-FR'),
      'Type': match.typeMatch,
      'Match': this.getMatchDisplayName(match),
      'Lieu': match.lieu || '-',
      'Statut': this.getMatchStatusLabel(match),
      'Arbitre Principal': match.arbitrePrincipalNomOccasionnel || this.getMembreName(match.arbitrePrincipal ?? null),
      'Rapporteur': match.rapporteurNomOccasionnel || this.getMembreName(match.rapporteur ?? null),
      'Forfait': match.forfait ? 'Oui' : 'Non',
      'Commentaire': match.commentaire || '-'
    }));

    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Matchs');
    
    const exercice = this.getSelectedExercice();
    const fileName = `matchs_${exercice?.libelle || 'export'}_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(wb, fileName);
  }

  exportToCSV() {
    const dataToExport = this.filteredDataSource.data.map(match => ({
      'Date': new Date(match.dateMatch).toLocaleDateString('fr-FR'),
      'Type': match.typeMatch,
      'Match': this.getMatchDisplayName(match),
      'Lieu': match.lieu || '-',
      'Statut': this.getMatchStatusLabel(match)
    }));

    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const csv = XLSX.utils.sheet_to_csv(ws);
    
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    
    const exercice = this.getSelectedExercice();
    link.setAttribute('download', `matchs_${exercice?.libelle || 'export'}_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  // ============ CALENDRIER ============

  viewCalendar(): void {
    if (!this.dataSource?.data || this.dataSource.data.length === 0) {
      this.showSnackbar('Aucun match disponible', 'error');
      return;
    }

    const sortedMatches = [...this.dataSource.data].sort((a, b) => 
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
        jourDeMatch: this.groupes?.jourMatch || 'Dimanche',
        groupeActif: this.groupes,
        exerciceEnCours: this.getSelectedExercice()
      }
    });
  }

  // ============ GÉNÉRATION DE MATCHS ============

  /**
   * Génère automatiquement les matchs internes pour la saison sélectionnée
   * basé sur le jour de match du groupe
   */
 generateAndSaveMatches() {
  if (!this.groupes || !this.equipes || this.equipes.length < 2) {
    this.showSnackbar('Configuration incomplète', 'error');
    return;
  }

  const exercice = this.getSelectedExercice();
  const startDate = exercice?.dateDebut ? new Date(exercice.dateDebut) : new Date(new Date().getFullYear(), 0, 1);
  const endDate = exercice?.dateFin ? new Date(exercice.dateFin) : new Date(new Date().getFullYear(), 11, 31);
  
  const jourDeMatch = this.groupes.jourMatch || 'Dimanche';
  const matchDates = this.generateMatchDatesInRange(jourDeMatch, startDate, endDate);

  // 1. Extraire les dates des matchs DEJA présents dans le tableau
  // On utilise le format ISO (YYYY-MM-DD) pour une comparaison fiable
  const existingDates = new Set(
    this.dataSource.data.map(match => 
      new Date(match.dateMatch).toISOString().split('T')[0]
    )
  );

  // 2. Filtrer pour ne garder que le futur ET ce qui n'existe pas
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const newUniqueDates = matchDates.filter(date => {
    const dateStr = date.toISOString().split('T')[0];
    return date >= today && !existingDates.has(dateStr);
  });

  // 3. Vérification si on a quelque chose à générer
  if (newUniqueDates.length === 0) {
    this.showSnackbar('Tous les matchs pour cette période existent déjà', 'info');
    return;
  }

  // 4. Confirmation et exécution
  const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
    data: {
      title: t('ui.ts_generer_les_matchs_c0a9'),
      message: `Il y a ${newUniqueDates.length} nouveaux matchs à planifier.\n(Les matchs déjà présents dans la liste ont été ignorés).`,
      confirmText: t('MATCH.ACTIONS.GENERATE'),
      cancelText: t('common.CANCEL')
    }
  });

  dialogRef.afterClosed().subscribe(confirmed => {
    if (confirmed) {
      this.executeMatchGeneration(newUniqueDates);
    }
  });
}

  /**
   * Exécute la génération des matchs après confirmation
   */
  private executeMatchGeneration(matchDates: Date[]) {

    const matchesToSave: any[] = matchDates.map(date => {
      const shuffled = [...this.equipes].sort(() => Math.random() - 0.5);
      // Format YYYY-MM-DD en utilisant les méthodes locales pour éviter le décalage UTC
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const localDateStr = `${year}-${month}-${day}`;
      return {
        typeMatch: 'INTERNE',
        dateMatch: localDateStr,
        equipe1Id: shuffled[0].id,
        equipe2Id: shuffled[1].id,
        lieu: '',
        commentaire: ''
      };
    });

    this.isLoading = true;
    forkJoin(matchesToSave.map(match => this.matchService.createMatch(match))).subscribe({
      next: () => {
        this.showSnackbar(`${matchesToSave.length} matchs générés avec succès`, 'success');
        this.loadDataForSelectedExercice();
      },
      error: (err) => {
        
        this.showSnackbar('Erreur lors de la génération des matchs', 'error');
        this.isLoading = false;
      }
    });
  }

  /**
   * Génère les dates de match dans une plage donnée
   * Supporte les jours en français et en anglais
   */
 generateMatchDatesInRange(dayOfWeek: string, startDate: Date, endDate: Date): Date[] {
    const dates: Date[] = [];
    let currentDate = new Date(startDate);
    
    const daysMapping: { [key: string]: number } = {
      'Dimanche': 0, 'Lundi': 1, 'Mardi': 2, 'Mercredi': 3, 'Jeudi': 4, 'Vendredi': 5, 'Samedi': 6,
      'Sunday': 0, 'Monday': 1, 'Tuesday': 2, 'Wednesday': 3, 'Thursday': 4, 'Friday': 5, 'Saturday': 6
    };
    
    const targetDayIndex = daysMapping[dayOfWeek];

    if (targetDayIndex === undefined) {
    
      return [];
    }

    // --- OPTIMISATION ---
    // 1. On trouve le premier occurrence du jour cible
    // (targetDayIndex - current + 7) % 7 donne le nombre de jours à ajouter
    const daysUntilFirstMatch = (targetDayIndex - currentDate.getDay() + 7) % 7;
    currentDate.setDate(currentDate.getDate() + daysUntilFirstMatch);

    // 2. On boucle de 7 jours en 7 jours
    while (currentDate <= endDate) {
      dates.push(new Date(currentDate));
      
      // On saute directement à la semaine suivante
      currentDate.setDate(currentDate.getDate() + 7);
    }

    return dates;
}

  getMatchInfo(match: Match): string {
    return this.getMatchDisplayName(match);
  }

  onTypeChange() {
    const type = this.newMatch.typeMatch;
    this.newMatch.categorie = '';   // la catégorie par défaut suit le nouveau type
    
    this.newMatch.equipe1 = undefined;
    this.newMatch.equipe2 = undefined;
    this.newMatch.sourceAdversaire = undefined;
    this.newMatch.groupeAdverse = undefined;
    this.newMatch.nomAdversaireManuel = '';
    this.membresAnniversaireSelected = [];
    this.selectedSourceAdversaire = 'MANUEL';

    if (type === 'INTERNE') {
      this.setRandomTeams();
    } else if (type === 'AMICAL') {
      this.newMatch.sourceAdversaire = 'MANUEL';
    } else if (type === 'ANNIVERSAIRE') {
      this.setRandomTeams();
    }
    
    this.updateEquipesForForfait();
  }

  setRandomTeams() {
    if (this.equipes.length >= 2) {
      const shuffled = [...this.equipes].sort(() => Math.random() - 0.5);
      this.newMatch.equipe1 = shuffled[0];
      this.newMatch.equipe2 = shuffled[1];
      this.updateEquipesForForfait();
    }
  }

  onSourceAdversaireChange() {
    this.newMatch.sourceAdversaire = this.selectedSourceAdversaire;
    this.newMatch.groupeAdverse = undefined;
    this.newMatch.nomAdversaireManuel = '';
  }

  filterGroupes() {
    if (!this.groupeSearch.trim()) {
      this.groupesFiltres = this.allGroupes.slice(0, 10);
    } else {
      const search = this.groupeSearch.toLowerCase();
      this.groupesFiltres = this.allGroupes
        .filter(g => g.nom.toLowerCase().includes(search))
        .slice(0, 10);
    }
  }

  selectGroupeAdverse(groupe: Groupe) {
    this.newMatch.groupeAdverse = groupe;
    this.groupeSearch = '';
    this.updateEquipesForForfait();
  }

  get filteredMembres(): Membre[] {
    if (!this.membreSearch.trim()) {
      return this.membres.filter(m => 
        !this.membresAnniversaireSelected.some(s => s.id === m.id)
      ).slice(0, 10);
    }
    const search = this.membreSearch.toLowerCase();
    return this.membres
      .filter(m => 
        !this.membresAnniversaireSelected.some(s => s.id === m.id) &&
        (`${nomComplet(m, true)}`.toLowerCase().includes(search))
      )
      .slice(0, 10);
  }

  addMembreAnniversaire(membre: Membre) {
    if (!this.membresAnniversaireSelected.some(m => m.id === membre.id)) {
      this.membresAnniversaireSelected.push(membre);
      this.newMatch.membresAnniversaire = this.membresAnniversaireSelected;
      this.membreSearch = '';
    }
  }

  removeMembreAnniversaire(membre: Membre) {
    this.membresAnniversaireSelected = this.membresAnniversaireSelected.filter(m => m.id !== membre.id);
    this.newMatch.membresAnniversaire = this.membresAnniversaireSelected;
  }

  updateEquipesForForfait() {
    const [team1, team2] = this.getEquipeNamesFromNewMatch();
    this.equipesForForfait = [team1, team2].filter(t => t && t.trim() !== '');
  }

  getEquipeNamesFromNewMatch(): [string, string] {
    const type = this.newMatch.typeMatch;
    
    switch (type) {
      case 'INTERNE':
      case 'DUEL':
        return [
          this.newMatch.equipe1?.nom || '',
          this.newMatch.equipe2?.nom || ''
        ];
      case 'AMICAL':
        this.isAmical = true
        const local = this.groupes?.abreviation || this.groupes?.nom || 'Locale';
        let adverse = '';
        if (this.newMatch.groupeAdverse) {
          adverse = this.newMatch.groupeAdverse.abreviation || this.newMatch.groupeAdverse.nom;
        } else if (this.newMatch.nomAdversaireManuel) {
          adverse = this.newMatch.nomAdversaireManuel;
        }
        return [local, adverse];
      case 'ANNIVERSAIRE':
        return ['Équipe Fêtés', 'Équipe Adverses'];
      default:
        return ['', ''];
    }
  }

  onForfaitChange() {
    if (this.newMatch.forfait) {
      this.updateEquipesForForfait();
    } else {
      this.newMatch.equipeForfait = '';
    }
  }

  onAdversaireManuelInput() {
    this.updateEquipesForForfait();
  }

  // getMembreName(membre: number | Membre | null): string {
  //   if (membre === null) return '-';
  //   if (typeof membre === 'number') {
  //     const foundMembre = this.membres.find(m => m.id === membre);
  //     return foundMembre ? `${nomComplet(foundMembre, true)}` : '-';
  //   }
  //   return `${nomComplet(membre, true)}`;
  // }

  isDateValid(date: string | undefined): boolean {
    if (!date) return false;
    try {
      const parsedDate = new Date(date);
      return !isNaN(parsedDate.getTime());
    } catch {
      return false;
    }
  }

  generateMatchPoster(match: Match): void {
  if (!match.id) return;

  // Optionnel : un petit indicateur de chargement global ou sur le bouton
  this.loading = true; 

  this.matchService.generatePoster(match.id).subscribe({
    next: (blob: Blob) => {
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      // Nom du fichier : Match_EquipeA_vs_EquipeB.png
      const fileName = `Affiche_${match.groupeAdverse?.nom?.replace(/\s+/g, '_') || 'Match'}.png`;
      link.download = fileName;
      link.click();
      window.URL.revokeObjectURL(url);
      this.loading = false;
      this.snackBar.open(t('ui.ts_affiche_generee_avec_succes_bc94'), 'OK', { duration: 3000 });
    },
    error: (err) => {
      this.loading = false;
      this.snackBar.open(t('ui.ts_erreur_lors_de_la_generation_de__92d4'), 'Fermer', { duration: 3000 });
    
    }
  });
}

isMatchJoue(match: Match): boolean {
  return !!match.rapporteur;
}

// Vérifie si on est le jour du match ou après (pour la feuille de présence)
isMatchTodayOrPast(match: Match): boolean {
  if (!match.dateMatch) return false;
  const matchDate = new Date(match.dateMatch);
  const today = new Date();
  matchDate.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  return matchDate <= today;
}

// Pour le bouton d'édition (toujours possible selon ta réflexion)
canEditMatch(match: Match): boolean {
  // Tu peux ajouter une condition ici plus tard si nécessaire
  return true;
}

  // isCreateFormValid(): boolean {
  //   if (!this.newMatch.typeMatch || !this.isDateValid(this.newMatch.dateMatch)) {
  //     return false;
  //   }

  //   const type = this.newMatch.typeMatch;

  //   switch (type) {
  //     case 'INTERNE':
  //     case 'DUEL':
  //       return !!this.newMatch.equipe1 && !!this.newMatch.equipe2 &&
  //              this.newMatch.equipe1.id !== this.newMatch.equipe2?.id;
      
  //     case 'AMICAL':
  //       if (this.selectedSourceAdversaire === 'GROUPE_EXISTANT') {
  //         return !!this.newMatch.groupeAdverse;
  //       }
  //       if (this.selectedSourceAdversaire === 'MANUEL') {
  //         return !!this.newMatch.nomAdversaireManuel?.trim();
  //       }
  //       return false;
      
  //     case 'ANNIVERSAIRE':
  //       return this.membresAnniversaireSelected.length > 0;
      
  //     default:
  //       return false;
  //   }
  // }
}