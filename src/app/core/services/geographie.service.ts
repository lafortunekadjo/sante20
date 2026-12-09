import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map, of, shareReplay } from 'rxjs';
import { environment } from '../../environment';

/** Octets windows-1252 des caractères hors latin-1 (0x80-0x9F), pour retrouver l'UTF-8 d'origine. */
const CP1252: Record<number, number> = {
  0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89,
  0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95,
  0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F
};

/** « AlgÃ©rie » → « Algérie » : défait un texte UTF-8 lu à tort en windows-1252 ; laisse intact tout texte déjà correct. */
export function reparerAccents(texte: string): string {
  if (!/[ÃÂâ]/.test(texte)) return texte;
  const octets: number[] = [];
  for (const c of texte) {
    const code = c.codePointAt(0)!;
    const o = code < 256 ? code : CP1252[code];
    if (o === undefined) return texte;
    octets.push(o);
  }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(octets)); } catch { return texte; }
}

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
    if (!this.pays$) {
      this.pays$ = this.http.get<PaysGeo[]>(`${this.url}/pays`).pipe(
        map(l => l.map(p => ({ ...p, nom: reparerAccents(p.nom) }))),
        shareReplay(1));
    }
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
