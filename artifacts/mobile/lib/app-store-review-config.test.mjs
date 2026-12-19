import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const app = JSON.parse(
  readFileSync(new URL('../app.json', import.meta.url), 'utf8'),
).expo;

function pluginOptions(name) {
  const plugin = app.plugins.find(entry => Array.isArray(entry) && entry[0] === name);
  assert.ok(plugin, `Expected ${name} plugin configuration`);
  return plugin[1] ?? {};
}

test('iOS disables background audio and retains production push notifications', () => {
  const audio = pluginOptions('expo-audio');
  const notifications = pluginOptions('expo-notifications');

  assert.equal(audio.enableBackgroundPlayback, false);
  assert.equal(audio.enableBackgroundRecording, false);
  assert.equal(audio.microphonePermission, false);
  assert.equal(audio.recordAudioAndroid, false);
  assert.equal(notifications.enableRemoteNotifications, true);
  assert.equal(notifications.enableBackgroundRemoteNotifications, true);
  assert.equal(notifications.mode, 'production');
});

test('iOS release version advances without changing the Android release', () => {
  assert.equal(app.version, '5.5.12');
  assert.equal(app.ios.version, '6.0.12');
  assert.equal(app.ios.buildNumber, '13');
  assert.equal(app.android.versionCode, 12);
});
