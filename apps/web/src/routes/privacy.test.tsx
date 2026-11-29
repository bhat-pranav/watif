import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { Privacy } from './Privacy';

describe('Privacy page', () => {
  it('states what is stored and what is not, with the non-affiliation note', () => {
    render(
      <MemoryRouter>
        <Privacy />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Privacy' })).toBeTruthy();
    expect(screen.getByText(/What is stored, on your device only/)).toBeTruthy();
    expect(screen.getByText(/What is not collected/)).toBeTruthy();
    expect(screen.getByText(/never contains scores/)).toBeTruthy();
    expect(screen.getByText(/Not affiliated with or endorsed by/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Settings' }).getAttribute('href')).toBe('/settings');
  });
});
