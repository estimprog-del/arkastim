export type PointerKind = 'mouse' | 'touch' | 'pen';

export interface PointerPoint {
  x: number;
  y: number;
}

export class InputController {
  private canvas: HTMLCanvasElement;
  private mapPointer: (clientX: number, clientY: number) => PointerPoint;
  private leftHeld = false;
  private rightHeld = false;
  private enabled = true;
  private detach: Array<() => void> = [];

  pointerX = 0;
  pointerY = 0;
  pointerDown = false;
  pointerKind: PointerKind = 'mouse';
  pointerSeen = false;

  onPointerDown: ((point: PointerPoint, kind: PointerKind) => void) | null = null;
  onPause: (() => void) | null = null;
  onMute: (() => void) | null = null;
  onLaunchKey: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement, mapPointer: (clientX: number, clientY: number) => PointerPoint) {
    this.canvas = canvas;
    this.mapPointer = mapPointer;
    this.bind();
  }

  get left(): boolean {
    return this.leftHeld;
  }

  get right(): boolean {
    return this.rightHeld;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.leftHeld = false;
      this.rightHeld = false;
    }
  }

  private bind(): void {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.closest('input, textarea, select, button, a, dialog')) {
        return;
      }
      if (event.code === 'KeyM') {
        this.onMute?.();
        return;
      }
      if (event.code === 'KeyP' || event.code === 'Escape') {
        if (!event.repeat) this.onPause?.();
        return;
      }
      if (!this.enabled) return;
      if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
        this.leftHeld = true;
        event.preventDefault();
      } else if (event.code === 'ArrowRight' || event.code === 'KeyD') {
        this.rightHeld = true;
        event.preventDefault();
      } else if (event.code === 'Space' || event.code === 'Enter') {
        event.preventDefault();
        if (!event.repeat) this.onLaunchKey?.();
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'ArrowLeft' || event.code === 'KeyA') this.leftHeld = false;
      if (event.code === 'ArrowRight' || event.code === 'KeyD') this.rightHeld = false;
    };

    const onBlur = () => {
      this.leftHeld = false;
      this.rightHeld = false;
      this.pointerDown = false;
    };

    const onPointerMove = (event: PointerEvent) => {
      const point = this.mapPointer(event.clientX, event.clientY);
      this.pointerX = point.x;
      this.pointerY = point.y;
      this.pointerKind = event.pointerType === 'touch' ? 'touch' : event.pointerType === 'pen' ? 'pen' : 'mouse';
      this.pointerSeen = true;
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      const point = this.mapPointer(event.clientX, event.clientY);
      this.pointerX = point.x;
      this.pointerY = point.y;
      this.pointerKind = event.pointerType === 'touch' ? 'touch' : event.pointerType === 'pen' ? 'pen' : 'mouse';
      this.pointerDown = true;
      this.pointerSeen = true;
      try {
        this.canvas.setPointerCapture(event.pointerId);
      } catch {
        /* algunos navegadores no lo permiten */
      }
      event.preventDefault();
      if (this.enabled) this.onPointerDown?.(point, this.pointerKind);
    };

    const onPointerUp = (event: PointerEvent) => {
      this.pointerDown = false;
      try {
        if (this.canvas.hasPointerCapture(event.pointerId)) {
          this.canvas.releasePointerCapture(event.pointerId);
        }
      } catch {
        /* noop */
      }
    };

    const onContextMenu = (event: Event) => event.preventDefault();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    this.canvas.addEventListener('pointermove', onPointerMove);
    this.canvas.addEventListener('pointerdown', onPointerDown);
    this.canvas.addEventListener('pointerup', onPointerUp);
    this.canvas.addEventListener('pointercancel', onPointerUp);
    this.canvas.addEventListener('contextmenu', onContextMenu);

    this.detach.push(() => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      this.canvas.removeEventListener('pointermove', onPointerMove);
      this.canvas.removeEventListener('pointerdown', onPointerDown);
      this.canvas.removeEventListener('pointerup', onPointerUp);
      this.canvas.removeEventListener('pointercancel', onPointerUp);
      this.canvas.removeEventListener('contextmenu', onContextMenu);
    });
  }

  destroy(): void {
    for (const fn of this.detach) fn();
    this.detach = [];
  }
}
