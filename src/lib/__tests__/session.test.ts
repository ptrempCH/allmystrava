import { describe, it, expect } from 'vitest';
import { encryptSession, decryptSession, SessionData } from '../session';

describe('Session Manager Encryption/Decryption', () => {
  const mockSecret = 'super-secret-key-that-is-very-long';
  const mockSession: SessionData = {
    accessToken: 'mock_access_token_123',
    refreshToken: 'mock_refresh_token_456',
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
    athlete: {
      id: 98765,
      username: 'runner1',
      firstname: 'Jane',
      lastname: 'Doe',
      profile: 'https://example.com/profile.jpg',
    },
  };

  it('should successfully encrypt and decrypt a valid session', () => {
    const encrypted = encryptSession(mockSession, mockSecret);
    expect(encrypted).toBeTypeOf('string');
    expect(encrypted.split(':')).toHaveLength(4);

    const decrypted = decryptSession(encrypted, mockSecret);
    expect(decrypted).not.toBeNull();
    expect(decrypted!.accessToken).toBe(mockSession.accessToken);
    expect(decrypted!.refreshToken).toBe(mockSession.refreshToken);
    expect(decrypted!.expiresAt).toBe(mockSession.expiresAt);
    expect(decrypted!.athlete).toEqual(mockSession.athlete);
  });

  it('should return null if decrypted with a wrong secret', () => {
    const encrypted = encryptSession(mockSession, mockSecret);
    const decrypted = decryptSession(encrypted, 'wrong-secret-key');
    expect(decrypted).toBeNull();
  });

  it('should return null if the encrypted token is malformed', () => {
    const decrypted = decryptSession('invalid:session:token', mockSecret);
    expect(decrypted).toBeNull();
  });

  it('should return null if the encrypted token has been tampered with', () => {
    const encrypted = encryptSession(mockSession, mockSecret);
    // Tamper with the encrypted portion (the last part)
    const parts = encrypted.split(':');
    parts[3] = parts[3].substring(0, parts[3].length - 2) + '00';
    const tampered = parts.join(':');

    const decrypted = decryptSession(tampered, mockSecret);
    expect(decrypted).toBeNull();
  });

  it('should throw an error if no secret is provided', () => {
    expect(() => encryptSession(mockSession, '')).toThrow('SESSION_SECRET is not configured');
    expect(() => decryptSession('any-string', '')).toThrow('SESSION_SECRET is not configured');
  });
});
