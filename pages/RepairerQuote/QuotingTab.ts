import { expect, type Page, type Locator } from "@playwright/test";
import { step } from "allure-js-commons";
import { BasePage } from "../Base/BasePage.js";

export class QuotingTab extends BasePage {
  quotingTab: Locator;
  vehicleSectionsTab: Locator;
  manualSectionsTab: Locator;
  templatesTab: Locator;
  partsSection: Locator;
  partsRows: Locator;
  
  constructor(page: Page) {
    super(page);

    // Quoting Navbar
    this.quotingTab = this.page.getByRole('link', { name: 'edit_document Quoting' });
    this.vehicleSectionsTab = this.page.locator("li", {hasText: "Vehicle Sections"});
    this.manualSectionsTab = this.page.locator("li", {hasText: "Manual Quote"});
    this.templatesTab = this.page.locator("li", { hasText: "Templates" });
    this.partsSection = page.locator(".quote-items-section.parts");
    this.partsRows = this.partsSection.locator(".item-row-quote-builder-parts");
  }

  // Navigate to Quoting Tab
  async goToQuotingTab() {
    await step("Click Quoting tab", async () => {
      await this.quotingTab.click();
    });
  }

  // Navigate to Vehicle Sections Tab
  async openVehicleSectionsTab(): Promise<void> {
    await step("Click Vehicle Sections tab", async () => {
      await this.vehicleSectionsTab.click();
    });
  }
  async openManualSectionsTab(): Promise<void> {
    await step("Click Manual Sections tab", async () => {
      await this.manualSectionsTab.click();
    });
  }

  // Add random quoting items from Vehicle Sections
  async addQuotingItemsByIndex(count: number): Promise<string[]> {
    return await step(`Add ${count} random quoting items from Vehicle Sections`,async () => {
        const clickableRows = this.page.locator("table tbody tr:has(td:last-child div.butterfly-item-values)");
        await expect(clickableRows.first()).toBeVisible({ timeout: 10000 });
        const total = await clickableRows.count();
        if (total < count) {
          throw new Error(`Not enough rows to add ${count}; only ${total} available`);
        }
        // Shuffle all indices, take the first `count`
        const indices = Array.from({ length: total }, (_, i) => i);
        for (let i = indices.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [indices[i], indices[j]] = [indices[j], indices[i]];
        }
        const chosen = indices.slice(0, count);

        const addedPartNames: string[] = [];
        for (const idx of chosen) {
          const row = clickableRows.nth(idx);
          const partName = ((await row.locator("td").nth(1).textContent()) ?? "").trim();
          addedPartNames.push(partName);
          const button = row.locator("td:last-child div.butterfly-item-values");
          await button.scrollIntoViewIfNeeded();
          await expect(button).toBeVisible();
          await button.click({ force: true });
          await this.page.waitForTimeout(300);
          await step(`Added item (row ${idx + 1}): "${partName}"`,async () => {},);
        }
        return addedPartNames;
      },
    );
  }

