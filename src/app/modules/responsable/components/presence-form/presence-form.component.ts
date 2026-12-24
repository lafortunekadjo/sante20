import { normaliserDiscipline } from '../../../../core/utils/referentiel';
// presence-form.component.ts - isAmicalWithPlatformGroupersion avec support matchs amicaux inter-groupes

import { t } from '../../../../core/i18n/traduire';
import { CommonModule } from '@angular/common';
import { Component, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTableDataSource } from '@angular/material/table';
import { MatTabsModule } from '@angular/material/tabs';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { catchError, forkJoin, switchMap, throwError, of, EMPTY } from 'rxjs';

import { Membre } from '../../../../core/models/membre.model';
import { Presence } from '../../../../core/models/presence.model';
import { Groupe } from '../../../../core/models/groupe.model';
import { MatchService } from '../../../../core/services/match.service';
import { EvenementMatch, EvenementMatchService } from '../../../../core/services/evenement-match.service';
import { FeuilleImageDialogComponent } from './feuille-image-dialog.component';
import { FicheHdmDialogComponent } from './fiche-hdm-dialog.component';
import { MatDialog } from '@angular/material/dialog';
import { TranslateService } from '@ngx-translate/core';
import { PresenceService } from '../../../../core/services/presence.service';
import { GroupeService } from '../../../../core/services/groupe.service';
import { MembreService } from '../../../../core/services/membre.service';
import { AuthService } from '../../../../core/services/auth.service';
import { Match, groupeCreateurDe } from '../../../../core/models/match.model';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas'
import { MatchImageService } from '../../../../core/services/match-image.service';
import { MatMenuModule, MatMenuTrigger } from '@angular/material/menu';
import { MatDividerModule } from '@angular/material/divider';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { FileOpener } from '@capacitor-community/file-opener';
import { Capacitor } from '@capacitor/core';
import { TranslateModule } from '@ngx-translate/core';
import { MatTooltipModule } from '@angular/material/tooltip';
import { nomComplet } from '../../../../core/utils/nom';
import { FicheStatutComponent } from '../../../../shared/components/fiche-statut/fiche-statut.component';

import { TentativesPointageComponent } from './tentatives-pointage.component';
import { ResumeAnnoncesComponent } from './resume-annonces.component';

@Component({
  selector: 'app-presence-form',
  standalone: true,
  imports: [
    TentativesPointageComponent,
    ResumeAnnoncesComponent,
    CommonModule,
    FormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatCheckboxModule,
    MatProgressSpinnerModule,
    MatExpansionModule,
    MatSnackBarModule,
    MatTabsModule,
    RouterModule,
    FicheStatutComponent,
    MatMenuTrigger,
    MatMenuModule,
    MatDividerModule,
    TranslateModule,
    MatTooltipModule
  ],
  templateUrl: './presence-form.component.html',
  styleUrls: ['./presence-form.component.scss']
})
export class PresenceFormComponent implements OnInit {

  dataSource = new MatTableDataSource<Presence>([]);
  isLoading = true;
  /** Vrai pendant l'enregistrement : l'écran dit « Enregistrement en cours » et un second toucher est ignoré. */
  isSaving = false;
  isGeneratingPdf = false;
  match: Match | null = null;
  groupeActif: Groupe | null = null;

  /** Discipline du groupe, quelle que soit la façon dont elle a été saisie (FOOTBALL, « Football »…). Sans discipline : football. */
  get estFootball(): boolean {
    const d = normaliserDiscipline(this.groupeActif?.discipline);
    return !d || d === 'Football' || d === 'Futsal';
  }
  get estBasketball(): boolean { return normaliserDiscipline(this.groupeActif?.discipline) === 'Basketball'; }
  get estVolleyball(): boolean { return normaliserDiscipline(this.groupeActif?.discipline) === 'Volleyball'; }
  groupeAdverse: Groupe | null = null;

  // Ajouter cette propriété
isGeneratingImage = false;
selectedImageFormat: 'full' | 'story' | 'square' = 'full';

  // ── Navigation tabs ──
  activeTab: 'equipe1' | 'equipe2' | 'add' | 'journee' = 'equipe1';

  // ── Journée : match non joué, motifs, absences excusées ──
  readonly motifsMatchNonJoue = ['PLUIE', 'ADVERSAIRE_ABSENT', 'TERRAIN', 'EFFECTIF', 'AUTRE'];
  readonly motifsNonJoue = ['SURNOMBRE', 'BLESSE', 'ARBITRE', 'REMPLACANT', 'AUTRE'];
  private dialog = inject(MatDialog);
  private translate = inject(TranslateService);
  /** Chronologie du match (saisie en direct) : sert à la feuille PDF. */
  liveEvenements: EvenementMatch[] = [];

  /** Match saisi événement par événement : buts, passes et cartons viennent de la saisie en direct. */
  modeChronologie = false;
  matchNonJoue = false;
  motifMatchNonJoue = 'PLUIE';
  /** Absents excusés (membreId → motif facultatif). Un membre ni présent ni excusé est simplement absent. */
  absencesExcusees = new Map<number, string>();
  absentSearch = '';

  // ── Cards joueurs expandées ──
  private expandedPlayers = new Set<string>();
  
  // Membres des deux groupes
  membres: Membre[] = [];
  membresDisponibles: Membre[] = [];
  membresAdverse: Membre[] = [];
  membresNonPresents: Membre[] = [];
  membresAdverseNonPresents: Membre[] = [];
  
  // Noms des équipes
  equipeNames: [string, string] = ['Équipe 1', 'Équipe 2'];
  
  // Pour ajouter des membres
  selectedMembreIdToAdd: number | null = null;
  selectedMembreAdverseIdToAdd: number | null = null;
  occasionalPlayerName = '';
  occasionalPlayerTeam = '';
  membreSearch = '';
  membreAdverseSearch = '';
  today = new Date();
  selectedMemberIds: Set<number> = new Set();
  selectedMembreIdsToAdd: number[] = [];
  selectedMembreAdverseIdsToAdd: number[] = [];
  public _refreshCounter = 0;
  cdRef: any;

  constructor(
    private matchService: MatchService,
    private presenceService: PresenceService,
    private evenementMatchService: EvenementMatchService,
    private groupeService: GroupeService,
    private membreService: MembreService,
    private authService: AuthService,
    private route: ActivatedRoute,
    private router: Router,
    private snackBar: MatSnackBar,
    private cdr: ChangeDetectorRef,
    private matchImageService: MatchImageService
  ) {}

  // ── Méthodes navigation ──────────────────────────────────
  setTab(tab: 'equipe1' | 'equipe2' | 'add' | 'journee'): void {
    this.activeTab = tab;
  }

  togglePlayerCard(presence: any): void {
    const key = this.getPresenceKey(presence);
    if (this.expandedPlayers.has(key)) this.expandedPlayers.delete(key);
    else                               this.expandedPlayers.add(key);
  }

  isPlayerExpanded(presence: any): boolean {
    return this.expandedPlayers.has(this.getPresenceKey(presence));
  }

  private getPresenceKey(presence: any): string {
    return presence?.membre?.id
      ? `m_${presence.membre.id}`
      : `o_${presence.nomOccasionnel || Math.random()}`;
  }

  ngOnInit(): void {
    const matchId = Number(this.route.snapshot.paramMap.get('matchId'));
    this.loadData(matchId);
  }


  // 2. Fonction d'ajout groupé avec déduction d'équipe
// addMembresToPresenceList(): void {
//   if (!this.selectedMembreIdsToAdd || this.selectedMembreIdsToAdd.length === 0) return;

//   const membersToProcess = this.membresDisponibles.filter(m => 
//     this.selectedMembreIdsToAdd.includes(m.id)
//   );

//   membersToProcess.forEach(membre => {
//     let position = 1; // Par défaut Equipe 1
//     let nomEquipe = this.equipeNames[0];

//     // Si le membre a déjà une équipe définie dans son profil
//     if (membre.equipe) {
//       // On vérifie si son équipe correspond à l'équipe 2 du match
//       if (this.equipeNames[1] && membre.equipe.nom === this.equipeNames[1]) {
//         position = 2;
//         nomEquipe = this.equipeNames[1];
//       } else {
//         // Par défaut équipe 1 ou son équipe spécifique
//         position = 1;
//         nomEquipe = this.equipeNames[0];
//       }
//     }

//     const newPresence: any = {
//       match: this.match,
//       membre: membre,
//       equipePosition: position,
//       equipeMatch: nomEquipe,
//       aJoue: true,
//       buts: 0,
//       penalti: 0,
//       butsContreSonCamp: 0,
//       cartonsJaunes: 0,
//       cartonsRouges: 0
//     };

//     this.dataSource.data = [...this.dataSource.data, newPresence];
//   });

//   // Nettoyage de la liste des disponibles
//   this.membresDisponibles = this.membresDisponibles.filter(m => 
//     !this.selectedMembreIdsToAdd.includes(m.id)
//   );


  

//   // Reset du formulaire
//   this.selectedMembreIdsToAdd = [];
//   this.membreSearch = '';
//    this.refreshView();
//   this.showSnackbar(`${membersToProcess.length} membres ajoutés à la feuille de match`, 'success');
// }

isMemberSuspended(membre: Membre): boolean {
  // Ajustez selon votre backend : peut être membre.suspendu, !membre.actif, etc.
  return membre.estSuspendu === true; 
}


addMembresToPresenceList(): void {
  // Vérification de sécurité
  if (!this.selectedMembreIdsToAdd || this.selectedMembreIdsToAdd.length === 0) {
    this.showSnackbar('Veuillez sélectionner au moins un membre', 'error');
    return;
  }

  const idsToProcess = [...this.selectedMembreIdsToAdd]; // Copie pour éviter les effets de bord
  const membersToProcess = this.membresNonPresents.filter(m => idsToProcess.includes(m.id));

  if (membersToProcess.length === 0) {
    console.error("Aucun membre trouvé dans membresDisponibles pour les IDs:", idsToProcess);
    return;
  }

  const newPresences: Presence[] = [];

  membersToProcess.forEach(membre => {
    // Déduction automatique de l'équipe
    let position = 1;
    let nomEquipe = this.equipeNames[0];

    // Si le membre appartient déjà à l'équipe 2 du match
    if (membre.equipe && this.equipeNames[1] && membre.equipe.nom === this.equipeNames[1]) {
      position = 2;
      nomEquipe = this.equipeNames[1];
    }

    const newPresence: any = {
    id: 0,
      match: this.match!,
      membre: membre,
      present: true,
      aJoue: true,
      estCapitaine: false,
      buts: 0,
      passes: 0,
      penalti: 0,
      butsContreSonCamp: 0,
      estHommeDuMatch: false,
      estHommeDuMatchEq: false,
      equipeMatch: this.getDefaultTeamForNewPlayer(membre, false),
      cartonsJaunes: 0,
      cartonsRouges: 0,
      nomOccasionnel: '',
      estGardien: false,
      points: 0,
      paniers2pts: 0,
      paniers3pts: 0,
      lancersFrancs: 0,
      rebonds: 0,
      interceptions: 0,
      contres: 0,
      fautes: 0,
      jets7m: 0,
      deuxMinutes: 0,
      equipePosition: 0
    };
    newPresences.push(newPresence);
  });

  // Mise à jour de la source de données (Immutable update)
  this.dataSource.data = [...this.dataSource.data, ...newPresences];

  // Nettoyage de la liste des disponibles
  this.membresNonPresents = this.membresNonPresents.filter(m => !idsToProcess.includes(m.id));

  // Reset des champs de sélection
  const totalAdded = membersToProcess.length;
  this.selectedMembreIdsToAdd = []; 
  this.membreSearch = '';
  
  this._refreshCounter++;
     this.refreshView();
  this.showSnackbar(`${totalAdded} membre(s) ajouté(s) avec succès`, 'success');
}

// Optionnel: Sélectionner tout ce qui est filtré
selectAllMembres(): void {
  const currentFilteredIds = this.filteredMembres().map(m => m.id);
  this.selectedMembreIdsToAdd = [...currentFilteredIds];
}


