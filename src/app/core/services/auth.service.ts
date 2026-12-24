import { t } from '../i18n/traduire';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, Injector, inject } from '@angular/core';
import { WebPushService } from './web-push.service';
import { Observable, tap, switchMap, throwError, catchError, map, forkJoin, of, BehaviorSubject, first, shareReplay } from 'rxjs';
import { environment } from '../../environment';
import { JwtHelperService } from '@auth0/angular-jwt';
import { User } from '../models/user';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { Geolocation } from '@capacitor/geolocation';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { Membre } from '../models/membre.model';
import { Route, Router } from '@angular/router';

// Définition de l'interface pour le groupe (s'assurer qu'elle est bien importée/définie)
export interface GroupeInfo {
  id: number;
  nom: string;
  // Autres propriétés du groupe si nécessaires
}
export interface SignupRequest {
  username: string;
  email: string;
  motDePasse: string;
  roles: string;
  membre: {
    nom: string;
    prenom: string;
    dateNaissance?: string;
    sexe?: string;
    tel?: string;
    adresse?: string;
  };
}

export interface SignupResponse {
  userId: number;
  membreId: number;
  username: string;
  email: string;
  message: string;
  success: boolean;
}


// ════════════════════════════════════════════════════════════
// PATCH auth.service.ts — méthodes à ajouter
// Ajouter à la fin de la classe AuthService
// ════════════════════════════════════════════════════════════

// ── Interface à ajouter en haut du fichier ───────────────────
export interface MonGroupeDTO {
  groupeId: number;
  nom: string;
  abreviation?: string;
  discipline?: string;
  profilePhotoUrl?: string;
  membreId: number;
  roleInGroupe: string;          // roleCO texte libre (Président, etc.)
  actif: boolean;
  // FIX : niveau d'accès réel pour ce groupe
  estResponsableGroupe: boolean; // accès total au groupe (sauf si roleCustom)
  roleCustom: RoleCustomDTO | null;
  isAdminGlobal: boolean;        // ROLE_ADMIN reste global plateforme
}

// ✅ APRÈS — alignée sur dto/RoleCustomDTO.java réel :
export interface RoleCustomDTO {
  id: number;
  groupeId: number;
  nom: string;
  description?: string;
  couleur: string;
  icone: string;
  actif: boolean;
  systeme: boolean;
  niveau: number;
  dateCreation?: string;
  dateModification?: string;
  menus: MenuDTO[];          // liste complète de menus, pas juste des IDs
  nombreMembres?: number;
}

export interface MenuDTO {
  id: number;
  code: string;
  libelle: string;
  icone: string;
  route?: string;
  categorie: string;
  ordre: number;
  actif: boolean;
}

export interface SwitchGroupeResponse {
  groupeId: number;
  groupeNom: string;
  membreId: number | null;
  roleInGroupe: string;
  success: boolean;
  message: string;
  // FIX : champs manquants ajoutés
  estResponsableGroupe: boolean;
  roleCustom: RoleCustomDTO | null;
  isAdminGlobal: boolean;
}
export interface AvailabilityResponse {
  available: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  
  // 🔑 Constantes pour les clés du localStorage
  private readonly TOKEN_KEY = 'token'; 
  private readonly GROUPE_ID_KEY = 'currentGroupeId'; 
  private readonly USER_INFO_KEY = 'userInfo'; 
  private readonly PROFIL_URL_KEY = 'profilUrl';
  
  private jwtHelper = new JwtHelperService();
  private token: string | null = null;
  private roles: string[] = [];
  private userId: number | null = null;
  // Suppression de private groupeId: number | null = null; car nous utilisons le Subject

  private apiUrl = `${environment.apiUrl}/auth/login`; 
  private apiAAuth = `${environment.apiUrl}/auth`; 
  private apiCheck = `${environment.apiUrl}/presences/check-in`; 
  private userInfoUrl = `${environment.apiUrl}/auth/me`;
  private userUpdateUrl = `${environment.apiUrl}/user`;
  private memberUpdateUrl = `${environment.apiUrl}/membres`;
  private apiGroupesConnect= `${environment.apiUrl}/groupes/connect`;
  
  username: any;
  email: any;
  private passwordResetRequired: boolean = false;
  private currentRole: string | null = null;

  private forceMenuRefreshSubject = new BehaviorSubject<number>(0);
public forceMenuRefresh$ = this.forceMenuRefreshSubject.asObservable();
private groupeActifAccessSubject = new BehaviorSubject<MonGroupeDTO | null>(null);
public groupeActifAccess$ = this.groupeActifAccessSubject.asObservable();

  // BehaviorSubject pour la gestion d'état réactif
  private currentGroupeIdSubject = new BehaviorSubject<number | null>(null);
  public currentGroupeId$ = this.currentGroupeIdSubject.asObservable();

  // Indique si le service est prêt (auth et données initiales chargées)
  private isUserReadySubject = new BehaviorSubject<boolean>(false);
  public isUserReady$ = this.isUserReadySubject.asObservable();
  

  private injector = inject(Injector);

  constructor(private http: HttpClient, private sanitizer: DomSanitizer, private router: Router) {
    this.initializeAuthState();
  }

   canCreateAds(): boolean {
    const roles = this.getRoles();
    const rolesResponsable = ['PARTENAIRE', 'ROLE_PARTENAIRE'];
    return roles.some(role => rolesResponsable.includes(role));
  }



