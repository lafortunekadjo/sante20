import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { catchError, Observable, throwError } from 'rxjs';
import { environment } from '../../environment';
import { Membre } from '../models/membre.model';
import { HistoriqueEquipe } from '../../core/models/historique-equipe.model';

@Injectable({
  providedIn: 'root'
})
export class MembreService {

    constructor(private http: HttpClient) {}

     private apiUrl = `${environment.apiUrl}/membres`; 

  getMembreWithStats(membreId: number): Observable<Membre> {
    return this.http.get<Membre>(`${environment.apiUrl}/membres/${membreId}/stats`);
  }

   /** Joueurs occasionnels du groupe actif (invités saisis par leur nom sur les fiches de match). */
  getOccasionnels(): Observable<OccasionnelResume[]> {
    return this.http.get<OccasionnelResume[]>(`${environment.apiUrl}/membres/occasionnels`);
  }

  /** Fait d'un occasionnel un membre : ses présences passées lui sont rattachées, statistiques conservées. */
  convertirOccasionnel(demande: DemandeConversionOccasionnel): Observable<ConversionOccasionnel> {
    return this.http.post<ConversionOccasionnel>(`${environment.apiUrl}/membres/occasionnels/convertir`, demande);
  }

  getMembres(): Observable<Membre[]> {
    return this.http.get<Membre[]>(`${environment.apiUrl}/membres/all`);
  }

  // Membres du groupe
  getGroupMembers(): Observable<any[]> {
    return this.http.get<Membre[]>(`${environment.apiUrl}/groupes/membre1`).pipe(
      catchError(err => {
        console.error('Erreur lors de la récupération des membres:', err);
        return throwError(err);
      })
    );
  }

  createMember(membre: any): Observable<Membre> {
    
    const payload = {
      nom: membre.nom,
      prenom: membre.prenom,
      dateNaissance: membre.dateNaissance,
      poste: membre.poste || null,
      ...(membre.postesSecondaires !== undefined ? { postesSecondaires: membre.postesSecondaires } : {}),
      email: membre.email || null,
      cotisationPayee: membre.cotisationPayee,
      roleCO: membre.roleCO || null,
      equipe: membre.equipe?.id || null,
      groupe: membre.groupe.id,
      user: membre.user?.id,
      active: membre.active,
       customRole:membre.roleCustom?.id || null,
       // compte à créer avec le membre : le serveur l'enregistre dans la même transaction (tout ou rien)
       nouveauUser: membre.nouveauUser || undefined
    };
    console.log(payload)
    return this.http.post<Membre>(`${environment.apiUrl}/membres`, payload).pipe(
      catchError(err => {
        console.error('Erreur lors de la création du membre:', err);
        return throwError(err);
      })
    );
  }

  // updateMember(id: number, membre: Membre): Observable<Membre> {
  //   const payload = {
  //     nom: membre.nom,
  //     prenom: membre.prenom,
  //     dateNaissance: membre.dateNaissance,
  //     poste: membre.poste || null,
  //     email: membre.email || null,
  //     cotisationPayee: membre.cotisationPayee,
  //     roleCO: membre.roleCO || null,
  //     equipe: membre.equipe || null,
  //     groupe: membre.groupe.id,
  //     user: membre.user.id,
  //     active: membre.active
  //   };
  //   return this.http.put<Membre>(`${environment.apiUrl}/membres/{$id}`, payload).pipe(
  //     catchError(err => {
  //       console.error('Erreur lors de la mise à jour du membre:', err);
  //       return throwError(err);
  //     })
  //   );
  // }

  deleteMember(id: number): Observable<void> {
    return this.http.delete<void>(`${environment.apiUrl}/membres/${id}`).pipe(
      catchError(err => {
        console.error('Erreur lors de la suppression du membre:', err);
        return throwError(err);
      })
    );
  }

  activateMember(id: number): Observable<void> {
    return this.http.get<void>(`${environment.apiUrl}/membres/enable/${id}`, {}).pipe(
      catchError(err => {
        console.error('Erreur lors de l’activation du membre:', err);
        return throwError(err);
      })
    );
  }

  deactivateMember(id: number): Observable<void> {
    return this.http.put<void>(`${environment.apiUrl}/membres/disable/${id}`, {}).pipe(
      catchError(err => {
        console.error('Erreur lors de la désactivation du membre:', err);
        return throwError(err);
      })
    );
  }