  // Couleurs par défaut des équipes (RGB)
team1Color: number[] = [25, 118, 210];   // Bleu par défaut
team2Color: number[] = [211, 47, 47];    // Rouge par défaut

// Couleurs light pour les fonds
team1ColorLight: number[] = [227, 242, 253];  // Bleu clair
team2ColorLight: number[] = [255, 235, 238];  // Rouge clair

// ===== AJOUTER CETTE MÉTHODE DANS ngOnInit OU loadData =====

/**
 * Initialise les couleurs des équipes depuis le match
 * À appeler après avoir chargé le match
 */
private initTeamColors(): void {
  // Équipe 1
  if (this.match?.equipe1?.couleur) {
    this.team1Color = this.hexToRgb(this.match.equipe1.couleur);
    this.team1ColorLight = this.lightenColor(this.team1Color, 0.85);
  } else if (this.match?.equipe1?.couleur) {
    this.team1Color = this.hexToRgb(this.match.equipe1.couleur);
    this.team1ColorLight = this.lightenColor(this.team1Color, 0.85);
  }

  // Équipe 2
  if (this.match?.equipe2?.couleur) {
    this.team2Color = this.hexToRgb(this.match.equipe2.couleur);
    this.team2ColorLight = this.lightenColor(this.team2Color, 0.85);
  } else if (this.match?.equipe2?.couleur) {
    this.team2Color = this.hexToRgb(this.match.equipe2.couleur);
    this.team2ColorLight = this.lightenColor(this.team2Color, 0.85);
  }

}


// Méthode d'ajout groupé
addSelectedMembersToTeam(position: number): void {
  const membersToAdd = this.membresNonPresents.filter(m => this.selectedMemberIds.has(m.id));
  
  membersToAdd.forEach(membre => {
    // On réutilise votre logique existante mais en fixant la position
    const newPresence: any = {
      match: this.match,
      membre: membre,
      equipePosition: position,
      equipeMatch: this.equipeNames[position - 1],
      aJoue: true,
      buts: 0, penalti: 0, butsContreSonCamp: 0,
      cartonsJaunes: 0, cartonsRouges: 0
    };
    
    this.dataSource.data = [...this.dataSource.data, newPresence];
  });

  // Nettoyage : on retire les membres ajoutés de la liste de choix
  this.membresNonPresents = this.membresNonPresents.filter(m => !this.selectedMemberIds.has(m.id));
  this.selectedMemberIds.clear();
  this.membreSearch = '';
  
  this._refreshCounter++; // Pour déclencher les getters equipe1Players/equipe2Players
  this.refreshView();
  this.showSnackbar(`${membersToAdd.length} joueurs ajoutés.`, 'success');
}
/**
 * Convertit une couleur hex en RGB
 */
private hexToRgb(hex: string): number[] {
  if (!hex) return [128, 128, 128]; // Gris par défaut
  
  // Nettoyer le hex
  hex = hex.replace('#', '');
  
  // Gérer les formats courts (ex: "fff")
  if (hex.length === 3) {
    hex = hex.split('').map(c => c + c).join('');
  }
  
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  
  return [isNaN(r) ? 128 : r, isNaN(g) ? 128 : g, isNaN(b) ? 128 : b];
}

/**
 * Éclaircit une couleur pour les fonds
 */
private lightenColor(rgb: number[], factor: number): number[] {
  return rgb.map(c => Math.round(c + (255 - c) * factor));
}

/**
 * Assombrit une couleur pour les textes sur fond clair
 */
private darkenColor(rgb: number[], factor: number): number[] {
  return rgb.map(c => Math.round(c * (1 - factor)));
}


// ============================================================
// FEUILLE DE MATCH PDF - AVEC COULEURS DYNAMIQUES
// ============================================================

// async downloadMatchSheetAsPdf(): Promise<void> {
//   const element = document.getElementById('print-section');
//   if (!element) return;

//   this.isLoading = true;
  
//   try {
//     element.style.display = 'block';
//     element.style.position = 'absolute';
//     element.style.left = '-9999px';
//     element.style.width = '210mm';

//     await new Promise(resolve => setTimeout(resolve, 500));

//     const canvas = await html2canvas(element, {
//       scale: 2,
//       useCORS: true,
//       logging: false,
//       allowTaint: true,
//       backgroundColor: '#ffffff'
//     });

//     const imgData = canvas.toDataURL('image/jpeg', 0.7);

//     const pdf = new jsPDF({
//       orientation: 'portrait',
//       unit: 'mm',
//       format: 'a4',
//       compress: true
//     });

//     const pdfWidth = pdf.internal.pageSize.getWidth();
//     const imgWidth = pdfWidth - 20;
//     const imgHeight = (canvas.height * imgWidth) / canvas.width;

//     pdf.addImage(imgData, 'JPEG', 10, 10, imgWidth, imgHeight);
    
//     pdf.save(`Match_${Date.now()}.pdf`);

//     element.style.display = 'none';
//     canvas.width = 0;
//     canvas.height = 0;

//   } catch (error) {
//     console.error('Erreur PDF:', error);
//   } finally {
//     this.isLoading = false;
//   }
// }


  // ===== GETTERS =====

get equipe1Players(): Presence[] {
  const _ = this._refreshCounter;
  return this.dataSource.data.filter(p => {
    // 1. Si la position est explicitement 1
    if (p.equipePosition === 1) return true;
    
    // 2. Si pas de position, on déduit par le nom
    if (!p.equipePosition || p.equipePosition === 0) {
      return p.equipeMatch === this.equipeNames[0] || !p.equipeMatch; 
      // Note: !p.equipeMatch renvoie true pour mettre par défaut dans l'équipe 1
    }
    
    return false;
  });
}

get equipe2Players(): Presence[] {
  const _ = this._refreshCounter;
  return this.dataSource.data.filter(p => {
    // 1. Si la position est explicitement 2
    if (p.equipePosition === 2) return true;
    
    // 2. Si pas de position, on déduit par le nom
    if (!p.equipePosition || p.equipePosition === 0) {
      return p.equipeMatch === this.equipeNames[1];
    }
    
    return false;
  });
}

// Filtrer les membres disponibles par recherche
  get filteredMembresDisponibles(): Membre[] {
    if (!this.membreSearch) return this.membresNonPresents;
    const search = this.membreSearch.toLowerCase();
    return this.membresNonPresents.filter(m => 
      nomComplet(m, true).toLowerCase().includes(search)
    );
  }

  toggleMemberSelection(membreId: number): void {
    if (this.selectedMemberIds.has(membreId)) {
      this.selectedMemberIds.delete(membreId);
    } else {
      this.selectedMemberIds.add(membreId);
    }
  }

  // Ajout groupé
  addSelectedMembers(position: number): void {
    if (this.selectedMemberIds.size === 0) return;

    const toAdd = this.membresNonPresents.filter(m => this.selectedMemberIds.has(m.id));
    
    toAdd.forEach(membre => {
      const newPresence: any = {
        match: this.match,
        membre: membre,
        equipePosition: position,
        equipeMatch: this.equipeNames[position - 1],
        aJoue: true,
        buts: 0,
        penalti: 0,
        butsContreSonCamp: 0
      };
      this.dataSource.data.push(newPresence);
    });

    // Nettoyage
    this.membresNonPresents = this.membresNonPresents.filter(m => !this.selectedMemberIds.has(m.id));
    this.selectedMemberIds.clear();
    this.membreSearch = '';
    this._refreshCounter++;
    this.refreshView();
    this.showSnackbar('Membres ajoutés avec succès', 'success');
  }

  // onEquipeChange(presence: Presence): void {
  //   presence.equipePosition = (presence.equipeMatch === this.equipeNames[0]) ? 1 : 2;
  //   this._refreshCounter++;
  //   this.updateCounts();
  // }
  get equipe1Count(): number {
    return this.equipe1Players.length;
  }

  get equipe2Count(): number {
    return this.equipe2Players.length;
  }

  get buteursPlayers(): Presence[] {
    return this.dataSource.data.filter(p => 
      (p.buts && p.buts > 0) || 
      (p.penalti && p.penalti > 0) || 
      (p.butsContreSonCamp && p.butsContreSonCamp > 0)
    );
  }

  get passeursPlayers(): Presence[] {
    return this.dataSource.data.filter(p => p.passes && p.passes > 0);
  }

  get isAmicalWithPlatformGroup(): boolean {
    return this.match?.typeMatch === 'AMICAL' && 
           !!this.match?.groupeAdverse?.id;
  }

  get isAmicalWithManualAdversary(): boolean {
    return this.match?.typeMatch === 'AMICAL' && 
           !this.match?.groupeAdverse?.id &&
           !!this.match?.nomAdversaireManuel;
  }

  get cartonsJaunesPlayers(): Presence[] {
    return this.dataSource.data.filter(p => p.cartonsJaunes && p.cartonsJaunes > 0);
  }

  get cartonsRougesPlayers(): Presence[] {
    return this.dataSource.data.filter(p => p.cartonsRouges && p.cartonsRouges > 0);
  }

  // ===== TRACK BY =====

  trackByPresence(index: number, presence: Presence): any {
    return presence.id || `${presence.membre?.id || presence.nomOccasionnel}-${index}`;
  }

  // ===== CHARGEMENT DES DONNÉES =====

  /** Après la validation d'une arrivée hors rayon : recharge la fiche pour y voir la présence créée. */
  rechargerFiche(): void {
    if (this.match?.id) this.loadData(this.match.id);
  }

  loadData(matchId: number): void {
    this.isLoading = true;
    const userId = this.authService.getUserId();

    if (userId === null) {
      this.isLoading = false;
      this.showSnackbar('Erreur: Utilisateur non connecté', 'error');
      return;
    }

    this.groupeService.getGroupe(userId).pipe(
      switchMap(groupe => {
        if (!groupe) {
          throw new Error('Groupe non trouvé');
        }
        this.groupeActif = groupe;

        return forkJoin([
          this.matchService.getMatch(matchId),
          this.presenceService.getPresencesByMatchId(matchId),
          this.membreService.getAllMembres()
        ]);
      }),
      switchMap(([match, presences, allMembres]) => {
        // Amical créé par un AUTRE groupe contre le nôtre : la feuille est la sienne (équipe 1 = lui). Ce groupe-ci gère son
        // côté (équipe 2, ses joueurs) depuis l'écran « amical », comme prévu ; l'ouvrir ici mélangeait les deux équipes.
        if (this.estAmicalCreeParUnAutreGroupe(match)) {
          this.router.navigate(['/responsable/amical', match.id], { replaceUrl: true });
          return EMPTY;
        }
        this.match = match;
        this.membres = allMembres;

        this.equipeNames = this.getEquipeNamesFromMatch(match);
        
        // Si match amical avec groupe adverse, charger ses membres
        if (match.typeMatch === 'AMICAL' && match.groupeAdverse?.id) {
          this.groupeAdverse = match.groupeAdverse;
          
          return this.membreService.getMembresByGroupeId(match.groupeAdverse.id).pipe(
            catchError(err => {
              console.error('Erreur chargement membres adverses:', err);
              return of([] as Membre[]);
            }),
            switchMap(membresAdverse => {
              this.membresAdverse = membresAdverse;
              return of({ presences, allMembres });
            })
          );
        }
        
        return of({ presences, allMembres });
      }),
      catchError(err => {
        console.error('Erreur chargement:', err);
        this.isLoading = false;
        this.showSnackbar('Erreur lors du chargement', 'error');
        return throwError(() => err);
      })
    ).subscribe({
      next: ({ presences: enregistrees }) => {
        const presences = this.avecOfficiels(enregistrees);
        this.dataSource.data = presences.map(p => ({ ...p, present: true, roleArbitre: p.roleArbitre ?? this.roleArbitreDe(p) }));
          this.initTeamColors();
        this.assignDefaultTeams();

        const presentMemberIds = presences
          .filter(p => p?.membre?.id)
          .map(p => p?.membre!.id);
        
        this.membresNonPresents = this.membres
          .filter(m => !presentMemberIds.includes(m.id))
          .sort((a, b) => a.nom.localeCompare(b.nom));
        
        if (this.isAmicalWithPlatformGroup) {
          this.membresAdverseNonPresents = this.membresAdverse
            .filter(m => !presentMemberIds.includes(m.id))
            .sort((a, b) => a.nom.localeCompare(b.nom));
        }

        this.isLoading = false;
        this.refreshView();
        this.chargerJournee(matchId);
        this.evenementMatchService.live(matchId).pipe(catchError(() => of(null))).subscribe(l => {
          this.liveEvenements = l?.evenements ?? [];
          this.modeChronologie = !!l && l.evenements.some(e => e.type !== 'MI_TEMPS');
          this.refreshView();
        });
      }
    });
  }

  /**
   * Première ouverture de la feuille (rien d'enregistré) : l'arbitre et son assistant sont déjà pointés « présents, sans jouer »
   * (motif « Arbitre »). Ils sont là sans jouer : inutile de les chercher dans la liste des absents. Une fois la feuille enregistrée,
   * on ne touche plus à rien : si l'arbitre en a été retiré, il ne revient pas.
   */
  private avecOfficiels(presences: Presence[]): Presence[] {
    if (presences.length || !this.match) return presences;
    const officiels = [this.match.arbitrePrincipal, this.match.arbitreAssistant]
      .filter((m): m is Membre => !!m?.id)
      .filter((m, i, l) => l.findIndex(x => x.id === m.id) === i);   // le même membre n'est pointé qu'une fois
    return officiels.map(membre => ({
      id: 0,
      match: this.match!,
      membre,
      nomOccasionnel: undefined,
      present: true,
      aJoue: false,
      motifNonJoue: 'ARBITRE',
      roleArbitre: undefined,
      estCapitaine: false,
      buts: 0,
      passes: 0,
      penalti: 0,
      butsContreSonCamp: 0,
      estHommeDuMatch: false,
      estHommeDuMatchEq: false,
      equipeMatch: '',
      cartonsJaunes: 0,
      cartonsRouges: 0,
      estGardien: false,
      points: 0,
      paniers2pts: 0,
      paniers3pts: 0,
      lancersFrancs: 0,
      rebonds: 0,
      interceptions: 0,
      contres: 0,
      fautes: 0,
      jets7m: 0,
      deuxMinutes: 0,
      equipePosition: 0
    } as Presence));
  }

  /** Rôle d'arbitre d'une présence d'après les officiels déjà inscrits sur le match (null si ce n'est pas l'arbitre). */
  private roleArbitreDe(p: Presence): 'PRINCIPAL' | 'ASSISTANT' | null {
    if (p.aJoue) return null;
    const id = p.membre?.id;
    const nom = (p.nomOccasionnel ?? '').trim().toLowerCase();
    const m = this.match;
    if (id) {
      if (m?.arbitrePrincipal?.id === id) return 'PRINCIPAL';
      if (m?.arbitreAssistant?.id === id) return 'ASSISTANT';
    } else if (nom) {
      if ((m?.arbitrePrincipalNomOccasionnel ?? '').trim().toLowerCase() === nom) return 'PRINCIPAL';
      if ((m?.arbitreAssistantNomOccasionnel ?? '').trim().toLowerCase() === nom) return 'ASSISTANT';
    }
    return null;
  }

  /**
   * Désigne (ou retire) l'arbitre depuis la feuille, quand le match n'en avait pas ou pour le corriger. Il n'y a qu'un arbitre principal et
   * un assistant : choisir quelqu'un d'autre pour un rôle le retire à son prédécesseur. Enregistré avec la feuille.
   */
  choisirRoleArbitre(presence: Presence, role: 'PRINCIPAL' | 'ASSISTANT' | null): void {
    if (role) {
      this.dataSource.data.forEach(p => { if (p !== presence && p.roleArbitre === role) { p.roleArbitre = null; if (p.motifNonJoue === 'ARBITRE') p.motifNonJoue = null; } });
      presence.motifNonJoue = 'ARBITRE';
    } else if (presence.motifNonJoue === 'ARBITRE') {
      presence.motifNonJoue = null;
    }
    presence.roleArbitre = role;
    this.refreshView();
  }