  // ===== SESSION GLISSANTE =====

  /** Délai minimal entre deux renouvellements du jeton (en heures) : pas d'appel à chaque réveil de l'application. */
  private static readonly RENOUVELLEMENT_APRES_HEURES = 6;
  private sessionSurveillee = false;

  /**
   * Renouvelle le jeton quand on se sert de l'application (retour au premier plan, réouverture) : la durée de la
   * session se compte alors depuis la dernière utilisation, et non depuis la connexion.
   */
  private surveillerSession(): void {
    if (this.sessionSurveillee) return;
    this.sessionSurveillee = true;
    const verifier = () => this.renouvelerSessionSiNecessaire();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') verifier(); });
    window.addEventListener('online', verifier);
    if (Capacitor.isNativePlatform()) {
      CapacitorApp.addListener('appStateChange', etat => { if (etat.isActive) verifier(); });
    }
    verifier();
  }

  /** Demande un nouveau jeton si l'actuel est encore valide et date de plus de quelques heures. */
  renouvelerSessionSiNecessaire(): void {
    const token = this.token ?? localStorage.getItem(this.TOKEN_KEY);
    if (!token || this.jwtHelper.isTokenExpired(token)) return;
    const emisLe = this.jwtHelper.decodeToken(token)?.iat;
    if (!emisLe) return;
    const ageHeures = (Date.now() / 1000 - emisLe) / 3600;
    if (ageHeures < AuthService.RENOUVELLEMENT_APRES_HEURES) return;
    this.http.post<{ token: string }>(`${this.apiAAuth}/refresh`, {}).subscribe({
      next: r => {
        if (r?.token) {
          this.token = r.token;
          localStorage.setItem(this.TOKEN_KEY, r.token);
        }
      },
      error: () => { /* hors ligne ou jeton refusé : l'intercepteur décide d'une éventuelle déconnexion */ }
    });
  }

  /**
   * Initialise l'état du service à partir du localStorage au chargement.
   * Assure la persistance du token et des données utilisateur.
   */
  private initializeAuthState(): void {
    this.surveillerSession();
    const storedToken = localStorage.getItem(this.TOKEN_KEY);
    
    // 1. Vérification du token et de son expiration
    if (storedToken && !this.jwtHelper.isTokenExpired(storedToken)) {
      this.token = storedToken; // Mise à jour de la propriété privée
      
      // Charger les données utilisateur depuis localStorage IMMÉDIATEMENT
      this.loadUserDataFromStorage();
      
      // 3. Initialisation du BehaviorSubject du groupe depuis le localStorage
      const storedGroupeId = localStorage.getItem(this.GROUPE_ID_KEY);
      const id = storedGroupeId ? parseInt(storedGroupeId, 10) : null;
      if (id !== null && !isNaN(id)) {
        this.currentGroupeIdSubject.next(id);
      }
      
      // Émettre isUserReady IMMÉDIATEMENT avec les données en cache
      this.isUserReadySubject.next(true); // Autorise la navigation pendant le rechargement
      
      // 2. Chargement des données utilisateur et groupe en arrière-plan (pour mise à jour)
      const fetchGroup$ = this.fetchUserGroup().pipe(catchError(() => of(null)));
      const fetchUser$ = this.fetchUserInfoFromToken();

      forkJoin([fetchGroup$, fetchUser$]).pipe(
        first(),
        catchError(err => {
          console.warn("Erreur lors du rechargement des infos utilisateur. Utilisation du cache.", err);
          return of(null);
        })
      ).subscribe();
    } else {
      // Si non connecté, nettoyer le stockage et stabiliser l'état
      this.logout(false); // Déconnexion sans navigation
      this.isUserReadySubject.next(true); // L'application est prête, mais l'utilisateur n'est pas logué.
    }
  }

// auth.service.ts

/**
 * Met à jour manuellement l'ID du groupe dans l'application et le stockage local
 */
// updateGroupeId(newId: number): void {
//   this.currentGroupeIdSubject.next(newId);
//   localStorage.setItem(this.GROUPE_ID_KEY, newId.toString());
  
//   // ✅ Émettre le signal de refresh
//   this.forceMenuRefreshSubject.next(this.forceMenuRefreshSubject.value + 1);
// }

  /**
   * Charge les données utilisateur depuis localStorage
   */
  private loadUserDataFromStorage(): void {
    // Charger les infos utilisateur depuis localStorage
    const userInfoString = localStorage.getItem(this.USER_INFO_KEY);
    
    if (userInfoString) {
      try {
        const userInfo = JSON.parse(userInfoString);
        
        // Restaurer les propriétés depuis le cache
        this.userId = userInfo.userId || null;
        this.roles = userInfo.roles || [];
        this.username = userInfo.username || null;
        this.currentRole = userInfo.currentRole || null;
        this.email = userInfo.email || null;
        
      } catch (e) {
        console.error("Erreur lors du parsing de userInfo depuis localStorage:", e);
      }
    }
  }

  // À ajouter dans ton auth.service.ts
setCurrentUser(user: any): void {
  const currentInfo = this.getUser();
  const updatedInfo = {
    ...currentInfo,
    ...user
  };
  localStorage.setItem(this.USER_INFO_KEY, JSON.stringify(updatedInfo));
}

