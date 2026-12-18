import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const text = readFileSync(new URL('../app/(tabs)/index.tsx', import.meta.url), 'utf8');
const rootLayout = readFileSync(new URL('../app/_layout.tsx', import.meta.url), 'utf8');
const source = ts.createSourceFile('home.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const elements = [];
function visit(node) {
  if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) elements.push(node);
  ts.forEachChild(node, visit);
}
visit(source);
const opening = node => ts.isJsxElement(node) ? node.openingElement : node;
const tag = node => opening(node).tagName.getText(source);
const attr = (node, name) => opening(node).attributes.properties.find(prop => ts.isJsxAttribute(prop) && prop.name.getText(source) === name);
const attrText = (node, name) => attr(node, name)?.initializer?.getText(source) ?? '';
function byId(id) {
  const element = elements.find(node => {
    const prop = attr(node, 'testID');
    return prop && prop.initializer && ts.isStringLiteral(prop.initializer) && prop.initializer.text === id;
  });
  assert.ok(element, `expected ${id}`);
  return element;
}
function ancestors(node) {
  const result = [];
  for (let parent = node.parent; parent; parent = parent.parent) result.push(parent);
  return result;
}
const insideScroll = node => ancestors(node).some(n => ts.isJsxElement(n) && tag(n) === 'ScrollView');

test('Home hero fills the top system area with light status icons', () => {
  assert.match(rootLayout, /const homeChildRoute = String\(segments\[1\] \?\? ''\)/);
  assert.match(rootLayout, /segments\[0\] === '\(tabs\)' && \(!homeChildRoute \|\| homeChildRoute === 'index'\)/);
  assert.match(rootLayout, /const useLightStatusBar = isHomeRoute \|\| isDarkStatusBar/);
  assert.match(rootLayout, /barStyle=\{useLightStatusBar \? 'light-content' : 'dark-content'\}/);
  assert.match(rootLayout, /contentStyle: \{ backgroundColor: colors\.background/);
  assert.match(text, /<View style=\{\{ flex: 1, backgroundColor: colors\.background \}\}/);
});

test('the balance hero and quick-action dock scroll inside the Home content', () => {
  const scroll = byId('home-scroll-content');
  assert.equal(tag(scroll), 'ScrollView');
  for (const id of ['home-scroll-header', 'home-scroll-balance-card', 'home-scroll-dock-layer', 'home-scroll-quick-actions',
    'home-account-menu', 'home-account-selector', 'home-toggle-sensitive-values', 'home-notifications', 'home-support']) {
    assert.ok(insideScroll(byId(id)), `${id} moves with the Home scroll content`);
  }
  assert.doesNotMatch(text, /home-fixed-overlay|fixedInset|estimatedFixedHeight/);
  assert.doesNotMatch(attrText(scroll, 'style'), /position: 'absolute'/);
});

test('the branded background and hero retain the rounded full-bleed treatment', () => {
  const scroll = byId('home-scroll-content');
  const background = byId('home-scrolling-background');
  assert.ok(ancestors(background).includes(scroll));
  assert.match(attrText(background, 'style'), /StyleSheet\.absoluteFill/);
  const backdrops = elements.filter(node => tag(node) === 'RouteBrandBackdrop');
  assert.equal(backdrops.length, 1);
  assert.ok(ancestors(backdrops[0]).includes(background));
  const hero = byId('home-scroll-balance-card');
  const heroStyle = attrText(hero, 'style');
  assert.match(heroStyle, /borderBottomLeftRadius: 30/);
  assert.match(heroStyle, /borderBottomRightRadius: 30/);
  assert.match(attrText(byId('home-scroll-header'), 'style'), /marginTop: -insets\.top/);
  assert.match(attrText(byId('home-scroll-header'), 'style'), /marginHorizontal: -20/);
  assert.match(attrText(byId('home-scroll-dock-layer'), 'style'), /marginTop: -quickActionsOverlap/);
  assert.match(attrText(byId('home-scroll-dock-layer'), 'style'), /marginHorizontal: -20/);
  const dock = byId('home-scroll-quick-actions');
  assert.doesNotMatch(attrText(byId('home-scroll-dock-layer'), 'style'), /height:/, 'dock layer remains in natural content flow');
  const actionButtons = elements.filter(node => tag(node) === 'HomeQuickActionButton');
  assert.equal(actionButtons.length, 1);
  assert.ok(ancestors(actionButtons[0]).includes(dock), 'all four action buttons render inside the dock');
  assert.ok(insideScroll(actionButtons[0]));
  assert.match(text, /testID=\{`home-action-\$\{index\}`\}/);
  for (const route of ['/wallet/deposit', '/(tabs)/opportunities', '/wallet/withdraw', '/(tabs)/portfolio']) {
    assert.ok(text.includes(`router.push('${route}')`), `${route} remains a quick-action destination`);
  }
  assert.ok(text.includes("router.push('/account/messages')"), 'support opens the existing messages route');
  assert.match(text, /<Text[^>]*>OG Exports<\/Text>/, 'the official wordmark stays in the hero');
  assert.match(text, /const name = first\(record\(user\), \['name', 'first_name'\], 'Investor'\)/, 'the account pill uses the signed-in investor name');
});

test('safe-area spacing and refresh apply at the top of the scrolling Home screen', () => {
  assert.match(text, /const heroTopPadding = Platform\.OS === 'web' \? 79 : insets\.top/);
  const scroll = byId('home-scroll-content');
  assert.doesNotMatch(attrText(scroll, 'contentContainerStyle'), /paddingTop/);
});

test('refresh, fixed bottom navigation and bottom clearance remain intact', () => {
  const scroll = byId('home-scroll-content');
  const refresh = byId('home-pull-to-refresh');
  assert.ok(ancestors(refresh).includes(scroll));
  assert.match(attrText(refresh, 'progressViewOffset'), /heroTopPadding/);
  assert.match(text, /useTabBarScrollBehavior\(\)/);
  assert.doesNotMatch(text, /useTabBarBehavior\(/);
  const body = scroll.getText(source);
  assert.match(body, /HomeSection title="Account Overview"/);
  assert.match(body, /onScroll=\{tabBarBehavior\.onScroll\}/);
  assert.match(body, /onScrollEndDrag=\{tabBarBehavior\.onScrollSettled\}/);
  assert.match(body, /onMomentumScrollEnd=\{tabBarBehavior\.onScrollSettled\}/);
  assert.match(body, /scrollEventThrottle=\{32\}/);
  assert.match(body, /minHeight: 0/);
  assert.match(body, /insets\.bottom \+ 112/);
  assert.match(text, /onTouchStart=\{tabBarBehavior\.onTouchStart\}/);
  assert.match(text, /onTouchEnd=\{tabBarBehavior\.onTouchEnd\}/);
  assert.match(body, /onScrollBeginDrag=\{tabBarBehavior\.onScrollBeginDrag\}/);
});
