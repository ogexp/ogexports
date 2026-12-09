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
const jsxParent = node => ancestors(node).find(n => ts.isJsxElement(n));
const insideScroll = node => ancestors(node).some(n => ts.isJsxElement(n) && tag(n) === 'ScrollView');

test('the balance hero and quick actions live in the same natural scroll flow', () => {
  const scroll = byId('home-scroll-content');
  assert.equal(tag(scroll), 'ScrollView');
  for (const id of ['home-scrolling-hero', 'home-balance-card', 'home-quick-actions-layer', 'home-quick-actions']) {
    assert.ok(ancestors(byId(id)).includes(scroll), `${id} scrolls with page content`);
  }
  assert.doesNotMatch(attrText(byId('home-scrolling-hero'), 'style'), /position: 'absolute'/);
  assert.doesNotMatch(attrText(byId('home-quick-actions-layer'), 'style'), /position: 'absolute'/);
  assert.match(attrText(scroll, 'contentContainerStyle'), /paddingTop: 0/);
  assert.doesNotMatch(text, /home-fixed-overlay|home-fixed-header|home-fixed-dock-layer/);
});

test('the scrolling background extends behind the rounded hero corner cutouts', () => {
  const scroll = byId('home-scroll-content');
  const background = byId('home-scrolling-background');
  assert.ok(ancestors(background).includes(scroll));
  assert.match(attrText(background, 'style'), /StyleSheet\.absoluteFill/);
  const backdrops = elements.filter(node => tag(node) === 'RouteBrandBackdrop');
  assert.equal(backdrops.length, 1);
  assert.ok(ancestors(backdrops[0]).includes(background));
  const hero = byId('home-balance-card');
  const parents = ancestors(hero);
  for (const layer of [hero, ...parents.slice(0, 3)]) {
    if (ts.isJsxElement(layer) && ['LinearGradient', 'MotionReveal', 'View'].includes(tag(layer))) {
      if (attr(layer, 'pointerEvents')) {
        assert.match(attrText(layer, 'pointerEvents'), /box-none/, 'transparent hero corner areas pass drag gestures to the scroll plane');
      }
    }
  }
  const heroStyle = attrText(hero, 'style');
  assert.match(heroStyle, /borderBottomLeftRadius: 30/);
  assert.match(heroStyle, /borderBottomRightRadius: 30/);
});

test('hero, quick actions and controls all move with the page', () => {
  const scroll = byId('home-scroll-content');
  for (const id of ['home-scrolling-hero', 'home-balance-card', 'home-quick-actions-layer', 'home-quick-actions',
    'home-account-menu', 'home-account-selector', 'home-toggle-sensitive-values', 'home-notifications', 'home-support']) {
    const node = byId(id);
    assert.ok(ancestors(node).includes(scroll), `${id} lives inside the scroll content`);
  }
  const dock = byId('home-quick-actions');
  assert.doesNotMatch(attrText(byId('home-quick-actions-layer'), 'style'), /height:/, 'dock layer is not clipped to a fixed height');
  const actionButtons = elements.filter(node => attrText(node, 'testID') === '{`home-action-${index}`}');
  assert.equal(actionButtons.length, 1);
  assert.ok(ancestors(actionButtons[0]).includes(dock), 'all four action buttons render inside the dock');
  assert.ok(insideScroll(actionButtons[0]));
  for (const route of ['/wallet/deposit', '/(tabs)/opportunities', '/wallet/withdraw', '/(tabs)/portfolio']) {
    assert.ok(text.includes(`router.push('${route}')`), `${route} remains a quick-action destination`);
  }
  assert.match(text, /testID="home-support"[^>]*accessibilityLabel="Open support"/);
  assert.match(text, /onPress=\{\(\) => router\.push\('\/account\/messages'\)\}/);
  assert.match(text, /Feather name="headphones"/);
  assert.doesNotMatch(text, /testID="home-settings"/);
});

test('home header centers official OG branding between the left menu and right actions', () => {
  const header = byId('home-header-controls');
  const accountMenu = byId('home-account-menu');
  assert.match(attrText(accountMenu, 'accessibilityLabel'), /account menu/i);
  assert.match(accountMenu.getText(source), /Feather name="menu"/);
  assert.doesNotMatch(accountMenu.getText(source), /bank-outline|MaterialCommunityIcons|BrandMark/);
  const brand = byId('home-brand-identity');
  assert.match(brand.getText(source), /<BrandMark width=\{38\}/);
  assert.match(brand.getText(source), /fontSize: 14/);
  assert.match(brand.getText(source), /OG Exports/);
  assert.ok(ancestors(accountMenu).includes(header));
  assert.ok(ancestors(brand).includes(header));
  assert.match(attrText(brand, 'style'), /position: 'absolute', left: 0, right: 0/);
  assert.match(attrText(brand, 'style'), /justifyContent: 'center'/);
  for (const id of ['home-notifications', 'home-support']) assert.ok(ancestors(byId(id)).includes(header));
});

test('home logo, notifications, and support controls have no circular backgrounds', () => {
  for (const id of ['home-account-menu', 'home-notifications', 'home-support']) {
    const style = attrText(byId(id), 'style');
    assert.match(style, /width: 42, height: 42/);
    assert.match(style, /alignItems: 'center'/);
    assert.doesNotMatch(style, /borderRadius|borderWidth|borderColor|backgroundColor/);
  }
});

test('home hero shows the official user name without an account dropdown', () => {
  const identity = byId('home-account-selector');
  assert.equal(tag(identity), 'View');
  assert.match(attrText(identity, 'accessibilityLabel'), /officialName/);
  assert.match(identity.getText(source), /officialName/);
  assert.doesNotMatch(identity.getText(source), /Investor account|chevron-down|onPress/);
  assert.match(text, /official_name', 'full_name', 'name'/);
  assert.doesNotMatch(text, /Investor Dashboard|Portfolio, wallet and trade activity|Secure account overview|timeGreeting|getLocalTimeGreeting/);
});

test('refresh and bottom clearance remain on the shared scroll plane', () => {
  const scroll = byId('home-scroll-content');
  const refresh = byId('home-pull-to-refresh');
  assert.ok(ancestors(refresh).includes(scroll));
  assert.doesNotMatch(attrText(refresh, 'progressViewOffset'), /.+/);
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

test('home hero extends behind the status bar with a readable light icon style', () => {
  assert.match(rootLayout, /segments\[0\] === '\(tabs\)' && !segments\[1\].*pathname === '\/'/);
  assert.match(rootLayout, /useLightStatusBar = isHomeRoute \|\| isDarkStatusBar/);
  assert.match(rootLayout, /contentStyle: \{ backgroundColor: colors\.background/);
  assert.match(text, /<View style=\{\{ flex: 1, backgroundColor: colors\.background \}\}/);
  assert.match(text, /const topSystemInset = Platform\.OS === 'android'/);
  assert.match(text, /Math\.max\(insets\.top, StatusBar\.currentHeight \?\? 0\)/);
  assert.match(text, /const heroTopPadding = Platform\.OS === 'web' \? 79 : topSystemInset \+ \(Platform\.OS === 'ios' \? 10 : 36\)/);
  assert.match(text, /: topSystemInset;/);
  assert.match(text, /const homeTopBleed = Platform\.OS === 'web' \? 0 : topSystemInset/);
  assert.match(text, /marginTop: -homeTopBleed/);
});
