import { describe, expect, it } from 'vitest';
import { signinErrorMessage, signupErrorMessage } from './authErrors';

describe('Supabase Auth error guidance', () => {
  it('explains rate limiting after repeated signup attempts', () => {
    expect(signupErrorMessage({ status: 429 })).toContain('kiểm tra email xác nhận');
  });

  it('distinguishes an unconfirmed account from a wrong password', () => {
    expect(signinErrorMessage({ code: 'email_not_confirmed' })).toContain('chưa xác nhận email');
    expect(signinErrorMessage({ code: 'invalid_credentials' })).not.toContain('chưa xác nhận email');
  });

  it('identifies a missing SMTP setup for public signup', () => {
    expect(signupErrorMessage({ code: 'email_address_not_authorized' })).toContain('SMTP');
  });
});
