import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import {
  CanalRelance, LigneJournal, LigneSuivi, ModeleMessage, PasEntonnoir, ProfilSuivi, ReponseSuivi, SuiviParcoursService
} from '../../../../core/services/suivi-parcours.service';
import { InfoTelephone, PAYS, Pays, analyserTelephone, internationalAvec } from '../../../../core/utils/telephone';

type Tri = 'MATCH' | 'RECENT' | 'ANCIEN' | 'BLOQUE' | 'NOM';
type FiltreProfil = 'TOUS' | ProfilSuivi;

const LIBELLE_PROFIL: Record<ProfilSuivi, string> = { RESPONSABLE: 'Responsable', MEMBRE: 'Membre', SANS_GROUPE: 'Sans 2-0' };
const LIBELLE_CANAL: Record<string, string> = {
  NOTIFICATION_AUTO: 'Notification automatique', NOTIFICATION: 'Notification', EMAIL: 'Email', APPEL: 'Appel', WHATSAPP: 'WhatsApp', NOTE: 'Note'
};

/**
 * Suivi des nouveaux utilisateurs : où chacun en est depuis son inscription, qui est bloqué et depuis combien de temps, qui a déjà
 * été relancé (automatiquement ou à la main). Pensé pour téléphone d'abord : une carte par utilisateur, les gestes de relance
 * (appel, WhatsApp, notification, note) à portée de pouce, et le journal des contacts pour ne jamais relancer deux fois de suite.
 */
