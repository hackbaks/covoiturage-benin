import { describe, expect, it } from 'vitest';
import { canAccess, itemForPath, navFor, NAV, type AdminRole } from '../roles';

const ROLES: AdminRole[] = ['SUPER_ADMIN', 'SUPPORT', 'VERIFICATION', 'MODERATION', 'FINANCE'];
const labels = (role: AdminRole) => navFor(role).map((i) => i.label);

describe('menu par rôle', () => {
  it('le super-administrateur voit tout', () => {
    expect(navFor('SUPER_ADMIN')).toHaveLength(NAV.length);
  });

  it('tout administrateur voit le tableau de bord', () => {
    for (const r of ROLES) expect(labels(r)).toContain('Tableau de bord');
  });

  it("seul le super-administrateur voit paramètres, administrateurs et journal d'audit", () => {
    for (const r of ROLES.filter((x) => x !== 'SUPER_ADMIN')) {
      expect(labels(r)).not.toContain('Paramètres');
      expect(labels(r)).not.toContain('Administrateurs');
      expect(labels(r)).not.toContain("Journal d'audit");
    }
  });

  it('chaque rôle voit son périmètre', () => {
    expect(labels('VERIFICATION')).toContain('Dossiers conducteurs');
    expect(labels('VERIFICATION')).not.toContain('Signalements');
    expect(labels('MODERATION')).toEqual(expect.arrayContaining(['Signalements', 'Avis à modérer', 'Comportements']));
    expect(labels('FINANCE')).toEqual(expect.arrayContaining(['Trajets', 'Exports']));
    expect(labels('FINANCE')).not.toContain('Utilisateurs');
    expect(labels('SUPPORT')).toEqual(expect.arrayContaining(['Utilisateurs', 'Urgences', 'Exports']));
  });
});

describe('menu des nouvelles fonctions', () => {
  it('la finance voit Finance, pas la vérification', () => {
    expect(labels('FINANCE')).toEqual(expect.arrayContaining(['Finance', 'Incidents', 'Remplacements', 'Sécurité des transactions']));
    expect(labels('FINANCE')).not.toContain('Vérification d’identité');
    expect(labels('FINANCE')).not.toContain('Notifications');
  });
  it('la vérification voit identité et véhicules, rien de financier', () => {
    expect(labels('VERIFICATION')).toEqual(expect.arrayContaining(['Vérification d’identité', 'Véhicules à vérifier']));
    expect(labels('VERIFICATION')).not.toContain('Finance');
    expect(labels('VERIFICATION')).not.toContain('Incidents');
  });
  it('la modération voit les incidents mais ni la finance ni les notifications', () => {
    expect(labels('MODERATION')).toContain('Incidents');
    expect(labels('MODERATION')).not.toContain('Finance');
    expect(labels('MODERATION')).not.toContain('Notifications');
  });
  it('le support voit les notifications ; les sous-pages suivent le droit de leur section', () => {
    expect(labels('SUPPORT')).toContain('Notifications');
    expect(canAccess('SUPPORT', itemForPath('/finance/payments/abc')!)).toBe(false);
    expect(canAccess('FINANCE', itemForPath('/finance/payments/abc')!)).toBe(true);
    expect(canAccess('MODERATION', itemForPath('/identity/abc')!)).toBe(false);
  });
});

describe('itemForPath', () => {
  it('trouve la section qui gouverne un chemin, y compris une sous-page', () => {
    expect(itemForPath('/')?.href).toBe('/');
    expect(itemForPath('/drivers')?.href).toBe('/drivers');
    expect(itemForPath('/drivers/abc-123')?.href).toBe('/drivers');
    expect(itemForPath('/settings')?.href).toBe('/settings');
  });

  it('ne confond pas un préfixe de nom avec une section', () => {
    expect(itemForPath('/usersx')).toBeUndefined();
  });

  it("refuse l'accès à une sous-page d'une section interdite", () => {
    const item = itemForPath('/settings/anything')!;
    expect(canAccess('MODERATION', item)).toBe(false);
    expect(canAccess('SUPER_ADMIN', item)).toBe(true);
  });
});
