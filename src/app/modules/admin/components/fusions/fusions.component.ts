import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { ApercuFusionGroupes, FusionJournal, FusionsService, ResultatFusionGroupes, SuggestionFusion, TypeFusion } from '../../../../core/services/fusions.service';
import { LigneGroupe, SuiviGroupesService } from '../../../../core/services/suivi-groupes.service';
import { UserMergeComponent } from '../../../shared/components/user-merge/user-merge.component';

type Onglet = 'SUGGESTIONS' | 'HISTORIQUE' | 'GROUPES' | 'COMPTES';

const LIBELLE_CONFIANCE: Record<string, string> = { TRES_PROBABLE: 'Très probable', PROBABLE: 'Probable', A_VERIFIER: 'À vérifier' };

const LIBELLE_CLUB: Record<string, string> = { INSCRIT: 'inscrit', DEMARRE: 'démarré', ACTIF: 'actif', REGULIER: 'régulier', ENDORMI: 'endormi' };

/**
 * Fusions (administrateur) : l'historique des groupes et des comptes déjà fusionnés, la fusion de deux groupes (aperçu obligatoire,
 * confirmation par saisie du nom du groupe absorbé) et la fusion de deux comptes. Une fusion ne se défait pas.
 */
@Component({
  selector: 'app-fusions',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MatProgressSpinnerModule, MatSnackBarModule, UserMergeComponent],
  template: `
    <div class="fu">
      <header class="fu-tete">
        <h1><mat-icon>merge</mat-icon> Fusions</h1>
        <p>Regrouper deux groupes ou deux comptes qui n'en font qu'un. Une fusion ne se défait pas : l'aperçu montre d'abord ce qui sera déplacé.</p>
      </header>

      <nav class="fu-onglets" role="tablist" aria-label="Fusions">
        <button type="button" role="tab" [class.on]="onglet === 'SUGGESTIONS'" [attr.aria-selected]="onglet === 'SUGGESTIONS'" (click)="ouvrir('SUGGESTIONS')">Suggestions<span class="fu-pastille" *ngIf="suggestions.length">{{ suggestions.length }}</span></button>
        <button type="button" role="tab" [class.on]="onglet === 'HISTORIQUE'" [attr.aria-selected]="onglet === 'HISTORIQUE'" (click)="ouvrir('HISTORIQUE')">Historique</button>
        <button type="button" role="tab" [class.on]="onglet === 'GROUPES'" [attr.aria-selected]="onglet === 'GROUPES'" (click)="ouvrir('GROUPES')">Fusionner des groupes</button>
        <button type="button" role="tab" [class.on]="onglet === 'COMPTES'" [attr.aria-selected]="onglet === 'COMPTES'" (click)="ouvrir('COMPTES')">Fusionner des comptes</button>
      </nav>

      <!-- ───────────── Suggestions ───────────── -->
      <section *ngIf="onglet === 'SUGGESTIONS'">
        <p class="fu-aide">Groupes qui ressemblent à un même groupe créé deux fois (nom, responsable, membres en commun, stade, jour et heure de match…). <b>Rien n'est fusionné automatiquement</b> : vérifiez les raisons, puis ouvrez l'aperçu.</p>
        <div class="fu-etat" *ngIf="chargementSuggestions"><mat-spinner diameter="28"></mat-spinner></div>
        <p class="fu-erreur" *ngIf="erreurSuggestions" role="alert">{{ erreurSuggestions }}</p>
        <p class="fu-vide" *ngIf="!chargementSuggestions && !erreurSuggestions && !suggestions.length">Aucun doublon probable pour l'instant.</p>

        <article class="fu-sugg" *ngFor="let s of suggestions" [attr.data-confiance]="s.confiance">
          <header class="fu-sugg-tete">
            <span class="fu-confiance" [attr.data-confiance]="s.confiance">{{ libelleConfiance(s.confiance) }}</span>
            <span class="fu-score">{{ s.score }} / 100</span>
          </header>
          <div class="fu-sugg-groupes">
            <div class="fu-gr" *ngFor="let g of [s.a, s.b]" [class.garde]="g.id === s.conserverId">
              <strong>{{ g.nom }}</strong>
              <small>{{ g.ville || 'ville ?' }}<ng-container *ngIf="g.stade"> · {{ g.stade }}</ng-container></small>
              <small>{{ g.membres }} membre{{ g.membres > 1 ? 's' : '' }} · {{ g.matchsSaisis }} feuille{{ g.matchsSaisis > 1 ? 's' : '' }} saisie{{ g.matchsSaisis > 1 ? 's' : '' }}<ng-container *ngIf="g.jour"> · {{ g.jour }}<ng-container *ngIf="g.heure"> {{ g.heure }}</ng-container></ng-container></small>
              <small *ngIf="g.responsables.length">Responsable : {{ g.responsables.join(', ') }}</small>
              <small>Créé le {{ g.creeLe | date:'dd/MM/yyyy' }}</small>
              <span class="fu-garde" *ngIf="g.id === s.conserverId">proposé : à conserver</span>
              <span class="fu-absorbe" *ngIf="g.id === s.absorberId">proposé : à absorber</span>
            </div>
          </div>
          <ul class="fu-raisons"><li *ngFor="let r of s.raisons"><mat-icon>check</mat-icon>{{ r }}</li></ul>
          <p class="fu-pourquoi">Proposé de garder {{ s.pourquoiConserver }}.</p>
          <div class="fu-sugg-actions">
            <button type="button" class="fu-principal" (click)="examiner(s)">Examiner la fusion</button>
            <button type="button" class="fu-secondaire" (click)="ignorer(s)" [disabled]="ignoreEnCours === s.a.id + '-' + s.b.id">Ce ne sont pas des doublons</button>
          </div>
        </article>
      </section>

      <!-- ───────────── Historique ───────────── -->
      <section *ngIf="onglet === 'HISTORIQUE'">
        <div class="fu-puces">
          <button type="button" [class.on]="filtre === null" (click)="filtrer(null)">Toutes</button>
          <button type="button" [class.on]="filtre === 'GROUPE'" (click)="filtrer('GROUPE')">Groupes</button>
          <button type="button" [class.on]="filtre === 'COMPTE'" (click)="filtrer('COMPTE')">Comptes</button>
        </div>
        <div class="fu-etat" *ngIf="chargementJournal"><mat-spinner diameter="28"></mat-spinner></div>
        <p class="fu-erreur" *ngIf="erreurJournal" role="alert">{{ erreurJournal }}</p>
        <p class="fu-vide" *ngIf="!chargementJournal && !erreurJournal && !journal.length">Aucune fusion enregistrée.</p>
        <article class="fu-carte" *ngFor="let f of journal">
          <div class="fu-carte-tete">
            <mat-icon>{{ f.type === 'GROUPE' ? 'groups' : 'person' }}</mat-icon>
            <div class="fu-carte-titre">
              <strong>{{ f.sourceNom || ('n° ' + f.sourceId) }} <mat-icon class="fu-fleche">arrow_forward</mat-icon> {{ f.cibleNom || ('n° ' + f.cibleId) }}</strong>
              <small>{{ f.type === 'GROUPE' ? 'Groupe' : 'Compte' }} · {{ f.creeLe | date:'dd/MM/yyyy HH:mm' }}<ng-container *ngIf="f.par"> · par {{ f.par }}</ng-container></small>
            </div>
          </div>
          <pre class="fu-resume" *ngIf="f.resume">{{ f.resume }}</pre>
        </article>
        <p class="fu-note" *ngIf="!chargementJournal">Les fusions de comptes faites avant cette version ne sont pas dans l'historique.</p>
      </section>

      <!-- ───────────── Groupes ───────────── -->
      <section *ngIf="onglet === 'GROUPES'">
        <div class="fu-etat" *ngIf="chargementGroupes"><mat-spinner diameter="28"></mat-spinner></div>
        <p class="fu-erreur" *ngIf="erreurGroupes" role="alert">{{ erreurGroupes }}</p>

        <ng-container *ngIf="!chargementGroupes && !erreurGroupes">
          <label class="fu-champ">
            <span>Rechercher un groupe</span>
            <input type="search" [(ngModel)]="recherche" placeholder="Nom ou ville" aria-label="Rechercher un groupe">
          </label>

          <label class="fu-champ">
            <span>1 · Groupe à absorber <b class="fu-rouge">(sera supprimé)</b></span>
            <select [ngModel]="sourceId" (ngModelChange)="choisirSource($event)" aria-label="Groupe à absorber">
              <option [ngValue]="null">— Choisir —</option>
              <option *ngFor="let g of filtres" [ngValue]="g.id" [disabled]="g.id === cibleId">{{ libelle(g) }}</option>
            </select>
          </label>
          <label class="fu-champ">
            <span>2 · Groupe à conserver <b class="fu-vert">(reçoit tout)</b></span>
            <select [ngModel]="cibleId" (ngModelChange)="choisirCible($event)" aria-label="Groupe à conserver">
              <option [ngValue]="null">— Choisir —</option>
              <option *ngFor="let g of filtres" [ngValue]="g.id" [disabled]="g.id === sourceId">{{ libelle(g) }}</option>
            </select>
          </label>

          <div class="fu-sugg-actions">
            <button type="button" class="fu-principal" (click)="voirApercu()" [disabled]="!sourceId || !cibleId || chargementApercu">
              <mat-spinner *ngIf="chargementApercu" diameter="20"></mat-spinner><span *ngIf="!chargementApercu">Voir ce qui sera fusionné</span>
            </button>
            <button type="button" class="fu-secondaire" (click)="inverser()" [disabled]="!sourceId || !cibleId" title="Échanger le groupe à absorber et le groupe à conserver">⇅ Inverser</button>
          </div>
          <p class="fu-erreur" *ngIf="erreurApercu" role="alert">{{ erreurApercu }}</p>

          <!-- Aperçu -->
          <article class="fu-apercu" *ngIf="apercu as a">
            <h2>{{ a.source?.nom }} <mat-icon class="fu-fleche">arrow_forward</mat-icon> {{ a.cible?.nom }}</h2>
            <p class="fu-erreur" *ngIf="!a.fusionPossible" role="alert">Cette fusion n'est pas possible.</p>
            <ul class="fu-avert" *ngIf="a.avertissements.length">
              <li *ngFor="let w of a.avertissements" [class.bloquant]="!a.fusionPossible"><mat-icon>{{ a.fusionPossible ? 'info' : 'block' }}</mat-icon><span>{{ w }}</span></li>
            </ul>
            <ng-container *ngIf="a.fusionPossible">
              <div class="fu-chiffres">
                <div><strong>{{ a.membresATransferer }}</strong><span>fiches membre transférées</span></div>
                <div><strong>{{ a.membresRegroupes }}</strong><span>personnes déjà dans les deux groupes : fiches regroupées</span></div>
                <div><strong>{{ a.fichesSansCompte }}</strong><span>fiches sans compte (dont des doublons possibles à vérifier)</span></div>
              </div>
              <p class="fu-sous" *ngIf="a.equipesARenommer.length">Équipes renommées (même nom dans les deux groupes) : {{ a.equipesARenommer.join(', ') }}</p>
              <details class="fu-details" *ngIf="tables(a).length">
                <summary>Tout ce qui sera déplacé ({{ tables(a).length }} types de données)</summary>
                <ul><li *ngFor="let t of tables(a)"><span>{{ t[0] }}</span><b>{{ t[1] }}</b></li></ul>
              </details>

              <div class="fu-confirmer">
                <p>Le groupe <strong>« {{ a.source?.nom }} »</strong> sera supprimé et tout son contenu passera dans <strong>« {{ a.cible?.nom }} »</strong>. <b class="fu-rouge">Cette action est définitive.</b></p>
                <label class="fu-champ">
                  <span>Pour confirmer, recopiez le nom du groupe à absorber</span>
                  <input type="text" [(ngModel)]="confirmation" [placeholder]="a.source?.nom || ''" aria-label="Nom du groupe à absorber" autocomplete="off">
                </label>
                <button type="button" class="fu-danger" (click)="fusionner()" [disabled]="!confirme(a) || envoi">
                  <mat-spinner *ngIf="envoi" diameter="20"></mat-spinner><span *ngIf="!envoi">Fusionner définitivement</span>
                </button>
              </div>
            </ng-container>
          </article>

          <!-- Résultat -->
          <article class="fu-resultat" *ngIf="resultat as r">
            <h2><mat-icon>check_circle</mat-icon> Fusion terminée</h2>
            <p>« {{ r.source }} » a été absorbé par « {{ r.cible }} » : {{ r.membresTransferes }} fiche(s) transférée(s), {{ r.membresRegroupes }} regroupée(s) avec une fiche existante.</p>
            <ul *ngIf="r.remarques.length"><li *ngFor="let x of r.remarques">{{ x }}</li></ul>
          </article>
        </ng-container>
      </section>

      <!-- ───────────── Comptes ───────────── -->
      <section *ngIf="onglet === 'COMPTES'">
        <app-user-merge></app-user-merge>
      </section>
    </div>
  `,
  styles: [`
    .fu { max-width: 880px; margin: 0 auto; padding: 16px; }
    .fu-tete h1 { display: flex; align-items: center; gap: 8px; margin: 0; font-size: 24px; } .fu-tete p { margin: 6px 0 0; font-size: 14px; opacity: .75; }
    .fu-onglets { display: flex; gap: 6px; flex-wrap: wrap; margin: 16px 0; }
    .fu-onglets button, .fu-puces button { min-height: 40px; padding: 0 16px; border-radius: 999px; cursor: pointer; font: inherit; font-weight: 600; color: inherit; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; }
    .fu-onglets button.on, .fu-puces button.on { background: var(--primary-color, #2563eb); border-color: transparent; color: #fff; }
    .fu-puces { display: flex; gap: 6px; margin-bottom: 12px; }
    .fu-pastille { margin-left: 8px; padding: 0 7px; min-width: 20px; border-radius: 999px; background: #dc2626; color: #fff; font-size: 12px; line-height: 20px; display: inline-block; }
    .fu-aide { font-size: 13.5px; opacity: .8; margin: 0 0 12px; }
    .fu-sugg { margin-bottom: 14px; padding: 14px; border-radius: 16px; border: 1px solid var(--border-color, rgba(128,128,128,.35)); border-left-width: 5px; }
    .fu-sugg[data-confiance='TRES_PROBABLE'] { border-left-color: #dc2626; } .fu-sugg[data-confiance='PROBABLE'] { border-left-color: #f59e0b; } .fu-sugg[data-confiance='A_VERIFIER'] { border-left-color: #2563eb; }
    .fu-sugg-tete { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
    .fu-confiance { padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; background: rgba(128,128,128,.16); }
    .fu-confiance[data-confiance='TRES_PROBABLE'] { background: color-mix(in srgb, #dc2626 18%, transparent); color: #b91c1c; }
    .fu-confiance[data-confiance='PROBABLE'] { background: color-mix(in srgb, #f59e0b 22%, transparent); color: #b45309; }
    .fu-confiance[data-confiance='A_VERIFIER'] { background: color-mix(in srgb, #2563eb 18%, transparent); color: #1d4ed8; }
    .fu-score { font-size: 13px; opacity: .7; font-variant-numeric: tabular-nums; }
    .fu-sugg-groupes { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    @media (max-width: 560px) { .fu-sugg-groupes { grid-template-columns: 1fr; } }
    .fu-gr { display: flex; flex-direction: column; gap: 2px; padding: 10px; border-radius: 12px; border: 1px solid var(--border-color, rgba(128,128,128,.3)); }
    .fu-gr.garde { border-color: #16a34a; background: color-mix(in srgb, #16a34a 7%, transparent); }
    .fu-gr small { opacity: .8; } .fu-garde { color: #15803d; font-size: 12px; font-weight: 700; margin-top: 4px; } .fu-absorbe { color: #b91c1c; font-size: 12px; font-weight: 700; margin-top: 4px; }
    .fu-raisons { list-style: none; margin: 12px 0 4px; padding: 0; display: flex; flex-direction: column; gap: 3px; font-size: 13.5px; }
    .fu-raisons li { display: flex; gap: 6px; align-items: flex-start; } .fu-raisons mat-icon { flex: none; font-size: 18px; width: 18px; height: 18px; color: #15803d; }
    .fu-pourquoi { font-size: 13px; opacity: .8; margin: 6px 0 10px; }
    .fu-sugg-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .fu-secondaire { min-height: 48px; padding: 0 18px; border-radius: 12px; cursor: pointer; font: inherit; font-weight: 600; color: inherit; border: 1px solid var(--border-color, rgba(128,128,128,.45)); background: transparent; }
    .fu-etat { display: flex; justify-content: center; padding: 16px; }
    .fu-erreur { color: #b91c1c; font-size: 14px; } .fu-vide, .fu-note { opacity: .7; font-size: 13.5px; } .fu-rouge { color: #b91c1c; } .fu-vert { color: #15803d; }
    .fu-carte { margin-bottom: 10px; padding: 14px; border-radius: 14px; border: 1px solid var(--border-color, rgba(128,128,128,.3)); background: var(--background-secondary, #f8fafc); }
    .fu-carte-tete { display: flex; gap: 10px; align-items: center; } .fu-carte-titre { display: flex; flex-direction: column; min-width: 0; } .fu-carte-titre small { opacity: .7; }
    .fu-fleche { font-size: 18px; width: 18px; height: 18px; vertical-align: middle; }
    .fu-resume { margin: 10px 0 0; white-space: pre-wrap; font: inherit; font-size: 13px; opacity: .85; }
    .fu-champ { display: flex; flex-direction: column; gap: 4px; margin-bottom: 12px; font-size: 14px; font-weight: 600; }
    .fu-champ input, .fu-champ select { min-height: 46px; padding: 0 12px; border-radius: 12px; font: inherit; font-weight: 400; color: inherit; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: var(--background-secondary, #f8fafc); }
    .fu-principal, .fu-danger { min-height: 48px; padding: 0 22px; border-radius: 12px; border: 0; cursor: pointer; font: inherit; font-weight: 700; color: #fff; display: inline-flex; align-items: center; justify-content: center; gap: 8px; }
    .fu-principal { background: var(--primary-color, #2563eb); } .fu-danger { background: #dc2626; }
    .fu-principal:disabled, .fu-danger:disabled { opacity: .45; cursor: default; }
    .fu-apercu, .fu-resultat { margin-top: 18px; padding: 16px; border-radius: 16px; border: 1px solid var(--border-color, rgba(128,128,128,.35)); }
    .fu-resultat { border-color: #16a34a; background: color-mix(in srgb, #16a34a 8%, transparent); }
    .fu-apercu h2, .fu-resultat h2 { margin: 0 0 8px; font-size: 18px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .fu-avert { list-style: none; margin: 8px 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
    .fu-avert li { display: flex; gap: 8px; align-items: flex-start; font-size: 13.5px; padding: 8px 10px; border-radius: 10px; background: color-mix(in srgb, #f59e0b 14%, transparent); }
    .fu-avert li.bloquant { background: color-mix(in srgb, #dc2626 14%, transparent); } .fu-avert mat-icon { flex: none; font-size: 20px; width: 20px; height: 20px; }
    .fu-chiffres { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; margin: 12px 0; }
    .fu-chiffres div { padding: 10px; border-radius: 12px; border: 1px solid var(--border-color, rgba(128,128,128,.3)); display: flex; flex-direction: column; gap: 2px; }
    .fu-chiffres strong { font-size: 24px; } .fu-chiffres span { font-size: 12.5px; opacity: .75; }
    .fu-sous { font-size: 13.5px; opacity: .85; }
    .fu-details { margin: 10px 0; font-size: 13.5px; } .fu-details summary { cursor: pointer; font-weight: 600; }
    .fu-details ul { list-style: none; padding: 0; margin: 8px 0 0; columns: 2; column-gap: 20px; } .fu-details li { display: flex; justify-content: space-between; gap: 10px; padding: 2px 0; break-inside: avoid; }
    .fu-confirmer { margin-top: 16px; padding-top: 14px; border-top: 1px dashed var(--border-color, rgba(128,128,128,.5)); }
    @media (max-width: 560px) { .fu-details ul { columns: 1; } }
  `]
})
export class FusionsComponent implements OnInit {
  onglet: Onglet = 'SUGGESTIONS';