  /** Archive un membre qui quitte le groupe (réservé au responsable). */
  archiverMembre(id: number, demande: { motif: string; commentaire?: string; dateDepart?: string }): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/${id}/archiver`, demande);
  }

  /** Enregistre le retour d'un membre archivé. */
  reactiverMembre(id: number, demande: { commentaire?: string; dateRetour?: string }): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/${id}/reactiver`, demande);
  }

  /** Parcours du membre : arrivée, départs, retours. */
  historiqueMembre(id: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/${id}/historique`);
  }

  createMembre(membre: any): Observable<Membre> {
     const payload = {
      nom: membre.nom,
      prenom: membre.prenom,
      dateNaissance: membre.dateNaissance,
      poste: membre.poste || null,
      ...(membre.postesSecondaires !== undefined ? { postesSecondaires: membre.postesSecondaires } : {}),
      email: membre.email || null,
      cotisationPayee: membre.cotisationPayee,
      roleCO: membre.roleCO || null,
      equipe: membre.equipe?.id || null,
      groupe: membre.groupe.id,
      user: membre.user.id || null,
      active: membre.true,
        customRole:membre.roleCustom?.id || null
    };
    return this.http.post<Membre>(this.apiUrl, payload);
  }

  updateMembre(id: number, membre: any): Observable<Membre> {
    const payload = {
      nom: membre.nom,
      prenom: membre.prenom,
      dateNaissance: membre.dateNaissance,
      poste: membre.poste || null,
      ...(membre.postesSecondaires !== undefined ? { postesSecondaires: membre.postesSecondaires } : {}),
      email: membre.email || null,
      cotisationPayee: membre.cotisationPayee,
      roleCO: membre.roleCO || null,
      equipe: membre.equipe?.id || null,
      id:id,
      // groupe: membre.groupe.id,
      active: true,
      sexe:membre.sexe,

      customRole:membre.roleCustom?.id || null


    };
    return this.http.put<Membre>(`${this.apiUrl}/${id}`, payload);
  }

  getMembreById(id: number): Observable<Membre> {
    return this.http.get<Membre>(`${this.apiUrl}/${id}`);
  }

  getAllMembres(): Observable<Membre[]> {
    return this.http.get<Membre[]>(`${this.apiUrl}/groupe`);
  }



  getMembresByGroupeId(groupeId: number): Observable<Membre[]> {
    return this.http.get<Membre[]>(`${this.apiUrl}/groupe/${groupeId}`);
  }

  getMembresByEquipeId(equipeId: number): Observable<Membre[]> {
    return this.http.get<Membre[]>(`${this.apiUrl}/equipe/${equipeId}`);
  }

  getMembreByUserId(userId: number): Observable<Membre> {
    return this.http.get<Membre>(`${this.apiUrl}/user/${userId}`);
  }

  deleteMembre(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  // dans membre.service.ts
assignEquipesBulk(assignments: { membreId: number; equipeId: number | null; equipeNom?: string }[]) {
  return this.http.post(`${this.apiUrl}/assign-equipes`, { assignments });
}

getHistoriqueEquipes(membreId: number) {
  return this.http.get<HistoriqueEquipe[]>(`${this.apiUrl}/${membreId}/historique-equipes`);
}
}


export interface OccasionnelResume {
  nom: string;
  matchs: number;
  premierMatch: string | null;
  dernierMatch: string | null;
  buts: number;
  passes: number;
  cartonsJaunes: number;
  cartonsRouges: number;
  variantes: string[];
}

export interface DemandeConversionOccasionnel {
  nom: string;
  /** Lier à un membre existant du groupe… */
  membreId?: number | null;
  /** …ou créer un nouveau membre (mêmes champs que la création d'un membre, sans le groupe). */
  nouveauMembre?: { nom: string; prenom?: string; sexe?: string; email?: string | null } | null;
  /** Date à laquelle il devient membre (aujourd'hui par défaut). */
  dateAdhesion?: string | null;
}

export interface ConversionOccasionnel {
  membreId: number;
  nomMembre: string;
  presencesTransferees: number;
  presencesEnConflit: number;
  occasionnelDepuis: string | null;
  occasionnelJusquau: string | null;
  devenuMembreLe: string;
}
