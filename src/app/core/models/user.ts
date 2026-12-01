import { Membre } from "./membre.model";
import { ZoneGeographique, Ethnie } from "./zonegeographique.model";

export interface User {
  id: number;
  username: string;
  email: string;
  roles: string;
  active: boolean;
  membre: number;
  motDePasse: string;
  groupe:number;
  profilePhotoUrl: string;
  /** Téléphone du compte (profil, sinon fiche membre) : sert aux relances depuis la gestion des utilisateurs. */
  tel?: string | null;
  /** Date d'inscription (ISO). */
  createdAt?: string | null;

  // --- NOUVEAUX CHAMPS STRUCTURÉS ---
  villeHabitation?: ZoneGeographique;
  quartierHabitation?: string;
  zoneOrigine?: ZoneGeographique; // Le niveau le plus précis (Département / Ville d'origine)
  ethnie?: Ethnie;
}