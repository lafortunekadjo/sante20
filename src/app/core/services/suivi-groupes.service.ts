import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environment';

export type NiveauGroupe = 'NOUVEAU' | 'ACTIF' | 'EN_VEILLE' | 'DORMANT';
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
}

export interface ResumeGroupes {
  groupes: number; actifs: number; enVeille: number; dormants: number; nouveaux: number;
  demandesEnAttente: number; groupesAvecDemandes: number; aRelancer: number; sansMatchAVenir: number;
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

  relancer(groupeId: number, canal: CanalGroupe, code: string | null, message: string | null, userId: number | null): Observable<ResultatRelanceGroupe> {
    return this.http.post<ResultatRelanceGroupe>(`${this.url}/${groupeId}/relances`, { canal, code, message, userId });
  }
}
