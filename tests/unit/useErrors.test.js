import { describe, expect, it, vi } from 'vitest';

vi.mock('@/stores/useAppStore', () => ({ default: vi.fn() }));
vi.mock('@/stores/useAuthStore', () => ({ default: vi.fn() }));
vi.mock('@/stores/useNotifyStore', () => ({ default: vi.fn() }));

import useErrors from '@/hooks/useErrors';

const { get } = useErrors();
const rejected = (status, data) => ({ response: { status, data } });

describe('useErrors get', () => {
  it('reports a timed out request as 499', () => {
    expect(get({ code: 'ECONNABORTED' })).toEqual({ status: 499, data: null });
  });

  it('reports an error without a response as 500', () => {
    expect(get(new Error('Network Error'))).toEqual({ status: 500, data: null });
  });

  it('returns the status and body of a rejected request', () => {
    expect(get(rejected(401, 'no session'))).toEqual({ status: 401, data: 'no session' });
    expect(get(rejected(403, ''))).toEqual({ status: 403, data: null });
  });

  it.each([
    ['required', 'validation.required'],
    ['uuid', 'validation.unknown'],
  ])('maps the %s validator of a 422 to the field and message key', (tag, message) => {
    const body = `Key: 'Song.Title' Error:Field validation for 'Title' failed on the '${tag}' tag`;

    expect(get(rejected(422, body))).toEqual({ status: 422, data: { field: 'title', message } });
  });

  it('splits a coded 422 message', () => {
    expect(get(rejected(422, '[E42] Song is locked'))).toEqual({
      status: 422,
      data: { code: 'E42', message: 'Song is locked' },
    });
  });

  it('returns an unrecognised 422 body as it is', () => {
    expect(get(rejected(422, 'locked'))).toEqual({ status: 422, data: 'locked' });
  });
});