  // suggestions
  suggestions: SuggestionFusion[] = [];
  chargementSuggestions = false;
  erreurSuggestions = '';
  ignoreEnCours = '';

  // historique
  journal: FusionJournal[] = [];
  filtre: TypeFusion | null = null;
  chargementJournal = false;
  erreurJournal = '';

  // groupes
  groupes: LigneGroupe[] = [];
  chargementGroupes = false;
  erreurGroupes = '';
  recherche = '';
  sourceId: number | null = null;
  cibleId: number | null = null;
  apercu: ApercuFusionGroupes | null = null;
  chargementApercu = false;
  erreurApercu = '';
  confirmation = '';
  envoi = false;
  resultat: ResultatFusionGroupes | null = null;

  constructor(private api: FusionsService, private suivi: SuiviGroupesService, private snack: MatSnackBar) {}

  ngOnInit(): void { this.chargerSuggestions(); }

  ouvrir(o: Onglet): void {
    this.onglet = o;
    if (o === 'GROUPES' && !this.groupes.length && !this.chargementGroupes) this.chargerGroupes();
    if (o === 'HISTORIQUE') this.chargerJournal();
    if (o === 'SUGGESTIONS') this.chargerSuggestions();
  }

  // ── Suggestions ──
  libelleConfiance(c: string): string { return LIBELLE_CONFIANCE[c] ?? c; }