@Component({
  selector: 'app-suivi-parcours',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MatProgressSpinnerModule, MatSnackBarModule],
  template: `
    <div class="sp">
      <header class="sp-tete">
        <div>
          <h1><mat-icon>monitoring</mat-icon> Suivi des nouveaux utilisateurs</h1>
          <p>Où en est chacun, qui est bloqué, qui a déjà été relancé.</p>
        </div>
        <button type="button" class="sp-rond" (click)="charger()" [disabled]="chargement" aria-label="Actualiser"><mat-icon>refresh</mat-icon></button>
      </header>

      <div class="sp-etat" *ngIf="chargement && !donnees"><mat-spinner diameter="34"></mat-spinner></div>
      <p class="sp-erreur" *ngIf="erreur" role="alert">{{ erreur }}</p>

      <ng-container *ngIf="donnees as d">
        <p class="sp-avert" *ngIf="d.avertissements?.length" role="status">
          <mat-icon>warning</mat-icon>
          <span>Certaines données n'ont pas pu être lues ({{ d.avertissements.join(', ') }}) : les chiffres sont incomplets, et les relances automatiques sont suspendues. Voir les journaux du serveur.</span>
        </p>
        <!-- ── Chiffres clés ── -->
        <section class="sp-kpis">
          <button type="button" class="sp-kpi" (click)="reinitialiser()"><strong>{{ d.resume.utilisateurs }}</strong><span>Utilisateurs</span></button>
          <button type="button" class="sp-kpi" (click)="recents()"><strong>{{ d.resume.nouveauxSemaine }}</strong><span>Nouveaux (7 j)</span></button>
          <button type="button" class="sp-kpi alerte" (click)="seulementBloques()"><strong>{{ d.resume.bloques }}</strong><span>Bloqués</span></button>
          <button type="button" class="sp-kpi" (click)="profil = 'SANS_GROUPE'; appliquer()"><strong>{{ d.resume.sansGroupe }}</strong><span>Sans 2-0</span></button>
          <button type="button" class="sp-kpi" (click)="seulementSansAppareil()"><strong>{{ d.resume.sansAppareil }}</strong><span>Sans appareil</span></button>
          <div class="sp-kpi ok"><strong>{{ d.resume.complets }}</strong><span>Parcours complet</span></div>
          <button type="button" class="sp-kpi alerte" (click)="seulementUrgents()"><strong>{{ nbUrgents }}</strong><span>Match dans 3 j</span></button>
          <button type="button" class="sp-kpi" (click)="seulementAvantMatch()"><strong>{{ nbAvantMatch }}</strong><span>Avant 1er match</span></button>
        </section>

        <!-- ── Entonnoir ── -->
        <section class="sp-bloc">
          <h2>Entonnoir <small>touche une étape pour voir qui s'y trouve</small></h2>
          <button type="button" class="sp-pas" *ngFor="let p of d.entonnoir" [class.actif]="etape === p.code" (click)="choisirEtape(p.code)" [attr.aria-pressed]="etape === p.code">
            <span class="sp-pas-tete">
              <span class="sp-pas-nom">{{ p.libelle }} <em>{{ libellePortee(p) }}</em></span>
              <span class="sp-pas-nb">{{ p.atteints }} / {{ p.base }} <b>{{ pourcent(p) }} %</b></span>
            </span>
            <span class="sp-barre"><span class="sp-barre-pleine" [style.width.%]="pourcent(p)"></span></span>
          </button>
        </section>

        <!-- ── Filtres ── -->
        <section class="sp-filtres">
          <div class="sp-recherche">
            <mat-icon>search</mat-icon>
            <input type="search" [(ngModel)]="recherche" (ngModelChange)="appliquer()" placeholder="Nom, e-mail ou téléphone" aria-label="Rechercher">
          </div>
          <div class="sp-ligne">
            <select [(ngModel)]="profil" (ngModelChange)="appliquer()" aria-label="Profil">
              <option value="TOUS">Tous les profils</option>
              <option value="RESPONSABLE">Responsables</option>
              <option value="MEMBRE">Membres</option>
              <option value="SANS_GROUPE">Sans 2-0</option>
            </select>
            <select [(ngModel)]="tri" (ngModelChange)="appliquer()" aria-label="Trier">
              <option value="MATCH">Match le plus proche d'abord</option>
              <option value="RECENT">Plus récents d'abord</option>
              <option value="ANCIEN">Plus anciens d'abord</option>
              <option value="BLOQUE">Bloqués depuis le plus longtemps</option>
              <option value="NOM">Nom A → Z</option>
            </select>
          </div>
          <div class="sp-puces">
            <button type="button" [class.on]="urgentsSeulement" (click)="urgentsSeulement = !urgentsSeulement; appliquer()">Match dans 3 j</button>
            <button type="button" [class.on]="avantMatchSeulement" (click)="avantMatchSeulement = !avantMatchSeulement; appliquer()">Avant 1er match</button>
            <button type="button" [class.on]="demandeSeulement" (click)="demandeSeulement = !demandeSeulement; appliquer()">Demande en attente</button>
            <button type="button" [class.on]="bloquesSeulement" (click)="bloquesSeulement = !bloquesSeulement; appliquer()">Bloqués</button>
            <button type="button" [class.on]="jamaisRelances" (click)="jamaisRelances = !jamaisRelances; appliquer()">Jamais relancés</button>
            <button type="button" [class.on]="sansAppareil" (click)="sansAppareil = !sansAppareil; appliquer()">Sans appareil</button>
            <button type="button" [class.on]="etranger" (click)="etranger = !etranger; appliquer()">À l'étranger · {{ nbEtrangers }}</button>
            <button type="button" class="effacer" *ngIf="filtresActifs" (click)="reinitialiser()">Effacer</button>
          </div>
          <p class="sp-compte">{{ filtrees.length }} utilisateur{{ filtrees.length > 1 ? 's' : '' }}<ng-container *ngIf="etape"> à l'étape « {{ libelleEtape(etape) }} »</ng-container></p>
        </section>

        <p class="sp-vide" *ngIf="!filtrees.length">Aucun utilisateur ne correspond.</p>

        <!-- ── Liste ── -->
        <article class="sp-carte" *ngFor="let l of filtrees; trackBy: suivi" [class.bloque]="l.bloque" [class.complet]="l.complet">
          <div class="sp-carte-tete">
            <span class="sp-avatar">{{ initiales(l) }}</span>
            <div class="sp-identite">
              <strong>{{ l.username }}</strong>
              <small>{{ l.email || 'Pas d\\'e-mail' }}</small>
            </div>
            <span class="sp-profil" [attr.data-profil]="l.profil">{{ libelleProfil(l.profil) }}</span>
          </div>

          <div class="sp-progres">
            <div class="sp-progres-barre"><span [style.width.%]="100 * l.faites / l.total"></span></div>
            <span class="sp-progres-nb">{{ l.faites }}/{{ l.total }}</span>
          </div>

          <p class="sp-etape" [class.alerte]="l.bloque">
            <mat-icon>{{ l.complet ? 'check_circle' : (l.bloque ? 'report' : 'flag') }}</mat-icon>
            <span>{{ l.etapeLibelle }}</span>
            <em *ngIf="!l.complet && l.depuisJours !== null">depuis {{ l.depuisJours }} j</em>
          </p>
          <!-- Prochain match : de quoi relancer avant qu'il n'ait lieu -->
          <div class="sp-match" *ngIf="l.prochainMatch" [class.urgent]="l.urgent" [class.avant]="l.avantPremierMatch && !l.urgent">
            <mat-icon>sports_soccer</mat-icon>
            <div>
              <strong>{{ delaiMatch(l) }} · {{ quand(l) }}</strong>
              <small>
                {{ l.groupeProchainMatch }}<ng-container *ngIf="l.prochainMatchEstime"> · date estimée d'après le jour habituel (aucun match créé)</ng-container>
              </small>
              <span class="sp-match-etat" *ngIf="l.avantPremierMatch">N'a pas encore joué : à relancer avant ce match</span>
            </div>
          </div>
          <p class="sp-groupe sp-sans-match" *ngIf="!l.prochainMatch && l.groupes.length"><mat-icon>event_busy</mat-icon> Aucun match à venir ni jour habituel renseigné</p>

          <ul class="sp-groupes" *ngIf="l.groupes.length">
            <li *ngFor="let g of l.groupes">
              <mat-icon>groups</mat-icon>
              <span class="sp-groupe-nom">{{ g.nom }}<em *ngIf="g.responsable"> · responsable</em></span>
              <span class="sp-groupe-infos">{{ g.membres }} membre{{ g.membres > 1 ? 's' : '' }}<ng-container *ngIf="g.jourMatch"> · match le {{ g.jourMatch | lowercase }}<ng-container *ngIf="g.heureMatch"> à {{ g.heureMatch }}</ng-container></ng-container> · {{ g.matchs }} match{{ g.matchs > 1 ? 's' : '' }} créé{{ g.matchs > 1 ? 's' : '' }}</span>
            </li>
          </ul>
          <ul class="sp-groupes attente" *ngIf="l.demandes.length">
            <li *ngFor="let d of l.demandes">
              <mat-icon>hourglass_top</mat-icon>
              <span class="sp-groupe-nom">Demande en attente : {{ d.groupeNom }}</span>
              <span class="sp-groupe-infos">
                <ng-container *ngIf="d.joursAttente !== null">depuis {{ d.joursAttente }} j · </ng-container>{{ d.membres }} membre{{ d.membres > 1 ? 's' : '' }}<ng-container *ngIf="d.jourMatch"> · match le {{ d.jourMatch | lowercase }}</ng-container>
                · <b>c'est le responsable de ce 2-0 qui doit la valider</b>
              </span>
            </li>
          </ul>

          <div class="sp-tel" *ngIf="infoTel(l) as t">
            <span class="sp-tel-num">
              <span class="sp-drapeau" *ngIf="t.pays">{{ t.pays.drapeau }}</span><mat-icon *ngIf="!t.pays">phone</mat-icon>
              <strong>{{ t.affichage }}</strong>
            </span>
            <button type="button" class="sp-copier" (click)="copier(t)" aria-label="Copier le numéro"><mat-icon>content_copy</mat-icon></button>
            <span class="sp-pays etranger" *ngIf="t.etranger && t.pays">À l'étranger · {{ t.pays.nom }}<em *ngIf="t.suppose"> (supposé)</em></span>
            <span class="sp-pays" *ngIf="!t.etranger && t.pays">{{ t.pays.nom }}<em *ngIf="t.suppose"> (supposé)</em></span>
            <span class="sp-pays confirmer" *ngIf="t.aConfirmer">Pays à confirmer</span>
          </div>

          <div class="sp-badges">
            <span class="sp-badge attente" *ngIf="l.demandeEnAttente"><mat-icon>hourglass_top</mat-icon> Demande en attente</span>
            <span class="sp-badge" *ngIf="l.matchsJoues"><mat-icon>sports</mat-icon> {{ l.matchsJoues }} match{{ l.matchsJoues > 1 ? 's' : '' }} joué{{ l.matchsJoues > 1 ? 's' : '' }}</span>
            <span class="sp-badge mauvais" *ngIf="!l.appareil"><mat-icon>notifications_off</mat-icon> Aucun appareil</span>
            <span class="sp-badge mauvais" *ngIf="!l.actif"><mat-icon>block</mat-icon> Compte désactivé</span>
            <span class="sp-badge" *ngIf="l.nbRelances">
              <mat-icon>campaign</mat-icon> {{ l.nbRelances }} relance{{ l.nbRelances > 1 ? 's' : '' }} · {{ libelleCanal(l.dernierCanal) }} {{ l.derniereRelance | date:'dd/MM' }}
            </span>
            <span class="sp-badge" *ngIf="!l.nbRelances && !l.complet"><mat-icon>mark_email_unread</mat-icon> Jamais relancé</span>
          </div>

          <p class="sp-dates">
            Inscrit le {{ l.inscritLe | date:'dd/MM/yyyy' }}<ng-container *ngIf="l.derniereActivite"> · vu le {{ l.derniereActivite | date:'dd/MM HH:mm' }}</ng-container>
          </p>

          <div class="sp-actions">
            <a class="sp-act" *ngIf="l.tel" [href]="lienAppel(l)" (click)="contact(l, 'APPEL')"><mat-icon>call</mat-icon><span>Appeler</span></a>
            <a class="sp-act wa" *ngIf="l.tel && !infoTel(l)?.aConfirmer" [href]="lienWhatsApp(l)" target="_blank" rel="noopener" (click)="contact(l, 'WHATSAPP')"><mat-icon>chat</mat-icon><span>WhatsApp</span></a>
            <button type="button" class="sp-act wa" *ngIf="l.tel && infoTel(l)?.aConfirmer" (click)="ouvrirPays(l)"><mat-icon>chat</mat-icon><span>WhatsApp</span></button>
            <button type="button" class="sp-act" *ngIf="!l.complet" (click)="ouvrirNotification(l)"><mat-icon>notifications</mat-icon><span>Notifier</span></button>
            <button type="button" class="sp-act" *ngIf="!l.complet && l.email" (click)="ouvrirEmail(l)"><mat-icon>mail</mat-icon><span>Email</span></button>
            <button type="button" class="sp-act" (click)="ouvrirNote(l)"><mat-icon>edit_note</mat-icon><span>Note</span></button>
            <button type="button" class="sp-act detail" (click)="basculer(l)" [attr.aria-expanded]="ouvert === l.userId"><mat-icon>{{ ouvert === l.userId ? 'expand_less' : 'expand_more' }}</mat-icon></button>
          </div>
          <p class="sp-sans-tel" *ngIf="!l.tel"><mat-icon>phone_disabled</mat-icon> Pas de numéro de téléphone</p>

          <!-- ── Détail ── -->
          <div class="sp-detail" *ngIf="ouvert === l.userId">
            <h3>Parcours</h3>
            <ul class="sp-etapes">
              <li *ngFor="let e of l.etapes" [class.fait]="e.fait" [class.courante]="!e.fait && e.code === l.etapeCourante">
                <mat-icon>{{ e.fait ? 'check_circle' : (e.code === l.etapeCourante ? 'radio_button_checked' : 'radio_button_unchecked') }}</mat-icon>
                <span>{{ e.libelle }}</span>
                <small *ngIf="e.fait && e.date">{{ e.date | date:'dd/MM/yyyy' }}</small>
              </li>
            </ul>
            <h3 *ngIf="l.groupes.length || l.demandes.length">2-0 et matchs</h3>
            <ul class="sp-etapes sp-detail-groupes" *ngIf="l.groupes.length || l.demandes.length">
              <li *ngFor="let g of l.groupes">
                <mat-icon>groups</mat-icon>
                <span>{{ g.nom }} · {{ g.membres }} membre{{ g.membres > 1 ? 's' : '' }}<ng-container *ngIf="g.jourMatch"> · {{ g.jourMatch }}<ng-container *ngIf="g.heureMatch"> {{ g.heureMatch }}</ng-container></ng-container></span>
                <small>{{ g.matchs }} match{{ g.matchs > 1 ? 's' : '' }}<ng-container *ngIf="g.prochainMatch"> · prochain le {{ g.prochainMatch | date:'dd/MM' }}<ng-container *ngIf="g.prochainEstime"> (estimé)</ng-container></ng-container><ng-container *ngIf="g.lieuProchain"> · {{ g.lieuProchain }}</ng-container></small>
              </li>
              <li *ngFor="let d of l.demandes">
                <mat-icon>hourglass_top</mat-icon>
                <span>Demande en attente · {{ d.groupeNom }} · {{ d.membres }} membre{{ d.membres > 1 ? 's' : '' }}</span>
                <small><ng-container *ngIf="d.depuis">envoyée le {{ d.depuis | date:'dd/MM/yyyy' }}</ng-container><ng-container *ngIf="d.prochainMatch"> · prochain match le {{ d.prochainMatch | date:'dd/MM' }}<ng-container *ngIf="d.prochainEstime"> (estimé)</ng-container></ng-container></small>
              </li>
            </ul>
            <h3>Relances</h3>
            <p class="sp-vide" *ngIf="journalChargement">Chargement…</p>
            <p class="sp-vide" *ngIf="!journalChargement && !journal.length">Aucune relance pour l'instant.</p>
            <ul class="sp-journal" *ngIf="journal.length">
              <li *ngFor="let j of journal">
                <strong>{{ libelleCanal(j.canal) }}</strong>
                <small>{{ j.creeLe | date:'dd/MM/yyyy HH:mm' }}<ng-container *ngIf="j.par"> · {{ j.par }}</ng-container><ng-container *ngIf="!j.par"> · automatique</ng-container></small>
                <span *ngIf="j.livree === false" class="sp-non-livree">non remise</span>
                <p *ngIf="j.message">{{ j.message }}</p>
              </li>
            </ul>
          </div>
        </article>
      </ng-container>
    </div>

    <!-- ── Fenêtre : pays du numéro (WhatsApp) ── -->
    <div class="sp-voile" *ngIf="choixPays" (click)="choixPays = null"></div>
    <div class="sp-fenetre" *ngIf="choixPays as c" role="dialog" aria-label="Pays du numéro">
      <h2>De quel pays est ce numéro ?</h2>
      <p class="sp-fenetre-sous">{{ c.ligne.username }} · {{ c.ligne.tel }} : l'indicatif n'a pas été saisi à l'inscription.</p>
      <select class="sp-select-pays" [(ngModel)]="c.indicatif" aria-label="Pays">
        <option *ngFor="let p of paysTries" [value]="p.indicatif">{{ p.drapeau }} {{ p.nom }} (+{{ p.indicatif }})</option>
      </select>
      <p class="sp-fenetre-sous">Numéro utilisé : +{{ numeroChoisi(c) }}</p>
      <div class="sp-fenetre-actions">
        <button type="button" class="sp-secondaire" (click)="choixPays = null">Annuler</button>
        <button type="button" class="sp-principal" (click)="lancerWhatsApp(c)">Ouvrir WhatsApp</button>
      </div>
    </div>

    <!-- ── Fenêtre : notification ou note ── -->
    <div class="sp-voile" *ngIf="fenetre" (click)="fermerFenetre()"></div>
    <div class="sp-fenetre" *ngIf="fenetre as f" role="dialog" [attr.aria-label]="titreFenetre(f.mode)">
      <h2>{{ titreFenetre(f.mode) }}</h2>
      <p class="sp-fenetre-sous">À {{ f.ligne.username }} · étape « {{ f.ligne.etapeLibelle }} »</p>
      <p class="sp-badge" *ngIf="f.mode === 'EMAIL'"><mat-icon>mail</mat-icon> Envoyé à {{ f.ligne.email }}, avec un bouton pour ouvrir My2-0.</p>
      <p class="sp-badge mauvais" *ngIf="f.mode === 'NOTIFICATION' && !f.ligne.appareil"><mat-icon>notifications_off</mat-icon> Aucun appareil : elle sera dans sa boîte de réception, sans notification sur son téléphone.</p>
      <textarea rows="5" maxlength="500" [(ngModel)]="f.message"
                [placeholder]="f.mode !== 'NOTE' ? 'Message' : 'Ex. : appelé, répond qu\\'il le fait ce week-end'"></textarea>
      <small class="sp-compteur">{{ f.message.length }} / 500</small>
      <div class="sp-fenetre-actions">
        <button type="button" class="sp-secondaire" (click)="fermerFenetre()">Annuler</button>
        <button type="button" class="sp-principal" [disabled]="envoi || !f.message.trim()" (click)="envoyerFenetre()">
          <mat-spinner *ngIf="envoi" diameter="20"></mat-spinner><span *ngIf="!envoi">{{ f.mode !== 'NOTE' ? 'Envoyer' : 'Enregistrer' }}</span>
        </button>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .sp { max-width: 980px; margin: 0 auto; padding: 12px 14px 96px; color: var(--text-primary); }
    .sp-tete { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 10px; }
    .sp-tete h1 { display: flex; align-items: center; gap: 8px; font-size: 21px; margin: 0 0 2px; }
    .sp-tete h1 mat-icon { color: var(--primary-color); }
    .sp-tete p { margin: 0; color: var(--text-secondary); font-size: 14px; }
    .sp-rond { flex: none; width: 44px; height: 44px; border-radius: 50%; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: var(--background-primary); color: inherit; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .sp-etat { text-align: center; padding: 40px 0; }
    .sp-erreur { padding: 10px 12px; border-radius: 12px; background: rgba(220,38,38,.12); color: #b91c1c; font-size: 14px; }
    .sp-vide { color: var(--text-secondary); font-style: italic; font-size: 14px; }
    .sp-avert { display: flex; gap: 8px; align-items: flex-start; margin: 0 0 12px; padding: 10px 12px; border-radius: 12px; font-size: 13.5px; background: color-mix(in srgb, #f59e0b 18%, transparent); }
    .sp-avert mat-icon { flex: none; font-size: 20px; width: 20px; height: 20px; color: #b45309; }

    .sp-kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 14px; }
    .sp-kpi { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; min-height: 66px; padding: 8px 4px; border-radius: 14px; cursor: pointer; color: inherit; text-align: center;
      border: 1px solid var(--border-color, rgba(128,128,128,.3)); background: var(--background-primary); }
    .sp-kpi strong { font-size: 22px; line-height: 1; }
    .sp-kpi span { font-size: 11.5px; color: var(--text-secondary); }
    .sp-kpi.alerte strong { color: #dc2626; }
    .sp-kpi.ok { cursor: default; } .sp-kpi.ok strong { color: #16a34a; }
    @media (min-width: 720px) { .sp-kpis { grid-template-columns: repeat(4, 1fr); } }
    @media (min-width: 980px) { .sp-kpis { grid-template-columns: repeat(8, 1fr); } }

    .sp-bloc { margin-bottom: 14px; padding: 12px; border-radius: 16px; border: 1px solid var(--border-color, rgba(128,128,128,.3)); background: var(--background-primary); }
    .sp-bloc h2 { margin: 0 0 8px; font-size: 16px; } .sp-bloc h2 small { font-weight: 400; color: var(--text-secondary); font-size: 12px; margin-left: 6px; }
    .sp-pas { display: block; width: 100%; padding: 8px 8px 9px; margin: 0 0 2px; text-align: left; border: 0; border-radius: 10px; background: transparent; color: inherit; cursor: pointer; }
    .sp-pas.actif { background: color-mix(in srgb, var(--primary-color) 12%, transparent); }
    .sp-pas-tete { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin-bottom: 5px; font-size: 13.5px; }
    .sp-pas-nom em { font-style: normal; font-size: 11px; color: var(--text-secondary); margin-left: 4px; }
    .sp-pas-nb { white-space: nowrap; color: var(--text-secondary); font-size: 12.5px; } .sp-pas-nb b { color: var(--text-primary); margin-left: 4px; }
    .sp-barre { display: block; height: 8px; border-radius: 999px; background: color-mix(in srgb, var(--primary-color) 14%, transparent); overflow: hidden; }
    .sp-barre-pleine { display: block; height: 100%; background: var(--primary-color); border-radius: 999px; }

    .sp-filtres { margin-bottom: 10px; }
    .sp-recherche { display: flex; align-items: center; gap: 8px; min-height: 48px; padding: 0 12px; border-radius: 14px; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: var(--background-primary); }
    .sp-recherche input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; color: inherit; font-size: 16px; }
    .sp-ligne { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px; }
    .sp-ligne select { min-height: 44px; padding: 0 10px; font-size: 15px; border-radius: 12px; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: var(--background-primary); color: inherit; }
    .sp-puces { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
    .sp-puces button { min-height: 38px; padding: 0 14px; border-radius: 999px; font-size: 14px; cursor: pointer; color: inherit; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; }
    .sp-puces button.on { background: var(--primary-color); color: #fff; border-color: transparent; }
    .sp-puces button.effacer { border-style: dashed; color: var(--text-secondary); }
    .sp-compte { margin: 10px 2px 6px; font-size: 13px; color: var(--text-secondary); }

    .sp-carte { margin-bottom: 10px; padding: 12px; border-radius: 16px; border: 1px solid var(--border-color, rgba(128,128,128,.3)); background: var(--background-primary); }
    .sp-carte.bloque { border-left: 4px solid #dc2626; }
    .sp-carte.complet { border-left: 4px solid #16a34a; }
    .sp-carte-tete { display: flex; align-items: center; gap: 10px; }
    .sp-avatar { flex: none; width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 700; color: #fff; background: var(--primary-color); }
    .sp-identite { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .sp-identite strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .sp-identite small { color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .sp-profil { flex: none; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; background: color-mix(in srgb, var(--primary-color) 14%, transparent); }
    .sp-profil[data-profil="RESPONSABLE"] { background: color-mix(in srgb, #f59e0b 22%, transparent); }
    .sp-profil[data-profil="SANS_GROUPE"] { background: rgba(128,128,128,.2); }
    .sp-progres { display: flex; align-items: center; gap: 8px; margin: 10px 0 6px; }
    .sp-progres-barre { flex: 1; height: 8px; border-radius: 999px; background: color-mix(in srgb, var(--primary-color) 14%, transparent); overflow: hidden; }
    .sp-progres-barre span { display: block; height: 100%; background: var(--primary-color); border-radius: 999px; }
    .sp-progres-nb { font-size: 12.5px; color: var(--text-secondary); }
    .sp-etape { display: flex; align-items: center; gap: 6px; margin: 0; font-size: 14.5px; font-weight: 600; }
    .sp-etape mat-icon { font-size: 20px; width: 20px; height: 20px; color: var(--primary-color); }
    .sp-etape.alerte mat-icon, .sp-etape.alerte em { color: #dc2626; }
    .sp-etape em { font-style: normal; font-weight: 400; font-size: 13px; color: var(--text-secondary); }
    .sp-groupe { display: flex; align-items: center; gap: 6px; margin: 4px 0 0; font-size: 13px; color: var(--text-secondary); }
    .sp-groupe mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .sp-badges { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .sp-match { display: flex; gap: 10px; align-items: flex-start; margin: 8px 0 0; padding: 10px 12px; border-radius: 12px; background: rgba(128,128,128,.12); }
    .sp-match > mat-icon { flex: none; margin-top: 1px; }
    .sp-match strong { display: block; font-size: 15px; text-transform: capitalize; }
    .sp-match small { display: block; font-size: 12.5px; color: var(--text-secondary); overflow-wrap: anywhere; }
    .sp-match-etat { display: inline-block; margin-top: 4px; font-size: 12.5px; font-weight: 600; }
    .sp-match.avant { background: color-mix(in srgb, #f59e0b 20%, transparent); }
    .sp-match.avant > mat-icon, .sp-match.avant .sp-match-etat { color: #b45309; }
    .sp-match.urgent { background: color-mix(in srgb, #dc2626 16%, transparent); border: 1px solid #dc2626; }
    .sp-match.urgent > mat-icon, .sp-match.urgent .sp-match-etat, .sp-match.urgent strong { color: #dc2626; }
    .sp-sans-match { font-style: italic; }
    .sp-groupes { list-style: none; margin: 6px 0 0; padding: 0; display: grid; gap: 6px; }
    .sp-groupes li { display: grid; grid-template-columns: auto 1fr; column-gap: 8px; align-items: start; font-size: 13px; }
    .sp-groupes li mat-icon { grid-row: span 2; font-size: 18px; width: 18px; height: 18px; margin-top: 1px; color: var(--text-secondary); }
    .sp-groupe-nom { font-weight: 600; overflow-wrap: anywhere; }
    .sp-groupe-nom em { font-style: normal; font-weight: 400; color: var(--text-secondary); }
    .sp-groupe-infos { color: var(--text-secondary); font-size: 12.5px; }
    .sp-groupes.attente li mat-icon { color: #b45309; }
    .sp-badge.attente { background: color-mix(in srgb, #f59e0b 22%, transparent); }
    .sp-detail-groupes small { margin-left: auto; text-align: right; }
    .sp-badge { display: inline-flex; align-items: center; gap: 4px; padding: 3px 9px; border-radius: 999px; font-size: 12px; background: rgba(128,128,128,.14); }
    .sp-badge mat-icon { font-size: 15px; width: 15px; height: 15px; }
    .sp-badge.mauvais { background: rgba(220,38,38,.12); color: #b91c1c; }
    .sp-dates { margin: 8px 0 0; font-size: 12px; color: var(--text-secondary); }
    .sp-tel { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; margin-top: 8px; }
    .sp-tel-num { display: inline-flex; align-items: center; gap: 6px; font-size: 15.5px; }
    .sp-tel-num mat-icon { font-size: 18px; width: 18px; height: 18px; color: var(--text-secondary); }
    .sp-drapeau { font-size: 18px; line-height: 1; }
    .sp-copier { width: 36px; height: 36px; border: 0; border-radius: 10px; background: transparent; color: var(--text-secondary); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
    .sp-copier mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .sp-pays { padding: 2px 9px; border-radius: 999px; font-size: 12px; background: rgba(128,128,128,.14); }
    .sp-pays em { font-style: normal; color: var(--text-secondary); }
    .sp-pays.etranger { background: color-mix(in srgb, #2563eb 16%, transparent); font-weight: 600; }
    .sp-pays.confirmer { background: color-mix(in srgb, #f59e0b 22%, transparent); }
    .sp-select-pays { width: 100%; min-height: 50px; padding: 0 12px; font-size: 16px; border-radius: 12px; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: var(--background-primary); color: inherit; }
    .sp-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .sp-act { display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-height: 44px; padding: 0 14px; border-radius: 12px; font-size: 14px; font-weight: 600; cursor: pointer; text-decoration: none; color: inherit;
      border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; }
    .sp-act mat-icon { font-size: 19px; width: 19px; height: 19px; }
    .sp-act.wa { color: #15803d; border-color: color-mix(in srgb, #16a34a 50%, transparent); }
    .sp-act.detail { margin-left: auto; padding: 0 10px; }
    .sp-sans-tel { display: flex; align-items: center; gap: 6px; margin: 8px 0 0; font-size: 12.5px; color: var(--text-secondary); }
    .sp-sans-tel mat-icon { font-size: 16px; width: 16px; height: 16px; }

    .sp-detail { margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--divider-color, rgba(128,128,128,.2)); }
    .sp-detail h3 { margin: 6px 0; font-size: 13px; text-transform: uppercase; letter-spacing: .4px; color: var(--text-secondary); }
    .sp-etapes, .sp-journal { list-style: none; margin: 0; padding: 0; }
    .sp-etapes li { display: flex; align-items: center; gap: 8px; padding: 5px 0; font-size: 14px; color: var(--text-secondary); }
    .sp-etapes li.fait { color: var(--text-primary); } .sp-etapes li.fait mat-icon { color: #16a34a; }
    .sp-etapes li.courante { color: var(--text-primary); font-weight: 600; } .sp-etapes li.courante mat-icon { color: var(--primary-color); }
    .sp-etapes mat-icon { font-size: 20px; width: 20px; height: 20px; flex: none; }
    .sp-etapes small { margin-left: auto; color: var(--text-secondary); }
    .sp-journal li { padding: 8px 0; border-bottom: 1px solid var(--divider-color, rgba(128,128,128,.15)); font-size: 14px; }
    .sp-journal li small { margin-left: 6px; color: var(--text-secondary); }
    .sp-journal li p { margin: 4px 0 0; color: var(--text-secondary); white-space: pre-wrap; }
    .sp-non-livree { margin-left: 6px; font-size: 11.5px; color: #b91c1c; }

    .sp-voile { position: fixed; inset: 0; z-index: 1500; background: rgba(0,0,0,.45); }
    .sp-fenetre { position: fixed; z-index: 1501; left: 0; right: 0; bottom: 0; max-width: 560px; margin: 0 auto; padding: 16px 16px calc(16px + env(safe-area-inset-bottom));
      border-radius: 20px 20px 0 0; background: var(--background-primary); box-shadow: 0 -10px 40px rgba(0,0,0,.3); }
    /* Menu du bas visible (< 1024 px) : la fenêtre se pose au-dessus de lui, sinon « Envoyer » passe dessous */
    @media (max-width: 1023px) {
      .sp-fenetre { bottom: calc(64px + env(safe-area-inset-bottom)); padding-bottom: 16px; border-radius: 20px; max-height: calc(100dvh - 64px - env(safe-area-inset-bottom) - 16px); overflow: auto; }
    }
    @media (min-width: 720px) { .sp-fenetre { top: 50%; bottom: auto; transform: translateY(-50%); border-radius: 20px; max-height: none; } }
    .sp-fenetre h2 { margin: 0 0 2px; font-size: 18px; } .sp-fenetre-sous { margin: 0 0 10px; color: var(--text-secondary); font-size: 13.5px; }
    .sp-fenetre textarea { width: 100%; box-sizing: border-box; margin-top: 6px; padding: 10px 12px; font-size: 16px; border-radius: 12px; border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: var(--background-secondary, transparent); color: inherit; resize: vertical; font-family: inherit; }
    .sp-compteur { display: block; text-align: right; color: var(--text-secondary); margin-top: 2px; }
    .sp-fenetre-actions { display: flex; gap: 8px; margin-top: 10px; }
    .sp-fenetre-actions button { flex: 1; min-height: 50px; border-radius: 14px; font-size: 16px; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .sp-principal { border: 0; background: var(--primary-color); color: #fff; } .sp-principal[disabled] { opacity: .45; }
    .sp-secondaire { border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: transparent; color: inherit; }
  `]
})
export class SuiviParcoursComponent implements OnInit {
  donnees: ReponseSuivi | null = null;
  chargement = true;
  erreur = '';
  modeles: Record<string, ModeleMessage> = {};

