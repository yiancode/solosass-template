import assert from "node:assert/strict";
import test from "node:test";
import type { PaymentProviderName } from "./provider-names";
import { type PaymentRoutingConfig, resolvePaymentProvider } from "./router";

const routing: PaymentRoutingConfig = {
  defaultProvider: "dodo",
  byCurrency: { cny: "stripe" },
  byLocale: { zh: "creem" },
  fallbackOrder: ["polar", "stripe"],
};

const available =
  (...names: PaymentProviderName[]) =>
  (name: PaymentProviderName) =>
    names.includes(name);

test("an explicit request is honored or refused, never swapped", () => {
  const isAvailable = available("polar", "stripe");
  assert.equal(resolvePaymentProvider({ requested: "polar", routing, isAvailable }), "polar");
  assert.equal(resolvePaymentProvider({ requested: "dodo", routing, isAvailable }), null);
  assert.equal(resolvePaymentProvider({ requested: "paypal", routing, isAvailable }), null);
});

test("routes by currency, then locale, then default", () => {
  const isAvailable = available("stripe", "creem", "polar", "dodo");
  const route = (currency?: string, locale?: string) =>
    resolvePaymentProvider({ currency, locale, routing, isAvailable });
  assert.equal(route("CNY", "zh"), "stripe");
  assert.equal(route("usd", "zh"), "creem");
  assert.equal(route("usd", "en"), "dodo");
  assert.equal(route(), "dodo");
});

test("falls back to the first configured gateway, or null", () => {
  assert.equal(resolvePaymentProvider({ routing, isAvailable: available("stripe") }), "stripe");
  assert.equal(resolvePaymentProvider({ routing, isAvailable: available() }), null);
});
