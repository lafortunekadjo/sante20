import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, of, shareReplay } from 'rxjs';
import { environment } from '../../environment';

/** Un pays pour un sélecteur : drapeau, nom et indicatif téléphonique (sans « + »). */
export interface PaysGeo { id: number; code: string | null; nom: string; indicatif: string | null; drapeau: string; }

export interface VilleGeo { id: number; nom: string; region: string | null; population: number | null; paysId: number | null; paysNom: string | null; }

/**
 * Pays et villes pour les formulaires : on choisit le pays, puis la ville en tapant quelques lettres (la liste complète compte des
 * dizaines de milliers de villes et n'est jamais chargée). Routes publiques : elles servent dès l'inscription.
 */
@Injectable({ providedIn: 'root' })
export class GeographieService {
  private url = `${environment.apiUrl}/geo`;
  private pays$?: Observable<PaysGeo[]>;

  constructor(private http: HttpClient) {}

  /** Tous les pays, le Cameroun en tête ; chargés une seule fois pour toute la session. */
  pays(): Observable<PaysGeo[]> {
    if (!this.pays$) this.pays$ = this.http.get<PaysGeo[]>(`${this.url}/pays`).pipe(shareReplay(1));
    return this.pays$;
  }

  /** Villes d'un pays qui correspondent à ce qui est tapé (vide : les plus peuplées) ; 30 résultats au plus par défaut. */
  villes(paysId: number, q = '', limite = 30): Observable<VilleGeo[]> {
    if (!paysId) return of([]);
    const params: Record<string, string> = { limite: String(limite) };
    if (q.trim()) params['q'] = q.trim();
    return this.http.get<VilleGeo[]>(`${this.url}/pays/${paysId}/villes`, { params });
  }

  ville(id: number): Observable<VilleGeo> { return this.http.get<VilleGeo>(`${this.url}/villes/${id}`); }
}
