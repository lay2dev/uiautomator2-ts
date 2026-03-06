import type { Device } from "./device";
import type { ImagePlugin } from "./device";

export class DeviceImagePlugin implements ImagePlugin {
  private readonly _device: Device;

  constructor(device: Device) {
    this._device = device;
  }

  async send_click(x: number, y: number): Promise<boolean> {
    return this._device.click(x, y);
  }

  async getpixel(_x: number, _y: number): Promise<[number, number, number]> {
    return [0, 0, 0];
  }

  async match(_imdata: unknown): Promise<{ similarity: number; point: [number, number] }> {
    await this._device.screenshot("base64");
    return { similarity: 0.0, point: [-1, -1] };
  }

  async wait(
    _imdata: unknown,
    timeout = 30.0,
    threshold = 0.9
  ): Promise<{ similarity: number; point: [number, number] } | null> {
    const deadline = Date.now() + timeout * 1000;
    while (Date.now() <= deadline) {
      const result = await this.match(_imdata);
      if (result.similarity >= threshold) {
        return result;
      }
      await this._device.sleep(0.1);
    }
    return null;
  }

  async click(
    _imdata: unknown,
    timeout = 30.0,
    threshold = 0.9
  ): Promise<boolean> {
    const result = await this.wait(_imdata, timeout, threshold);
    if (!result) {
      return false;
    }
    return this.send_click(result.point[0], result.point[1]);
  }
}
