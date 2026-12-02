import { analyserTelephone, internationalAvec } from './telephone';

describe('analyserTelephone', () => {
  const cas: [string, string, string, boolean, boolean][] = [
    // saisie, pays, numéro international, pays supposé, à l'étranger
    ['699112233', 'CM', '237699112233', true, false],
    ['233112233', 'CM', '237233112233', true, false],   // fixe camerounais en 233 : pas le Ghana
    ['237699112233', 'CM', '237699112233', true, false],
    ['33612345678', 'FR', '33612345678', true, true],
    ['0033612345678', 'FR', '33612345678', false, true],
    ['+32470123456', 'BE', '32470123456', false, true],
    ['4915112345678', 'DE', '4915112345678', true, true],
    ['351912345678', 'PT', '351912345678', true, true],
    ['14165551234', 'US', '14165551234', true, true]
  ];

  cas.forEach(([saisie, pays, international, suppose, etranger]) => {
    it(`reconnaît ${saisie}`, () => {
      const r = analyserTelephone(saisie)!;
      expect(r.pays?.code).toBe(pays);
      expect(r.international).toBe(international);
      expect(r.suppose).toBe(suppose);
      expect(r.etranger).toBe(etranger);
      expect(r.aConfirmer).toBeFalse();
    });
  });

  it('demande de confirmer le pays d\'un numéro national à 10 chiffres', () => {
    const r = analyserTelephone('0612345678')!;
    expect(r.aConfirmer).toBeTrue();
    expect(r.international).toBeNull();
    expect(r.etranger).toBeTrue();
  });

  it('garde un numéro explicite dont l\'indicatif n\'est pas répertorié', () => {
    const r = analyserTelephone('+999123456789')!;
    expect(r.international).toBe('999123456789');
    expect(r.pays).toBeNull();
  });

  it('ne devine pas un numéro trop court et ignore le vide', () => {
    expect(analyserTelephone('12345')!.aConfirmer).toBeTrue();
    expect(analyserTelephone('')).toBeNull();
    expect(analyserTelephone(null)).toBeNull();
  });

  it('affiche le numéro par groupes', () => {
    expect(analyserTelephone('699112233')!.affichage).toBe('+237 699 112 233');
  });
});

describe('internationalAvec', () => {
  it('applique l\'indicatif choisi en retirant le 0 national', () => {
    expect(internationalAvec('33', '0612345678')).toBe('33612345678');
    expect(internationalAvec('32', '0470123456')).toBe('32470123456');
  });

  it('ne double pas un indicatif déjà présent', () => {
    expect(internationalAvec('33', '33612345678')).toBe('33612345678');
  });
});
