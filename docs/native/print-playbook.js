// Print the local guide with the browser already used by the web tests.
// Check the source links while they still point into the checkout.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const source = new URL('graphics-playbook.html', import.meta.url);
const target = fileURLToPath(new URL('Island-Graphics-Playbook.pdf', source));
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(source.href);
  const { broken, links } = await page.evaluate(async () => {
    const doc = globalThis.document;
    await doc.fonts.ready;
    return {
      broken: Array.from(doc.images, (image) => (image.naturalWidth ? null : image.src)).filter(Boolean),
      links: Array.from(doc.links, (link) => link.href).filter((href) => href.startsWith('file:')),
    };
  });
  assert.deepEqual(broken, [], 'All illustrations must load');
  for (const link of links) assert(existsSync(fileURLToPath(link)), 'Missing source ' + link);
  for (const width of [390, 820, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const wide = await page.evaluate(() => globalThis.document.documentElement.scrollWidth);
    assert.equal(wide, width, 'Page overflows the screen at ' + width);
  }
  const motion = page.locator('#jump-study');
  const slider = motion.getByRole('slider');
  const size = await motion.locator('img').evaluate((img) => [img.naturalWidth, img.naturalHeight]);
  assert.deepEqual(size, [8 * 384, 8 * 480], '64 frames in the motion study');
  for (const [frame, height] of [
    ['18', '1.01'],
    ['38', '1.01'],
    ['48', '0.00'],
    ['28', '1.35'],
  ]) {
    await slider.fill(frame);
    const reading = await motion.locator('.readout').textContent();
    assert.equal(reading, 'FRAME ' + frame + '   /   ' + height + ' m above ground');
  }
  assert.deepEqual(errors, [], 'The interactive guide must run offline');
  await page.emulateMedia({ media: 'print' });
  const overflow = await page.evaluate(() => {
    const doc = globalThis.document;
    // Keep external references. Never embed this machine's file paths in the PDF.
    for (const a of [...doc.links]) if (a.href.startsWith('file:')) a.removeAttribute('href');
    return [...doc.querySelectorAll('section')]
      .filter((section) => {
        const footer = section.querySelector('footer');
        return (
          section.scrollWidth > section.clientWidth ||
          (footer && section.getBoundingClientRect().bottom - footer.getBoundingClientRect().bottom < 25)
        );
      })
      .map((section) => section.id);
  });
  assert.deepEqual(overflow, [], 'Print margins');
  await page.pdf({
    path: target,
    printBackground: true,
    preferCSSPageSize: true,
    tagged: true,
    outline: true,
  });
  process.stdout.write('Printed ' + target + '\n');
} finally {
  await browser.close();
}
