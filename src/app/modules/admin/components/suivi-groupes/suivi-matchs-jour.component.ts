import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { JourMatchs, JourSemaine, MatchDuJour, StatutMatchJour, SuiviGroupesService } from '../../../../core/services/suivi-groupes.service';

const LIBELLE_STATUT: Record<StatutMatchJour, string> = {
  SAISIE: 'Feuille saisie', EN_RETARD: 'Feuille manquante', AUJOURDHUI: 'À saisir ce soir', A_VENIR: 'À venir', NON_JOUE: 'Non joué'
};

/** « AAAA-MM-JJ » du jour local (pas de décalage UTC : un match du soir reste sur son jour). */
function iso(d: Date): string {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/**
 * Qui joue quel jour, et qui a rempli sa feuille de match. Une frise des derniers jours (en rouge : des feuilles manquent),
 * puis les matchs du jour choisi, feuilles manquantes d'abord, avec de quoi relancer le responsable en un clic.
 * Une feuille est « saisie » quand au moins un joueur est marqué « a joué » ou qu'un événement est enregistré.
 */
@Component({
  selector: 'app-suivi-matchs-jour',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MatProgressSpinnerModule, MatSnackBarModule],
  template: `
    <section class="mj" aria-label="Matchs par jour et feuilles de match">
      <header class="mj-tete">
        <div>
          <h2>Matchs par jour</h2>
          <p>Qui joue, et qui a rempli sa feuille de match.</p>
        </div>
        <label class="mj-date">
          <span>Un autre jour</span>
          <input type="date" [ngModel]="jour" (ngModelChange)="choisir($event)" aria-label="Choisir un jour">
        </label>
      </header>

      <div class="mj-onglets" role="tablist" aria-label="Vue">
        <button type="button" role="tab" [class.on]="vue === 'JOUR'" [attr.aria-selected]="vue === 'JOUR'" (click)="vue = 'JOUR'">Par jour</button>
        <button type="button" role="tab" [class.on]="vue === 'SEMAINE'" [attr.aria-selected]="vue === 'SEMAINE'" (click)="ouvrirSemaine()">Par semaine</button>
        <button type="button" role="tab" [class.on]="vue === 'LISTE'" [attr.aria-selected]="vue === 'LISTE'" (click)="ouvrirListe()">Liste</button>
      </div>

      <ng-container *ngIf="vue === 'LISTE'">
        <p class="mj-aide">Les matchs prévus et passés sur une période : l'état de la feuille, le nombre de membres sur la fiche et la présence d'un rapporteur.</p>
        <div class="mj-filtres">
          <button type="button" *ngFor="let p of periodes" [class.on]="periode === p.code" (click)="choisirPeriode(p.code)">{{ p.libelle }}</button>
          <select [ngModel]="filtreStatut" (ngModelChange)="filtreStatut = $event" aria-label="Filtrer par état de la feuille">
            <option value="">Tous les états</option>
            <option *ngFor="let s of statutsListe" [value]="s">{{ libelleStatut(s) }}</option>
          </select>
          <input type="search" [ngModel]="filtreTexte" (ngModelChange)="filtreTexte = $event" placeholder="Chercher un groupe" aria-label="Chercher un groupe">
        </div>
        <div class="mj-etat" *ngIf="chargementListe"><mat-spinner diameter="26"></mat-spinner></div>
        <p class="mj-erreur" *ngIf="erreurListe" role="alert">{{ erreurListe }}</p>
        <ng-container *ngIf="!chargementListe && !erreurListe">
          <div class="mj-kpis">
            <div><strong>{{ liste.length }}</strong><small>match{{ liste.length > 1 ? 's' : '' }}</small></div>
            <div><strong>{{ nbListe('A_VENIR') + nbListe('AUJOURDHUI') }}</strong><small>à venir</small></div>
            <div><strong>{{ nbListe('SAISIE') }}</strong><small>feuille{{ nbListe('SAISIE') > 1 ? 's' : '' }} saisie{{ nbListe('SAISIE') > 1 ? 's' : '' }}</small></div>
            <div [class.mj-rouge]="nbListe('EN_RETARD') > 0"><strong>{{ nbListe('EN_RETARD') }}</strong><small>sans feuille</small></div>
            <div [class.mj-rouge]="sansRapporteur > 0"><strong>{{ sansRapporteur }}</strong><small>sans rapporteur</small></div>
          </div>
          <p class="mj-resume" *ngIf="!listeFiltree.length">Aucun match pour ces critères.</p>
          <article class="mj-match" *ngFor="let m of listeFiltree" [attr.data-statut]="m.statut">
            <div class="mj-heure mj-date-col">{{ m.date | date:'dd/MM' }}<small>{{ m.heure ? (m.heure | slice:0:5) : '' }}</small></div>
            <div class="mj-corps">
              <strong>{{ m.groupe }}</strong>
              <small *ngIf="m.libelle">{{ m.libelle }}</small>
              <small class="mj-detail">
                <ng-container *ngIf="m.inscrits > 0">{{ m.inscrits }} membre{{ m.inscrits > 1 ? 's' : '' }} sur la fiche<ng-container *ngIf="m.joueurs"> · {{ m.joueurs }} ont joué</ng-container></ng-container>
                <ng-container *ngIf="m.inscrits === 0">aucun membre sur la fiche</ng-container>
                <ng-container *ngIf="m.evenements"> · {{ m.evenements }} événement{{ m.evenements > 1 ? 's' : '' }}</ng-container>
              </small>
              <small class="mj-detail" *ngIf="m.annoncesTotal || m.arrives">
                <ng-container *ngIf="m.annoncesTotal">{{ m.annoncesPresents }} annoncé{{ m.annoncesPresents > 1 ? 's' : '' }} présent{{ m.annoncesPresents > 1 ? 's' : '' }} ({{ m.annoncesTotal }} réponse{{ m.annoncesTotal > 1 ? 's' : '' }})</ng-container>
                <ng-container *ngIf="m.annoncesTotal && m.arrives"> · </ng-container>
                <ng-container *ngIf="m.arrives">{{ m.arrives }} arrivé{{ m.arrives > 1 ? 's' : '' }} au stade</ng-container>
              </small>
              <small class="mj-detail" [class.mj-rouge]="!m.rapporteurDesigne && m.statut !== 'NON_JOUE'">
                {{ m.rapporteurDesigne ? ('Rapporteur : ' + (m.rapporteur || 'nom saisi')) : 'Pas de rapporteur' }}
                <ng-container *ngIf="m.statutFiche && m.statutFiche !== 'VALIDEE'"> · fiche : {{ libelleFiche(m.statutFiche) }}</ng-container>
              </small>
            </div>
            <div class="mj-droite"><span class="mj-badge" [attr.data-statut]="m.statut">{{ libelleStatut(m.statut) }}</span></div>
          </article>
        </ng-container>
      </ng-container>

      <ng-container *ngIf="vue === 'SEMAINE'">
        <p class="mj-aide">Qui joue d'habitude quel jour, d'après les {{ semaines }} dernières semaines et le jour choisi dans la configuration du groupe. Le pourcentage est la part des matchs dont la feuille a été saisie.</p>
        <div class="mj-etat" *ngIf="chargementSemaine"><mat-spinner diameter="26"></mat-spinner></div>
        <p class="mj-erreur" *ngIf="erreurSemaine" role="alert">{{ erreurSemaine }}</p>
        <ng-container *ngIf="!chargementSemaine && !erreurSemaine">
          <div class="mj-sem" *ngFor="let s of semaine" [class.auj]="s.jour === jourSemaineAujourdhui">
            <header class="mj-sem-tete">
              <strong>{{ s.nom }}<small *ngIf="s.jour === jourSemaineAujourdhui"> · aujourd'hui</small></strong>
              <span *ngIf="s.nbGroupes">{{ s.nbGroupes }} groupe{{ s.nbGroupes > 1 ? 's' : '' }}<ng-container *ngIf="s.tauxSaisie !== null"> · {{ s.tauxSaisie }} % saisi</ng-container></span>
              <span *ngIf="!s.nbGroupes" class="mj-vide">personne ne joue ce jour-là</span>
            </header>
            <div class="mj-gr" *ngFor="let g of s.groupes">
              <div class="mj-corps">
                <strong>{{ g.groupe }}</strong>
                <small>{{ g.heure ? 'vers ' + (g.heure | slice:0:5) : 'heure inconnue' }}<ng-container *ngIf="g.matchs === 0"> · jour choisi dans la configuration, aucun match encore</ng-container><ng-container *ngIf="g.matchs > 0"> · {{ g.saisis }} feuille{{ g.saisis > 1 ? 's' : '' }} sur {{ g.matchs }} match{{ g.matchs > 1 ? 's' : '' }}</ng-container></small>
              </div>
              <div class="mj-droite">
                <span class="mj-badge" *ngIf="g.tauxSaisie !== null" [attr.data-taux]="classeTaux(g.tauxSaisie)">{{ g.tauxSaisie }} %</span>
                <small *ngIf="g.matchs > 0 && !g.dernierSaisi" class="mj-rouge">dernier match sans feuille</small>
              </div>
            </div>
          </div>
        </ng-container>
      </ng-container>

      <ng-container *ngIf="vue === 'JOUR'">
      <div class="mj-frise" role="tablist" aria-label="Derniers jours">
        <button type="button" role="tab" *ngFor="let j of frise" class="mj-jour" [class.choisi]="j.date === jour"
                [class.rouge]="j.groupesEnRetard > 0" [class.vert]="j.matchs > 0 && j.manquants === 0" [class.vide]="j.matchs === 0"
                [attr.aria-selected]="j.date === jour" (click)="choisir(j.date)">
          <small>{{ libelleJour(j.date) }}</small>
          <strong>{{ j.matchs }}</strong>
          <span *ngIf="j.matchs === 0">aucun match</span>
          <span *ngIf="j.matchs > 0 && j.manquants === 0">tout saisi</span>
          <span *ngIf="j.manquants > 0">{{ j.manquants }} sans feuille</span>
        </button>
      </div>

      <div class="mj-etat" *ngIf="chargement"><mat-spinner diameter="26"></mat-spinner></div>
      <p class="mj-erreur" *ngIf="erreur" role="alert">{{ erreur }}</p>

      <ng-container *ngIf="!chargement && !erreur">
        <p class="mj-resume">
          <strong>{{ libelleJourLong(jour) }}</strong> ·
          <ng-container *ngIf="matchs.length">
            {{ matchs.length }} match{{ matchs.length > 1 ? 's' : '' }} dans {{ nbGroupes }} groupe{{ nbGroupes > 1 ? 's' : '' }}
            · {{ compte('SAISIE') }} saisi{{ compte('SAISIE') > 1 ? 's' : '' }}
            <ng-container *ngIf="manquantes > 0"> · <b class="mj-rouge">{{ manquantes }} sans feuille</b></ng-container>
          </ng-container>
          <ng-container *ngIf="!matchs.length">aucun match ce jour-là</ng-container>
        </p>

        <article class="mj-match" *ngFor="let m of matchs" [attr.data-statut]="m.statut">
          <div class="mj-heure">{{ m.heure ? (m.heure | slice:0:5) : '—' }}</div>
          <div class="mj-corps">
            <strong>{{ m.groupe }}</strong>
            <small *ngIf="m.libelle">{{ m.libelle }}</small>
            <small class="mj-detail" *ngIf="m.statut === 'SAISIE'">
              {{ m.joueurs }} joueur{{ m.joueurs > 1 ? 's' : '' }}<ng-container *ngIf="m.evenements"> · {{ m.evenements }} événement{{ m.evenements > 1 ? 's' : '' }}</ng-container>
              <ng-container *ngIf="m.rapporteur"> · saisi par {{ m.rapporteur }}</ng-container>
              <ng-container *ngIf="m.statutFiche && m.statutFiche !== 'VALIDEE'"> · fiche : {{ libelleFiche(m.statutFiche) }}</ng-container>
            </small>
            <small class="mj-detail" *ngIf="m.statut === 'NON_JOUE'">{{ m.motifNonJoue || 'marqué non joué' }}</small>
            <small class="mj-detail mj-rouge" *ngIf="m.statut === 'EN_RETARD'">rien saisi depuis {{ m.joursRetard }} jour{{ m.joursRetard > 1 ? 's' : '' }}</small>
          </div>
          <div class="mj-droite">
            <span class="mj-badge" [attr.data-statut]="m.statut">{{ libelleStatut(m.statut) }}</span>
            <div class="mj-actions" *ngIf="m.statut === 'EN_RETARD' || m.statut === 'AUJOURDHUI'">
              <button type="button" (click)="relancer(m, 'NOTIFICATION')" [disabled]="envoi === m.id" aria-label="Notifier le responsable"><mat-icon>notifications</mat-icon></button>
              <button type="button" (click)="relancer(m, 'EMAIL')" [disabled]="envoi === m.id" aria-label="Écrire au responsable par email"><mat-icon>mail</mat-icon></button>
            </div>
          </div>
        </article>
      </ng-container>
      </ng-container>
    </section>
  `,
  styles: [`
    .mj { margin: 0 0 18px; padding: 16px; border-radius: 16px; border: 1px solid var(--border-color, rgba(128,128,128,.3)); background: var(--background-secondary, #f8fafc); }
    .mj-tete { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; align-items: flex-end; }
    .mj-tete h2 { margin: 0; font-size: 18px; } .mj-tete p { margin: 2px 0 0; font-size: 13px; opacity: .7; }
    .mj-date { display: flex; flex-direction: column; gap: 2px; font-size: 12px; opacity: .85; }
    .mj-date input { min-height: 40px; padding: 0 10px; border-radius: 10px; font: inherit; color: inherit; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; }
    .mj-frise { display: flex; gap: 8px; overflow-x: auto; padding: 14px 0 8px; scrollbar-width: thin; }
    .mj-jour { flex: none; min-width: 92px; padding: 8px 10px; border-radius: 12px; display: flex; flex-direction: column; align-items: center; gap: 1px; cursor: pointer; font: inherit; color: inherit;
      border: 1px solid var(--border-color, rgba(128,128,128,.35)); background: transparent; }
    .mj-jour small { text-transform: capitalize; opacity: .75; } .mj-jour strong { font-size: 20px; } .mj-jour span { font-size: 11px; opacity: .8; }
    .mj-jour.vide { opacity: .55; }
    .mj-jour.vert { border-color: #16a34a; background: color-mix(in srgb, #16a34a 10%, transparent); }
    .mj-jour.rouge { border-color: #dc2626; background: color-mix(in srgb, #dc2626 10%, transparent); }
    .mj-jour.choisi { outline: 2px solid var(--primary-color, #2563eb); outline-offset: 1px; }
    .mj-etat { display: flex; justify-content: center; padding: 14px; } .mj-erreur { color: #b91c1c; font-size: 14px; }
    .mj-resume { margin: 10px 0; font-size: 14px; } .mj-rouge { color: #b91c1c; }
    .mj-match { display: flex; gap: 12px; align-items: center; padding: 10px 12px; margin-top: 8px; border-radius: 12px; border: 1px solid var(--border-color, rgba(128,128,128,.3)); border-left-width: 4px; }
    .mj-match[data-statut='SAISIE'] { border-left-color: #16a34a; } .mj-match[data-statut='EN_RETARD'] { border-left-color: #dc2626; }
    .mj-match[data-statut='AUJOURDHUI'] { border-left-color: #f59e0b; } .mj-match[data-statut='A_VENIR'] { border-left-color: #2563eb; } .mj-match[data-statut='NON_JOUE'] { border-left-color: #94a3b8; }
    .mj-heure { flex: none; width: 46px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .mj-corps { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; } .mj-corps small { opacity: .75; font-size: 12.5px; }
    .mj-droite { flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
    .mj-badge { padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; background: rgba(128,128,128,.16); }
    .mj-badge[data-statut='SAISIE'] { background: color-mix(in srgb, #16a34a 20%, transparent); color: #15803d; }
    .mj-badge[data-statut='EN_RETARD'] { background: color-mix(in srgb, #dc2626 18%, transparent); color: #b91c1c; }
    .mj-badge[data-statut='AUJOURDHUI'] { background: color-mix(in srgb, #f59e0b 22%, transparent); color: #b45309; }
    .mj-badge[data-statut='A_VENIR'] { background: color-mix(in srgb, #2563eb 18%, transparent); color: #1d4ed8; }
    .mj-onglets { display: flex; gap: 6px; margin-top: 12px; }
    .mj-onglets button { min-height: 38px; padding: 0 16px; border-radius: 999px; cursor: pointer; font: inherit; font-weight: 600; color: inherit; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; }
    .mj-onglets button.on { background: var(--primary-color, #2563eb); border-color: transparent; color: #fff; }
    .mj-aide { margin: 10px 0 4px; font-size: 12.5px; opacity: .7; }
    .mj-sem { margin-top: 12px; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--border-color, rgba(128,128,128,.3)); }
    .mj-sem.auj { border-color: var(--primary-color, #2563eb); }
    .mj-sem-tete { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; flex-wrap: wrap; }
    .mj-sem-tete small { font-weight: 400; opacity: .7; } .mj-vide { opacity: .6; font-size: 13px; }
    .mj-gr { display: flex; gap: 12px; align-items: center; padding: 8px 0; border-top: 1px solid var(--border-color, rgba(128,128,128,.2)); margin-top: 8px; }
    .mj-badge[data-taux='haut'] { background: color-mix(in srgb, #16a34a 20%, transparent); color: #15803d; }
    .mj-badge[data-taux='moyen'] { background: color-mix(in srgb, #f59e0b 22%, transparent); color: #b45309; }
    .mj-badge[data-taux='bas'] { background: color-mix(in srgb, #dc2626 18%, transparent); color: #b91c1c; }
    .mj-filtres { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; align-items: center; }
    .mj-filtres button { min-height: 36px; padding: 0 14px; border-radius: 999px; cursor: pointer; font: inherit; color: inherit; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; }
    .mj-filtres button.on { background: var(--primary-color, #2563eb); border-color: transparent; color: #fff; }
    .mj-filtres select, .mj-filtres input { min-height: 36px; padding: 0 10px; border-radius: 10px; font: inherit; color: inherit; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; }
    .mj-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(90px, 1fr)); gap: 8px; margin-top: 12px; }
    .mj-kpis div { padding: 8px 10px; border-radius: 12px; border: 1px solid var(--border-color, rgba(128,128,128,.3)); display: flex; flex-direction: column; }
    .mj-kpis strong { font-size: 20px; } .mj-kpis small { opacity: .75; font-size: 12px; }
    .mj-date-col { display: flex; flex-direction: column; } .mj-date-col small { font-weight: 400; opacity: .7; font-size: 11px; }
    .mj-actions { display: flex; gap: 6px; }
    .mj-actions button { width: 40px; height: 40px; border-radius: 10px; cursor: pointer; display: grid; place-items: center; color: inherit; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; }
    .mj-actions button:disabled { opacity: .5; cursor: default; }
  `]
})
export class SuiviMatchsJourComponent implements OnInit {
  frise: JourMatchs[] = [];
  matchs: MatchDuJour[] = [];
  jour = iso(new Date());
  vue: 'JOUR' | 'SEMAINE' | 'LISTE' = 'JOUR';

