import { createSeed } from '@/data/seed';
import { editableName, MAX_FULL_NAME, parseProfileForm } from './profile';

describe('profile form', () => {
  it('cleans the name up', () => {
    expect(parseProfileForm({ fullName: '  Marie   Curie ' })).toEqual({ fullName: 'Marie Curie' });
    expect(parseProfileForm({ fullName: 'a'.repeat(MAX_FULL_NAME) })).toEqual({ fullName: 'a'.repeat(MAX_FULL_NAME) });
  });

  it('refuses an empty or too long name', () => {
    expect(parseProfileForm({ fullName: '   ' })).toBe('Indiquez votre nom.');
    expect(parseProfileForm({ fullName: 'a'.repeat(MAX_FULL_NAME + 1) })).toBe('Le nom ne doit pas dépasser 80 caractères.');
  });

  it('does not offer the e-mail address shown in place of a missing name', () => {
    const { profile } = createSeed();
    expect(editableName(profile)).toBe('Jean Dubois');
    expect(editableName({ ...profile, fullName: profile.email })).toBe('');
  });
});
