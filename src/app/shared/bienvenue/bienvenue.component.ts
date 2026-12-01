import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { catchError, map, of, switchMap } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { GroupeService } from '../../core/services/groupe.service';
import { GroupeContextService } from '../../core/services/groupe-context.service';
import { InvitationGroupe, InvitationService } from '../../core/services/invitation.service';
import { Ville } from '../../core/models/ville';

type Etape = 'accueil' | 'code' | 'envoye' | 'nom' | 'quand' | 'cartons' | 'pret';

const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

/**
 * Premier écran d'un utilisateur qui n'a encore aucun 2-0 : rejoindre (avec un code, ou en demandant l'adhésion) ou créer le sien.
 * La création tient en trois écrans courts : nom et ville, jour et heure (facultatif), cartons et amendes (facultatif).
 * Le reste (stade, votes MVP, formulaire de candidature…) se règle plus tard dans la configuration.
 */
@Component({
  selector: 'app-bienvenue',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MatProgressSpinnerModule, MatSnackBarModule],
  template: `
    <div class="bv">
      <header class="bv-haut">
        <button type="button" class="bv-retour" *ngIf="peutRevenir" (click)="retour()" aria-label="Retour"><mat-icon>arrow_back</mat-icon></button>
        <span class="bv-vide" *ngIf="!peutRevenir"></span>
        <span class="bv-marque"><img class="bv-logo" src="assets/images/my2-logo-blanc.png" alt="My2-0"></span>
        <button type="button" class="bv-fermer" *ngIf="etape !== 'pret'" [disabled]="envoi" (click)="fermer()" aria-label="Fermer"><mat-icon>close</mat-icon></button>
        <span class="bv-vide" *ngIf="etape === 'pret'"></span>
      </header>
      <div class="bv-points" *ngIf="indexCreation >= 0" aria-hidden="true">
        <i *ngFor="let n of [0,1,2]" [class.on]="n <= indexCreation"></i>
      </div>

      <main class="bv-corps">
        <!-- ── Accueil ── -->
        <section *ngIf="etape === 'accueil'">
          <h1>Bienvenue 👋</h1>
          <p class="bv-sous">Pour commencer, rejoins un 2-0 ou crée le tien.</p>

          <button type="button" class="bv-carte" (click)="aller('code')">
            <mat-icon>vpn_key</mat-icon>
            <span><strong>Rejoindre avec un code</strong><small>On t'a donné un code d'invitation</small></span>
            <mat-icon class="bv-fleche">chevron_right</mat-icon>
          </button>
          <button type="button" class="bv-carte" (click)="explorer()">
            <mat-icon>travel_explore</mat-icon>
            <span><strong>Trouver un 2-0</strong><small>Demande à rejoindre, sans code</small></span>
            <mat-icon class="bv-fleche">chevron_right</mat-icon>
          </button>
          <button type="button" class="bv-carte bv-carte--fort" (click)="aller('nom')">
            <mat-icon>add_circle</mat-icon>
            <span><strong>Créer mon 2-0</strong><small>Prêt pour ton premier match en 1 minute</small></span>
            <mat-icon class="bv-fleche">chevron_right</mat-icon>
          </button>

          <button type="button" class="bv-lien" (click)="deconnecter()">Se déconnecter</button>
        </section>

        <!-- ── Rejoindre avec un code ── -->
        <section *ngIf="etape === 'code'">
          <h1>Rejoindre un 2-0</h1>
          <p class="bv-sous">Saisis le code reçu du responsable.</p>
          <input class="bv-champ bv-code" type="text" [(ngModel)]="code" (ngModelChange)="codeErreur = ''; groupeTrouve = null" maxlength="20"
                 autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="CODE" aria-label="Code d'invitation">
          <p class="bv-erreur" *ngIf="codeErreur" role="alert">{{ codeErreur }}</p>

          <div class="bv-trouve" *ngIf="groupeTrouve">
            <mat-icon>groups</mat-icon>
            <span><strong>{{ groupeTrouve.nom }}</strong><small>{{ groupeTrouve.detail }}</small></span>
          </div>
          <textarea class="bv-champ" *ngIf="groupeTrouve" rows="2" maxlength="300" [(ngModel)]="messageDemande"
                    placeholder="Un petit mot pour le responsable (facultatif)"></textarea>
        </section>

        <section *ngIf="etape === 'envoye'" class="bv-centre">
          <mat-icon class="bv-gros">mark_email_read</mat-icon>
          <h1>Demande envoyée</h1>
          <p class="bv-sous">Le responsable de <strong>{{ groupeTrouve?.nom }}</strong> va la valider. Tu seras prévenu dès que c'est fait.</p>
        </section>

        <!-- ── Création : 1. nom et ville ── -->
        <section *ngIf="etape === 'nom'">
          <h1>Ton 2-0</h1>
          <p class="bv-sous">Comment s'appelle ton groupe ?</p>
          <label class="bv-etiquette" for="bv-nom">Nom du 2-0</label>
          <input id="bv-nom" class="bv-champ" type="text" [(ngModel)]="nom" maxlength="60" autocomplete="off" placeholder="Ex. Les Lions du dimanche">
          <label class="bv-etiquette" for="bv-ville">Ville</label>
          <select id="bv-ville" class="bv-champ" [(ngModel)]="villeId">
            <option [ngValue]="null" disabled>{{ chargementVilles ? 'Chargement…' : 'Choisis ta ville' }}</option>
            <option *ngFor="let v of villes" [ngValue]="v.id">{{ v.nom }}</option>
          </select>
          <p class="bv-info"><mat-icon>sports_soccer</mat-icon> Football</p>
        </section>

        <!-- ── 2. jour et heure ── -->
        <section *ngIf="etape === 'quand'">
          <h1>Quand jouez-vous ?</h1>
          <p class="bv-sous">Facultatif. Ça préremplit la création de tes matchs.</p>
          <div class="bv-jours">
            <button type="button" *ngFor="let j of jours" [class.on]="jour === j" (click)="jour = jour === j ? '' : j">{{ j.substring(0, 3) }}</button>
          </div>
          <label class="bv-etiquette" for="bv-heure">Heure</label>
          <input id="bv-heure" class="bv-champ" type="time" [(ngModel)]="heure">
        </section>

        <!-- ── 3. cartons ── -->
        <section *ngIf="etape === 'cartons'">
          <h1>Cartons et amendes</h1>
          <p class="bv-sous">Facultatif. Les cartons de la feuille de match peuvent créer une sanction automatiquement.</p>

          <button type="button" class="bv-bascule" [class.on]="sanctions" (click)="sanctions = !sanctions" role="switch" [attr.aria-checked]="sanctions">
            <span><strong>Activer les cartons</strong><small>Carton jaune et carton rouge</small></span>
            <i class="bv-curseur"></i>
          </button>

          <ng-container *ngIf="sanctions">
            <p class="bv-etiquette">Ce sont des amendes ?</p>
            <div class="bv-duo">
              <button type="button" [class.on]="amendes" (click)="amendes = true">Oui, des amendes</button>
              <button type="button" [class.on]="!amendes" (click)="amendes = false">Non, juste le suivi</button>
            </div>
            <div class="bv-montants" *ngIf="amendes">
              <label><span class="bv-carton jaune"></span>Carton jaune
                <input class="bv-champ" type="number" inputmode="decimal" min="0" [(ngModel)]="montantJaune" placeholder="Montant"></label>
              <label><span class="bv-carton rouge"></span>Carton rouge
                <input class="bv-champ" type="number" inputmode="decimal" min="0" [(ngModel)]="montantRouge" placeholder="Montant"></label>
            </div>
          </ng-container>
          <p class="bv-info"><mat-icon>event</mat-icon> La saison {{ annee }} est créée automatiquement.</p>
        </section>

        <!-- ── Prêt ── -->
        <section *ngIf="etape === 'pret'" class="bv-centre">
          <mat-icon class="bv-gros ok">check_circle</mat-icon>
          <h1>Ton 2-0 est prêt !</h1>
          <p class="bv-sous"><strong>{{ nom }}</strong> est créé. Tu peux planifier ton premier match.</p>
          <p class="bv-avert" *ngIf="avertissement" role="status">{{ avertissement }}</p>

          <div class="bv-invite" *ngIf="invitation">
            <small>Invite tes joueurs</small>
            <strong class="bv-invite-code">{{ invitation.code }}</strong>
            <button type="button" class="bv-secondaire" (click)="partager()"><mat-icon>share</mat-icon> Partager l'invitation</button>
          </div>
        </section>
      </main>

      <footer class="bv-bas" *ngIf="etape !== 'accueil'">
        <button *ngIf="etape === 'code' && !groupeTrouve" type="button" class="bv-principal" [disabled]="!code.trim() || envoi" (click)="verifierCode()">
          <mat-spinner *ngIf="envoi" diameter="22"></mat-spinner><span *ngIf="!envoi">Vérifier le code</span>
        </button>
        <button *ngIf="etape === 'code' && groupeTrouve" type="button" class="bv-principal" [disabled]="envoi" (click)="envoyerDemande()">
          <mat-spinner *ngIf="envoi" diameter="22"></mat-spinner><span *ngIf="!envoi">Envoyer ma demande</span>
        </button>
        <button *ngIf="etape === 'envoye'" type="button" class="bv-principal" (click)="router.navigate(['/mes-demandes'])">Voir mes demandes</button>
        <button *ngIf="etape === 'envoye'" type="button" class="bv-secondaire" (click)="explorer()">Explorer d'autres 2-0</button>

        <button *ngIf="etape === 'nom'" type="button" class="bv-principal" [disabled]="nom.trim().length < 2 || !villeId" (click)="aller('quand')">Continuer</button>
        <button *ngIf="etape === 'quand'" type="button" class="bv-principal" (click)="aller('cartons')">{{ jour || heure ? 'Continuer' : 'Passer' }}</button>
        <button *ngIf="etape === 'cartons'" type="button" class="bv-principal" [disabled]="envoi || !montantsValides" (click)="creer()">
          <mat-spinner *ngIf="envoi" diameter="22"></mat-spinner><span *ngIf="!envoi">Créer mon 2-0</span>
        </button>

        <ng-container *ngIf="etape === 'pret'">
          <button type="button" class="bv-principal" (click)="router.navigate(['/responsable/matchs'])"><mat-icon>sports_soccer</mat-icon> Créer mon premier match</button>
          <button type="button" class="bv-secondaire" (click)="router.navigate(['/responsable'])">Plus tard</button>
        </ng-container>
      </footer>
    </div>
  `,
  styles: [`
    :host { display: block; min-height: 100vh; min-height: 100dvh; background: var(--background-primary, #fff); color: var(--text-primary, #0f172a); }
    .bv { display: flex; flex-direction: column; min-height: 100vh; min-height: 100dvh; max-width: 520px; margin: 0 auto; }
    /* même bandeau que l'application (dégradé bleu nuit, filet doré) ; il passe sous la barre d'état de l'iPhone installé */
    .bv-haut { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: calc(8px + env(safe-area-inset-top)) 12px 8px; min-height: 60px;
      background: linear-gradient(90deg, #0a1628 0%, #1a3a8a 50%, #0a1628 100%); border-bottom: 2px solid #F0B429; color: #fff; }
    .bv-marque { flex: 1; display: flex; justify-content: center; }
    .bv-logo { height: 34px; width: auto; display: block; object-fit: contain; }
    .bv-retour { width: 44px; height: 44px; border: 0; background: transparent; color: #fff; border-radius: 12px; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .bv-vide { width: 44px; }
    .bv-fermer { width: 44px; height: 44px; border: 0; background: transparent; color: #fff; border-radius: 12px; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .bv-fermer[disabled] { opacity: .4; cursor: default; }
    .bv-points { display: flex; justify-content: center; gap: 8px; padding: 14px 0 0; }
    .bv-points i { width: 28px; height: 5px; border-radius: 999px; background: color-mix(in srgb, var(--primary-color, #2563eb) 22%, transparent); }
    .bv-points i.on { background: var(--primary-color, #2563eb); }
    .bv-corps { flex: 1; padding: 8px 20px 24px; }
    h1 { font-size: 26px; line-height: 1.2; margin: 10px 0 6px; }
    .bv-sous { margin: 0 0 22px; color: var(--text-secondary, #64748b); font-size: 15.5px; line-height: 1.45; }
    .bv-centre { text-align: center; padding-top: 24px; }
    .bv-gros { font-size: 64px; width: 64px; height: 64px; color: var(--primary-color, #2563eb); }
    .bv-gros.ok { color: #16a34a; }

    .bv-carte { width: 100%; display: flex; align-items: center; gap: 14px; min-height: 76px; margin: 0 0 12px; padding: 12px 14px; text-align: left; cursor: pointer; color: inherit;
      border: 1px solid var(--border-color, rgba(128,128,128,.3)); border-radius: 18px; background: var(--background-secondary, #f8fafc); }
    .bv-carte:active { transform: scale(.99); }
    .bv-carte > mat-icon:first-child { flex: none; width: 44px; height: 44px; border-radius: 14px; display: flex; align-items: center; justify-content: center; font-size: 26px; background: color-mix(in srgb, var(--primary-color, #2563eb) 14%, transparent); color: var(--primary-color, #2563eb); }
    .bv-carte span { flex: 1; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .bv-carte strong { font-size: 16.5px; }
    .bv-carte small { color: var(--text-secondary, #64748b); font-size: 13.5px; }
    .bv-fleche { color: var(--text-secondary, #64748b); }
    .bv-carte--fort { border-color: var(--primary-color, #2563eb); background: color-mix(in srgb, var(--primary-color, #2563eb) 9%, transparent); }
    .bv-lien { display: block; margin: 18px auto 0; min-height: 44px; border: 0; background: none; color: var(--text-secondary, #64748b); font-size: 14px; text-decoration: underline; cursor: pointer; }

    .bv-etiquette { display: block; margin: 16px 0 6px; font-size: 14px; font-weight: 600; }
    .bv-champ { width: 100%; box-sizing: border-box; min-height: 52px; padding: 0 14px; font-size: 16px; color: inherit; border-radius: 14px;
      border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: var(--background-secondary, #f8fafc); font-family: inherit; }
    textarea.bv-champ { padding: 12px 14px; margin-top: 12px; resize: none; }
    .bv-champ:focus { outline: 2px solid var(--primary-color, #2563eb); outline-offset: 1px; }
    .bv-code { text-align: center; font-size: 26px; font-weight: 800; letter-spacing: 4px; text-transform: uppercase; min-height: 64px; }
    .bv-erreur { margin: 10px 0 0; padding: 10px 12px; border-radius: 12px; background: rgba(220,38,38,.12); color: #b91c1c; font-size: 14px; }
    .bv-avert { margin: 12px 0; padding: 10px 12px; border-radius: 12px; background: color-mix(in srgb, #f59e0b 16%, transparent); font-size: 14px; text-align: left; }
    .bv-trouve { display: flex; align-items: center; gap: 12px; margin-top: 16px; padding: 14px; border-radius: 16px; background: color-mix(in srgb, #16a34a 12%, transparent); }
    .bv-trouve span { display: flex; flex-direction: column; } .bv-trouve small { color: var(--text-secondary, #64748b); }
    .bv-info { display: flex; align-items: center; gap: 8px; margin: 20px 0 0; color: var(--text-secondary, #64748b); font-size: 14px; }
    .bv-info mat-icon { font-size: 18px; width: 18px; height: 18px; }

    .bv-jours { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
    .bv-jours button, .bv-duo button { min-height: 52px; border-radius: 14px; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; color: inherit; font-size: 15px; font-weight: 600; cursor: pointer; }
    .bv-jours button.on, .bv-duo button.on { background: var(--primary-color, #2563eb); border-color: transparent; color: #fff; }
    .bv-duo { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .bv-bascule { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 68px; padding: 10px 14px; border-radius: 16px; cursor: pointer; color: inherit; text-align: left;
      border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: var(--background-secondary, #f8fafc); }
    .bv-bascule span { display: flex; flex-direction: column; } .bv-bascule small { color: var(--text-secondary, #64748b); font-size: 13px; }
    .bv-curseur { flex: none; position: relative; width: 52px; height: 30px; border-radius: 999px; background: rgba(128,128,128,.4); transition: background .15s; }
    .bv-curseur::after { content: ''; position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%; background: #fff; transition: transform .15s; }
    .bv-bascule.on .bv-curseur { background: var(--primary-color, #2563eb); }
    .bv-bascule.on .bv-curseur::after { transform: translateX(22px); }
    .bv-montants { display: grid; gap: 12px; margin-top: 14px; }
    .bv-montants label { display: grid; gap: 6px; font-size: 14px; font-weight: 600; }
    .bv-carton { display: inline-block; width: 12px; height: 17px; border-radius: 2px; margin-right: 8px; vertical-align: -3px; }
    .bv-carton.jaune { background: #facc15; } .bv-carton.rouge { background: #ef4444; }

    .bv-invite { display: flex; flex-direction: column; align-items: center; gap: 8px; margin-top: 22px; padding: 16px; border-radius: 18px; background: var(--background-secondary, #f8fafc); border: 1px dashed var(--border-color, rgba(128,128,128,.5)); }
    .bv-invite small { color: var(--text-secondary, #64748b); }
    .bv-invite-code { font-size: 26px; letter-spacing: 4px; }

    .bv-bas { position: sticky; bottom: 0; display: grid; gap: 8px; padding: 12px 20px calc(14px + env(safe-area-inset-bottom)); background: var(--background-primary, #fff); border-top: 1px solid var(--border-color, rgba(128,128,128,.2)); }
    .bv-principal, .bv-secondaire { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 54px; border-radius: 16px; font-size: 16.5px; font-weight: 700; cursor: pointer; width: 100%; }
    .bv-principal { border: 0; background: var(--primary-color, #2563eb); color: #fff; }
    .bv-principal[disabled] { opacity: .45; cursor: default; }
    .bv-secondaire { border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; color: inherit; }
  `]
})
export class BienvenueComponent implements OnInit {
  etape: Etape = 'accueil';
  envoi = false;
  readonly jours = JOURS;
  readonly annee = new Date().getFullYear();