  // filtres
  recherche = '';
  profil: FiltreProfil = 'TOUS';
  tri: Tri = 'MATCH';
  etape: string | null = null;
  bloquesSeulement = false;
  jamaisRelances = false;
  sansAppareil = false;
  etranger = false;
  urgentsSeulement = false;
  avantMatchSeulement = false;
  demandeSeulement = false;
  filtrees: LigneSuivi[] = [];

  /** Utilisateurs qui n'ont pas encore joué et dont un match a lieu dans 3 jours ou moins. */
  get nbUrgents(): number { return (this.donnees?.utilisateurs ?? []).filter(u => u.urgent).length; }
  /** Utilisateurs qui n'ont pas encore joué et dont un match est à venir. */
  get nbAvantMatch(): number { return (this.donnees?.utilisateurs ?? []).filter(u => u.avantPremierMatch).length; }
  choixPays: { ligne: LigneSuivi; indicatif: string } | null = null;
  private infos = new Map<number, InfoTelephone | null>();

  // détail et relances
  ouvert: number | null = null;
  journal: LigneJournal[] = [];
  journalChargement = false;
  fenetre: { mode: 'NOTIFICATION' | 'EMAIL' | 'NOTE'; ligne: LigneSuivi; message: string } | null = null;
  envoi = false;

