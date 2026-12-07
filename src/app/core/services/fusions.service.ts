import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environment';

export type TypeFusion = 'GROUPE' | 'COMPTE';

/** Une fusion déjà faite : ce qui a été absorbé, ce qui reste, par qui, et ce qui a été déplacé. */
export interface FusionJournal {
  id: number; type: TypeFusion; sourceId: number | null; sourceNom: string | null; cibleId: number | null; cibleNom: string | null;
  resume: string | null; par: string | null; creeLe: string;
}

export interface InfoGroupeFusion { id: number; nom: string; ville: string | null; membres: number; matchs: number; }

export interface ApercuFusionGroupes {
  source: InfoGroupeFusion | null; cible: InfoGroupeFusion | null;
  membresATransferer: number; membresRegroupes: number; fichesSansCompte: number; responsablesATransferer: number;
  equipesARenommer: string[]; lignesParTable: Record<string, number>; avertissements: string[]; fusionPossible: boolean;
}

export interface ResultatFusionGroupes {
  source: string; cible: string; membresTransferes: number; membresRegroupes: number; deplace: Record<string, number>; remarques: string[];
}

/** Fusions de groupes et journal des fusions (administrateur). */
@Injectable({ providedIn: 'root' })
export class FusionsService {
  private url = `${environment.apiUrl}/admin/fusions`;

  constructor(private http: HttpClient) {}

  liste(type?: TypeFusion): Observable<FusionJournal[]> {
    return this.http.get<FusionJournal[]>(this.url, { params: type ? { type } : {} });
  }

  /** Paires de groupes qui se ressemblent, avec les raisons : à vérifier avant toute fusion. */
  suggestions(): Observable<SuggestionFusion[]> { return this.http.get<SuggestionFusion[]>(`${this.url}/groupes/suggestions`); }

  /** Ces deux groupes sont distincts : ils ne sont plus proposés. */
  ignorer(groupeAId: number, groupeBId: number): Observable<void> { return this.http.post<void>(`${this.url}/groupes/suggestions/ignorer`, { groupeAId, groupeBId }); }

  /** Ce que la fusion ferait, sans rien modifier. */
  apercu(sourceId: number, cibleId: number): Observable<ApercuFusionGroupes> {
    return this.http.get<ApercuFusionGroupes>(`${this.url}/groupes/apercu`, { params: { sourceId, cibleId } });
  }

  /** Fusionne : le groupe sourceId est absorbé par cibleId. confirmation : nom exact du groupe absorbé. */
  fusionnerGroupes(sourceId: number, cibleId: number, confirmation: string): Observable<ResultatFusionGroupes> {
    return this.http.post<ResultatFusionGroupes>(`${this.url}/groupes`, { sourceId, cibleId, confirmation });
  }
}

/** Un groupe dans une suggestion de fusion. */
export interface ResumeSuggestion {
  id: number; nom: string; ville: string | null; stade: string | null; jour: string | null; heure: string | null;
  membres: number; matchsSaisis: number; creeLe: string | null; responsables: string[];
}

export type ConfianceSuggestion = 'TRES_PROBABLE' | 'PROBABLE' | 'A_VERIFIER';

/** Deux groupes qui se ressemblent, avec les raisons du rapprochement et le groupe proposé pour être conservé (à vérifier par l'administrateur). */
export interface SuggestionFusion {
  a: ResumeSuggestion; b: ResumeSuggestion; score: number; confiance: ConfianceSuggestion; raisons: string[];
  conserverId: number; absorberId: number; pourquoiConserver: string;
}
