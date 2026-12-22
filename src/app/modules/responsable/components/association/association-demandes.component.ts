import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import {
  AdhesionConfigDTO, AssociationApiService, DemandeAdhesionDTO, StatutDemandeAdhesion
} from '../../../../core/services/association-api.service';
import { ModePaiementSponsor } from '../../../../core/services/competition/sponsoring-api.service';

const STATUTS: { cle: StatutDemandeAdhesion | null; label: string }[] = [
  { cle: 'EN_ATTENTE', label: 'À traiter' },
  { cle: 'ACCEPTEE', label: 'Acceptées' },
  { cle: 'REFUSEE', label: 'Refusées' },
  { cle: null, label: 'Toutes' }
];

const MODES: { cle: ModePaiementSponsor; label: string }[] = [
  { cle: 'MOBILE_MONEY', label: 'Mobile Money' },
  { cle: 'VIREMENT', label: 'Virement' },
  { cle: 'ESPECES', label: 'Espèces' },
  { cle: 'CHEQUE', label: 'Chèque' },
  { cle: 'AUTRE', label: 'Autre' }
];

/** Demandes d'adhésion reçues par la page publique : on vérifie le reçu, puis on accepte (carte + paiement) ou on refuse. */
@Component({
  selector: 'app-association-demandes',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  template: `
    <section class="bloc">
      <h3><mat-icon>tune</mat-icon> Adhésion en ligne</h3>
      <label class="ligne"><input type="checkbox" [(ngModel)]="config.ouverte"/> Accepter les demandes d'adhésion en ligne</label>
      <label>Comment payer ? <small>(affiché sur la page d'adhésion : numéro Mobile Money, RIB, lieu de paiement…)</small>
        <textarea rows="3" maxlength="1000" [(ngModel)]="instructions" placeholder="Ex. Orange Money 6 00 00 00 00 au nom de … Joins ensuite ta capture de paiement."></textarea>
      </label>
      <div class="actions">
        <button type="button" class="btn btn--principal" (click)="enregistrerConfig()" [disabled]="occupe()"><mat-icon>save</mat-icon> Enregistrer</button>
        <a class="btn" [href]="lienPage" target="_blank" rel="noopener"><mat-icon>open_in_new</mat-icon> Voir la page d'adhésion</a>
      </div>
    </section>

    <section class="bloc">
      <h3><mat-icon>how_to_reg</mat-icon> Demandes</h3>
      <div class="filtres" role="tablist">
        <button *ngFor="let s of statuts" type="button" role="tab" [class.actif]="filtre === s.cle" (click)="filtrer(s.cle)">{{ s.label }}</button>
      </div>
      <p class="vide" *ngIf="!chargement() && !demandes().length">Aucune demande.</p>

      <article class="carte" *ngFor="let d of demandes()">
        <header>
          <strong>{{ d.prenom }} {{ d.nom }}</strong>
          <span class="etat" [attr.data-statut]="d.statut">{{ libelle(d.statut) }}</span>
        </header>
        <p class="niveau">{{ d.niveauNom }} · {{ d.prix | number:'1.0-0' }} {{ devise }}</p>
        <ul class="infos">
          <li *ngIf="d.telephone"><mat-icon>call</mat-icon> <a [href]="'tel:' + d.telephone">{{ d.telephone }}</a></li>
          <li *ngIf="d.email"><mat-icon>mail</mat-icon> <a [href]="'mailto:' + d.email">{{ d.email }}</a></li>
          <li *ngIf="d.referencePaiement"><mat-icon>tag</mat-icon> Réf. {{ d.referencePaiement }}</li>
          <li *ngIf="d.montantDeclare != null"><mat-icon>payments</mat-icon> Annonce avoir payé {{ d.montantDeclare | number:'1.0-0' }} {{ devise }}</li>
          <li><mat-icon>schedule</mat-icon> {{ d.creeLe | date:'dd/MM/yyyy HH:mm' }}</li>
        </ul>
        <p class="message" *ngIf="d.message">« {{ d.message }} »</p>
        <button type="button" class="btn" *ngIf="d.aRecu" (click)="voirRecu(d)"><mat-icon>receipt_long</mat-icon> Voir le reçu</button>
        <p class="vide" *ngIf="!d.aRecu && d.statut === 'EN_ATTENTE'">Aucun reçu joint.</p>

        <p class="traite" *ngIf="d.statut === 'REFUSEE' && d.motifRefus">Motif : {{ d.motifRefus }}</p>
        <p class="traite" *ngIf="d.dateTraitement">Traitée le {{ d.dateTraitement | date:'dd/MM/yyyy' }}<ng-container *ngIf="d.traitePar"> par {{ d.traitePar }}</ng-container></p>

        <!-- Traitement -->
        <div class="decision" *ngIf="d.statut === 'EN_ATTENTE'">
          <ng-container *ngIf="ouverte()?.id !== d.id">
            <button type="button" class="btn btn--ok" (click)="ouvrir(d, 'accepter')"><mat-icon>check</mat-icon> Accepter</button>
            <button type="button" class="btn btn--danger" (click)="ouvrir(d, 'refuser')"><mat-icon>close</mat-icon> Refuser</button>
          </ng-container>
          <div class="form" *ngIf="ouverte()?.id === d.id && ouverte()!.action === 'accepter'">
            <label>Montant reçu ({{ devise }}) <small>— 0 pour émettre la carte sans paiement</small>
              <input type="number" min="0" inputmode="decimal" [(ngModel)]="montantRecu"/></label>
            <label>Mode de paiement
              <select [(ngModel)]="mode"><option *ngFor="let m of modes" [ngValue]="m.cle">{{ m.label }}</option></select></label>
            <div class="actions">
              <button type="button" class="btn btn--ok" (click)="accepter(d)" [disabled]="occupe()">Confirmer : émettre la carte</button>
              <button type="button" class="btn" (click)="ouverte.set(null)">Annuler</button>
            </div>
          </div>
          <div class="form" *ngIf="ouverte()?.id === d.id && ouverte()!.action === 'refuser'">
            <label>Motif du refus <small>— la personne le verra</small>
              <textarea rows="2" maxlength="500" [(ngModel)]="motif"></textarea></label>
            <div class="actions">
              <button type="button" class="btn btn--danger" (click)="refuser(d)" [disabled]="occupe() || !motif.trim()">Confirmer le refus</button>
              <button type="button" class="btn" (click)="ouverte.set(null)">Annuler</button>
            </div>
          </div>
        </div>
      </article>
    </section>

    <p class="ok" *ngIf="message()" role="status">{{ message() }}</p>
    <p class="err" *ngIf="erreur()" role="alert">{{ erreur() }}</p>
  `,
  styles: [`
    :host { display: grid; gap: 16px; }
    .bloc { border: 1px solid rgba(127,127,127,.25); border-radius: 14px; padding: 14px 16px; display: grid; gap: 10px; }
    h3 { margin: 0; font-size: 1rem; display: flex; align-items: center; gap: 8px; }
    label { display: grid; gap: 4px; font-size: .9rem; }
    label small { opacity: .65; }
    label.ligne { display: flex; align-items: center; gap: 8px; min-height: 40px; }
    input[type=number], select, textarea { font: inherit; padding: 8px 10px; border-radius: 8px; border: 1px solid rgba(127,127,127,.4); background: transparent; color: inherit; min-height: 44px; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; }
    .btn { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 14px; border-radius: 10px; border: 1px solid rgba(127,127,127,.4);
      background: transparent; color: inherit; font: inherit; cursor: pointer; text-decoration: none; }
    .btn:disabled { opacity: .5; }
    .btn--principal { background: #2563eb; border-color: #2563eb; color: #fff; }
    .btn--ok { background: #16a34a; border-color: #16a34a; color: #fff; }
    .btn--danger { color: #dc2626; border-color: #dc2626; }
    .filtres { display: flex; flex-wrap: wrap; gap: 6px; }
    .filtres button { min-height: 40px; padding: 0 14px; border-radius: 999px; border: 1px solid rgba(127,127,127,.4); background: transparent; color: inherit; cursor: pointer; }
    .filtres button.actif { background: #2563eb; border-color: #2563eb; color: #fff; }
    .carte { border: 1px solid rgba(127,127,127,.25); border-radius: 12px; padding: 12px; display: grid; gap: 8px; }
    .carte header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .etat { font-size: .75rem; padding: 2px 10px; border-radius: 999px; background: rgba(127,127,127,.18); }
    .etat[data-statut=ACCEPTEE] { background: #16a34a22; color: #16a34a; }
    .etat[data-statut=REFUSEE] { background: #dc262622; color: #dc2626; }
    .etat[data-statut=EN_ATTENTE] { background: #ca8a0422; color: #ca8a04; }
    .niveau { margin: 0; font-weight: 600; }
    .infos { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; font-size: .9rem; }
    .infos li { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .infos mat-icon { font-size: 18px; width: 18px; height: 18px; opacity: .65; }
    .message { margin: 0; font-style: italic; opacity: .85; }
    .vide, .traite { margin: 0; opacity: .7; font-size: .9rem; }
    .decision, .form { display: grid; gap: 8px; }
    .decision { grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); }
    .form { grid-column: 1 / -1; }
    .ok { color: #16a34a; margin: 0; } .err { color: #dc2626; margin: 0; }
  `]
})
export class AssociationDemandesComponent implements OnInit {

