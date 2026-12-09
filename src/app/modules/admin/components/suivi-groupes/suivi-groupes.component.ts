import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import {
  AlerteGroupe, CanalGroupe, DetailGroupe, LigneGroupe, NiveauClub, NiveauGroupe, ReponseGroupes, ResponsableGroupe, ResultatRelanceGroupe, SuiviGroupesService
} from '../../../../core/services/suivi-groupes.service';
import { analyserTelephone } from '../../../../core/utils/telephone';
import { SuiviMatchsJourComponent } from './suivi-matchs-jour.component';

type Tri = 'PRIORITE' | 'DEMANDES' | 'ACTIVITE' | 'RECENT' | 'NOM';
type FiltreNiveau = 'TOUS' | NiveauGroupe;
type FiltreClub = 'TOUS' | 'ACTIFS' | NiveauClub;
const LIBELLE_CLUB: Record<NiveauClub, string> = { INSCRIT: 'Inscrit', DEMARRE: 'Démarré', ACTIF: 'Actif', REGULIER: 'Régulier', ENDORMI: 'Endormi' };
const AIDE_CLUB: Record<NiveauClub, string> = {
  INSCRIT: 'Le groupe existe, moins de 6 membres, aucune feuille de match saisie.',
  DEMARRE: '6 membres ou plus, mais aucune feuille de match saisie.',
  ACTIF: 'Au moins une feuille de match saisie et un match joué depuis moins de 60 jours.',
  REGULIER: 'Actif, avec au moins 2 matchs joués sur les 30 derniers jours.',
  ENDORMI: 'A déjà saisi une feuille, mais aucun match joué depuis plus de 60 jours.'
};

const LIBELLE_NIVEAU: Record<NiveauGroupe, string> = { NOUVEAU: 'Nouveau', ACTIF: 'Actif', EN_VEILLE: 'En veille', DORMANT: 'Dormant' };
const LIBELLE_CANAL: Record<string, string> = { NOTIFICATION: 'Notification', NOTIFICATION_AUTO: 'Notification auto', EMAIL: 'Email', APPEL: 'Appel', WHATSAPP: 'WhatsApp', NOTE: 'Note' };
const LIBELLE_SUJET: Record<string, string> = {
  DEMANDES: 'Demandes en attente', FEUILLES: 'Feuilles de match', SANS_MATCH: 'Aucun match prévu', DORMANT: 'Groupe dormant', RESP_INACTIF: 'Responsable absent',
  PEU_PEUPLE: 'Seul dans le groupe', SANS_COMPTE: 'Membres sans compte', SANS_SAISON: 'Saison à créer', CAISSE: 'Cotisations', GENERAL: 'Prise de nouvelles'
};

interface Fenetre { mode: 'NOTIFICATION' | 'EMAIL' | 'NOTE'; ligne: LigneGroupe; code: string; message: string; cible: number | null; }

/**
 * Suivi des groupes : lesquels vivent, lesquels s'endorment, lesquels attendent une réponse. Chaque groupe a un niveau d'activité, un
 * score de santé expliqué, et la liste de ce qu'il y a à faire (demandes d'adhésion en souffrance, feuilles non saisies, aucun match
 * prévu…) avec un bouton pour relancer son responsable, le message déjà rédigé. Les groupes à traiter en premier sont en tête.
 */