  private chargerSuggestions(): void {
    this.chargementSuggestions = true;
    this.erreurSuggestions = '';
    this.api.suggestions().subscribe({
      next: l => { this.suggestions = l; this.chargementSuggestions = false; },
      error: e => { this.chargementSuggestions = false; this.erreurSuggestions = e?.error?.message || 'Impossible de calculer les suggestions.'; }
    });
  }

  /** Ouvre la fusion avec les groupes proposés (modifiables) et calcule tout de suite l'aperçu : rien n'est fusionné sans confirmation. */
  examiner(s: SuggestionFusion): void {
    this.onglet = 'GROUPES';
    this.reinitialiserApercu();
    this.recherche = '';
    const ouvrirApercu = () => { this.sourceId = s.absorberId; this.cibleId = s.conserverId; this.voirApercu(); };
    if (this.groupes.length) { ouvrirApercu(); return; }
    this.chargementGroupes = true;
    this.suivi.suivi().subscribe({
      next: d => { this.groupes = [...d.groupes].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')); this.chargementGroupes = false; ouvrirApercu(); },
      error: e => { this.chargementGroupes = false; this.erreurGroupes = e?.error?.message || 'Impossible de charger les groupes.'; }
    });
  }

  /** L'administrateur reconnaît ces deux groupes comme distincts : la suggestion disparaît et ne revient pas. */
  ignorer(s: SuggestionFusion): void {
    const cle = s.a.id + '-' + s.b.id;
    this.ignoreEnCours = cle;
    this.api.ignorer(s.a.id, s.b.id).subscribe({
      next: () => { this.ignoreEnCours = ''; this.suggestions = this.suggestions.filter(x => x !== s); },
      error: e => { this.ignoreEnCours = ''; this.snack.open(e?.error?.message || 'Action impossible.', 'OK', { duration: 5000 }); }
    });
  }

  /** Échange le groupe à absorber et le groupe à conserver (l'aperçu est recalculé). */
  inverser(): void {
    const s = this.sourceId;
    this.sourceId = this.cibleId;
    this.cibleId = s;
    if (this.sourceId && this.cibleId) this.voirApercu(); else this.reinitialiserApercu();
  }

  // ── Historique ──
  filtrer(t: TypeFusion | null): void { this.filtre = t; this.chargerJournal(); }

  private chargerJournal(): void {
    this.chargementJournal = true;
    this.erreurJournal = '';
    this.api.liste(this.filtre ?? undefined).subscribe({
      next: l => { this.journal = l; this.chargementJournal = false; },
      error: e => { this.chargementJournal = false; this.erreurJournal = e?.error?.message || "Impossible de charger l'historique."; }
    });
  }

  // ── Groupes ──
  private chargerGroupes(): void {
    this.chargementGroupes = true;
    this.erreurGroupes = '';
    this.suivi.suivi().subscribe({
      next: d => { this.groupes = [...d.groupes].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')); this.chargementGroupes = false; },
      error: e => { this.chargementGroupes = false; this.erreurGroupes = e?.error?.message || 'Impossible de charger les groupes.'; }
    });
  }

  get filtres(): LigneGroupe[] {
    const q = this.recherche.trim().toLowerCase();
    return !q ? this.groupes : this.groupes.filter(g => g.nom.toLowerCase().includes(q) || (g.ville ?? '').toLowerCase().includes(q) || g.id === this.sourceId || g.id === this.cibleId);
  }

  libelle(g: LigneGroupe): string {
    const club = g.niveauClub ? ' · ' + LIBELLE_CLUB[g.niveauClub] : '';
    return g.nom + (g.ville ? ' (' + g.ville + ')' : '') + ' — ' + g.membres + ' membre' + (g.membres > 1 ? 's' : '') + ', ' + g.matchsTotal + ' match' + (g.matchsTotal > 1 ? 's' : '') + club;
  }

  choisirSource(id: number | null): void { this.sourceId = id; this.reinitialiserApercu(); }
  choisirCible(id: number | null): void { this.cibleId = id; this.reinitialiserApercu(); }

  private reinitialiserApercu(): void { this.apercu = null; this.erreurApercu = ''; this.confirmation = ''; this.resultat = null; }

  voirApercu(): void {
    if (!this.sourceId || !this.cibleId) return;
    this.reinitialiserApercu();
    this.chargementApercu = true;
    this.api.apercu(this.sourceId, this.cibleId).subscribe({
      next: a => { this.apercu = a; this.chargementApercu = false; },
      error: e => { this.chargementApercu = false; this.erreurApercu = e?.error?.message || "Impossible de calculer l'aperçu."; }
    });
  }

  tables(a: ApercuFusionGroupes): [string, number][] { return Object.entries(a.lignesParTable).sort((x, y) => y[1] - x[1]); }

  confirme(a: ApercuFusionGroupes): boolean {
    return !!a.source && this.confirmation.trim().toLowerCase() === (a.source.nom ?? '').trim().toLowerCase() && a.fusionPossible;
  }

  fusionner(): void {
    const a = this.apercu;
    if (!a || !this.sourceId || !this.cibleId || !this.confirme(a) || this.envoi) return;
    this.envoi = true;
    this.api.fusionnerGroupes(this.sourceId, this.cibleId, this.confirmation.trim()).subscribe({
      next: r => {
        this.envoi = false;
        this.resultat = r;
        this.apercu = null;
        this.confirmation = '';
        this.sourceId = null;
        this.groupes = [];
        this.chargerGroupes();
        this.snack.open('Fusion terminée.', 'OK', { duration: 4000 });
      },
      error: e => { this.envoi = false; this.snack.open(e?.error?.message || "La fusion a échoué : rien n'a été déplacé.", 'Fermer', { duration: 7000 }); }
    });
  }
}