  constructor(private api: SuiviParcoursService, private snackBar: MatSnackBar) {}

  ngOnInit(): void {
    this.api.modeles().subscribe({ next: m => this.modeles = m, error: () => { /* les messages ne seront pas préremplis */ } });
    this.charger();
  }

  charger(): void {
    this.chargement = true;
    this.erreur = '';
    this.api.suivi().subscribe({
      next: d => { this.donnees = d; this.chargement = false; this.appliquer(); },
      error: err => { this.chargement = false; this.erreur = err?.error?.message || 'Impossible de charger le suivi.'; }
    });
  }

  // ── Filtres ────────────────────────────────────────────────────────────────
  get filtresActifs(): boolean {
    return !!this.recherche.trim() || this.profil !== 'TOUS' || !!this.etape || this.bloquesSeulement || this.jamaisRelances || this.sansAppareil || this.etranger
      || this.urgentsSeulement || this.avantMatchSeulement || this.demandeSeulement;
  }

  appliquer(): void {
    const q = this.recherche.trim().toLowerCase();
    const chiffres = q.replace(/\D/g, '');
    let l = (this.donnees?.utilisateurs ?? []).filter(u => {
      if (this.profil !== 'TOUS' && u.profil !== this.profil) return false;
      if (this.etape && u.etapeCourante !== this.etape) return false;
      if (this.bloquesSeulement && !u.bloque) return false;
      if (this.jamaisRelances && (u.nbRelances > 0 || u.complet)) return false;
      if (this.sansAppareil && u.appareil) return false;
      if (this.etranger && !this.infoTel(u)?.etranger) return false;
      if (this.urgentsSeulement && !u.urgent) return false;
      if (this.avantMatchSeulement && !u.avantPremierMatch) return false;
      if (this.demandeSeulement && !u.demandeEnAttente) return false;
      if (!q) return true;
      return (u.username ?? '').toLowerCase().includes(q) || (u.email ?? '').toLowerCase().includes(q)
        || (u.groupeNom ?? '').toLowerCase().includes(q)
        || u.groupes.some(g => (g.nom ?? '').toLowerCase().includes(q)) || u.demandes.some(d => (d.groupeNom ?? '').toLowerCase().includes(q))
        || (chiffres.length >= 3 && (u.tel ?? '').replace(/\D/g, '').includes(chiffres));
    });
    const date = (u: LigneSuivi) => u.inscritLe ? new Date(u.inscritLe).getTime() : 0;
    // Match le plus proche d'abord : ceux qui n'ont pas encore joué passent avant, puis par date de match ; sans match, tout à la fin
    const echeance = (u: LigneSuivi) => (u.avantPremierMatch ? 0 : 1000) + (u.joursAvantMatch ?? 999);
    switch (this.tri) {
      case 'MATCH': l = [...l].sort((a, b) => echeance(a) - echeance(b) || date(b) - date(a)); break;
      case 'ANCIEN': l = [...l].sort((a, b) => date(a) - date(b)); break;
      case 'BLOQUE': l = [...l].sort((a, b) => Number(b.bloque) - Number(a.bloque) || (b.depuisJours ?? -1) - (a.depuisJours ?? -1)); break;
      case 'NOM': l = [...l].sort((a, b) => a.username.localeCompare(b.username, 'fr')); break;
      default: l = [...l].sort((a, b) => date(b) - date(a));
    }
    this.filtrees = l;
  }