  @Input({ required: true }) groupeId!: number;
  @Input() devise = 'FCFA';

  private api = inject(AssociationApiService);

  readonly statuts = STATUTS;
  readonly modes = MODES;

  config: AdhesionConfigDTO = { ouverte: true, instructions: '' };
  instructions = '';
  filtre: StatutDemandeAdhesion | null = 'EN_ATTENTE';
  demandes = signal<DemandeAdhesionDTO[]>([]);
  chargement = signal(true);
  occupe = signal(false);
  ouverte = signal<{ id: number; action: 'accepter' | 'refuser' } | null>(null);
  montantRecu: number | null = null;
  mode: ModePaiementSponsor = 'MOBILE_MONEY';
  motif = '';
  message = signal<string | null>(null);
  erreur = signal<string | null>(null);

  get lienPage(): string { return `/association/${this.groupeId}/adhesion`; }

  ngOnInit(): void {
    this.api.adhesionConfig(this.groupeId).subscribe({
      next: c => { this.config = c; this.instructions = c.instructions ?? ''; },
      error: e => this.erreur.set(this.msg(e, 'Impossible de charger les réglages.'))
    });
    this.charger();
  }

  libelle(s: StatutDemandeAdhesion): string {
    return { EN_ATTENTE: 'À traiter', ACCEPTEE: 'Acceptée', REFUSEE: 'Refusée', ANNULEE: 'Annulée' }[s];
  }