  /** État de la journée : match non joué et absences excusées déjà enregistrées. */
  private chargerJournee(matchId: number): void {
    this.presenceService.getJournee(matchId).pipe(catchError(() => of(null))).subscribe(j => {
      if (!j) return;
      this.matchNonJoue = !!j.matchNonJoue;
      this.motifMatchNonJoue = j.motifNonJoue || 'PLUIE';
      this.absencesExcusees = new Map((j.absencesExcusees || []).map(a => [a.membreId, a.motif || ''] as [number, string]));
      this.refreshView();
    });
  }

  private refreshView(): void {
    this._refreshCounter++;
    this.cdr.detectChanges();
  }

  // ===== NOMS D'ÉQUIPES =====

  getEquipeNamesFromMatch(match: Match | null): [string, string] {
    if (!match || !match.typeMatch) return ['Équipe 1', 'Équipe 2'];

    switch (match.typeMatch) {
      case 'INTERNE':
      case 'DUEL':
        return [
          match.equipe1?.nom || 'Équipe 1',
          match.equipe2?.nom || 'Équipe 2'
        ];

      case 'AMICAL':
        // L'équipe 1 est toujours le groupe qui a créé la feuille (jamais « le groupe actif » : si l'adversaire ouvre le match,
        // le nom de l'équipe 2 s'affichait deux fois)
        const createur = groupeCreateurDe(match) ?? this.groupeActif;
        const localeName = createur?.abreviation || createur?.nom || 'Locale';
        let adversaireName = 'Adverse';
        
        if (match.groupeAdverse) {
          adversaireName = match.groupeAdverse.abreviation || match.groupeAdverse.nom;
        } else if (match.nomAdversaireManuel) {
          adversaireName = match.nomAdversaireManuel;
        }
        
        return [localeName, adversaireName];

      case 'ANNIVERSAIRE':
        return ['Équipe Fêtés', 'Équipe Adverses'];

      default:
        return ['Équipe 1', 'Équipe 2'];
    }
  }

  /** Amical entre deux groupes de la plateforme, créé par l'autre groupe : nous en sommes l'adversaire. */
  private estAmicalCreeParUnAutreGroupe(match: Match): boolean {
    const mien = this.groupeActif?.id;
    const createur = groupeCreateurDe(match);
    return match.typeMatch === 'AMICAL' && mien != null && createur?.id != null && match.groupeAdverse?.id != null
      && Number(createur.id) !== Number(mien) && Number(match.groupeAdverse.id) === Number(mien);
  }

  needsTeamSelection(): boolean {
    if (this.isAmicalWithPlatformGroup) {
      return true;
    }
    return this.match?.typeMatch !== 'AMICAL';
  }

  getDefaultTeamForNewPlayer(membre?: Membre, fromAdverseGroup: boolean = false): string {
    if (!this.match || !this.match.typeMatch) return this.equipeNames[0];

    switch (this.match.typeMatch) {
      case 'INTERNE':
      case 'DUEL':
        if (membre?.equipe) {
          if (this.match.equipe1?.id === membre.equipe.id) {
            return this.equipeNames[0];
          }
          if (this.match.equipe2?.id === membre.equipe.id) {
            return this.equipeNames[1];
          }
        }
        return this.equipeNames[0];

      case 'AMICAL':
        if (fromAdverseGroup) {
          return this.equipeNames[1];
        }
        return this.equipeNames[0];

      case 'ANNIVERSAIRE':
        if (membre && this.match.membresAnniversaire?.some(m => m.id === membre.id)) {
          return this.equipeNames[0];
        }
        return this.equipeNames[1];

      default:
        return this.equipeNames[0];
    }
  }

  // ===== FILTRAGE =====

  filteredMembres(): Membre[] {
    const searchLower = (this.membreSearch || '').toLowerCase();
    return this.membresNonPresents
      .filter(m =>
        m.nom.toLowerCase().includes(searchLower) ||
        m.prenom.toLowerCase().includes(searchLower)
      )
      .sort((a, b) => a.nom.localeCompare(b.nom));
  }

  filteredMembresAdverse(): Membre[] {
    const searchLower = (this.membreAdverseSearch || '').toLowerCase();
    return this.membresAdverseNonPresents
      .filter(m =>
        m.nom.toLowerCase().includes(searchLower) ||
        m.prenom.toLowerCase().includes(searchLower)
      )
      .sort((a, b) => a.nom.localeCompare(b.nom));
  }

  // ===== AJOUT DE MEMBRES =====

  addMembreToPresenceList(): void {
    if (!this.selectedMembreIdToAdd) return;

    const membre = this.membres.find(m => m.id === this.selectedMembreIdToAdd);
    if (!membre) return;

    const alreadyExists = this.dataSource.data.some(p => p.membre?.id === membre.id);
    if (alreadyExists) {
      this.showSnackbar('Ce membre est déjà dans la liste', 'error');
      return;
    }


    const newPresence: Presence = {
      id: 0,
      match: this.match!,
      membre: membre,
      present: true,
      aJoue: true,
      estCapitaine: false,
      buts: 0,
      passes: 0,
      penalti: 0,
      butsContreSonCamp: 0,
      estHommeDuMatch: false,
      estHommeDuMatchEq: false,
      equipeMatch: this.getDefaultTeamForNewPlayer(membre, false),
      cartonsJaunes: 0,
      cartonsRouges: 0,
      nomOccasionnel: '',
      estGardien: false,
      points: 0,
      paniers2pts: 0,
      paniers3pts: 0,
      lancersFrancs: 0,
      rebonds: 0,
      interceptions: 0,
      contres: 0,
      fautes: 0,
      jets7m: 0,
      deuxMinutes: 0,
      equipePosition: 0
    };

    this.dataSource.data = [...this.dataSource.data, newPresence];
    this.membresNonPresents = this.membresNonPresents.filter(m => m.id !== this.selectedMembreIdToAdd);
    
    this.selectedMembreIdToAdd = null;
    this.membreSearch = '';
    this.refreshView();

    this.showSnackbar(`${nomComplet(membre, true)} ajouté à ${newPresence.equipeMatch}`, 'success');
  }

  addMembreAdverseToPresenceList(): void {
    if (!this.selectedMembreAdverseIdToAdd) return;

    const membre = this.membresAdverse.find(m => m.id === this.selectedMembreAdverseIdToAdd);
    if (!membre) return;

    const alreadyExists = this.dataSource.data.some(p => p.membre?.id === membre.id);
    if (alreadyExists) {
      this.showSnackbar('Ce membre est déjà dans la liste', 'error');
      return;
    }

    const newPresence: Presence = {
      id: 0,
      match: this.match!,
      membre: membre,
      present: true,
      aJoue: true,
      estCapitaine: false,
      buts: 0,
      passes: 0,
      penalti: 0,
      butsContreSonCamp: 0,
      estHommeDuMatch: false,
      estHommeDuMatchEq: false,
      equipeMatch: this.getDefaultTeamForNewPlayer(membre, true),
      cartonsJaunes: 0,
      cartonsRouges: 0,
      nomOccasionnel: '',
      estGardien: false,
      points: 0,
      paniers2pts: 0,
      paniers3pts: 0,
      lancersFrancs: 0,
      rebonds: 0,
      interceptions: 0,
      contres: 0,
      fautes: 0,
      jets7m: 0,
      deuxMinutes: 0,
      equipePosition: 0
    };

    this.dataSource.data = [...this.dataSource.data, newPresence];
    this.membresAdverseNonPresents = this.membresAdverseNonPresents.filter(m => m.id !== this.selectedMembreAdverseIdToAdd);
    
    this.selectedMembreAdverseIdToAdd = null;
    this.membreAdverseSearch = '';
    this.refreshView();

    this.showSnackbar(`${nomComplet(membre, true)} ajouté à ${newPresence.equipeMatch}`, 'success');
  }

  addOccasionalPlayer(): void {
    if (!this.occasionalPlayerName.trim()) {
      this.showSnackbar('Veuillez entrer un nom', 'error');
      return;
    }

    let equipe = this.getDefaultTeamForNewPlayer();
    if (this.isAmicalWithPlatformGroup && this.occasionalPlayerTeam) {
      equipe = this.occasionalPlayerTeam;
    }

    const newPresence: Presence = {
      id: 0,
      match: this.match!,
      membre: null as any,
      nomOccasionnel: this.occasionalPlayerName.trim(),
      present: true,
      aJoue: false,
      estCapitaine: false,
      buts: 0,
      passes: 0,
      penalti: 0,
      butsContreSonCamp: 0,
      estHommeDuMatch: false,
      estHommeDuMatchEq: false,
      equipeMatch: equipe,
      cartonsJaunes: 0,
      cartonsRouges: 0,
      estGardien: false,
      points: 0,
      paniers2pts: 0,
      paniers3pts: 0,
      lancersFrancs: 0,
      rebonds: 0,
      interceptions: 0,
      contres: 0,
      fautes: 0,
      jets7m: 0,
      deuxMinutes: 0,
      equipePosition: 0
    };

    this.dataSource.data = [...this.dataSource.data, newPresence];
    
    const addedName = this.occasionalPlayerName;
    this.occasionalPlayerName = '';
    this.occasionalPlayerTeam = '';
    this.refreshView();

    this.showSnackbar(`${addedName} ajouté à ${newPresence.equipeMatch}`, 'success');
  }

  // onEquipeChange(): void {
  //   this.refreshView();
  // }

  onEquipeChange(presence: Presence): void {
  if (presence.equipeMatch === this.equipeNames[0]) {
    presence.equipePosition = 1;
  } else if (presence.equipeMatch === this.equipeNames[1]) {
    presence.equipePosition = 2;
  }
  
  // Forcer le rafraîchissement des getters

  this.refreshView();
}

  // ===== VALIDATION =====

  /**
   * Enregistrable dès qu'il y a de quoi enregistrer : un match joué (au moins un joueur) ou une journée sans match.
   * Le capitaine n'est plus bloquant : voir capitaineManquant (simple avertissement).
   */
  isPresenceValid(): boolean {
    if (this.matchNonJoue) return true;
    return this.dataSource.data.some(p => p.present && p.aJoue);
  }

  /** Équipes qui ont des joueurs mais pas de capitaine désigné (avertissement, jamais bloquant). */
  get capitaineManquant(): boolean {
    if (this.matchNonJoue) return false;
    const joueurs = this.dataSource.data.filter(p => p.present && p.aJoue);
    const equipes = new Set(joueurs.map(p => p.equipeMatch));
    return [...equipes].some(e => !joueurs.some(p => p.equipeMatch === e && p.estCapitaine));
  }

  // ===== FEUILLE DE MATCH (PDF) : chronologie, mi-temps, présents sans jouer =====

  ouvrirChoixFeuilleImage(): void {
    if (!this.match?.id) return;
    this.dialog.open(FeuilleImageDialogComponent, { data: { matchId: this.match.id }, maxWidth: '100vw', autoFocus: false });
  }

  /** Fiche « Homme du match » : joueurs (membres) qui ont joué, l'homme du match désigné en tête. */
  ouvrirFicheHdm(): void {
    if (!this.match?.id) return;
    const joueurs = this.dataSource.data
      .filter(p => p.present && p.aJoue && p.membre?.id)
      .map(p => ({ membreId: p.membre!.id as number, nom: this.getMembreName(p), hdm: !!p.estHommeDuMatch }))
      .sort((a, b) => Number(b.hdm) - Number(a.hdm) || a.nom.localeCompare(b.nom));
    if (!joueurs.length) { this.showSnackbar(this.translate.instant('hdm.noPlayers'), 'error'); return; }
    this.dialog.open(FicheHdmDialogComponent, { data: { matchId: this.match.id, joueurs }, maxWidth: '100vw', autoFocus: false });
  }

  get miTempsLabel(): string {
    const a = this.match?.scoreMiTemps1, b = this.match?.scoreMiTemps2;
    return a != null && b != null ? `${a} - ${b}` : '';
  }

  get motifMatchLabel(): string {
    return this.matchNonJoue ? this.translate.instant('journee.matchReasons.' + this.motifMatchNonJoue) : '';
  }

  iconeEvenement(type: string): string {
    return ({ BUT: '⚽', COUP_FRANC_MARQUE: '⚽', PENALTI_MARQUE: '⚽', PENALTI_RATE: '❌', CONTRE_SON_CAMP: '↩', CARTON_JAUNE: '🟨', CARTON_ROUGE: '🟥', MI_TEMPS: '⏸' } as Record<string, string>)[type] ?? '•';
  }

  nomEquipeEvenement(e: EvenementMatch): string { return e.equipePosition === 2 ? this.equipeNames[1] : this.equipeNames[0]; }

  libelleEvenement(e: EvenementMatch): string {
    const joueur = e.joueurNom || this.nomEquipeEvenement(e);
    const passe = e.passeurNom ? ` (${this.translate.instant('direct.assist')} ${e.passeurNom})` : '';
    return `${this.translate.instant('direct.types.' + e.type)} — ${joueur}${passe}`;
  }

  private estJoueur(p: Presence, membreId: number | null, nom: string | null): boolean {
    if (membreId != null) return p.membre?.id === membreId;
    return !p.membre?.id && !!nom && nom.trim().toLowerCase() === (p.nomOccasionnel ?? '').trim().toLowerCase();
  }

  /** Minutes des événements d'un joueur (triées), et nombre d'événements sans minute. */
  private minutesJoueur(p: Presence, types: string[], commeButeur: boolean): { minutes: number[]; sansMinute: number } {
    const evts = this.liveEvenements.filter(e => types.includes(e.type) && (commeButeur
      ? this.estJoueur(p, e.joueurMembreId, e.joueurNom)
      : this.estJoueur(p, e.passeurMembreId, e.passeurNom)));
    const minutes = evts.filter(e => e.minute != null).map(e => e.minute as number).sort((a, b) => a - b);
    return { minutes, sansMinute: evts.length - minutes.length };
  }