  reinitialiser(): void {
    this.recherche = ''; this.profil = 'TOUS'; this.etape = null; this.bloquesSeulement = false; this.jamaisRelances = false; this.sansAppareil = false; this.etranger = false;
    this.urgentsSeulement = false; this.avantMatchSeulement = false; this.demandeSeulement = false;
    this.appliquer();
  }

  recents(): void { this.reinitialiser(); this.tri = 'RECENT'; this.appliquer(); }
  seulementBloques(): void { this.reinitialiser(); this.bloquesSeulement = true; this.tri = 'BLOQUE'; this.appliquer(); }
  seulementUrgents(): void { this.reinitialiser(); this.urgentsSeulement = true; this.tri = 'MATCH'; this.appliquer(); }
  seulementAvantMatch(): void { this.reinitialiser(); this.avantMatchSeulement = true; this.tri = 'MATCH'; this.appliquer(); }
  seulementSansAppareil(): void { this.reinitialiser(); this.sansAppareil = true; this.appliquer(); }

  choisirEtape(code: string): void {
    this.etape = this.etape === code ? null : code;
    this.appliquer();
  }

  suivi = (_: number, l: LigneSuivi) => l.userId;

  // ── Affichage ──────────────────────────────────────────────────────────────
  pourcent(p: PasEntonnoir): number { return p.base ? Math.round(100 * p.atteints / p.base) : 0; }

