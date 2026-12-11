import { t } from '../../../../core/i18n/traduire';
import {
  Component, Input, OnInit, inject, signal
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TranslateModule } from '@ngx-translate/core';
import { CommonModule }   from '@angular/common';
import { FormsModule }    from '@angular/forms';
import { Router }         from '@angular/router';
import {
  CompetitionDetailDTO, PhaseDTO, PouleDTO, BracketDTO,
  MatchDTO, JourneeDetailDTO, StadeDTO, TypePhase
} from '../../../../core/models/competition.models';
import { CompetitionApiService }      from '../../../../core/services/competition/competition-api.service';
import { JourneeApiService }          from '../../../../core/services/competition/journee-api.service';
import { MatchApiService }            from '../../../../core/services/competition/match-api.service';
import { StadeApiService }            from '../../../../core/services/competition/stade-api.service';
import { BracketViewComponent }       from '../bracket-view/bracket-view.component';
import { ClassementTableComponent }   from '../classement-table/classement-table.component';
import { MatchCardComponent }         from '../match-card/match-card.component';
import { MatchEditComponent }         from '../match-edit/match-edit.component';
import { ModalTirageFinaleComponent } from '../modal-tirage-finale/modal-tirage-finale.component';
import { forkJoin }                   from 'rxjs';

@Component({
  selector:    'app-tab-phases',
  standalone:  true,
  imports: [
    CommonModule, FormsModule,
    ClassementTableComponent, BracketViewComponent,
    MatchCardComponent, MatchEditComponent, ModalTirageFinaleComponent, TranslateModule,
    MatIconModule],
  templateUrl: './tab-phases.component.html',
  styleUrls:   ['./tab-phases.component.scss']
})
export class TabPhasesComponent implements OnInit {
  @Input() competition!: CompetitionDetailDTO;
  @Input() canEdit = false; // passé par competition-detail selon les permissions

  // ── Services ──────────────────────────────────────────────
  private api        = inject(CompetitionApiService);
  private journeeApi = inject(JourneeApiService);
  private matchApi   = inject(MatchApiService);
  private stadeApi   = inject(StadeApiService);
  private router     = inject(Router);

  // ── Signals ───────────────────────────────────────────────
  phases          = signal<PhaseDTO[]>([]);
  activePhaseId   = signal<number | null>(null);
  poules          = signal<PouleDTO[]>([]);
  bracket         = signal<BracketDTO | null>(null);
  bracketMatchs   = signal<MatchDTO[]>([]);
  loading         = signal(false);
  openJournee     = signal<number | null>(null);
  journeeDetail   = signal<JourneeDetailDTO | null>(null);
  loadingJournee  = signal(false);
  matchSelectionne = signal<any | null>(null);
  matchEditOpen   = signal(false);
  bracketEditMode = signal(false); // ← signal correct pour le mode bracket
  planifMasseOpen = signal(false);
  tirageFinaleOpen = signal(false);
  savingPlanif    = signal(false);
  planifError     = signal<string | null>(null);
  tousStades      = signal<StadeDTO[]>([]);

  private classementMap = new Map<number, any[]>();
  private pouleTabs     = new Map<number, string>();
  private journeesMap   = new Map<number, any[]>();

  planifDates:  Record<number, string>        = {};
  planifStades: Record<number, number | null> = {};

  // ── Init ──────────────────────────────────────────────────
  ngOnInit(): void {
    this.api.getPhases(this.competition.id).subscribe(phases => {
      this.phases.set(phases);
      // Priorité à la phase GROUPE EN_COURS
      const phaseGroupe = phases.find(p =>
        p.type === TypePhase.GROUPE && p.statut === 'EN_COURS');
      const premiere = phaseGroupe ?? phases[0];
      if (premiere) this.selectPhase(premiere);
    });
    this.stadeApi.lister().subscribe(s => this.tousStades.set(s));
  }

  // ── Navigation entre phases ───────────────────────────────
  selectPhase(phase: PhaseDTO): void {
    this.activePhaseId.set(phase.id);
    this.loading.set(true);
    this.openJournee.set(null);
    this.journeeDetail.set(null);

    if (phase.type === TypePhase.GROUPE) {
      this.api.getPoules(this.competition.id, phase.id)
        .subscribe(poules => {
          this.poules.set(poules);
          poules.forEach(p => {
            this.journeeApi.getJournees(this.competition.id, p.id)
              .subscribe(j => this.journeesMap.set(p.id, j));
            this.api.getClassement(this.competition.id, phase.id, p.id)
              .subscribe(cl => {
                this.classementMap.set(p.id, cl);
                this.poules.update(list => list.map(poule =>
                  poule.id === p.id ? { ...poule, classement: cl } : poule
                ));
              });
          });
          this.loading.set(false);
        });
    } else {
      forkJoin([
        this.api.getBracket(this.competition.id, phase.id),
        this.matchApi.getMatchsByPhase(this.competition.id, phase.id)
      ]).subscribe(([bracket, matchs]) => {
        this.bracket.set(bracket);
        this.bracketMatchs.set(matchs);
        this.loading.set(false);
      });
    }
  }