  /**
   * Minutes des buts d'un joueur pour la feuille : « 12' 67' », « 12' +1 » s'il reste un but sans minute,
   * « 80' csc » pour un but contre son camp. Vide s'il n'y a rien à ajouter au nom (l'appelant garde alors « (2) »).
   */
  minutesButs(p: Presence): string {
    const evts = this.liveEvenements.filter(e => ['BUT', 'COUP_FRANC_MARQUE', 'PENALTI_MARQUE', 'CONTRE_SON_CAMP'].includes(e.type)
      && this.estJoueur(p, e.joueurMembreId, e.joueurNom));
    const datés = evts.filter(e => e.minute != null).sort((a, b) => (a.minute as number) - (b.minute as number));
    const sansMinute = evts.filter(e => e.minute == null);
    const sansMinuteCsc = sansMinute.filter(e => e.type === 'CONTRE_SON_CAMP').length;
    const sansMinuteNormaux = sansMinute.length - sansMinuteCsc;

    const parts = datés.map(e => e.minute + "'" + (e.type === 'CONTRE_SON_CAMP' ? ' csc' : ''));
    for (let i = 0; i < sansMinuteCsc; i++) parts.push('csc');
    if (sansMinuteNormaux > 0 && parts.length) parts.push(`+${sansMinuteNormaux}`);
    else if (sansMinuteNormaux > 1) parts.push(`(${sansMinuteNormaux})`);
    return parts.join(' ');
  }

  /** Minutes des passes décisives d'un joueur pour la feuille. */
  minutesPasses(p: Presence): string {
    const r = this.minutesJoueur(p, ['BUT', 'COUP_FRANC_MARQUE'], false);
    return this.formaterMinutes(r.minutes, r.sansMinute);
  }

  private formaterMinutes(minutes: number[], sansMinute: number): string {
    if (!minutes.length) return '';
    return minutes.map(m => m + "'").join(' ') + (sansMinute > 0 ? ` +${sansMinute}` : '');
  }

  get presentsSansJouer(): Presence[] { return this.dataSource.data.filter(p => p.present && !p.aJoue); }

  libelleMotifJoueur(code: string | null | undefined): string {
    return code ? this.translate.instant('journee.playerReasons.' + code) : '';
  }

  get absentsExcusesListe(): { nom: string; motif: string }[] {
    return this.membresNonPresents.filter(m => this.absencesExcusees.has(m.id!))
      .map(m => ({ nom: `${m.nom ?? ''} ${m.prenom ?? ''}`.trim(), motif: this.absencesExcusees.get(m.id!) || '' }));
  }

  // ===== JOURNÉE (match non joué, absences excusées) =====

  onMatchNonJoueChange(): void {
    if (!this.matchNonJoue) return;
    // personne n'a joué : les présents sont « venus sans jouer »
    this.dataSource.data.filter(p => p.present).forEach(p => {
      p.aJoue = false;
      this.onAJoueChange(p);
      p.motifNonJoue = p.motifNonJoue || 'AUTRE';
    });
    this.refreshView();
  }

  get absentsFiltres(): Membre[] {
    const q = this.absentSearch.trim().toLowerCase();
    return this.membresNonPresents.filter(m => !q || `${m.nom ?? ''} ${m.prenom ?? ''}`.toLowerCase().includes(q));
  }

  get nbAbsentsExcuses(): number {
    return this.membresNonPresents.filter(m => this.absencesExcusees.has(m.id!)).length;
  }

  estExcuse(membreId: number): boolean { return this.absencesExcusees.has(membreId); }

  basculerExcuse(membreId: number): void {
    if (this.absencesExcusees.has(membreId)) this.absencesExcusees.delete(membreId);
    else this.absencesExcusees.set(membreId, '');
  }

  // ===== ÉVÉNEMENTS =====

  onPresenceChange(presence: Presence): void {
    if (!presence.present) {
      presence.roleArbitre = null;
      presence.aJoue = false;
      presence.estCapitaine = false;
      presence.estGardien = false;
      presence.buts = 0;
      presence.passes = 0;
      presence.penalti = 0;
      presence.butsContreSonCamp = 0;
      presence.estHommeDuMatch = false;
      presence.estHommeDuMatchEq = false;
      presence.cartonsJaunes = 0;
      presence.cartonsRouges = 0;
    }
  }

  onAJoueChange(presence: Presence): void {
    if (presence.aJoue) {
      presence.roleArbitre = null;   // quelqu'un qui joue n'arbitre pas
      presence.present = true;
      if (!presence.equipeMatch) {
        const isFromAdverseGroup = this.isAmicalWithPlatformGroup && 
          this.membresAdverse.some(m => m.id === presence.membre?.id);
        presence.equipeMatch = this.getDefaultTeamForNewPlayer(presence.membre || undefined, isFromAdverseGroup);
      }
    } else {
      presence.estCapitaine = false;
      presence.estGardien = false;
      presence.buts = 0;
      presence.passes = 0;
      presence.estHommeDuMatch = false;
      presence.estHommeDuMatchEq = false;
      presence.cartonsJaunes = 0;
      presence.cartonsRouges = 0;
    }
  }

  setCapitaine(presence: Presence): void {
    if (presence.estCapitaine) {
      const equipe = presence.equipeMatch;
      this.dataSource.data.forEach(p => {
        if (p.equipeMatch === equipe && p !== presence) {
          p.estCapitaine = false;
        }
      });
    }
  }

   setGardien(presence: Presence): void {
    if (presence.estGardien) {
      const equipe = presence.equipeMatch;
      this.dataSource.data.forEach(p => {
        if (p.equipeMatch === equipe && p !== presence) {
          p.estGardien = false;
        }
      });
    }
  }

  setMvpEquipe(presence: Presence): void {
    if (presence.estHommeDuMatchEq) {
      const equipe = presence.equipeMatch;
      this.dataSource.data.forEach(p => {
        if (p.equipeMatch === equipe && p !== presence) {
          p.estHommeDuMatchEq = false;
        }
      });
    }
  }

  setHommeDuMatch(presence: Presence): void {
    if (presence.estHommeDuMatch) {
      this.dataSource.data.forEach(p => {
        if (p !== presence) {
          p.estHommeDuMatch = false;
        }
      });
    }
  }

  // ===== CALCULS =====

 getMatchScore(position: number): number {
  return this.dataSource.data
    .filter(p => p.equipePosition === position)
    .reduce((total, p) => {
      const points = (p.buts || 0) + (p.penalti || 0) + (p.points || 0);
      return total + points;
    }, 0) + this.getCSCForEquipe(position);
}

// Les CSC marqués par l'équipe ADVERSE comptent pour nous
getCSCForEquipe(position: number): number {
  const adversePosition = position === 1 ? 2 : 1;
  return this.dataSource.data
    .filter(p => p.equipePosition === adversePosition)
    .reduce((total, p) => total + (p.butsContreSonCamp || 0), 0);
}

  getCapitaine(equipe: string): string {
    const capitaine = this.dataSource.data.find(p => 
      p.equipeMatch === equipe && p.estCapitaine
    );
    return capitaine ? this.getMembreName(capitaine) : '_______________________';
  }

   getGardien(equipe: string): string {
    const capitaine = this.dataSource.data.find(p => 
      p.equipeMatch === equipe && p.estGardien
    );
    return capitaine ? this.getMembreName(capitaine) : '_______________________';
  }

  getHommeDuMatch(): string {
    const hdm = this.dataSource.data.find(p => p.present && p.aJoue && p.estHommeDuMatch);
    return hdm ? this.getMembreName(hdm) : 'Aucun';
  }

  getMvpEquipeFor(equipe: string): string {
    const mvp = this.dataSource.data.find(p => 
      p.equipeMatch === equipe && p.estHommeDuMatchEq
    );
    return mvp ? this.getMembreName(mvp) : 'Non désigné';
  }

  getTotalCartons(equipe: string, type: 'JAUNES' | 'ROUGES'): number {
    return this.dataSource.data
      .filter(p => p.equipeMatch === equipe && p.aJoue)
      .reduce((sum, p) => {
        return sum + (type === 'JAUNES' ? (p.cartonsJaunes || 0) : (p.cartonsRouges || 0));
      }, 0);
  }

  getTotalButs(equipe: string): number {
    return this.dataSource.data
      .filter(p => p.equipeMatch === equipe && p.aJoue)
      .reduce((sum, p) => sum + (p.buts || 0), 0);
  }

  getTotalPasses(equipe: string): number {
    return this.dataSource.data
      .filter(p => p.equipeMatch === equipe && p.aJoue)
      .reduce((sum, p) => sum + (p.passes || 0), 0);
  }

  getTotalPenaltis(equipe: string): number {
    return this.dataSource.data
      .filter(p => p.equipeMatch === equipe && p.aJoue)
      .reduce((sum, p) => sum + (p.penalti || 0), 0);
  }

  getTotalCSC(equipe: string): number {
    return this.dataSource.data
      .filter(p => p.equipeMatch === equipe && p.aJoue)
      .reduce((sum, p) => sum + (p.butsContreSonCamp || 0), 0);
  }

  getTotalCartonsJaunes(): number {
    return this.dataSource.data.reduce((sum, p) => sum + (p.cartonsJaunes || 0), 0);
  }

  getTotalCartonsRouges(): number {
    return this.dataSource.data.reduce((sum, p) => sum + (p.cartonsRouges || 0), 0);
  }

  hasSanctions(): boolean {
    return this.getTotalCartonsJaunes() > 0 || this.getTotalCartonsRouges() > 0;
  }

  getCartonsJaunesPlayers(): Presence[] {
    return this.dataSource.data.filter(p => p.cartonsJaunes && p.cartonsJaunes > 0);
  }

  getCartonsRougesPlayers(): Presence[] {
    return this.dataSource.data.filter(p => p.cartonsRouges && p.cartonsRouges > 0);
  }

  getPlayersAJoue(equipeName: string): Presence[] {
    return this.dataSource.data.filter(p => 
      p.equipeMatch === equipeName && p.aJoue === true
    );
  }

  // ===== UTILITAIRES =====

  getMembreName(presence: Presence): string {
    if (presence.membre?.nom) {
      return `${nomComplet(presence.membre, true)}`;
    }
    if (presence.nomOccasionnel) {
      return presence.nomOccasionnel;
    }
    return 'Nom inconnu';
  }

  getMembreNameAbbreviated(presence: Presence): string {
    const maxLength = 22;
    let nom = '';
    let prenom = '';

    if (presence.nomOccasionnel) {
      const parts = presence.nomOccasionnel.trim().split(/\s+/);
      if (parts.length > 1) {
        nom = parts.pop()!.toUpperCase();
        prenom = parts.join(' ');
      } else {
        return parts[0]?.toUpperCase() || 'Inconnu';
      }
    } else if (presence.membre) {
      nom = (presence.membre.nom || '').toUpperCase();
      prenom = presence.membre.prenom || '';
    } else {
      return 'Inconnu';
    }

    let fullName = `${nom} ${prenom}`;
    if (fullName.length <= maxLength) return fullName.trim();

    const prenomParts = prenom.split(/[\s-]/).filter(p => p.length > 0);
    if (prenomParts.length === 0) return nom;

    let abbreviated = prenomParts[0];
    for (let i = 1; i < prenomParts.length; i++) {
      abbreviated += ' ' + prenomParts[i].charAt(0) + '.';
    }

    fullName = `${nom} ${abbreviated}`;
    if (fullName.length > maxLength) {
      fullName = `${nom} ${prenomParts[0].charAt(0)}.`;
    }

    return fullName.trim();
  }

  // ===== OFFICIELS =====

  getArbitrePrincipal(): string {
    if (this.match?.arbitrePrincipal) {
      return `${nomComplet(this.match.arbitrePrincipal, true)}`;
    }
    return this.match?.arbitrePrincipalNomOccasionnel || '';
  }

  getArbitreAssistant(): string {
    if (this.match?.arbitreAssistant) {
      return `${nomComplet(this.match.arbitreAssistant, true)}`;
    }
    return this.match?.arbitreAssistantNomOccasionnel || '';
  }

  getRapporteur(): string {
    if (this.match?.rapporteur) {
      return `${nomComplet(this.match.rapporteur, true)}`;
    }
    return this.match?.rapporteurNomOccasionnel || '';
  }

  hasOfficiels(): boolean {
    return !!(this.getArbitrePrincipal() || this.getArbitreAssistant() || this.getRapporteur());
  }

  // ===== ASSIGNATION ÉQUIPES =====

private assignDefaultTeams(): void {
  let needsRefresh = false;
  
  this.dataSource.data.forEach(presence => {
    // ÉTAPE 1 : Si le joueur possède déjà un nom d'équipe valide ou une position valide reçue du serveur, on la préserve !
    if (presence.equipeMatch && presence.equipeMatch !== '') {
      // Sécurité : on s'assure que sa position numérique concorde avec le nom de l'équipe
      if (presence.equipeMatch === this.equipeNames[1] && presence.equipePosition !== 2) {
        presence.equipePosition = 2;
        needsRefresh = true;
      } else if (presence.equipeMatch === this.equipeNames[0] && presence.equipePosition !== 1) {
        presence.equipePosition = 1;
        needsRefresh = true;
      }
      return; // On passe au joueur suivant, pas besoin d'exécuter la logique d'attribution par défaut
    }

    // ÉTAPE 2 : Si equipeMatch est vide (Cas des nouveaux joueurs ajoutés à la volée avant sauvegarde)
    if (!presence.equipeMatch || presence.equipeMatch === '') {
      needsRefresh = true;

      // Vérification si le joueur a une position numérique explicitement définie (1 ou 2)
      if (presence.equipePosition === 2) {
        presence.equipeMatch = this.equipeNames[1];
      } else if (presence.equipePosition === 1) {
        presence.equipeMatch = this.equipeNames[0];
      } 
      // Sinon, on applique la logique d'analyse des membres de la plateforme
      else {
        const isFromAdverseGroup = this.isAmicalWithPlatformGroup && 
          presence.membre?.id && 
          this.membresAdverse.some(m => m.id === presence.membre?.id);
        
        if (isFromAdverseGroup) {
          presence.equipeMatch = this.equipeNames[1];
          presence.equipePosition = 2;
        } else if (presence.membre?.equipe?.nom && this.equipeNames.includes(presence.membre.equipe.nom)) {
          presence.equipeMatch = presence.membre.equipe.nom;
          presence.equipePosition = this.equipeNames.indexOf(presence.membre.equipe.nom) + 1;
        } else {
          // Si c'est un joueur occasionnel sans aucune info, on le met par défaut côté hôte
          presence.equipeMatch = this.equipeNames[0];
          presence.equipePosition = 1;
        }
      }
    }
  });
  
  if (needsRefresh) {
    this._refreshCounter++;
    this.cdr.detectChanges();
  }
}