  libellePortee(p: PasEntonnoir): string {
    return ({ TOUS: '', RESPONSABLE: 'responsables', MEMBRE: 'membres', CONNECTE_A_UN_GROUPE: 'ayant un 2-0' } as Record<string, string>)[p.portee] ?? '';
  }

  libelleEtape(code: string): string { return this.donnees?.entonnoir.find(p => p.code === code)?.libelle ?? code; }
  libelleProfil(p: ProfilSuivi): string { return LIBELLE_PROFIL[p]; }
  libelleCanal(c: string | null): string { return c ? (LIBELLE_CANAL[c] ?? c) : ''; }
  initiales(l: LigneSuivi): string { return (l.username ?? '?').substring(0, 2).toUpperCase(); }

  // ── Détail ─────────────────────────────────────────────────────────────────
  basculer(l: LigneSuivi): void {
    if (this.ouvert === l.userId) { this.ouvert = null; return; }
    this.ouvert = l.userId;
    this.chargerJournal(l.userId);
  }

  private chargerJournal(userId: number): void {
    this.journal = [];
    this.journalChargement = true;
    this.api.historique(userId).subscribe({
      next: j => { if (this.ouvert === userId) { this.journal = j; this.journalChargement = false; } },
      error: () => { this.journalChargement = false; }
    });
  }