@Component({
  selector: 'app-suivi-groupes',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MatProgressSpinnerModule, MatSnackBarModule, SuiviMatchsJourComponent],
  template: `
    <div class="sg">
      <header class="sg-tete">
        <div>
          <h1><mat-icon>monitor_heart</mat-icon> Suivi des groupes</h1>
          <p>Qui vit, qui s'endort, qui attend une réponse : relance les responsables au bon moment.</p>
        </div>
        <button type="button" class="sg-rond" (click)="charger()" [disabled]="chargement" aria-label="Actualiser"><mat-icon>refresh</mat-icon></button>
      </header>

      <div class="sg-etat" *ngIf="chargement && !donnees"><mat-spinner diameter="34"></mat-spinner></div>
      <p class="sg-erreur" *ngIf="erreur" role="alert">{{ erreur }}</p>

      <ng-container *ngIf="donnees as d">
        <p class="sg-avert" *ngIf="d.avertissements?.length" role="status">
          <mat-icon>warning</mat-icon>
          <span>Certaines données n'ont pas pu être lues ({{ d.avertissements.join(', ') }}) : les chiffres concernés sont incomplets. Voir les journaux du serveur.</span>
        </p>

        <!-- ── Qui joue quel jour et qui a rempli sa feuille ── -->
        <app-suivi-matchs-jour></app-suivi-matchs-jour>

        <!-- ── Clubs : ce qu'ils ont réellement fait (feuilles de match saisies) ── -->
        <p class="sg-titre-kpi">Clubs <small>d'après les feuilles de match saisies</small></p>
        <section class="sg-kpis sg-kpis-clubs">
          <button type="button" class="sg-kpi ok" (click)="seulementClub('ACTIFS')" title="Actif ou régulier : au moins une feuille saisie et un match joué depuis moins de 60 jours"><strong>{{ nbClub('ACTIF') + nbClub('REGULIER') }}</strong><span>Clubs actifs</span></button>
          <button type="button" class="sg-kpi ok" (click)="seulementClub('REGULIER')" [title]="aideClub('REGULIER')"><strong>{{ nbClub('REGULIER') }}</strong><span>dont réguliers</span></button>
          <button type="button" class="sg-kpi veille" (click)="seulementClub('ENDORMI')" [title]="aideClub('ENDORMI')"><strong>{{ nbClub('ENDORMI') }}</strong><span>Endormis</span></button>
          <button type="button" class="sg-kpi" (click)="seulementClub('DEMARRE')" [title]="aideClub('DEMARRE')"><strong>{{ nbClub('DEMARRE') }}</strong><span>Démarrés sans feuille</span></button>
          <button type="button" class="sg-kpi alerte" (click)="seulementClub('INSCRIT')" [title]="aideClub('INSCRIT')"><strong>{{ nbClub('INSCRIT') }}</strong><span>Inscrits</span></button>
        </section>

        <p class="sg-titre-kpi">Activité dans l'application <small>connexions, annonces, caisse</small></p>
        <!-- ── Chiffres clés ── -->
        <section class="sg-kpis">
          <button type="button" class="sg-kpi" (click)="reinitialiser()"><strong>{{ d.resume.groupes }}</strong><span>Groupes</span></button>
          <button type="button" class="sg-kpi ok" (click)="seulementNiveau('ACTIF')"><strong>{{ d.resume.actifs }}</strong><span>Actifs</span></button>
          <button type="button" class="sg-kpi" (click)="seulementNiveau('NOUVEAU')"><strong>{{ d.resume.nouveaux }}</strong><span>Nouveaux</span></button>
          <button type="button" class="sg-kpi veille" (click)="seulementNiveau('EN_VEILLE')"><strong>{{ d.resume.enVeille }}</strong><span>En veille</span></button>
          <button type="button" class="sg-kpi alerte" (click)="seulementNiveau('DORMANT')"><strong>{{ d.resume.dormants }}</strong><span>Dormants</span></button>
          <button type="button" class="sg-kpi alerte" (click)="seulementDemandes()"><strong>{{ d.resume.demandesEnAttente }}</strong><span>Demandes en attente · {{ d.resume.groupesAvecDemandes }} groupe{{ d.resume.groupesAvecDemandes > 1 ? 's' : '' }}</span></button>
          <button type="button" class="sg-kpi alerte" (click)="seulementARelancer()"><strong>{{ d.resume.aRelancer }}</strong><span>À relancer</span></button>
        </section>

        <!-- ── Filtres ── -->
        <section class="sg-filtres">
          <div class="sg-recherche">
            <mat-icon>search</mat-icon>
            <input type="search" [(ngModel)]="recherche" (ngModelChange)="appliquer()" placeholder="Groupe, ville ou responsable" aria-label="Rechercher">
          </div>
          <div class="sg-ligne">
            <select [(ngModel)]="club" (ngModelChange)="appliquer()" aria-label="Niveau du club">
              <option value="TOUS">Tous les clubs</option>
              <option value="ACTIFS">Clubs actifs (actifs + réguliers)</option>
              <option value="REGULIER">Réguliers</option>
              <option value="ACTIF">Actifs</option>
              <option value="ENDORMI">Endormis</option>
              <option value="DEMARRE">Démarrés sans feuille</option>
              <option value="INSCRIT">Inscrits</option>
            </select>
            <select [(ngModel)]="niveau" (ngModelChange)="appliquer()" aria-label="Niveau d'activité">
              <option value="TOUS">Tous les niveaux</option>
              <option value="NOUVEAU">Nouveaux</option>
              <option value="ACTIF">Actifs</option>
              <option value="EN_VEILLE">En veille</option>
              <option value="DORMANT">Dormants</option>
            </select>
            <select [(ngModel)]="tri" (ngModelChange)="appliquer()" aria-label="Trier">
              <option value="PRIORITE">À traiter en premier</option>
              <option value="DEMANDES">Plus de demandes en attente</option>
              <option value="ACTIVITE">Moins actifs d'abord</option>
              <option value="RECENT">Plus récents d'abord</option>
              <option value="NOM">Nom A → Z</option>
            </select>
          </div>
          <div class="sg-puces">
            <button type="button" [class.on]="demandesSeulement" (click)="demandesSeulement = !demandesSeulement; appliquer()">Demandes en attente</button>
            <button type="button" [class.on]="sansMatch" (click)="sansMatch = !sansMatch; appliquer()">Sans match à venir</button>
            <button type="button" [class.on]="feuilles" (click)="feuilles = !feuilles; appliquer()">Feuilles manquantes</button>
            <button type="button" [class.on]="respAbsent" (click)="respAbsent = !respAbsent; appliquer()">Responsable absent</button>
            <button type="button" [class.on]="aRelancer" (click)="aRelancer = !aRelancer; appliquer()">À relancer</button>
            <button type="button" class="effacer" *ngIf="filtresActifs" (click)="reinitialiser()">Effacer</button>
          </div>
          <p class="sg-compte">{{ filtrees.length }} groupe{{ filtrees.length > 1 ? 's' : '' }}</p>
        </section>

        <p class="sg-vide" *ngIf="!filtrees.length">Aucun groupe ne correspond.</p>

        <!-- ── Liste ── -->
        <article class="sg-carte" *ngFor="let g of filtrees; trackBy: suivi" [attr.data-niveau]="g.niveau">
          <div class="sg-carte-tete">
            <div class="sg-identite">
              <strong>{{ g.nom }}</strong>
              <small>{{ g.discipline || 'Discipline ?' }}<ng-container *ngIf="g.ville"> · {{ g.ville }}</ng-container> · créé il y a {{ g.ageJours }} j</small>
            </div>
            <span class="sg-club" *ngIf="g.niveauClub" [attr.data-club]="g.niveauClub" [title]="aideClub(g.niveauClub)">Club {{ libelleClub(g.niveauClub).toLowerCase() }}</span>
            <span class="sg-niveau" [attr.data-niveau]="g.niveau">{{ libelleNiveau(g.niveau) }}</span>
          </div>

          <div class="sg-score" [attr.aria-label]="'Score de santé ' + g.score + ' sur 100'">
            <div class="sg-score-barre"><span [style.width.%]="g.score" [attr.data-niveau]="classeScore(g.score)"></span></div>
            <span class="sg-score-nb">{{ g.score }}<small>/100</small></span>
          </div>

          <div class="sg-chiffres">
            <div class="sg-chiffre" [class.mauvais]="g.membres <= 1">
              <strong>{{ g.membres }}</strong><span>membre{{ g.membres > 1 ? 's' : '' }}</span>
              <small>{{ g.membresAvecCompte }} avec compte · {{ g.membresActifs14j }} vu{{ g.membresActifs14j > 1 ? 's' : '' }} (14 j)</small>
            </div>
            <div class="sg-chiffre" [class.mauvais]="g.demandesEnAttente > 0 && (g.joursDemandeLaPlusAncienne ?? 0) >= 3" [class.attention]="g.demandesEnAttente > 0">
              <strong>{{ g.demandesEnAttente }}</strong><span>demande{{ g.demandesEnAttente > 1 ? 's' : '' }} en attente</span>
              <small *ngIf="g.demandesEnAttente">la plus ancienne : {{ g.joursDemandeLaPlusAncienne }} j</small>
              <small *ngIf="!g.demandesEnAttente">rien à traiter</small>
            </div>
            <div class="sg-chiffre" [class.attention]="g.matchsAVenir === 0">
              <strong>{{ g.prochainMatch ? (g.joursAvantProchainMatch === 0 ? "auj." : 'J-' + g.joursAvantProchainMatch) : '—' }}</strong><span>prochain match</span>
              <small *ngIf="g.prochainMatch">{{ g.prochainMatch | date:'dd/MM' }} · {{ g.matchsAVenir }} prévu{{ g.matchsAVenir > 1 ? 's' : '' }}</small>
              <small *ngIf="!g.prochainMatch">aucun de prévu</small>
            </div>
          </div>

          <p class="sg-vie">
            <mat-icon>schedule</mat-icon>
            <span>{{ g.derniereActivite ? 'Dernière activité ' + depuis(g.joursSansActivite) : 'Aucune activité enregistrée' }}</span>
            <em>· {{ g.matchsTotal }} match{{ g.matchsTotal > 1 ? 's' : '' }} · caisse {{ g.mouvements30j }} (30 j) · annonces {{ g.annonces30j }} (30 j)</em>
          </p>

          <!-- ── À faire ── -->
          <ul class="sg-alertes" *ngIf="g.alertes.length">
            <li *ngFor="let a of g.alertes" [attr.data-gravite]="a.gravite">
              <mat-icon>{{ a.gravite === 'HAUTE' ? 'error' : (a.gravite === 'MOYENNE' ? 'warning' : 'info') }}</mat-icon>
              <div class="sg-alerte-texte">
                <strong>{{ a.titre }}</strong>
                <small>{{ a.detail }}</small>
              </div>
              <button type="button" class="sg-mini" *ngIf="a.conseil && g.joignable" (click)="ouvrirNotification(g, a)" [attr.aria-label]="'Relancer : ' + a.titre"><mat-icon>notifications</mat-icon> Relancer</button>
            </li>
          </ul>
          <p class="sg-ok" *ngIf="!g.alertes.length"><mat-icon>check_circle</mat-icon> Rien à signaler.</p>

          <!-- ── Responsables ── -->
          <div class="sg-resps">
            <div class="sg-resp" *ngFor="let r of g.responsables">
              <span class="sg-resp-nom"><mat-icon>shield_person</mat-icon> {{ r.nom }}</span>
              <small>{{ r.derniereActivite ? 'vu ' + depuisDate(r.derniereActivite) : 'jamais vu' }}<ng-container *ngIf="!r.appareil"> · aucun appareil (pas de notification)</ng-container></small>
              <span class="sg-resp-actions">
                <a class="sg-act" *ngIf="r.tel" [href]="lienAppel(r)" (click)="tracer(g, r, 'APPEL')" aria-label="Appeler"><mat-icon>call</mat-icon></a>
                <a class="sg-act wa" *ngIf="lienWhatsApp(g, r) as wa" [href]="wa" target="_blank" rel="noopener" (click)="tracer(g, r, 'WHATSAPP')" aria-label="WhatsApp"><mat-icon>chat</mat-icon></a>
                <button type="button" class="sg-act" *ngIf="r.appareil" (click)="ouvrirNotificationPour(g, r)" aria-label="Notifier"><mat-icon>notifications</mat-icon></button>
                <button type="button" class="sg-act" *ngIf="r.email" (click)="ouvrirEmailPour(g, r)" aria-label="Envoyer un email"><mat-icon>mail</mat-icon></button>
              </span>
            </div>
            <p class="sg-sans-resp" *ngIf="!g.responsables.length"><mat-icon>person_off</mat-icon> Aucun responsable : personne à relancer.</p>
          </div>

          <p class="sg-relance" *ngIf="g.derniereRelance">
            <mat-icon>campaign</mat-icon>
            Dernière relance {{ depuis(g.joursDepuisRelance) }} · {{ libelleCanal(g.derniereRelance.canal) }}<ng-container *ngIf="g.derniereRelance.code"> · {{ libelleSujet(g.derniereRelance.code) }}</ng-container>
            <span class="sg-badge" *ngIf="g.relanceRecente">on attend sa réponse</span>
            <em *ngIf="g.nbRelances > 1">({{ g.nbRelances }} au total)</em>
          </p>

          <div class="sg-actions">
            <button type="button" class="sg-act-large" *ngIf="g.joignable" (click)="ouvrirNotification(g, null)"><mat-icon>notifications</mat-icon><span>Notifier</span></button>
            <button type="button" class="sg-act-large" *ngIf="avecEmail(g)" (click)="ouvrirEmail(g)"><mat-icon>mail</mat-icon><span>Email</span></button>
            <button type="button" class="sg-act-large" (click)="ouvrirNote(g)"><mat-icon>edit_note</mat-icon><span>Note</span></button>
            <button type="button" class="sg-act-large detail" (click)="basculer(g)" [attr.aria-expanded]="ouvert === g.id"><mat-icon>{{ ouvert === g.id ? 'expand_less' : 'expand_more' }}</mat-icon><span>Détail</span></button>
          </div>

          <!-- ── Détail ── -->
          <div class="sg-detail" *ngIf="ouvert === g.id">
            <h3>Pourquoi ce score ({{ g.score }}/100)</h3>
            <ul class="sg-compo">
              <li *ngFor="let c of g.composantes">
                <span class="sg-compo-nom">{{ c.libelle }}</span>
                <span class="sg-compo-barre"><span [style.width.%]="100 * c.points / c.max"></span></span>
                <span class="sg-compo-pts">{{ c.points }}/{{ c.max }}</span>
                <small>{{ c.detail }}</small>
              </li>
            </ul>

            <h3>Qui attend une réponse</h3>
            <p class="sg-vide" *ngIf="detailChargement">Chargement…</p>
            <p class="sg-vide" *ngIf="!detailChargement && detail && !detail.demandeurs.length">Aucune demande en attente.</p>
            <ul class="sg-liste" *ngIf="detail?.demandeurs?.length">
              <li *ngFor="let p of detail!.demandeurs">
                <strong>{{ p.username }}</strong>
                <small>{{ p.email || 'pas d\\'e-mail' }}</small>
                <em>{{ p.jours === null ? '' : 'depuis ' + p.jours + ' j' }}</em>
              </li>
            </ul>

            <h3>Invitations et saison</h3>
            <p class="sg-info">
              {{ g.liensInvitationActifs }} lien{{ g.liensInvitationActifs > 1 ? 's' : '' }} d'invitation actif{{ g.liensInvitationActifs > 1 ? 's' : '' }} · {{ g.utilisationsInvitations }} utilisation{{ g.utilisationsInvitations > 1 ? 's' : '' }} ·
              saison {{ g.saisonActive ? 'active' : 'absente' }} · cotisations {{ g.finances ? 'configurées' : 'non configurées' }}
            </p>

            <h3>Relances de ce groupe</h3>
            <p class="sg-vide" *ngIf="!detailChargement && detail && !detail.journal.length">Aucune relance pour l'instant.</p>
            <ul class="sg-journal" *ngIf="detail?.journal?.length">
              <li *ngFor="let j of detail!.journal">
                <strong>{{ libelleCanal(j.canal) }}<ng-container *ngIf="j.code"> · {{ libelleSujet(j.code) }}</ng-container></strong>
                <small>{{ j.creeLe | date:'dd/MM/yyyy HH:mm' }}<ng-container *ngIf="j.responsable"> · à {{ j.responsable }}</ng-container><ng-container *ngIf="j.par"> · par {{ j.par }}</ng-container></small>
                <span class="sg-non-livree" *ngIf="j.livree === false">non remise</span>
                <p *ngIf="j.message">{{ j.message }}</p>
              </li>
            </ul>
          </div>
        </article>
      </ng-container>
    </div>

    <!-- ── Fenêtre : notification ou note ── -->
    <div class="sg-voile" *ngIf="fenetre" (click)="fermerFenetre()"></div>
    <div class="sg-fenetre" *ngIf="fenetre as f" role="dialog" [attr.aria-label]="titreFenetre(f.mode)">
      <h2>{{ titreFenetre(f.mode) }}</h2>
      <p class="sg-fenetre-sous">{{ f.ligne.nom }}<ng-container *ngIf="f.code"> · {{ libelleSujet(f.code) }}</ng-container></p>
      <label class="sg-cible" *ngIf="f.ligne.responsables.length > 1">
        <span>À qui ?</span>
        <select [(ngModel)]="f.cible">
          <option [ngValue]="null">Tous les responsables</option>
          <option *ngFor="let r of f.ligne.responsables" [ngValue]="r.userId">{{ r.nom }}</option>
        </select>
      </label>
      <p class="sg-avert-fenetre" *ngIf="f.mode === 'EMAIL' && sansEmail(f)"><mat-icon>mail_off</mat-icon> Au moins un responsable n'a pas d'adresse email : il ne recevra rien.</p>
      <p class="sg-avert-fenetre" *ngIf="f.mode === 'NOTIFICATION' && sansAppareil(f)"><mat-icon>notifications_off</mat-icon> Au moins un responsable n'a aucun appareil : il verra le message dans sa boîte de réception, sans notification sur son téléphone.</p>
      <textarea rows="5" maxlength="500" [(ngModel)]="f.message"
                [placeholder]="f.mode !== 'NOTE' ? 'Message' : 'Ex. : appelé, il répond qu\\'il traite les demandes ce soir'"></textarea>
      <small class="sg-compteur">{{ f.message.length }} / 500</small>
      <div class="sg-fenetre-actions">
        <button type="button" class="sg-secondaire" (click)="fermerFenetre()">Annuler</button>
        <button type="button" class="sg-principal" [disabled]="envoi || !f.message.trim()" (click)="envoyerFenetre()">
          <mat-spinner *ngIf="envoi" diameter="20"></mat-spinner><span *ngIf="!envoi">{{ f.mode !== 'NOTE' ? 'Envoyer' : 'Enregistrer' }}</span>
        </button>
      </div>
    </div>
  `,
  styles: [`
    .sg { max-width: 980px; margin: 0 auto; padding: 12px 14px 96px; color: var(--text-primary); }
    .sg-tete { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 10px; }
    .sg-tete h1 { display: flex; align-items: center; gap: 8px; font-size: 21px; margin: 0 0 2px; }
    .sg-tete h1 mat-icon { color: var(--primary-color); }
    .sg-tete p { margin: 0; color: var(--text-secondary); font-size: 14px; }
    .sg-rond { flex: none; width: 44px; height: 44px; border-radius: 50%; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: var(--background-primary); color: inherit; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .sg-etat { text-align: center; padding: 40px 0; }
    .sg-erreur { color: #dc2626; font-size: 14px; }
    .sg-vide { color: var(--text-secondary); font-style: italic; font-size: 14px; }
    .sg-avert { display: flex; gap: 8px; align-items: flex-start; margin: 0 0 12px; padding: 10px 12px; border-radius: 12px; font-size: 13.5px; background: color-mix(in srgb, #f59e0b 18%, transparent); }
    .sg-avert mat-icon { flex: none; font-size: 20px; width: 20px; height: 20px; color: #b45309; }

    .sg-kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 14px; }
    .sg-kpi { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; min-height: 66px; padding: 8px 4px; border-radius: 14px; cursor: pointer; color: inherit; text-align: center;
      border: 1px solid var(--border-color, rgba(128,128,128,.3)); background: var(--background-primary); }
    .sg-kpi strong { font-size: 22px; line-height: 1; }
    .sg-kpi span { font-size: 11.5px; color: var(--text-secondary); }
    .sg-kpi.ok strong { color: #16a34a; } .sg-kpi.veille strong { color: #d97706; } .sg-kpi.alerte strong { color: #dc2626; }
    @media (min-width: 720px) { .sg-kpis { grid-template-columns: repeat(7, 1fr); } }

    .sg-filtres { margin-bottom: 12px; display: grid; gap: 8px; }
    .sg-recherche { display: flex; align-items: center; gap: 8px; padding: 0 12px; min-height: 46px; border-radius: 12px; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: var(--background-primary); }
    .sg-recherche input { flex: 1; border: 0; background: transparent; color: inherit; font-size: 16px; outline: none; min-width: 0; }
    .sg-ligne { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .sg-ligne select, .sg-cible select { min-height: 44px; border-radius: 12px; padding: 0 10px; font-size: 15px; color: inherit; background: var(--background-primary); border: 1px solid var(--border-color, rgba(128,128,128,.4)); width: 100%; }
    .sg-puces { display: flex; flex-wrap: wrap; gap: 8px; }
    .sg-puces button { min-height: 38px; padding: 0 14px; border-radius: 999px; font-size: 14px; cursor: pointer; color: inherit; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; }
    .sg-puces button.on { background: var(--primary-color); color: #fff; border-color: transparent; }
    .sg-puces button.effacer { border-style: dashed; color: var(--text-secondary); }
    .sg-compte { margin: 0; font-size: 13px; color: var(--text-secondary); }

    .sg-carte { margin-bottom: 12px; padding: 12px; border-radius: 18px; border: 1px solid var(--border-color, rgba(128,128,128,.3)); background: var(--background-primary); border-left-width: 5px; }
    .sg-carte[data-niveau='ACTIF'] { border-left-color: #16a34a; } .sg-carte[data-niveau='NOUVEAU'] { border-left-color: #2563eb; }
    .sg-carte[data-niveau='EN_VEILLE'] { border-left-color: #f59e0b; } .sg-carte[data-niveau='DORMANT'] { border-left-color: #dc2626; }
    .sg-carte-tete { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
    .sg-identite { min-width: 0; display: flex; flex-direction: column; }
    .sg-identite strong { font-size: 17px; overflow-wrap: anywhere; }
    .sg-identite small { color: var(--text-secondary); font-size: 12.5px; }
    .sg-titre-kpi { margin: 4px 0 6px; font-size: 14px; font-weight: 700; } .sg-titre-kpi small { font-weight: 400; opacity: .65; margin-left: 6px; }
    .sg-kpis-clubs { grid-template-columns: repeat(5, 1fr); }
    @media (max-width: 640px) { .sg-kpis-clubs { grid-template-columns: repeat(3, 1fr); } }
    .sg-club { flex: none; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; background: rgba(128,128,128,.16); margin-left: auto; margin-right: 6px; }
    .sg-club[data-club='REGULIER'], .sg-club[data-club='ACTIF'] { background: color-mix(in srgb, #16a34a 20%, transparent); color: #15803d; }
    .sg-club[data-club='ENDORMI'] { background: color-mix(in srgb, #f59e0b 22%, transparent); color: #b45309; }
    .sg-club[data-club='INSCRIT'] { background: color-mix(in srgb, #dc2626 14%, transparent); color: #b91c1c; }
    .sg-niveau { flex: none; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; background: rgba(128,128,128,.16); }
    .sg-niveau[data-niveau='ACTIF'] { background: color-mix(in srgb, #16a34a 20%, transparent); color: #15803d; }
    .sg-niveau[data-niveau='NOUVEAU'] { background: color-mix(in srgb, #2563eb 18%, transparent); color: #1d4ed8; }
    .sg-niveau[data-niveau='EN_VEILLE'] { background: color-mix(in srgb, #f59e0b 22%, transparent); color: #b45309; }
    .sg-niveau[data-niveau='DORMANT'] { background: color-mix(in srgb, #dc2626 18%, transparent); color: #b91c1c; }

    .sg-score { display: flex; align-items: center; gap: 10px; margin: 10px 0 8px; }
    .sg-score-barre { flex: 1; height: 8px; border-radius: 999px; background: rgba(128,128,128,.2); overflow: hidden; }
    .sg-score-barre span { display: block; height: 100%; border-radius: 999px; background: #16a34a; }
    .sg-score-barre span[data-niveau='moyen'] { background: #f59e0b; } .sg-score-barre span[data-niveau='bas'] { background: #dc2626; }
    .sg-score-nb { font-weight: 700; font-size: 15px; min-width: 52px; text-align: right; } .sg-score-nb small { font-weight: 400; color: var(--text-secondary); }

    .sg-chiffres { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
    .sg-chiffre { display: flex; flex-direction: column; padding: 8px; border-radius: 12px; background: rgba(128,128,128,.1); min-width: 0; }
    .sg-chiffre strong { font-size: 20px; line-height: 1.1; }
    .sg-chiffre span { font-size: 12px; color: var(--text-secondary); }
    .sg-chiffre small { font-size: 11px; color: var(--text-secondary); overflow-wrap: anywhere; }
    .sg-chiffre.attention { background: color-mix(in srgb, #f59e0b 20%, transparent); }
    .sg-chiffre.mauvais { background: color-mix(in srgb, #dc2626 16%, transparent); } .sg-chiffre.mauvais strong { color: #dc2626; }

    .sg-vie { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; margin: 8px 0 0; font-size: 13px; color: var(--text-secondary); }
    .sg-vie mat-icon { font-size: 18px; width: 18px; height: 18px; } .sg-vie em { font-style: normal; }

    .sg-alertes { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 6px; }
    .sg-alertes li { display: grid; grid-template-columns: auto 1fr auto; gap: 8px; align-items: center; padding: 8px 10px; border-radius: 12px; background: rgba(128,128,128,.1); }
    .sg-alertes li[data-gravite='HAUTE'] { background: color-mix(in srgb, #dc2626 14%, transparent); } .sg-alertes li[data-gravite='HAUTE'] > mat-icon { color: #dc2626; }
    .sg-alertes li[data-gravite='MOYENNE'] { background: color-mix(in srgb, #f59e0b 18%, transparent); } .sg-alertes li[data-gravite='MOYENNE'] > mat-icon { color: #b45309; }
    .sg-alertes li[data-gravite='BASSE'] > mat-icon { color: var(--text-secondary); }
    .sg-alerte-texte { display: flex; flex-direction: column; min-width: 0; }
    .sg-alerte-texte strong { font-size: 14px; } .sg-alerte-texte small { font-size: 12.5px; color: var(--text-secondary); overflow-wrap: anywhere; }
    .sg-mini { display: inline-flex; align-items: center; gap: 4px; min-height: 40px; padding: 0 12px; border-radius: 999px; border: 0; cursor: pointer; background: var(--primary-color); color: #fff; font-size: 13px; font-weight: 600; }
    .sg-mini mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .sg-ok { display: flex; align-items: center; gap: 6px; margin: 10px 0 0; color: #15803d; font-size: 14px; }

    .sg-resps { margin-top: 10px; display: grid; gap: 6px; }
    .sg-resp { display: grid; grid-template-columns: 1fr auto; column-gap: 8px; align-items: center; padding: 8px 10px; border-radius: 12px; border: 1px solid var(--border-color, rgba(128,128,128,.25)); }
    .sg-resp-nom { display: flex; align-items: center; gap: 6px; font-weight: 600; font-size: 14px; overflow-wrap: anywhere; } .sg-resp-nom mat-icon { font-size: 18px; width: 18px; height: 18px; color: var(--text-secondary); }
    .sg-resp small { grid-column: 1; font-size: 12px; color: var(--text-secondary); }
    .sg-resp-actions { grid-column: 2; grid-row: 1 / span 2; display: flex; gap: 6px; }
    .sg-act { width: 44px; height: 44px; border-radius: 50%; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; color: inherit; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; text-decoration: none; }
    .sg-act.wa { color: #16a34a; }
    .sg-sans-resp { display: flex; align-items: center; gap: 6px; margin: 0; font-size: 13px; color: #dc2626; }
    .sg-relance { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; margin: 10px 0 0; font-size: 12.5px; color: var(--text-secondary); }
    .sg-relance mat-icon { font-size: 18px; width: 18px; height: 18px; } .sg-relance em { font-style: normal; }
    .sg-badge { padding: 2px 8px; border-radius: 999px; font-size: 11.5px; background: color-mix(in srgb, #2563eb 16%, transparent); color: #1d4ed8; }

    .sg-actions { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 10px; }
    .sg-act-large { min-height: 46px; border-radius: 12px; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; color: inherit; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px; font-size: 14px; }

    .sg-detail { margin-top: 10px; padding-top: 6px; border-top: 1px dashed var(--border-color, rgba(128,128,128,.4)); }
    .sg-detail h3 { margin: 12px 0 6px; font-size: 14px; }
    .sg-compo, .sg-liste, .sg-journal { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
    .sg-compo li { display: grid; grid-template-columns: 1fr 90px 44px; gap: 2px 8px; align-items: center; font-size: 13px; }
    .sg-compo-barre { height: 6px; border-radius: 999px; background: rgba(128,128,128,.2); overflow: hidden; } .sg-compo-barre span { display: block; height: 100%; background: var(--primary-color); }
    .sg-compo-pts { text-align: right; font-variant-numeric: tabular-nums; } .sg-compo small { grid-column: 1 / -1; color: var(--text-secondary); font-size: 12px; }
    .sg-liste li { display: grid; grid-template-columns: 1fr auto; font-size: 13px; } .sg-liste small { grid-column: 1; color: var(--text-secondary); } .sg-liste em { grid-row: 1 / span 2; grid-column: 2; font-style: normal; align-self: center; color: #b45309; }
    .sg-info { margin: 0; font-size: 13px; color: var(--text-secondary); }
    .sg-journal li { font-size: 13px; } .sg-journal small { display: block; color: var(--text-secondary); } .sg-journal p { margin: 2px 0 0; }
    .sg-non-livree { color: #b45309; font-size: 12px; }

    .sg-voile { position: fixed; inset: 0; background: rgba(0,0,0,.45); z-index: 1100; }
    .sg-fenetre { position: fixed; z-index: 1101; left: 50%; transform: translateX(-50%); bottom: 0; width: min(560px, 100%); padding: 16px 16px calc(16px + env(safe-area-inset-bottom)); border-radius: 20px 20px 0 0; background: var(--background-primary); color: var(--text-primary); box-shadow: 0 -8px 30px rgba(0,0,0,.3); max-height: 92vh; overflow: auto; }
    /* Menu du bas visible (< 1024 px) : la fenêtre se pose au-dessus de lui, sinon « Envoyer » passe dessous */
    @media (max-width: 1023px) {
      .sg-fenetre { bottom: calc(64px + env(safe-area-inset-bottom)); padding-bottom: 16px; border-radius: 20px; max-height: calc(100dvh - 64px - env(safe-area-inset-bottom) - 16px); }
    }
    .sg-fenetre h2 { margin: 0 0 4px; font-size: 18px; } .sg-fenetre-sous { margin: 0 0 10px; color: var(--text-secondary); font-size: 13.5px; }
    .sg-fenetre textarea { width: 100%; box-sizing: border-box; border-radius: 12px; padding: 10px; font-size: 16px; color: inherit; background: var(--background-primary); border: 1px solid var(--border-color, rgba(128,128,128,.5)); resize: vertical; }
    .sg-cible { display: grid; gap: 4px; margin-bottom: 10px; font-size: 13.5px; }
    .sg-avert-fenetre { display: flex; gap: 6px; align-items: flex-start; font-size: 13px; color: #b45309; margin: 0 0 8px; }
    .sg-compteur { display: block; text-align: right; color: var(--text-secondary); }
    .sg-fenetre-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 10px; }
    .sg-fenetre-actions button { min-height: 46px; padding: 0 20px; border-radius: 12px; font-size: 15px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
    .sg-secondaire { border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; color: inherit; }
    .sg-principal { border: 0; background: var(--primary-color); color: #fff; } .sg-principal:disabled { opacity: .5; }
  `]
})
export class SuiviGroupesComponent implements OnInit {
  donnees: ReponseGroupes | null = null;
  chargement = false;
  erreur = '';

