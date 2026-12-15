// services/amical-cote-api.service.ts
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environment';

export interface AmicalEtatDTO {
  matchId: number; groupeCreateur: string; groupeAdverse: string;
  estCreateur: boolean; estAdverse: boolean; peutEditerCote2: boolean; peutDecider: boolean; peutContreSigner: boolean;
  statutFiche: string; scoreOfficielCreateur: number; scoreOfficielAdverse: number;
  ecartPropose?: number | null; ecartStatut?: 'EN_ATTENTE' | 'CONTESTE' | null;
  contreSigne: boolean; contreSignePar?: string | null; contreSigneLe?: string | null;
}

export interface LigneAdverseDTO {
  membre?: number | null; nomOccasionnel?: string | null;
  aJoue: boolean; buts: number; penalti: number; passes: number; butsContreSonCamp: number;
  cartonsJaunes: number; cartonsRouges: number; estCapitaine: boolean; estGardien: boolean; motifNonJoue?: string | null;
}

@Injectable({ providedIn: 'root' })
export class AmicalCoteApiService {
  private http = inject(HttpClient);
  private base(matchId: number) { return `${environment.apiUrl}/matchs/${matchId}/amical`; }

  etat(matchId: number): Observable<AmicalEtatDTO> { return this.http.get<AmicalEtatDTO>(`${this.base(matchId)}/etat`); }
  presences(matchId: number): Observable<any[]> { return this.http.get<any[]>(`${environment.apiUrl}/presences/match/${matchId}`); }
  enregistrerCoteAdverse(matchId: number, lignes: LigneAdverseDTO[]): Observable<AmicalEtatDTO> {
    return this.http.post<AmicalEtatDTO>(`${this.base(matchId)}/cote-adverse`, lignes);
  }
  accepterEcart(matchId: number): Observable<AmicalEtatDTO> { return this.http.post<AmicalEtatDTO>(`${this.base(matchId)}/ecart/accepter`, {}); }
  contesterEcart(matchId: number): Observable<AmicalEtatDTO> { return this.http.post<AmicalEtatDTO>(`${this.base(matchId)}/ecart/contester`, {}); }
  contreSigner(matchId: number): Observable<AmicalEtatDTO> { return this.http.post<AmicalEtatDTO>(`${this.base(matchId)}/contre-signer`, {}); }
  feuillePdf(matchId: number): Observable<Blob> { return this.http.get(`${this.base(matchId)}/feuille.pdf`, { responseType: 'blob' }); }
}
