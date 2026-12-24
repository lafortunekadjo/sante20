import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Subject, forkJoin, of } from 'rxjs';
import { takeUntil, catchError } from 'rxjs/operators';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatNativeDateModule } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatTableModule } from '@angular/material/table';
import { MatCardModule } from '@angular/material/card';
import { MatGridListModule } from '@angular/material/grid-list';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatChipsModule } from '@angular/material/chips';
import { LayoutModule, BreakpointObserver, Breakpoints } from '@angular/cdk/layout';

// Charts
import { 
  ArcElement, BarController, BarElement, CategoryScale, 
  Chart, ChartConfiguration, ChartData, ChartType, 
  DoughnutController, Legend, LinearScale, Title, Tooltip 
} from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';

// Services
import { StatsService } from '../../../../core/services/stats.service';
import { Exercice, FinancesService } from '../../../../core/services/finances.service';
import { AuthService } from '../../../../core/services/auth.service';

// Models
import { Stats } from '../../../../core/models/stats.model';

// i18n
import { TranslateModule } from '@ngx-translate/core';
import { map, Observable } from 'rxjs';
import { DevisePipe } from '../../../../core/pipes/devise.pipe';
import { ExportClassementComponent } from '../../../../shared/components/export-classement/export-classement.component';
import { LigneExportClassement } from '../../../../core/models/stats.model';
import { CATEGORIES_MATCH } from '../../../../core/models/match.model';
import { t } from '../../../../core/i18n/traduire';

// Register Chart.js components
Chart.register(
  BarController,
  DoughnutController,
  CategoryScale,
  LinearScale,
  ArcElement,
  BarElement,
  Title,
  Tooltip,
  Legend
);

// Interface Exercice
// interface Exercice {
//   id: number;
//   nom: string;
//   dateDebut: string;
//   dateFin: string;
//   actif: boolean;
//   cloture: boolean;
// }

type FilterMode = 'season' | 'dateRange' | 'year';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [ExportClassementComponent, DevisePipe, 
    CommonModule,
    RouterModule,
    FormsModule,
    ReactiveFormsModule,
    // Material
    MatTableModule,
    MatPaginatorModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatCardModule,
    MatIconModule,
    MatGridListModule,
    MatListModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    MatChipsModule,
    LayoutModule,
    // Charts
    BaseChartDirective,
    // i18n
    TranslateModule
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss'
})
export class RDashboardComponent implements OnInit, OnDestroy {

  /**
   * Liste de démarrage d'un nouveau groupe : inviter ses joueurs, créer un premier match, saisir le score. Chaque étape se coche
   * toute seule d'après les chiffres du groupe, et la carte disparaît quand les trois sont faites.
   */
  etapesDemarrage(): { fait: boolean; titre: string; aide: string; lien: string[] }[] {
    const membres = this.stats?.memberCount || 0;
    const matchsJoues = this.stats?.totalMatches || 0;
    const matchsAVenir = this.stats?.upcomingMatches?.length || 0;
    return [
      { fait: membres >= 5, titre: 'Invite tes joueurs', aide: 'Partage ton lien sur WhatsApp : 5 joueurs ou plus.', lien: ['/responsable/invitations'] },
      { fait: matchsJoues > 0 || matchsAVenir > 0, titre: 'Crée ton premier match', aide: 'Date, lieu, équipes : en quelques secondes.', lien: ['/responsable/matchs'] },
      { fait: matchsJoues > 0, titre: 'Saisis le score', aide: 'Après le match : score, buteurs, joueurs présents.', lien: ['/responsable/matchs'] }
    ];
  }
  etapesFaites(): number { return this.etapesDemarrage().filter(e => e.fait).length; }
  demarrageTermine(): boolean { return this.etapesFaites() === 3; }

  /** « vs Vert » pour un adversaire ; « Bleu vs Vert » (match interne) reste tel quel : pas de second « vs ». */
  libelleAdversaire(opponent: string | null | undefined): string {
    const o = (opponent ?? '').trim();
    return /\bvs\b/i.test(o) ? o : 'vs ' + o;
  }

  private destroy$ = new Subject<void>();

  // États
  isLoading = true;
  isLoadingExercices = false;
  activeTab        = 0;
  showAllTeams     = false;

