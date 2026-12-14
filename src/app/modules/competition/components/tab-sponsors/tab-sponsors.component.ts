import { Component, HostListener, Input, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import {
  CibleSponsoring, EmplacementSponsor, EntrepriseChoixDTO, ModePaiementSponsor, NiveauSponsor, SponsorDTO,
  SponsoringApiService, SponsoringRecapDTO, StatutSponsor
} from '../../../../core/services/competition/sponsoring-api.service';
import { AssociationApiService, NiveauAdhesionDTO } from '../../../../core/services/association-api.service';

interface LigneEmplacement { type: EmplacementSponsor; actif: boolean; quantite: number; detail: string; }

interface FormSponsor {
  id: number | null;
  /** « app » : une entreprise déjà dans l'application ; « libre » : nom et logo saisis à la main. */
  source: 'app' | 'libre';
  entrepriseId: number | null;
  nom: string;
  logoUrl: string;
  niveau: NiveauSponsor;
  montantConvenu: number;
  annule: boolean;
  notes: string;
  emplacements: LigneEmplacement[];
  /** Avantages offerts aux porteurs de carte (sponsors d'un 2-0). */
  offres: { description: string; niveauMinId: number | null }[];
}

interface FormVersement { montant: number | null; date: string; mode: ModePaiementSponsor; commentaire: string; }

const NIVEAUX: { key: NiveauSponsor; label: string; aide: string }[] = [
  { key: 'TITRE',      label: 'Titre',      aide: 'Son nom accompagne celui de la compétition' },
  { key: 'OR',         label: 'Or',         aide: 'Grand logo partout' },
  { key: 'ARGENT',     label: 'Argent',     aide: 'Logo de taille moyenne' },
  { key: 'BRONZE',     label: 'Bronze',     aide: 'Petit logo' },
  { key: 'PARTENAIRE', label: 'Partenaire', aide: 'Soutien, logo discret' }
];

/** mode : emplacement propre aux compétitions ou aux 2-0 ; absent : valable partout. */
interface InfoEmplacement { key: EmplacementSponsor; label: string; icone: string; mode?: 'competition' | 'groupe'; }

const GROUPES_EMPLACEMENTS: { titre: string; icone: string; items: InfoEmplacement[] }[] = [
  { titre: 'Au stade', icone: 'stadium', items: [
    { key: 'BANDEROLE_STADE',      label: 'Banderole',               icone: 'flag' },
    { key: 'PANNEAU_BORD_TERRAIN', label: 'Panneau bord de terrain', icone: 'view_day' },
    { key: 'ARCHE_ENTREE',         label: 'Arche d\'entrée',         icone: 'door_front' },
    { key: 'FOND_ZONE_MIXTE',      label: 'Fond de zone mixte',      icone: 'photo_camera' },
    { key: 'MAILLOT_DEVANT',       label: 'Maillot (devant)',        icone: 'checkroom' },
    { key: 'MAILLOT_DOS',          label: 'Maillot (dos)',           icone: 'checkroom' },
    { key: 'MAILLOT_MANCHE',       label: 'Maillot (manche)',        icone: 'checkroom' },
    { key: 'BALLON',               label: 'Ballon',                  icone: 'sports_soccer' },
    { key: 'TAPIS_TOUCHE',         label: 'Tapis de touche',         icone: 'landscape' } ] },
  { titre: 'Application et visuels', icone: 'smartphone', items: [
    { key: 'LOGO_VISUELS',     label: 'Logo sur les images',      icone: 'image',          mode: 'competition' },
    { key: 'LOGO_PDF',         label: 'Logo sur les PDF',         icone: 'picture_as_pdf', mode: 'competition' },
    { key: 'PAGE_COMPETITION', label: 'Page de la compétition',   icone: 'public',         mode: 'competition' },
    { key: 'LOGO_CARTE',       label: 'Logo sur les cartes',      icone: 'badge',          mode: 'groupe' },
    { key: 'PAGE_ASSOCIATION', label: 'Page de l\'association',  icone: 'public',         mode: 'groupe' } ] },
  { titre: 'Événement', icone: 'celebration', items: [
    { key: 'ANNONCE_MICRO',  label: 'Annonce au micro',   icone: 'campaign' },
    { key: 'STAND',          label: 'Stand',              icone: 'storefront' },
    { key: 'REMISE_TROPHEE', label: 'Remise de trophée',  icone: 'emoji_events' } ] }
];

const TOUS_EMPLACEMENTS = GROUPES_EMPLACEMENTS.flatMap(g => g.items);

const MODES: { key: ModePaiementSponsor; label: string; icone: string }[] = [
  { key: 'ESPECES',      label: 'Espèces',      icone: 'payments' },
  { key: 'MOBILE_MONEY', label: 'Mobile Money', icone: 'smartphone' },
  { key: 'VIREMENT',     label: 'Virement',     icone: 'account_balance' },
  { key: 'CHEQUE',       label: 'Chèque',       icone: 'receipt_long' },
  { key: 'AUTRE',        label: 'Autre',        icone: 'more_horiz' }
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
  /** Sponsors d'une compétition... */
  @Input() competition?: { id: number };
  /** ... ou sponsors d'un 2-0 : les deux jeux de sponsors sont distincts. */
  @Input() groupeId?: number;

  private api = inject(SponsoringApiService);
  private assoApi = inject(AssociationApiService);

  get modeGroupe(): boolean { return this.groupeId != null; }

  get cible(): CibleSponsoring {
    return this.groupeId != null ? { groupeId: this.groupeId } : { competitionId: this.competition!.id };
  }

  readonly niveaux = NIVEAUX;
  readonly modes   = MODES;

  /** Niveaux de carte du 2-0, pour réserver une offre à partir d'un niveau. */
  niveauxAdhesion = signal<NiveauAdhesionDTO[]>([]);
  recap        = signal<SponsoringRecapDTO | null>(null);
  entreprises  = signal<EntrepriseChoixDTO[]>([]);
  loading      = signal(true);
  saving       = signal(false);
  erreur       = signal<string | null>(null);
  erreurForm   = signal<string | null>(null);
  form         = signal<FormSponsor | null>(null);
  ouvert       = signal<number | null>(null);
  versementPour = signal<SponsorDTO | null>(null);
  versement: FormVersement = this.versementVide();

  /** Groupes d'emplacements proposés : ceux qui concernent une compétition, ou ceux d'un 2-0. */
  get groupes() {
    const mode = this.modeGroupe ? 'groupe' : 'competition';
    return GROUPES_EMPLACEMENTS
      .map(g => ({ ...g, items: g.items.filter(i => !i.mode || i.mode === mode) }))
      .filter(g => g.items.length);
  }

  private emplacementsDuMode(): InfoEmplacement[] { return this.groupes.flatMap(g => g.items); }

  /** Emplacements cochés par défaut : ce qu'un sponsor attend au minimum. */
  private get actifsParDefaut(): EmplacementSponsor[] {
    return this.modeGroupe ? ['LOGO_CARTE', 'PAGE_ASSOCIATION'] : ['LOGO_VISUELS', 'LOGO_PDF'];
  }

  ngOnInit(): void {
    this.charger();
    if (this.modeGroupe) {
      this.assoApi.niveaux(this.groupeId!).subscribe({ next: n => this.niveauxAdhesion.set(n), error: () => {} });
    }
    this.api.entreprises(this.cible).subscribe({
      next: l => this.entreprises.set(l),
      error: () => this.entreprises.set([])
    });
  }

  @HostListener('document:keydown.escape')
  fermerTout(): void {
    if (this.versementPour()) this.fermerVersement();
    else if (this.form()) this.fermerForm();
  }

  private charger(): void {
    this.loading.set(true);
    this.api.recap(this.cible).subscribe({
      next: r => { this.recap.set(r); this.loading.set(false); },
      error: () => { this.erreur.set('Impossible de charger les sponsors.'); this.loading.set(false); }
    });
  }

  // ── Libellés ──────────────────────────────────────────────
  labelNiveau(n: NiveauSponsor): string { return NIVEAUX.find(x => x.key === n)?.label ?? n; }
  infoEmplacement(e: EmplacementSponsor): InfoEmplacement {
    return TOUS_EMPLACEMENTS.find(x => x.key === e) ?? { key: e, label: e, icone: 'label' };
  }
  labelMode(m: ModePaiementSponsor): string { return MODES.find(x => x.key === m)?.label ?? m; }
  labelStatut(s: StatutSponsor): string { return STATUTS[s]; }

  /** « 1 250 000 FCFA » */
  montant(n: number | null | undefined): string {
    return (n ?? 0).toLocaleString('fr-FR') + ' ' + (this.recap()?.devise ?? 'FCFA');
  }

  pourcentage(verse: number, convenu: number): number {
    return convenu > 0 ? Math.min(100, Math.round(verse * 100 / convenu)) : 0;
  }

  pourcentageTotal(): number {
    const r = this.recap();
    return r ? this.pourcentage(r.totalVerse, r.totalConvenu) : 0;
  }

  nbInstalles(s: SponsorDTO): number { return s.emplacements.filter(e => e.installe).length; }

  /** Les premiers emplacements sont montrés sur la carte, le reste est résumé en « +n ». */
  apercu(s: SponsorDTO) { return s.emplacements.slice(0, 4); }

  logoEntreprise(id: number | null): string | null {
    return this.entreprises().find(e => e.id === id)?.logoUrl ?? null;
  }

  /** Logo montré dans le formulaire : celui de l'entreprise choisie, ou l'adresse saisie. */
  logoApercu(f: FormSponsor): string | null {
    return f.source === 'app' ? this.logoEntreprise(f.entrepriseId) : (f.logoUrl.trim() || null);
  }

  // ── Formulaire sponsor ────────────────────────────────────
  ouvrirNouveau(): void {
    this.erreurForm.set(null);
    this.form.set({
      id: null, source: this.entreprises().length ? 'app' : 'libre', entrepriseId: null, nom: '', logoUrl: '',
      niveau: 'PARTENAIRE', montantConvenu: 0, annule: false, notes: '', offres: [],
      emplacements: this.emplacementsDuMode().map(e => ({
        type: e.key, actif: this.actifsParDefaut.includes(e.key), quantite: 1, detail: ''
      }))
    });
  }

  ouvrirEdition(s: SponsorDTO): void {
    this.erreurForm.set(null);
    this.form.set({
      id: s.id, source: s.entrepriseId ? 'app' : 'libre', entrepriseId: s.entrepriseId ?? null,
      nom: s.entrepriseId ? '' : s.nom, logoUrl: s.logoUrl && !s.entrepriseId ? s.logoUrl : '', niveau: s.niveau,
      montantConvenu: s.montantConvenu, annule: s.annule, notes: s.notes ?? '',
      offres: s.offres.map(o => ({ description: o.description, niveauMinId: o.niveauMinId ?? null })),
      emplacements: this.emplacementsDuMode().map(e => {
        const ex = s.emplacements.find(x => x.type === e.key);
        return { type: e.key, actif: !!ex, quantite: ex?.quantite ?? 1, detail: ex?.detail ?? '' };
      })
    });
  }

  fermerForm(): void { this.form.set(null); }

  ligne(f: FormSponsor, key: EmplacementSponsor): LigneEmplacement {
    return f.emplacements.find(l => l.type === key)!;
  }

  basculerEmplacement(f: FormSponsor, key: EmplacementSponsor): void {
    const l = this.ligne(f, key);
    l.actif = !l.actif;
  }

  ajouterOffre(f: FormSponsor): void { f.offres.push({ description: '', niveauMinId: null }); }

  retirerOffre(f: FormSponsor, i: number): void { f.offres.splice(i, 1); }

  nbChoisis(f: FormSponsor): number { return f.emplacements.filter(l => l.actif).length; }

  nbChoisisGroupe(f: FormSponsor, g: { items: InfoEmplacement[] }): number {
    return g.items.filter(i => this.ligne(f, i.key).actif).length;
  }

  enregistrer(): void {
    const f = this.form();
    if (!f || this.saving()) return;
    if (f.source === 'app' && !f.entrepriseId) {
      this.erreurForm.set('Choisis une entreprise dans la liste, ou passe en « Saisie libre ».');
      return;
    }
    if (f.source === 'libre' && !f.nom.trim()) {
      this.erreurForm.set('Saisis le nom du sponsor.');
      return;
    }
    const dto = {
      entrepriseId: f.source === 'app' ? f.entrepriseId : null,
      nom: f.source === 'libre' ? f.nom.trim() : null,
      logoUrl: f.source === 'libre' ? (f.logoUrl.trim() || null) : null,
      niveau: f.niveau,
      montantConvenu: Number(f.montantConvenu) || 0,
      annule: f.annule,
      notes: f.notes.trim() || null,
      emplacements: f.emplacements.filter(l => l.actif)
        .map(l => ({ type: l.type, quantite: Math.max(1, Number(l.quantite) || 1), detail: l.detail.trim() || null })),
      offres: this.modeGroupe
        ? f.offres.filter(o => o.description.trim())
            .map(o => ({ description: o.description.trim(), niveauMinId: o.niveauMinId }))
        : undefined
    };
    this.saving.set(true);
    const req = f.id
      ? this.api.modifier(this.cible, f.id, dto)
      : this.api.creer(this.cible, dto);
    req.subscribe({
      next: () => { this.saving.set(false); this.form.set(null); this.erreurForm.set(null); this.charger(); },
      error: e => { this.saving.set(false); this.erreurForm.set(e?.error?.message ?? 'Enregistrement impossible.'); }
    });
  }

  supprimer(s: SponsorDTO): void {
    if (!confirm(`Supprimer le sponsor « ${s.nom} » et ses versements ?`)) return;
    this.api.supprimer(this.cible, s.id).subscribe({
      next: () => this.charger(),
      error: () => this.erreur.set('Suppression impossible.')
    });
  }

  basculer(s: SponsorDTO): void { this.ouvert.set(this.ouvert() === s.id ? null : s.id); }

  // ── Versements ────────────────────────────────────────────
  private versementVide(): FormVersement {
    return { montant: null, date: new Date().toISOString().slice(0, 10), mode: 'ESPECES', commentaire: '' };
  }

  ouvrirVersement(s: SponsorDTO): void {
    this.erreurForm.set(null);
    this.versement = this.versementVide();
    this.versementPour.set(s);
  }

  fermerVersement(): void { this.versementPour.set(null); }

  /** Raccourcis : le solde restant, ou la moitié de ce qui reste dû. */
  remplir(s: SponsorDTO, part: 'solde' | 'moitie'): void {
    this.versement.montant = part === 'solde' ? s.reste : Math.round(s.reste / 2);
  }

  enregistrerVersement(): void {
    const s = this.versementPour();
    if (!s || this.saving()) return;
    if (!this.versement.montant || this.versement.montant <= 0) {
      this.erreurForm.set('Saisis un montant positif.');
      return;
    }
    this.saving.set(true);
    this.api.ajouterVersement(this.cible, s.id, {
      montant: Number(this.versement.montant), date: this.versement.date || null,
      mode: this.versement.mode, commentaire: this.versement.commentaire.trim() || null
    }).subscribe({
      next: () => {
        this.saving.set(false);
        this.versementPour.set(null);
        this.ouvert.set(s.id);
        this.charger();
      },
      error: e => { this.saving.set(false); this.erreurForm.set(e?.error?.message ?? 'Versement impossible.'); }
    });
  }

  supprimerVersement(s: SponsorDTO, versementId: number): void {
    if (!confirm('Supprimer ce versement ?')) return;
    this.api.supprimerVersement(this.cible, s.id, versementId).subscribe({
      next: () => this.charger(),
      error: () => this.erreur.set('Suppression impossible.')
    });
  }

  basculerInstalle(s: SponsorDTO, empId: number, installe: boolean): void {
    this.api.marquerInstalle(this.cible, s.id, empId, installe).subscribe({
      next: () => this.charger(),
      error: () => this.erreur.set('Mise à jour impossible.')
    });
  }
}
