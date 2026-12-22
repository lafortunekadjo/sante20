import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import {
  AssociationApiService, DemandeAdhesionDTO, OffreAdhesionDTO
} from '../../../core/services/association-api.service';
import { AuthService } from '../../../core/services/auth.service';

const TAILLE_MAX = 10 * 1024 * 1024;

/**
 * Page d'adhésion d'une association : choix du niveau, coordonnées, et reçu du paiement (fait hors de l'application,
 * selon les consignes du responsable). Lisible par tous ; envoyer une demande demande d'être connecté.
 */
@Component({
  selector: 'app-adhesion-association',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, MatIconModule],
  template: `
    <main class="ad" [style.--c]="offre()?.couleur || '#1d4ed8'">
      <p class="ad__etat" *ngIf="chargement()">Chargement…</p>
      <div class="ad__etat" *ngIf="introuvable()">
        <mat-icon>search_off</mat-icon>
        <h1>Page introuvable</h1>
        <p>Cette association n'a pas de page d'adhésion.</p>
      </div>

      <ng-container *ngIf="offre() as o">
        <header class="ad__tete">
          <img *ngIf="o.logoUrl" [src]="o.logoUrl" alt=""/>
          <div>
            <p class="ad__sur">Adhésion</p>
            <h1>{{ o.groupeNom }}</h1>
          </div>
        </header>

        <a class="ad__retour" [routerLink]="['/association', o.groupeId]"><mat-icon>arrow_back</mat-icon> Page de l'association</a>

        <!-- Suivi de la dernière demande -->
        <section class="ad__suivi" *ngIf="o.maDemande as m" [attr.data-statut]="m.statut">
          <h2 *ngIf="m.statut === 'EN_ATTENTE'"><mat-icon>hourglass_top</mat-icon> Demande en cours d'examen</h2>
          <h2 *ngIf="m.statut === 'ACCEPTEE'"><mat-icon>verified</mat-icon> Adhésion acceptée</h2>
          <h2 *ngIf="m.statut === 'REFUSEE'"><mat-icon>report</mat-icon> Demande refusée</h2>
          <h2 *ngIf="m.statut === 'ANNULEE'"><mat-icon>cancel</mat-icon> Demande annulée</h2>
          <p>{{ m.niveauNom }} · envoyée le {{ m.creeLe | date:'dd/MM/yyyy' }}</p>
          <p *ngIf="m.statut === 'EN_ATTENTE'">Le responsable vérifie ta demande. Tu seras prévenu dans l'application.</p>
          <p *ngIf="m.statut === 'ACCEPTEE'">Ta carte d'adhérent est prête. Le responsable de l'association te la remettra.</p>
          <p *ngIf="m.statut === 'REFUSEE' && m.motifRefus"><strong>Motif :</strong> {{ m.motifRefus }}</p>
          <button type="button" class="ad__btn" *ngIf="m.statut === 'EN_ATTENTE'" (click)="annuler(m)" [disabled]="envoi()">Annuler ma demande</button>
        </section>

        <p class="ad__ferme" *ngIf="!o.ouverte"><mat-icon>lock</mat-icon> Les adhésions en ligne sont fermées pour le moment.</p>

        <ng-container *ngIf="o.ouverte && peutDemander()">

          <!-- 1. Niveau -->
          <section class="ad__bloc">
            <h2><span>1</span> Choisis ton adhésion</h2>
            <p class="ad__vide" *ngIf="!o.niveaux.length">Aucun niveau d'adhésion n'est proposé pour le moment.</p>
            <label class="ad__niveau" *ngFor="let n of o.niveaux" [class.actif]="niveauId === n.id" [style.--n]="n.couleur">
              <input type="radio" name="niveau" [value]="n.id" [(ngModel)]="niveauId"/>
              <span class="ad__niveau-corps">
                <strong>{{ n.nom }}</strong>
                <span class="ad__prix">{{ n.prix | number:'1.0-0' }} {{ o.devise }} <small>{{ duree(n.dureeMois) }}</small></span>
                <small *ngIf="n.description">{{ n.description }}</small>
                <ul *ngIf="n.avantages.length"><li *ngFor="let a of n.avantages"><mat-icon>check_circle</mat-icon> {{ a }}</li></ul>
              </span>
            </label>
          </section>

          <!-- 2. Paiement -->
          <section class="ad__bloc" *ngIf="niveauId">
            <h2><span>2</span> Règle ta cotisation</h2>
            <p class="ad__consigne" *ngIf="o.instructions">{{ o.instructions }}</p>
            <p class="ad__consigne" *ngIf="!o.instructions">Rapproche-toi du responsable pour connaître le moyen de paiement, puis joins ton reçu ci-dessous.</p>
            <p class="ad__note">Le paiement se fait en dehors de l'application. Le responsable vérifie ton reçu avant de valider.</p>
          </section>

          <!-- 3. Coordonnées + reçu -->
          <form class="ad__bloc" *ngIf="niveauId" (ngSubmit)="envoyer()" #f="ngForm">
            <h2><span>3</span> Tes informations</h2>
            <div class="ad__duo">
              <label>Prénom *<input name="prenom" required maxlength="100" [(ngModel)]="prenom" autocomplete="given-name"/></label>
              <label>Nom *<input name="nom" required maxlength="100" [(ngModel)]="nom" autocomplete="family-name"/></label>
            </div>
            <label>Téléphone<input name="telephone" type="tel" maxlength="40" [(ngModel)]="telephone" autocomplete="tel"/></label>
            <label>E-mail<input name="email" type="email" maxlength="200" [(ngModel)]="email" autocomplete="email"/></label>
            <small class="ad__note">Indique au moins un téléphone ou un e-mail.</small>

            <div class="ad__duo">
              <label>Référence du paiement<input name="ref" maxlength="100" [(ngModel)]="reference" placeholder="N° de transaction"/></label>
              <label>Montant payé ({{ o.devise }})<input name="montant" type="number" min="0" inputmode="decimal" [(ngModel)]="montant"/></label>
            </div>

            <label class="ad__fichier">Reçu de paiement <small>(photo, capture d'écran ou PDF — facultatif)</small>
              <input type="file" accept="image/*,application/pdf" (change)="choisirRecu($event)"/>
            </label>
            <p class="ad__fichier-nom" *ngIf="recu"><mat-icon>attach_file</mat-icon> {{ recu.name }}
              <button type="button" (click)="recu = null" aria-label="Retirer le reçu"><mat-icon>close</mat-icon></button></p>

            <label>Message au responsable <small>(facultatif)</small>
              <textarea name="message" rows="2" maxlength="500" [(ngModel)]="message"></textarea></label>

            <p class="ad__err" *ngIf="erreur()" role="alert">{{ erreur() }}</p>

            <ng-container *ngIf="connecte(); else seConnecter">
              <button type="submit" class="ad__btn ad__btn--principal" [disabled]="envoi() || !f.valid || !contactOk()">
                <mat-icon>send</mat-icon> {{ envoi() ? 'Envoi…' : 'Envoyer ma demande' }}
              </button>
            </ng-container>
            <ng-template #seConnecter>
              <button type="button" class="ad__btn ad__btn--principal" (click)="aller('/login')"><mat-icon>login</mat-icon> Me connecter pour envoyer</button>
              <button type="button" class="ad__btn" (click)="aller('/signup')">Créer un compte</button>
            </ng-template>
          </form>
        </ng-container>
      </ng-container>
    </main>
  `,
  styles: [`
    :host { display: block; height: 100vh; height: 100dvh; overflow-y: auto; -webkit-overflow-scrolling: touch; background: #f1f5f9; color: #1e293b; }
    .ad { --c: #1d4ed8; max-width: 640px; margin: 0 auto; padding: calc(16px + env(safe-area-inset-top)) 16px calc(40px + env(safe-area-inset-bottom)); display: grid; gap: 14px; }
    .ad__etat { text-align: center; color: #64748b; padding: 40px 0; display: grid; justify-items: center; gap: 6px; }
    .ad__tete { display: flex; align-items: center; gap: 14px; }
    .ad__tete img { width: 64px; height: 64px; border-radius: 50%; object-fit: contain; background: #fff; border: 3px solid var(--c); padding: 3px; }
    .ad__sur { margin: 0; font-size: .8rem; text-transform: uppercase; letter-spacing: .08em; color: var(--c); font-weight: 700; }
    h1 { margin: 0; font-size: 1.6rem; line-height: 1.15; overflow-wrap: anywhere; }
    .ad__retour { display: inline-flex; align-items: center; gap: 4px; color: var(--c); text-decoration: none; min-height: 44px; width: fit-content; }
    .ad__bloc, .ad__suivi { background: #fff; border-radius: 16px; padding: 16px; display: grid; gap: 10px; box-shadow: 0 2px 10px rgba(15,23,42,.08); }
    h2 { margin: 0; font-size: 1.05rem; display: flex; align-items: center; gap: 8px; }
    h2 span { display: inline-grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: var(--c); color: #fff; font-size: .85rem; }
    .ad__suivi { border-left: 5px solid var(--c); }
    .ad__suivi[data-statut=ACCEPTEE] { border-color: #16a34a; }
    .ad__suivi[data-statut=REFUSEE] { border-color: #dc2626; }
    .ad__suivi p { margin: 0; }
    .ad__ferme { display: flex; align-items: center; gap: 8px; background: #fff; border-radius: 12px; padding: 14px; margin: 0; }
    .ad__niveau { display: flex; gap: 12px; align-items: flex-start; padding: 12px; border-radius: 12px; border: 2px solid #e2e8f0; cursor: pointer; }
    .ad__niveau.actif { border-color: var(--n, var(--c)); background: #f8fafc; }
    .ad__niveau input { margin-top: 4px; width: 20px; height: 20px; accent-color: var(--n, var(--c)); flex: none; }
    .ad__niveau-corps { display: grid; gap: 4px; min-width: 0; }
    .ad__prix { font-weight: 700; color: var(--n, var(--c)); } .ad__prix small { color: #64748b; font-weight: 400; }
    .ad__niveau ul { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 2px; font-size: .9rem; }
    .ad__niveau li { display: flex; align-items: center; gap: 4px; }
    .ad__niveau li mat-icon { font-size: 16px; width: 16px; height: 16px; color: #16a34a; }
    .ad__consigne { margin: 0; padding: 12px; background: #eff6ff; border-radius: 10px; white-space: pre-line; overflow-wrap: anywhere; }
    .ad__note, .ad__vide { margin: 0; font-size: .85rem; color: #64748b; }
    label { display: grid; gap: 4px; font-size: .9rem; min-width: 0; }
    label small { color: #64748b; }
    input:not([type=radio]):not([type=file]), textarea { font: inherit; min-height: 46px; padding: 8px 12px; border-radius: 10px; border: 1px solid #cbd5e1; background: #fff; color: inherit; width: 100%; box-sizing: border-box; }
    .ad__duo { display: grid; grid-template-columns: 1fr; gap: 10px; }
    @media (min-width: 520px) { .ad__duo { grid-template-columns: 1fr 1fr; } }
    .ad__fichier-nom { margin: 0; display: flex; align-items: center; gap: 6px; font-size: .9rem; overflow-wrap: anywhere; }
    .ad__fichier-nom button { margin-left: auto; border: 0; background: none; cursor: pointer; min-width: 44px; min-height: 44px; }
    .ad__btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 48px; padding: 0 18px; border-radius: 999px; border: 1px solid #cbd5e1; background: #fff; color: inherit; font: inherit; cursor: pointer; }
    .ad__btn--principal { background: var(--c); border-color: var(--c); color: #fff; font-weight: 700; }
    .ad__btn:disabled { opacity: .5; }
    .ad__err { margin: 0; color: #dc2626; }
  `]
})
export class AdhesionAssociationComponent implements OnInit {

  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private api = inject(AssociationApiService);
  private auth = inject(AuthService);

