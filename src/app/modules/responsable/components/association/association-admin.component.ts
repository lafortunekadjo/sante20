import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { GroupeService } from '../../../../core/services/groupe.service';
import {
  AdherentDTO, AssociationApiService, AssociationConfigDTO, AssociationRecapDTO, CarteDTO, EvenementAdminDTO, MembreChoixDTO,
  DesignCarte, NiveauAdhesionDTO, QgDTO, StatutCarteEffectif, VitrineDTO
} from '../../../../core/services/association-api.service';
import { ModePaiementSponsor } from '../../../../core/services/competition/sponsoring-api.service';
import { TabSponsorsComponent } from '../../../competition/components/tab-sponsors/tab-sponsors.component';
import { AssociationGalerieComponent } from './association-galerie.component';
import { AssociationDemandesComponent } from './association-demandes.component';

type Onglet = 'apercu' | 'niveaux' | 'adherents' | 'demandes' | 'sponsors' | 'design' | 'vitrine' | 'galerie' | 'qg';

interface FormNiveau {
  id: number | null; nom: string; description: string; prix: number; dureeMois: number; couleur: string;
  actif: boolean; avantages: string[];
}

interface FormAdherent {
  id: number | null; nom: string; prenom: string; telephone: string; email: string; notes: string;
  membreId: number | null; actif: boolean;
}

const COULEURS = ['#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#0d9488', '#475569', '#111827'];

