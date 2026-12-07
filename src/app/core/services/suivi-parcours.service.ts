import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environment';

export type ProfilSuivi = 'RESPONSABLE' | 'MEMBRE' | 'SANS_GROUPE';
export type CanalRelance = 'NOTIFICATION' | 'EMAIL' | 'APPEL' | 'WHATSAPP' | 'NOTE';

export interface EtapeEtat { code: string; libelle: string; fait: boolean; date: string | null; }

/** Un utilisateur dans le tableau de suivi. */
export interface LigneSuivi {
  userId: number;
  username: string;
  email: string | null;
  tel: string | null;
  profil: ProfilSuivi;
  groupeNom: string | null;
  inscritLe: string | null;
  derniereActivite: string | null;
  actif: boolean;
  faites: number;
  total: number;
  etapeCourante: string;
  etapeLibelle: string;
  depuisJours: number | null;
  complet: boolean;
  bloque: boolean;
  demandeEnAttente: boolean;
  appareil: boolean;
  nbRelances: number;
  derniereRelance: string | null;
  dernierCanal: string | null;
  autoParEtape: Record<string, number>;
  etapes: EtapeEtat[];
  /** Matchs déjà joués par cet utilisateur. */
  matchsJoues: number;
  /** Ses 2-0 : effectif, jour habituel de match et prochain match. */
  groupes: GroupeSuivi[];
  /** Demandes d'adhésion en attente (2-0 visé, ancienneté, effectif, prochain match). */
  demandes: DemandeSuivie[];
  /** Prochain match qui le concerne (ses 2-0 ou celui qu'il a demandé à rejoindre) : date ISO « AAAA-MM-JJ ». */
  prochainMatch: string | null;
  heureProchainMatch: string | null;
  /** Vrai quand aucun match n'est créé : la date vient du jour habituel du 2-0. */
  prochainMatchEstime: boolean;
  groupeProchainMatch: string | null;
  joursAvantMatch: number | null;
  /** N'a encore joué aucun match et un match approche. */
  avantPremierMatch: boolean;
  /** Idem, avec un match dans 3 jours ou moins : à relancer sans attendre. */
  urgent: boolean;
}

export interface GroupeSuivi {
  id: number; nom: string; responsable: boolean; membres: number; matchs: number;
  jourMatch: string | null; heureMatch: string | null;
  prochainMatch: string | null; heureProchain: string | null; lieuProchain: string | null; prochainEstime: boolean;
}

export interface DemandeSuivie {
  groupeId: number; groupeNom: string; depuis: string | null; joursAttente: number | null; membres: number;
  jourMatch: string | null; prochainMatch: string | null; prochainEstime: boolean;
}

export interface ResumeSuivi { utilisateurs: number; nouveauxSemaine: number; bloques: number; complets: number; sansGroupe: number; sansAppareil: number; }
export interface PasEntonnoir { code: string; libelle: string; portee: 'TOUS' | 'RESPONSABLE' | 'MEMBRE' | 'CONNECTE_A_UN_GROUPE'; atteints: number; base: number; }
/** {@code avertissements} : données que le serveur n'a pas pu lire (les chiffres sont alors à prendre avec prudence). */
export interface ReponseSuivi { resume: ResumeSuivi; entonnoir: PasEntonnoir[]; utilisateurs: LigneSuivi[]; avertissements: string[]; }
export interface ModeleMessage { titre: string; texte: string; url: string; }
export interface LigneJournal { id: number; etape: string | null; canal: string; message: string | null; par: string | null; livree: boolean | null; creeLe: string; }
export interface ResultatRelance { livree: boolean; appareil: boolean; sansEmail: boolean; }

/** Suivi du parcours des nouveaux utilisateurs (administrateur). */
@Injectable({ providedIn: 'root' })
export class SuiviParcoursService {
  private url = `${environment.apiUrl}/admin/suivi-parcours`;

  constructor(private http: HttpClient) {}

  suivi(): Observable<ReponseSuivi> { return this.http.get<ReponseSuivi>(this.url); }

  modeles(): Observable<Record<string, ModeleMessage>> { return this.http.get<Record<string, ModeleMessage>>(`${this.url}/modeles`); }

  historique(userId: number): Observable<LigneJournal[]> { return this.http.get<LigneJournal[]>(`${this.url}/${userId}/relances`); }

  relancer(userId: number, canal: CanalRelance, etape: string | null, message: string | null): Observable<ResultatRelance> {
    return this.http.post<ResultatRelance>(`${this.url}/${userId}/relances`, { canal, etape, message });
  }
}
