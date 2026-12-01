import { execFileSync } from 'node:child_process';

/**
 * Production Android Debug Bridge (ADB) driver using safe `execFileSync` invocations.
 */
export class AdbDriver {
  constructor(options = {}) {
    this.adbPath = options.adbPath || 'adb';
    this.defaultSerial = options.deviceSerial || null;
  }

  isAdbAvailable() {
    try {
      execFileSync(this.adbPath, ['version'], { stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  }

  listDevices() {
    if (!this.isAdbAvailable()) {
      return [];
    }

    const output = execFileSync(this.adbPath, ['devices', '-l'], { encoding: 'utf-8' });
    const lines = output.trim().split(/\r?\n/).slice(1);
    const devices = [];

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const parts = trimmed.split(/\s+/);
      if (parts.length < 2 || parts[1] !== 'device') continue;

      const serial = parts[0];
      const state = parts[1];
      const modelMatch = trimmed.match(/model:([^\s]+)/);
      const deviceMatch = trimmed.match(/device:([^\s]+)/);

      devices.push({
        serial,
        state,
        model: modelMatch ? modelMatch[1] : 'Unknown',
        device: deviceMatch ? deviceMatch[1] : 'Unknown',
        type: serial.startsWith('emulator-') ? 'emulator' : 'physical',
      });
    }

    return devices;
  }

  getTargetSerial(serial = null) {
    if (!this.isAdbAvailable()) {
      throw new Error('ADB executable not found in PATH. Install Android platform-tools.');
    }
    const preferred = serial || this.defaultSerial;
    const devices = this.listDevices();
    if (devices.length === 0) {
      throw new Error('No authorized Android device or emulator connected.');
    }
    if (preferred) {
      if (!devices.some((d) => d.serial === preferred)) {
        throw new Error(`Android device "${preferred}" is not connected or not ready.`);
      }
      return preferred;
    }
    return devices[0].serial;
  }

  tap(x, y, serial = null) {
    const target = this.getTargetSerial(serial);
    const rx = Math.round(Number(x));
    const ry = Math.round(Number(y));
    execFileSync(this.adbPath, ['-s', target, 'shell', 'input', 'tap', String(rx), String(ry)], {
      stdio: 'ignore',
    });
    return { success: true, action: 'tap', x: rx, y: ry, target };
  }

  typeText(text, serial = null) {
    const target = this.getTargetSerial(serial);
    const escaped = String(text).replace(/ /g, '%s');
    execFileSync(this.adbPath, ['-s', target, 'shell', 'input', 'text', escaped], {
      stdio: 'ignore',
    });
    return { success: true, action: 'type', text: String(text), target };
  }

  swipe(x1, y1, x2, y2, durationMs = 300, serial = null) {
    const target = this.getTargetSerial(serial);
    const args = [
      '-s',
      target,
      'shell',
      'input',
      'swipe',
      String(Math.round(x1)),
      String(Math.round(y1)),
      String(Math.round(x2)),
      String(Math.round(y2)),
      String(Math.round(durationMs)),
    ];
    execFileSync(this.adbPath, args, { stdio: 'ignore' });
    return { success: true, action: 'swipe', x1, y1, x2, y2, durationMs, target };
  }

  pressKey(keycode, serial = null) {
    const target = this.getTargetSerial(serial);
    execFileSync(this.adbPath, ['-s', target, 'shell', 'input', 'keyevent', String(keycode)], {
      stdio: 'ignore',
    });
    return { success: true, action: 'keyevent', keycode, target };
  }

  dumpUiHierarchy(serial = null) {
    const target = this.getTargetSerial(serial);
    execFileSync(this.adbPath, ['-s', target, 'shell', 'uiautomator', 'dump', '/data/local/tmp/uidump.xml'], {
      stdio: 'ignore',
    });
    return execFileSync(this.adbPath, ['-s', target, 'shell', 'cat', '/data/local/tmp/uidump.xml'], {
      encoding: 'utf-8',
    });
  }
}
