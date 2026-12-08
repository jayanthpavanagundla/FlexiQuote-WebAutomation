import { expect, type Page, type Locator } from "@playwright/test";
import { step } from "allure-js-commons";
import { BasePage } from "../Base/BasePage.js";

export class LoginPage extends BasePage {
  readonly companyId: Locator;
  readonly username: Locator;
  readonly password: Locator;
  readonly signInButton: Locator;
  readonly proceedButton: Locator;
  readonly nextButton: Locator;
  readonly companySearch: Locator;

  constructor(page: Page) {
    super(page);
    this.companyId = page.getByLabel("Company ID");
    this.username = page.getByLabel("Username");
    this.password = page.getByLabel("Password", { exact: true });
    this.signInButton = page.getByRole("button", { name: "Sign In" });
    this.proceedButton = page.getByRole("button", { name: "Proceed" });
    this.nextButton = page.getByRole("button", { name: "Next" });
    this.companySearch = page.locator("#csr-company");
  }

  // fill() puts the typed value in the step name, which Allure and the HTML
  // report publish. evaluate() does not report its arguments.
  private async fillSecret(label: string, field: Locator, value: string) {
    await step(`Fill "${label}"`, async () => {
      await expect(field).toBeEditable();
      await field.evaluate((input: HTMLInputElement, text) => {
        // Native setter + events, so the page's framework sees the change
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!;
        input.focus();
        setter.call(input, text);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }, value);
    });
  }

  // A locator built from the company name would show it in the click step
  private async selectCompany(companyName: string) {
    const options = this.page.locator(".autocomplete .dropdown-menu [role=button]");
    await expect.poll(
      () =>
        options.evaluateAll((buttons, name) => {
          const match = buttons.find((b) => b.textContent?.trim() === name);
          (match as HTMLElement | undefined)?.click();
          return Boolean(match);
        }, companyName),{ message: "Select Company" },
      )
    .toBe(true);
  }

  private async handleProceedModal() {
    await this.proceedButton.click({ timeout: 5000 }).catch(() => {});
  }

  private async fillAndSubmit(companyId: string,username: string,password: string,) {
    await this.fillSecret("Company ID", this.companyId, companyId);
    await this.fillSecret("Username", this.username, username);
    await this.fillSecret("Password", this.password, password);
    await this.signInButton.click();
    await this.handleProceedModal();
  }

  async loginAsUser(companyId: string, username: string, password: string) {
    await step("Sign in as User", async () => {
      await this.navigate("SignIn.aspx");
      await this.fillAndSubmit(companyId, username, password);
    });
  }

  async loginAsAdmin(companyId: string, username: string, password: string) {
    await step("Sign in as Repairer Admin", async () => {
      await this.navigate("SignIn.aspx");
      await this.fillAndSubmit(companyId, username, password);
    });
  }

  async loginAsSuper(companyId: string, username: string, password: string) {
    await step("Sign in as Super Admin", async () => {
      await this.navigate("SignIn.aspx");
      await this.fillAndSubmit(companyId, username, password);
    });
  }

  async loginAsCsr(username: string, password: string, companyName: string) {
    await step("Sign in as CSR", async () => {
      await this.navigate("SignInCsr.aspx");
      await this.fillSecret("Username", this.username, username);
      await this.fillSecret("Password", this.password, password);
      await this.nextButton.click();
      await this.fillSecret("Company", this.companySearch, companyName);
      await this.selectCompany(companyName);
      await this.signInButton.click();
      await this.handleProceedModal();
    });
  }
}