  filtrer(s: StatutDemandeAdhesion | null): void { this.filtre = s; this.charger(); }

  private charger(): void {
    this.chargement.set(true);
    this.api.demandes(this.groupeId, this.filtre).subscribe({
      next: l => { this.demandes.set(l); this.chargement.set(false); },
      error: e => { this.chargement.set(false); this.erreur.set(this.msg(e, 'Impossible de charger les demandes.')); }
    });
  }

  enregistrerConfig(): void {
    this.occupe.set(true);
    this.api.modifierAdhesionConfig(this.groupeId, { ouverte: this.config.ouverte, instructions: this.instructions }).subscribe({
      next: c => { this.occupe.set(false); this.config = c; this.annoncer('Réglages enregistrés.'); },
      error: e => { this.occupe.set(false); this.erreur.set(this.msg(e, 'Enregistrement impossible.')); }
    });
  }

  ouvrir(d: DemandeAdhesionDTO, action: 'accepter' | 'refuser'): void {
    this.ouverte.set({ id: d.id, action });
    this.montantRecu = d.montantDeclare ?? d.prix;
    this.motif = '';
    this.erreur.set(null);
  }

  accepter(d: DemandeAdhesionDTO): void {
    this.occupe.set(true);
    this.api.accepterDemande(this.groupeId, d.id, { montantRecu: this.montantRecu, mode: this.mode }).subscribe({
      next: () => { this.occupe.set(false); this.ouverte.set(null); this.annoncer('Adhésion acceptée : la carte est émise.'); this.charger(); },
      error: e => { this.occupe.set(false); this.erreur.set(this.msg(e, 'Acceptation impossible.')); }
    });
  }

  refuser(d: DemandeAdhesionDTO): void {
    this.occupe.set(true);
    this.api.refuserDemande(this.groupeId, d.id, this.motif.trim()).subscribe({
      next: () => { this.occupe.set(false); this.ouverte.set(null); this.annoncer('Demande refusée.'); this.charger(); },
      error: e => { this.occupe.set(false); this.erreur.set(this.msg(e, 'Refus impossible.')); }
    });
  }

  voirRecu(d: DemandeAdhesionDTO): void {
    this.api.recuBlob(d.id).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      },
      error: e => this.erreur.set(this.msg(e, 'Impossible d\'ouvrir le reçu.'))
    });
  }

  private annoncer(t: string): void { this.message.set(t); setTimeout(() => this.message.set(null), 3500); }

  private msg(e: any, defaut: string): string { return e?.error?.message ?? defaut; }
}