  // ===== SAUVEGARDE =====

  savePresences(): void {
    if (this.isSaving) return;   // enregistrement déjà en cours : pas de doublon si on touche deux fois
    if (!this.isPresenceValid()) {
      this.showSnackbar('Veuillez compléter les informations requises', 'error');
      return;
    }

    this.isLoading = true;
    this.isSaving = true;
    const matchId = this.match!.id;
    const presencesToSave = this.dataSource.data.filter(p => p.present);

    if (this.matchNonJoue) presencesToSave.forEach(p => { p.aJoue = false; });

    const journee = {
      matchNonJoue: this.matchNonJoue,
      motifNonJoue: this.matchNonJoue ? this.motifMatchNonJoue : null,
      absencesExcusees: this.membresNonPresents
        .filter(m => this.absencesExcusees.has(m.id!))
        .map(m => ({ membreId: m.id!, motif: this.absencesExcusees.get(m.id!) || null }))
    };

    this.presenceService.savePresences(matchId, presencesToSave).pipe(
      switchMap(() => this.presenceService.saveJournee(matchId, journee))
    ).subscribe({
      next: () => {
        this.isLoading = false;
        this.isSaving = false;
        if (this.match) { this.match.matchNonJoue = this.matchNonJoue; this.match.motifNonJoue = journee.motifNonJoue; }
        this.showSnackbar(this.matchNonJoue ? 'Journée enregistrée (match non joué)' : 'Présences enregistrées !', 'success');
        // Le serveur recalcule le score depuis les buteurs : on relit le match pour que l'en-tête affiche tout de suite le bon
        // score (il restait à 0 – 0 jusqu'au rechargement de la page).
        // L'en-tête calcule le score depuis les lignes de la feuille : on les relit aussi (statistiques recalculées par le serveur).
        forkJoin({
          match: this.matchService.getMatch(matchId).pipe(catchError(() => of(null))),
          presences: this.presenceService.getPresencesByMatchId(matchId).pipe(catchError(() => of(null)))
        }).subscribe(({ match: m, presences }) => {
          if (m && this.match) {
            this.match.scoreEquipe1 = m.scoreEquipe1;
            this.match.scoreEquipe2 = m.scoreEquipe2;
            this.match.scoreAdversaire = m.scoreAdversaire;
            this.match.matchNonJoue = m.matchNonJoue;
          }
          if (presences) {
            this.dataSource.data = this.avecOfficiels(presences)
              .map(p => ({ ...p, present: true, roleArbitre: p.roleArbitre ?? this.roleArbitreDe(p) }));
          }
          this.refreshView();
        });
      },
      error: (err) => {
        console.error('Erreur sauvegarde:', err);
        this.isLoading = false;
        this.isSaving = false;
        // le serveur explique parfois pourquoi (ex. amical verrouillé) : on le montre au lieu d'un message générique
        this.showSnackbar(err?.error?.message || 'Erreur lors de l\'enregistrement', 'error');
      }
    });
  }

  // ===== IMPRESSION =====

  printMatchSheet(): void {
    this.printContent('print-section');
  }

  printPresenceSheet(): void {
    this.printContent('print-presence-section');
  }