  // ── Liste sur une période ──
  readonly periodes = [
    { code: 'AVENIR', libelle: 'À venir (14 j)' },
    { code: '7J', libelle: '7 derniers jours' },
    { code: '30J', libelle: '30 derniers jours' }
  ];
  readonly statutsListe: StatutMatchJour[] = ['A_VENIR', 'AUJOURDHUI', 'SAISIE', 'EN_RETARD', 'NON_JOUE'];
  periode = '7J';
  liste: MatchDuJour[] = [];
  chargementListe = false;
  erreurListe = '';
  filtreStatut: StatutMatchJour | '' = '';
  filtreTexte = '';
  semaines = 8;
  semaine: JourSemaine[] = [];
  chargementSemaine = false;
  erreurSemaine = '';
  /** 1 = lundi … 7 = dimanche */
  jourSemaineAujourdhui = ((new Date().getDay() + 6) % 7) + 1;
  chargement = false;
  erreur = '';
  envoi: number | null = null;

  constructor(private api: SuiviGroupesService, private snack: MatSnackBar) {}

  ngOnInit(): void {
    this.api.frise(14).subscribe({ next: f => this.frise = f, error: () => { /* la liste du jour reste utilisable */ } });
    this.charger();
  }

  ouvrirSemaine(): void {
    this.vue = 'SEMAINE';
    if (this.semaine.length || this.chargementSemaine) return;
    this.chargementSemaine = true;
    this.erreurSemaine = '';
    this.api.semaine(this.semaines).subscribe({
      next: s => { this.semaine = s; this.chargementSemaine = false; },
      error: e => { this.chargementSemaine = false; this.erreurSemaine = e?.error?.message || 'Chargement impossible.'; }
    });
  }

