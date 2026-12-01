import { Component, HostListener, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import * as XLSX from 'xlsx';
import { CritereConfig, CritereNote, FeuilleNotation, JoueurANoter, NoteDuLot, NotationService } from '../../../../core/services/notation.service';
import { MatchService } from '../../../../core/services/match.service';
import { FeuilleImageDialogComponent } from '../presence-form/feuille-image-dialog.component';

type Points = Partial<Record<CritereNote, number>>;
interface Brouillon { points: Points; commentaire: string; envoi: boolean; }

/** Notation des joueurs d'un match de groupe par le responsable : un joueur à la fois, critère par critère, sur mobile d'abord. */
@Component({
  selector: 'app-notation-match',
  standalone: true,
  imports: [CommonModule, RouterModule, MatButtonModule, MatIconModule, MatProgressSpinnerModule, MatSnackBarModule],
  template: `
    <div class="nm">
      <a class="nm-retour" [routerLink]="['/responsable/presences', matchId]"><mat-icon>arrow_back</mat-icon> Retour à la feuille</a>
      <h1><mat-icon>grade</mat-icon> Noter les joueurs</h1>

      <div class="nm-etat" *ngIf="chargement"><mat-spinner diameter="32"></mat-spinner></div>
      <p class="nm-erreur" *ngIf="erreur" role="alert">{{ erreur }}</p>

      <ng-container *ngIf="feuille">
        <p class="nm-alerte" *ngIf="!feuille.modifiable"><mat-icon>info</mat-icon><span>{{ feuille.raison }}</span></p>

        <p class="nm-suggestion" *ngIf="suggestion as s"><mat-icon>emoji_events</mat-icon><span>Homme du match suggéré : <strong>{{ s.nom }}</strong> ({{ s.note | number:'1.1-1' }} / 10). À confirmer dans la feuille de match.</span></p>

        <div class="nm-progres" *ngIf="feuille.joueurs.length">
          <div class="nm-barre"><div class="nm-barre-remplie" [style.width.%]="pourcentage"></div></div>
          <span>{{ nbNotes }} / {{ feuille.joueurs.length }} joueur(s) noté(s)</span>
        </div>
        <div class="nm-export" *ngIf="feuille.joueurs.length">
          <button type="button" (click)="exporter('xlsx')"><mat-icon>table_view</mat-icon> Excel</button>
          <button type="button" (click)="exporter('image')"><mat-icon>image</mat-icon> Image</button>
        </div>
        <p class="nm-vide" *ngIf="!feuille.joueurs.length">Aucun joueur n'est enregistré comme ayant joué ce match.</p>

        <ul class="nm-liste">
          <li *ngFor="let j of feuille.joueurs" [class.ouvert]="ouvert === j.membreId">
            <button type="button" class="nm-tete" (click)="basculer(j)" [attr.aria-expanded]="ouvert === j.membreId">
              <span class="nm-nom">{{ j.nom }}</span>
              <span class="nm-note" *ngIf="affichee(j) !== null" [class.bas]="affichee(j)! < 5" [class.haut]="affichee(j)! >= 7.5">{{ affichee(j) | number:'1.1-1' }}</span>
              <span class="nm-prog" *ngIf="progression(j) as p" [class.hausse]="p.sens === 'hausse'" [class.baisse]="p.sens === 'baisse'"
                    [title]="p.detail">{{ p.texte }}</span>
              <span class="nm-brouillon" *ngIf="etat(j) === 'modifie'" title="Modifié, pas encore enregistré">●</span>
              <span class="nm-brouillon incomplet" *ngIf="etat(j) === 'incomplet'" title="Critères manquants">!</span>
              <span class="nm-anoter" *ngIf="affichee(j) === null">{{ feuille.mode === 'JOUEURS' ? 'pas assez de notes' : 'à noter' }}</span>
              <mat-icon>{{ ouvert === j.membreId ? 'expand_less' : 'expand_more' }}</mat-icon>
            </button>

            <div class="nm-corps" *ngIf="ouvert === j.membreId && brouillon(j) as b">
              <div class="nm-synthese">
                <span *ngIf="feuille.mode !== 'JOUEURS'">Ta note : <strong>{{ j.note !== null ? (j.note | number:'1.1-1') : '—' }}</strong></span>
                <span *ngIf="feuille.mode !== 'RESPONSABLE'">Joueurs : <strong>{{ j.moyenneJoueurs !== null ? (j.moyenneJoueurs | number:'1.1-1') : '—' }}</strong>
                  <small>({{ j.nbNotesJoueurs }} note{{ j.nbNotesJoueurs > 1 ? 's' : '' }}{{ j.moyenneJoueurs === null && j.nbNotesJoueurs > 0 ? ', trop peu pour afficher une moyenne' : '' }})</small></span>
                <span *ngIf="j.notePrecedente !== null">Match précédent : <strong>{{ j.notePrecedente | number:'1.1-1' }}</strong></span>
                <span *ngIf="feuille.mode === 'COMBINE'">Finale : <strong>{{ j.noteFinale !== null ? (j.noteFinale | number:'1.1-1') : '—' }}</strong></span>
              </div>
              <ng-container *ngIf="feuille.mode !== 'JOUEURS'">
              <div class="nm-critere" *ngFor="let c of actifs">
                <div class="nm-critere-tete"><span>{{ c.libelle }}</span><small>/ {{ c.bareme }}</small></div>
                <div class="nm-choix">
                  <button type="button" *ngFor="let n of nombres(c.bareme)" [class.on]="b.points[c.code] === n"
                          [disabled]="!feuille.modifiable" (click)="choisir(b, c.code, n)">{{ n }}</button>
                </div>
              </div>

              <textarea class="nm-commentaire" rows="2" maxlength="300" placeholder="Commentaire (facultatif)"
                        [value]="b.commentaire" [disabled]="!feuille.modifiable" (input)="b.commentaire = $any($event.target).value"></textarea>

              <div class="nm-actions">
                <span class="nm-apercu">Note du match : <strong>{{ apercu(b) !== null ? (apercu(b) | number:'1.1-1') : '—' }}</strong> / 10</span>
                <button mat-stroked-button type="button" (click)="suivant(j)">Joueur suivant <mat-icon>arrow_forward</mat-icon></button>
              </div>
              </ng-container>
            </div>
          </li>
        </ul>
      </ng-container>
    </div>

    <div class="nm-barre-save" *ngIf="feuille && feuille.modifiable && feuille.mode !== 'JOUEURS' && feuille.joueurs.length">
      <span class="nm-save-info">
        <ng-container *ngIf="aEnregistrer.length || incompletes.length; else toutAJour">
          {{ aEnregistrer.length }} à enregistrer<ng-container *ngIf="incompletes.length"> · {{ incompletes.length }} incomplet(s)</ng-container>
        </ng-container>
        <ng-template #toutAJour>Tout est enregistré</ng-template>
      </span>
      <button mat-flat-button color="primary" type="button" [disabled]="!aEnregistrer.length || envoi" (click)="enregistrerTout()">
        <mat-spinner *ngIf="envoi" diameter="18"></mat-spinner><span *ngIf="!envoi">Enregistrer tout</span>
      </button>
    </div>
  `,
  styles: [`
    .nm { max-width: 640px; margin: 0 auto; padding: 12px 16px 96px; color: var(--text-primary); }
    .nm-retour { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; text-decoration: none; color: var(--text-secondary); min-height: 36px; }
    h1 { display: flex; align-items: center; gap: 8px; font-size: 22px; margin: 4px 0 10px; }
    h1 mat-icon { color: var(--primary-color); }
    .nm-etat { text-align: center; padding: 28px 0; }
    .nm-erreur { padding: 10px 12px; border-radius: 12px; background: rgba(220,38,38,.12); color: #b91c1c; font-size: 14px; }
    .nm-alerte { display: flex; gap: 8px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; font-size: 13px; background: color-mix(in srgb, var(--warning-color, #f59e0b) 16%, transparent); }
    .nm-alerte mat-icon { flex: none; font-size: 18px; width: 18px; height: 18px; }
    .nm-suggestion { display: flex; gap: 8px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; font-size: 13.5px; background: color-mix(in srgb, var(--accent-color) 16%, transparent); }
    .nm-suggestion mat-icon { flex: none; font-size: 20px; width: 20px; height: 20px; color: #b7791f; }
    .nm-progres { display: flex; flex-direction: column; gap: 6px; margin: 4px 0 12px; font-size: 13px; color: var(--text-secondary); }
    .nm-barre { height: 8px; border-radius: 999px; background: color-mix(in srgb, var(--primary-color) 14%, transparent); overflow: hidden; }
    .nm-barre-remplie { height: 100%; background: var(--primary-color); transition: width .25s; }
    .nm-vide { color: var(--text-secondary); font-style: italic; }

    .nm-liste { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
    .nm-liste li { background: var(--background-primary, #fff); border: 1px solid var(--border-color, rgba(128,128,128,.3)); border-radius: 14px; overflow: hidden; }
    .nm-liste li.ouvert { border-color: var(--primary-color); }
    .nm-tete { width: 100%; display: flex; align-items: center; gap: 10px; min-height: 56px; padding: 0 12px; border: 0; background: transparent; color: inherit; cursor: pointer; text-align: left; }
    .nm-nom { flex: 1; font-size: 15px; font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .nm-note { min-width: 44px; text-align: center; padding: 4px 10px; border-radius: 999px; font-weight: 700; background: color-mix(in srgb, var(--primary-color) 14%, transparent); }
    .nm-note.haut { background: color-mix(in srgb, var(--accent-color) 24%, transparent); }
    .nm-note.bas { background: rgba(220,38,38,.14); }
    .nm-anoter { font-size: 12px; color: var(--text-secondary); }
    .nm-prog { font-size: 12.5px; font-weight: 700; color: var(--text-secondary); white-space: nowrap; }
    .nm-prog.hausse { color: #15803d; }
    .nm-prog.baisse { color: #b91c1c; }
    .nm-brouillon { color: var(--primary-color); font-size: 14px; font-weight: 800; }
    .nm-brouillon.incomplet { color: #b45309; }
    .nm-export { display: flex; gap: 8px; margin: 0 0 12px; }
    .nm-export button { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 14px; border-radius: 12px; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; color: inherit; font-weight: 600; cursor: pointer; }
    .nm-export mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .nm-barre-save { position: fixed; left: 0; right: 0; bottom: 0; z-index: 20; display: flex; align-items: center; justify-content: space-between; gap: 12px;
      padding: 10px 16px calc(10px + env(safe-area-inset-bottom)); background: var(--background-primary, #fff); border-top: 1px solid var(--border-color, rgba(128,128,128,.3)); box-shadow: 0 -4px 16px rgba(0,0,0,.08); }
    .nm-save-info { font-size: 13.5px; color: var(--text-secondary); }
    .nm-barre-save button { min-height: 46px; padding: 0 22px; border-radius: 12px; font-weight: 700; }

    .nm-corps { padding: 4px 12px 14px; border-top: 1px solid var(--divider-color, rgba(128,128,128,.18)); }
    .nm-synthese { display: flex; flex-wrap: wrap; gap: 6px 16px; margin-top: 10px; font-size: 13.5px; color: var(--text-secondary); }
    .nm-synthese strong { color: var(--text-primary); }
    .nm-synthese small { margin-left: 2px; }
    .nm-critere { margin-top: 12px; }
    .nm-critere-tete { display: flex; justify-content: space-between; font-size: 14px; font-weight: 600; margin-bottom: 6px; }
    .nm-critere-tete small { color: var(--text-secondary); font-weight: 400; }
    .nm-choix { display: flex; flex-wrap: wrap; gap: 6px; }
    .nm-choix button { width: 40px; height: 40px; border-radius: 10px; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; color: inherit; font-size: 15px; font-weight: 700; cursor: pointer; }
    .nm-choix button.on { background: var(--primary-color); color: #fff; border-color: transparent; }
    .nm-choix button[disabled] { opacity: .5; }
    .nm-commentaire { width: 100%; box-sizing: border-box; margin-top: 12px; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: var(--background-secondary, transparent); color: inherit; font-size: 16px; resize: vertical; }
    .nm-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 12px; flex-wrap: wrap; }
    .nm-apercu { font-size: 14px; }
    .nm-actions button { min-height: 44px; padding: 0 20px; border-radius: 12px; font-weight: 700; }
  `]
})
export class NotationMatchComponent implements OnInit {
  matchId = 0;
  feuille: FeuilleNotation | null = null;
  chargement = true;
  erreur = '';
  ouvert: number | null = null;
  private brouillons = new Map<number, Brouillon>();

  envoi = false;
  private titre = 'Notes du match';

  constructor(private route: ActivatedRoute, private notation: NotationService, private snackBar: MatSnackBar, private matchs: MatchService, private dialog: MatDialog) {}

  /** Évite de perdre des notes remplies mais pas encore enregistrées en fermant l'onglet. */
  @HostListener('window:beforeunload', ['$event'])
  avantFermeture(e: BeforeUnloadEvent): void {
    if (this.aEnregistrer.length || this.incompletes.length) e.preventDefault();
  }

  ngOnInit(): void {
    this.matchId = Number(this.route.snapshot.paramMap.get('matchId'));
    this.matchs.getMatch(this.matchId).subscribe({
      next: m => { if (m?.dateMatch) this.titre = 'Notes du match du ' + new Date(m.dateMatch).toLocaleDateString('fr-FR'); },
      error: () => { /* le titre reste générique */ }
    });
    this.notation.feuille(this.matchId).subscribe({
      next: f => {
        this.feuille = f;
        this.chargement = false;
        this.ouvert = f.modifiable ? (f.joueurs.find(j => j.note === null)?.membreId ?? null) : null;
      },
      error: err => { this.chargement = false; this.erreur = err?.error?.message || 'Impossible de charger la notation de ce match.'; }
    });
  }

  /** Note montrée dans l'en-tête : la finale quand elle existe, sinon ma note. */
  affichee(j: JoueurANoter): number | null { return j.noteFinale ?? j.note; }

  /** Meilleure note finale du match (au moins 3 joueurs notés), sans ex æquo : proposée comme homme du match, sans rien modifier. */
  get suggestion(): { nom: string; note: number } | null {
    const notes = (this.feuille?.joueurs ?? []).filter(j => (j.noteFinale ?? j.note) !== null)
      .map(j => ({ nom: j.nom, note: (j.noteFinale ?? j.note) as number }));
    if (notes.length < 3) return null;
    notes.sort((a, b) => b.note - a.note);
    return notes[0].note > notes[1].note ? notes[0] : null;
  }

  get actifs(): CritereConfig[] { return (this.feuille?.criteres ?? []).filter(c => c.actif); }

  get nbNotes(): number { return (this.feuille?.joueurs ?? []).filter(j => j.note !== null).length; }

  get pourcentage(): number {
    const n = this.feuille?.joueurs.length ?? 0;
    return n ? Math.round(this.nbNotes / n * 100) : 0;
  }

  nombres(max: number): number[] { return Array.from({ length: max }, (_, i) => i + 1); }

  /** Brouillon du joueur : ses points déjà enregistrés au départ, modifiés sans toucher à la feuille tant qu'on n'enregistre pas. */
  brouillon(j: JoueurANoter): Brouillon {
    let b = this.brouillons.get(j.membreId);
    if (!b) {
      b = { points: { ...j.points }, commentaire: j.commentaire ?? '', envoi: false };
      this.brouillons.set(j.membreId, b);
    }
    return b;
  }

  basculer(j: JoueurANoter): void { this.ouvert = this.ouvert === j.membreId ? null : j.membreId; }

  choisir(b: Brouillon, code: CritereNote, n: number): void { b.points = { ...b.points, [code]: n }; }

  apercu(b: Brouillon): number | null { return NotationService.noteSur10(b.points, this.feuille?.criteres ?? []); }

  /** Aucune modification, modifié et complet (prêt à enregistrer), ou modifié mais avec des critères manquants. */
  etat(j: JoueurANoter): 'propre' | 'modifie' | 'incomplet' {
    const b = this.brouillons.get(j.membreId);
    if (!b) return 'propre';
    const inchange = this.actifs.every(c => b.points[c.code] === j.points[c.code]) && b.commentaire.trim() === (j.commentaire ?? '').trim();
    if (inchange) return 'propre';
    return this.apercu(b) === null ? 'incomplet' : 'modifie';
  }

  get aEnregistrer(): JoueurANoter[] { return (this.feuille?.joueurs ?? []).filter(j => this.etat(j) === 'modifie'); }

  get incompletes(): JoueurANoter[] { return (this.feuille?.joueurs ?? []).filter(j => this.etat(j) === 'incomplet'); }

  /** Passe au joueur suivant dans la liste. */
  suivant(j: JoueurANoter): void {
    const l = this.feuille?.joueurs ?? [];
    const i = l.findIndex(x => x.membreId === j.membreId);
    this.ouvert = i >= 0 && i + 1 < l.length ? l[i + 1].membreId : null;
  }

  /** Enregistre en une fois toutes les notes remplies (tout ou rien côté serveur). Les fiches incomplètes restent à finir. */
  enregistrerTout(): void {
    const lot: NoteDuLot[] = this.aEnregistrer.map(j => {
      const b = this.brouillon(j);
      return { membreId: j.membreId, points: b.points, commentaire: b.commentaire };
    });
    if (!lot.length || this.envoi) return;
    const reste = this.incompletes.length;
    this.envoi = true;
    this.notation.noterTous(this.matchId, lot).subscribe({
      next: f => {
        this.envoi = false;
        this.feuille = f;
        const msg = `${lot.length} note(s) enregistrée(s)` + (reste ? ` — ${reste} fiche(s) incomplète(s) à terminer` : '');
        this.snackBar.open(msg, 'OK', { duration: reste ? 5000 : 2500 });
        if (!reste) this.ouvert = null;
      },
      error: err => { this.envoi = false; this.snackBar.open(err?.error?.message || 'Enregistrement impossible.', 'Fermer', { duration: 6000 }); }
    });
  }

  // ── Progression par rapport au match précédent ─────────────────────────────
  /** Écart (en points) en dessous duquel un joueur est jugé « stable » : une variation de quelques dixièmes n'est pas une tendance. */
  static readonly SEUIL_STABLE = 0.3;

  /** ▲ progresse / ▼ régresse / ＝ stable par rapport au match précédent (rien sans match précédent). Le détail chiffré est dans l'infobulle. */
  progression(j: JoueurANoter): { texte: string; sens: 'hausse' | 'baisse' | 'stable'; ecart: number; detail: string } | null {
    const actuelle = this.affichee(j);
    if (actuelle === null || j.notePrecedente === null || j.notePrecedente === undefined) return null;
    const ecart = Math.round((actuelle - j.notePrecedente) * 10) / 10;
    const f = (n: number) => n.toFixed(1).replace('.', ',');
    const signe = ecart > 0 ? '+' : ecart < 0 ? '−' : '';
    const detail = `Match précédent : ${f(j.notePrecedente)} (${signe}${f(Math.abs(ecart))})`;
    if (ecart > NotationMatchComponent.SEUIL_STABLE) return { texte: '▲', sens: 'hausse', ecart, detail };
    if (ecart < -NotationMatchComponent.SEUIL_STABLE) return { texte: '▼', sens: 'baisse', ecart, detail };
    return { texte: '＝', sens: 'stable', ecart, detail };
  }

  // ── Export ─────────────────────────────────────────────────────────────────
  /** « ▲ +0,6 » dans le tableau exporté : la flèche seule sur l'image, mais le chiffre reste utile dans un fichier. */
  private progressionExport(j: JoueurANoter): string {
    const p = this.progression(j);
    if (!p) return '—';
    return p.sens === 'stable' ? `${p.texte} ${p.ecart === 0 ? '' : (p.ecart > 0 ? '+' : '−') + Math.abs(p.ecart).toFixed(1).replace('.', ',')}`.trim()
      : `${p.texte} ${p.ecart > 0 ? '+' : '−'}${Math.abs(p.ecart).toFixed(1).replace('.', ',')}`;
  }

  private lignesExport(): { entetes: string[]; lignes: (string | number)[][] } {
    const criteres = this.actifs;
    const fmt = (n: number | null | undefined) => n === null || n === undefined ? '' : Number(n.toFixed(1));
    const entetes = ['Joueur', ...criteres.map(c => `${c.libelle} (/${c.bareme})`), 'Note du match', 'Moyenne joueurs', 'Note finale', 'Match précédent', 'Progression'];
    const lignes = (this.feuille?.joueurs ?? []).map(j => [
      j.nom,
      ...criteres.map(c => j.points[c.code] ?? ''),
      fmt(j.note), fmt(j.moyenneJoueurs), fmt(this.affichee(j)), fmt(j.notePrecedente),
      this.progressionExport(j)
    ]);
    return { entetes, lignes };
  }

  exporter(format: 'xlsx' | 'image'): void {
    if (!this.feuille?.joueurs.length) return;
    const fichier = `notes-match-${this.matchId}`;
    if (format === 'image') {
      // l'image est dessinée par le serveur d'après les notes ENREGISTRÉES : on ne l'exporte pas avec des saisies en attente
      if (this.aEnregistrer.length || this.incompletes.length) {
        this.snackBar.open('Enregistrez d\'abord les notes : l\'image reprend les notes enregistrées.', 'OK', { duration: 4000 });
        return;
      }
      this.dialog.open(FeuilleImageDialogComponent, { data: { matchId: this.matchId, mode: 'notes' }, maxWidth: '100vw', autoFocus: false });
      return;
    }
    const { entetes, lignes } = this.lignesExport();
    const ws = XLSX.utils.aoa_to_sheet([[this.titre], [], entetes, ...lignes]);
    ws['!cols'] = entetes.map((e, i) => ({ wch: i === 0 ? 24 : Math.max(10, e.length + 2) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Notes');
    XLSX.writeFile(wb, fichier + '.xlsx');
  }
}