  private printContent(contentId: string): void {
    const printContent = document.getElementById(contentId);
    if (!printContent) {
      this.showSnackbar('Section d\'impression non trouvée', 'error');
      return;
    }

    const printWindow = window.open('', '_blank', 'height=800,width=1000');
    if (printWindow) {
      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Feuille de Match</title>
          <meta charset="UTF-8">
        </head>
        <body>${printContent.innerHTML}</body>
        </html>
      `);
      printWindow.document.close();
      printWindow.onload = () => {
        setTimeout(() => {
          printWindow.print();
          printWindow.close();
        }, 250);
      };
    }
  }

/** Couleur CSS de l'équipe (0 ou 1) pour la feuille imprimée. */
couleurEquipeCss(i: number): string {
  const c = i === 0 ? this.team1Color : this.team2Color;
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

/** Texte blanc ou sombre selon la clarté de la couleur de l'équipe. */
texteSurEquipe(i: number): string {
  const c = i === 0 ? this.team1Color : this.team2Color;
  return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255 > 0.62 ? '#111827' : '#ffffff';
}

/** Charge une image de l'application en data URL (pour jsPDF) ; null si indisponible. */
private async chargerImageDataUrl(chemin: string): Promise<string | null> {
  try {
    const reponse = await fetch(chemin);
    if (!reponse.ok) return null;
    const blob = await reponse.blob();
    if (!blob.type.startsWith('image/')) return null;
    return await new Promise<string>((resolve, reject) => {
      const lecteur = new FileReader();
      lecteur.onload = () => resolve(lecteur.result as string);
      lecteur.onerror = reject;
      lecteur.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}


async downloadMatchSheetAsPdf(): Promise<void> {
  const element = document.getElementById('print-section');
  if (!element) return;

  this.isLoading = true; 
  
  try {
    // 1. Préparation de l'élément (identique à ton code)
    element.style.display = 'block';
    element.style.position = 'absolute';
    element.style.left = '-9999px';
    element.style.width = '210mm';

    await new Promise(resolve => setTimeout(resolve, 500));

    // 2. Capture de l'élément
    const canvas = await html2canvas(element, {
      scale: 2, 
      useCORS: true,
      logging: false,
      allowTaint: true,
      backgroundColor: '#ffffff'
    });

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true
    });

    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();
    const marge = 10;
    const imgWidth = pdfWidth - 2 * marge;
    const pxParMm = canvas.width / imgWidth;
    const hauteurPage = pdfHeight - 2 * marge;
    const hauteurPagePx = Math.floor(hauteurPage * pxParMm);

    // Une feuille longue est découpée sur plusieurs pages au lieu d'être écrasée sur une seule.
    for (let offset = 0, page = 0; offset < canvas.height; offset += hauteurPagePx, page++) {
      const morceau = document.createElement('canvas');
      morceau.width = canvas.width;
      morceau.height = Math.min(hauteurPagePx, canvas.height - offset);
      morceau.getContext('2d')!.drawImage(canvas, 0, offset, morceau.width, morceau.height, 0, 0, morceau.width, morceau.height);
      if (page > 0) pdf.addPage();
      pdf.addImage(morceau.toDataURL('image/jpeg', 0.88), 'JPEG', marge, marge, imgWidth, morceau.height / pxParMm);
      morceau.width = 0;
      morceau.height = 0;
    }
    
    const fileName = `Match_${Date.now()}.pdf`;

    // 3. DISTINCTION MOBILE VS WEB
    if (Capacitor.isNativePlatform()) {
      // --- LOGIQUE MOBILE (Android/APK) ---
      
      // On récupère le PDF en base64 (on enlève le préfixe data:application/pdf;base64,)
      const pdfBase64 = pdf.output('datauristring').split(',')[1];

      try {
        // Enregistrement dans le dossier Documents
        const savedFile = await Filesystem.writeFile({
          path: fileName,
          data: pdfBase64,
          directory: Directory.Documents,
          recursive: true
        });

        // Ouverture immédiate pour que l'utilisateur voie son fichier
        await FileOpener.open({
          filePath: savedFile.uri,
          contentType: 'application/pdf'
        });

        this.showSnackbar('PDF enregistré dans vos documents', 'success');
      } catch (err) {
        console.error('Erreur stockage Android:', err);
        this.showSnackbar('Erreur lors de l\'enregistrement sur le téléphone', 'error');
      }

    } else {
      // --- LOGIQUE WEB CLASSIQUE ---
      pdf.save(fileName);
      this.showSnackbar('Téléchargement lancé', 'success');
    }

    // 4. NETTOYAGE (Crucial)
    element.style.display = 'none';
    canvas.width = 0;
    canvas.height = 0;

  } catch (error) {
    console.error('Erreur PDF:', error);
    this.showSnackbar('Erreur lors de la génération du PDF', 'error');
  } finally {
    this.isLoading = false;
  }
}

// ===== HELPER: Générer tableau d'équipe =====
// private generateTeamTablePdf(
//   doc: jsPDF, 
//   equipeName: string, 
//   x: number, 
//   y: number, 
//   width: number, 
//   color: number[],
//   isTeam1: boolean
// ): void {
//   const players = this.getPlayersAJoue(equipeName);

//   // Header coloré
//   doc.setFillColor(color[0], color[1], color[2]);
//   doc.roundedRect(x, y, width, 9, 2, 2, 'F');
  
//   doc.setTextColor(255, 255, 255);
//   doc.setFontSize(9);
//   doc.setFont('helvetica', 'bold');
//   doc.text(this.truncateText(equipeName, 15), x + 5, y + 6);
//   doc.setFontSize(8);
//   doc.text(`${players.length}`, x + width - 10, y + 6);

//   // Capitaine
//   y += 10;
//   doc.setFillColor(250, 250, 250);
//   doc.rect(x, y, width, 6, 'F');
//   doc.setTextColor(100, 100, 100);
//   doc.setFontSize(7);
//   doc.setFont('helvetica', 'normal');
//   doc.text('Cap: ' + this.truncateText(this.getCapitaine(equipeName), 22), x + 2, y + 4);

//   // En-têtes colonnes
//   y += 7;
//   doc.setFillColor(245, 245, 245);
//   doc.rect(x, y, width, 5, 'F');
//   doc.setFontSize(6);
//   doc.setFont('helvetica', 'bold');
//   doc.setTextColor(80, 80, 80);
  
//   const cols = [
//     { label: '#', width: 6 },
//     { label: 'Joueur', width: width - 48 },
//     { label: 'B', width: 7 },
//     { label: 'P', width: 7 },
//     { label: 'PD', width: 7 },
//     { label: 'CSC', width: 7 },
//     { label: 'CJ', width: 7 },
//     { label: 'CR', width: 7 }
//   ];
  
//   let colX = x;
//   cols.forEach(col => {
//     doc.text(col.label, colX + col.width / 2, y + 3.5, { align: 'center' });
//     colX += col.width;
//   });

//   // Lignes des joueurs
//   y += 5;
//   doc.setFont('helvetica', 'normal');
//   doc.setFontSize(7);

//   players.forEach((p, index) => {
//     const rowY = y + (index * 6);
    
//     // Fond alterné ou spécial
//     if (p.estCapitaine) {
//       doc.setFillColor(isTeam1 ? 227 : 255, isTeam1 ? 242 : 235, isTeam1 ? 253 : 238);
//     } else if (p.estHommeDuMatch) {
//       doc.setFillColor(255, 248, 225);
//     } else if (index % 2 === 0) {
//       doc.setFillColor(252, 252, 252);
//     } else {
//       doc.setFillColor(255, 255, 255);
//     }
//     doc.rect(x, rowY, width, 6, 'F');

//     colX = x;
    
//     // #
//     doc.setTextColor(150, 150, 150);
//     doc.text(`${index + 1}`, colX + 3, rowY + 4, { align: 'center' });
//     colX += cols[0].width;
    
//     // Nom
//     doc.setTextColor(51, 51, 51);
//     let name = this.truncateText(this.getMembreNameAbbreviated(p), 16);
//     if (p.estCapitaine) name += ' (C)';
//     if (p.estHommeDuMatchEq) name += ' ★';
//     if (p.estHommeDuMatch) name += ' ♛';
//     doc.text(name, colX + 1, rowY + 4);
//     colX += cols[1].width;

//     // Stats
//     const stats = [
//       { value: p.buts || 0, color: color },
//       { value: p.penalti || 0, color: color },
//       { value: p.passes || 0, color: [67, 160, 71] },
//       { value: p.butsContreSonCamp || 0, color: [198, 40, 40] },
//       { value: p.cartonsJaunes || 0, color: [249, 168, 37] },
//       { value: p.cartonsRouges || 0, color: [198, 40, 40] }
//     ];

//     stats.forEach((stat, i) => {
//       if (stat.value > 0) {
//         doc.setTextColor(stat.color[0], stat.color[1], stat.color[2]);
//         doc.setFont('helvetica', 'bold');
//       } else {
//         doc.setTextColor(200, 200, 200);
//         doc.setFont('helvetica', 'normal');
//       }
//       doc.text(stat.value > 0 ? `${stat.value}` : '-', colX + cols[i + 2].width / 2, rowY + 4, { align: 'center' });
//       colX += cols[i + 2].width;
//     });
//   });

//   // Total
//   const totalY = y + (players.length * 6);
//   doc.setFillColor(isTeam1 ? 227 : 255, isTeam1 ? 242 : 235, isTeam1 ? 253 : 238);
//   doc.rect(x, totalY, width, 6, 'F');
  
//   // Ligne de séparation colorée
//   doc.setDrawColor(color[0], color[1], color[2]);
//   doc.setLineWidth(0.5);
//   doc.line(x, totalY, x + width, totalY);
  
//   doc.setFont('helvetica', 'bold');
//   doc.setTextColor(color[0], color[1], color[2]);
//   doc.text('TOTAL', x + cols[0].width + 10, totalY + 4);

//   colX = x + cols[0].width + cols[1].width;
//   const totals = [
//     this.getTotalButs(equipeName),
//     this.getTotalPenaltis(equipeName),
//     this.getTotalPasses(equipeName),
//     this.getTotalCSC(equipeName),
//     this.getTotalCartons(equipeName, 'JAUNES'),
//     this.getTotalCartons(equipeName, 'ROUGES')
//   ];
//   const totalColors = [color, color, [67, 160, 71], [198, 40, 40], [249, 168, 37], [198, 40, 40]];
  
//   totals.forEach((t, i) => {
//     doc.setTextColor(totalColors[i][0], totalColors[i][1], totalColors[i][2]);
//     doc.text(`${t}`, colX + cols[i + 2].width / 2, totalY + 4, { align: 'center' });
//     colX += cols[i + 2].width;
//   });
// }


private generateTeamTablePdf(
  doc: jsPDF, 
  equipeName: string, 
  x: number, 
  y: number, 
  width: number, 
  color: number[],  // ✅ Couleur dynamique passée en paramètre
  isTeam1: boolean
): void {
  const players = this.getPlayersAJoue(equipeName);
  
  // Couleur light pour les fonds
  const colorLight = this.lightenColor(color, 0.85);

  // Header coloré avec la couleur de l'équipe
  doc.setFillColor(color[0], color[1], color[2]);
  doc.roundedRect(x, y, width, 9, 2, 2, 'F');
  
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text(this.truncateText(equipeName, 15), x + 5, y + 6);
  doc.setFontSize(8);
  doc.text(`${players.length}`, x + width - 10, y + 6);

  // Capitaine
  y += 10;
  doc.setFillColor(colorLight[0], colorLight[1], colorLight[2]);
  doc.rect(x, y, width, 6, 'F');
  doc.setTextColor(color[0], color[1], color[2]);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.text('Cap: ' + this.truncateText(this.getCapitaine(equipeName), 22), x + 2, y + 4);

  // En-têtes colonnes
  y += 7;
  doc.setFillColor(245, 245, 245);
  doc.rect(x, y, width, 5, 'F');
  doc.setFontSize(6);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(80, 80, 80);
  
  const cols = [
    { label: '#', width: 6 },
    { label: t('dashboard.player'), width: width - 48 },
    { label: 'B', width: 7 },
    { label: 'P', width: 7 },
    { label: 'PD', width: 7 },
    { label: t('PRESENCE.STATS_FIELD.OWN_GOAL'), width: 7 },
    { label: t('PRESENCE.BADGE.YC'), width: 7 },
    { label: t('PRESENCE.BADGE.RC'), width: 7 }
  ];
  
  let colX = x;
  cols.forEach(col => {
    doc.text(col.label, colX + col.width / 2, y + 3.5, { align: 'center' });
    colX += col.width;
  });

  // Lignes des joueurs
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);

  players.forEach((p, index) => {
    const rowY = y + (index * 6);
    
    // Fond alterné avec couleur de l'équipe
    if (p.estCapitaine) {
      doc.setFillColor(colorLight[0], colorLight[1], colorLight[2]);
    } else if (p.estHommeDuMatch) {
      doc.setFillColor(255, 248, 225); // Doré pour HDM
    } else if (index % 2 === 0) {
      doc.setFillColor(252, 252, 252);
    } else {
      doc.setFillColor(255, 255, 255);
    }
    doc.rect(x, rowY, width, 6, 'F');

    colX = x;
    
    // #
    doc.setTextColor(150, 150, 150);
    doc.text(`${index + 1}`, colX + 3, rowY + 4, { align: 'center' });
    colX += cols[0].width;
    
    // Nom
    doc.setTextColor(51, 51, 51);
    let name = this.truncateText(this.getMembreNameAbbreviated(p), 16);
    if (p.estCapitaine) name += ' (C)';
    if (p.estHommeDuMatchEq) name += ' ★';
    if (p.estHommeDuMatch) name += ' ♛';
    doc.text(name, colX + 1, rowY + 4);
    colX += cols[1].width;

    // Stats avec couleur de l'équipe pour les buts
    const stats = [
      { value: p.buts || 0, color: color },           // ✅ Couleur équipe
      { value: p.penalti || 0, color: color },        // ✅ Couleur équipe
      { value: p.passes || 0, color: [67, 160, 71] }, // Vert
      { value: p.butsContreSonCamp || 0, color: [198, 40, 40] },
      { value: p.cartonsJaunes || 0, color: [249, 168, 37] },
      { value: p.cartonsRouges || 0, color: [198, 40, 40] }
    ];

    stats.forEach((stat, i) => {
      if (stat.value > 0) {
        doc.setTextColor(stat.color[0], stat.color[1], stat.color[2]);
        doc.setFont('helvetica', 'bold');
      } else {
        doc.setTextColor(200, 200, 200);
        doc.setFont('helvetica', 'normal');
      }
      doc.text(stat.value > 0 ? `${stat.value}` : '-', colX + cols[i + 2].width / 2, rowY + 4, { align: 'center' });
      colX += cols[i + 2].width;
    });
  });

  // Total avec couleur de l'équipe
  const totalY = y + (players.length * 6);
  doc.setFillColor(colorLight[0], colorLight[1], colorLight[2]);
  doc.rect(x, totalY, width, 6, 'F');
  
  // Ligne de séparation colorée
  doc.setDrawColor(color[0], color[1], color[2]);
  doc.setLineWidth(0.5);
  doc.line(x, totalY, x + width, totalY);
  
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(color[0], color[1], color[2]);
  doc.text('TOTAL', x + cols[0].width + 10, totalY + 4);

  colX = x + cols[0].width + cols[1].width;
  const totals = [
    this.getTotalButs(equipeName),
    this.getTotalPenaltis(equipeName),
    this.getTotalPasses(equipeName),
    this.getTotalCSC(equipeName),
    this.getTotalCartons(equipeName, 'JAUNES'),
    this.getTotalCartons(equipeName, 'ROUGES')
  ];
  const totalColors = [color, color, [67, 160, 71], [198, 40, 40], [249, 168, 37], [198, 40, 40]];
  
  totals.forEach((t, i) => {
    doc.setTextColor(totalColors[i][0], totalColors[i][1], totalColors[i][2]);
    doc.text(`${t}`, colX + cols[i + 2].width / 2, totalY + 4, { align: 'center' });
    colX += cols[i + 2].width;
  });
}

// ===== FICHE DE PRÉSENCE =====
// async downloadPresenceSheetAsPdf(): Promise<void> {
//   if (this.isGeneratingPdf) return;
  
//   this.isGeneratingPdf = true;
//   this.showSnackbar('Génération du PDF...', 'success');

//   setTimeout(() => {
//     try {
//       const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
//       const pageWidth = doc.internal.pageSize.getWidth();
//       const pageHeight = doc.internal.pageSize.getHeight();
//       const margin = 10;
//       let y = margin;

//       // ===== HEADER VERT =====
//       doc.setFillColor(67, 160, 71);
//       doc.rect(0, 0, pageWidth, 28, 'F');
      
//       doc.setTextColor(255, 255, 255);
//       doc.setFontSize(16);
//       doc.setFont('helvetica', 'bold');
//       doc.text('FICHE DE PRÉSENCE', pageWidth / 2, 12, { align: 'center' });
      
//       doc.setFontSize(10);
//       doc.setFont('helvetica', 'normal');
//       doc.text(this.groupeActif?.nom || '', pageWidth / 2, 19, { align: 'center' });
      
//       const matchDate = this.match?.dateMatch 
//         ? new Date(this.match.dateMatch).toLocaleDateString('fr-FR', { 
//             weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' 
//           })
//         : '';
//       doc.setFontSize(8);
//       doc.text(`${this.match?.typeMatch || ''} - ${matchDate}`, pageWidth / 2, 25, { align: 'center' });

//       y = 35;

//       // ===== OFFICIELS =====
//       doc.setFontSize(8);
//       doc.setTextColor(100, 100, 100);
//       const arbitre = this.getArbitrePrincipal() || '____________';
//       const assistant = this.getArbitreAssistant() || '____________';
//       const rapporteur = this.getRapporteur() || '____________';
//       doc.text(`Arbitre: ${arbitre}   |   Assistant: ${assistant}   |   Rapporteur: ${rapporteur}`, pageWidth / 2, y, { align: 'center' });

//       y += 8;

//       // ===== TABLEAU DE PRÉSENCE avec autoTable =====
//       const tableData: any[][] = [];
      
//       this.dataSource.data.forEach((p, i) => {
//         tableData.push([
//           (i + 1).toString(),
//           this.getMembreName(p),
//           p.equipeMatch || '',
//           '' // Signature vide
//         ]);
//       });

//       // Ajouter des lignes vides
//       for (let i = 0; i < 5; i++) {
//         tableData.push(['', '', '', '']);
//       }

//       (doc as any).autoTable({
//         startY: y,
//         head: [['N°', 'Nom et Prénom', 'Équipe', 'Statut', 'Signature']],
//         body: tableData,
//         theme: 'grid',
//         headStyles: {
//           fillColor: [67, 160, 71],
//           textColor: 255,
//           fontStyle: 'bold',
//           fontSize: 9,
//           halign: 'center',
//           cellPadding: 3
//         },
//         columnStyles: {
//           0: { cellWidth: 12, halign: 'center', fontSize: 9 },
//           1: { cellWidth: 75, fontSize: 9 },
//           2: { cellWidth: 40, halign: 'center', fontSize: 8 },
//           3: { cellWidth: 50 }
//         },
//         bodyStyles: {
//           fontSize: 9,
//           cellPadding: 2,
//           minCellHeight: 8
//         },
//         alternateRowStyles: {
//           fillColor: [245, 245, 245]
//         },
//         didParseCell: (data: any) => {
//           // Colorer les badges équipe
//           if (data.column.index === 2 && data.cell.section === 'body' && data.cell.raw) {
//             if (data.cell.raw === this.equipeNames[0]) {
//               data.cell.styles.textColor = [25, 118, 210];
//               data.cell.styles.fontStyle = 'bold';
//             } else if (data.cell.raw === this.equipeNames[1]) {
//               data.cell.styles.textColor = [211, 47, 47];
//               data.cell.styles.fontStyle = 'bold';
//             }
//           }
//         },
//         margin: { left: margin, right: margin }
//       });

//       // ===== FOOTER =====
//       const finalY = (doc as any).lastAutoTable.finalY + 10;
      
//       doc.setFontSize(9);
//       doc.setTextColor(51, 51, 51);
//       doc.text(`Total: `, margin, finalY);
//       doc.setTextColor(67, 160, 71);
//       doc.setFont('helvetica', 'bold');
//       doc.text(`${this.dataSource.data.length}`, margin + 12, finalY);
//       doc.setFont('helvetica', 'normal');
//       doc.setTextColor(51, 51, 51);
//       doc.text(' inscrits', margin + 18, finalY);
      
//       // Compteurs par équipe
//       doc.setTextColor(25, 118, 210);
//       doc.text(`${this.equipeNames[0]}: ${this.equipe1Count}`, pageWidth / 2 - 25, finalY);
      
//       doc.setTextColor(211, 47, 47);
//       doc.text(`${this.equipeNames[1]}: ${this.equipe2Count}`, pageWidth / 2 + 25, finalY);
      
//       doc.setTextColor(67, 160, 71);
//       doc.text(new Date().toLocaleDateString('fr-FR'), pageWidth - margin, finalY, { align: 'right' });

//       // ===== TÉLÉCHARGEMENT =====
//       const dateFile = this.match?.dateMatch 
//         ? new Date(this.match.dateMatch).toISOString().split('T')[0] 
//         : 'match';
//       doc.save(`fiche-presence-${this.groupeActif?.nom}-${dateFile}.pdf`);
      
//       this.isGeneratingPdf = false;
//       this.showSnackbar('PDF téléchargé avec succès !', 'success');

//     } catch (error) {
//       console.error('Erreur génération PDF:', error);
//       this.isGeneratingPdf = false;
//       this.showSnackbar('Erreur lors de la génération du PDF', 'error');
//     }
//   }, 50);
// }

async downloadPresenceSheetAsPdf(): Promise<void> {
  if (this.isGeneratingPdf) return;

  this.isGeneratingPdf = true;
  this.showSnackbar('Génération du PDF...', 'success');

  // Petit délai pour laisser l'UI respirer
  setTimeout(async () => {
    try {
      const logoBlanc = await this.chargerImageDataUrl('assets/images/my2-logo-blanc.png');
      const logoBleu = await this.chargerImageDataUrl('assets/images/my2-logo-bleu.png');

      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 12;
      const NAVY: [number, number, number] = [11, 42, 122];
      const OR: [number, number, number] = [250, 204, 21];

      // ===== BANDEAU D'EN-TÊTE =====
      doc.setFillColor(NAVY[0], NAVY[1], NAVY[2]);
      doc.rect(0, 0, pageWidth, 34, 'F');
      doc.setFillColor(OR[0], OR[1], OR[2]);
      doc.rect(0, 34, pageWidth, 1.2, 'F');
      doc.setFillColor(this.team1Color[0], this.team1Color[1], this.team1Color[2]);
      doc.rect(0, 35.2, pageWidth / 2, 2.2, 'F');
      doc.setFillColor(this.team2Color[0], this.team2Color[1], this.team2Color[2]);
      doc.rect(pageWidth / 2, 35.2, pageWidth / 2, 2.2, 'F');

      if (logoBlanc) {
        doc.addImage(logoBlanc, 'PNG', margin, 7, 18 * (580 / 225), 18);
      } else {
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(20);
        doc.text('My2-0', margin, 20);
      }

      const droite = pageWidth - margin;
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(17);
      doc.text('FICHE DE PRÉSENCE', droite, 14, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      doc.text(this.groupeActif?.nom || '', droite, 20.5, { align: 'right' });
      const matchDate = this.match?.dateMatch
        ? new Date(this.match.dateMatch).toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
        : '';
      doc.setFontSize(9);
      doc.setTextColor(220, 230, 255);
      doc.text(`${this.match?.typeMatch || ''}${this.match?.typeMatch && matchDate ? '  •  ' : ''}${matchDate}`, droite, 26.5, { align: 'right' });

      let y = 44;

      // ===== MATCH NON JOUÉ =====
      if (this.matchNonJoue) {
        doc.setFillColor(255, 247, 224);
        doc.setDrawColor(245, 158, 11);
        doc.setLineWidth(0.5);
        doc.roundedRect(margin, y - 3, pageWidth - 2 * margin, 10, 2, 2, 'FD');
        doc.setTextColor(146, 64, 14);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.text(`MATCH NON JOUÉ — ${this.motifMatchLabel}`, pageWidth / 2, y + 3, { align: 'center' });
        y += 13;
      }

      // ===== OFFICIELS =====
      const officiels: [string, string][] = [
        ['Arbitre', this.getArbitrePrincipal() || ''],
        ['Assistant', this.getArbitreAssistant() || ''],
        ['Rapporteur', this.getRapporteur() || '']
      ];
      const largeurCase = (pageWidth - 2 * margin - 8) / 3;
      officiels.forEach(([libelle, valeur], i) => {
        const x = margin + i * (largeurCase + 4);
        doc.setFillColor(244, 247, 255);
        doc.setDrawColor(219, 228, 255);
        doc.setLineWidth(0.3);
        doc.roundedRect(x, y - 3, largeurCase, 11, 2, 2, 'FD');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(110, 120, 150);
        doc.text(libelle.toUpperCase(), x + 3, y + 0.8);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(30, 40, 70);
        doc.text(valeur || '. . . . . . . . . . . .', x + 3, y + 5.6);
      });
      y += 14;

      // ===== TABLEAU =====
      const tableData: any[][] = [];
      this.dataSource.data.forEach((p, i) => {
        tableData.push([
          (i + 1).toString(),
          this.getMembreName(p),
          p.equipeMatch || '',
          p.aJoue ? 'A joué' : ('Présent' + (p.motifNonJoue ? ` (${this.libelleMotifJoueur(p.motifNonJoue)})` : '')),
          ''
        ]);
      });
      // lignes vides pour les joueurs de dernière minute
      for (let i = 0; i < 5; i++) { tableData.push(['', '', '', '', '']); }

      (doc as any).autoTable({
        startY: y,
        margin: { left: margin, right: margin, bottom: 22 },
        head: [['N°', 'Nom et prénom', 'Équipe', 'Statut', 'Signature']],
        body: tableData,
        theme: 'grid',
        styles: { fontSize: 9.5, cellPadding: { top: 2.4, bottom: 2.4, left: 2.5, right: 2.5 }, lineColor: [210, 218, 238], lineWidth: 0.2, textColor: [30, 40, 70], minCellHeight: 9, valign: 'middle' },
        headStyles: { fillColor: NAVY, textColor: 255, fontStyle: 'bold', fontSize: 9.5, halign: 'center' },
        alternateRowStyles: { fillColor: [247, 249, 255] },
        columnStyles: {
          0: { cellWidth: 10, halign: 'center', textColor: [120, 130, 160] },
          1: { cellWidth: 58 },
          2: { cellWidth: 32, halign: 'center' },
          3: { cellWidth: 36, halign: 'center', fontSize: 8 },
          4: { cellWidth: 'auto' }
        },
        didParseCell: (data: any) => {
          if (data.column.index === 2 && data.cell.section === 'body' && data.cell.raw) {
            if (data.cell.raw === this.equipeNames[0]) {
              data.cell.styles.textColor = this.team1Color;
              data.cell.styles.fontStyle = 'bold';
            } else if (data.cell.raw === this.equipeNames[1]) {
              data.cell.styles.textColor = this.team2Color;
              data.cell.styles.fontStyle = 'bold';
            }
          }
        }
      });

      // ===== RÉSUMÉ + EXCUSÉS + SIGNATURES =====
      let finalY = (doc as any).lastAutoTable.finalY + 8;
      const joueurs = this.dataSource.data.filter(p => p.aJoue).length;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
      doc.text(`Présents : ${this.dataSource.data.length}   •   Ont joué : ${joueurs}`, margin, finalY);
      const excuses = this.absentsExcusesListe;
      if (excuses.length) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(90, 90, 90);
        const texte = `Absents excusés (${excuses.length}) : ` + excuses.map(e => e.nom + (e.motif ? ` (${e.motif})` : '')).join(', ');
        const lignes = doc.splitTextToSize(texte, pageWidth - 2 * margin);
        doc.text(lignes, margin, finalY + 6);
        finalY += 6 + lignes.length * 4;
      }

      finalY += 10;
      if (finalY + 28 > pageHeight - 22) { doc.addPage(); finalY = 20; }
      const largeurSign = (pageWidth - 2 * margin - 8) / 2;
      ['Signature de l\'arbitre', 'Signature du responsable'].forEach((libelle, i) => {
        const x = margin + i * (largeurSign + 8);
        doc.setDrawColor(150, 160, 190);
        doc.setLineWidth(0.3);
        doc.roundedRect(x, finalY, largeurSign, 24, 2, 2, 'S');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(110, 120, 150);
        doc.text(libelle, x + 3, finalY + 5);
      });

      // ===== PIED DE PAGE (chaque page) =====
      const pages = doc.getNumberOfPages();
      for (let p = 1; p <= pages; p++) {
        doc.setPage(p);
        doc.setDrawColor(OR[0], OR[1], OR[2]);
        doc.setLineWidth(0.8);
        doc.line(margin, pageHeight - 16, pageWidth - margin, pageHeight - 16);
        if (logoBleu) doc.addImage(logoBleu, 'PNG', margin, pageHeight - 14.5, 9 * (580 / 225), 9);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(110, 120, 150);
        doc.text(`Page ${p} / ${pages}`, pageWidth / 2, pageHeight - 8.5, { align: 'center' });
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
        doc.text('my2-0.cloud', pageWidth - margin, pageHeight - 8.5, { align: 'right' });
      }

      const dateFile = this.match?.dateMatch ? new Date(this.match.dateMatch).toISOString().split('T')[0] : 'match';
      const fileName = `fiche-presence-${this.groupeActif?.nom}-${dateFile}.pdf`;

      // ===== GESTION MOBILE VS WEB =====
      if (Capacitor.isNativePlatform()) {
        try {
          // Extraire le Base64 du PDF
          const pdfBase64 = doc.output('datauristring').split(',')[1];

          // Enregistrer le fichier
          const savedFile = await Filesystem.writeFile({
            path: fileName,
            data: pdfBase64,
            directory: Directory.Documents,
            recursive: true
          });

          // Ouvrir le PDF
          await FileOpener.open({
            filePath: savedFile.uri,
            contentType: 'application/pdf'
          });

          this.showSnackbar('PDF enregistré et ouvert', 'success');
        } catch (err) {
          console.error('Erreur stockage mobile:', err);
          this.showSnackbar('Erreur lors de l\'enregistrement sur mobile', 'error');
        }
      } else {
        // Logique Web classique
        doc.save(fileName);
        this.showSnackbar('PDF téléchargé !', 'success');
      }

      this.isGeneratingPdf = false;

    } catch (error) {
      console.error('Erreur PDF:', error);
      this.isGeneratingPdf = false;
      this.showSnackbar('Erreur lors de la génération', 'error');
    }
  }, 100);
}

// ===== HELPER: Tronquer texte =====
private truncateText(text: string, maxLength: number): string {
  if (!text) return '';
  return text.length > maxLength ? text.substring(0, maxLength - 2) + '..' : text;
}

private showSnackbar(message: string, type: 'success' | 'error'): void {
  this.snackBar.open(message, '✕', {
    duration: 3000,
    horizontalPosition: 'end',
    verticalPosition: 'top',
    panelClass: type === 'success' ? 'snackbar-success' : 'snackbar-error'
  });
}

get cscPlayers(): Presence[] {
  return this.dataSource.data.filter(p => p.butsContreSonCamp && p.butsContreSonCamp > 0);
}

getTotalCSCForAll(): number {
  return this.dataSource.data.reduce((sum, p) => sum + (p.butsContreSonCamp || 0), 0);
}

// ============================================================
// 1. TÉLÉCHARGER AVEC CHOIX DU FORMAT
// ============================================================

// async downloadMatchSheetAsImage(format: 'full' | 'story' = 'full'): Promise<void> {
//   if (this.isGeneratingImage) return;
  
//   this.isGeneratingImage = true;
//   this.showSnackbar('Génération de l\'image...', 'success');

//   try {
//     // Sélectionner le bon template selon le format
//     const elementId = format === 'story' ? 'print-match-story' : 'print-match-image';
//     const element = document.getElementById(elementId);
    
//     if (!element) {
//       // Fallback sur l'ancien template
//       const fallback = document.getElementById('print-match-section');
//       if (!fallback) throw new Error('Élément non trouvé');
//       await this.captureAndDownload(fallback, format);
//       return;
//     }

//     await this.captureAndDownload(element, format);

//   } catch (error) {
//     console.error('Erreur génération image:', error);
//     this.isGeneratingImage = false;
//     this.showSnackbar('Erreur lors de la génération', 'error');
//   }
// }

private async captureAndDownload(element: HTMLElement, format: string): Promise<void> {
  // Rendre visible temporairement
  const originalDisplay = element.style.display;
  element.style.display = 'block';
  element.style.position = 'absolute';
  element.style.left = '-9999px';
  element.style.top = '0';

  // Attendre le rendu
  await new Promise(resolve => setTimeout(resolve, 150));

  try {
    // Capturer avec html2canvas
    const canvas = await html2canvas(element, {
      scale: 3, // Haute résolution pour les réseaux sociaux
      useCORS: true,
      allowTaint: true,
      backgroundColor: null, // Transparent pour garder le gradient
      logging: false,
      width: element.scrollWidth,
      height: element.scrollHeight
    });

    // Télécharger
    const link = document.createElement('a');
    link.download = this.getImageFileName(`match-${format}`);
    link.href = canvas.toDataURL('image/png', 1.0);
    link.click();

    this.isGeneratingImage = false;
    this.showSnackbar('Image téléchargée !', 'success');

  } finally {
    // Restaurer l'état
    element.style.display = originalDisplay;
    element.style.position = '';
    element.style.left = '';
    element.style.top = '';
  }
}

// ============================================================
// 2. PARTAGER DIRECTEMENT (Mobile)
// ============================================================

async shareMatchImage(format: 'full' | 'story' = 'full'): Promise<void> {
  if (this.isGeneratingImage) return;

  // Vérifier support
  if (!navigator.share) {
    this.showSnackbar('Partage non disponible, téléchargement...', 'success');
    await this.downloadMatchSheetAsImage(format);
    return;
  }

  this.isGeneratingImage = true;
  this.showSnackbar('Préparation...', 'success');

  try {
    const elementId = format === 'story' ? 'print-match-story' : 'print-match-image';
    const element = document.getElementById(elementId) || document.getElementById('print-match-section');
    
    if (!element) throw new Error('Élément non trouvé');

    // Rendre visible
    element.style.display = 'block';
    element.style.position = 'absolute';
    element.style.left = '-9999px';

    await new Promise(resolve => setTimeout(resolve, 150));

    const canvas = await html2canvas(element, {
      scale: 3,
      useCORS: true,
      allowTaint: true,
      backgroundColor: null,
      logging: false
    });

    element.style.display = 'none';

    // Convertir en blob
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(b => b ? resolve(b) : reject(new Error('Erreur blob')), 'image/png', 1.0);
    });

    const file = new File([blob], this.getImageFileName(`match-${format}`), { type: 'image/png' });

    // Texte de partage
    const score1 = this.getMatchScore(1);
    const score2 = this.getMatchScore(2);
    const shareText = `⚽ ${this.equipeNames[0]} ${score1} - ${score2} ${this.equipeNames[1]}\n📅 ${this.formatDateForShare()}\n\n#${this.groupeActif?.nom?.replace(/\s+/g, '')} #My20`;

    const shareData: ShareData = {
      title: `Match ${this.groupeActif?.nom}`,
      text: shareText,
      files: [file]
    };

    if (navigator.canShare && navigator.canShare(shareData)) {
      await navigator.share(shareData);
      this.showSnackbar('Partagé !', 'success');
    } else {
      // Partage texte seul + téléchargement image
      await navigator.share({ title: shareData.title, text: shareData.text });
      const link = document.createElement('a');
      link.download = this.getImageFileName(`match-${format}`);
      link.href = canvas.toDataURL('image/png', 1.0);
      link.click();
    }

    this.isGeneratingImage = false;

  } catch (error: any) {
    this.isGeneratingImage = false;
    if (error.name !== 'AbortError') {
      this.showSnackbar('Erreur lors du partage', 'error');
    }
  }
}

// ============================================================
// 3. COPIER DANS LE PRESSE-PAPIER
// ============================================================

async copyMatchImageToClipboard(format: 'full' | 'story' = 'full'): Promise<void> {
  if (this.isGeneratingImage) return;

  if (!navigator.clipboard?.write) {
    this.showSnackbar('Copie non supportée sur ce navigateur', 'error');
    return;
  }

  this.isGeneratingImage = true;
  this.showSnackbar('Copie en cours...', 'success');

  try {
    const elementId = format === 'story' ? 'print-match-story' : 'print-match-image';
    const element = document.getElementById(elementId) || document.getElementById('print-match-section');
    
    if (!element) throw new Error('Élément non trouvé');

    element.style.display = 'block';
    element.style.position = 'absolute';
    element.style.left = '-9999px';

    await new Promise(resolve => setTimeout(resolve, 150));

    const canvas = await html2canvas(element, {
      scale: 3,
      useCORS: true,
      allowTaint: true,
      backgroundColor: null,
      logging: false
    });

    element.style.display = 'none';

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(b => b ? resolve(b) : reject(new Error('Erreur')), 'image/png', 1.0);
    });

