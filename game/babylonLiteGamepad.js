import { readGamepad } from "@babylonjs/lite";

function normalizeValue(value, min, max) {
  value = (value - min) / (max - min);
  if (value > 1.0) value = 1.0;
  if (value < 0.0) value = 0.0;
  return value;
}

function normalizeAxisValue(value, min, max) {
  const minus = value < 0.0;
  return (minus ? -1.0 : 1.0) * normalizeValue(Math.abs(value), min, max);
}

export class BabylonLiteGamepad {
  static INPUT_TYPE_BUTTON = 0;
  static INPUT_TYPE_STICK  = 1;

  static BUTTON_UP   = 0;
  static BUTTON_DOWN = 1;

  static STICK_L = 0;
  static STICK_R = 1;

  constructor(_scene) {
    this._pad = null;
    this._min = 0.0;
    this._max = 1.0;
    this._callbacks = [];
    this._buttons = [];
    this._axes = [0.0, 0.0, 0.0, 0.0];
  }

  setTolerance(min, max) {
    this._min = min;
    this._max = max;
  }

  fetch(index = 0) {
    const pad = readGamepad(index);
    this._pad = pad && pad.mapping === "standard" ? pad : null;
    if (this._pad) this._emitEdges(this._pad);
    return this._pad;
  }

  addEventListener(callback) {
    this._callbacks.push(callback);
    return this;
  }

  removeEventListener(callback) {
    const index = this._callbacks.indexOf(callback);
    if (index >= 0) this._callbacks.splice(index, 1);
    return this;
  }

  isConnected() {
    return !!this._pad;
  }

  id() {
    return this._pad?.id ?? "";
  }

  type() {
    return this._pad ? 0 : -1;
  }

  getBabylonLiteGamepad() {
    return this._pad;
  }

  axisNum() {
    return this.isConnected() ? 4 : 0;
  }

  axisValue(axisIndex) {
    if (!this.isConnected() || axisIndex < 0 || axisIndex > 3) return 0.0;
    return normalizeAxisValue(this._pad.axes[axisIndex] ?? 0.0, this._min, this._max);
  }

  leftTrigger() {
    return this.isConnected() ? normalizeValue(this._pad.buttons[6]?.value ?? 0.0, this._min, this._max) : 0.0;
  }

  rightTrigger() {
    return this.isConnected() ? normalizeValue(this._pad.buttons[7]?.value ?? 0.0, this._min, this._max) : 0.0;
  }

  buttonNum() {
    return this.isConnected() ? Math.max(16, this._pad.buttons.length) : 0;
  }

  buttonValue(buttonIndex) {
    if (!this.isConnected()) return 0.0;
    const button = this._pad.buttons[buttonIndex];
    if (!button) return 0.0;
    return button.value > 0.0 ? normalizeValue(button.value, this._min, this._max) : 0.0;
  }

  isButtonPressed(buttonIndex) {
    return this.buttonValue(buttonIndex) > 0.0;
  }

  _notify(inputType, index, value1, value2) {
    for (const callback of this._callbacks) callback(inputType, index, value1, value2);
  }

  _emitEdges(pad) {
    const count = Math.max(16, pad.buttons.length);
    for (let i = 0; i < count; i++) {
      const pressed = !!pad.buttons[i]?.pressed;
      if (pressed !== !!this._buttons[i]) {
        this._buttons[i] = pressed;
        this._notify(BabylonLiteGamepad.INPUT_TYPE_BUTTON, i, pressed ? BabylonLiteGamepad.BUTTON_DOWN : BabylonLiteGamepad.BUTTON_UP);
      }
    }
    const axes = [0, 1, 2, 3].map((i) => pad.axes[i] ?? 0.0);
    const leftChanged = axes[0] !== this._axes[0] || axes[1] !== this._axes[1];
    const rightChanged = axes[2] !== this._axes[2] || axes[3] !== this._axes[3];
    this._axes = axes;
    if (leftChanged) {
      this._notify(BabylonLiteGamepad.INPUT_TYPE_STICK, BabylonLiteGamepad.STICK_L, normalizeAxisValue(axes[0], this._min, this._max), normalizeAxisValue(axes[1], this._min, this._max));
    }
    if (rightChanged) {
      this._notify(BabylonLiteGamepad.INPUT_TYPE_STICK, BabylonLiteGamepad.STICK_R, normalizeAxisValue(axes[2], this._min, this._max), normalizeAxisValue(axes[3], this._min, this._max));
    }
  }
}