  // filtres
  recherche = '';
  niveau: FiltreNiveau = 'TOUS';
  club: FiltreClub = 'TOUS';
  tri: Tri = 'PRIORITE';
  demandesSeulement = false;
  sansMatch = false;
  feuilles = false;
  respAbsent = false;
  aRelancer = false;
  filtrees: LigneGroupe[] = [];

  // détail déplié
  ouvert: number | null = null;
  detail: DetailGroupe | null = null;
  detailChargement = false;

  // fenêtre de relance
  fenetre: Fenetre | null = null;
  envoi = false;

  constructor(private api: SuiviGroupesService, private snack: MatSnackBar) {}

  ngOnInit(): void { this.charger(); }

  charger(): void {
    this.chargement = true;
    this.erreur = '';
    this.api.suivi().subscribe({
      next: d => { this.donnees = d; this.chargement = false; this.appliquer(); },
      error: e => { this.chargement = false; this.erreur = e?.error?.message || 'Chargement impossible.'; }
    });
  }

  suivi(_: number, g: LigneGroupe): number { return g.id; }

  get filtresActifs(): boolean {
    return !!this.recherche.trim() || this.niveau !== 'TOUS' || this.club !== 'TOUS' || this.demandesSeulement || this.sansMatch || this.feuilles || this.respAbsent || this.aRelancer;
  }

