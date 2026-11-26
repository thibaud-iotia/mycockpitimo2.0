import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Badge, Button, Pill, ProgressBar, ProgressRing, Switch } from './primitives';

describe('UI primitives', () => {
  it('Button applies variant/size classes and handles clicks', async () => {
    const onClick = vi.fn();
    render(
      <Button variant="secondary" size="sm" onClick={onClick}>
        Ok
      </Button>,
    );
    const b = screen.getByRole('button', { name: 'Ok' });
    expect(b).toHaveClass('btn', 'btn--secondary', 'btn--sm');
    expect(b).toHaveAttribute('type', 'button');
    await userEvent.click(b);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('ProgressBar clamps its value and exposes it to assistive tech', () => {
    render(<ProgressBar value={150} label="Budget" />);
    expect(screen.getByRole('progressbar', { name: 'Budget' })).toHaveAttribute('aria-valuenow', '100');
  });

  it('ProgressRing renders its label', () => {
    render(<ProgressRing value={78} label="78" sublabel="/100" />);
    expect(screen.getByRole('img', { name: '78/100' })).toBeInTheDocument();
  });

  it('Badge renders an optional dot', () => {
    const { container } = render(
      <Badge tone="warning" dot>
        Échéance
      </Badge>,
    );
    expect(container.querySelector('.badge__dot')).not.toBeNull();
  });

  it('Pill and Switch reflect their state', async () => {
    function Harness() {
      const [on, setOn] = useState(false);
      return (
        <>
          <Pill active={on}>Filtre</Pill>
          <Switch label="Rappels" checked={on} onChange={setOn} />
        </>
      );
    }
    render(<Harness />);
    const sw = screen.getByRole('switch', { name: 'Rappels' });
    expect(screen.getByRole('button', { name: 'Filtre' })).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(sw);
    expect(sw).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('button', { name: 'Filtre' })).toHaveAttribute('aria-pressed', 'true');
  });
});
