import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environment';

export type NiveauGroupe = 'NOUVEAU' | 'ACTIF' | 'EN_VEILLE' | 'DORMANT';
/** Niveau du club d'après ce qu'il a réellement fait : actif = au moins une feuille de match saisie et un match joué depuis moins de 60 jours. */
export type NiveauClub = 'INSCRIT' | 'DEMARRE' | 'ACTIF' | 'REGULIER' | 'ENDORMI';
export type GraviteAlerte = 'HAUTE' | 'MOYENNE' | 'BASSE';
export type CanalGroupe = 'NOTIFICATION' | 'EMAIL' | 'APPEL' | 'WHATSAPP' | 'NOTE';

export interface ResponsableGroupe {
  userId: number; nom: string; username: string; tel: string | null; email: string | null; appareil: boolean; derniereActivite: string | null;
}

/** Une chose à faire pour ce groupe. {@code conseil} : message proposé au responsable ; {@code code} : sujet (DEMANDES, FEUILLES…). */
export interface AlerteGroupe { code: string; gravite: GraviteAlerte; titre: string; detail: string; conseil: string; url: string; }

export interface ComposanteScore { code: string; libelle: string; points: number; max: number; detail: string; }

export interface DerniereRelanceGroupe { date: string; canal: string; par: string | null; code: string | null; }

export interface LigneGroupe {
  id: number; nom: string; discipline: string | null; ville: string | null; actif: boolean; creeLe: string | null; ageJours: number;
  niveau: NiveauGroupe; score: number; derniereActivite: string | null; joursSansActivite: number | null;
  membres: number; membresAvecCompte: number; membresActifs14j: number;
  responsables: ResponsableGroupe[];
  demandesEnAttente: number; joursDemandeLaPlusAncienne: number | null;
  matchsTotal: number; matchsAVenir: number; prochainMatch: string | null; joursAvantProchainMatch: number | null; dernierMatch: string | null;
  matchsPasses30j: number; matchsPassesSansFeuille30j: number;
  saisonActive: boolean; finances: boolean; mouvements30j: number; annonces30j: number;
  liensInvitationActifs: number; utilisationsInvitations: number;
  derniereRelance: DerniereRelanceGroupe | null; nbRelances: number; joursDepuisRelance: number | null; relanceRecente: boolean;
  alertes: AlerteGroupe[]; composantes: ComposanteScore[];
  priorite: number; aRelancer: boolean; joignable: boolean;
  niveauClub: NiveauClub | null;
}

export interface ResumeGroupes {
  groupes: number; actifs: number; enVeille: number; dormants: number; nouveaux: number;
  demandesEnAttente: number; groupesAvecDemandes: number; aRelancer: number; sansMatchAVenir: number;
  clubsParNiveau?: Partial<Record<NiveauClub, number>>;
}

/** {@code avertissements} : données que le serveur n'a pas pu lire (les chiffres concernés sont à prendre avec prudence). */
export interface ReponseGroupes { resume: ResumeGroupes; groupes: LigneGroupe[]; avertissements: string[]; }

export interface DemandeurGroupe { userId: number; username: string; email: string | null; depuis: string | null; jours: number | null; }

export interface JournalGroupe {
  id: number; userId: number; responsable: string | null; code: string | null; canal: string; message: string | null;
  par: string | null; livree: boolean | null; creeLe: string;
}

export interface DetailGroupe { demandeurs: DemandeurGroupe[]; journal: JournalGroupe[]; }

export interface ResultatRelanceGroupe { envoyees: number; livrees: number; sansAppareil: number; sansEmail: number; }

/** Suivi des 2-0 (administrateur) : activité, demandes en attente, relance des responsables. */
@Injectable({ providedIn: 'root' })
export class SuiviGroupesService {
  private url = `${environment.apiUrl}/admin/suivi-groupes`;

  constructor(private http: HttpClient) {}

  suivi(): Observable<ReponseGroupes> { return this.http.get<ReponseGroupes>(this.url); }

  detail(groupeId: number): Observable<DetailGroupe> { return this.http.get<DetailGroupe>(`${this.url}/${groupeId}/detail`); }

  /** Les derniers jours : combien de matchs, de feuilles saisies, de feuilles manquantes. */
  frise(jours = 14): Observable<JourMatchs[]> { return this.http.get<JourMatchs[]>(`${this.url}/matchs/jours`, { params: { jours } }); }

  /** Les matchs d'un jour (AAAA-MM-JJ), feuilles manquantes d'abord. */
  matchsDuJour(date: string): Observable<MatchDuJour[]> { return this.http.get<MatchDuJour[]>(`${this.url}/matchs/jour`, { params: { date } }); }

  /** Les matchs d'une période (à venir comme passés), 92 jours au plus. */
  matchsPeriode(du: string, au: string): Observable<MatchDuJour[]> { return this.http.get<MatchDuJour[]>(`${this.url}/matchs/periode`, { params: { du, au } }); }

  /** Qui joue d'habitude quel jour de la semaine (les dernières semaines), avec l'assiduité de saisie. */
  semaine(semaines = 8): Observable<JourSemaine[]> { return this.http.get<JourSemaine[]>(`${this.url}/matchs/semaine`, { params: { semaines } }); }

  relancer(groupeId: number, canal: CanalGroupe, code: string | null, message: string | null, userId: number | null): Observable<ResultatRelanceGroupe> {
    return this.http.post<ResultatRelanceGroupe>(`${this.url}/${groupeId}/relances`, { canal, code, message, userId });
  }
}

/** Un jour de la frise : combien de matchs, de feuilles saisies, de feuilles manquantes. */
export interface JourMatchs {
  date: string; matchs: number; saisis: number; manquants: number; nonJoues: number; groupes: number; groupesEnRetard: number;
}

export type StatutMatchJour = 'SAISIE' | 'NON_JOUE' | 'A_VENIR' | 'AUJOURDHUI' | 'EN_RETARD';

export interface MatchDuJour {
  id: number; groupeId: number; groupe: string; heure: string | null; type: string | null; libelle: string | null;
  statut: StatutMatchJour; statutFiche: string | null; joueurs: number; evenements: number;
  rapporteur: string | null; motifNonJoue: string | null; joursRetard: number;
  /** AAAA-MM-JJ */
  date: string;
  /** Membres listés sur la fiche (présences), qu'ils aient joué ou non. */
  inscrits: number;
  /** Un rapporteur (membre ou nom saisi) est renseigné. */
  rapporteurDesigne: boolean;
  /** Membres qui ont annoncé « je viens » avant le match, et nombre de réponses au total. */
  annoncesPresents: number;
  annoncesTotal: number;
  /** Membres arrivés au stade (check-in, contrôlé ou validé par le responsable). */
  arrives: number;
}

/** Un groupe qui joue habituellement un jour de la semaine, avec son assiduité de saisie sur la période. */
export interface GroupeHabituel {
  groupeId: number; groupe: string; matchs: number; saisis: number; tauxSaisie: number | null; heure: string | null;
  jourDeclare: boolean; dernierMatch: string | null; dernierSaisi: boolean;
}

/** Un jour de la semaine (1 = lundi … 7 = dimanche) et les groupes qui y jouent d'habitude, les moins assidus d'abord. */
export interface JourSemaine { jour: number; nom: string; groupes: GroupeHabituel[]; nbGroupes: number; matchs: number; saisis: number; tauxSaisie: number | null; }