  ouvrirListe(): void {
    this.vue = 'LISTE';
    if (!this.liste.length && !this.chargementListe) this.choisirPeriode(this.periode);
  }

  choisirPeriode(code: string): void {
    this.periode = code;
    const auj = new Date();
    const decale = (n: number) => { const d = new Date(auj); d.setDate(d.getDate() + n); return iso(d); };
    const [du, au] = code === 'AVENIR' ? [iso(auj), decale(14)] : code === '30J' ? [decale(-29), iso(auj)] : [decale(-6), iso(auj)];
    this.chargementListe = true;
    this.erreurListe = '';
    this.api.matchsPeriode(du, au).subscribe({
      next: l => { this.liste = l; this.chargementListe = false; },
      error: e => { this.chargementListe = false; this.erreurListe = e?.error?.message || 'Chargement impossible.'; }
    });
  }

  get listeFiltree(): MatchDuJour[] {
    const t = this.filtreTexte.trim().toLowerCase();
    return this.liste.filter(m => (!this.filtreStatut || m.statut === this.filtreStatut)
      && (!t || m.groupe.toLowerCase().includes(t) || (m.libelle ?? '').toLowerCase().includes(t)));
  }
  nbListe(s: StatutMatchJour): number { return this.liste.filter(m => m.statut === s).length; }
  /** Matchs qui comptent (hors « non joué ») sans rapporteur renseigné. */
  get sansRapporteur(): number { return this.liste.filter(m => m.statut !== 'NON_JOUE' && !m.rapporteurDesigne).length; }