  // rejoindre
  code = '';
  codeErreur = '';
  messageDemande = '';
  groupeTrouve: { nom: string; detail: string } | null = null;

  // créer
  nom = '';
  villeId: number | null = null;
  villes: Ville[] = [];
  chargementVilles = true;
  jour = '';
  heure = '';
  sanctions = false;
  amendes = true;
  montantJaune: number | null = null;
  montantRouge: number | null = null;
  invitation: InvitationGroupe | null = null;
  avertissement = '';

  constructor(
    public router: Router,
    private auth: AuthService,
    private groupes: GroupeService,
    private groupeContext: GroupeContextService,
    private invitations: InvitationService,
    private snackBar: MatSnackBar
  ) {}

  ngOnInit(): void {
    this.groupes.getVilles().subscribe({
      next: v => { this.villes = [...(v ?? [])].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')); this.chargementVilles = false; },
      error: () => { this.chargementVilles = false; }
    });
  }

  /** 0, 1, 2 pendant la création (points de progression) ; -1 ailleurs. */
  get indexCreation(): number { return ({ nom: 0, quand: 1, cartons: 2 } as Record<string, number>)[this.etape] ?? -1; }

  get peutRevenir(): boolean { return this.etape !== 'accueil' && this.etape !== 'pret' && this.etape !== 'envoye' && !this.envoi; }

  get montantsValides(): boolean {
    return !this.sanctions || !this.amendes || ((this.montantJaune ?? 0) > 0 && (this.montantRouge ?? 0) > 0);
  }

  aller(e: Etape): void { this.etape = e; }

  retour(): void {
    const avant: Partial<Record<Etape, Etape>> = { code: 'accueil', nom: 'accueil', quand: 'nom', cartons: 'quand' };
    if (this.etape === 'code' && this.groupeTrouve) { this.groupeTrouve = null; return; }
    this.etape = avant[this.etape] ?? 'accueil';
  }

  explorer(): void { this.router.navigate(['/explorer']); }

  /**
   * Quitter la configuration rapide sans rien créer. Elle se rouvrira au prochain lancement tant que l'utilisateur n'a aucun 2-0
   * (l'accueil est proposé une fois par ouverture de l'application) : on ne l'enferme pas, mais on ne l'oublie pas non plus.
   */
  fermer(): void {
    if (this.envoi) return;
    this.router.navigate(['/home']);
  }

  deconnecter(): void { this.auth.logout(); }

  // ── Rejoindre avec un code ─────────────────────────────────────────────────
  verifierCode(): void {
    const code = this.code.trim().toUpperCase();
    if (!code || this.envoi) return;
    this.envoi = true;
    this.codeErreur = '';
    this.invitations.verifierInvitation(code).subscribe({
      next: inv => {
        this.envoi = false;
        const valide = (inv as any).valide ?? inv.isValide;
        if (!valide) { this.codeErreur = inv.messageErreur || 'Code invalide ou expiré. Vérifie-le et réessaie.'; return; }
        const detail = [inv.groupeVille, inv.groupeDiscipline, inv.nombreMembres ? `${inv.nombreMembres} membre(s)` : ''].filter(Boolean).join(' • ');
        this.groupeTrouve = { nom: inv.groupeNom || 'Ce 2-0', detail };
      },
      error: err => { this.envoi = false; this.codeErreur = err?.error?.message || err?.error?.messageErreur || 'Code invalide ou expiré. Vérifie-le et réessaie.'; }
    });
  }

  envoyerDemande(): void {
    if (this.envoi) return;
    this.envoi = true;
    this.invitations.rejoindreGroupeConnecte({
      codeInvitation: this.code.trim().toUpperCase(), message: this.messageDemande, userId: this.auth.getUserId(), dateCreation: new Date()
    }).subscribe({
      next: () => { this.envoi = false; this.etape = 'envoye'; },
      error: err => {
        this.envoi = false;
        const msg = err?.error?.message || "Impossible d'envoyer la demande.";
        this.snackBar.open(msg, 'Fermer', { duration: 5000 });
      }
    });
  }

  // ── Création du 2-0 ────────────────────────────────────────────────────────
  private abreviation(): string {
    const mots = this.nom.trim().split(/\s+/).filter(m => m.length > 1 || /\p{L}/u.test(m));
    const sigle = mots.length >= 2 ? mots.map(m => m.charAt(0)).join('') : this.nom.trim().substring(0, 3);
    return sigle.substring(0, 4).toUpperCase();
  }

  creer(): void {
    if (this.envoi || !this.montantsValides) return;
    this.envoi = true;
    this.avertissement = '';
    const demarrage = {
      jourMatch: this.jour || null,
      heureMatch: this.heure || null,
      sanctions: this.sanctions,
      amendes: this.sanctions && this.amendes,
      montantJaune: this.sanctions && this.amendes ? this.montantJaune : null,
      montantRouge: this.sanctions && this.amendes ? this.montantRouge : null
    };
    this.groupes.addGroupe({ nom: this.nom.trim(), ville1: this.villeId, abreviation: this.abreviation(), discipline: 'Football' }).pipe(
      switchMap(g => this.auth.refreshUserInfo().pipe(
        switchMap(() => this.auth.getMesGroupes()),
        catchError(() => of([])),
        map(() => g)
      )),
      switchMap(g => this.groupes.demarrerGroupe(g.id, demarrage).pipe(
        map(() => ({ g, ok: true })),
        catchError(() => of({ g, ok: false }))
      ))
    ).subscribe({
      next: ({ g, ok }) => {
        this.envoi = false;
        this.groupeContext.notifyGroupeChanged(g.id);
        if (!ok) this.avertissement = "Certains réglages n'ont pas pu être appliqués. Tu pourras les faire dans la configuration.";
        this.invitations.getInvitation(g.id).subscribe({ next: i => this.invitation = i, error: () => { /* l'invitation se retrouve dans la configuration */ } });
        this.etape = 'pret';
      },
      error: err => {
        this.envoi = false;
        this.snackBar.open(err?.error?.message || 'Création impossible. Réessaie.', 'Fermer', { duration: 6000 });
      }
    });
  }

  partager(): void {
    if (!this.invitation) return;
    const texte = `Rejoins ${this.nom} sur My2-0 avec le code ${this.invitation.code} : ${this.invitation.lienComplet}`;
    if (navigator.share) {
      navigator.share({ title: this.nom, text: texte }).catch(() => { /* partage annulé */ });
      return;
    }
    navigator.clipboard?.writeText(texte).then(
      () => this.snackBar.open('Invitation copiée', 'OK', { duration: 2500 }),
      () => this.snackBar.open(texte, 'Fermer', { duration: 8000 })
    );
  }
}
