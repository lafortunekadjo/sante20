// services/reglement-api.service.ts
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environment';

export type CibleReglement = 'groupe' | 'competition';
export type VisibiliteDocument = 'PUBLIC' | 'MEMBRES' | 'RESPONSABLES';

export interface ReglementInfo {
  present: boolean;
  nomFichier?: string | null;
  tailleOctets?: number | null;
  visibilite?: VisibiliteDocument | null;
  majLe?: string | null;
  peutLire: boolean;
  peutGerer: boolean;
}

/** Règlement (PDF) d'un 2-0 ou d'une compétition : la lecture dépend de la visibilité choisie par son responsable. */
@Injectable({ providedIn: 'root' })
export class ReglementApiService {

  private http = inject(HttpClient);
  private lecture(cible: CibleReglement, id: number) { return `${environment.apiUrl}/public/reglements/${cible}/${id}`; }
  private gestion(cible: CibleReglement, id: number) { return `${environment.apiUrl}/reglements/${cible}/${id}`; }

  info(cible: CibleReglement, id: number): Observable<ReglementInfo> {
    return this.http.get<ReglementInfo>(this.lecture(cible, id));
  }

  /** Le PDF, lu avec le jeton de la personne connectée (un lien direct ne le porterait pas). */
  fichier(cible: CibleReglement, id: number): Observable<Blob> {
    return this.http.get(`${this.lecture(cible, id)}/fichier`, { responseType: 'blob' });
  }

  deposer(cible: CibleReglement, id: number, fichier: File, visibilite: VisibiliteDocument): Observable<ReglementInfo> {
    const fd = new FormData();
    fd.append('file', fichier);
    fd.append('visibilite', visibilite);
    return this.http.post<ReglementInfo>(this.gestion(cible, id), fd);
  }

  changerVisibilite(cible: CibleReglement, id: number, visibilite: VisibiliteDocument): Observable<ReglementInfo> {
    return this.http.patch<ReglementInfo>(`${this.gestion(cible, id)}/visibilite`, { visibilite });
  }

  retirer(cible: CibleReglement, id: number): Observable<void> {
    return this.http.delete<void>(this.gestion(cible, id));
  }
}