  /** Couleur du pourcentage de feuilles saisies : en dessous de la moitié, le responsable ne joue pas le jeu. */
  classeTaux(t: number): string { return t >= 80 ? 'haut' : t >= 50 ? 'moyen' : 'bas'; }

  choisir(date: string): void {
    if (!date) return;
    this.jour = date;
    this.charger();
  }

  private charger(): void {
    this.chargement = true;
    this.erreur = '';
    this.api.matchsDuJour(this.jour).subscribe({
      next: m => { this.matchs = m; this.chargement = false; },
      error: e => { this.chargement = false; this.erreur = e?.error?.message || 'Chargement impossible.'; }
    });
  }

  compte(s: StatutMatchJour): number { return this.matchs.filter(m => m.statut === s).length; }
  get manquantes(): number { return this.compte('EN_RETARD') + this.compte('AUJOURDHUI'); }
  get nbGroupes(): number { return new Set(this.matchs.map(m => m.groupeId)).size; }

  libelleStatut(s: StatutMatchJour): string { return LIBELLE_STATUT[s] ?? s; }
  libelleFiche(s: string): string {
    return ({ EN_SAISIE: 'en cours de saisie', A_VALIDER: 'à valider', A_CORRIGER: 'à corriger', VALIDEE: 'validée' } as Record<string, string>)[s] ?? s;
  }