  // ── Contacts ───────────────────────────────────────────────────────────────
  /** Analyse du numéro (pays reconnu ou supposé), mise en mémoire : la liste est redessinée souvent. */
  infoTel(l: LigneSuivi): InfoTelephone | null {
    if (!this.infos.has(l.userId)) this.infos.set(l.userId, analyserTelephone(l.tel));
    return this.infos.get(l.userId) ?? null;
  }

  /** Combien de numéros semblent venir de l'étranger (ou ne permettent pas de le dire). */
  get nbEtrangers(): number { return (this.donnees?.utilisateurs ?? []).filter(u => this.infoTel(u)?.etranger).length; }

  /** « tel:+33… » quand le pays est connu (l'appel part du bon numéro, d'où que l'on appelle), sinon le numéro saisi. */
  lienAppel(l: LigneSuivi): string {
    const t = this.infoTel(l);
    return 'tel:' + (t?.international ? '+' + t.international : (l.tel ?? ''));
  }

  private texteWhatsApp(l: LigneSuivi): string {
    const m = this.modeles[l.etapeCourante];
    const corps = m ? m.texte : 'Comment se passe ton démarrage sur My2-0 ?';
    return `Bonjour ${l.username}, c'est l'équipe My2-0. ${corps}`;
  }

  private urlWhatsApp(l: LigneSuivi, international: string): string {
    return `https://wa.me/${international}?text=${encodeURIComponent(this.texteWhatsApp(l))}`;
  }

