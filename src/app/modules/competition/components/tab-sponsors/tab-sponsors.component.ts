import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import {
  EmplacementSponsor, EntrepriseChoixDTO, ModePaiementSponsor, NiveauSponsor, SponsorDTO,
  SponsoringApiService, SponsoringRecapDTO, StatutSponsor
} from '../../../../core/services/competition/sponsoring-api.service';

interface LigneEmplacement { type: EmplacementSponsor; actif: boolean; quantite: number; detail: string; }

interface FormSponsor {
  id: number | null;
  entrepriseId: number | null;
  nom: string;
  logoUrl: string;
  niveau: NiveauSponsor;
  montantConvenu: number;
  annule: boolean;
  notes: string;
  emplacements: LigneEmplacement[];
}

interface FormVersement { montant: number | null; date: string; mode: ModePaiementSponsor; commentaire: string; }

const NIVEAUX: { key: NiveauSponsor; label: string }[] = [
  { key: 'TITRE', label: 'Titre' }, { key: 'OR', label: 'Or' }, { key: 'ARGENT', label: 'Argent' },
  { key: 'BRONZE', label: 'Bronze' }, { key: 'PARTENAIRE', label: 'Partenaire' }
];

const GROUPES_EMPLACEMENTS: { titre: string; items: { key: EmplacementSponsor; label: string }[] }[] = [
  { titre: 'Au stade', items: [
    { key: 'BANDEROLE_STADE', label: 'Banderole' },
    { key: 'PANNEAU_BORD_TERRAIN', label: 'Panneau de bord de terrain' },
    { key: 'ARCHE_ENTREE', label: 'Arche d\'entrée' },
    { key: 'FOND_ZONE_MIXTE', label: 'Fond de zone mixte' },
    { key: 'MAILLOT_DEVANT', label: 'Maillot (devant)' },
    { key: 'MAILLOT_DOS', label: 'Maillot (dos)' },
    { key: 'MAILLOT_MANCHE', label: 'Maillot (manche)' },
    { key: 'BALLON', label: 'Ballon' },
    { key: 'TAPIS_TOUCHE', label: 'Tapis de touche' } ] },
  { titre: 'Application et visuels', items: [
    { key: 'LOGO_VISUELS', label: 'Logo sur les images (calendrier, matchs)' },
    { key: 'LOGO_PDF', label: 'Logo sur les PDF' },
    { key: 'PAGE_COMPETITION', label: 'Page de la compétition' } ] },
  { titre: 'Événement', items: [
    { key: 'ANNONCE_MICRO', label: 'Annonce au micro' },
    { key: 'STAND', label: 'Stand' },
    { key: 'REMISE_TROPHEE', label: 'Remise de trophée' } ] }
];

const TOUS_EMPLACEMENTS = GROUPES_EMPLACEMENTS.flatMap(g => g.items);

const MODES: { key: ModePaiementSponsor; label: string }[] = [
  { key: 'ESPECES', label: 'Espèces' }, { key: 'MOBILE_MONEY', label: 'Mobile Money' },
  { key: 'VIREMENT', label: 'Virement' }, { key: 'CHEQUE', label: 'Chèque' }, { key: 'AUTRE', label: 'Autre' }
];

const STATUTS: Record<StatutSponsor, string> = {
  PROMIS: 'Promis', PARTIEL: 'Partiel', PAYE: 'Payé', ANNULE: 'Annulé'
};

@Component({
  selector:    'app-tab-sponsors',
  standalone:  true,
  imports:     [CommonModule, FormsModule, MatIconModule],
  templateUrl: './tab-sponsors.component.html',
  styleUrls:   ['./tab-sponsors.component.scss']
})
export class TabSponsorsComponent implements OnInit {
  @Input() competition!: { id: number };

  private api = inject(SponsoringApiService);

  readonly niveaux = NIVEAUX;
  readonly groupes = GROUPES_EMPLACEMENTS;
  readonly modes   = MODES;

  recap        = signal<SponsoringRecapDTO | null>(null);
  entreprises  = signal<EntrepriseChoixDTO[]>([]);
  loading      = signal(true);
  saving       = signal(false);
  erreur       = signal<string | null>(null);
  form         = signal<FormSponsor | null>(null);
  ouvert       = signal<number | null>(null);
  versement: FormVersement = this.versementVide();

  ngOnInit(): void {
    this.charger();
    this.api.entreprises(this.competition.id).subscribe({
      next: l => this.entreprises.set(l),
      error: () => this.entreprises.set([])
    });
  }

  private charger(): void {
    this.loading.set(true);
    this.api.recap(this.competition.id).subscribe({
      next: r => { this.recap.set(r); this.loading.set(false); },
      error: () => { this.erreur.set('Impossible de charger les sponsors.'); this.loading.set(false); }
    });
  }

  /** Remplace un sponsor dans le récapitulatif (les totaux sont recalculés en rechargeant). */
  private apresChangement(): void { this.charger(); }

  // ── Libellés ──────────────────────────────────────────────
  labelNiveau(n: NiveauSponsor): string { return NIVEAUX.find(x => x.key === n)?.label ?? n; }
  labelEmplacement(e: EmplacementSponsor): string { return TOUS_EMPLACEMENTS.find(x => x.key === e)?.label ?? e; }
  labelMode(m: ModePaiementSponsor): string { return MODES.find(x => x.key === m)?.label ?? m; }
  labelStatut(s: StatutSponsor): string { return STATUTS[s]; }

