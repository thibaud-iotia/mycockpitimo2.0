import { expect, test } from './fixtures';

// Fixed clock: the demo T4 2026 call is due on 1 December 2026, i.e. in 5 days (J-7 reminder window).
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-26T09:00:00') });
});

test.describe('Notifications', () => {
  test("centre de notifications : rappel d'échéance et alerte d'écart", async ({ page, app }) => {
    await app.login();
    const bell = page.getByRole('button', { name: /^Notifications/ });
    await expect(page.getByTestId('notif-badge')).toHaveText('2');
    await bell.click();
    const items = page.getByTestId('notif-item');
    await expect(items).toHaveCount(2);
    // Most urgent first: a significant gap ranks above a reminder 5 days ahead (J-1 and late calls rank above it).
    await expect(items.first()).toContainText("1 écart significatif sur l'appel T4 2026");
    await expect(items.nth(1)).toContainText('Échéance T4 2026 dans 5 jours');

    // Opening a notification goes to its screen and marks it read.
    await items.nth(1).click();
    await expect(app.heading('Paiements')).toBeVisible();
    await expect(page.getByTestId('notif-badge')).toHaveText('1');

    await bell.click();
    await page.getByRole('button', { name: 'Tout marquer comme lu' }).click();
    await expect(page.getByTestId('notif-badge')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Notifications' })).toHaveCount(0);

    // Read state is kept on the device.
    await page.reload();
    await expect(app.heading('Paiements')).toBeVisible();
    await expect(page.getByTestId('notif-badge')).toHaveCount(0);

    // Paying the call removes the reminder.
    await page.getByRole('button', { name: /Payer T4/ }).click();
    await bell.click();
    await expect(page.getByTestId('notif-item')).toHaveCount(1);
  });

  test("notifications de l'appareil : une seule fois par rappel, après autorisation", async ({ page, context, app }) => {
    await context.grantPermissions(['notifications']);
    // Record what the app asks the OS to show (a real notification cannot be observed from the page).
    await page.addInitScript(() => {
      const shown: string[] = [];
      (window as unknown as { __shown: string[] }).__shown = shown;
      class FakeNotification {
        static permission = 'granted';
        static requestPermission = async () => 'granted';
        onclick: (() => void) | null = null;
        constructor(title: string) {
          shown.push(title);
        }
        close() {}
      }
      (window as unknown as { Notification: unknown }).Notification = FakeNotification;
    });
    await app.login();
    const shown = () => page.evaluate(() => (window as unknown as { __shown: string[] }).__shown);
    await expect.poll(shown).toEqual(["1 écart significatif sur l'appel T4 2026", 'Échéance T4 2026 dans 5 jours']);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Bonjour Jean' })).toBeVisible();
    // Already shown before the reload: not shown again.
    expect(await shown()).toEqual([]);

    await page.goto('./#/profil');
    await expect(page.getByTestId('system-notifications')).toContainText('Activées');
  });
});