  // Lignes exportables en image (celles affichées, sur la période choisie)
  exportEquipes: LigneExportClassement[] = [];
  exportButeurs: LigneExportClassement[] = [];
  exportPasseurs: LigneExportClassement[] = [];
  exportAssidus: LigneExportClassement[] = [];
  readonly colonnesEquipes = ['J', 'V', 'N', 'D', 'B', 'Pts'];
  showAllScorers   = false;
  showAllAssists   = false;
  showAllAttendance = false;
  // showAllTeams      = false;
  // showAllScorers    = false;
  // showAllAssists    = false;
  // showAllAttendance = false;
  currentDate: Date = new Date();

  // Mode de filtrage
  filterMode: FilterMode = 'season';

  // Filtre par année civile (1er janvier – 31 décembre)
  selectedAnnee = new Date().getFullYear();
  readonly annees: number[] = Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - i);

  // Catégorie de match retenue pour les classements de joueurs ('' = toutes) ; le classement des équipes ne compte que le championnat
  categorieFiltre = '';
  readonly categories = CATEGORIES_MATCH;

  // Période actuellement affichée (pour recharger sans perdre le filtre)
  private periodeDebut?: Date;
  private periodeFin?: Date;

  // Exercices (Saisons)
  exercices: Exercice[] = [];
  selectedExerciceId: number | null = null;
  currentExercice: Exercice | null = null;

  // Formulaire de filtre par dates
  dateRangeForm: FormGroup;

  // Statistiques
  stats: any = {
    memberCount: 0,
    totalContributions: 0,
    paidSanctions: { amount: 0, count: 0 },
    unpaidSanctions: { amount: 0, count: 0 },
    sanctionsPercentage: 0,
    contributionsByMonth: [],
    upcomingMatches: [],
    topScorers: [],
    topAssists: [],
    topAttendance: [],
    totalDues: 0,
    totalFines: 0,
    totalMatches: 0,
    avgGoalsPerMatch: 0,
    activePlayers: 0,
    participationRate: 0,
    bestPerformingTeam: '',
    teamComparison: [],
    totalGoal:0
  };

  // Configuration des graphiques
  donutChartData: ChartData<'doughnut'> = {
    labels: ['Sanctions Payées', 'Sanctions Non Payées'],
    datasets: [{ data: [], backgroundColor: ['#10b981', '#ef4444'] }],
  };
  
  barChartData: ChartData<'bar'> = {
    labels: [],
    datasets: [{ data: [], label: 'Contributions', backgroundColor: '#667eea' }],
  };
  
  donutChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    plugins: { legend: { position: 'top' } },
  };
  
  barChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    plugins: { legend: { display: false } },
  };
  
  donutChartType: ChartType = 'doughnut';
  barChartType: ChartType = 'bar';

  // Grid responsive
  gridCols!: Observable<number>;

  constructor(
    private statService: StatsService,
    private financesService: FinancesService,
    private authService: AuthService,
    private fb: FormBuilder,
    private breakpointObserver: BreakpointObserver
  ) {
    this.dateRangeForm = this.fb.group({
      start: [null],
      end: [null],
    });

    // Configuration de la grille responsive
    this.gridCols = this.breakpointObserver.observe([
      Breakpoints.XSmall,
      Breakpoints.Small,
      Breakpoints.Medium,
      Breakpoints.Large,
      Breakpoints.XLarge
    ]).pipe(
      map((result) => {
        if (result.breakpoints[Breakpoints.XSmall]) return 1;
        if (result.breakpoints[Breakpoints.Small]) return 2;
        if (result.breakpoints[Breakpoints.Medium]) return 2;
        return 4;
      })
    );
  }

  // ============ LIFECYCLE ============

  ngOnInit(): void {
    this.loadExercices();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ============ CHARGEMENT DES EXERCICES ============

  /**
   * Charge la liste des exercices (saisons) du groupe
   */
  private loadExercices(): void {
    this.isLoadingExercices = true;
    const groupeId = this.authService.getGroupe();

    if (!groupeId) {
      console.error('Groupe ID not found');
      this.isLoadingExercices = false;
      this.loadStats();
      return;
    }

    this.financesService.getExercicesByGroupe(groupeId)
      .pipe(takeUntil(this.destroy$))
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

          // Charger les stats avec l'exercice sélectionné
          this.loadStatsForSelectedExercice();
        },
        error: (err) => {
          console.error('Erreur lors du chargement des exercices:', err);
          this.isLoadingExercices = false;
          // Charger les stats sans filtre d'exercice
          this.loadStats();
        }
      });
  }

  // ============ GESTION DU MODE DE FILTRAGE ============

  /**
   * Change le mode de filtrage (saison ou plage de dates)
   */
  onFilterModeChange(mode: FilterMode): void {
    this.filterMode = mode;

    if (mode === 'season' && this.selectedExerciceId) {
      this.loadStatsForSelectedExercice();
    } else if (mode === 'year') {
      this.loadStatsForYear();
    }
  }

  /** Changement de l'année choisie. */
  onAnneeChange(annee: number): void {
    this.selectedAnnee = annee;
    if (this.filterMode === 'year') this.loadStatsForYear();
  }

  private loadStatsForYear(): void {
    this.loadStats(new Date(this.selectedAnnee, 0, 1), new Date(this.selectedAnnee, 11, 31));
  }

  /** Changement de catégorie : on recharge la même période. */
  onCategorieChange(): void {
    this.loadStats(this.periodeDebut, this.periodeFin);
  }

  /** Bouton « actualiser » : même période, même catégorie. */
  recharger(): void {
    this.loadStats(this.periodeDebut, this.periodeFin);
  }

  /**
   * Gère le changement d'exercice/saison
   */
  onExerciceChange(exerciceId: number): void {
    this.selectedExerciceId = exerciceId;
    
    if (this.filterMode === 'season') {
      this.loadStatsForSelectedExercice();
    }
  }

  /**
   * Charge les stats pour l'exercice sélectionné
   */
  private loadStatsForSelectedExercice(): void {
    if (!this.selectedExerciceId) {
      this.loadStats();
      return;
    }

    const exercice = this.exercices.find(e => e.id === this.selectedExerciceId);
    if (!exercice) {
      this.loadStats();
      return;
    }

    const startDate = new Date(exercice.dateDebut);
    const endDate = new Date(exercice.dateFin);

    this.loadStats(startDate, endDate);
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

  // ============ FILTRAGE PAR DATES ============

  /**
   * Applique le filtre de dates personnalisé
   */
  applyDateFilter(): void {
    const { start, end } = this.dateRangeForm.value;
    
    if (start && end && start <= end) {
      this.filterMode = 'dateRange';
      this.loadStats(start, end);
    } else {
      console.warn('Plage de dates invalide');
    }
  }

  /**
   * Réinitialise le filtre et revient à la saison en cours
   */
  resetDateFilter(): void {
    this.dateRangeForm.reset();
    this.filterMode = 'season';
    
    // Revenir à l'exercice actif
    if (this.currentExercice) {
      this.selectedExerciceId = this.currentExercice.id;
    }
    
    this.loadStatsForSelectedExercice();
  }

  /**
   * Vérifie si un filtre de dates est actif
   */
  hasDateFilter(): boolean {
    const { start, end } = this.dateRangeForm.value;
    return !!(start && end);
  }

  /**
   * Retourne le libellé de la période actuelle
   */
  getCurrentPeriodLabel(): string {
    const categorie = this.categorieFiltre ? ` · ${t('MATCH.CATEGORIES.' + this.categorieFiltre)}` : '';
    return this.libellePeriode() + categorie;
  }

  private libellePeriode(): string {
    if (this.filterMode === 'year') return `Année ${this.selectedAnnee}`;
    if (this.filterMode === 'dateRange' && this.hasDateFilter()) {
      const { start, end } = this.dateRangeForm.value;
      const startStr = start.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
      const endStr = end.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
      return `${startStr} - ${endStr}`;
    }
    
    const exercice = this.getSelectedExercice();
    if (exercice) {
      return exercice.libelle;
    }
    
    return 'Toutes les données';
  }

  // ============ CHARGEMENT DES STATISTIQUES ============

  /**
   * Charge les statistiques principales
   */
  public loadStats(startDate?: Date, endDate?: Date): void {
    this.isLoading = true;
    this.periodeDebut = startDate;
    this.periodeFin = endDate;

    this.statService.getResponsableStats(startDate, endDate, this.categorieFiltre || undefined)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (data) => {
          this.stats = {
            ...this.stats,
            ...data,
            contributionsByMonth: data.contributionsByMonth || [],
            upcomingMatches: this.sortAndLimitUpcomingMatches(data.upcomingMatches || []),
            topScorers: data.topScorers || [],
            topAssists: data.topAssists || [],
            topAttendance: data.topAttendance || [],
            
            // Métriques sportives
            totalMatches: data.totalMatches || 0,
            avgGoalsPerMatch: data.avgGoalsPerMatch || 0,
            activePlayers: data.activePlayers || 0,
            participationRate: data.participationRate || 0,
            bestPerformingTeam: data.bestPerformingTeam || '',
            bestTeamTotalGoals: data.bestTeamTotalGoals || 0,
            teamComparison: data.teamComparison || [],
            totalGoal:data.totalGoal || 0,

            
            // Finances
            totalDues: data.totalDues || 0,
            totalFines: data.totalFines || 0,
            
            totalSanction: data.unpaidSanctions
          };

          this.preparerExports();


          // Mise à jour des graphiques
          this.updateCharts();

          this.isLoading = false;
        },
        error: (err) => {
          console.error('Erreur lors du chargement des statistiques:', err);
          this.isLoading = false;
        }
      });
  }

  /** Prépare les lignes que les boutons « Partager en image » enverront au serveur. */
  private preparerExports(): void {
    const n = (v: unknown) => String(v ?? 0);
    this.exportEquipes = (this.stats.teamComparison || []).map((t: any, i: number) => ({
      rang: i + 1, nom: t.teamName,
      cellules: [n(t.played), n(t.wins), n(t.draws), n(t.losses), n(t.totalGoals), n(t.points)]
    }));
    this.exportButeurs = (this.stats.topScorers || []).map((p: any, i: number) => ({ rang: i + 1, nom: p.name, valeur: n(p.goals) }));
    this.exportPasseurs = (this.stats.topAssists || []).map((p: any, i: number) => ({ rang: i + 1, nom: p.name, valeur: n(p.assists) }));
    this.exportAssidus = (this.stats.topAttendance || []).map((p: any, i: number) => ({ rang: i + 1, nom: p.name, valeur: n(p.appearances) }));

    // L'écran n'affiche que les 10 premiers ; l'export garde jusqu'à 30 lignes
    const garder = (liste: any[], cle: string) => {
      if (liste.length <= 10) return liste;
      const seuil = liste[9][cle];
      return liste.filter((p, i) => i < 10 || p[cle] === seuil);   // les ex æquo du 10e ne sont pas coupés
    };
    this.stats = {
      ...this.stats,
      topScorers: garder(this.stats.topScorers || [], 'goals'),
      topAssists: garder(this.stats.topAssists || [], 'assists'),
      topAttendance: garder(this.stats.topAttendance || [], 'appearances')
    };
  }

  /**
   * Met à jour les graphiques
   */
  private updateCharts(): void {
    // Graphique donut pour les sanctions
    this.donutChartData.datasets[0].data = [
      this.stats.paidSanctions.count,
      this.stats.unpaidSanctions.count,
    ];

    // Graphique barres pour les contributions
    this.barChartData.labels = this.stats.contributionsByMonth.map((item: { month: any; }) => item.month);
    this.barChartData.datasets[0].data = this.stats.contributionsByMonth.map((item: { amount: any; }) => item.amount);
  }

  /**
   * Trie et limite les matchs à venir aux 3 plus proches
   */
  private sortAndLimitUpcomingMatches(matches: any[]): any[] {
    if (!matches || matches.length === 0) {
      return [];
    }

    const now = new Date();

    return matches
      .filter(match => {
        const matchDate = new Date(match.date);
        return matchDate >= now;
      })
      .sort((a, b) => {
        const dateA = new Date(a.date);
        const dateB = new Date(b.date);
        return dateA.getTime() - dateB.getTime();
      })
      .slice(0, 3);
  }

  /**
   * Crée un graphique de comparaison des équipes (optionnel)
   */
  private createTeamComparisonChart(): void {
    if (this.stats.teamComparison && this.stats.teamComparison.length > 0) {
    }
  }
}