    await navigator.clipboard.write([
      new ClipboardItem({ 'image/png': blob })
    ]);

    this.isGeneratingImage = false;
    this.showSnackbar('Image copiée ! Collez avec Ctrl+V', 'success');

  } catch (error) {
    console.error('Erreur copie:', error);
    this.isGeneratingImage = false;
    this.showSnackbar('Erreur lors de la copie', 'error');
  }
}

// ============================================================
// HELPERS
// ============================================================

private getImageFileName(prefix: string): string {
  const groupeName = this.groupeActif?.nom?.replace(/[^a-zA-Z0-9]/g, '-') || 'groupe';
  const score = `${this.getMatchScore(1)}-${this.getMatchScore(2)}`;
  const dateFile = this.match?.dateMatch 
    ? new Date(this.match.dateMatch).toISOString().split('T')[0] 
    : new Date().toISOString().split('T')[0];
  
  return `${prefix}-${groupeName}-${score}-${dateFile}.png`;
}

private formatDateForShare(): string {
  if (!this.match?.dateMatch) return '';
  return new Date(this.match.dateMatch).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
}
downloadMatchSheetAsImage(format: 'full' | 'story' = 'full'): void {
  if (!this.match?.id) return;
  this.matchImageService.downloadMatchImage(this.match.id, format);
}

