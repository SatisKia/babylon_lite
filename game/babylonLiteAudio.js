export class BabylonLiteAudio {
  constructor(src, loop, volume) {
    this._audio = new Audio(src);
    this._audio.loop = loop;
    this._audio.volume = volume;
    this._audio.preload = "auto";
    this._generation = 0;
  }

  get isPlaying() {
    return !this._audio.paused && !this._audio.ended;
  }

  play() {
    this._generation++;
    const result = this._audio.play();
    if (result) result.catch(() => {});
  }

  stop() {
    this._generation++;
    this._audio.pause();
    if (Number.isFinite(this._audio.duration)) this._audio.currentTime = 0;
  }

  // ユーザー操作の中で一度再生し、以降のplay()を許可する。直後のplay/stopは止めない。
  prime() {
    const token = this._generation;
    const result = this._audio.play();
    if (!result) return;
    result.then(() => {
      if (token !== this._generation) return;
      this._audio.pause();
      if (Number.isFinite(this._audio.duration)) this._audio.currentTime = 0;
    }).catch(() => {});
  }
}
