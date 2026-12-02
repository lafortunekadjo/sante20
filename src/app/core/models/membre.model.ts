import { Groupe } from "./groupe.model";
import { Equipe } from "./groupe.model copy";
import { RoleCustom } from "./role-custom.model";
import { User } from "./user";

export interface Membre {

  id: number;
  nom: string;
  prenom: string;
  dateNaissance: string;
  poste: string;
  /** Postes où le joueur dépanne (deux au plus), en plus de son poste principal. */
  postesSecondaires?: string[];
  email: string;
  cotisationPayee: boolean;
  estSuspendu: boolean;
  dateFinSuspension?: Date | null;
  roleCO: string;
  equipe?: Equipe | null;
  groupe: Groupe;
  buts: number;
  passes: number;
  cartons: number;
  totalContributions: number;
  soldeRestant: number;
  soldeSanctionsRestant: number;
  user: User;
  active: boolean;
  /** Archivage : date et motif du départ (renseignés tant que le membre est archivé). */
  dateDepart?: string | null;
  motifDepart?: string | null;
  sexe: string;
  cni: string;
  adresse:string;
  tel:string;
  assurance:boolean;

  roleCustom?: RoleCustom | null; //
}