import type { Device } from "./device";
import type { ScreenrecordController } from "./device";

export class DeviceScreenrecordPlugin implements ScreenrecordController {
  private _running = false;
  private _filename: string | null = null;
  private _fps = 20;

  constructor(_device: Device) {
    void _device;
  }

  get running(): boolean {
    return this._running;
  }

  async call(filename: string, fps?: number): Promise<ScreenrecordController> {
    await this.start(filename, fps);
    return this;
  }

  async start(filename: string, fps = 20): Promise<void> {
    if (this._running) {
      throw new Error("screenrecord already started");
    }
    if (!filename) {
      throw new Error("screenrecord filename is required");
    }
    if (!Number.isFinite(fps) || fps <= 0) {
      fps = 20;
    }
    this._filename = filename;
    this._fps = fps;
    this._running = true;
  }

  async stop(): Promise<boolean> {
    if (!this._running) {
      return false;
    }
    this._running = false;
    this._filename = null;
    return true;
  }
}