  appliquer(): void {
    const q = this.recherche.trim().toLowerCase();
    let l = (this.donnees?.groupes ?? []).filter(g => {
      if (this.niveau !== 'TOUS' && g.niveau !== this.niveau) return false;
      if (this.club === 'ACTIFS' ? !(g.niveauClub === 'ACTIF' || g.niveauClub === 'REGULIER') : this.club !== 'TOUS' && g.niveauClub !== this.club) return false;
      if (this.demandesSeulement && !g.demandesEnAttente) return false;
      if (this.sansMatch && g.matchsAVenir > 0) return false;
      if (this.feuilles && !g.matchsPassesSansFeuille30j) return false;
      if (this.respAbsent && !g.alertes.some(a => a.code === 'RESP_INACTIF' || a.code === 'SANS_RESP')) return false;
      if (this.aRelancer && !g.aRelancer) return false;
      if (!q) return true;
      return (g.nom ?? '').toLowerCase().includes(q) || (g.ville ?? '').toLowerCase().includes(q) || (g.discipline ?? '').toLowerCase().includes(q)
        || g.responsables.some(r => (r.nom ?? '').toLowerCase().includes(q) || (r.username ?? '').toLowerCase().includes(q));
    });
    const cree = (g: LigneGroupe) => (g.creeLe ? new Date(g.creeLe).getTime() : 0);
    switch (this.tri) {
      case 'DEMANDES': l = [...l].sort((a, b) => b.demandesEnAttente - a.demandesEnAttente || (b.joursDemandeLaPlusAncienne ?? 0) - (a.joursDemandeLaPlusAncienne ?? 0)); break;
      case 'ACTIVITE': l = [...l].sort((a, b) => a.score - b.score); break;
      case 'RECENT': l = [...l].sort((a, b) => cree(b) - cree(a)); break;
      case 'NOM': l = [...l].sort((a, b) => (a.nom ?? '').localeCompare(b.nom ?? '', 'fr')); break;
      default: l = [...l].sort((a, b) => b.priorite - a.priorite);
    }
    this.filtrees = l;
  }