shareMatchSheetAsImage(format: 'full' | 'story' = 'full'): void {
  if (!this.match?.id) return;
  this.matchImageService.shareMatchImage(this.match.id, format);
}
//   if (this.isGeneratingPdf) return;
  
//   this.isGeneratingPdf = true;
//   this.showSnackbar('Génération de l\'image...', 'success');

//   try {
//     // Récupérer l'élément à capturer
//     const element = document.getElementById('print-match-section');
    
//     if (!element) {
//       throw new Error('Élément non trouvé');
//     }

//     // Rendre visible temporairement
//     element.style.display = 'block';
//     element.style.position = 'absolute';
//     element.style.left = '-9999px';
//     element.style.top = '0';

//     // Attendre le rendu
//     await new Promise(resolve => setTimeout(resolve, 100));

//     // Capturer avec html2canvas
//     const canvas = await html2canvas(element, {
//       scale: 2, // Haute résolution
//       useCORS: true,
//       allowTaint: true,
//       backgroundColor: '#ffffff',
//       logging: false,
//       width: element.scrollWidth,
//       height: element.scrollHeight
//     });

//     // Cacher l'élément
//     element.style.display = 'none';

//     // Convertir en image et télécharger
//     const link = document.createElement('a');
//     link.download = this.getImageFileName('feuille-match');
//     link.href = canvas.toDataURL('image/png', 1.0);
//     link.click();

//     this.isGeneratingPdf = false;
//     this.showSnackbar('Image téléchargée avec succès !', 'success');

//   } catch (error) {
//     console.error('Erreur génération image:', error);
//     this.isGeneratingPdf = false;
//     this.showSnackbar('Erreur lors de la génération de l\'image', 'error');
//   }
// }

// ============================================================
// 2. TÉLÉCHARGER LA FICHE DE PRÉSENCE EN IMAGE
// ============================================================

async downloadPresenceSheetAsImage(): Promise<void> {
  if (this.isGeneratingPdf) return;
  
  this.isGeneratingPdf = true;
  this.showSnackbar('Génération de l\'image...', 'success');

  try {
    const element = document.getElementById('print-presence-section');
    
    if (!element) {
      throw new Error('Élément non trouvé');
    }

    element.style.display = 'block';
    element.style.position = 'absolute';
    element.style.left = '-9999px';
    element.style.top = '0';

    await new Promise(resolve => setTimeout(resolve, 100));

    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      logging: false
    });

    element.style.display = 'none';

    const link = document.createElement('a');
    link.download = this.getImageFileName('fiche-presence');
    link.href = canvas.toDataURL('image/png', 1.0);
    link.click();

    this.isGeneratingPdf = false;
    this.showSnackbar('Image téléchargée avec succès !', 'success');

  } catch (error) {
    console.error('Erreur génération image:', error);
    this.isGeneratingPdf = false;
    this.showSnackbar('Erreur lors de la génération de l\'image', 'error');
  }
}

// ============================================================
// 3. PARTAGER L'IMAGE (Web Share API)
// ============================================================

// async shareMatchSheetAsImage(): Promise<void> {
//   if (this.isGeneratingPdf) return;

//   // Vérifier si le partage est supporté
//   if (!navigator.share || !navigator.canShare) {
//     this.showSnackbar('Le partage n\'est pas disponible sur ce navigateur', 'error');
//     // Fallback: télécharger
//     await this.downloadMatchSheetAsImage();
//     return;
//   }

//   this.isGeneratingPdf = true;
//   this.showSnackbar('Préparation du partage...', 'success');

//   try {
//     const element = document.getElementById('print-match-section');
    
//     if (!element) {
//       throw new Error('Élément non trouvé');
//     }

//     element.style.display = 'block';
//     element.style.position = 'absolute';
//     element.style.left = '-9999px';
//     element.style.top = '0';

//     await new Promise(resolve => setTimeout(resolve, 100));

//     const canvas = await html2canvas(element, {
//       scale: 2,
//       useCORS: true,
//       allowTaint: true,
//       backgroundColor: '#ffffff',
//       logging: false
//     });

//     element.style.display = 'none';

//     // Convertir canvas en blob
//     const blob = await new Promise<Blob>((resolve, reject) => {
//       canvas.toBlob(blob => {
//         if (blob) resolve(blob);
//         else reject(new Error('Erreur conversion blob'));
//       }, 'image/png', 1.0);
//     });

//     // Créer le fichier
//     const file = new File([blob], this.getImageFileName('feuille-match'), { 
//       type: 'image/png' 
//     });

//     // Vérifier si on peut partager ce type de fichier
//     const shareData = {
//       title: `Feuille de match - ${this.groupeActif?.nom}`,
//       text: `${this.equipeNames[0]} ${this.getMatchScore(this.equipeNames[0])} - ${this.getMatchScore(this.equipeNames[1])} ${this.equipeNames[1]}`,
//       files: [file]
//     };

//     if (navigator.canShare(shareData)) {
//       await navigator.share(shareData);
//       this.showSnackbar('Partagé avec succès !', 'success');
//     } else {
//       // Fallback si les fichiers ne sont pas supportés
//       await navigator.share({
//         title: shareData.title,
//         text: shareData.text
//       });
//       // Télécharger aussi l'image
//       const link = document.createElement('a');
//       link.download = this.getImageFileName('feuille-match');
//       link.href = canvas.toDataURL('image/png', 1.0);
//       link.click();
//     }

//     this.isGeneratingPdf = false;

//   } catch (error: any) {
//     console.error('Erreur partage:', error);
//     this.isGeneratingPdf = false;
    
//     if (error.name !== 'AbortError') {
//       this.showSnackbar('Erreur lors du partage', 'error');
//     }
//   }
// }

// ============================================================
// 4. COPIER L'IMAGE DANS LE PRESSE-PAPIER
// ============================================================

async copyMatchSheetToClipboard(): Promise<void> {
  if (this.isGeneratingPdf) return;

  // Vérifier si le clipboard est supporté
  if (!navigator.clipboard || !navigator.clipboard.write) {
    this.showSnackbar('La copie n\'est pas disponible sur ce navigateur', 'error');
    return;
  }

  this.isGeneratingPdf = true;
  this.showSnackbar('Copie en cours...', 'success');

  try {
    const element = document.getElementById('print-match-section');
    
    if (!element) {
      throw new Error('Élément non trouvé');
    }

    element.style.display = 'block';
    element.style.position = 'absolute';
    element.style.left = '-9999px';
    element.style.top = '0';

    await new Promise(resolve => setTimeout(resolve, 100));

    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      logging: false
    });

    element.style.display = 'none';

    // Convertir en blob
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error('Erreur conversion blob'));
      }, 'image/png', 1.0);
    });

    // Copier dans le presse-papier
    await navigator.clipboard.write([
      new ClipboardItem({
        'image/png': blob
      })
    ]);

    this.isGeneratingPdf = false;
    this.showSnackbar('Image copiée ! Collez-la dans WhatsApp, Facebook, etc.', 'success');

  } catch (error) {
    console.error('Erreur copie:', error);
    this.isGeneratingPdf = false;
    this.showSnackbar('Erreur lors de la copie', 'error');
  }
}

// ============================================================
// 5. HELPER: Nom du fichier image
// ============================================================

// private getImageFileName(prefix: string): string {
//   const groupeName = this.groupeActif?.nom?.replace(/\s+/g, '-') || 'groupe';
//   const dateFile = this.match?.dateMatch 
//     ? new Date(this.match.dateMatch).toISOString().split('T')[0] 
//     : new Date().toISOString().split('T')[0];
//   const score = `${this.getMatchScore(this.equipeNames[0])}-${this.getMatchScore(this.equipeNames[1])}`;
  
//   return `${prefix}-${groupeName}-${score}-${dateFile}.png`;
// }


 get team1HexColor(): string {
    return this.rgbToHex(this.team1Color);
  }
  
  get team2HexColor(): string {
    return this.rgbToHex(this.team2Color);
  }
  
  get team1LightHexColor(): string {
    return this.rgbToHex(this.team1ColorLight);
  }
  
  get team2LightHexColor(): string {
    return this.rgbToHex(this.team2ColorLight);
  }
  
  private rgbToHex(rgb: number[]): string {
    return '#' + rgb.map(c => c.toString(16).padStart(2, '0')).join('');
  }
 
  selectAllAdverseMembres(): void {
  const filteredIds = this.filteredMembresAdverse().map(m => m.id);
  this.selectedMembreAdverseIdsToAdd = [...filteredIds];
}

addMembresLocalToPresenceList(): void {
  if (!this.selectedMembreIdsToAdd || this.selectedMembreIdsToAdd.length === 0) return;

  const toAdd = this.membresNonPresents.filter(m => this.selectedMembreIdsToAdd.includes(m.id));
  
  // Alerte si des joueurs sont suspendus
  const suspendus = toAdd.filter(m => m.estSuspendu);
  if (suspendus.length > 0) {
    const noms = suspendus.map(m => m.prenom).join(', ');
    if (!confirm(`Attention : ${noms} est/sont suspendu(s). Ajouter quand même ?`)) return;
  }

  const newPresences = toAdd.map(membre => ({
   id: 0,
      match: this.match!,
      membre: membre,
      present: true,
      aJoue: true,
      estCapitaine: false,
      buts: 0,
      passes: 0,
      penalti: 0,
      butsContreSonCamp: 0,
      estHommeDuMatch: false,
      estHommeDuMatchEq: false,
      equipeMatch: this.equipeNames[0],
      cartonsJaunes: 0,
      cartonsRouges: 0,
      nomOccasionnel: '',
      estGardien: false,
      points: 0,
      paniers2pts: 0,
      paniers3pts: 0,
      lancersFrancs: 0,
      rebonds: 0,
      interceptions: 0,
      contres: 0,
      fautes: 0,
      jets7m: 0,
      deuxMinutes: 0,
      equipePosition:1
  }));

  this.dataSource.data = [...this.dataSource.data, ...newPresences];
  
  // Filtrer la liste locale
  this.membresNonPresents = this.membresNonPresents.filter(m => !this.selectedMembreIdsToAdd.includes(m.id));
  
  this.selectedMembreIdsToAdd = [];
  this.membreSearch = '';
  this.triggerRefresh();
  this.updateCounts();
}
  updateCounts() {
    throw new Error('Method not implemented.');
  }

addMembresAdverseToPresenceList(): void {
  if (!this.selectedMembreAdverseIdsToAdd || this.selectedMembreAdverseIdsToAdd.length === 0) return;

  const toAdd = this.membresAdverseNonPresents.filter(m => this.selectedMembreAdverseIdsToAdd.includes(m.id));

  // Alerte si des joueurs adverses sont suspendus
  const suspendus = toAdd.filter(m => m.estSuspendu);
  if (suspendus.length > 0) {
    const noms = suspendus.map(m => m.prenom).join(', ');
    if (!confirm(`Attention : ${noms} est/sont suspendu(s). Ajouter quand même ?`)) return;
  }

  const newPresences = toAdd.map(membre => ({
    id: 0,
      match: this.match!,
      membre: membre,
      present: true,
      aJoue: true,
      estCapitaine: false,
      buts: 0,
      passes: 0,
      penalti: 0,
      butsContreSonCamp: 0,
      estHommeDuMatch: false,
      estHommeDuMatchEq: false,
      equipeMatch: this.equipeNames[1],
      cartonsJaunes: 0,
      cartonsRouges: 0,
      nomOccasionnel: '',
      estGardien: false,
      points: 0,
      paniers2pts: 0,
      paniers3pts: 0,
      lancersFrancs: 0,
      rebonds: 0,
      interceptions: 0,
      contres: 0,
      fautes: 0,
      jets7m: 0,
      deuxMinutes: 0,
      equipePosition: 2
  }));

  this.dataSource.data = [...this.dataSource.data, ...newPresences];
  
  // Filtrer la liste adverse
  this.membresAdverseNonPresents = this.membresAdverseNonPresents.filter(m => !this.selectedMembreAdverseIdsToAdd.includes(m.id));
  
  this.selectedMembreAdverseIdsToAdd = [];
  this.membreAdverseSearch = '';
  this.triggerRefresh();
  this.updateCounts();
}

triggerRefresh(): void {
  this._refreshCounter++;
  if (this.cdRef) this.cdRef.detectChanges();
}

selectAllLocalMembres(): void {
  const filteredIds = this.filteredMembres().map(m => m.id);
  this.selectedMembreIdsToAdd = [...filteredIds];

}
}