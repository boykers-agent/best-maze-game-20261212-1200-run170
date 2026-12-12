// Keyboard, mouse and touch steering, normalised into one intent stream the
// game loop reads: a held direction, a dash flag, and one-shot commands.

const KEY_DIRECTIONS = {
  ArrowUp: "up",
  KeyW: "up",
  ArrowDown: "down",
  KeyS: "down",
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
};

export class Input {
  constructor(board, callbacks) {
    this.board = board;
    this.callbacks = callbacks;
    this.held = [];
    this.dashHeld = false;
    this.touchStart = null;
    this.bindKeyboard();
    this.bindMouse();
    this.bindTouch();
    this.bindTouchpad();
  }

  bindKeyboard() {
    window.addEventListener("keydown", (event) => {
      const direction = KEY_DIRECTIONS[event.code];
      if (direction) {
        event.preventDefault();
        if (!this.held.includes(direction)) this.held.push(direction);
        this.callbacks.onSteer(direction);
        return;
      }
      if (event.code === "ShiftLeft" || event.code === "ShiftRight" || event.code === "Space") {
        event.preventDefault();
        this.dashHeld = true;
        this.callbacks.onAnyInput();
        return;
      }
      if (event.code === "KeyF") this.callbacks.onFlare();
      if (event.code === "KeyP" || event.code === "Escape") this.callbacks.onPause();
      if (event.code === "KeyR") this.callbacks.onRestart();
      if (event.code === "KeyM") this.callbacks.onMute();
      if (event.code === "Enter") this.callbacks.onConfirm();
    });
    window.addEventListener("keyup", (event) => {
      const direction = KEY_DIRECTIONS[event.code];
      if (direction) this.held = this.held.filter((d) => d !== direction);
      if (event.code === "ShiftLeft" || event.code === "ShiftRight" || event.code === "Space") {
        this.dashHeld = false;
      }
    });
    window.addEventListener("blur", () => {
      this.held = [];
      this.dashHeld = false;
    });
  }

  bindMouse() {
    this.board.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "touch") return;
      const rect = this.board.getBoundingClientRect();
      const fractionX = (event.clientX - rect.left) / rect.width;
      const fractionY = (event.clientY - rect.top) / rect.height;
      this.callbacks.onBoardClick(fractionX, fractionY);
    });
  }

  bindTouch() {
    this.board.addEventListener("touchstart", (event) => {
      const touch = event.changedTouches[0];
      this.touchStart = { x: touch.clientX, y: touch.clientY, time: performance.now() };
    }, { passive: true });
    this.board.addEventListener("touchmove", (event) => {
      if (!this.touchStart) return;
      const touch = event.changedTouches[0];
      const dx = touch.clientX - this.touchStart.x;
      const dy = touch.clientY - this.touchStart.y;
      if (Math.hypot(dx, dy) < 26) return;
      const direction = Math.abs(dx) > Math.abs(dy)
        ? (dx > 0 ? "right" : "left")
        : (dy > 0 ? "down" : "up");
      this.callbacks.onSteer(direction);
      this.held = [direction];
      this.touchStart = { x: touch.clientX, y: touch.clientY, time: performance.now() };
    }, { passive: true });
    this.board.addEventListener("touchend", () => {
      this.touchStart = null;
      this.held = [];
    }, { passive: true });
  }

  bindTouchpad() {
    document.querySelectorAll("#touchpad button").forEach((button) => {
      const dir = button.dataset.dir;
      const press = (event) => {
        event.preventDefault();
        if (dir === "dash") {
          this.dashHeld = true;
          this.callbacks.onAnyInput();
        } else {
          this.held = [dir];
          this.callbacks.onSteer(dir);
        }
      };
      const release = () => {
        if (dir === "dash") this.dashHeld = false;
        else this.held = this.held.filter((d) => d !== dir);
      };
      button.addEventListener("pointerdown", press);
      button.addEventListener("pointerup", release);
      button.addEventListener("pointerleave", release);
    });
  }

  currentDirection() {
    return this.held.length > 0 ? this.held[this.held.length - 1] : null;
  }
}
