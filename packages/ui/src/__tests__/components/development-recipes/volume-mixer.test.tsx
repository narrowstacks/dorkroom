import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { VolumeMixer } from '../../../components/development-recipes/volume-mixer';
import { VolumeProvider } from '../../../contexts/volume-context';

const renderMixer = (props: Parameters<typeof VolumeMixer>[0]) =>
  render(
    <VolumeProvider>
      <VolumeMixer {...props} />
    </VolumeProvider>
  );

describe('VolumeMixer', () => {
  beforeEach(() => localStorage.clear());
  afterEach(cleanup);

  it('points its label at the input', () => {
    const { container } = renderMixer({ dilutionString: '1+1' });
    const label = container.querySelector('label');
    const input = container.querySelector('input');
    expect(label?.htmlFor).toBeTruthy();
    expect(label?.htmlFor).toBe(input?.id);
  });

  it('draws no presets unless asked', () => {
    renderMixer({ dilutionString: '1+1' });
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });

  it('draws the presets it is given', () => {
    renderMixer({
      dilutionString: '1+1',
      presets: { ml: [250, 750], floz: [8] },
    });
    expect(
      screen.getAllByRole('radio').map((r) => r.getAttribute('aria-label'))
    ).toEqual(['250 ml', '750 ml']);
  });

  it('keeps what is typed in fl oz instead of rewriting it per keystroke', () => {
    localStorage.setItem('dorkroom-volume-unit', 'floz');
    renderMixer({ dilutionString: '1+1' });
    const input = screen.getByLabelText('Total volume');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '12' } });
    expect(input).toHaveValue(12);
    fireEvent.change(input, { target: { value: '16.9' } });
    expect(input).toHaveValue(16.9);
    fireEvent.blur(input);
    expect(input).toHaveValue(16.9);
  });

  it('lets the ml field be cleared, and restores it on blur', () => {
    renderMixer({ dilutionString: '1+1' });
    const input = screen.getByLabelText('Total volume');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '' } });
    expect(input).toHaveValue(null);
    fireEvent.blur(input);
    expect(input).toHaveValue(500);
  });

  it('drops a typed draft when a preset is picked with the input still focused', () => {
    renderMixer({
      dilutionString: '1+1',
      presets: { ml: [500, 1000], floz: [16] },
    });
    const input = screen.getByLabelText('Total volume');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '750' } });
    expect(screen.getAllByText('375 ml')).toHaveLength(2);
    fireEvent.click(screen.getByRole('radio', { name: '500 ml' }));
    expect(input).toHaveValue(500);
    expect(screen.getAllByText('250 ml')).toHaveLength(2);
  });

  it('drops a typed draft when the unit changes', () => {
    renderMixer({ dilutionString: '1+1' });
    const input = screen.getByLabelText('Total volume');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '750' } });
    fireEvent.click(screen.getByRole('switch', { name: 'Volume unit' }));
    expect(input).toHaveValue(25.4);
  });

  it('draws one block per part for a small ratio, developer first', () => {
    renderMixer({ dilutionString: '1+2' });
    const bar = screen.getByTestId('mix-ratio-bar');
    expect(bar).toHaveAttribute('aria-hidden', 'true');
    const blocks = [...bar.children];
    expect(blocks).toHaveLength(3);
    expect(blocks[0].className).toContain('--color-brand');
    expect(blocks[1].className).not.toContain('--color-brand');
  });

  it('draws two proportional blocks for a thin ratio, keeping the developer visible', () => {
    renderMixer({ dilutionString: '1+31' });
    const blocks = [...screen.getByTestId('mix-ratio-bar').children];
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toHaveStyle({ flexGrow: '1' });
    expect(blocks[1]).toHaveStyle({ flexGrow: '31' });
    expect(blocks[0].className).toContain('min-w-1.5');
  });

  it('offers round fl oz presets, and marks the one picked', () => {
    localStorage.setItem('dorkroom-volume-unit', 'floz');
    renderMixer({
      dilutionString: '1+1',
      presets: { ml: [500], floz: [8, 16, 32] },
    });
    for (const radio of screen.getAllByRole('radio')) {
      expect(radio).not.toBeChecked();
    }
    fireEvent.click(screen.getByRole('radio', { name: '16 fl oz' }));
    expect(screen.getByRole('radio', { name: '16 fl oz' })).toBeChecked();
    expect(screen.getByLabelText('Total volume')).toHaveValue(16);
    expect(screen.getAllByText('8.0 fl oz')).toHaveLength(2);
  });

  it.each(['', '0'])('blanks the amounts while the total is %j', (typed) => {
    renderMixer({ dilutionString: '1+1' });
    const input = screen.getByLabelText('Total volume');
    fireEvent.change(input, { target: { value: typed } });
    expect(screen.queryByText('250 ml')).toBeNull();
    fireEvent.blur(input);
    expect(screen.getAllByText('250 ml')).toHaveLength(2);
  });

  it('calls a powder developer stock in the caption', () => {
    renderMixer({ dilutionString: '1+1', developerPart: 'stock' });
    expect(
      screen.getByText(/^1 part stock \+ 1 part water/)
    ).toBeInTheDocument();
  });

  it('adds ml under each fl oz amount', () => {
    localStorage.setItem('dorkroom-volume-unit', 'floz');
    renderMixer({ dilutionString: '1+100' });
    expect(screen.getByText('0.167 fl oz')).toBeInTheDocument();
    expect(screen.getByText('5 ml')).toBeInTheDocument();
    expect(screen.getByText('16.7 fl oz')).toBeInTheDocument();
    expect(screen.getByText('495 ml')).toBeInTheDocument();
  });

  it('gives water its own class, which the two-colour themes outline', () => {
    renderMixer({ dilutionString: '1+31' });
    const [developer, water] = screen.getByTestId('mix-ratio-bar').children;
    expect(water.className).toContain('bg-mix-water');
    expect(developer.className).not.toContain('bg-mix-water');
  });

  it('draws no bar for stock', () => {
    renderMixer({ dilutionString: 'Stock' });
    expect(screen.queryByTestId('mix-ratio-bar')).toBeNull();
  });

  it('sizes the touch controls only with presets', () => {
    const { unmount } = renderMixer({ dilutionString: '1+1' });
    expect(screen.getByLabelText('Total volume').className).not.toContain(
      'min-h-11'
    );
    unmount();
    renderMixer({ dilutionString: '1+1', presets: { ml: [500], floz: [16] } });
    expect(screen.getByLabelText('Total volume').className).toContain(
      'min-h-11'
    );
    expect(
      screen.getByRole('switch', { name: 'Volume unit' }).className
    ).toContain('min-h-11');
  });
});
