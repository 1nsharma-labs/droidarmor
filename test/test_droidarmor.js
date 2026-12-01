import assert from 'node:assert';
import { AdbDriver } from '../core/src/adb/driver.js';
import { UiParser } from '../core/src/ui/parser.js';
import { MobileAgent } from '../core/src/agent/planner.js';
import { MobileTestRunner } from '../core/src/runner/testRunner.js';
import { DroidMcpServer } from '../core/src/mcp/server.js';
import { EnterpriseLicenseVerifier } from '../ee/license/verifier.js';
import { DeviceGridCoordinator } from '../ee/fleet/grid.js';

const SAMPLE_SETTINGS_XML = `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0">
  <node index="0" text="" resource-id="" class="android.widget.FrameLayout" package="com.android.settings" bounds="[0,0][1080,2400]">
    <node index="0" text="Settings" resource-id="com.android.settings:id/title" class="android.widget.TextView" package="com.android.settings" bounds="[48,150][350,230]" clickable="false" enabled="true" />
    <node index="1" text="Display &amp; touch" resource-id="android:id/title" class="android.widget.TextView" package="com.android.settings" bounds="[192,1020][800,1080]" clickable="true" enabled="true" />
    <node index="2" text="Dark theme" resource-id="android:id/switch_widget" class="android.widget.Switch" package="com.android.settings" bounds="[900,1020][1032,1080]" checkable="true" checked="false" clickable="true" enabled="true" />
    <node index="3" text="Sign In" resource-id="com.android.settings:id/login_button" class="android.widget.Button" package="com.android.settings" bounds="[200,1200][880,1320]" clickable="true" enabled="true" />
  </node>
</hierarchy>`;

class HarnessDriver {
  constructor(serial = 'test-device-1') {
    this.serial = serial;
    this.actions = [];
  }
  listDevices() {
    return [{ serial: this.serial, state: 'device', model: 'TestDevice', type: 'physical' }];
  }
  tap(x, y) {
    this.actions.push({ type: 'tap', x, y });
    return { success: true, action: 'tap', x, y, target: this.serial };
  }
  typeText(text) {
    this.actions.push({ type: 'type', text });
    return { success: true, action: 'type', text, target: this.serial };
  }
  swipe(x1, y1, x2, y2, durationMs = 300) {
    this.actions.push({ type: 'swipe', x1, y1, x2, y2, durationMs });
    return { success: true, action: 'swipe', x1, y1, x2, y2, durationMs, target: this.serial };
  }
  pressKey(keycode) {
    this.actions.push({ type: 'keyevent', keycode });
    return { success: true, action: 'keyevent', keycode, target: this.serial };
  }
  dumpUiHierarchy() {
    return SAMPLE_SETTINGS_XML;
  }
}

console.log('Starting DroidArmor test suite...\n');

// 1. AdbDriver fail-closed verification when no physical device is connected
const realDriver = new AdbDriver();
const attached = realDriver.listDevices();
assert.ok(Array.isArray(attached));
if (attached.length === 0) {
  assert.throws(() => realDriver.tap(100, 200), /ADB executable|No authorized Android device/);
  assert.throws(() => realDriver.dumpUiHierarchy(), /ADB executable|No authorized Android device/);
}

// 2. UiParser XML parsing & bounds calculation
const nodes = UiParser.parseXml(SAMPLE_SETTINGS_XML);
assert.strictEqual(nodes.length, 5);
const signInEl = UiParser.findElement(nodes, 'Sign In');
assert.ok(signInEl);
assert.strictEqual(signInEl.center.x, 540);
assert.strictEqual(signInEl.center.y, 1260);
const summary = UiParser.generateScreenSummary(nodes);
assert.ok(summary.includes('Screen State'));

// 3. Autonomous MobileAgent loop
const harness = new HarnessDriver();
const agent = new MobileAgent(harness);
const agentResult = await agent.executeGoal('Turn on dark theme');
assert.strictEqual(agentResult.completed, true);
assert.ok(agentResult.stepsTaken >= 1);
assert.strictEqual(harness.actions[0].type, 'tap');

// 4. Self-Healing MobileTestRunner
const testRunner = new MobileTestRunner(harness);
const testSpec = {
  name: 'Self-Healing Test Spec',
  steps: [
    { action: 'assertVisible', target: 'Settings' },
    { action: 'tap', target: 'Display & touch' },
    { action: 'tap', target: 'MissingButton', fallbackCoordinates: [540, 1260] },
  ],
};
const testResult = await testRunner.runTest(testSpec);
assert.strictEqual(testResult.status, 'PASSED_WITH_HEALING');
assert.strictEqual(testResult.healedSteps, 1);

// 5. MCP JSON-RPC Server
const mcpServer = new DroidMcpServer();
mcpServer.driver = harness;
mcpServer.agent = agent;
const initRes = await mcpServer.handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize' });
assert.strictEqual(initRes.result.serverInfo.name, 'droidarmor-mcp');
const listRes = await mcpServer.handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
assert.strictEqual(listRes.result.tools.length, 6);
const callRes = await mcpServer.handleMessage({
  jsonrpc: '2.0',
  id: 3,
  method: 'tools/call',
  params: { name: 'droidarmor_inspect_ui', arguments: {} },
});
assert.ok(callRes.result.content[0].text.includes('Sign In'));

// 6. Enterprise License & Parallel Device Grid
const licenseKey = EnterpriseLicenseVerifier.generateSampleKey('tester@corp.internal');
const verif = EnterpriseLicenseVerifier.verifyKey(licenseKey);
assert.strictEqual(verif.valid, true);
const grid = new DeviceGridCoordinator(licenseKey, {
  driverFactory: (serial) => new HarnessDriver(serial),
});
const gridRes = await grid.runParallelSuite(testSpec, ['device-alpha', 'device-beta']);
assert.strictEqual(gridRes.totalDevices, 2);
assert.strictEqual(gridRes.passed, 2);

console.log('ALL DROIDARMOR TESTS PASSED!');
