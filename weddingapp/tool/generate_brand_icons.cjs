// Generate mobile launcher/splash assets from the existing Svinamkopa artwork.
// Run from any directory: node weddingapp/tool/generate_brand_icons.cjs
// Uses sharp installed with the sibling web project; does not change the artwork.
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('../../web/node_modules/sharp');
const root = path.resolve(__dirname, '..');
const source = path.join(root, 'assets/images/svinamkopa_logo.jpeg');
const background = '#FAF8F4';
async function emblem(size) {
  const mask = Buffer.from(`<svg width="${size}" height="${size}"><circle cx="${size/2}" cy="${size/2}" r="${size/2}" fill="white"/></svg>`);
  return sharp(source).resize(size, size).ensureAlpha().composite([{input: mask, blend: 'dest-in'}]).png().toBuffer();
}
async function icon(file, size, content, opaque = false) {
  await fs.mkdir(path.dirname(file), {recursive: true});
  await sharp({create: {width: size, height: size, channels: 4, background: opaque ? background : {r:0,g:0,b:0,alpha:0}}})
    .composite([{input: await emblem(content), gravity: 'centre'}])
    .flatten(opaque ? {background} : false).png().toFile(file);
}
(async () => {
  const resources = path.join(root, 'android/app/src/main/res');
  for (const [density, scale] of [['mdpi',1],['hdpi',1.5],['xhdpi',2],['xxhdpi',3],['xxxhdpi',4]]) {
    const output = (type, name) => path.join(resources, `${type}-${density}`, name);
    await icon(output('mipmap','ic_launcher.png'),48*scale,Math.round(44*scale),true);
    // Android adaptive icon artwork remains inside the 66dp safe zone.
    await icon(output('mipmap','ic_launcher_adaptive.png'),108*scale,64*scale);
    await icon(output('drawable','launch_image.png'),200*scale,200*scale);
    // Android 12 splash icon has its own system mask; keep the seal inside it.
    await icon(output('drawable','splash_icon.png'),288*scale,160*scale);
  }
  await icon(path.join(resources,'drawable/launch_image.png'),200,200);
  const apple = path.join(root, 'ios/Runner/Assets.xcassets');
  const catalog = JSON.parse(await fs.readFile(path.join(apple,'AppIcon.appiconset/Contents.json'),'utf8'));
  for (const image of catalog.images) {
    const size = Math.round(parseFloat(image.size) * parseFloat(image.scale));
    await icon(path.join(apple,'AppIcon.appiconset',image.filename),size,Math.round(size*.92),true);
  }
  for (const scale of [1,2,3]) {
    await icon(path.join(apple,'LaunchImage.imageset',`LaunchImage${scale===1?'':`@${scale}x`}.png`),200*scale,200*scale);
  }
  console.log('Android and iOS launcher/splash logos generated.');
})().catch(error => {console.error(error);process.exitCode=1;});