  private groupeId = 0;
  offre = signal<OffreAdhesionDTO | null>(null);
  chargement = signal(true);
  introuvable = signal(false);
  envoi = signal(false);
  erreur = signal<string | null>(null);
  /** Une demande en attente bloque une nouvelle demande ; sinon (refusée, annulée, acceptée) on peut en refaire une. */
  peutDemander = computed(() => this.offre()?.maDemande?.statut !== 'EN_ATTENTE');

  niveauId: number | null = null;
  prenom = '';
  nom = '';
  telephone = '';
  email = '';
  reference = '';
  montant: number | null = null;
  message = '';
  recu: File | null = null;

  ngOnInit(): void {
    this.groupeId = Number(this.route.snapshot.paramMap.get('groupeId'));
    this.charger();
  }

  private charger(): void {
    this.api.offreAdhesion(this.groupeId).subscribe({
      next: o => { this.offre.set(o); this.chargement.set(false); document.title = 'Adhésion · ' + o.groupeNom; },
      error: () => { this.introuvable.set(true); this.chargement.set(false); }
    });
  }

  connecte(): boolean { return this.auth.isAuthenticated(); }

  contactOk(): boolean { return !!(this.telephone.trim() || this.email.trim()); }

  duree(mois: number): string {
    if (mois % 12 === 0) return mois === 12 ? 'par an' : `pour ${mois / 12} ans`;
    return `pour ${mois} mois`;
  }