const COULEURS_ASSO = ['#2563eb', '#1d4ed8', '#7c3aed', '#be185d', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#0f766e', '#0f172a'];

const DESIGNS: { key: DesignCarte; label: string; texte: string }[] = [
  { key: 'CLASSIQUE', label: 'Classique', texte: 'Fond clair, bandeau aux couleurs de l\'association' },
  { key: 'MODERNE',   label: 'Moderne',   texte: 'Dégradé de la couleur de l\'association' },
  { key: 'PREMIUM',   label: 'Premium',   texte: 'Fond sombre et filet métallique du niveau' },
  { key: 'SPORTIF',   label: 'Sportif',   texte: 'Rayures façon maillot' }
];

const STATUTS: Record<StatutCarteEffectif, { label: string; classe: string }> = {
  VALIDE:     { label: 'Valide',        classe: 'ok' },
  NON_REGLEE: { label: 'À régler',      classe: 'attente' },
  EXPIREE:    { label: 'Expirée',       classe: 'neutre' },
  A_VENIR:    { label: 'À venir',       classe: 'info' },
  SUSPENDUE:  { label: 'Suspendue',     classe: 'attente' },
  ANNULEE:    { label: 'Annulée',       classe: 'danger' }
};

const MODES: { key: ModePaiementSponsor; label: string; icone: string }[] = [
  { key: 'ESPECES',      label: 'Espèces',      icone: 'payments' },
  { key: 'MOBILE_MONEY', label: 'Mobile Money', icone: 'smartphone' },
  { key: 'VIREMENT',     label: 'Virement',     icone: 'account_balance' },
  { key: 'CHEQUE',       label: 'Chèque',       icone: 'receipt_long' },
  { key: 'AUTRE',        label: 'Autre',        icone: 'more_horiz' }
];

@Component({
  selector:    'app-association-admin',
  standalone:  true,
  imports:     [CommonModule, FormsModule, MatIconModule, TabSponsorsComponent, AssociationGalerieComponent, AssociationDemandesComponent],
  templateUrl: './association-admin.component.html',
  styleUrls:   ['./association-admin.component.scss']
})
export class AssociationAdminComponent implements OnInit {

  private api = inject(AssociationApiService);
  private groupeService = inject(GroupeService);

  readonly couleurs = COULEURS;
  readonly couleursAsso = COULEURS_ASSO;
  readonly designs = DESIGNS;
  readonly modes = MODES;
  readonly onglets: { key: Onglet; label: string; icone: string }[] = [
    { key: 'apercu',    label: 'Aperçu',     icone: 'dashboard' },
    { key: 'niveaux',   label: 'Niveaux',    icone: 'workspace_premium' },
    { key: 'adherents', label: 'Adhérents',  icone: 'badge' },
    { key: 'demandes',  label: 'Demandes',   icone: 'how_to_reg' },
    { key: 'sponsors',  label: 'Sponsors',   icone: 'handshake' },
    { key: 'design',    label: 'Cartes',     icone: 'palette' },
    { key: 'vitrine',   label: 'Vitrine',    icone: 'storefront' },
    { key: 'galerie',   label: 'Galerie',    icone: 'photo_library' },
    { key: 'qg',        label: 'QG',         icone: 'location_on' }
  ];

  groupeId = signal<number | null>(null);
  onglet = signal<Onglet>('apercu');
  config = signal<AssociationConfigDTO | null>(null);
  recap = signal<AssociationRecapDTO | null>(null);
  niveaux = signal<NiveauAdhesionDTO[]>([]);
  adherents = signal<AdherentDTO[]>([]);
  membres = signal<MembreChoixDTO[]>([]);
  loading = signal(true);
  saving = signal(false);
  erreur = signal<string | null>(null);
  erreurForm = signal<string | null>(null);
  info = signal<string | null>(null);
  recherche = '';

  formNiveau = signal<FormNiveau | null>(null);
  formAdh = signal<FormAdherent | null>(null);
  adherentOuvert = signal<AdherentDTO | null>(null);

  // carte : émission, paiement
  emissionNiveauId: number | null = null;
  emissionDate = '';
  paiement = { montant: null as number | null, date: this.aujourdhui(), mode: 'ESPECES' as ModePaiementSponsor, commentaire: '' };

  qg: QgDTO = {};
  vitrine: VitrineDTO = { matchs: true, resultats: true, evenements: true };
  evenements = signal<EvenementAdminDTO[]>([]);
  presentation = '';
  couverture = '';
  couleurAsso = '';
  designCarte: DesignCarte = 'MODERNE';
  apercus = signal<Partial<Record<DesignCarte, string>>>({});
  apercuEnCours = signal(false);
  private versionCarte = Date.now();

  ngOnInit(): void {
    this.groupeService.getGroupeConn().subscribe({
      next: g => { this.groupeId.set(g.id); this.chargerTout(); },
      error: () => { this.erreur.set('Impossible de retrouver ton groupe.'); this.loading.set(false); }
    });
  }

  @HostListener('document:keydown.escape')
  fermer(): void {
    if (this.formNiveau()) this.formNiveau.set(null);
    else if (this.formAdh()) this.formAdh.set(null);
    else if (this.adherentOuvert()) this.adherentOuvert.set(null);
  }

  private get g(): number { return this.groupeId()!; }

  private aujourdhui(): string { return new Date().toISOString().slice(0, 10); }

  private msg(e: any, defaut: string): string { return e?.error?.message ?? defaut; }

  // ── Chargement ────────────────────────────────────────────
  chargerTout(): void {
    this.loading.set(true);
    this.api.config(this.g).subscribe({
      next: c => {
        this.config.set(c);
        this.qg = { ...c.qg };
        this.vitrine = { ...c.vitrine };
        this.presentation = c.presentation ?? '';
        this.couverture = c.couvertureUrl ?? '';
        this.couleurAsso = c.couleurAssociation ?? '';
        this.designCarte = c.designCarte ?? 'MODERNE';
        this.loading.set(false);
        if (c.active) this.chargerDonnees();
      },
      error: e => { this.erreur.set(this.msg(e, 'Chargement impossible.')); this.loading.set(false); }
    });
  }

  private chargerDonnees(): void {
    this.api.recap(this.g).subscribe(r => this.recap.set(r));
    this.api.niveaux(this.g).subscribe(n => this.niveaux.set(n));
    this.api.evenements(this.g).subscribe({ next: e => this.evenements.set(e), error: () => this.evenements.set([]) });
    this.chargerAdherents();
    this.api.membres(this.g).subscribe({ next: m => this.membres.set(m), error: () => this.membres.set([]) });
  }

  chargerAdherents(): void {
    this.api.adherents(this.g, this.recherche.trim() || undefined).subscribe(a => this.adherents.set(a));
  }

  private rafraichir(): void {
    this.versionAffiche.update(v => v + 1);
    this.afficheIndisponible.set(false);
    this.api.recap(this.g).subscribe(r => this.recap.set(r));
    this.api.niveaux(this.g).subscribe(n => this.niveaux.set(n));
    this.chargerAdherents();
  }

  // ── Activation et QG ──────────────────────────────────────
  basculerActivation(active: boolean): void {
    if (!active && !confirm('Désactiver l\'association ? Les cartes ne seront plus vérifiables et la page publique disparaîtra. Les données sont conservées.')) return;
    this.saving.set(true);
    this.api.modifierConfig(this.g, { active }).subscribe({
      next: c => {
        this.saving.set(false);
        this.config.set(c);
        if (c.active) this.chargerDonnees();
      },
      error: e => { this.saving.set(false); this.erreur.set(this.msg(e, 'Modification impossible.')); }
    });
  }

  enregistrerQg(): void {
    this.saving.set(true);
    this.api.modifierConfig(this.g, { presentation: this.presentation, qg: this.qg, couvertureUrl: this.couverture }).subscribe({
      next: c => { this.saving.set(false); this.config.set(c); this.annoncer('QG enregistré.'); },
      error: e => { this.saving.set(false); this.erreur.set(this.msg(e, 'Enregistrement impossible.')); }
    });
  }

  // ── Design des cartes ─────────────────────────────────────
  choisirOnglet(o: Onglet): void {
    this.onglet.set(o);
    if (o === 'design') this.chargerApercus();
  }

  choisirCouleurAsso(c: string): void { this.couleurAsso = c; this.chargerApercus(); }

  /** Les quatre designs avec la couleur du moment, sur une vraie carte de l'association (premier adhérent, premier niveau). */
  chargerApercus(): void {
    if (!this.config()?.active) return;
    this.apercuEnCours.set(true);
    const exemple = this.adherents().find(a => a.carte) ?? null;
    let restants = this.designs.length;
    const anciens = Object.values(this.apercus());
    for (const d of this.designs) {
      this.api.apercuCarte(this.g, d.key, this.couleurAsso || null, exemple?.id ?? null, exemple?.carte?.niveauId ?? null).subscribe({
        next: blob => {
          this.apercus.update(m => ({ ...m, [d.key]: URL.createObjectURL(blob) }));
          if (--restants === 0) { this.apercuEnCours.set(false); anciens.forEach(u => u && URL.revokeObjectURL(u)); }
        },
        error: () => { if (--restants === 0) this.apercuEnCours.set(false); }
      });
    }
  }

  enregistrerDesign(): void {
    this.saving.set(true);
    this.api.modifierConfig(this.g, { couleurAssociation: this.couleurAsso, designCarte: this.designCarte }).subscribe({
      next: c => {
        this.saving.set(false); this.config.set(c);
        this.versionCarte = Date.now();
        this.annoncer('Design des cartes enregistré : toutes les cartes l\'adoptent.');
      },
      error: e => { this.saving.set(false); this.erreur.set(this.msg(e, 'Enregistrement impossible.')); }
    });
  }

  // ── Photo de l'adhérent ───────────────────────────────────
  envoyerPhoto(a: AdherentDTO, ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const fichier = input.files?.[0];
    input.value = '';
    if (!fichier) return;
    if (!fichier.type.startsWith('image/')) { this.erreurForm.set('Choisis une image (JPG, PNG…).'); return; }
    if (fichier.size > 8 * 1024 * 1024) { this.erreurForm.set('Photo trop lourde : 8 Mo maximum.'); return; }
    this.saving.set(true);
    this.api.televerserPhoto(this.g, a.id, fichier).subscribe({
      next: r => { this.saving.set(false); this.erreurForm.set(null); this.versionCarte = Date.now(); this.maj(r); this.annoncer('Photo enregistrée.'); },
      error: e => { this.saving.set(false); this.erreurForm.set(this.msg(e, 'Envoi de la photo impossible.')); }
    });
  }

  retirerPhoto(a: AdherentDTO): void {
    this.api.retirerPhoto(this.g, a.id).subscribe({
      next: r => { this.versionCarte = Date.now(); this.maj(r); this.annoncer('Photo retirée.'); },
      error: e => this.erreurForm.set(this.msg(e, 'Retrait impossible.'))
    });
  }

  /** Chaque interrupteur s'applique tout de suite : pas de bouton « enregistrer » à oublier. */
  enregistrerVitrine(): void {
    this.api.modifierConfig(this.g, { vitrine: this.vitrine }).subscribe({
      next: c => { this.config.set(c); this.annoncer('Vitrine mise à jour.'); },
      error: e => this.erreur.set(this.msg(e, 'Enregistrement impossible.'))
    });
  }

  basculerEvenement(e: EvenementAdminDTO): void {
    this.api.publierEvenement(this.g, e.id, !e.publie).subscribe({
      next: l => { this.evenements.set(l); this.annoncer(e.publie ? 'Événement retiré de la vitrine.' : 'Événement publié sur la vitrine.'); },
      error: err => this.erreur.set(this.msg(err, 'Publication impossible.'))
    });
  }

  private annoncer(texte: string): void {
    this.info.set(texte);
    setTimeout(() => this.info.set(null), 3500);
  }

  // ── Niveaux ───────────────────────────────────────────────
  nouveauNiveau(): void {
    this.erreurForm.set(null);
    this.formNiveau.set({ id: null, nom: '', description: '', prix: 0, dureeMois: 12,
      couleur: COULEURS[this.niveaux().length % COULEURS.length], actif: true, avantages: [''] });
  }

  editerNiveau(n: NiveauAdhesionDTO): void {
    this.erreurForm.set(null);
    this.formNiveau.set({ id: n.id, nom: n.nom, description: n.description ?? '', prix: n.prix, dureeMois: n.dureeMois,
      couleur: n.couleur, actif: n.actif, avantages: n.avantages.length ? [...n.avantages] : [''] });
  }

  ajouterAvantage(f: FormNiveau): void { f.avantages.push(''); }
  retirerAvantage(f: FormNiveau, i: number): void { f.avantages.splice(i, 1); }
  suivi(i: number): number { return i; }

  enregistrerNiveau(): void {
    const f = this.formNiveau();
    if (!f || this.saving()) return;
    if (!f.nom.trim()) { this.erreurForm.set('Donne un nom au niveau.'); return; }
    const dto = { nom: f.nom.trim(), description: f.description.trim() || null, prix: Number(f.prix) || 0,
      dureeMois: Number(f.dureeMois) || 12, couleur: f.couleur, actif: f.actif,
      avantages: f.avantages.map(a => a.trim()).filter(a => a) };
    this.saving.set(true);
    const req = f.id ? this.api.modifierNiveau(this.g, f.id, dto) : this.api.creerNiveau(this.g, dto);
    req.subscribe({
      next: () => { this.saving.set(false); this.formNiveau.set(null); this.rafraichir(); },
      error: e => { this.saving.set(false); this.erreurForm.set(this.msg(e, 'Enregistrement impossible.')); }
    });
  }

  supprimerNiveau(n: NiveauAdhesionDTO): void {
    if (!confirm(`Supprimer le niveau « ${n.nom} » ?`)) return;
    this.api.supprimerNiveau(this.g, n.id).subscribe({
      next: () => this.rafraichir(),
      error: e => this.erreur.set(this.msg(e, 'Suppression impossible.'))
    });
  }

  duree(mois: number): string { return mois === 12 ? 'par an' : mois === 1 ? 'par mois' : `pour ${mois} mois`; }

  // ── Adhérents ─────────────────────────────────────────────
  nouvelAdherent(): void {
    this.erreurForm.set(null);
    this.adherentOuvert.set(null);
    this.formAdh.set({ id: null, nom: '', prenom: '', telephone: '', email: '', notes: '', membreId: null, actif: true });
  }

  ouvrirAdherent(a: AdherentDTO): void {
    this.erreurForm.set(null);
    this.formAdh.set({ id: a.id, nom: a.nom, prenom: a.prenom ?? '', telephone: a.telephone ?? '', email: a.email ?? '',
      notes: a.notes ?? '', membreId: a.membreId ?? null, actif: a.actif });
    this.adherentOuvert.set(a);
    this.emissionNiveauId = a.carte?.niveauId ?? this.niveaux().find(n => n.actif)?.id ?? null;
    this.emissionDate = '';
    this.paiement = { montant: null, date: this.aujourdhui(), mode: 'ESPECES', commentaire: '' };
  }

  fermerAdherent(): void { this.formAdh.set(null); this.adherentOuvert.set(null); }

  /** Lier un membre de l'effectif : ses coordonnées complètent la fiche si elle est vide. */
  choisirMembre(f: FormAdherent): void {
    const m = this.membres().find(x => x.id === f.membreId);
    if (!m) return;
    if (!f.nom.trim()) f.nom = m.nom;
    if (!f.prenom.trim()) f.prenom = m.prenom ?? '';
    if (!f.telephone.trim()) f.telephone = m.telephone ?? '';
    if (!f.email.trim()) f.email = m.email ?? '';
  }

  enregistrerAdherent(): void {
    const f = this.formAdh();
    if (!f || this.saving()) return;
    if (!f.nom.trim()) { this.erreurForm.set('Le nom est obligatoire.'); return; }
    const dto = { nom: f.nom.trim(), prenom: f.prenom.trim() || null, telephone: f.telephone.trim() || null,
      email: f.email.trim() || null, notes: f.notes.trim() || null, membreId: f.membreId, actif: f.actif };
    this.saving.set(true);
    const req = f.id ? this.api.modifierAdherent(this.g, f.id, dto) : this.api.creerAdherent(this.g, dto);
    req.subscribe({
      next: a => {
        this.saving.set(false);
        this.erreurForm.set(null);
        this.rafraichir();
        // un nouvel adhérent reste ouvert : on enchaîne sur l'émission de sa carte
        this.ouvrirAdherent(a);
      },
      error: e => { this.saving.set(false); this.erreurForm.set(this.msg(e, 'Enregistrement impossible.')); }
    });
  }

  supprimerAdherent(a: AdherentDTO): void {
    if (!confirm(`Supprimer ${a.nom} ${a.prenom ?? ''} ?`)) return;
    this.api.supprimerAdherent(this.g, a.id).subscribe({
      next: () => { this.fermerAdherent(); this.rafraichir(); },
      error: e => this.erreurForm.set(this.msg(e, 'Suppression impossible.'))
    });
  }

  private maj(a: AdherentDTO): void {
    this.adherentOuvert.set(a);
    this.adherents.update(l => l.map(x => x.id === a.id ? a : x));
    this.api.recap(this.g).subscribe(r => this.recap.set(r));
    this.api.niveaux(this.g).subscribe(n => this.niveaux.set(n));
  }

  // ── Carte et cotisation ───────────────────────────────────
  emettre(a: AdherentDTO): void {
    if (!this.emissionNiveauId || this.saving()) { this.erreurForm.set('Choisis un niveau.'); return; }
    this.saving.set(true);
    this.api.emettreCarte(this.g, a.id, this.emissionNiveauId, this.emissionDate || null).subscribe({
      next: r => { this.saving.set(false); this.erreurForm.set(null); this.maj(r); this.annoncer('Carte émise.'); },
      error: e => { this.saving.set(false); this.erreurForm.set(this.msg(e, 'Émission impossible.')); }
    });
  }

  statut(c: CarteDTO) { return STATUTS[c.statut]; }
  statutDe(a: AdherentDTO) { return a.carte ? STATUTS[a.carte.statut] : null; }

  // ── Relances ──────────────────────────────────────────────
  filtre = signal<'tous' | 'relancer' | 'valides' | 'sans'>('tous');

  /** À relancer : cotisation non réglée, carte expirée, ou carte valide qui expire dans 30 jours ou moins. */
  besoinRelance(a: AdherentDTO): boolean {
    const c = a.carte;
    if (!c || !a.actif) return false;
    if (c.statut === 'NON_REGLEE' || c.statut === 'EXPIREE') return true;
    return c.statut === 'VALIDE' && this.joursRestants(c) <= 30;
  }

  private joursRestants(c: CarteDTO): number {
    const fin = new Date(c.dateFin + 'T23:59:59');
    return Math.ceil((fin.getTime() - Date.now()) / 86_400_000);
  }

  nbFiltre(f: 'tous' | 'relancer' | 'valides' | 'sans'): number {
    return this.adherents().filter(a => this.correspond(a, f)).length;
  }

  private correspond(a: AdherentDTO, f: 'tous' | 'relancer' | 'valides' | 'sans'): boolean {
    switch (f) {
      case 'relancer': return this.besoinRelance(a);
      case 'valides':  return a.carte?.statut === 'VALIDE';
      case 'sans':     return !a.carte;
      default:         return true;
    }
  }

  adherentsAffiches(): AdherentDTO[] {
    return this.adherents().filter(a => this.correspond(a, this.filtre()));
  }

  /** Message de relance WhatsApp prêt à envoyer ; sans indicatif pays dans le numéro, l'utilisateur choisit le contact. */
  lienRelance(a: AdherentDTO): string {
    const c = a.carte!;
    const asso = this.config()?.groupeNom ?? 'notre association';
    const date = new Date(c.dateFin).toLocaleDateString('fr-FR');
    const bonjour = 'Bonjour ' + (a.prenom ?? a.nom) + ',';
    const corps = c.statut === 'NON_REGLEE'
      ? 'ta cotisation « ' + c.niveauNom + ' » de ' + asso + ' n\'est pas encore réglée (reste ' + this.montant(c.reste) + ').'
      : c.statut === 'EXPIREE'
        ? 'ta carte « ' + c.niveauNom + ' » de ' + asso + ' a expiré le ' + date + '. Veux-tu la renouveler ?'
        : 'ta carte « ' + c.niveauNom + ' » de ' + asso + ' expire le ' + date + '. Veux-tu la renouveler ?';
    const texte = bonjour + ' ' + corps + ' ' + this.lienAssociation();
    const chiffres = (a.telephone ?? '').replace(/\D/g, '').replace(/^00/, '');
    return (chiffres.length >= 10 ? 'https://wa.me/' + chiffres : 'https://wa.me/') + '?text=' + encodeURIComponent(texte);
  }

  remplirSolde(c: CarteDTO): void { this.paiement.montant = c.reste; }

  enregistrerPaiement(a: AdherentDTO): void {
    const c = a.carte;
    if (!c || this.saving()) return;
    if (!this.paiement.montant || this.paiement.montant <= 0) { this.erreurForm.set('Saisis un montant positif.'); return; }
    this.saving.set(true);
    this.api.ajouterPaiement(this.g, c.id, { montant: Number(this.paiement.montant), date: this.paiement.date || null,
      mode: this.paiement.mode, commentaire: this.paiement.commentaire.trim() || null }).subscribe({
      next: r => {
        this.saving.set(false);
        this.erreurForm.set(null);
        this.paiement = { montant: null, date: this.aujourdhui(), mode: 'ESPECES', commentaire: '' };
        this.maj(r);
      },
      error: e => { this.saving.set(false); this.erreurForm.set(this.msg(e, 'Paiement impossible.')); }
    });
  }

  supprimerPaiement(a: AdherentDTO, paiementId: number): void {
    if (!a.carte || !confirm('Supprimer ce règlement ?')) return;
    this.api.supprimerPaiement(this.g, a.carte.id, paiementId).subscribe({
      next: r => this.maj(r),
      error: e => this.erreurForm.set(this.msg(e, 'Suppression impossible.'))
    });
  }

  changerStatut(a: AdherentDTO, statut: 'ACTIVE' | 'SUSPENDUE' | 'ANNULEE'): void {
    if (!a.carte) return;
    if (statut === 'ANNULEE' && !confirm('Annuler cette carte ? Elle ne sera plus valable.')) return;
    this.api.changerStatut(this.g, a.carte.id, statut).subscribe({
      next: r => this.maj(r),
      error: e => this.erreurForm.set(this.msg(e, 'Changement impossible.'))
    });
  }

  // ── Partage ───────────────────────────────────────────────
  urlImage(a: AdherentDTO): string { return this.api.urlCarteImage(a.codeVerification) + '?v=' + this.versionCarte; }
  urlPdf(a: AdherentDTO): string { return this.api.urlCartePdf(a.codeVerification); }
  lienVerification(a: AdherentDTO): string { return `${location.origin}/verifier-adhesion/${a.codeVerification}`; }
  lienAssociation(): string { return `${location.origin}/association/${this.g}`; }

  async copier(texte: string, confirmation: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(texte);
      this.annoncer(confirmation);
    } catch {
      this.erreurForm.set('Copie impossible : sélectionne le lien et copie-le à la main.');
    }
  }

  /** Partage la carte en image (menu de partage du téléphone) ; à défaut, la télécharge. */
  async partagerCarte(a: AdherentDTO): Promise<void> {
    this.api.carteBlob(a.codeVerification).subscribe({
      next: async blob => {
        const fichier = new File([blob], `carte-${a.numero}.png`, { type: 'image/png' });
        const nav: any = navigator;
        if (nav.canShare?.({ files: [fichier] })) {
          try {
            await nav.share({ files: [fichier], title: 'Ma carte d\'adhérent', text: `Carte d'adhérent ${a.numero}` });
            return;
          } catch { /* partage annulé */ return; }
        }
        this.telechargerBlob(blob, fichier.name);
      },
      error: e => this.erreurForm.set(this.msg(e, 'Carte indisponible.'))
    });
  }

  telechargerCarte(a: AdherentDTO): void {
    this.api.carteBlob(a.codeVerification).subscribe({
      next: blob => this.telechargerBlob(blob, `carte-${a.numero}.png`),
      error: e => this.erreurForm.set(this.msg(e, 'Carte indisponible.'))
    });
  }

  private telechargerBlob(blob: Blob, nom: string): void {
    const url = URL.createObjectURL(blob);
    const el = document.createElement('a');
    el.href = url;
    el.download = nom;
    el.click();
    URL.revokeObjectURL(url);
  }

  lienWhatsApp(a: AdherentDTO): string {
    const t = `Ma carte d'adhérent ${this.config()?.groupeNom ?? ''} : ${this.lienVerification(a)}`;
    return 'https://wa.me/?text=' + encodeURIComponent(t);
  }

  afficheIndisponible = signal(false);
  /** Change à chaque modification des niveaux pour que l'aperçu de l'affiche se recharge. */
  versionAffiche = signal(0);

  urlAffiche(): string { return `${this.api.urlAffiche(this.g)}?v=${this.versionAffiche()}`; }

  /** Affiche de recrutement : partagée en image (menu de partage du téléphone) ou, à défaut, téléchargée. */
  partagerAffiche(): void {
    this.api.afficheBlob(this.g).subscribe({
      next: async blob => {
        const zip = blob.type === 'application/zip';
        const fichier = new File([blob], zip ? 'affiche-adhesion.zip' : 'affiche-adhesion.png', { type: blob.type });
        const nav: any = navigator;
        if (!zip && nav.canShare?.({ files: [fichier] })) {
          try { await nav.share({ files: [fichier], title: this.config()?.groupeNom, text: 'Rejoins notre association' }); } catch { /* annulé */ }
          return;
        }
        this.telechargerBlob(blob, fichier.name);
      },
      error: e => this.erreur.set(this.msg(e, 'Affiche indisponible : crée au moins un niveau de carte.'))
    });
  }

  telechargerAffiche(): void {
    this.api.afficheBlob(this.g).subscribe({
      next: blob => this.telechargerBlob(blob, blob.type === 'application/zip' ? 'affiche-adhesion.zip' : 'affiche-adhesion.png'),
      error: e => this.erreur.set(this.msg(e, 'Affiche indisponible : crée au moins un niveau de carte.'))
    });
  }

  async partagerAssociation(): Promise<void> {
    const nav: any = navigator;
    const url = this.lienAssociation();
    if (nav.share) {
      try { await nav.share({ title: this.config()?.groupeNom, text: 'Rejoins notre association', url }); } catch { /* annulé */ }
    } else {
      await this.copier(url, 'Lien copié.');
    }
  }

  montant(n: number | null | undefined): string {
    return (n ?? 0).toLocaleString('fr-FR') + ' ' + (this.config()?.devise ?? 'FCFA');
  }

  initiales(a: AdherentDTO): string {
    return ((a.prenom?.[0] ?? '') + (a.nom?.[0] ?? '')).toUpperCase() || '?';
  }
}
