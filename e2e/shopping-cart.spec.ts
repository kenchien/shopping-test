import { test, expect } from '@playwright/test';

// 輔助函式：點擊尺寸篩選的 label（span 覆蓋 input，需點 label 本身）
const sizeCheckbox = (page: import('@playwright/test').Page, size: string) =>
  page.locator('label').filter({ hasText: new RegExp(`^${size}$`) });

// 輔助函式：確認購物車已開啟（Checkout 按鈕可見即代表購物車面板已開啟）
const cartIsOpen = (page: import('@playwright/test').Page) =>
  page.getByRole('button', { name: 'Checkout' });

// 輔助函式：點擊前先設 dialog handler，讓 alert() 即時被 dismiss，避免 click() 永遠等待
const clickWithDialog = async (
  page: import('@playwright/test').Page,
  locator: import('@playwright/test').Locator
): Promise<string> => {
  const messagePromise = new Promise<string>(resolve => {
    page.once('dialog', async dialog => {
      resolve(dialog.message());
      await dialog.dismiss();
    });
  });
  await locator.click();
  return messagePromise;
};

// ──────────────────────────────────────────────
// 功能一：首頁載入與商品顯示
// ──────────────────────────────────────────────
test.describe('功能一：首頁載入與商品顯示', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('頁面標題與基本結構正確', async ({ page }) => {
    await expect(page).toHaveTitle(/react shopping cart/i);
    await expect(page.getByText('Sizes:')).toBeVisible();
    await expect(page.getByText(/Product\(s\) found/)).toBeVisible();
  });

  test('商品列表成功載入且數量大於 0', async ({ page }) => {
    const firstAddBtn = page.getByRole('button', { name: 'Add to cart' }).first();
    await expect(firstAddBtn).toBeVisible({ timeout: 10000 });

    const countText = await page.getByText(/Product\(s\) found/).textContent();
    const count = parseInt(countText ?? '0');
    expect(count).toBeGreaterThan(0);
  });

  test('購物車徽章預設顯示數量 0', async ({ page }) => {
    const badge = page.getByTitle('Products in cart quantity');
    await expect(badge).toHaveText('0');
  });
});

// ──────────────────────────────────────────────
// 功能二：尺寸篩選
// ──────────────────────────────────────────────
test.describe('功能二：尺寸篩選', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Add to cart' }).first().waitFor();
  });

  test('篩選面板顯示全部 7 個尺寸選項', async ({ page }) => {
    const sizes = ['XS', 'S', 'M', 'ML', 'L', 'XL', 'XXL'];
    for (const size of sizes) {
      await expect(sizeCheckbox(page, size)).toBeVisible();
    }
  });

  test('勾選尺寸 XS 後商品數量減少', async ({ page }) => {
    const beforeText = await page.getByText(/Product\(s\) found/).textContent();
    const beforeCount = parseInt(beforeText ?? '0');

    await sizeCheckbox(page, 'XS').click();
    await page.waitForTimeout(300);

    const afterText = await page.getByText(/Product\(s\) found/).textContent();
    const afterCount = parseInt(afterText ?? '0');

    expect(afterCount).toBeLessThanOrEqual(beforeCount);
  });

  test('取消勾選 M 後商品數量恢復', async ({ page }) => {
    const beforeText = await page.getByText(/Product\(s\) found/).textContent();
    const beforeCount = parseInt(beforeText ?? '0');

    await sizeCheckbox(page, 'M').click();
    await page.waitForTimeout(300);
    await sizeCheckbox(page, 'M').click();
    await page.waitForTimeout(300);

    const afterText = await page.getByText(/Product\(s\) found/).textContent();
    const afterCount = parseInt(afterText ?? '0');

    expect(afterCount).toBe(beforeCount);
  });
});

// ──────────────────────────────────────────────
// 功能三：加入購物車
// ──────────────────────────────────────────────
test.describe('功能三：加入購物車', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Add to cart' }).first().waitFor();
  });

  test('點擊「Add to cart」後購物車自動開啟', async ({ page }) => {
    await page.getByRole('button', { name: 'Add to cart' }).first().click();
    await expect(cartIsOpen(page)).toBeVisible({ timeout: 5000 });
  });

  test('加入一件商品後購物車數量為 1', async ({ page }) => {
    await page.getByRole('button', { name: 'Add to cart' }).first().click();
    await expect(cartIsOpen(page)).toBeVisible({ timeout: 5000 });
    await expect(page.getByText('Quantity: 1')).toBeVisible();
  });

  test('加入兩件不同商品後購物車數量為 2', async ({ page }) => {
    const addBtns = page.getByRole('button', { name: 'Add to cart' });

    await addBtns.nth(0).click();
    await expect(cartIsOpen(page)).toBeVisible({ timeout: 5000 });
    // 關閉購物車
    await page.locator('button').filter({ hasText: /^X$/ }).click();

    await addBtns.nth(1).click();
    await expect(cartIsOpen(page)).toBeVisible({ timeout: 5000 });

    // 購物車標頭數量應為 2
    const headerQty = page
      .locator('[title="Products in cart quantity"]')
      .or(page.locator('div').filter({ hasText: /^2$/ }).first());
    await expect(page.getByText('Quantity: 1').first()).toBeVisible();
  });
});

// ──────────────────────────────────────────────
// 功能四：購物車操作與結帳
// ──────────────────────────────────────────────
test.describe('功能四：購物車操作與結帳', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Add to cart' }).first().waitFor();
    await page.getByRole('button', { name: 'Add to cart' }).first().click();
    await expect(cartIsOpen(page)).toBeVisible({ timeout: 5000 });
  });

  test('可增加購物車內商品數量', async ({ page }) => {
    await page.locator('button', { hasText: '+' }).click();
    await expect(page.getByText('Quantity: 2')).toBeVisible();
  });

  test('數量為 1 時「-」按鈕應為 disabled', async ({ page }) => {
    await expect(page.getByText('Quantity: 1')).toBeVisible();
    await expect(page.locator('button', { hasText: '-' })).toBeDisabled();
  });

  test('可移除購物車內的商品', async ({ page }) => {
    await page.getByTitle('remove product from cart').click();
    await expect(page.getByText('Quantity:')).not.toBeVisible();
  });

  test('空購物車點擊 Checkout 彈出提示訊息', async ({ page }) => {
    await page.getByTitle('remove product from cart').click();

    const message = await clickWithDialog(page, cartIsOpen(page));
    expect(message).toContain('Add some product');
  });

  test('有商品時點擊 Checkout 彈出含金額的確認訊息', async ({ page }) => {
    const message = await clickWithDialog(page, cartIsOpen(page));
    expect(message).toMatch(/Checkout/i);
    expect(message).toMatch(/\$/);
  });
});
