// 0.10.5: Nebel des Krieges (NDK). Grenze und weicher Übergang, Bildkacheln jenseits der Grenze.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FAR, FADE_FROM, farFade, farMeter, farMode, setFarMode, tileIsFar } from '../../src/core/far.js';

const map = (pitch, zoom = 8, extra = {}) => ({ getPitch: () => pitch, getZoom: () => zoom, fire() { this.fired = (this.fired ?? 0) + 1; }, ...extra });

test('weicher Übergang bis zur Grenze, dahinter nichts', () => {
  assert.equal(farFade(1), 1); assert.equal(farFade(FADE_FROM), 1); assert.equal(farFade(FAR), 0); assert.equal(farFade(9), 0);
  const mid = farFade((FADE_FROM + FAR) / 2); assert.ok(mid > 0.4 && mid < 0.6);
});

test('ohne Neigung gibt es keine Ferne', () => {
  assert.equal(farMeter(map(20))(30, 60), 1);
  assert.equal(tileIsFar(map(20), 3), false);
});

test('Bildkacheln: zwei Zoomstufen unter der Mitte gelten als fern', () => {
  const m = map(76, 8); // 256er-Kacheln: Mitte bei Stufe 9
  assert.equal(tileIsFar(m, 9), false); assert.equal(tileIsFar(m, 8), false); assert.equal(tileIsFar(m, 7), true);
});

test('Darstellung je Karte, Vorgabe klar (Variante D), nur zwei Werte, Änderung wird gemeldet', () => {
  const m = map(0);
  assert.equal(farMode(m), 'clear'); setFarMode(m, 'fog'); assert.equal(farMode(m), 'fog'); assert.equal(m.fired, 1);
  setFarMode(m, 'fog'); assert.equal(m.fired, 1, 'gleicher Wert meldet nichts');
  assert.throws(() => setFarMode(m, 'aus'));
});

test('Entfernungsmaß: Kartenmitte 1, Richtung Horizont größer, hinter der Kamera nicht fern', () => {
  const view = { getCenter: () => ({ lng: 10, lat: 53 }), getVerticalFieldOfView: () => 36.87, getCanvas: () => ({ clientHeight: 600 }), getBearing: () => 0 };
  const d = farMeter(map(76, 8, view));
  assert.ok(Math.abs(d(10, 53) - 1) < 1e-6);
  assert.ok(d(10, 58) > d(10, 55) && d(10, 55) > 1);
  assert.equal(farMeter(map(76, 8, { getCenter: view.getCenter }))(10, 58), 1, 'ohne Sichtwinkel nichts abschneiden');
});