  /**
   * Logique pour récupérer les informations utilisateur après l'authentification.
   */
 private fetchUserInfoFromToken(): Observable<any> {
  const token = this.getToken();
  if (!token) {
      return throwError(() => new Error('Token manquant.'));
  }

  const authHeaders = new HttpHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
  });

  return this.http.get<any>(this.userInfoUrl, {
      headers: authHeaders,
      withCredentials: true
  }).pipe(
      tap(userInfo => {
          this.userId = userInfo.id || null;
          this.passwordResetRequired = userInfo.passwordResetRequired || false;
          this.roles = userInfo.roles || [];
          this.username = userInfo.username || null;
          this.email = userInfo.email || null
          
          if (!this.currentRole || !this.roles.includes(this.currentRole)) {
            this.currentRole = this.roles.length > 0 ? this.roles[0] : null;
          }
          
          localStorage.setItem(this.PROFIL_URL_KEY, userInfo.profilePhotoUrl); 

          // 🌟 SOLUTION : On sauvegarde l'intégralité de userInfo reçu du serveur,
          // et on y injecte simplement le currentRole pour l'état de l'application.
          const completeUserSession = {
              ...userInfo,
              userId: this.userId, // Pour garder la compatibilité avec ton code existant
              currentRole: this.currentRole
          };

          localStorage.setItem(this.USER_INFO_KEY, JSON.stringify(completeUserSession));
      })
  );
}

  /**
   * Gère le processus de connexion
   */
  login(username: string, password: string): Observable<any> {
    const loginPayload = { username, password };
    const headers = new HttpHeaders({ 'Content-Type': 'application/json' });
    return this.ouvrirSession(this.http.post<any>(this.apiUrl, loginPayload, {
      headers,
      withCredentials: true
    }));
  }

  /** Connexion / création de compte avec Google : le serveur vérifie le jeton Firebase et renvoie notre JWT. */
  loginGoogle(idToken: string, parrainCode?: string | null): Observable<any> {
    const corps: any = { idToken };
    if (parrainCode) corps.parrainCode = parrainCode;
    return this.ouvrirSession(this.http.post<any>(`${this.apiAAuth}/google`, corps, { withCredentials: true }));
  }

  /**
   * Rejoindre un groupe avec Google : le serveur connecte (ou crée) le compte, dépose la demande d'adhésion et renvoie notre JWT.
   * Le téléphone est facultatif.
   */
  rejoindreGroupeGoogle(idToken: string, codeInvitation: string, telephone?: string | null, parrainCode?: string | null): Observable<any> {
    const corps: any = { idToken, codeInvitation };
    if (telephone) corps.telephone = telephone;
    if (parrainCode) corps.parrainCode = parrainCode;
    return this.ouvrirSession(this.http.post<any>(`${this.apiAAuth}/google/rejoindre`, corps, { withCredentials: true }));
  }

  /** Stocke le jeton reçu puis charge le groupe et l'utilisateur (commun à toutes les méthodes de connexion). */
  private ouvrirSession(reponse$: Observable<any>): Observable<any> {
    this.isUserReadySubject.next(false); // Blocage de l'UI pendant la connexion

    return reponse$.pipe(
      tap(response => {
        if (response?.token) {
          this.token = response.token;
          localStorage.setItem(this.TOKEN_KEY, response.token);
        } else {
          throw new Error('Connexion échouée : pas de token reçu.');
        }
      }),

      switchMap(() => {
        // Le token est maintenant dans this.getToken() grâce au tap précédent.
        // Lancer les deux requêtes en parallèle (groupe et user info)
        
        // Nous garantissons que même si fetchUserGroup échoue, l'Observable continue
        const fetchGroup$ = this.fetchUserGroup().pipe(catchError(() => of(null)));
        const fetchUser$ = this.fetchUserInfoFromToken();
        
        return forkJoin([fetchGroup$, fetchUser$]);
      }),

      tap(() => {
        // Une fois que les deux appels sont terminés (même si fetchGroup a retourné null)
        this.isUserReadySubject.next(true); 
      }),
      
      catchError(err => {
        // En cas d'erreur totale (login API ou fetchUserInfoFromToken)
        this.logout(false); // Nettoyage complet
        this.isUserReadySubject.next(true); // L'UI peut s'afficher (avec l'état déconnecté)
        return throwError(() => err);
      })
    );
  }

  /**
   * Récupère le token depuis la mémoire ou le localStorage, et le met en cache dans la mémoire du service.
   */
  getToken(): string | null {
    if (!this.token) {
      this.token = localStorage.getItem(this.TOKEN_KEY);
    }
    return this.token;
  }

  /**
   * Récupère les informations du groupe de l'utilisateur connecté.
   * Gère le cas où l'utilisateur n'a pas de groupe.
   */
  private fetchUserGroup(): Observable<GroupeInfo | null> {
    // L'API est supposée retourner l'objet GroupeInfo si l'utilisateur a un groupe,
    // ou null / un objet vide si l'utilisateur n'en a pas.
    return this.http.get<GroupeInfo | null>(this.apiGroupesConnect).pipe(
      tap(groupInfo => {
        // Vérifie si groupInfo est défini, non nul, ET a une propriété 'id' valide.
        if (groupInfo && typeof groupInfo === 'object' && groupInfo.id) {
          const newGroupeId = groupInfo.id;
          
          this.currentGroupeIdSubject.next(newGroupeId);
          
          // Mise à jour de la propriété privée this.groupeId pour les accès synchrones (OPTIONNEL MAIS UTILE)
          // this.groupeId = newGroupeId; // <-- Suppression car nous utilisons le Subject comme source unique de vérité.
          
          // Utilisez toString() pour stocker dans localStorage
          localStorage.setItem(this.GROUPE_ID_KEY, newGroupeId.toString());
          

        } else {
          // Cas où l'utilisateur n'a pas de groupe (groupInfo est null/vide/sans id)
          this.currentGroupeIdSubject.next(null);
          localStorage.removeItem(this.GROUPE_ID_KEY);
          
          console.warn("[AuthService] L'utilisateur connecté n'est associé à aucun groupe.");
        }
      }),
      catchError(err => {
        // En cas d'erreur de l'API (ex: 404, 500, ou erreur de connexion)
        console.error("[AuthService] Erreur lors de la récupération du groupe connecté:", err);
        
        // Assurez-vous que l'état est réinitialisé
        this.currentGroupeIdSubject.next(null);
        localStorage.removeItem(this.GROUPE_ID_KEY);
        
        // Retourne un Observable de 'null' pour que la chaîne d'Observable principale continue ou se termine proprement
        return of(null);
      })
    );
  }

  getCurrentGroupeId$(): Observable<number | null> {
    return this.currentGroupeIdSubject.asObservable();
  }

  getCurrentGroupeId(): number | null {
    return this.currentGroupeIdSubject.value;
  }

  isPasswordResetRequired(): boolean {
    return this.passwordResetRequired;
  }

  /** Le mot de passe vient d'être changé : l'écran ne doit plus croire qu'un changement est exigé. */
  marquerMotDePasseChange(): void {
    this.passwordResetRequired = false;
    try {
      const info = this.getUser();
      if (info) this.setCurrentUser({ passwordResetRequired: false });
    } catch { /* la prochaine lecture du profil rétablira la valeur du serveur */ }
  }

  /** Où ouvrir l'application après une connexion (ou après le changement obligatoire du mot de passe). */
  urlAccueilApresConnexion(): string {
    const roles = this.getRoles();
    if (roles.includes('ADMIN')) return '/admin';
    if (roles.includes('PARTENAIRE')) return '/partenaire/dashboard';
    if (this.estSansGroupe()) return '/bienvenue';
    if (roles.includes('CANDIDAT') && !roles.includes('MEMBRE')) return '/explorer';
    if (this.isResponsable()) return '/responsable';
    if (roles.includes('MEMBRE')) return '/membre2';
    return '/home';
  }

  getProfilePhoto2(): Observable<SafeUrl> {
    const pathPart = localStorage.getItem(this.PROFIL_URL_KEY);
    
    let finalUrl: string;

    if (pathPart) {
      finalUrl = pathPart;
    } else {
      finalUrl = 'assets/default-avatar.png'; 
      console.warn('Chemin de photo de profil non trouvé dans localStorage.');
    }

    const safeUrl = this.sanitizer.bypassSecurityTrustUrl(finalUrl);
    return of(safeUrl);
  }


  getProfilePhoto(userId: number): Observable<SafeUrl> {
    return this.http.get(`${this.userUpdateUrl}/${userId}/profile-photo`, { responseType: 'blob' }).pipe(
      map(blob => {
        const objectURL = URL.createObjectURL(blob);
        return this.sanitizer.bypassSecurityTrustUrl(objectURL);
      })
    );
  }

  uploadProfilePhoto(userId: number, file: File): Observable<any> {
    const formData: FormData = new FormData();
    formData.append('profilePhoto', file, file.name);

    return this.http.post(`${this.userUpdateUrl}/${userId}/profile-photo`, formData).pipe(
      tap(() => {}),
      catchError(error => {
        console.error('Erreur lors du téléchargement de la photo de profil:', error);
        return throwError(() => error); // Utilisation de throwError correcte
      })
    );
  }

  getRoles(): string[] {
    // Si on a déjà les rôles en mémoire et qu'ils sont valides
    if (this.roles && this.roles.length > 0 && typeof this.roles[0] === 'string' && !this.roles[0].startsWith('ROLE_')) {
      return this.roles;
    }

    // Sinon, charger depuis localStorage
    const userInfoString = localStorage.getItem(this.USER_INFO_KEY);

    if (userInfoString) {
      try {
        const userInfo = JSON.parse(userInfoString);
        
        if (userInfo && userInfo.roles && Array.isArray(userInfo.roles) && userInfo.roles.length > 0) {
          // Nettoyer les rôles et les mettre en cache
          this.roles = userInfo.roles.map((role: any) => 
            role.name ? role.name.replace('ROLE_', '') : role.replace('ROLE_', '')
          );
          
          return this.roles;
        }
      } catch (e) {
        console.error("Erreur lors du parsing de userInfo :", e);
        return [];
      }
    }

    return [];
  }

  getUserId(): number | null {
    if (this.userId) {
      return this.userId;
    }
    
    // Charger depuis localStorage si pas en mémoire
    const userInfo = localStorage.getItem(this.USER_INFO_KEY);
    if (userInfo) {
      try {
        const parsedInfo = JSON.parse(userInfo);
        this.userId = parsedInfo.userId || null;
        return this.userId;
      } catch (e) {
        console.error("Erreur parsing userId depuis localStorage:", e);
      }
    }
    
    return null;
  }
  
  getUsername(): string | null {
    if (this.username) {
      return this.username;
    }
    
    // Charger depuis localStorage si pas en mémoire
    const userInfo = localStorage.getItem(this.USER_INFO_KEY);
    if (userInfo) {
      try {
        const parsedInfo = JSON.parse(userInfo);
        this.username = parsedInfo.username || null;
        return this.username;
      } catch (e) {
        console.error("Erreur parsing username depuis localStorage:", e);
      }
    }
    
    return null;
  }

  isTokenExpired(): boolean {
    const token = this.getToken();
    return token ? this.jwtHelper.isTokenExpired(token) : true;
  }

  isAuthenticated(): boolean {
    return this.isLoggedIn() && !this.isTokenExpired();
  }

  /**
   * Déconnecte l'utilisateur en nettoyant la mémoire et le localStorage.
   * @param navigate Indique si l'application doit naviguer vers '/explorer' après la déconnexion.
   */
  logout(navigate: boolean = true): void {
    // cet appareil ne reçoit plus les notifications de ce compte (le jeton sert une dernière fois, avant d'être effacé)
    const jeton = this.token ?? localStorage.getItem(this.TOKEN_KEY);
    if (jeton) {
      try { void this.injector.get(WebPushService).quitterAppareil(jeton); } catch { /* service indisponible */ }
    }

    this.token = null;
    this.roles = [];
    this.userId = null;
    this.username = null;
    this.currentRole = null;
    this.passwordResetRequired = false;
    this.currentGroupeIdSubject.next(null);

    // Nettoyer toutes les clés pertinentes du localStorage
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.GROUPE_ID_KEY);
    localStorage.removeItem(this.USER_INFO_KEY);
    localStorage.removeItem(this.PROFIL_URL_KEY);
    localStorage.removeItem('redirectAfterLogin');
    localStorage.removeItem('userProfile');
    
    this.isUserReadySubject.next(true); 
    localStorage.removeItem('groupeActifAccess'); 
       this.groupeActifAccessSubject.next(null);

    if (navigate) {
      this.router.navigate(['/home']);
    }
  }

  /**
   * Détermine si l'utilisateur a un token valide (état "connecté" de base)
   */
  isLoggedIn(): boolean {
    const token = this.getToken();
    return !!token; 
  }

  isAdmin(): boolean {
    return this.getRoles().includes('ADMIN');
  }