  /** Lien WhatsApp quand le pays est connu ou supposé ; sinon on demande le pays (voir ouvrirPays). */
  lienWhatsApp(l: LigneSuivi): string {
    return this.urlWhatsApp(l, this.infoTel(l)?.international ?? '');
  }

  copier(t: InfoTelephone): void {
    const valeur = t.international ? '+' + t.international : t.brut;
    const ok = () => this.snackBar.open('Numéro copié', 'OK', { duration: 1800 });
    if (navigator.clipboard) navigator.clipboard.writeText(valeur).then(ok, () => this.snackBar.open(valeur, 'Fermer', { duration: 6000 }));
    else this.snackBar.open(valeur, 'Fermer', { duration: 6000 });
  }

  // ── Pays à confirmer (numéro saisi sans indicatif, ex. 0612345678) ─────────
  /** Pays proposés : le dernier utilisé en tête (on enchaîne souvent plusieurs numéros du même pays), puis la liste. */
  get paysTries(): Pays[] {
    const dernier = this.dernierIndicatif();
    return [...PAYS].sort((a, b) => Number(b.indicatif === dernier) - Number(a.indicatif === dernier));
  }

  private dernierIndicatif(): string {
    try { return localStorage.getItem('suivi-dernier-indicatif') || '33'; } catch { return '33'; }
  }

  ouvrirPays(l: LigneSuivi): void { this.choixPays = { ligne: l, indicatif: this.dernierIndicatif() }; }

  numeroChoisi(c: { ligne: LigneSuivi; indicatif: string }): string { return internationalAvec(c.indicatif, c.ligne.tel ?? ''); }

  lancerWhatsApp(c: { ligne: LigneSuivi; indicatif: string }): void {
    try { localStorage.setItem('suivi-dernier-indicatif', c.indicatif); } catch { /* mémoire indisponible */ }
    window.open(this.urlWhatsApp(c.ligne, this.numeroChoisi(c)), '_blank', 'noopener');
    this.contact(c.ligne, 'WHATSAPP');
    this.choixPays = null;
  }

  /** Garde la trace d'un appel ou d'un WhatsApp lancé depuis ici : le journal montre ensuite qui a déjà été contacté. */
  contact(l: LigneSuivi, canal: 'APPEL' | 'WHATSAPP'): void {
    this.api.relancer(l.userId, canal, l.etapeCourante, canal === 'WHATSAPP' ? this.texteWhatsApp(l) : null).subscribe({
      next: () => this.mettreAJour(l, canal),
      error: () => { /* la trace est facultative : l'appel ou le message part quand même */ }
    });
  }

  ouvrirNotification(l: LigneSuivi): void {
    const m = this.modeles[l.etapeCourante];
    let texte = m ? m.texte : '';
    if (l.avantPremierMatch && l.prochainMatch) {
      const rappel = 'Rappel : ton prochain match (' + (l.groupeProchainMatch ?? 'ton 2-0') + ') a lieu ' + this.quand(l) + '.';
      texte = (texte + ' ' + rappel).trim().slice(0, 500);
    }
    this.fenetre = { mode: 'NOTIFICATION', ligne: l, message: texte };
  }

  /** « Match aujourd'hui », « Match demain », « Match dans 3 j » */
  delaiMatch(l: LigneSuivi): string {
    const j = l.joursAvantMatch;
    if (j === null || j === undefined) return '';
    return j === 0 ? "Match aujourd'hui" : j === 1 ? 'Match demain' : 'Match dans ' + j + ' j';
  }

  /** « samedi 12/12 à 18:00 » */
  quand(l: LigneSuivi): string {
    if (!l.prochainMatch) return '';
    const [a, m, j] = l.prochainMatch.split('-').map(Number);
    const jour = new Date(a, m - 1, j).toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: '2-digit' });
    return jour + (l.heureProchainMatch ? ' à ' + l.heureProchainMatch : '');
  }

  ouvrirEmail(l: LigneSuivi): void {
    const m = this.modeles[l.etapeCourante];
    this.fenetre = { mode: 'EMAIL', ligne: l, message: m ? m.texte : '' };
  }

  titreFenetre(mode: string): string {
    return mode === 'NOTIFICATION' ? 'Envoyer une notification' : mode === 'EMAIL' ? 'Envoyer un email' : 'Ajouter une note';
  }

  ouvrirNote(l: LigneSuivi): void { this.fenetre = { mode: 'NOTE', ligne: l, message: '' }; }

  fermerFenetre(): void { if (!this.envoi) this.fenetre = null; }

  envoyerFenetre(): void {
    const f = this.fenetre;
    if (!f || this.envoi || !f.message.trim()) return;
    this.envoi = true;
    const canal: CanalRelance = f.mode;
    this.api.relancer(f.ligne.userId, canal, f.ligne.etapeCourante, f.message).subscribe({
      next: r => {
        this.envoi = false;
        this.fenetre = null;
        this.mettreAJour(f.ligne, canal);
        if (canal === 'NOTE') this.snackBar.open('Note enregistrée', 'OK', { duration: 2200 });
        else if (canal === 'EMAIL') this.snackBar.open(r.livree ? 'Email envoyé à ' + f.ligne.email : 'Aucune adresse email valide pour cet utilisateur', 'OK', { duration: 4000 });
        else if (!r.livree) this.snackBar.open("Non remise : l'utilisateur a coupé ses notifications", 'OK', { duration: 5000 });
        else this.snackBar.open(r.appareil ? 'Notification envoyée' : 'Envoyée dans sa boîte de réception (aucun appareil enregistré)', 'OK', { duration: 4000 });
        if (this.ouvert === f.ligne.userId) this.chargerJournal(f.ligne.userId);
      },
      error: err => { this.envoi = false; this.snackBar.open(err?.error?.message || 'Envoi impossible.', 'Fermer', { duration: 5000 }); }
    });
  }

  /** Reflète tout de suite la relance dans la carte, sans recharger toute la liste. */
  private mettreAJour(l: LigneSuivi, canal: string): void {
    l.nbRelances += 1;
    l.derniereRelance = new Date().toISOString();
    l.dernierCanal = canal;
    if (this.ouvert === l.userId) this.chargerJournal(l.userId);
  }
}