  reinitialiser(): void {
    this.recherche = ''; this.niveau = 'TOUS'; this.club = 'TOUS'; this.demandesSeulement = false; this.sansMatch = false; this.feuilles = false; this.respAbsent = false; this.aRelancer = false;
    this.appliquer();
  }

  seulementNiveau(n: NiveauGroupe): void { this.reinitialiser(); this.niveau = n; this.appliquer(); }
  seulementClub(c: FiltreClub): void { this.reinitialiser(); this.club = c; this.appliquer(); }
  libelleClub(c: NiveauClub | null): string { return c ? LIBELLE_CLUB[c] : '—'; }
  aideClub(c: NiveauClub | null): string { return c ? AIDE_CLUB[c] : ''; }
  nbClub(c: NiveauClub): number { return this.donnees?.resume.clubsParNiveau?.[c] ?? 0; }
  seulementDemandes(): void { this.reinitialiser(); this.demandesSeulement = true; this.tri = 'DEMANDES'; this.appliquer(); }
  seulementARelancer(): void { this.reinitialiser(); this.aRelancer = true; this.tri = 'PRIORITE'; this.appliquer(); }

  // ── Libellés ──
  libelleNiveau(n: NiveauGroupe): string { return LIBELLE_NIVEAU[n] ?? n; }
  libelleCanal(c: string | null): string { return c ? (LIBELLE_CANAL[c] ?? c) : ''; }
  libelleSujet(c: string | null): string { return c ? (LIBELLE_SUJET[c] ?? c) : ''; }
  classeScore(s: number): string { return s >= 60 ? 'bon' : s >= 30 ? 'moyen' : 'bas'; }