  private date(d: string): Date { const [a, m, j] = d.split('-').map(Number); return new Date(a, m - 1, j); }
  libelleJour(d: string): string {
    const auj = iso(new Date());
    return d === auj ? "Auj." : this.date(d).toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit' });
  }
  libelleJourLong(d: string): string { return this.date(d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); }

  /** Prévient le responsable que la feuille de ce match manque (notification ou email, tous les responsables du groupe). */
  relancer(m: MatchDuJour, canal: 'NOTIFICATION' | 'EMAIL'): void {
    this.envoi = m.id;
    const quand = this.date(this.jour).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
    const contre = m.libelle ? ' (' + m.libelle + ')' : '';
    const message = ("Le match du " + quand + contre + " n'a pas de feuille saisie. Remplis-la : sans elle, les stats et les classements restent vides.").slice(0, 500);
    this.api.relancer(m.groupeId, canal, 'FEUILLES', message, null).subscribe({
      next: r => {
        this.envoi = null;
        this.snack.open(canal === 'EMAIL'
          ? (r.sansEmail ? 'Aucune adresse email pour ce responsable.' : 'Email envoyé.')
          : (r.livrees ? 'Notification envoyée.' : 'Enregistrée (aucune notification remise : voir ses réglages).'), 'OK', { duration: 4000 });
      },
      error: e => { this.envoi = null; this.snack.open(e?.error?.message || 'Envoi impossible.', 'OK', { duration: 5000 }); }
    });
  }
}
