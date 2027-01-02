import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { act, createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Drawer } from '../../components/drawer';
import { Modal } from '../../components/modal';

// Mock timers for testing animations
beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  // Wrap in act() to prevent "not wrapped in act()" warnings
  // from state updates triggered by pending timers (e.g. Drawer visibility timeout)
  act(() => {
    vi.runOnlyPendingTimers();
  });
  vi.useRealTimers();
  cleanup();
  // Reset body overflow
  document.body.style.overflow = '';
});

describe('Drawer', () => {
  const defaultProps = {
    isOpen: true,
    onClose: vi.fn(),
    children: <div>Drawer content</div>,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    document.body.style.overflow = '';
  });

  it('renders when isOpen is true', () => {
    render(<Drawer {...defaultProps} />);

    expect(screen.getByText('Drawer content')).toBeInTheDocument();
  });

  it('does not render when isOpen is false', () => {
    render(<Drawer {...defaultProps} isOpen={false} />);

    expect(screen.queryByText('Drawer content')).not.toBeInTheDocument();
  });

  it('calls onClose when backdrop is clicked', () => {
    const onClose = vi.fn();
    render(<Drawer {...defaultProps} onClose={onClose} />);

    // Find and click the backdrop
    const backdrop = document.querySelector('.absolute.inset-0');
    expect(backdrop).toBeInTheDocument();

    if (backdrop) {
      fireEvent.click(backdrop);
      expect(onClose).toHaveBeenCalledTimes(1);
    }
  });

  it('is already on screen when its field takes focus', () => {
    // A field focused below the screen makes iOS scroll the page to it, which
    // leaves the drawer above the visible area once it has slid up.
    const field = createRef<HTMLInputElement>();
    let classesAtFocus = '';
    const content = (
      <input
        ref={field}
        aria-label="Search"
        onFocus={(event) => {
          classesAtFocus =
            event.currentTarget.closest('[role="dialog"]')?.className ?? '';
        }}
      />
    );
    const { rerender } = render(
      <Drawer {...defaultProps} modal initialFocus={field}>
        {content}
      </Drawer>
    );

    expect(field.current).toHaveFocus();
    expect(classesAtFocus).toContain('translate-y-6');
    expect(classesAtFocus).not.toContain('translate-y-full');

    // It still slides all the way out on close.
    rerender(
      <Drawer {...defaultProps} isOpen={false} modal initialFocus={field}>
        {content}
      </Drawer>
    );
    expect(field.current?.closest('[role="dialog"]')).toHaveClass(
      'translate-y-full'
    );
  });

  describe('anchoring', () => {
    it('applies bottom anchor classes by default', () => {
      render(<Drawer {...defaultProps} />);

      const drawer = document.querySelector('.absolute.border');
      expect(drawer).toHaveClass('bottom-0', 'left-0', 'right-0');
    });

    it('applies top anchor classes', () => {
      render(<Drawer {...defaultProps} anchor="top" />);

      const drawer = document.querySelector('.absolute.border');
      expect(drawer).toHaveClass('top-0', 'left-0', 'right-0');
    });

    it('applies left anchor classes', () => {
      render(<Drawer {...defaultProps} anchor="left" />);

      const drawer = document.querySelector('.absolute.border');
      expect(drawer).toHaveClass('left-0', 'top-0', 'bottom-0');
    });

    it('applies right anchor classes', () => {
      render(<Drawer {...defaultProps} anchor="right" />);

      const drawer = document.querySelector('.absolute.border');
      expect(drawer).toHaveClass('right-0', 'top-0', 'bottom-0');
    });
  });

  describe('sizes', () => {
    it('applies small size class', () => {
      render(<Drawer {...defaultProps} size="sm" />);

      const drawer = document.querySelector('.absolute.border');
      expect(drawer).toHaveClass('max-h-[40dvh]');
    });

    it('applies medium size class by default', () => {
      render(<Drawer {...defaultProps} />);

      const drawer = document.querySelector('.absolute.border');
      expect(drawer).toHaveClass('max-h-[60dvh]');
    });

    it('applies large size class', () => {
      render(<Drawer {...defaultProps} size="lg" />);

      const drawer = document.querySelector('.absolute.border');
      expect(drawer).toHaveClass('max-h-[80dvh]');
    });

    it('merges custom class names onto the drawer container', () => {
      render(
        <Drawer
          {...defaultProps}
          className="max-h-[95dvh] custom-drawer-class"
        />
      );

      const drawer = document.querySelector('.absolute.border');
      expect(drawer).toHaveClass('custom-drawer-class');
      expect(drawer).toHaveClass('max-h-[95dvh]');
      expect(drawer).not.toHaveClass('max-h-[60dvh]');
    });

    it('applies width for side anchors', () => {
      render(<Drawer {...defaultProps} anchor="left" />);

      const drawer = document.querySelector('.absolute.border');
      expect(drawer).toHaveClass('w-80', 'h-full');
    });
  });

  describe('background options', () => {
    it('applies background blur when enabled', () => {
      render(<Drawer {...defaultProps} enableBackgroundBlur={true} />);

      const backdrop = document.querySelector('.absolute.inset-0');
      expect(backdrop).toHaveClass('backdrop-blur-sm');
    });

    it('does not apply background blur by default', () => {
      render(<Drawer {...defaultProps} />);

      const backdrop = document.querySelector('.absolute.inset-0');
      expect(backdrop).not.toHaveClass('backdrop-blur-sm');
    });

    it('paints the overlay with the theme overlay token by default', () => {
      render(<Drawer {...defaultProps} />);

      const backdrop = document.querySelector('.absolute.inset-0');
      expect(backdrop).toHaveClass(
        'bg-[color:var(--color-visualization-overlay)]'
      );
    });

    it('does not apply background overlay when disabled', () => {
      render(<Drawer {...defaultProps} enableBackgroundOverlay={false} />);

      const backdrop = document.querySelector('.absolute.inset-0');
      expect(backdrop).not.toHaveClass(
        'bg-[color:var(--color-visualization-overlay)]'
      );
    });
  });

  describe('animation and visibility', () => {
    it('applies transform classes based on open state', () => {
      const { rerender } = render(<Drawer {...defaultProps} isOpen={true} />);

      // Flush the requestAnimationFrame used for the open animation
      act(() => {
        vi.advanceTimersByTime(16);
      });

      let drawer = document.querySelector('.absolute.border');
      expect(drawer).toHaveClass('translate-y-0');

      rerender(<Drawer {...defaultProps} isOpen={false} />);
      drawer = document.querySelector('.absolute.border');
      expect(drawer).toHaveClass('translate-y-full');
    });

    it('manages visibility state with delay when closing', async () => {
      const { rerender } = render(<Drawer {...defaultProps} isOpen={true} />);

      expect(screen.getByText('Drawer content')).toBeInTheDocument();

      rerender(<Drawer {...defaultProps} isOpen={false} />);

      // Should still be visible immediately
      expect(screen.getByText('Drawer content')).toBeInTheDocument();

      // After 300ms delay, should be hidden
      act(() => {
        vi.advanceTimersByTime(300);
      });
      expect(screen.queryByText('Drawer content')).not.toBeInTheDocument();
    });

    it('slides the top-anchored drawer in on open and out on close', () => {
      const { rerender } = render(
        <Drawer {...defaultProps} anchor="top" isOpen={true} />
      );

      // Flush the requestAnimationFrame used for the open animation
      act(() => {
        vi.advanceTimersByTime(16);
      });

      const drawer = document.querySelector('.absolute.border');
      expect(drawer).toHaveClass('translate-y-0');
      expect(drawer).not.toHaveClass('-translate-y-full');

      rerender(<Drawer {...defaultProps} anchor="top" isOpen={false} />);
      expect(drawer).toHaveClass('-translate-y-full');
      expect(drawer).not.toHaveClass('translate-y-0');
    });
  });

  describe('modal', () => {
    it('is not a dialog and leaves the page alone by default', () => {
      render(<Drawer {...defaultProps} />);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(document.querySelector('[inert]')).toBeNull();
    });

    it('with modal: focus moves in, the page is inert, focus returns on close', () => {
      const opener = document.createElement('button');
      document.body.prepend(opener);
      opener.focus();
      const children = (
        <>
          <h2 id="drawer-title">Add recipe</h2>
          <button type="button">Save</button>
        </>
      );

      const { rerender } = render(
        <Drawer {...defaultProps} modal ariaLabelledBy="drawer-title">
          {children}
        </Drawer>
      );
      expect(
        screen.getByRole('dialog', { name: 'Add recipe' })
      ).toHaveAttribute('aria-modal', 'true');
      expect(screen.getByRole('button', { name: 'Save' })).toHaveFocus();
      expect(opener).toHaveAttribute('inert');

      // The panel stays mounted through its slide-out, so focus has to leave
      // it while its content is still in the document.
      rerender(
        <Drawer
          {...defaultProps}
          isOpen={false}
          modal
          ariaLabelledBy="drawer-title"
        >
          {children}
        </Drawer>
      );
      expect(
        screen.getByRole('button', { name: 'Save', hidden: true })
      ).toBeInTheDocument();
      // Sliding out, it no longer claims to be modal and is out of reach.
      const closing = document.querySelector('[role="dialog"]');
      expect(closing).not.toHaveAttribute('aria-modal');
      expect(closing).toHaveAttribute('inert');
      expect(opener).toHaveFocus();
      expect(opener).not.toHaveAttribute('inert');
      opener.remove();
    });
  });

  describe('body overflow management', () => {
    it('sets body overflow to hidden when drawer opens', () => {
      render(<Drawer {...defaultProps} isOpen={true} />);

      expect(document.body.style.overflow).toBe('hidden');
    });

    it('restores the overflow the page had before it opened', () => {
      // A value no code path writes on its own, so only a real restore of
      // the captured value passes (a literal 'unset' reset would not).
      document.body.style.overflow = 'scroll';
      const { rerender } = render(<Drawer {...defaultProps} isOpen={true} />);
      expect(document.body.style.overflow).toBe('hidden');

      rerender(<Drawer {...defaultProps} isOpen={false} />);
      expect(document.body.style.overflow).toBe('scroll');
    });

    it('keeps a Modal opened over it scroll-locked after the drawer closes', () => {
      document.body.style.overflow = 'scroll';
      const { rerender } = render(
        <>
          <Drawer {...defaultProps} isOpen={true} />
          <Modal isOpen={false} onClose={vi.fn()}>
            Over the drawer
          </Modal>
        </>
      );
      rerender(
        <>
          <Drawer {...defaultProps} isOpen={true} />
          <Modal isOpen={true} onClose={vi.fn()}>
            Over the drawer
          </Modal>
        </>
      );
      rerender(
        <>
          <Drawer {...defaultProps} isOpen={false} />
          <Modal isOpen={true} onClose={vi.fn()}>
            Over the drawer
          </Modal>
        </>
      );
      expect(document.body.style.overflow).toBe('hidden');

      rerender(
        <>
          <Drawer {...defaultProps} isOpen={false} />
          <Modal isOpen={false} onClose={vi.fn()}>
            Over the drawer
          </Modal>
        </>
      );
      expect(document.body.style.overflow).toBe('scroll');
    });
  });

  describe('backdrop opacity animation', () => {
    it('applies opacity classes based on open state', () => {
      const { rerender } = render(<Drawer {...defaultProps} isOpen={true} />);

      // Flush the requestAnimationFrame used for the open animation
      act(() => {
        vi.advanceTimersByTime(16);
      });

      let backdrop = document.querySelector('.absolute.inset-0');
      expect(backdrop).toHaveClass('opacity-100');

      rerender(<Drawer {...defaultProps} isOpen={false} />);
      backdrop = document.querySelector('.absolute.inset-0');
      expect(backdrop).toHaveClass('opacity-0');
    });
  });

  describe('escape key', () => {
    it('calls onClose when Escape is pressed while open', () => {
      const onClose = vi.fn();
      render(<Drawer {...defaultProps} onClose={onClose} />);

      fireEvent.keyDown(document, { key: 'Escape' });

      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('does not call onClose on Escape while closed', () => {
      const onClose = vi.fn();
      render(<Drawer {...defaultProps} isOpen={false} onClose={onClose} />);

      fireEvent.keyDown(document, { key: 'Escape' });

      expect(onClose).not.toHaveBeenCalled();
    });

    it('stops listening once the drawer is closed, even mid-animation', () => {
      const onClose = vi.fn();
      const { rerender } = render(
        <Drawer {...defaultProps} onClose={onClose} />
      );

      rerender(<Drawer {...defaultProps} isOpen={false} onClose={onClose} />);
      fireEvent.keyDown(document, { key: 'Escape' });

      expect(onClose).not.toHaveBeenCalled();
    });
  });
});