  // Random Price for Quoting Items
  async randomPriceForItems(): Promise<void> {
    await step("Set random unit price for zero-priced quoting items",async () => {
      const allPartRows = this.page.locator(".quote-builder-item-row.type-part",);
        await expect.poll(async () => {
          const count = await allPartRows.count();
          let visibleCount = 0;
            for (let i = 0; i < count; i++) {
              if (await allPartRows.nth(i).isVisible()) visibleCount++;
            }
          return visibleCount;
        },
        { timeout: 10000, message: "Waiting for visible part rows" }).toBeGreaterThan(0);

        const rowCount = await allPartRows.count();
        const priced: { description: string; amount: number }[] = [];
        let rowNumber = 0;

        for (let i = 0; i < rowCount; i++) {
          const row = allPartRows.nth(i);
          if (!(await row.isVisible())) continue;
          rowNumber++;

          const rowId = await row.getAttribute("id");
          if (!rowId) continue;

          const descContainer = row.locator('[id$="-itemDesc"]').first();
          const description =((await descContainer.textContent()) || "").trim() || `Row ${rowNumber}`;

          const totalValue = row.locator(`[id="${rowId}-total-val"]`);
          const totalText = ((await totalValue.textContent()) || "").trim();
          const numericTotal = Number(totalText.replace(/[^0-9.]/g, "")) || 0;
          if (numericTotal > 0) {
            await step(`Row ${rowNumber} "${description}": already priced ($${numericTotal.toFixed(2)}) - skipped`, async () => {});
            continue;
          }

          const randomPrice = Math.floor(Math.random() * (70 - 10 + 1)) + 10;
          await row.scrollIntoViewIfNeeded();
          await totalValue.click({ force: true });

          const unitInput = row.locator(`input[id="${rowId}-unit"]`);
          await unitInput.waitFor({ state: "visible", timeout: 8000 });

          const existingValue = ((await unitInput.inputValue()) || "").trim();
          if (existingValue === "" ||existingValue === "0" ||existingValue === "0.00") {
            await unitInput.fill(randomPrice.toString());
            await unitInput.press("Tab");
            priced.push({ description, amount: randomPrice });
            await step(`Row ${rowNumber} "${description}": set unit price to $${randomPrice}.00`,async () => {});
          } else {
            await step(`Row ${rowNumber} "${description}": unit already "${existingValue}" - left unchanged`,async () => {});
          }
        }

        const total = priced.reduce((s, p) => s + p.amount, 0);
        await step(priced.length ? `Priced ${priced.length} item(s), total added $${total}.00 - ` + priced.map((p) => `"${p.description}" $${p.amount}`).join(", ") : "No zero-priced items found - nothing changed", async () => {});
      },
    );
  }

  // Verify Order of Quoting Items
  async verifyPartsOrderAfterReload(addedParts: string[]): Promise<void> {
    await step("Verify quote part rows order matches the sequence",async () => {
        await this.partsSection.scrollIntoViewIfNeeded();
        const visibleRows = this.partsSection.locator(".item-row-quote-builder-parts:not(.is-hidden)");
        await expect(visibleRows.first()).toBeVisible({ timeout: 10000 });
        const partDescriptions: string[] = [];
        const rowCount = await visibleRows.count();
        for (let i = 0; i < rowCount; i++) {
          const descSpan = visibleRows.nth(i).locator('span[id$="-itemDesc"]');
          const text = ((await descSpan.textContent()) ?? "").trim();
          partDescriptions.push(text);
        }
        await step("Verify part sequence matches add order", async () => {
          for (let i = 0; i < addedParts.length; i++) {
            const expected = addedParts[i];
            const actual = partDescriptions[i];
            expect.soft(actual, `Row ${i + 1} should be "${expected}"`).toBe(expected);
            await step(`Row ${i + 1}: expected="${expected}" actual="${actual ?? "NOT FOUND"}"`,async () => {});
          }
        });
      },
    );
  }

  // Verify Line Number Sequence
  async verifyLineNumberSequence(): Promise<void> {
    await step("Verify parts line numbers increment by 1 from the first row",async () => {
        await this.partsSection.scrollIntoViewIfNeeded();
        const visibleRows = this.partsSection.locator(".item-row-quote-builder-parts:not(.is-hidden)");
        await expect(visibleRows.first()).toBeVisible({ timeout: 30000 });
        const count = await visibleRows.count();

        const readLineNumber = async (rowIndex: number): Promise<number> => {
          await visibleRows.nth(rowIndex).click();
          const lineNoValue = await this.page.getByRole("textbox").nth(4).inputValue();
          return parseInt(lineNoValue, 10);
        };

        const firstLineNumber = await readLineNumber(0);
        await step(`First row line number = ${firstLineNumber}`,async () => {});

        for (let i = 1; i < count; i++) {
          const expected = firstLineNumber + i;
          const actual = await readLineNumber(i);
          await step(`Row ${i + 1}: expected ${expected}, actual ${actual}`,async () => {
            expect.soft(actual, `Row ${i + 1} should be line ${expected}`).toBe(expected);
          });
        }
      },
    );
  }

