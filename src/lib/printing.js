const STORAGE_KEY = "thermal_printer";

export async function getThermalPrinter() {
  if (!navigator.usb) return null;

  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      const devices = await navigator.usb.getDevices();
      const match = devices.find((d) => d.serialNumber === saved);
      if (match) return match;
    } catch {}
    localStorage.removeItem(STORAGE_KEY);
  }
  return null;
}

export async function requestPrinter() {
  if (!navigator.usb) throw new Error("WebUSB not supported in this browser.");

  const device = await navigator.usb.requestDevice({
    filters: [
      // Common USB vendor IDs for thermal printers
      { vendorId: 0x0416 }, // Bixolon
      { vendorId: 0x04b8 }, // Epson
      { vendorId: 0x052b }, // Star Micronics
      { vendorId: 0x067b }, // Prolific (many generic printers)
      { vendorId: 0x0fe6 }, // Wincor Nixdorf
    ],
  });

  localStorage.setItem(STORAGE_KEY, device.serialNumber || "");
  return device;
}

export async function disconnectPrinter() {
  localStorage.removeItem(STORAGE_KEY);
}

const ESC = 0x1b;
const GS = 0x1d;

function text(str) {
  const encoder = new TextEncoder("ascii", { nonlatin: "replace" });
  return encoder.encode(str + "\n");
}

function center() {
  return new Uint8Array([ESC, 0x61, 1]);
}

function left() {
  return new Uint8Array([ESC, 0x61, 0]);
}

function bold() {
  return new Uint8Array([ESC, 0x21, 8]);
}

function normal() {
  return new Uint8Array([ESC, 0x21, 0]);
}

function init() {
  return new Uint8Array([ESC, 0x40]);
}

function feed(n) {
  return new Uint8Array([ESC, 0x64, n]);
}

function cut() {
  return new Uint8Array([GS, 0x56, 0]);
}

function line() {
  const encoder = new TextEncoder("ascii");
  return encoder.encode("-".repeat(42) + "\n");
}

function doubleHeight() {
  return new Uint8Array([ESC, 0x21, 16]);
}

export async function printReceipt(receiptHtml, device) {
  if (!device) throw new Error("No printer connected.");

  await device.open();
  if (device.configuration === null) {
    await device.selectConfiguration(1);
  }
  await device.claimInterface(0);

  const out = device.transferOut;

  await out(1, init());
  await out(1, center());
  await out(1, doubleHeight());
  await out(1, text(receiptHtml.header || "NOEL & JANE MEAT SHOP"));
  await out(1, normal());
  await out(1, text(""));

  if (receiptHtml.address) {
    await out(1, text(receiptHtml.address));
    await out(1, text(""));
  }

  await out(1, text(`Cashier: ${receiptHtml.cashier || "—"}`));
  await out(1, text(new Date().toLocaleString()));
  await out(1, line());

  for (const item of receiptHtml.items) {
    await out(1, left());
    const line1 = `${Number(item.qty).toFixed(2)}kg ${item.name}`;
    const line2 = `PHP ${(item.price * item.qty).toFixed(2)}`;
    const padded = line1.padEnd(28, " ") + line2.padStart(14);
    await out(1, text(padded));
  }

  await out(1, line());
  await out(1, left());
  await out(1, text(`Subtotal${" ".repeat(22)}PHP ${receiptHtml.subtotal}`));
  if (receiptHtml.taxLine) {
    await out(1, text(`${receiptHtml.taxLine}${" ".repeat(22)}PHP ${receiptHtml.tax}`));
  }
  await out(1, bold());
  await out(1, text(`TOTAL${" ".repeat(25)}PHP ${receiptHtml.total}`));
  await out(1, normal());
  await out(1, text(`${receiptHtml.paymentMethod}${" ".repeat(18)}PHP ${receiptHtml.tendered}`));
  await out(1, text(`Change${" ".repeat(24)}PHP ${receiptHtml.change}`));

  await out(1, text(""));
  await out(1, center());
  await out(1, text(receiptHtml.footer || "Thank you for your patronage!"));
  await out(1, text(""));
  await out(1, feed(3));
  await out(1, cut());

  await device.close();
}