updateUserProfile(userData: Record<string, any>): Observable<any> {
  const token = this.getToken();
  if (!token) {
    return throwError(() => new Error('Aucun token disponible pour la mise à jour du profil.'));
  }
  const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
 
  return this.http.put<any>(this.userUpdateUrl, userData, { headers }).pipe(
    tap(updatedUser => {
      // FIX : mettre à jour seulement les champs reçus,
      // sans écraser tout le cache localStorage
      this.userId   = updatedUser.id       || this.userId;
      this.username = updatedUser.username || this.username;
 
      // Lire le cache existant COMPLET
      const existing = this.getUser() || {};
 
      // Merger les nouvelles valeurs par-dessus l'existant
      const updated = {
        ...existing,                          // ← garder tout ce qui était là
        ...updatedUser,                       // ← écraser avec les nouvelles valeurs
        userId:      this.userId,             // normaliser la clé userId
        currentRole: this.currentRole,        // garder le rôle actif
        roles:       existing.roles || this.roles, // ne pas perdre les rôles
      };
 
      localStorage.setItem(this.USER_INFO_KEY, JSON.stringify(updated));
    })
  );
}

  /** Enregistre le numéro de la personne connectée (carte facultative « Ajoute ton numéro ») et le garde dans son profil local. */
  enregistrerTelephone(telephone: string): Observable<{ tel: string }> {
    return this.http.put<{ tel: string }>(`${environment.apiUrl}/user/me/telephone`, { telephone }).pipe(
      tap(r => this.setCurrentUser({ tel: r.tel }))
    );
  }

  updateUserProfileAndMember(userData: User, memberData: Membre): Observable<{ userUpdated: boolean; memberUpdated: boolean }> {
    const token = this.getToken();
    if (!token) {
      return throwError(() => new Error('Aucun token disponible pour la mise à jour.'));
    }

    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`
    });
    
    const userUpdate$ = this.http.put<User>(this.userUpdateUrl, userData, { headers }).pipe(
      map(() => true), 
      catchError(err => {
        console.error('Erreur lors de la mise à jour de l\'utilisateur:', err);
        return of(false); 
      })
    );
    
    const memberUpdate$ = this.http.put<any>(this.memberUpdateUrl, memberData, { headers }).pipe(
      map(() => true), 
      catchError(err => {
        console.error('Erreur lors de la mise à jour du membre:', err);
        return of(false); 
      })
    );

    return forkJoin({
      userUpdated: userUpdate$,
      memberUpdated: memberUpdate$
    });
  }
  
  getCurrentRole(): string | null {
    if (!this.currentRole) {
      const userInfo = localStorage.getItem(this.USER_INFO_KEY);
      if (userInfo) {
        const parsedInfo = JSON.parse(userInfo);
        this.currentRole = parsedInfo.currentRole || this.getRoles()[0] || null;
      } else {
        this.currentRole = this.getRoles()[0] || null;
      }
    }
    return this.currentRole;
  }

  setCurrentRole(role: string): void {
    if (this.getRoles().includes(role)) {
      this.currentRole = role;
      const userInfo = localStorage.getItem(this.USER_INFO_KEY);
      if (userInfo) {
        const userData = JSON.parse(userInfo);
        userData.currentRole = role;
        localStorage.setItem(this.USER_INFO_KEY, JSON.stringify(userData));
      }
    }
  }

  getUser(): any {
    const userInfo = localStorage.getItem(this.USER_INFO_KEY);
    if (userInfo) {
      return JSON.parse(userInfo);
    }
    return {
      userId: this.userId,
      roles: this.roles,
      username: this.username,
      currentRole: this.currentRole,
      email:this.email
    };
  }

  updatePassword(userId: number, oldPassword: string, newPassword: string): Observable<any> {
    const passwordUpdateUrl = `${this.userUpdateUrl}/${userId}/password`;
    return this.http.patch<{ message?: string; token?: string }>(passwordUpdateUrl, { oldPassword, newPassword }).pipe(
      tap(r => {
        // le serveur révoque les anciens jetons à chaque changement de mot de passe et en rend un neuf à celui qui le change
        if (r?.token) {
          this.token = r.token;
          localStorage.setItem(this.TOKEN_KEY, r.token);
        }
      })
    );
  }

  async checkIn(id:number, check: boolean): Promise<{ success: boolean; message: string }> {
    try {
      const coordinates = await Geolocation.getCurrentPosition();
      const data = {
        latitude: coordinates.coords.latitude,
        longitude: coordinates.coords.longitude,
        equipe: id,
        ajoue:check,
        // aide le responsable à juger un pointage hors du rayon du stade
        precision: coordinates.coords.accuracy ?? null,
      };

      const token = this.getToken();
      const headers = new HttpHeaders({
        Authorization: `Bearer ${token}`
      });
      
      const response = await this.http.post<{ message: string }>(this.apiCheck, data, { headers }).toPromise();

      return { success: true, message: t('ui.ts_presence_enregistree_avec_succes_768f') };
    } catch (error: any) {
      console.error('Erreur API détaillée:', error);
      let errorMessage = 'Erreur : Une erreur inattendue est survenue.';
      if (error.status) {
        errorMessage = error.error?.message || `Erreur ${error.status}: ${error.statusText}`;
      } else if (error.message) {
        errorMessage = error.message;
      }
      return { success: false, message: errorMessage };
    }
  }

  createUser(user: any): Observable<User> {
    return this.http.post<User>(`${environment.apiUrl}/user/create`, user).pipe(
      catchError(err => {
        console.error('Erreur lors de la création de l’utilisateur:', err);
        return throwError(() => err);
      })
    );
  }

  /**
   * Vérifie si l'utilisateur connecté a un rôle de responsable
   */
isResponsable(): boolean {
  const access = this.groupeActifAccessSubject.value
    ?? this.getGroupeActifAccessFromStorage();
 
  if (!access) return false;
 
  // Admin global de la plateforme = toujours responsable partout
  if (access.isAdminGlobal) return true;
 
  // Responsable du groupe actif = accès total à ce groupe
  if (access.estResponsableGroupe) return true;

  // Membre à qui le responsable a donné un rôle personnalisé (sans cocher « responsable ») : il a l'interface de gestion,
  // limitée aux menus de son rôle (responsableGuard filtre les routes, getUserMenus ne renvoie que ces menus).
  return !!access.roleCustom && access.roleCustom.actif !== false;
}

// ── NOUVEAU : accès au rôle custom du groupe actif ─────────────
getRoleCustomActif(): RoleCustomDTO | null {
  const access = this.groupeActifAccessSubject.value
    ?? this.getGroupeActifAccessFromStorage();
  return access?.roleCustom ?? null;
}
 
// ── NOUVEAU : un membre a-t-il un rôle custom restreignant ses menus ? ──
hasRoleCustomRestriction(): boolean {
  return this.getRoleCustomActif() !== null;
}
 
private getGroupeActifAccessFromStorage(): MonGroupeDTO | null {
  const raw = localStorage.getItem('groupeActifAccess');
  return raw ? JSON.parse(raw) : null;
}
     
  isPartenaire(): boolean {
    const roles = this.getRoles();
    const rolesResponsable = ['PARTENAIRE'];
    return roles.some(role => rolesResponsable.includes(role));
  }

    isCandidat(): boolean {
    const roles = this.getRoles();
    const rolesResponsable = ['CANDIDAT'];
    return roles.some(role => rolesResponsable.includes(role));
  }

  
  /**
   * Vérifie si l'utilisateur a un rôle spécifique
   */
  hasRole(role: string): boolean {
    return this.getRoles().includes(role);
  }

  /**
   * Vérifie si l'utilisateur a au moins un des rôles spécifiés
   */
  hasAnyRole(roles: string[]): boolean {
    const userRoles = this.getRoles();
    return roles.some(role => userRoles.includes(role));
  }


  /**
   * Récupère l'ID du groupe depuis le BehaviorSubject (source de vérité)
   */
  getGroupe(): number | null {
    // Supprime l'accès à this.groupeId et le parsing du localStorage pour se concentrer sur le Subject
    return this.currentGroupeIdSubject.value; 
  }

  addUser(signupData: SignupRequest): Observable<SignupResponse> {
    return this.http.post<SignupResponse>(`${this.apiAAuth}/signup`, signupData);
  }

  /**
   * Vérifier si un nom d'utilisateur est disponible
   */
  checkUsernameAvailability(username: string): Observable<AvailabilityResponse> {
    return this.http.get<AvailabilityResponse>(
      `${this.apiUrl}/check-username`,
      { params: { username } }
    );
  }

  /**
   * Vérifier si un email est disponible
   */
  checkEmailAvailability(email: string): Observable<AvailabilityResponse> {
    return this.http.get<AvailabilityResponse>(
      `${this.apiUrl}/check-email`,
      { params: { email } }
    );
  }

  /**
   * Vérifier si un numéro de téléphone est disponible
   */
  checkTelAvailability(tel: string): Observable<AvailabilityResponse> {
    return this.http.get<AvailabilityResponse>(
      `${this.apiUrl}/check-tel`,
      { params: { tel } }
    );
  }

  checkUsernameAvailability2(username: string, userId?: number): Observable<AvailabilityResponse> {
  const params: any = { username };
  if (userId) params.userId = userId.toString();
  
  return this.http.get<AvailabilityResponse>(`${this.apiAAuth}/check-username2`, { params });
}

checkEmailAvailability2(email: string, userId?: number): Observable<AvailabilityResponse> {
  const params: any = { email };
  if (userId) params.userId = userId.toString();
  
  return this.http.get<AvailabilityResponse>(`${this.apiAAuth}/check-email2`, { params });
}

checkTelAvailability2(tel: string, userId?: number): Observable<AvailabilityResponse> {
  const params: any = { tel };
  if (userId) params.userId = userId.toString();
  
  return this.http.get<AvailabilityResponse>(`${this.apiAAuth}/check-tel2`, { params });
}


  /**
 * ✅ Rafraîchit les informations utilisateur depuis le serveur.
 * Utile après création d'un groupe quand le backend change le rôle.
 * 
 * @returns Observable qui émet quand les infos sont rafraîchies
 */
refreshUserInfo(): Observable<any> {
  const token = this.getToken();
  if (!token) {
    return throwError(() => new Error('Token manquant.'));
  }

  const authHeaders = new HttpHeaders({
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  });

  return this.http.get<any>(this.userInfoUrl, {
    headers: authHeaders,
    withCredentials: true
  }).pipe(
    tap(userInfo => {
      
      // Mettre à jour toutes les propriétés
      this.userId = userInfo.id || null;
      this.passwordResetRequired = userInfo.passwordResetRequired || false;
      this.roles = userInfo.roles || [];
      this.username = userInfo.username || null;
      this.email = userInfo.email || null;
      
      // Mettre à jour le rôle courant
      // Si on était CANDIDAT et qu'on est maintenant RESPONSABLE, changer
      if (this.roles.includes('RESPONSABLE') || this.roles.includes('ROLE_RESPONSABLE')) {
        this.currentRole = 'RESPONSABLE';
      } else if (!this.currentRole || !this.roles.includes(this.currentRole)) {
        this.currentRole = this.roles.length > 0 ? this.roles[0] : null;
      }
      
      // Sauvegarder dans localStorage
      localStorage.setItem(this.PROFIL_URL_KEY, userInfo.profilePhotoUrl || '');
      
      localStorage.setItem(this.USER_INFO_KEY, JSON.stringify({
        userId: this.userId,
        roles: this.roles,
        username: this.username,
        currentRole: this.currentRole,
        email: this.email,
        
      }));
      
    }),
    // Aussi rafraîchir le groupe
    switchMap(() => this.fetchUserGroup().pipe(
      catchError(() => of(null))
    )),
    // Émettre le signal de refresh pour les menus
    tap(() => {
      this.forceMenuRefreshSubject.next(this.forceMenuRefreshSubject.value + 1);
    })
  );
}

// ============================================================
// AUSSI MODIFIER updateGroupeId POUR ÊTRE SÛR
// ============================================================

/**
 * Met à jour l'ID du groupe et déclenche un refresh des menus
 */
updateGroupeId(newId: number): void {
  
  // 1. Mettre à jour le BehaviorSubject
  this.currentGroupeIdSubject.next(newId);
  
  // 2. Sauvegarder dans localStorage
  localStorage.setItem(this.GROUPE_ID_KEY, newId.toString());
  
  // 3. Mettre à jour userInfo si existant
  const userInfoJson = localStorage.getItem(this.USER_INFO_KEY);
  if (userInfoJson) {
    try {
      const userInfo = JSON.parse(userInfoJson);
      userInfo.groupeId = newId;
      localStorage.setItem(this.USER_INFO_KEY, JSON.stringify(userInfo));
    } catch (e) {
      console.error('Erreur lors de la mise à jour de userInfo:', e);
    }
  }
  
  // 4. Émettre le signal de refresh
  this.forceMenuRefreshSubject.next(this.forceMenuRefreshSubject.value + 1);
}




// ── Clé localStorage à ajouter dans les constantes ──────────
// private readonly MEMBRE_ID_KEY = 'currentMembreId';
// private readonly MES_GROUPES_KEY = 'mesGroupes';

// ════════════════════════════════════════════════════════════
// MÉTHODES À AJOUTER dans la classe AuthService
// ════════════════════════════════════════════════════════════

/**
 * Récupère tous les groupes de l'utilisateur connecté.
 * Appelé une fois au login et mis en cache dans localStorage.
 */
getMesGroupes(): Observable<MonGroupeDTO[]> {
  // Cette requête partait 4 fois par page (menu, gardes, composants) : les appels groupés dans les 4 secondes partagent la même
  // réponse. La clé suit le groupe actif et le jeton : un autre compte ou un autre groupe relance la requête.
  const cle = (localStorage.getItem(this.GROUPE_ID_KEY) ?? '') + '|' + (this.getToken() ?? '').slice(-12);
  if (this.mesGroupesEnCours && this.mesGroupesEnCours.cle === cle && Date.now() - this.mesGroupesEnCours.le < 4000) {
    return this.mesGroupesEnCours.obs;
  }
  const obs = this.chargerMesGroupes().pipe(shareReplay(1));
  this.mesGroupesEnCours = { cle, le: Date.now(), obs };
  return obs;
}

private mesGroupesEnCours: { cle: string; le: number; obs: Observable<MonGroupeDTO[]> } | null = null;

private chargerMesGroupes(): Observable<MonGroupeDTO[]> {
  return this.http.get<MonGroupeDTO[]>(
    `${environment.apiUrl}/groupes/mes-groupes`
  ).pipe(
    tap(groupes => {
      localStorage.setItem('mesGroupes', JSON.stringify(groupes));
 
      // FIX : peupler groupeActifAccessSubject avec le groupe actif
      const groupeActifId = this.getGroupe();
      const groupeActif = groupes.find(g => g.groupeId === groupeActifId) ?? groupes[0] ?? null;
 
      this.groupeActifAccessSubject.next(groupeActif);
      if (groupeActif) {
        localStorage.setItem('groupeActifAccess', JSON.stringify(groupeActif));
 
        // Si aucun groupe actif n'était défini, fixer le premier comme actif
        if (!groupeActifId && groupeActif.groupeId) {
          this.currentGroupeIdSubject.next(groupeActif.groupeId);
          localStorage.setItem(this.GROUPE_ID_KEY, groupeActif.groupeId.toString());
        }
      }
    }),
    catchError(() => of([]))
  );
}

/**
 * Retourne les groupes en cache (sans appel API).
 */
getMesGroupesCache(): MonGroupeDTO[] {
  const cached = localStorage.getItem('mesGroupes');
  return cached ? JSON.parse(cached) : [];
}

/**
 * Vrai pour un utilisateur ordinaire (ni admin ni partenaire) qui n'appartient encore à aucun groupe : il est accueilli sur /bienvenue
 * (rejoindre ou créer un 2-0). À appeler une fois les groupes chargés (getMesGroupes).
 */
estSansGroupe(): boolean {
  const roles = this.getRoles();
  if (roles.includes('ADMIN') || roles.includes('PARTENAIRE')) return false;
  return this.getMesGroupesCache().length === 0;
}

/**
 * Switche vers un autre groupe.
 * Met à jour currentGroupeIdSubject + membreId actif.
 * Déclenche forceMenuRefresh pour que les menus se rechargent.
 */
switchGroupe(groupeId: number): Observable<SwitchGroupeResponse> {
  return this.http.post<SwitchGroupeResponse>(
    `${environment.apiUrl}/groupes/switch/${groupeId}`, {}
  ).pipe(
    tap(response => {
      if (response.success) {
        this.currentGroupeIdSubject.next(response.groupeId);
        localStorage.setItem('currentGroupeId', response.groupeId.toString());
 
        if (response.membreId) {
          localStorage.setItem('currentMembreId', response.membreId.toString());
        }
 
        // FIX : mettre à jour groupeActifAccessSubject avec les infos du switch
        const groupeAccess: MonGroupeDTO = {
          groupeId: response.groupeId,
          nom: response.groupeNom,
          membreId: response.membreId ?? 0,
          roleInGroupe: response.roleInGroupe,
          actif: true,
          estResponsableGroupe: response.estResponsableGroupe,
          roleCustom: response.roleCustom,
          isAdminGlobal: response.isAdminGlobal,
        };
        this.groupeActifAccessSubject.next(groupeAccess);
        localStorage.setItem('groupeActifAccess', JSON.stringify(groupeAccess));
 
        const userInfo = localStorage.getItem('userInfo');
        if (userInfo) {
          const parsed = JSON.parse(userInfo);
          parsed.currentRole = response.roleInGroupe;
          parsed.groupeId = response.groupeId;
          localStorage.setItem('userInfo', JSON.stringify(parsed));
        }
 
        this.forceMenuRefreshSubject.next(this.forceMenuRefreshSubject.value + 1);
      }
    }),
    catchError(err => {
      console.error('[AuthService] switchGroupe error:', err);
      return throwError(() => err);
    })
  );
}

/**
 * Retourne le membreId actif (groupe courant).
 * Utilisé partout où on avait user.getMembre().getId() côté back.
 */
getMembreId(): number | null {
  const stored = localStorage.getItem('currentMembreId');
  return stored ? parseInt(stored, 10) : null;
}

/**
 * Override de logout — nettoyer aussi les nouvelles clés.
 * Ajouter ces lignes dans le logout() existant :
 *
 * localStorage.removeItem('currentMembreId');
 * localStorage.removeItem('mesGroupes');
 */
}