  // Delete All Parts
  async deleteAllParts(): Promise<void> {
    await step("Delete all parts rows and verify Parts count shows (0)",async () => {
        await this.partsSection.scrollIntoViewIfNeeded();
        const visibleRows = this.partsSection.locator(".item-row-quote-builder-parts:not(.is-hidden)");
        await expect(visibleRows.first()).toBeVisible({ timeout: 30000 });

        let remaining = await visibleRows.count();
        while (remaining > 0) {
          const firstRow = visibleRows.first();
          await firstRow.scrollIntoViewIfNeeded();
          const deleteBtn = firstRow.locator('button[data-tooltip="Delete"]');
          await deleteBtn.hover({ force: true });
          await deleteBtn.click();

          await this.page.waitForTimeout(300);
          remaining = await visibleRows.count();
        }
        await expect(this.partsSection.locator("span.ml-2:not(.has-text-weight-bold)")).toHaveText("(0)", { timeout: 10000 });
      },
    );
  }

  // Delete leftover parts 
  async deleteAllPartsIfAny(): Promise<void> {
    await step("Ensure quote has no parts before adding new ones", async () => {
      const visibleRows = this.partsSection.locator(".item-row-quote-builder-parts:not(.is-hidden)");
      const zeroCount = this.partsSection.locator("span.ml-2:not(.has-text-weight-bold)", { hasText: "(0)" });
      await visibleRows.first().or(zeroCount).first().waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
      const count = await visibleRows.count();
      if (count === 0) {
        await step("No existing parts found, nothing to delete", async () => {});
        return;
      }
      await step(`Found ${count} leftover part(s), deleting`, async () => {});
      await this.deleteAllParts();
    });
  }

  // Capture and Store Items Sequence
  async captureQuotingItemsSequence(): Promise<string[]> {
    return await step("Capture quoting items sequence", async () => {
      await this.partsSection.scrollIntoViewIfNeeded();
      const visibleRows = this.partsSection.locator(".item-row-quote-builder-parts:not(.is-hidden)");
      await expect(visibleRows.first()).toBeVisible({ timeout: 10000 });
      const rowCount = await visibleRows.count();
      const partDescriptions: string[] = [];
      for (let i = 0; i < rowCount; i++) {
        const descSpan = visibleRows.nth(i).locator('span[id$="-itemDesc"]');
        const text = ((await descSpan.textContent()) ?? "").trim();
        partDescriptions.push(text);
      }
      return partDescriptions;
    });
  }

  // Verify Store Sequemce Matches or Not
  async verifyCopytoExistingItemsSequence(expectedSequence: string[]): Promise<void> {
    await step("Verify existing quote parts sequence matches copied quote", async () => {
        const actualSequence = await this.captureQuotingItemsSequence();
        expect.soft(actualSequence.length, "Total parts count should match").toBe(expectedSequence.length);
        for (let i = 0; i < expectedSequence.length; i++) {
          const expected = expectedSequence[i];
          const actual = actualSequence[i];
          expect.soft(actual, `Row ${i + 1} should be "${expected}"`).toBe(expected);
          await step(`Row ${i + 1}: expected="${expected}" actual="${actual ?? "NOT FOUND"}"`,async () => {});
        }
      },
    );
  }

  // Verifying All List options are Disabled
  async verifyQuotingNavButtonsDisabled(): Promise<void> {
    await step(
      "Verify Manual Quote, Templates and Vehicle Sections buttons are disabled",
      async () => {
        await expect(this.manualSectionsTab).toHaveClass(/disabled/);
        await expect(this.templatesTab).toHaveClass(/disabled/);
        await expect(this.vehicleSectionsTab).toHaveClass(/disabled/);
      },
    );
  }
}