  pourcentageVerse(): number {
    const r = this.recap();
    return r && r.totalConvenu > 0 ? Math.min(100, Math.round(r.totalVerse * 100 / r.totalConvenu)) : 0;
  }

  /** « 1 250 000 FCFA » */
  montant(n: number | null | undefined): string {
    return (n ?? 0).toLocaleString('fr-FR') + ' ' + (this.recap()?.devise ?? 'FCFA');
  }

  installes(s: SponsorDTO): string {
    const stade = s.emplacements;
    return stade.length ? `${stade.filter(e => e.installe).length}/${stade.length} en place` : '';
  }

  // ── Formulaire sponsor ────────────────────────────────────
  ouvrirNouveau(): void {
    this.erreur.set(null);
    this.form.set({
      id: null, entrepriseId: null, nom: '', logoUrl: '', niveau: 'PARTENAIRE', montantConvenu: 0,
      annule: false, notes: '',
      // Par défaut : logo sur les visuels et PDF, c'est ce qu'un sponsor attend au minimum
      emplacements: TOUS_EMPLACEMENTS.map(e => ({
        type: e.key, actif: e.key === 'LOGO_VISUELS' || e.key === 'LOGO_PDF', quantite: 1, detail: ''
      }))
    });
  }

  ouvrirEdition(s: SponsorDTO): void {
    this.erreur.set(null);
    this.form.set({
      id: s.id, entrepriseId: s.entrepriseId ?? null, nom: s.entrepriseId ? '' : s.nom,
      logoUrl: s.logoUrl && !s.entrepriseId ? s.logoUrl : '', niveau: s.niveau,
      montantConvenu: s.montantConvenu, annule: s.annule, notes: s.notes ?? '',
      emplacements: TOUS_EMPLACEMENTS.map(e => {
        const ex = s.emplacements.find(x => x.type === e.key);
        return { type: e.key, actif: !!ex, quantite: ex?.quantite ?? 1, detail: ex?.detail ?? '' };
      })
    });
  }

  fermerForm(): void { this.form.set(null); }

  ligne(f: FormSponsor, key: EmplacementSponsor): LigneEmplacement {
    return f.emplacements.find(l => l.type === key)!;
  }

  enregistrer(): void {
    const f = this.form();
    if (!f || this.saving()) return;
    if (!f.entrepriseId && !f.nom.trim()) {
      this.erreur.set('Choisis une entreprise de l\'application ou saisis le nom du sponsor.');
      return;
    }
    const dto = {
      entrepriseId: f.entrepriseId,
      nom: f.nom.trim() || null,
      logoUrl: f.logoUrl.trim() || null,
      niveau: f.niveau,
      montantConvenu: Number(f.montantConvenu) || 0,
      annule: f.annule,
      notes: f.notes.trim() || null,
      emplacements: f.emplacements.filter(l => l.actif)
        .map(l => ({ type: l.type, quantite: Math.max(1, Number(l.quantite) || 1), detail: l.detail.trim() || null }))
    };
    this.saving.set(true);
    const req = f.id
      ? this.api.modifier(this.competition.id, f.id, dto)
      : this.api.creer(this.competition.id, dto);
    req.subscribe({
      next: () => { this.saving.set(false); this.form.set(null); this.erreur.set(null); this.apresChangement(); },
      error: e => { this.saving.set(false); this.erreur.set(e?.error?.message ?? 'Enregistrement impossible.'); }
    });
  }

  supprimer(s: SponsorDTO): void {
    if (!confirm(`Supprimer le sponsor « ${s.nom} » et ses versements ?`)) return;
    this.api.supprimer(this.competition.id, s.id).subscribe({
      next: () => this.apresChangement(),
      error: () => this.erreur.set('Suppression impossible.')
    });
  }

  // ── Détail d'un sponsor : versements et installation ──────
  basculer(s: SponsorDTO): void {
    this.ouvert.set(this.ouvert() === s.id ? null : s.id);
    this.versement = this.versementVide();
  }

  private versementVide(): FormVersement {
    return { montant: null, date: new Date().toISOString().slice(0, 10), mode: 'ESPECES', commentaire: '' };
  }

  ajouterVersement(s: SponsorDTO): void {
    if (!this.versement.montant || this.versement.montant <= 0) {
      this.erreur.set('Saisis un montant de versement positif.');
      return;
    }
    this.api.ajouterVersement(this.competition.id, s.id, {
      montant: Number(this.versement.montant), date: this.versement.date || null,
      mode: this.versement.mode, commentaire: this.versement.commentaire.trim() || null
    }).subscribe({
      next: () => { this.erreur.set(null); this.versement = this.versementVide(); this.apresChangement(); },
      error: e => this.erreur.set(e?.error?.message ?? 'Versement impossible.')
    });
  }

  supprimerVersement(s: SponsorDTO, versementId: number): void {
    if (!confirm('Supprimer ce versement ?')) return;
    this.api.supprimerVersement(this.competition.id, s.id, versementId).subscribe({
      next: () => this.apresChangement(),
      error: () => this.erreur.set('Suppression impossible.')
    });
  }

  basculerInstalle(s: SponsorDTO, empId: number, installe: boolean): void {
    this.api.marquerInstalle(this.competition.id, s.id, empId, installe).subscribe({
      next: () => this.apresChangement(),
      error: () => this.erreur.set('Mise à jour impossible.')
    });
  }
}
