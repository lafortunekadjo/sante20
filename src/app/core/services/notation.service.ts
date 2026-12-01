import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environment';

export type CritereNote = 'TECHNIQUE' | 'TACTIQUE' | 'EFFORT' | 'ESPRIT_EQUIPE' | 'FAIR_PLAY' | 'IMPACT';
export type ModeNotation = 'RESPONSABLE' | 'JOUEURS' | 'COMBINE';
export type LiaisonMvp = 'AUCUNE' | 'DEPARTAGE' | 'POIDS';

export interface CritereConfig { code: CritereNote; libelle: string; actif: boolean; bareme: number; }

/** Réglages de la notation des joueurs pour un groupe. */
export interface NotationConfig {
  active: boolean;
  mode: ModeNotation;
  poidsResponsable: number;
  minNotesJoueurs: number;
  fenetreHeures: number;
  liaisonMvp: LiaisonMvp;
  poidsNotesMvp: number;
  minMatchsClassement: number;
  classementVisible: boolean;
  criteres: CritereConfig[];
}

export interface DemandeNotationConfig {
  active: boolean;
  mode: ModeNotation;
  poidsResponsable: number;
  minNotesJoueurs: number;
  fenetreHeures: number;
  liaisonMvp: LiaisonMvp;
  poidsNotesMvp: number;
  minMatchsClassement: number;
  classementVisible: boolean;
  criteres: CritereNote[];
  baremes: Partial<Record<CritereNote, number>>;
}

/** Un joueur vu par le responsable : sa note, la moyenne anonyme des joueurs et la note finale. */
export interface JoueurANoter {
  membreId: number;
  nom: string;
  points: Partial<Record<CritereNote, number>>;
  note: number | null;
  commentaire: string | null;
  moyenneJoueurs: number | null;
  nbNotesJoueurs: number;
  noteFinale: number | null;
  /** Note finale du joueur au match noté juste avant celui-ci (null s'il n'en a pas) : sert à la progression. */
  notePrecedente: number | null;
}

/** Une note à enregistrer dans un lot. */
export interface NoteDuLot { membreId: number; points: Partial<Record<CritereNote, number>>; commentaire: string | null; }

export interface FeuilleNotation {
  matchId: number;
  modifiable: boolean;
  raison: string | null;
  mode: ModeNotation;
  criteres: CritereConfig[];
  joueurs: JoueurANoter[];
}

/** Un coéquipier à noter, avec la note que j'ai donnée (jamais celles des autres). */
export interface Coequipier { membreId: number; nom: string; maNote: number | null; }

export interface FeuillePairs {
  matchId: number;
  modifiable: boolean;
  raison: string | null;
  fermeLe: string | null;
  coequipiers: Coequipier[];
}

export interface MatchAPairs { matchId: number; date: string | null; fermeLe: string; aNoter: number; notes: number; }

export interface Resultat {
  membreId: number;
  nom: string;
  noteResponsable: number | null;
  moyenneJoueurs: number | null;
  nbNotesJoueurs: number;
  noteFinale: number | null;
}

export interface NoteMatch { matchId: number; date: string | null; note: number; }
export interface ResumeNotes { membreId: number; nbMatchs: number; moyenne: number | null; derniers: NoteMatch[]; }

/** Une ligne du classement des notes : moyenne des notes finales, matchs notés et 5 dernières notes (la forme). */
export interface LigneClassementNotes { rang: number; membreId: number; nom: string; moyenne: number; nbMatchs: number; forme: number[]; }
export interface ClassementNotes { debut: string | null; fin: string | null; minMatchs: number; visible: boolean; lignes: LigneClassementNotes[]; }

export const BAREME_MIN = 3;
export const BAREME_MAX = 10;
export const CRITERES_MIN = 2;
export const CRITERES_MAX = 5;

@Injectable({ providedIn: 'root' })
export class NotationService {
  private url = `${environment.apiUrl}/notation`;

  constructor(private http: HttpClient) {}

  config(): Observable<NotationConfig> { return this.http.get<NotationConfig>(`${this.url}/config`); }

  sauverConfig(d: DemandeNotationConfig): Observable<NotationConfig> { return this.http.put<NotationConfig>(`${this.url}/config`, d); }

  // ── Le responsable note
  feuille(matchId: number): Observable<FeuilleNotation> { return this.http.get<FeuilleNotation>(`${this.url}/match/${matchId}`); }

  /** Enregistre toutes les notes d'un coup (tout ou rien) et renvoie la feuille à jour. */
  noterTous(matchId: number, notes: NoteDuLot[]): Observable<FeuilleNotation> {
    return this.http.put<FeuilleNotation>(`${this.url}/match/${matchId}/joueurs`, { notes });
  }

  noter(matchId: number, membreId: number, points: Partial<Record<CritereNote, number>>, commentaire?: string | null): Observable<JoueurANoter> {
    return this.http.put<JoueurANoter>(`${this.url}/match/${matchId}/joueurs/${membreId}`, { points, commentaire: commentaire ?? null });
  }

  // ── Les joueurs notent leurs coéquipiers (anonyme)
  mesMatchs(): Observable<MatchAPairs[]> { return this.http.get<MatchAPairs[]>(`${this.url}/mes-matchs`); }

  coequipiers(matchId: number): Observable<FeuillePairs> { return this.http.get<FeuillePairs>(`${this.url}/match/${matchId}/coequipiers`); }

  noterCoequipier(matchId: number, membreId: number, note: number): Observable<Coequipier> {
    return this.http.put<Coequipier>(`${this.url}/match/${matchId}/coequipiers/${membreId}`, { note });
  }

  // ── Résultats
  resultats(matchId: number): Observable<Resultat[]> { return this.http.get<Resultat[]>(`${this.url}/match/${matchId}/resultats`); }

  classement(debut?: string, fin?: string): Observable<ClassementNotes> {
    const params: Record<string, string> = {};
    if (debut) params['debut'] = debut;
    if (fin) params['fin'] = fin;
    return this.http.get<ClassementNotes>(`${this.url}/classement`, { params });
  }

  /** Notes d'un utilisateur dans le groupe actif (fiche de profil) : réservé à lui-même et au responsable. */
  parUtilisateur(userId: number): Observable<ResumeNotes> { return this.http.get<ResumeNotes>(`${this.url}/utilisateur/${userId}`); }

  /** Mes notes dans le groupe actif. */
  moi(): Observable<ResumeNotes> { return this.http.get<ResumeNotes>(`${this.url}/moi`); }

  resume(membreId: number): Observable<ResumeNotes> { return this.http.get<ResumeNotes>(`${this.url}/joueur/${membreId}`); }

  /** Note du match sur 10 : somme des points / somme des barèmes (même calcul que le serveur, pour l'aperçu en direct). */
  static noteSur10(points: Partial<Record<CritereNote, number>>, criteres: CritereConfig[]): number | null {
    let obtenus = 0, total = 0;
    for (const c of criteres.filter(x => x.actif)) {
      const p = points[c.code];
      if (p == null) return null;
      obtenus += p;
      total += c.bareme;
    }
    return total > 0 ? Math.round(obtenus / total * 100) / 10 : null;
  }
}