  /** « aujourd'hui », « hier », « il y a 5 j » */
  depuis(jours: number | null): string {
    if (jours === null || jours === undefined) return '';
    return jours === 0 ? "aujourd'hui" : jours === 1 ? 'hier' : 'il y a ' + jours + ' j';
  }
  depuisDate(iso: string): string {
    return this.depuis(Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)));
  }

  // ── Contacter un responsable ──
  lienAppel(r: ResponsableGroupe): string {
    const t = analyserTelephone(r.tel);
    return 'tel:' + (t?.international ? '+' + t.international : (r.tel ?? ''));
  }

  /** Lien WhatsApp seulement quand le pays du numéro est connu (sinon le message partirait au mauvais numéro). */
  lienWhatsApp(g: LigneGroupe, r: ResponsableGroupe): string | null {
    const t = analyserTelephone(r.tel);
    if (!t || !t.international || t.aConfirmer) return null;
    const sujet = g.alertes[0]?.conseil || '';
    return 'https://wa.me/' + t.international + (sujet ? '?text=' + encodeURIComponent('Bonjour ' + r.nom + ', ' + sujet) : '');
  }

  /** L'appel ou le WhatsApp se fait hors de l'appli : on n'en garde que la trace (facultative, jamais bloquante). */
  tracer(g: LigneGroupe, r: ResponsableGroupe, canal: 'APPEL' | 'WHATSAPP'): void {
    const sujet = g.alertes[0]?.code ?? null;
    this.api.relancer(g.id, canal, sujet, canal === 'WHATSAPP' ? (g.alertes[0]?.conseil ?? null) : null, r.userId).subscribe({
      next: () => this.rafraichirApresRelance(g), error: () => { /* la trace est facultative */ }
    });
  }

  // ── Notification et note ──
  ouvrirNotification(g: LigneGroupe, a: AlerteGroupe | null): void {
    const alerte = a ?? g.alertes.find(x => x.conseil) ?? null;
    this.fenetre = { mode: 'NOTIFICATION', ligne: g, code: alerte?.code ?? 'GENERAL', message: alerte?.conseil ?? this.messageGeneral(g), cible: null };
  }

  ouvrirNotificationPour(g: LigneGroupe, r: ResponsableGroupe): void {
    this.ouvrirNotification(g, null);
    if (this.fenetre) this.fenetre.cible = r.userId;
  }

  ouvrirEmail(g: LigneGroupe): void {
    this.ouvrirNotification(g, null);
    if (this.fenetre) this.fenetre.mode = 'EMAIL';
  }

  ouvrirEmailPour(g: LigneGroupe, r: ResponsableGroupe): void {
    this.ouvrirEmail(g);
    if (this.fenetre) this.fenetre.cible = r.userId;
  }

  avecEmail(g: LigneGroupe): boolean { return g.responsables.some(r => !!r.email); }

  sansEmail(f: Fenetre): boolean {
    const cibles = f.cible === null ? f.ligne.responsables : f.ligne.responsables.filter(r => r.userId === f.cible);
    return cibles.some(r => !r.email);
  }

  titreFenetre(mode: string): string {
    return mode === 'NOTIFICATION' ? 'Notifier le responsable' : mode === 'EMAIL' ? 'Écrire au responsable par email' : 'Ajouter une note';
  }

  private messageResultat(canal: CanalGroupe, r: ResultatRelanceGroupe): string {
    if (canal === 'NOTE') return 'Note enregistrée.';
    if (canal === 'EMAIL') return r.sansEmail ? 'Email envoyé, sauf à ' + r.sansEmail + ' responsable(s) sans adresse.' : 'Email envoyé.';
    return r.livrees ? 'Notification envoyée.' : 'Enregistrée (aucune notification remise : voir leurs réglages).';
  }

  ouvrirNote(g: LigneGroupe): void { this.fenetre = { mode: 'NOTE', ligne: g, code: g.alertes[0]?.code ?? 'GENERAL', message: '', cible: null }; }

  private messageGeneral(g: LigneGroupe): string {
    return 'On pense à « ' + g.nom + ' » : besoin d\'un coup de main pour l\'organiser ? Réponds-nous.';
  }

  sansAppareil(f: Fenetre): boolean {
    const cibles = f.cible === null ? f.ligne.responsables : f.ligne.responsables.filter(r => r.userId === f.cible);
    return cibles.some(r => !r.appareil);
  }

  fermerFenetre(): void { if (!this.envoi) this.fenetre = null; }

  envoyerFenetre(): void {
    const f = this.fenetre;
    if (!f || this.envoi || !f.message.trim()) return;
    this.envoi = true;
    const canal: CanalGroupe = f.mode;
    this.api.relancer(f.ligne.id, canal, f.code, f.message, f.cible).subscribe({
      next: r => {
        this.envoi = false;
        this.fenetre = null;
        this.snack.open(this.messageResultat(canal, r), 'OK', { duration: 4000 });
        this.rafraichirApresRelance(f.ligne);
      },
      error: e => { this.envoi = false; this.snack.open(e?.error?.message || 'Envoi impossible.', 'OK', { duration: 5000 }); }
    });
  }

  /** Recharge les chiffres (la relance change l'ordre de priorité) et, si la fiche est ouverte, son journal. */
  private rafraichirApresRelance(g: LigneGroupe): void {
    this.api.suivi().subscribe({ next: d => { this.donnees = d; this.appliquer(); } });
    if (this.ouvert === g.id) this.chargerDetail(g.id);
  }

  // ── Détail ──
  basculer(g: LigneGroupe): void {
    if (this.ouvert === g.id) { this.ouvert = null; this.detail = null; return; }
    this.ouvert = g.id;
    this.chargerDetail(g.id);
  }

  private chargerDetail(id: number): void {
    this.detailChargement = true;
    this.detail = null;
    this.api.detail(id).subscribe({
      next: d => { if (this.ouvert === id) { this.detail = d; } this.detailChargement = false; },
      error: () => { this.detailChargement = false; }
    });
  }
}
