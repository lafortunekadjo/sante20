import { TranslateService } from '@ngx-translate/core';
import { LigneLibellePipe, PosteLibellePipe, clePoste } from './poste-libelle.pipe';

describe('clePoste', () => {
  it('transforme le libellé enregistré en clé de traduction', () => {
    expect(clePoste('Défenseur Central')).toBe('defenseur_central');
    expect(clePoste('Avant-centre')).toBe('avant_centre');
    expect(clePoste('Gardien de but')).toBe('gardien_de_but');
    expect(clePoste(' Milieu  Relayeur ')).toBe('milieu_relayeur');
    expect(clePoste('Libéro')).toBe('libero');
  });
});

describe('PosteLibellePipe', () => {
  const traductions: Record<string, string> = { 'postes.milieu_relayeur': 'Box-to-box midfielder', 'postes.libero': 'Sweeper', 'postes_lignes.defense': 'Defence' };
  const translate = { instant: (cle: string) => traductions[cle] ?? cle } as unknown as TranslateService;
  const pipe = new PosteLibellePipe(translate);

  it('traduit un poste dans la langue active', () => {
    expect(pipe.transform('Milieu Relayeur')).toBe('Box-to-box midfielder');
  });

  it('traduit une liste de postes', () => {
    expect(pipe.transform(['Libéro', 'Milieu Relayeur'])).toBe('Sweeper, Box-to-box midfielder');
  });

  it('laisse tel quel un poste sans traduction (ancienne valeur libre)', () => {
    expect(pipe.transform('Attaquant')).toBe('Attaquant');
  });

  it('gère l\'absence de valeur', () => {
    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform(undefined)).toBe('');
    expect(pipe.transform([])).toBe('');
  });

  it('traduit une ligne de jeu, ou garde le libellé du serveur', () => {
    const ligne = new LigneLibellePipe(translate);
    expect(ligne.transform('Défense', 'DEFENSE')).toBe('Defence');
    expect(ligne.transform('Milieu', 'MILIEU')).toBe('Milieu');
    expect(ligne.transform('Milieu', null)).toBe('Milieu');
  });
});