  aller(chemin: string): void {
    this.router.navigate([chemin], { queryParams: { returnUrl: `/association/${this.groupeId}/adhesion` } });
  }

  choisirRecu(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0] ?? null;
    input.value = '';
    this.erreur.set(null);
    if (!f) return;
    if (!(f.type.startsWith('image/') || f.type === 'application/pdf')) { this.erreur.set('Le reçu doit être une image ou un PDF.'); return; }
    if (f.size > TAILLE_MAX) { this.erreur.set('Le reçu dépasse 10 Mo.'); return; }
    this.recu = f;
  }

  envoyer(): void {
    if (!this.niveauId || this.envoi()) return;
    this.envoi.set(true);
    this.erreur.set(null);
    this.api.demanderAdhesion(this.groupeId, {
      niveauId: this.niveauId, nom: this.nom.trim(), prenom: this.prenom.trim(),
      telephone: this.telephone.trim() || null, email: this.email.trim() || null, message: this.message.trim() || null,
      referencePaiement: this.reference.trim() || null, montantDeclare: this.montant
    }, this.recu).subscribe({
      next: d => {
        this.envoi.set(false);
        this.offre.update(o => o ? { ...o, maDemande: d } : o);
        this.niveauId = null;
        this.recu = null;
      },
      error: e => { this.envoi.set(false); this.erreur.set(e?.error?.message ?? 'Envoi impossible. Réessaie dans un instant.'); }
    });
  }

  annuler(m: DemandeAdhesionDTO): void {
    if (!confirm('Annuler ta demande d\'adhésion ?')) return;
    this.envoi.set(true);
    this.api.annulerDemande(m.id).subscribe({
      next: d => { this.envoi.set(false); this.offre.update(o => o ? { ...o, maDemande: d } : o); },
      error: e => { this.envoi.set(false); this.erreur.set(e?.error?.message ?? 'Annulation impossible.'); }
    });
  }
}
