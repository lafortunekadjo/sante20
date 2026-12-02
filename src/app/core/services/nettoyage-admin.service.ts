import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environment';

export type TypeNettoyage = 'GROUPE' | 'USER';

export interface GroupeNettoyage { id: number; nom: string; abreviation: string | null; discipline: string | null; membres: number; }
export interface UtilisateurNettoyage { id: number; username: string; email: string | null; groupes: number; admin: boolean; }

export interface ResultatNettoyage {
  simulation: boolean;
  supprimees: Record<string, number>;
  detachees: Record<string, number>;
  comptesSupprimes: number[];
  avertissements: string[];
}

/** Suppression en cascade de groupes et d'utilisateurs, pour nettoyer les données de test (administrateur). */
@Injectable({ providedIn: 'root' })
export class NettoyageAdminService {
  private url = `${environment.apiUrl}/admin/nettoyage`;

  constructor(private http: HttpClient) {}

  groupes(q: string): Observable<GroupeNettoyage[]> { return this.http.get<GroupeNettoyage[]>(`${this.url}/groupes`, { params: { q } }); }

  utilisateurs(q: string): Observable<UtilisateurNettoyage[]> { return this.http.get<UtilisateurNettoyage[]>(`${this.url}/utilisateurs`, { params: { q } }); }

  apercu(type: TypeNettoyage, ids: number[], supprimerComptes: boolean): Observable<ResultatNettoyage> {
    return this.http.post<ResultatNettoyage>(`${this.url}/apercu`, { type, ids, supprimerComptes });
  }

  supprimer(type: TypeNettoyage, ids: number[], supprimerComptes: boolean, confirmation: string): Observable<ResultatNettoyage> {
    return this.http.post<ResultatNettoyage>(`${this.url}/supprimer`, { type, ids, supprimerComptes, confirmation });
  }
}