  activePhase(): PhaseDTO | undefined {
    return this.phases().find(p => p.id === this.activePhaseId());
  }

  // ── Poule tabs ────────────────────────────────────────────
  getActivePouleTab(id: number): string {
    return this.pouleTabs.get(id) ?? 'classement';
  }

  setPouleTab(id: number, tab: string): void {
    this.pouleTabs.set(id, tab);
  }

  getJournees(pouleId: number): any[] {
    return this.journeesMap.get(pouleId) ?? [];
  }

  // ── Export du calendrier (PDF) ────────────────────────────
  exportEnCours = signal(false);
  /** Coché : l'export couvre tous les groupes ; sinon seulement le groupe affiché. */
  exportTousGroupes = signal(false);

  /**
   * Télécharge un export. Sans groupe ni journée : toute la compétition. Les fichiers contenant plusieurs images
   * arrivent dans un ZIP.
   */
  exporter(type: 'calendrier' | 'resultats' | 'classement' | 'resume' | 'tableau', format: 'pdf' | 'image',
           opts: { journeeId?: number; groupeId?: number } = {}): void {
    if (this.exportEnCours()) return;
    this.exportEnCours.set(true);
    this.journeeApi.exporterCalendrier(this.competition.id, { ...opts, type, format }).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const ext = blob.type === 'image/png' ? 'png' : blob.type === 'application/zip' ? 'zip' : 'pdf';
        a.download = (opts.journeeId ? 'journee-' + type : type + '-' + this.competition.nom) + '.' + ext;
        a.click();
        URL.revokeObjectURL(url);
        this.exportEnCours.set(false);
      },
      error: async err => {
        this.exportEnCours.set(false);
        // La réponse d'erreur arrive sous forme de blob : on en extrait le message du serveur (ex. « aucun match joué »).
        let msg = 'Export impossible.';
        try { msg = JSON.parse(await err.error.text()).message ?? msg; } catch { /* message générique */ }
        alert(msg);
      }
    });
  }

  /** Raccourci pour la barre d'un groupe : le groupe affiché, ou tous les groupes si la case est cochée. */
  exporterGroupe(type: 'calendrier' | 'resultats' | 'classement' | 'resume' | 'tableau', format: 'pdf' | 'image', pouleId: number): void {
    this.exporter(type, format, this.exportTousGroupes() ? {} : { groupeId: pouleId });
  }

  // ── Journée accordion ─────────────────────────────────────
  toggleJournee(journeeId: number): void {
    if (this.openJournee() === journeeId) {
      this.openJournee.set(null);
      return;
    }
    this.openJournee.set(journeeId);
    this.loadingJournee.set(true);
    this.journeeApi.getJourneeDetail(this.competition.id, journeeId)
      .subscribe(d => {
        this.journeeDetail.set(d);
        d.matchs.forEach(m => {
          this.planifDates[m.id]  = m.dateHeure?.slice(0, 16) ?? '';
          this.planifStades[m.id] = m.stade?.id ?? null;
        });
        this.loadingJournee.set(false);
      });
  }

  // ── Match edit drawer ─────────────────────────────────────
  ouvrirMatchEdit(match: MatchDTO): void {
    this.matchSelectionne.set(match);
    // FIX : utiliser bracketEditMode signal, pas isBracketEdit()
    this.bracketEditMode.set(this.activePhase()?.type === 'ELIMINATOIRE');
    this.matchEditOpen.set(true);
  }

  fermerMatchEdit(): void {
    this.matchEditOpen.set(false);
    setTimeout(() => {
      this.matchSelectionne.set(null);
      this.bracketEditMode.set(false);
    }, 300);
  }

  onMatchSaved(match: MatchDTO): void {
    this.fermerMatchEdit();
    const phase = this.activePhase();
    if (!phase) return;

    if (phase.type === 'ELIMINATOIRE') {
      forkJoin([
        this.api.getBracket(this.competition.id, phase.id),
        this.matchApi.getMatchsByPhase(this.competition.id, phase.id)
      ]).subscribe(([bracket, matchs]) => {
        this.bracket.set(bracket);
        this.bracketMatchs.set(matchs);
      });
    } else {
      const jId = this.openJournee();
      if (jId) {
        this.journeeApi.getJourneeDetail(this.competition.id, jId)
          .subscribe(d => {
            this.journeeDetail.set(d);
            d.matchs.forEach(m => {
              this.planifDates[m.id]  = m.dateHeure?.slice(0, 16) ?? '';
              this.planifStades[m.id] = m.stade?.id ?? null;
            });
          });
      }
    }
  }

  // ── Navigation vers match detail ─────────────────────────
  ouvrirMatchDetail(match: MatchDTO): void {
    this.router.navigate([
      '/competitions', this.competition.id, 'matchs', match.id
    ]);
  }

  onMatchClicked(match: MatchDTO): void {
    if (!match?.id) return;
    this.router.navigate([
      '/competitions', this.competition.id, 'matchs', match.id
    ]);
  }

  // ── Planification en masse ────────────────────────────────
  ouvrirPlanificationMasse(journeeId: number): void {
    this.planifMasseOpen.set(true);
  }

  sauvegarderPlanifMasse(): void {
    this.savingPlanif.set(true);
    this.planifError.set(null);
    const matchs = this.journeeDetail()?.matchs ?? [];

    const calls = matchs
      .filter(m => this.planifDates[m.id] || this.planifStades[m.id])
      .map(m => this.matchApi.planifier(
        this.competition.id, m.id, {
          matchId:   m.id,
          dateHeure: this.planifDates[m.id]  || undefined,
          stadeId:   this.planifStades[m.id] ?? undefined,
        }
      ));

    if (!calls.length) {
      this.savingPlanif.set(false);
      this.planifMasseOpen.set(false);
      return;
    }

    forkJoin(calls).subscribe({
      next: () => {
        const jId = this.openJournee();
        if (jId) {
          this.journeeApi.getJourneeDetail(this.competition.id, jId)
            .subscribe(d => {
              this.journeeDetail.set(d);
              d.matchs.forEach(m => {
                this.planifDates[m.id]  = m.dateHeure?.slice(0, 16) ?? '';
                this.planifStades[m.id] = m.stade?.id ?? null;
              });
            });
        }
        this.savingPlanif.set(false);
        this.planifMasseOpen.set(false);
      },
      error: err => {
        this.planifError.set(err?.error?.message ?? "Planification impossible");
        this.savingPlanif.set(false);
      }
    });
  }

  // ── Helpers ───────────────────────────────────────────────
  // canEdit est maintenant un @Input() passé par competition-detail
  // selon les permissions réelles du user (canSaisirScores)
  peutEditerStatut(): boolean {
    return this.canEdit && ['BROUILLON', 'EN_COURS'].includes(this.competition.statut as string);
  }

  peutPasserPhaseActuelle(): boolean {
    if ((this.competition.config as any)?.format !== 'MIXTE') return false;

    const phaseGroupe = this.phases().find(p => p.type === TypePhase.GROUPE);
    if (!phaseGroupe || phaseGroupe.statut !== 'EN_COURS') return false;

    const phaseFinale = this.phases().find(p => p.type === TypePhase.ELIMINATOIRE);
    if (phaseFinale?.statut === 'EN_COURS') return false;

    const journees = [...this.journeesMap.values()].flat() as any[];
    if (!journees.length) return false;
    return journees.every((j: any) =>
      j.statut === 'TERMINEE' || j.statut === 'TERMINE');
  }

  canPasserPhase(): boolean {
    return this.peutPasserPhaseActuelle();
  }

  passerPhaseSuivante(): void {
    this.tirageFinaleOpen.set(true);
  }

  onTirageFinaleValidated(): void {
    this.tirageFinaleOpen.set(false);
    this.api.getPhases(this.competition.id).subscribe(phases => {
      this.phases.set(phases);
      const phaseFinale = phases.find(p => p.type === 'ELIMINATOIRE');
      if (phaseFinale) this.selectPhase(phaseFinale);
    });
  }

  statutJourneeLabel(statut: string): string {
    const m: Record<string, string> = {
      EN_ATTENTE: 'À venir',
      EN_COURS:   'En cours',
      TERMINEE:   t('partenaire.publicites.status.TERMINEE'),
      TERMINE:    t('partenaire.publicites.status.TERMINEE'),
    };
    return m[statut] ?? statut;
  }
}